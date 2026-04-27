/**
 * Types de l'aide contextuelle (tooltips "?" + panneau "Guide de la page").
 *
 * Source unique : un fichier `lib/help/<page>.ts` exporte des constantes
 * typées avec ces types et la même clé est consommée par
 *   - le composant qui affiche la donnée (KpiCard, header de colonne, …)
 *   - le composant <HelpButton> qui ouvre le tooltip
 *   - le composant <PageGuide> qui ouvre le panneau latéral
 *
 * Voir `nextjs-app/docs/guide-aide-contextuelle.md` pour le design system
 * et les règles de rédaction des contenus.
 */

/** Tooltip "?" attaché à un KPI, une colonne, un bloc chiffré. */
export interface KpiDef {
  /** Titre affiché en haut du tooltip. Court, en français. */
  title: string;
  /** Définition factuelle, 1 phrase si possible. */
  definition: string;
  /** Formule ou logique de calcul. Texte multi-lignes (mono). */
  formula: string;
  /** Exemple chiffré concret avec noms de magasins réels. */
  example: string;
  /** Insight opérationnel — 1 phrase actionnable. */
  retenir: string;
}

/** Terme du glossaire affiché dans le panneau Guide. */
export interface GuideTerme {
  tag: string;
  def: string;
}

/** Alerte "Quand agir" — seuil + action concrète. */
export interface GuideAlerte {
  trigger: string;
  action: string;
}

/** Contenu du panneau "Guide de la page". */
export interface PageGuide {
  titre: string;
  objectif: string;
  termes: GuideTerme[];
  quandAgir: GuideAlerte[];
}
