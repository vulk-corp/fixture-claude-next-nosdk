"use server";

import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { SeuilsConfig, SeuilOverride } from "@/lib/data/types";
import { DEFAULT_SEUILS } from "@/lib/data/types";

// Client admin (service role) — bypass RLS, utilisé uniquement côté serveur
// Même pattern que users.ts pour la vérification de rôle et les mutations.
function createAdminClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}

// ─── Types locaux (shapes attendus depuis Supabase) ───────────────────────────
// Le client typé @supabase/supabase-js v2.49 avec un Database manuel peut parfois
// résoudre les arguments mutants (.update/.insert) en `never` quand le schéma est
// inféré via un generic complexe. On utilise `as any` uniquement sur ces arguments,
// tout en conservant des types locaux explicites pour la lisibilité et la sécurité.

type SeuilsConfigRow = {
  z_court_terme: string; // numeric → string via PostgREST
  z_long_terme: string;
  fenetre_glissante: number;
  streak_orange: number;
  streak_rouge: number;
};

type OverrideRow = {
  z_court_terme: string | null;
  z_long_terme: string | null;
  fenetre_glissante: number | null;
  streak_orange: number | null;
  streak_rouge: number | null;
  secteurs: { code: string } | null;        // many-to-one → objet (code, pas libellé)
  familles_caisse: { code: string } | null; // many-to-one nullable (code, pas libellé)
};

type RefRow = { id: number; code: string };

// Helper : extrait data/error avec typage explicite, contourne les inférences
// `never` du client générique quand le Database type manuel n'est pas résolu.
function unwrap<T>(result: {
  data: unknown;
  error: { message: string } | null;
}): { data: T | null; error: { message: string } | null } {
  return result as unknown as {
    data: T | null;
    error: { message: string } | null;
  };
}

// ─── Lecture ──────────────────────────────────────────────────────────────────

/**
 * Charge les seuils depuis Supabase (seuils_config + seuils_overrides avec JOIN).
 * Retourne DEFAULT_SEUILS si Supabase est inaccessible ou l'utilisateur non connecté.
 */
export async function getSeuils(): Promise<SeuilsConfig> {
  // Client admin (service role) pour bypasser RLS et éviter la récursion infinie :
  // la politique admin_write_seuils_config (FOR ALL) évalue auth.uid() → profiles,
  // dont la RLS évalue profiles → boucle infinie avec le client session.
  const admin = createAdminClient();

  // 1. Config globale (singleton id = 1)
  const { data: config, error: configError } = unwrap<SeuilsConfigRow>(
    await admin
      .from("seuils_config")
      .select("z_court_terme, z_long_terme, fenetre_glissante, streak_orange, streak_rouge")
      .eq("id", 1)
      .single()
  );

  if (configError || !config) {
    console.error("[getSeuils] config:", configError?.message ?? "row manquante");
    return DEFAULT_SEUILS;
  }

  // 2. Overrides avec codes secteur/famille (JOIN PostgREST via FK déclaré dans les Relationships)
  const { data: rawOverrides, error: overridesError } = unwrap<OverrideRow[]>(
    await admin
      .from("seuils_overrides")
      .select(
        "z_court_terme, z_long_terme, fenetre_glissante, streak_orange, streak_rouge, secteurs(code), familles_caisse(code)"
      )
  );

  if (overridesError) {
    console.error("[getSeuils] overrides:", overridesError.message);
  }

  const overrides: SeuilOverride[] = (rawOverrides ?? [])
    .map((row) => ({
      secteur: row.secteurs?.code ?? "",
      famille_caisse: row.familles_caisse?.code ?? null,
      zCourtTerme: row.z_court_terme != null ? Number(row.z_court_terme) : null,
      zLongTerme: row.z_long_terme != null ? Number(row.z_long_terme) : null,
      fenetreGlissante: row.fenetre_glissante ?? null,
      streakOrange: row.streak_orange ?? null,
      streakRouge: row.streak_rouge ?? null,
    }))
    .filter((o) => o.secteur !== "");

  return {
    zCourtTerme: Number(config.z_court_terme),
    zLongTerme: Number(config.z_long_terme),
    fenetreGlissante: config.fenetre_glissante,
    streakOrange: config.streak_orange,
    streakRouge: config.streak_rouge,
    overrides,
  };
}

