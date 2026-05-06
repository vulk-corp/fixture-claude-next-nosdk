"use client";

// PostHog — identification du user après login.
//
// Pourquoi un composant dédié :
//   L'identification a besoin du user (côté serveur via getCurrentUser)
//   et de posthog-js (côté client). On résout ça en lisant les données
//   serveur dans le layout et en les passant en props à ce client component
//   qui appelle posthog.identify() au mount.
//
// Pourquoi pas de groupes magasins ici :
//   Un user a souvent N magasins (groupement). Le "magasin courant" dépend
//   de la page (filtres, sélection). On gérera les groupes via
//   posthog.group('magasin', magasinId) au niveau des pages/events métier
//   en phase 2 (table events Supabase).

import { useEffect } from "react";
import { usePostHog } from "posthog-js/react";

interface Props {
  userId: string;
  email: string | null;
  role: string;
  prenom: string | null;
  nom: string | null;
}

export function PostHogIdentify({
  userId,
  email,
  role,
  prenom,
  nom,
}: Props) {
  const ph = usePostHog();

  useEffect(() => {
    if (!ph) return;
    // identify() est idempotent : si distinct_id n'a pas changé, c'est un
    // simple update des person properties.
    ph.identify(userId, {
      email: email ?? undefined,
      role,
      prenom: prenom ?? undefined,
      nom: nom ?? undefined,
    });
  }, [ph, userId, email, role, prenom, nom]);

  return null;
}
