import 'server-only';
import { createClient } from '@supabase/supabase-js';
import type { CaRow } from './types';

// ─── Client service-role (bypasse RLS, server-only) ──────────────────────────
function getServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );
}

// ─── Fetch paginé depuis la vue matérialisée v_ca_aggregated ─────────────────
// Cette vue est rafraîchie à chaque import (cf. commit_ca_upload). Elle expose
// les colonnes déjà dans le format CaRow (filiere/secteur/famille en codes
// texte, pas en IDs), ce qui évite les jointures PostgREST et réduit le
// payload d'~60% par rapport à ca_data brut.
//
// PAGE_SIZE à 10 000 : on couvre le volume actuel (~10 000 lignes) en UNE seule
// requête au lieu de 10 paginées de 1000. Si la table grossit, la boucle prend
// le relais automatiquement.
const PAGE_SIZE = 10_000;

async function fetchAllCaData(): Promise<CaRow[]> {
  const supabase = getServiceClient();
  const rows: CaRow[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('v_ca_aggregated')
      .select('annee, semaine, date_debut, magasin, filiere, secteur, famille_caisse, ca')
      .order('annee')
      .order('semaine')
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw new Error(`CA fetch error: ${error.message}`);
    if (!data || data.length === 0) break;

    for (const r of data) {
      rows.push({
        annee: r.annee as number,
        semaine: r.semaine as number,
        date_debut: String(r.date_debut),
        magasin: r.magasin as string,
        filiere: (r.filiere as string | null) ?? null,
        secteur: (r.secteur as string | null) ?? null,
        famille_caisse: (r.famille_caisse as string | null) ?? null,
        ca: Number(r.ca),
      });
    }

    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return rows;
}

// ─── Cache in-memory (module-level) — pas de limite de taille, TTL 1h ────────
// unstable_cache est limité à 2MB sérialisés — incompatible avec ~9MB de rawData.
// Sur Vercel, les instances "chaudes" réutilisent ce cache entre les requêtes.
// Les cold starts refetchent depuis Supabase automatiquement.
const CACHE_TTL_MS = 60 * 60 * 1000; // 1h

let _cache: { data: CaRow[]; fetchedAt: number } | null = null;
let _inflight: Promise<CaRow[]> | null = null;

export async function getAllCaData(): Promise<CaRow[]> {
  const now = Date.now();
  // Cache valide → retour immédiat
  if (_cache && now - _cache.fetchedAt < CACHE_TTL_MS) return _cache.data;
  // Fetch déjà en cours (requêtes concurrentes) → attendre la même promesse
  if (_inflight) return _inflight;

  _inflight = fetchAllCaData().then((data) => {
    _cache     = { data, fetchedAt: Date.now() };
    _inflight  = null;
    return data;
  }).catch((err) => {
    _inflight = null;
    throw err;
  });

  return _inflight;
}

// ─── Référentiel secteurs (pour la page Paramètres) ───────────────────────────
export async function getSecteursList(): Promise<string[]> {
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from('secteurs')
    .select('code')
    .order('code');
  if (error) throw new Error(`Secteurs fetch error: ${error.message}`);
  return (data ?? []).map((r) => r.code as string);
}

export async function getSecteurFamillesMap(): Promise<Record<string, string[]>> {
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from('familles_caisse')
    .select('code, secteurs!secteur_id ( code )')
    .order('code');
  if (error) throw new Error(`Familles fetch error: ${error.message}`);

  const result: Record<string, string[]> = {};
  for (const r of data ?? []) {
    const secteurCode = (r.secteurs as unknown as { code: string } | null)?.code;
    if (!secteurCode) continue;
    if (!result[secteurCode]) result[secteurCode] = [];
    result[secteurCode].push(r.code as string);
  }
  Object.values(result).forEach((arr) => arr.sort());
  return result;
}
