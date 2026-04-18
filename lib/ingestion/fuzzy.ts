// ─── Helpers de comparaison fuzzy de noms de magasins ────────────────────────
//
// Utilisé uniquement pour SUGGÉRER des mappings magasin à l'uploader
// quand aucun match exact n'est trouvé sur magasins.nom_uperf.
//
// Algo : Sørensen-Dice sur bigrammes après normalisation légère.
// - Robuste aux fautes de frappe et aux différences d'espaces/ponctuation.
// - Capture bien les sous-chaînes communes ("LE CHESNAY" entre
//   "LE CHESNAY POTTIER SU" et "LE CHESNAY LOUVECIENNES").
// - Score ∈ [0, 1] : 1 = identique après normalisation.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Normalise un nom pour comparaison :
 * - minuscules
 * - retire les accents (NFD + suppression des marks)
 * - remplace toute ponctuation/espaces par un seul espace
 * - trim
 */
export function normalizeName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // retire les diacritiques
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ') // tout ce qui n'est pas alphanum → espace
    .trim()
    .replace(/\s+/g, ' '); // compresse les espaces multiples
}

/** Extrait les bigrammes (paires de caractères consécutifs, hors espaces). */
function bigrams(s: string): Map<string, number> {
  const m = new Map<string, number>();
  const normalized = s.replace(/\s/g, ''); // les bigrammes ignorent les espaces
  for (let i = 0; i < normalized.length - 1; i++) {
    const bg = normalized.slice(i, i + 2);
    m.set(bg, (m.get(bg) ?? 0) + 1);
  }
  return m;
}

/**
 * Coefficient de Sørensen-Dice sur bigrammes.
 *
 * Retourne un score ∈ [0, 1] :
 * - 1.0 : chaînes identiques après normalisation
 * - ~0.8 : très proches (1 caractère de diff sur 8)
 * - ~0.5 : moitié des bigrammes en commun
 * - 0.0 : aucun bigramme en commun
 *
 * Formule : 2 × |bigrammes communs| / (|bigrammes_a| + |bigrammes_b|)
 */
export function diceCoefficient(a: string, b: string): number {
  const na = normalizeName(a);
  const nb = normalizeName(b);

  if (na === nb) return 1;
  if (na.length < 2 || nb.length < 2) return 0;

  const ba = bigrams(na);
  const bb = bigrams(nb);

  let common = 0;
  let totalA = 0;
  let totalB = 0;

  for (const n of ba.values()) totalA += n;
  for (const n of bb.values()) totalB += n;

  for (const [bg, countA] of ba) {
    const countB = bb.get(bg);
    if (countB) common += Math.min(countA, countB);
  }

  return (2 * common) / (totalA + totalB);
}
