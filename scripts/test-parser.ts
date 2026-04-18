/**
 * Script CLI de test du parser Excel UPERF.
 *
 * Usage :
 *   npx tsx scripts/test-parser.ts <path/to/file.xlsx>
 *
 * Exemple :
 *   npx tsx scripts/test-parser.ts tmp/sample-CA.xlsx
 *
 * Produit :
 *   - Un résumé dans stdout (magasins détectés, stats, premiers/derniers rows)
 *   - Un fichier tmp/parsed.json avec le ParsedFile complet (relu à l'œil pour valider)
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseExcelFile } from '../lib/ingestion/excel-parser';

async function main() {
  const input = process.argv[2];
  if (!input) {
    console.error('❌  Usage : npx tsx scripts/test-parser.ts <path/to/file.xlsx>');
    process.exit(1);
  }

  const absPath = path.resolve(input);
  if (!fs.existsSync(absPath)) {
    console.error(`❌  Fichier introuvable : ${absPath}`);
    process.exit(1);
  }

  console.log('');
  console.log(`📂  Lecture de : ${absPath}`);
  const buffer = fs.readFileSync(absPath);

  let result;
  try {
    result = await parseExcelFile(buffer);
  } catch (err) {
    console.error('');
    console.error('❌  Erreur de parsing :', (err as Error).message);
    process.exit(1);
  }

  // ─── Sortie JSON pour inspection détaillée ──────────────────────────
  const outDir = path.resolve(__dirname, '../tmp');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'parsed.json');
  fs.writeFileSync(outPath, JSON.stringify(result, null, 2));

  // ─── Récap console ──────────────────────────────────────────────────
  console.log('');
  console.log('✅  Parsing terminé');
  console.log('');
  console.log(`  Magasins détectés (${result.magasinsUperf.length}) :`);
  result.magasinsUperf.forEach((m, i) => {
    console.log(`    ${(i + 1).toString().padStart(2)}. ${m}`);
  });

  console.log('');
  console.log('  Statistiques :');
  console.log(`    Total lignes parcourues (hors vides)         : ${result.stats.totalRows}`);
  console.log(`    Lignes agrégées ignorées (Total/fil/sect)    : ${result.stats.aggregateRows}`);
  console.log(`    Cellules CA vides ignorées                    : ${result.stats.emptyRows}`);
  console.log(`    ParsedRows émis (magasin × famille feuille)  : ${result.stats.leafRows}`);

  // Sanity check : CA total par magasin (à comparer à R8 "Total" de l'Excel)
  const caParMagasin: Record<string, number> = {};
  for (const r of result.rows) {
    caParMagasin[r.magasin_uperf] = (caParMagasin[r.magasin_uperf] ?? 0) + r.ca;
  }

  console.log('');
  console.log('  CA total sommé par magasin (à comparer à R8 "Total" de l\'Excel) :');
  for (const mag of result.magasinsUperf) {
    const total = caParMagasin[mag] ?? 0;
    console.log(
      `    ${mag.padEnd(30)} : ${total.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`,
    );
  }

  console.log('');
  console.log(`  Sortie JSON (ParsedFile complet) : ${outPath}`);
  console.log('');

  // Samples pour vérification visuelle rapide
  console.log('  Premiers 3 rows :');
  result.rows.slice(0, 3).forEach((r, i) => {
    console.log(`    [${i}]`, JSON.stringify(r));
  });
  console.log('  Derniers 3 rows :');
  const last = result.rows.slice(-3);
  last.forEach((r, i) => {
    console.log(`    [${result.rows.length - 3 + i}]`, JSON.stringify(r));
  });
  console.log('');
}

main().catch((err) => {
  console.error('\n❌  Erreur inattendue :', err);
  process.exit(1);
});
