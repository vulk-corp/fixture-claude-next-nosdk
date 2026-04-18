/**
 * Script de debug : teste le pre-processing du zip XLSX UPERF.
 *
 * Problème : l'export UPERF a `xl/worksheets/worksheet1.xml` (non-standard)
 * au lieu de `xl/worksheets/sheet1.xml`. exceljs est strict et ne trouve pas
 * la feuille, alors que la lib xlsx (SheetJS) était tolérante.
 *
 * Fix : on dé-zippe, on renomme le fichier ET les références dans
 * workbook.xml.rels + [Content_Types].xml, puis on re-zippe.
 *
 * Usage : npx tsx scripts/debug-exceljs.ts
 */

import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import * as fs from 'node:fs';

async function run() {
  const buf = fs.readFileSync('tmp/sample-CA.xlsx');

  const zip = await JSZip.loadAsync(buf);

  // 1. Renommer worksheet1.xml → sheet1.xml
  const oldPath = 'xl/worksheets/worksheet1.xml';
  const newPath = 'xl/worksheets/sheet1.xml';
  const wsFile = zip.file(oldPath);
  if (!wsFile) {
    throw new Error(`Fichier attendu absent du zip : ${oldPath}`);
  }
  const content = await wsFile.async('uint8array');
  zip.file(newPath, content);
  zip.remove(oldPath);

  // 2. Update workbook.xml.rels
  const relsFile = zip.file('xl/_rels/workbook.xml.rels');
  if (!relsFile) {
    throw new Error('Fichier attendu absent du zip : xl/_rels/workbook.xml.rels');
  }
  let rels = await relsFile.async('string');
  rels = rels.replaceAll('worksheets/worksheet1.xml', 'worksheets/sheet1.xml');
  zip.file('xl/_rels/workbook.xml.rels', rels);

  // 3. Update [Content_Types].xml (override path)
  const ctFile = zip.file('[Content_Types].xml');
  if (ctFile) {
    let ct = await ctFile.async('string');
    ct = ct.replaceAll('/xl/worksheets/worksheet1.xml', '/xl/worksheets/sheet1.xml');
    zip.file('[Content_Types].xml', ct);
  }

  const fixedBuf = await zip.generateAsync({ type: 'nodebuffer' });

  // 4. Test avec exceljs
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(fixedBuf as unknown as ArrayBuffer);

  console.log('Worksheets après fix :', wb.worksheets.length);
  console.log(
    'Names:',
    wb.worksheets.map((w) => w.name),
  );

  if (wb.worksheets.length > 0) {
    const ws = wb.worksheets[0];
    console.log(
      'Row 3 cells 1-8 :',
      [1, 2, 3, 4, 5, 6, 7, 8].map((c) => ws.getRow(3).getCell(c).value),
    );
    console.log(
      'Row 8 cells 1-6 :',
      [1, 2, 3, 4, 5, 6].map((c) => ws.getRow(8).getCell(c).value),
    );
    console.log(
      'Row 11 cells 1-6 :',
      [1, 2, 3, 4, 5, 6].map((c) => ws.getRow(11).getCell(c).value),
    );
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
