"use server";

import { createClient } from "@supabase/supabase-js";
import type { Role } from "@/lib/types/database";
import { assertRole } from "@/lib/auth/assert-role";

// Ce client tourne UNIQUEMENT côté serveur avec la clé admin
// La service_role key n'est jamais exposée au navigateur
function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!, // pas de NEXT_PUBLIC_ → reste côté serveur
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}

interface InviteUserParams {
  email: string;
  nom: string;
  prenom: string;
  role: Role;
  magasinIds: string[];
}

export async function inviteUser(params: InviteUserParams) {
  const auth = await assertRole(["admin"]);
  if (!auth.ok) return { error: auth.error };

  const { email, nom, prenom, role, magasinIds } = params;
  const supabase = createAdminClient();

  // 1. Envoyer l'invitation (Supabase envoie l'email automatiquement)
  // redirectTo pointe vers /login parce que l'invite utilise le flow
  // implicit (token dans le hash #access_token=...). Le hash n'est
  // pas visible côté serveur, donc /auth/callback ne peut pas le lire.
  // /login a un hash handler client-side (détecte type=invite) qui
  // attend que Supabase parse le hash, établit la session, puis
  // redirige vers /set-password avec la session active.
  const { data, error: inviteError } = await supabase.auth.admin.inviteUserByEmail(
    email,
    {
      redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/login`,
    }
  );

  if (inviteError) {
    return { error: inviteError.message };
  }

  const userId = data.user.id;

  // 2. Mettre à jour le profil avec nom, prénom, rôle
  const { error: profileError } = await supabase
    .from("profiles")
    .update({ nom: nom || null, prenom: prenom || null, role })
    .eq("id", userId);

  if (profileError) {
    return { error: profileError.message };
  }

  // 3. Affecter les magasins
  if (magasinIds.length > 0) {
    const { error: magasinError } = await supabase
      .from("user_magasins")
      .insert(magasinIds.map((magasin_id) => ({ user_id: userId, magasin_id })));

    if (magasinError) {
      return { error: magasinError.message };
    }
  }

  return {
    user: {
      id: userId,
      email,
      nom: nom || null,
      prenom: prenom || null,
      role,
      actif: true,
      created_at: new Date().toISOString(),
      last_sign_in_at: null,
      invited_at: new Date().toISOString(),
    },
  };
}

// ─── updateUser ───────────────────────────────────────────────
interface UpdateUserParams {
  userId: string;
  nom: string;
  prenom: string;
  role: Role;
  magasinIds: string[];
}

export async function updateUser(params: UpdateUserParams) {
  const auth = await assertRole(["admin"]);
  if (!auth.ok) return { error: auth.error };

  const { userId, nom, prenom, role, magasinIds } = params;
  const supabase = createAdminClient();

  // 1. Mettre à jour le profil
  const { error: profileError } = await supabase
    .from("profiles")
    .update({ nom: nom || null, prenom: prenom || null, role })
    .eq("id", userId);

  if (profileError) return { error: profileError.message };

  // 2. Recalculer les affectations magasins : supprimer puis réinsérer
  const { error: deleteError } = await supabase
    .from("user_magasins")
    .delete()
    .eq("user_id", userId);

  if (deleteError) return { error: deleteError.message };

  if (magasinIds.length > 0) {
    const { error: insertError } = await supabase
      .from("user_magasins")
      .insert(magasinIds.map((magasin_id) => ({ user_id: userId, magasin_id })));

    if (insertError) return { error: insertError.message };
  }

  return { success: true };
}

// ─── toggleUserActif ──────────────────────────────────────────
export async function toggleUserActif(userId: string, actif: boolean) {
  const auth = await assertRole(["admin"]);
  if (!auth.ok) return { error: auth.error };

  const supabase = createAdminClient();

  const { error } = await supabase
    .from("profiles")
    .update({ actif })
    .eq("id", userId);

  if (error) return { error: error.message };
  return { success: true };
}