// ─── Écriture ─────────────────────────────────────────────────────────────────

/**
 * Persiste les seuils dans Supabase.
 * — Met à jour seuils_config (singleton id = 1).
 * — Remplace intégralement seuils_overrides (delete + insert).
 * — Seuls les admins peuvent écrire (vérification explicite + RLS).
 */
export async function saveSeuils(
  seuils: SeuilsConfig
): Promise<{ error?: string }> {
  // 1. Vérifier l'authentification via le client session (cookies)
  const sessionClient = await createClient();
  const {
    data: { user },
  } = await sessionClient.auth.getUser();

  if (!user) return { error: "Non authentifié." };

  // 2. Client admin (service role) pour :
  //    a) vérifier le rôle sans contrainte RLS sur profiles
  //    b) effectuer les mutations sur seuils_config / seuils_overrides
  //    Même pattern que users.ts — les RLS sur profiles bloquent la lecture
  //    du rôle via le client session dans le contexte Server Action.
  const admin = createAdminClient();

  const { data: profile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin") {
    return {
      error:
        "Permission refusée : seuls les administrateurs peuvent modifier les seuils.",
    };
  }

  // Alias `any` pour les mutations : le client @supabase/supabase-js non typé
  // (admin) n'a pas de Database generic → pas d'inférence `never`.
  const sbMut = admin as unknown as ReturnType<typeof createAdminClient>;

  // 1. Mise à jour config globale
  const { error: configError } = (await sbMut
    .from("seuils_config")
    .update({
      z_court_terme: seuils.zCourtTerme,
      z_long_terme: seuils.zLongTerme,
      fenetre_glissante: seuils.fenetreGlissante,
      streak_orange: seuils.streakOrange,
      streak_rouge: seuils.streakRouge,
      updated_by: user.id,
    })
    .eq("id", 1)) as { error: { message: string } | null };

  if (configError) return { error: configError.message };

  // 2. Remplacement complet des overrides (delete all + insert)
  const { error: deleteError } = (await sbMut
    .from("seuils_overrides")
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000")) as {
    error: { message: string } | null;
  };

  if (deleteError) return { error: deleteError.message };

  if (!seuils.overrides.length) return {};

  // Résoudre codes → IDs dans le référentiel
  // SeuilOverride.secteur et .famille_caisse stockent des codes (cohérent avec CaRow)
  const secteurCodes = [...new Set(seuils.overrides.map((o) => o.secteur))];

  const { data: secteursData, error: secteursError } = unwrap<RefRow[]>(
    await admin
      .from("secteurs")
      .select("id, code")
      .in("code", secteurCodes)
  );

  if (secteursError) return { error: secteursError.message };

  const familleCodes = seuils.overrides
    .map((o) => o.famille_caisse)
    .filter((f): f is string => f !== null);

  let famillesData: RefRow[] = [];
  if (familleCodes.length > 0) {
    const { data: fd, error: famillesError } = unwrap<RefRow[]>(
      await admin
        .from("familles_caisse")
        .select("id, code")
        .in("code", familleCodes)
    );
    if (famillesError) return { error: famillesError.message };
    famillesData = fd ?? [];
  }

  const secteurMap = new Map((secteursData ?? []).map((s) => [s.code, s.id]));
  const familleMap = new Map(famillesData.map((f) => [f.code, f.id]));

  const rows = seuils.overrides
    .map((o) => {
      const secteur_id = secteurMap.get(o.secteur);
      if (!secteur_id) return null; // secteur inconnu du référentiel → ignoré
      return {
        secteur_id,
        famille_caisse_id: o.famille_caisse
          ? (familleMap.get(o.famille_caisse) ?? null)
          : null,
        z_court_terme: o.zCourtTerme ?? null,
        z_long_terme: o.zLongTerme ?? null,
        fenetre_glissante: o.fenetreGlissante ?? null,
        streak_orange: o.streakOrange ?? null,
        streak_rouge: o.streakRouge ?? null,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  if (rows.length === 0) return {};

  const { error: insertError } = (await sbMut
    .from("seuils_overrides")
    .insert(rows)) as { error: { message: string } | null };

  if (insertError) return { error: insertError.message };

  return {};
}
