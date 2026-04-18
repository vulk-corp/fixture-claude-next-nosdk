/**
 * Script CLI de test du commit — ⚠️  MODIFIE LA BDD preprod.
 *
 * Usage :
 *   npx tsx scripts/test-commit.ts <path/to/file.xlsx> <annee> <semaine> [user_id]
 *
 * Exemple :
 *   npx tsx scripts/test-commit.ts tmp/sample-CA.xlsx 2026 1
 *
 * Pour lancer sans user_id : utilise un uuid fictif pour le test
 * (la colonne ca_uploads.user_id est nullable ON DELETE SET NULL).
 *
 * Pipeline :
 *   1. parse(file)                 → ParsedFile
 *   2. validate(parsed, supabase)  → ValidationReport
 *   3. commit(parsed, report, ...) → CommitResult
 *
 * Vérifications post-commit :
 *   - rows_inserted === parsed.rows.length
 *   - familles_created === report.familles.new.length
 *   - Sélectionne 3 rows aléatoires dans ca_data pour valider l'écriture
 *
 * Pour nettoyer après test :
 *   DELETE FROM ca_data WHERE annee = <annee> AND semaine = <semaine>;
 *   DELETE FROM ca_uploads WHERE annee = <annee> AND semaine = <semaine>;
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { parseExcelFile } from '../lib/ingestion/excel-parser';
import { validateParsedFile } from '../lib/ingestion/validator';
import { commitValidatedFile } from '../lib/ingestion/commit';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

async function main() {
  const input = process.argv[2];
  const anneeArg = process.argv[3];
  const semaineArg = process.argv[4];
  const userIdArg = process.argv[5];

  if (!input || !anneeArg || !semaineArg) {
    console.error('❌  Usage : npx tsx scripts/test-commit.ts <path/to/file.xlsx> <annee> <semaine> [user_id]');
    process.exit(1);
  }

  const annee = Number(anneeArg);
  const semaine = Number(semaineArg);

  const absPath = path.resolve(input);
  if (!fs.existsSync(absPath)) {
    console.error(`❌  Fichier introuvable : ${absPath}`);
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error('❌  .env.local doit contenir NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }
  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Résolution du user_id : soit fourni en CLI, soit on prend le 1er admin en BDD
  let userId: string;
  if (userIdArg) {
    userId = userIdArg;
  } else {
    const { data: adminProfile, error: adminErr } = await supabase
      .from('profiles')
      .select('id, role')
      .eq('role', 'admin')
      .limit(1)
      .single();
    if (adminErr || !adminProfile) {
      console.error(
        '❌  Aucun user admin trouvé en BDD (nécessaire pour ca_uploads.user_id).\n' +
        '    Passe un user_id valide en 4ème argument : \n' +
        '    npx tsx scripts/test-commit.ts <xlsx> <annee> <semaine> <user_id>',
      );
      process.exit(1);
    }
    userId = adminProfile.id;
    console.log(`ℹ️   user_id non fourni → utilise admin existant (${userId})`);
  }

  console.log('');
  console.log(`⚠️   Commit réel en preprod — annee=${annee}, semaine=${semaine}`);
  console.log(`    Fichier : ${absPath}`);
  console.log('');

  // ─── 1. Parse ────────────────────────────────────────────────────────
  const buffer = fs.readFileSync(absPath);
  const parsed = await parseExcelFile(buffer);
  console.log(`✅  Parse       : ${parsed.rows.length} rows sur ${parsed.magasinsUperf.length} magasins`);

  // ─── 2. Validate ─────────────────────────────────────────────────────
  const report = await validateParsedFile(parsed, supabase, { annee, semaine });
  console.log(
    `✅  Validate    : ${report.magasins.recognized.length}/${parsed.magasinsUperf.length} magasins reconnus, ` +
    `${report.familles.existing.length} familles existantes, ${report.familles.new.length} à créer, ` +
    `${report.warnings.length} warnings`,
  );

  if (report.existingData && report.existingData.rowCount > 0) {
    console.log(
      `   ⚠️  ${report.existingData.rowCount} rows existantes vont être écrasées ` +
      `(${report.existingData.magasins.length} magasin(s))`,
    );
  }

  if (!report.canCommit) {
    console.error('');
    console.error('❌  canCommit = false — arrêt avant commit.');
    report.magasins.unknown.forEach((u) => {
      console.error(`   • ${u.nom_uperf}  (${u.suggestions.length} suggestion(s))`);
    });
    process.exit(1);
  }

  // ─── 3. Commit ───────────────────────────────────────────────────────
  console.log('');
  console.log('🚀  Commit en cours…');

  const result = await commitValidatedFile(parsed, report, supabase, {
    annee,
    semaine,
    userId,
    fichier: path.basename(absPath),
  });

  console.log('');
  console.log('✅  Commit OK');
  console.log(`   upload_id        : ${result.upload_id}`);
  console.log(`   rows_inserted    : ${result.rows_inserted}`);
  console.log(`   familles_created : ${result.familles_created}`);
  console.log(`   date_debut       : ${result.date_debut}`);
  console.log(`   date_fin         : ${result.date_fin}`);
  console.log(`   duration_ms      : ${result.duration_ms}`);

  // ─── 4. Vérifications post-commit ────────────────────────────────────
  console.log('');
  console.log('🔎  Vérifications post-commit :');

  // a) Cohérence rows_inserted vs parsed.rows.length
  if (result.rows_inserted !== parsed.rows.length) {
    console.error(
      `   ❌  rows_inserted (${result.rows_inserted}) ≠ parsed.rows.length (${parsed.rows.length})`,
    );
  } else {
    console.log(`   ✓ rows_inserted correspond à parsed.rows.length (${result.rows_inserted})`);
  }

  // b) Sélectionne 3 rows aléatoires dans ca_data pour confirmer
  const { data: sample, error: sampleErr } = await supabase
    .from('ca_data')
    .select('magasin, ca, date_debut, date_fin, filiere_id, secteur_id, famille_caisse_id')
    .eq('annee', annee)
    .eq('semaine', semaine)
    .limit(3);

  if (sampleErr) {
    console.error(`   ❌  Lecture ca_data : ${sampleErr.message}`);
  } else {
    console.log(`   ✓ 3 rows aléatoires lues dans ca_data :`);
    (sample ?? []).forEach((r) => console.log(`     ${JSON.stringify(r)}`));
  }

  // c) Upload row
  const { data: upload, error: upErr } = await supabase
    .from('ca_uploads')
    .select('*')
    .eq('id', result.upload_id)
    .single();

  if (upErr) {
    console.error(`   ❌  Lecture ca_uploads : ${upErr.message}`);
  } else {
    console.log(`   ✓ Audit ca_uploads :`);
    console.log(`     ${JSON.stringify(upload)}`);
  }

  console.log('');
  console.log('─── Pour nettoyer ce test ─────────────────────────────');
  console.log(`    DELETE FROM ca_data WHERE annee = ${annee} AND semaine = ${semaine};`);
  console.log(`    DELETE FROM ca_uploads WHERE annee = ${annee} AND semaine = ${semaine};`);
  console.log('');
}

main().catch((err) => {
  console.error('\n❌  Erreur inattendue :', err);
  process.exit(1);
});
