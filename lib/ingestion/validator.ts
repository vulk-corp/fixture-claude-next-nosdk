// ─── Validator UPERF ─────────────────────────────────────────────────────────
//
// Prend un ParsedFile + un client Supabase, et produit un ValidationReport
// qui répond aux questions avant commit :
//
//   1. Chaque magasin UPERF du fichier est-il mappé en BDD via magasins.nom_uperf ?
//      → sinon, propose des suggestions fuzzy (Sørensen-Dice).
//   2. Chaque tuple (filière, secteur, famille) existe-t-il déjà ?
//      → sinon, classé "new" (sera auto-créé au commit).
//   3. Y a-t-il des anomalies (CA négatif, doublons) ?
//   4. Des données existent-elles déjà pour (annee, semaine) si fournis ?
//      (filet de sécurité avant écrasement par le commit)
//
// Le validator NE modifie PAS la BDD. Il lit seulement.
// Nécessite un client Supabase avec privilèges de lecture sur :
//   magasins, filieres, secteurs, familles_caisse, ca_data
// En preprod, utiliser la service_role_key pour bypasser la RLS.
// ─────────────────────────────────────────────────────────────────────────────

import type { SupabaseClient } from '@supabase/supabase-js';
import { diceCoefficient, normalizeName } from './fuzzy';
import type {
  FamilleMatchExisting,
  FamilleMatchNew,
  MagasinMatchRecognized,
  MagasinMatchUnknown,
  MagasinSuggestion,
  ParsedFile,
  ValidationReport,
  ValidationWarning,
} from './types';

/** Seuil en dessous duquel on ne propose pas une suggestion fuzzy (bruit). */
const FUZZY_MIN_SCORE = 0.5;

/** Nombre maximum de suggestions par magasin inconnu. */
const FUZZY_MAX_SUGGESTIONS = 3;

// ─── Types internes pour les données BDD chargées ──────────────────────────

interface MagasinRow {
  id: string;
  nom: string;
  nom_uperf: string | null;
}

interface FamilleJoinedRow {
  id: number;
  code: string;
  secteur_code: string;
  filiere_code: string;
}

// ─── Options et fonction principale ────────────────────────────────────────

export interface ValidateOptions {
  /** Si fourni avec semaine, active le filet de sécurité "données existantes". */
  annee?: number;
  /** Si fourni avec annee, active le filet de sécurité "données existantes". */
  semaine?: number;
}

/**
 * Valide un ParsedFile contre l'état de la BDD.
 * Ne modifie pas la BDD.
 */
