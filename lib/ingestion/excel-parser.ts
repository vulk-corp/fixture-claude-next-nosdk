// ─── Parser Excel UPERF "CA Semaine - Détail Famille de Caisse" ──────────────
//
// Lib : exceljs (pas de CVE ouverte, vs xlsx qui a 2 CVE non corrigées).
//
// Structure attendue (observée sur l'export UPERF du 18/04/2026) :
//
//   Ligne 3 : en-têtes magasins à partir de la colonne F,
//             1 magasin tous les 2 colonnes (CA + Evol N-1 CA).
//             Colonnes F, H, J, L, N, P, R, T, V, X (max 10 magasins).
//
//   Ligne 7 : sous-en-tête "Filière / Secteur / Famille / Moyenne / CA / Evol".
//
//   Ligne 8+ : données hiérarchiques. 3 types de lignes à distinguer :
//     - Total général :   A="Total", B="Total", C="Total"
//     - Total filière :   A=<filière>, B=<filière>, C=<filière>  (les 3 identiques)
//     - Total secteur :   A=∅,        B=<secteur>, C=<secteur>   (B==C)
//     - Feuille famille : A=∅,        B=∅,         C=<famille>
//
// Règles de parsing :
//   1. On n'émet que les lignes "feuille" : A null ET B null ET C non-null,
//      avec currentFiliere + currentSecteur définis (hérités des totaux précédents).
//   2. Les lignes de total mettent à jour le contexte hiérarchique sans émettre.
//   3. Une cellule CA vide → magasin n'a pas cette famille → on skippe juste CE couple.
//   4. Une cellule CA à 0 → info valide (famille active, 0€ ce lundi) → on émet.
//
// Indexation exceljs : 1-based pour rows ET cells (attention vs xlsx qui était 0-based).
// ─────────────────────────────────────────────────────────────────────────────

import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import type { ParsedFile, ParsedRow } from './types';

const FIRST_MAGASIN_COL_1B = 6; // Colonne F (index 1-based exceljs)
const FIRST_DATA_ROW_1B    = 8; // Ligne 8
const HEADER_ROW_1B        = 3; // Ligne 3
const MAX_MAGASINS_SCAN    = 40; // Colonnes à scanner pour trouver les magasins (safe margin)

// ─── Helpers de conversion robuste ──────────────────────────────────────────

type CellValueLike = ExcelJS.CellValue | undefined;

/** Convertit une valeur de cellule exceljs en chaîne trimée ou null si vide. */
function toStr(val: CellValueLike): string | null {
  if (val === null || val === undefined) return null;

  if (typeof val === 'string') {
    const s = val.trim();
    return s.length > 0 ? s : null;
  }

  if (typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }

  if (val instanceof Date) {
    return val.toISOString();
  }

  // Rich text
  if (typeof val === 'object' && 'richText' in val && Array.isArray(val.richText)) {
    const s = val.richText.map((r) => r.text ?? '').join('').trim();
    return s.length > 0 ? s : null;
  }

  // Formula with result
  if (typeof val === 'object' && 'result' in val) {
    return toStr(val.result as CellValueLike);
  }

  // Error cell or other exotic object
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}

