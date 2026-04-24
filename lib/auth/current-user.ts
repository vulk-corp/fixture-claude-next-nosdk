// Fetch unique de l'utilisateur courant + son profil.
//
// Pourquoi React.cache() :
//   Dans le cycle de rendu d'une page (layout + page.tsx enfant), on a plusieurs
//   appelants qui ont besoin de ces mêmes données : le layout (pour la Sidebar),
//   requireRole (pour le gate rôle), et potentiellement la page elle-même.
//   Sans cache, chaque appelant refait auth.getUser() + un select sur profiles →
//   2× à 3× de round-trips Supabase par navigation.
//
//   React.cache() dédoublonne les appels à `getCurrentUser()` dans un même rendu :
//   le premier appelant paie le fetch, les suivants récupèrent instantanément la
//   même promesse en mémoire. La cache est automatiquement purgée en fin de rendu,
//   donc pas de fuite entre requêtes.
//
// Important :
//   - La logique de redirect (login, role gate) reste dans les appelants
//     (requireRole, layout) car cache() ne doit pas avoir d'effet de bord.
//   - assertRole (server actions) n'utilise pas ce helper : il tourne hors d'un
//     cycle de rendu React, donc cache() serait inopérant.
//
// Usage :
//   const data = await getCurrentUser();
//   if (!data) redirect("/login");
//   const { user, profile } = data;

import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import type { Role } from '@/lib/types/database';
import type { User } from '@supabase/supabase-js';

export interface CurrentUserProfile {
  id: string;
  role: Role;
  nom: string | null;
  prenom: string | null;
  actif: boolean;
}

export interface CurrentUserData {
  user: User;
  profile: CurrentUserProfile;
}

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

export const getCurrentUser = cache(async (): Promise<CurrentUserData | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const admin = getAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('id, role, nom, prenom, actif')
    .eq('id', user.id)
    .single<CurrentUserProfile>();

  if (!profile) return null;
  return { user, profile };
});
