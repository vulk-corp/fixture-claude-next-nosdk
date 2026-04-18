/**
 * Script CLI de test du validator UPERF.
 *
 * Se connecte à Supabase preprod via .env.local (NEXT_PUBLIC_SUPABASE_URL +
 * SUPABASE_SERVICE_ROLE_KEY pour bypasser la RLS et lire toutes les tables).
 *
 * Usage :
 *   npx tsx scripts/test-validator.ts <path/to/file.xlsx> [annee] [semaine]
 *
 * Exemples :
 *   npx tsx scripts/test-validator.ts tmp/sample-CA.xlsx
 *   npx tsx scripts/test-validator.ts tmp/sample-CA.xlsx 2026 16
 *
 * Produit :
 *   - Un résumé dans stdout (recognized/unknown, familles existing/new, warnings)
 *   - tmp/validation-report.json avec le ValidationReport complet
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { parseExcelFile } from '../lib/ingestion/excel-parser';
import { validateParsedFile } from '../lib/ingestion/validator';

// Charge .env.local en priorité (convention Next.js), puis .env en fallback
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

async function main() {
  const input = process.argv[2];
  const anneeArg = process.argv[3];
  const semaineArg = process.argv[4];

  if (!input) {
    console.error('❌  Usage : npx tsx scripts/test-validator.ts <path/to/file.xlsx> [annee] [semaine]');
    process.exit(1);
  }

  const absPath = path.resolve(input);
  if (!fs.existsSync(absPath)) {
    console.error(`❌  Fichier introuvable : ${absPath}`);
    process.exit(1);
  }

  // ─── Supabase client (service role, bypass RLS) ───────────────────────
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error('❌  .env.local doit contenir NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }
  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // ─── Étape 1 : parse ──────────────────────────────────────────────────
  console.log('');
  console.log(`📂  Lecture de : ${absPath}`);
  const buffer = fs.readFileSync(absPath);
  const parsed = await parseExcelFile(buffer);
  console.log(`   ${parsed.rows.length} rows parsées sur ${parsed.magasinsUperf.length} magasins`);

  // ─── Étape 2 : validate ───────────────────────────────────────────────
  const options: { annee?: number; semaine?: number } = {};
  if (anneeArg && semaineArg) {
    options.annee = Number(anneeArg);
    options.semaine = Number(semaineArg);
    console.log(`   Filet de sécurité activé : annee=${options.annee}, semaine=${options.semaine}`);
  } else {
    console.log(`   (filet de sécurité désactivé : pas d'annee/semaine fournis)`);
  }
  console.log('');
  console.log('🔍  Validation…');

  let report;
  try {
    report = await validateParsedFile(parsed, supabase, options);
  } catch (err) {
    console.error('');
    console.error('❌  Erreur de validation :', (err as Error).message);
    process.exit(1);
  }

  // ─── Sortie JSON pour inspection détaillée ────────────────────────────
  const outDir = path.resolve(__dirname, '../tmp');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'validation-report.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));

  // ─── Récap console ────────────────────────────────────────────────────
  console.log('');
  console.log('─── Magasins ───────────────────────────────────────────');
  console.log(`   Reconnus : ${report.magasins.recognized.length}`);
  report.magasins.recognized.forEach((m) => {
    console.log(`     ✓ ${m.nom_uperf.padEnd(30)} → ${m.nom_officiel}`);
  });
  if (report.magasins.unknown.length > 0) {
    console.log('');
    console.log(`   ⚠️  Inconnus : ${report.magasins.unknown.length}`);
    report.magasins.unknown.forEach((u) => {
      console.log(`     ✗ ${u.nom_uperf}`);
      if (u.suggestions.length === 0) {
        console.log(`         (aucune suggestion au-dessus du seuil)`);
      } else {
        u.suggestions.forEach((s) => {
          const uperfPart = s.nom_uperf_existant ? ` [uperf: ${s.nom_uperf_existant}]` : '';
          console.log(
            `         → ${s.nom_officiel}${uperfPart} (score ${(s.score * 100).toFixed(0)}%)`,
          );
        });
      }
    });
  }

  console.log('');
  console.log('─── Familles de caisse ─────────────────────────────────');
  console.log(`   Existantes en BDD : ${report.familles.existing.length}`);
  console.log(`   À créer           : ${report.familles.new.length}`);
  if (report.familles.new.length > 0) {
    console.log('');
    console.log('   Détail des nouvelles familles :');
    report.familles.new.slice(0, 20).forEach((f) => {
      const flags = [];
      if (!f.filiere_exists) flags.push('FILIÈRE NOUVELLE');
      if (!f.secteur_exists) flags.push('SECTEUR NOUVEAU');
      const flagStr = flags.length > 0 ? ` [${flags.join(', ')}]` : '';
      console.log(`     + ${f.filiere} / ${f.secteur} / ${f.famille_caisse}${flagStr}`);
    });
    if (report.familles.new.length > 20) {
      console.log(`     … et ${report.familles.new.length - 20} autres`);
    }
  }

  console.log('');
  console.log('─── Warnings ───────────────────────────────────────────');
  if (report.warnings.length === 0) {
    console.log('   (aucun)');
  } else {
    console.log(`   ${report.warnings.length} warning(s) :`);
    report.warnings.slice(0, 10).forEach((w) => {
      console.log(`     [${w.type}] ${w.magasin_uperf} / ${w.famille_caisse} : ${w.message}`);
    });
    if (report.warnings.length > 10) {
      console.log(`     … et ${report.warnings.length - 10} autres`);
    }
  }

  if (report.existingData) {
    console.log('');
    console.log('─── Données existantes (filet de sécurité) ────────────');
    console.log(
      `   Semaine ${report.existingData.semaine}/${report.existingData.annee} : ` +
        `${report.existingData.rowCount} rows existantes, ` +
        `${report.existingData.magasins.length} magasin(s) concerné(s)`,
    );
    if (report.existingData.magasins.length > 0) {
      report.existingData.magasins.forEach((m) => console.log(`     - ${m}`));
    }
  }

  console.log('');
  console.log('─── Totaux ─────────────────────────────────────────────');
  console.log(`   rowsTotal            : ${report.totals.rowsTotal}`);
  console.log(`   magasinsRecognized   : ${report.totals.magasinsRecognized}`);
  console.log(`   magasinsUnknown      : ${report.totals.magasinsUnknown}`);
  console.log(`   famillesExisting     : ${report.totals.famillesExisting}`);
  console.log(`   famillesNew          : ${report.totals.famillesNew}`);
  console.log('');
  console.log(`   canCommit : ${report.canCommit ? '✅ OUI' : '🛑 NON (magasin(s) inconnu(s) à mapper)'}`);

  console.log('');
  console.log(`   Rapport complet → ${outPath}`);
  console.log('');
}

main().catch((err) => {
  console.error('\n❌  Erreur inattendue :', err);
  process.exit(1);
});
