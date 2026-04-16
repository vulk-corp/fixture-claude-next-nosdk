/**
 * Script d'import one-shot : ca_data.json → Supabase
 *
 * Usage :
 *   npx tsx scripts/import-ca-data.ts
 *
 * Pré-requis :
 *   - Variables d'env NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY
 *     (lues depuis .env.local via dotenv)
 *   - Tables créées via les migrations 001 + 002
 *
 * Ce que fait le script :
 *   1. Lit lib/data/ca_data.json
 *   2. Extrait les référentiels filieres / secteurs / familles_caisse
 *   3. Upsert dans les 3 tables de référence
 *   4. Construit le mapping texte → id
 *   5. Insère les lignes ca_data par batch de 500
 */

import * as fs   from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

// ─── Config ──────────────────────────────────────────────────────────────────
dotenv.config({ path: path.resolve(__dirname, '../.env.local') });

const SUPABASE_URL      = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE  = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const JSON_PATH         = path.resolve(__dirname, '../lib/data/ca_data.json');
const BATCH_SIZE        = 500;

if (!SUPABASE_URL || !SUPABASE_SERVICE) {
  console.error('❌  NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY manquant dans .env.local');
  process.exit(1);
}

// ─── Types ────────────────────────────────────────────────────────────────────
interface RawRow {
  annee: number;
  semaine: number;
  date_debut: string;
  magasin: string;
  filiere: string | null;
  secteur: string | null;
  famille_caisse: string | null;
  ca: number;
}

// ─── Utilitaires ─────────────────────────────────────────────────────────────
function log(msg: string) { process.stdout.write(msg + '\n'); }
function progress(current: number, total: number, label: string) {
  const pct = Math.round((current / total) * 100);
  process.stdout.write(`\r  ${label} : ${current}/${total} (${pct}%)`);
  if (current === total) process.stdout.write('\n');
}

