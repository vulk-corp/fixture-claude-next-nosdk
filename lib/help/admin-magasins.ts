import type { KpiDef, PageGuide } from "./types";

/**
 * Aide contextuelle de la page Administration > Gestion des magasins.
 */

export const ADMIN_MAGASINS_KPIS = {
  totalMagasins: {
    title: "Total magasins",
    definition: "Nombre total de magasins enregistrés dans la base, tous statuts confondus.",
    formula: `COUNT(magasins)`,
    example: "13 magasins enregistrés : 10 Sageau + 3 Autres U benchmark.",
    retenir: "Compteur référentiel. Pas de filtre actif/inactif ici, c'est volontaire.",
  },

  monGroupement: {
    title: "Mon groupement",
    definition: "Nombre de magasins appartenant à mon groupement (Sageau).",
    formula: `COUNT(magasins WHERE appartenance = 'groupement')`,
    example: "10 magasins dans le groupement Sageau.",
    retenir:
      "Détermine le périmètre des KPIs Dashboard et de la page Tendances > Nos magasins.",
  },

  donneesOk: {
    title: "Données OK",
    definition: "Magasins dont l'ingestion CA fonctionne correctement (matching + dernière import récente).",
    formula: `COUNT(magasins WHERE dataStatus = 'ok')`,
    example: "9 magasins avec données OK cette semaine.",
    retenir: "Devrait être proche de 100% des magasins actifs. Tout écart = à investiguer.",
  },

  aRaccorder: {
    title: "À raccorder / en retard",
    definition:
      "Magasins avec un problème d'ingestion : nom_uperf qui ne match pas, données manquantes, retard d'import.",
    formula: `COUNT(magasins WHERE dataStatus IN ('en_attente','probleme','raccord_manquant'))`,
    example:
      "1 magasin avec un nom_uperf qui ne correspond pas au flux source → données non rapatriées.",
    retenir:
      "Bloque la cohérence des KPIs. À traiter en priorité — corriger nom_uperf ou relancer l'import.",
  },
} satisfies Record<string, KpiDef>;

export type AdminMagasinsKpiKey = keyof typeof ADMIN_MAGASINS_KPIS;

export const ADMIN_MAGASINS_GUIDE: PageGuide = {
  titre: "Gestion des magasins",
  objectif:
    "Centraliser le référentiel magasins : configuration des clés d'ingestion (nom_uperf), affiliation au groupement, statut actif/inactif.",
  termes: [
    {
      tag: "nom_uperf",
      def: "Clé d'ingestion utilisée pour rapprocher les lignes du flux CA avec le magasin.",
    },
    {
      tag: "appartenance",
      def: "« groupement » (Sageau, KPIs scopés) vs « autre » (benchmark Autres U).",
    },
    {
      tag: "dataStatus",
      def: "État ingestion : ok, en_attente, problème, raccord_manquant.",
    },
    {
      tag: "actif",
      def: "Soft-delete. Inactif = exclu des calculs courants mais conservé pour l'historique.",
    },
  ],
  quandAgir: [
    {
      trigger: "Nouveau magasin ajouté au groupement",
      action: "Renseigner nom_uperf + appartenance, vérifier le matching après le 1er import.",
    },
    {
      trigger: "dataStatus en problème",
      action:
        "Vérifier orthographe nom_uperf vs source flux. Relancer l'import depuis Admin > Imports.",
    },
    {
      trigger: "Magasin fermé / cédé",
      action: "Passer actif = false (soft-delete). Ne PAS supprimer pour préserver l'historique.",
    },
  ],
};