export async function validateParsedFile(
  parsed: ParsedFile,
  supabase: SupabaseClient,
  options: ValidateOptions = {},
): Promise<ValidationReport> {
  // ─── 1. Charger les magasins ────────────────────────────────────────────
  const { data: magasinsData, error: magErr } = await supabase
    .from('magasins')
    .select('id, nom, nom_uperf')
    .eq('archived', false);

  if (magErr) {
    throw new Error(`Erreur chargement magasins : ${magErr.message}`);
  }
  const magasins = (magasinsData ?? []) as MagasinRow[];

  // ─── 2. Charger les familles_caisse avec leur secteur + filière ─────────
  // On utilise la jointure Supabase (resource embedding) pour récupérer
  // secteurs.code et filieres.code en une seule requête.
  const { data: famillesData, error: famErr } = await supabase
    .from('familles_caisse')
    .select('id, code, secteurs!inner(code, filieres!inner(code))');

  if (famErr) {
    throw new Error(`Erreur chargement familles_caisse : ${famErr.message}`);
  }

  // Supabase retourne la relation "secteurs" soit comme objet soit comme
  // tableau selon le schéma détecté — on gère les 2 cas.
  const familles: FamilleJoinedRow[] = (famillesData ?? []).map(
    (f: {
      id: number;
      code: string;
      secteurs:
        | { code: string; filieres: { code: string } | { code: string }[] }
        | { code: string; filieres: { code: string } | { code: string }[] }[];
    }) => {
      const secteur = Array.isArray(f.secteurs) ? f.secteurs[0] : f.secteurs;
      const filiere = Array.isArray(secteur.filieres)
        ? secteur.filieres[0]
        : secteur.filieres;
      return {
        id: f.id,
        code: f.code,
        secteur_code: secteur.code,
        filiere_code: filiere.code,
      };
    },
  );

  // ─── 3. Matcher les magasins ─────────────────────────────────────────────
  // Map "nom_uperf normalisé" → magasin, pour le match exact.
  const byNomUperf = new Map<string, MagasinRow>();
  for (const m of magasins) {
    if (m.nom_uperf) {
      byNomUperf.set(normalizeName(m.nom_uperf), m);
    }
  }

  const recognized: MagasinMatchRecognized[] = [];
  const unknown: MagasinMatchUnknown[] = [];

  for (const nomUperf of parsed.magasinsUperf) {
    const exact = byNomUperf.get(normalizeName(nomUperf));
    if (exact) {
      recognized.push({
        nom_uperf: nomUperf,
        magasin_id: exact.id,
        nom_officiel: exact.nom,
      });
      continue;
    }

    // Fuzzy : on compare au nom officiel ET au nom_uperf (au cas où typo
    // dans la saisie manuelle de nom_uperf côté admin).
    const scored = magasins
      .map<MagasinSuggestion>((m) => ({
        magasin_id: m.id,
        nom_officiel: m.nom,
        nom_uperf_existant: m.nom_uperf ?? null,
        score: Math.max(
          diceCoefficient(nomUperf, m.nom),
          m.nom_uperf ? diceCoefficient(nomUperf, m.nom_uperf) : 0,
        ),
      }))
      .filter((s) => s.score >= FUZZY_MIN_SCORE)
      .sort((a, b) => b.score - a.score)
      .slice(0, FUZZY_MAX_SUGGESTIONS);

    unknown.push({ nom_uperf: nomUperf, suggestions: scored });
  }

  // ─── 4. Matcher les familles de caisse ───────────────────────────────────
  // Clé = "FILIERE||SECTEUR||FAMILLE" (codes normalisés en majuscules/trim).
  const famKey = (f: string, s: string, c: string) =>
    `${f.trim().toUpperCase()}||${s.trim().toUpperCase()}||${c.trim().toUpperCase()}`;

  const existingFamKeys = new Set<string>();
  const existingFamById = new Map<string, number>();
  const existingSecteurs = new Set<string>(); // "FILIERE||SECTEUR"
  const existingFilieres = new Set<string>(); // "FILIERE"

  for (const f of familles) {
    const k = famKey(f.filiere_code, f.secteur_code, f.code);
    existingFamKeys.add(k);
    existingFamById.set(k, f.id);
    existingSecteurs.add(`${f.filiere_code.toUpperCase()}||${f.secteur_code.toUpperCase()}`);
    existingFilieres.add(f.filiere_code.toUpperCase());
  }

  // Tuples uniques présents dans le fichier parsé
  const uniqueFamiliesInFile = new Map<string, { filiere: string; secteur: string; famille_caisse: string }>();
  for (const row of parsed.rows) {
    const k = famKey(row.filiere, row.secteur, row.famille_caisse);
    if (!uniqueFamiliesInFile.has(k)) {
      uniqueFamiliesInFile.set(k, {
        filiere: row.filiere,
        secteur: row.secteur,
        famille_caisse: row.famille_caisse,
      });
    }
  }

  const existingFamilles: FamilleMatchExisting[] = [];
  const newFamilles: FamilleMatchNew[] = [];

  for (const [k, f] of uniqueFamiliesInFile) {
    const id = existingFamById.get(k);
    if (id !== undefined) {
      existingFamilles.push({ ...f, famille_caisse_id: id });
    } else {
      newFamilles.push({
        ...f,
        filiere_exists: existingFilieres.has(f.filiere.trim().toUpperCase()),
        secteur_exists: existingSecteurs.has(
          `${f.filiere.trim().toUpperCase()}||${f.secteur.trim().toUpperCase()}`,
        ),
      });
    }
  }

  // ─── 5. Warnings : CA négatif + doublons dans le fichier ────────────────
  const warnings: ValidationWarning[] = [];
  const seenRowKeys = new Set<string>();

  for (const row of parsed.rows) {
    const rowKey = `${row.magasin_uperf}||${famKey(row.filiere, row.secteur, row.famille_caisse)}`;

    if (seenRowKeys.has(rowKey)) {
      warnings.push({
        type: 'duplicate',
        magasin_uperf: row.magasin_uperf,
        filiere: row.filiere,
        secteur: row.secteur,
        famille_caisse: row.famille_caisse,
        message: `Doublon détecté dans le fichier (même magasin × famille apparaît plusieurs fois).`,
      });
    }
    seenRowKeys.add(rowKey);

    if (row.ca < 0) {
      warnings.push({
        type: 'negative_ca',
        magasin_uperf: row.magasin_uperf,
        filiere: row.filiere,
        secteur: row.secteur,
        famille_caisse: row.famille_caisse,
        message: `CA négatif : ${row.ca.toFixed(2)} € (probable retour ou correction).`,
      });
    }
  }

  // ─── 6. Filet de sécurité : données existantes pour (annee, semaine) ────
  let existingData: ValidationReport['existingData'] = null;
  if (options.annee !== undefined && options.semaine !== undefined) {
    const recognizedNomsOfficiels = recognized.map((r) => r.nom_officiel);

    // Si aucun magasin reconnu, on skippe la query (rien à écraser)
    if (recognizedNomsOfficiels.length > 0) {
      const { count, error: countErr } = await supabase
        .from('ca_data')
        .select('magasin', { count: 'exact', head: false })
        .eq('annee', options.annee)
        .eq('semaine', options.semaine)
        .in('magasin', recognizedNomsOfficiels);

      if (countErr) {
        throw new Error(`Erreur vérif données existantes : ${countErr.message}`);
      }

      // Fetch distinct des magasins concernés (pour l'UI)
      const { data: existingMagData } = await supabase
        .from('ca_data')
        .select('magasin')
        .eq('annee', options.annee)
        .eq('semaine', options.semaine)
        .in('magasin', recognizedNomsOfficiels);

      const magasinsTouches = Array.from(
        new Set((existingMagData ?? []).map((r: { magasin: string }) => r.magasin)),
      );

      existingData = {
        annee: options.annee,
        semaine: options.semaine,
        rowCount: count ?? 0,
        magasins: magasinsTouches,
      };
    } else {
      existingData = {
        annee: options.annee,
        semaine: options.semaine,
        rowCount: 0,
        magasins: [],
      };
    }
  }

  // ─── 7. Totaux ───────────────────────────────────────────────────────────
  const caParMagasinUperf: Record<string, number> = {};
  for (const row of parsed.rows) {
    caParMagasinUperf[row.magasin_uperf] = (caParMagasinUperf[row.magasin_uperf] ?? 0) + row.ca;
  }

  return {
    magasins: { recognized, unknown },
    familles: { existing: existingFamilles, new: newFamilles },
    warnings,
    existingData,
    totals: {
      rowsTotal: parsed.rows.length,
      magasinsRecognized: recognized.length,
      magasinsUnknown: unknown.length,
      famillesExisting: existingFamilles.length,
      famillesNew: newFamilles.length,
      caParMagasinUperf,
    },
    canCommit: unknown.length === 0,
  };
}