async function upsertMany<T extends Record<string, unknown>>(
  supabase: SupabaseClient,
  table: string,
  rows: T[],
  conflictOn: string,
): Promise<void> {
  if (rows.length === 0) return;
  const { error } = await supabase
    .from(table)
    .upsert(rows, { onConflict: conflictOn, ignoreDuplicates: true });
  if (error) throw new Error(`upsert ${table}: ${error.message}`);
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  log('\n🚀  Import ca_data.json → Supabase\n');

  // 1. Lecture du JSON
  log('📂  Lecture du JSON…');
  const raw: RawRow[] = JSON.parse(fs.readFileSync(JSON_PATH, 'utf-8'));
  log(`   ${raw.length.toLocaleString('fr-FR')} lignes chargées`);

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE, {
    auth: { persistSession: false },
  });

  // ─── 2. Référentiel filieres ────────────────────────────────────────────────
  log('\n📁  Insertion des filières…');
  const filiereSet = new Set(raw.map((r) => r.filiere).filter(Boolean) as string[]);
  const filiereRows = [...filiereSet].sort().map((code) => ({ code, libelle: code }));
  await upsertMany(supabase, 'filieres', filiereRows, 'code');
  log(`   ${filiereRows.length} filières insérées`);

  // Récupérer les IDs
  const { data: filiereData, error: fe } = await supabase
    .from('filieres').select('id, code');
  if (fe) throw new Error(`fetch filieres: ${fe.message}`);
  const filiereIdMap: Record<string, number> = {};
  (filiereData ?? []).forEach((r) => { filiereIdMap[r.code] = r.id; });

  // ─── 3. Référentiel secteurs ────────────────────────────────────────────────
  log('\n📁  Insertion des secteurs…');
  // Paires (filiere, secteur) uniques — on utilise la première filiere trouvée pour chaque secteur
  const secteurMap: Record<string, string | null> = {};
  raw.forEach((r) => {
    if (r.secteur && !(r.secteur in secteurMap)) {
      secteurMap[r.secteur] = r.filiere;
    }
  });

  // Construire les lignes avec filiere_id
  // Si un secteur n'a pas de filiere dans le JSON, on crée une filière "AUTRE"
  const secteursWithoutFiliere = Object.entries(secteurMap).filter(([, f]) => !f);
  if (secteursWithoutFiliere.length > 0) {
    log(`   ⚠️  ${secteursWithoutFiliere.length} secteurs sans filière → filière "AUTRE" créée`);
    await upsertMany(supabase, 'filieres', [{ code: 'AUTRE', libelle: 'Autre' }], 'code');
    const { data: autreData } = await supabase.from('filieres').select('id').eq('code', 'AUTRE').single();
    if (autreData) filiereIdMap['AUTRE'] = autreData.id;
  }

  const secteurRows = Object.entries(secteurMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, filiere]) => ({
      code,
      libelle: code,
      filiere_id: filiereIdMap[filiere ?? 'AUTRE'],
    }));

  await upsertMany(supabase, 'secteurs', secteurRows, 'filiere_id, code');
  log(`   ${secteurRows.length} secteurs insérés`);

  const { data: secteurData, error: se } = await supabase
    .from('secteurs').select('id, code');
  if (se) throw new Error(`fetch secteurs: ${se.message}`);
  const secteurIdMap: Record<string, number> = {};
  (secteurData ?? []).forEach((r) => { secteurIdMap[r.code] = r.id; });

  // ─── 4. Référentiel familles_caisse ─────────────────────────────────────────
  log('\n📁  Insertion des familles de caisse…');
  // Paires (secteur, famille) uniques
  const familleMap: Record<string, string | null> = {}; // famille → secteur
  raw.forEach((r) => {
    if (r.famille_caisse && !(r.famille_caisse in familleMap)) {
      familleMap[r.famille_caisse] = r.secteur;
    }
  });

  const familleRows = Object.entries(familleMap)
    .filter(([, s]) => s && secteurIdMap[s] !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, secteur]) => ({
      code,
      libelle: code,
      secteur_id: secteurIdMap[secteur!],
    }));

  await upsertMany(supabase, 'familles_caisse', familleRows, 'secteur_id, code');
  log(`   ${familleRows.length} familles insérées`);

  const { data: familleData, error: fae } = await supabase
    .from('familles_caisse').select('id, code');
  if (fae) throw new Error(`fetch familles_caisse: ${fae.message}`);
  const familleIdMap: Record<string, number> = {};
  (familleData ?? []).forEach((r) => { familleIdMap[r.code] = r.id; });

  // ─── 5. Vider la table ca_data (si re-import) ────────────────────────────────
  log('\n🗑️   Nettoyage de ca_data…');
  const { error: de } = await supabase.from('ca_data').delete().gt('id', 0);
  if (de) throw new Error(`delete ca_data: ${de.message}`);
  log('   Table ca_data vidée');

  // ─── 6. Insertion par batch ──────────────────────────────────────────────────
  log('\n📤  Insertion des lignes ca_data…');
  const total  = raw.length;
  let inserted = 0;

  for (let i = 0; i < total; i += BATCH_SIZE) {
    const batch = raw.slice(i, i + BATCH_SIZE).map((r) => ({
      annee:              r.annee,
      semaine:            r.semaine,
      date_debut:         r.date_debut,
      magasin:            r.magasin,
      filiere_id:         r.filiere    ? filiereIdMap[r.filiere]    ?? null : null,
      secteur_id:         r.secteur    ? secteurIdMap[r.secteur]    ?? null : null,
      famille_caisse_id:  r.famille_caisse ? familleIdMap[r.famille_caisse] ?? null : null,
      ca:                 r.ca,
    }));

    const { error: ie } = await supabase.from('ca_data').insert(batch);
    if (ie) throw new Error(`insert ca_data (batch ${i}–${i + BATCH_SIZE}): ${ie.message}`);

    inserted += batch.length;
    progress(inserted, total, 'ca_data');
  }

  log(`\n✅  Import terminé — ${inserted.toLocaleString('fr-FR')} lignes insérées dans ca_data`);
  log('\n💡  Tu peux maintenant supprimer lib/data/ca_data.json du repo.\n');
}

main().catch((err) => {
  console.error('\n❌  Erreur :', err.message);
  process.exit(1);
});
