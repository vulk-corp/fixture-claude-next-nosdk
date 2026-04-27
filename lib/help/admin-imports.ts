import type { KpiDef, PageGuide } from "./types";

/**
 * Aide contextuelle de la page Administration > Importer des données.
 */

export const ADMIN_IMPORTS_KPIS = {
  semainesImportees: {
    title: "Semaines importées",
    definition: "Nombre de semaines avec un import réussi (statut OK) sur l'année courante.",
    formula: `COUNT(uploads WHERE statut = 'ok' AND annee = year(now()))`,
    example: "S1 à S17 importées sur 2026 → 17 semaines.",
    retenir:
      "Doit suivre le calendrier : si on est en S17 et qu'on a 14 imports, il manque 3 semaines.",
  },

  dernierImport: {
    title: "Dernier import",
    definition: "Semaine et année du dernier import OK, avec son auteur.",
    formula: `MAX(annee, semaine) WHERE statut = 'ok'`,
    example: "Dernier import : S17 2026, par Nico Venet.",
    retenir:
      "Doit être à S-1 maximum (les flux remontent J+5). Au-delà, alerter l'uploader.",
  },

  lignesEnBase: {
    title: "Lignes de CA en base",
    definition: "Volume total de lignes (granulométrie magasin × secteur × famille × semaine) stockées.",
    formula: `COUNT(ca_data)`,
    example: "~120k lignes (10 magasins × ~50 familles × 2 ans × 52 semaines).",
    retenir:
      "Référence pour la perf. Un nombre qui explose anormalement = doublons dans un import à corriger.",
  },

  famillesAuto: {
    title: "Familles auto-créées",
    definition:
      "Familles découvertes dans un import sans correspondance dans le référentiel — créées automatiquement et à valider.",
    formula: `COUNT(familles_caisse WHERE auto_created = true)`,
    example: "3 familles auto créées : « LIQ-PROMO », « DPH NEW », « CAVE-PRIVATE ».",
    retenir:
      "À review systématiquement : soit valider et nommer proprement, soit corriger la source.",
  },
} satisfies Record<string, KpiDef>;

export type AdminImportsKpiKey = keyof typeof ADMIN_IMPORTS_KPIS;

export const ADMIN_IMPORTS_GUIDE: PageGuide = {
  titre: "Importer des données",
  objectif:
    "Charger les données de chiffre d'affaires hebdomadaires, valider les hiérarchies secteur/famille, monitorer les imports passés.",
  termes: [
    { tag: "annee/semaine", def: "Norme ISO 8601. S1-S52 (ou S53 années bissextiles)." },
    {
      tag: "statut",
      def: "État de l'import : ok / en_cours / erreur_parse / erreur_import.",
    },
    {
      tag: "matching",
      def: "Rapprochement (magasin nom_uperf, secteur, famille_caisse) avec le référentiel.",
    },
    {
      tag: "auto_created",
      def: "Famille créée à la volée par l'import. Nécessite une validation métier.",
    },
    {
      tag: "fichier .xlsx",
      def: "Format attendu. Colonnes : magasin, secteur, famille_caisse, ca, annee, semaine.",
    },
  ],
  quandAgir: [
    {
      trigger: "Statut import = erreur_parse",
      action:
        "Re-checker le format du fichier (encoding UTF-8, colonnes obligatoires, types numériques).",
    },
    {
      trigger: "Familles auto-créées détectées",
      action:
        "Aller dans le référentiel famille, valider (renommer / fusionner) ou corriger la source du flux.",
    },
    {
      trigger: "Pas d'import depuis > 8 jours",
      action: "Vérifier le calendrier de l'uploader. Risque de retard sur la consolidation hebdo.",
    },
  ],
};