/** Convertit une valeur de cellule exceljs en nombre fini, ou null. */
function toNum(val: CellValueLike): number | null {
  if (val === null || val === undefined || val === '') return null;

  if (typeof val === 'number') return Number.isFinite(val) ? val : null;

  // Formula with result
  if (typeof val === 'object' && 'result' in val) {
    return toNum(val.result as CellValueLike);
  }

  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

// ─── Normalisation du zip XLSX ──────────────────────────────────────────────
//
// UPERF exporte des XLSX avec une structure interne non-standard :
// `xl/worksheets/worksheet1.xml` au lieu de `xl/worksheets/sheet1.xml`.
// exceljs est strict sur les chemins, alors que la lib xlsx (SheetJS) était
// tolérante. On dé-zippe, on renomme le fichier + ses références dans
// workbook.xml.rels et [Content_Types].xml, puis on re-zippe.
//
// Si le fichier a déjà une structure standard, cette étape est un no-op.
// ────────────────────────────────────────────────────────────────────────────

async function normalizeWorkbookBuffer(
  buffer: Buffer | ArrayBuffer | Uint8Array,
): Promise<Buffer> {
  const zip = await JSZip.loadAsync(buffer);

  // Cherche tous les fichiers xl/worksheets/worksheetN.xml à renommer en sheetN.xml
  const toRename: Array<{ from: string; to: string }> = [];
  zip.forEach((relativePath) => {
    const m = relativePath.match(/^xl\/worksheets\/worksheet(\d+)\.xml$/);
    if (m) {
      toRename.push({
        from: relativePath,
        to: `xl/worksheets/sheet${m[1]}.xml`,
      });
    }
  });

  if (toRename.length === 0) {
    // Structure déjà standard → on retourne un Buffer simple
    return Buffer.isBuffer(buffer)
      ? buffer
      : Buffer.from(buffer as ArrayBuffer);
  }

  // 1. Renommer les fichiers worksheetN.xml
  for (const { from, to } of toRename) {
    const f = zip.file(from);
    if (!f) continue;
    const content = await f.async('uint8array');
    zip.file(to, content);
    zip.remove(from);
  }

  // 2. Patcher workbook.xml.rels
  const relsFile = zip.file('xl/_rels/workbook.xml.rels');
  if (relsFile) {
    let rels = await relsFile.async('string');
    for (const { from, to } of toRename) {
      const fromShort = from.replace(/^xl\//, '');
      const toShort = to.replace(/^xl\//, '');
      rels = rels.replaceAll(fromShort, toShort);
    }
    zip.file('xl/_rels/workbook.xml.rels', rels);
  }

  // 3. Patcher [Content_Types].xml (les overrides pointent en /xl/worksheets/…)
  const ctFile = zip.file('[Content_Types].xml');
  if (ctFile) {
    let ct = await ctFile.async('string');
    for (const { from, to } of toRename) {
      ct = ct.replaceAll(`/${from}`, `/${to}`);
    }
    zip.file('[Content_Types].xml', ct);
  }

  return zip.generateAsync({ type: 'nodebuffer' });
}

// ─── Parser ──────────────────────────────────────────────────────────────────

/**
 * Parse un export UPERF en ParsedFile.
 *
 * @throws Error si la structure ne correspond pas (en-tête manquant, pas de magasins).
 */
export async function parseExcelFile(
  buffer: Buffer | ArrayBuffer | Uint8Array,
): Promise<ParsedFile> {
  // Étape 0 : normalisation du zip (voir normalizeWorkbookBuffer ci-dessus).
  const buf = await normalizeWorkbookBuffer(buffer);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buf as unknown as ArrayBuffer);

  const ws = workbook.worksheets[0];
  if (!ws) {
    throw new Error('Fichier Excel invalide : aucune feuille trouvée.');
  }

  // ─── En-tête magasins (ligne 3) ─────────────────────────────────────────
  const headerRow = ws.getRow(HEADER_ROW_1B);
  const magasinsUperf: string[] = [];
  const magasinColIdx: number[] = []; // indices 1-based des colonnes CA

  for (let c = FIRST_MAGASIN_COL_1B; c <= FIRST_MAGASIN_COL_1B + MAX_MAGASINS_SCAN * 2; c += 2) {
    const val = toStr(headerRow.getCell(c).value);
    if (val) {
      magasinsUperf.push(val);
      magasinColIdx.push(c);
    } else if (magasinsUperf.length > 0) {
      // On s'arrête dès qu'on rencontre une colonne vide après le premier magasin
      // (évite de scanner inutilement et de récupérer des artefacts à droite)
      break;
    }
  }

  if (magasinsUperf.length === 0) {
    throw new Error(
      `Aucun magasin trouvé dans l'en-tête (ligne 3, à partir de la colonne F). ` +
      `Vérifier que l'export UPERF est bien un "Top N Magasins".`,
    );
  }

  // ─── Parcours des lignes de données ─────────────────────────────────────
  const rows: ParsedRow[] = [];
  let currentFiliere: string | null = null;
  let currentSecteur: string | null = null;

  let totalRows = 0;
  let aggregateRows = 0;
  let emptyRows = 0;

  const lastRow = ws.actualRowCount;

  for (let r = FIRST_DATA_ROW_1B; r <= lastRow; r++) {
    const row = ws.getRow(r);

    const a = toStr(row.getCell(1).value);
    const b = toStr(row.getCell(2).value);
    const c = toStr(row.getCell(3).value);

    // Ligne totalement vide → skip silencieux
    if (!a && !b && !c) continue;
    totalRows++;

    // ─── Classification de la ligne ──────────────────────────────────────
    // Total général ("Total"/"Total"/"Total") → reset complet, on ignore
    if (a === 'Total') {
      currentFiliere = null;
      currentSecteur = null;
      aggregateRows++;
      continue;
    }

    // Total filière (A renseigné) → on écrase le contexte et on skip
    if (a) {
      currentFiliere = a;
      currentSecteur = null;
      aggregateRows++;
      continue;
    }

    // Total secteur (A null, B renseigné) → on met à jour le secteur et on skip
    if (b) {
      currentSecteur = b;
      aggregateRows++;
      continue;
    }

    // À partir d'ici, A et B sont null. Seule une feuille famille est émise.
    if (!c) {
      // A null + B null + C null : impossible (filtré plus haut), mais par sécurité
      aggregateRows++;
      continue;
    }

    // Feuille sous un contexte incomplet (avant la 1re filière détectée)
    if (!currentFiliere || !currentSecteur) {
      aggregateRows++;
      continue;
    }

    // ─── Émission : 1 ParsedRow par magasin qui a une valeur CA ──────────
    for (let i = 0; i < magasinColIdx.length; i++) {
      const caCell = row.getCell(magasinColIdx[i]).value;
      const ca = toNum(caCell);
      if (ca === null) {
        emptyRows++;
        continue;
      }
      rows.push({
        magasin_uperf: magasinsUperf[i],
        filiere: currentFiliere,
        secteur: currentSecteur,
        famille_caisse: c,
        ca,
      });
    }
  }

  return {
    magasinsUperf,
    rows,
    stats: {
      totalRows,
      aggregateRows,
      emptyRows,
      leafRows: rows.length,
    },
  };
}
