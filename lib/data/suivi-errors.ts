// Traduction d'erreurs brutes des server actions Suivi en messages lisibles.
//
// Extrait de TendancesView.tsx / AutresUView.tsx (2 copies identiques).
// Maintenant partagé pour que le hook useSuiviPanel et les 2 Views utilisent
// la même logique — évite la divergence si on ajoute un cas d'erreur.
//
// Stratégie : détection par mot-clé plutôt que par code SQL (PostgREST ne
// remonte pas toujours un code propre à travers la pile).

export type SuiviAction =
  | "suivre"
  | "retirer"
  | "statut"
  | "origine"
  | "responsable"
  | "commentaire";

export function humanizeSuiviError(raw: string, action: SuiviAction): string {
  const msg = raw.toLowerCase();

  // Cas n°1 : RLS refuse l'opération (magasin hors périmètre)
  if (msg.includes("row-level security") || msg.includes("violates")) {
    switch (action) {
      case "suivre":
        return "Impossible de suivre cette tendance : tu n'es pas affecté à ce magasin.";
      case "retirer":
        return "Impossible de retirer ce suivi : droits insuffisants sur ce magasin.";
      case "statut":
        return "Impossible de changer le statut : droits insuffisants.";
      case "origine":
        return "Impossible de changer l'origine : droits insuffisants.";
      case "responsable":
        return "Impossible de changer le responsable : droits insuffisants.";
      case "commentaire":
        return "Impossible d'ajouter un commentaire : droits insuffisants.";
    }
  }

  // Cas n°2 : magasin résolu inconnu côté BDD
  if (msg.includes("magasin introuvable")) {
    return "Magasin introuvable côté base de données — signale-le à l'équipe.";
  }

  // Cas n°3 : clôture sans résumé
  if (msg.includes("résumé d'action") || msg.includes("resume d'action")) {
    return "Une synthèse d'action est requise pour clôturer le suivi.";
  }

  // Fallback générique, spécifique par action
  switch (action) {
    case "suivre":       return `Échec de la mise en suivi : ${raw}`;
    case "retirer":      return `Échec du retrait : ${raw}`;
    case "statut":       return `Échec du changement de statut : ${raw}`;
    case "origine":      return `Échec du changement d'origine : ${raw}`;
    case "responsable":  return `Échec du changement de responsable : ${raw}`;
    case "commentaire":  return `Échec de l'ajout du commentaire : ${raw}`;
  }
}
