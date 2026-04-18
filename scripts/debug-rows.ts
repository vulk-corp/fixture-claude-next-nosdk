/**
 * One-off debug — supprimable. Utilisé pour comprendre comment exceljs
 * lit les lignes agrégées d'un export UPERF (A/B/C identiques sur total filière).
 * Conservé car peut servir si l'export UPERF change de structure.
 *
 * Usage : npx tsx scripts/debug-rows.ts
 */

import ExcelJS from 'exceljs';
import { parseExcelFile } from '../lib/ingestion/excel-parser';
import * as fs from 'node:fs';

async function run() {
  const buf = fs.readFileSync('tmp/sample-CA.xlsx');

  // Passe par le parser : ça normalise le zip et charge le wb proprement
  const parsed = await parseExcelFile(buf);
  console.log(`Parsed : ${parsed.rows.length} rows, ${parsed.magasinsUperf.length} magasins`);

  // Re-load pour inspecter les lignes (le parser ne nous expose pas le wb)
  const wb = new ExcelJS.Workbook();
  // Note : on re-lit le buffer d'origine → nécessite de re-passer par la normalization.
  // Le plus simple ici est de s'en passer et de faire confiance au parser.
  console.log('✅  Debug OK');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
