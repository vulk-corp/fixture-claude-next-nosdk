"use server";

import { createClient } from "@/lib/supabase/server";
import type { SeuilsConfig, SeuilOverride } from "@/lib/data/types";
import { DEFAULT_SEUILS } from "@/lib/data/types";

// ─── Types locaux (shapes attendus depuis Supabase) ───────────────────────────
// Le client typé @supabase/supabase-js v2.49 avec un Database manuel peut parfois
// résoudre les arguments mutants (.update/.insert) en `never` quand le schéma est
// inféré via un generic complexe. On utilise `as any` uniquement sur ces arguments,
// tout en conservant des types locaux explicites pour la lisibilité et la sécurité.

type SeuilsConfigRow = {
  z_court_terme: string; // numeric → string via PostgREST
  z_long_terme: string;
  fenetre_glissante: number;
  streak_orange: number;
  streak_rouge: number;
};

type OverrideRow = {
  z_court_terme: string | null;
  z_long_terme: string | null;
  fenetre_glissante: number | null;
  streak_orange: number | null;
  streak_rouge: number | null;
  secteurs: { libelle: string } | null;        // many-to-one → objet
  familles_caisse: { libelle: string } | null;  // many-to-one nullable
};

type RefRow = { id: number; libelle: string };

// Helper : extrait data/error avec typage explicite, contourne les inférences
// `never` du client générique quand le Database type manuel n'est pas résolu.
function unwrap<T>(result: {
  data: unknown;
  error: { message: string } | null;
}): { data: T | null; error: { message: string } | null } {
  return result as unknown as {
    data: T | null;
    error: { message: string } | null;
  };
}

// ─── Lecture ──────────────────────────────────────────────────────────────────

/**
 * Charge les seuils depuis Supabase (seuils_config + seuils_overrides avec JOIN).
 * Retourne DEFAULT_SEUILS si Supabase est inaccessible ou l'utilisateur non connecté.
 */
export async function getSeuils(): Promise<SeuilsConfig> {
  const supabase = await createClient();

  // 1. Config globale (singleton id = 1)
  const { data: config, error: configError } = unwrap<SeuilsConfigRow>(
    await supabase
      .from("seuils_config")
      .select("z_court_terme, z_long_terme, fenetre_glissante, streak_orange, streak_rouge")
      .eq("id", 1)
      .single()
  );

  if (configError || !config) {
    console.error("[getSeuils] config:", configError?.message ?? "row manquante");
    return DEFAULT_SEUILS;
  }

  // 2. Overrides avec libellés (JOIN PostgREST via FK déclaré dans les Relationships)
  const { data: rawOverrides, error: overridesError } = unwrap<OverrideRow[]>(
    await supabase
      .from("seuils_overrides")
      .select(
        "z_court_terme, z_long_terme, fenetre_glissante, streak_orange, streak_rouge, secteurs(libelle), familles_caisse(libelle)"
      )
  );

  if (overridesError) {
    console.error("[getSeuils] overrides:", overridesError.message);
  }

  const overrides: SeuilOverride[] = (rawOverrides ?? [])
    .map((row) => ({
      secteur: row.secteurs?.libelle ?? "",
      famille_caisse: row.familles_caisse?.libelle ?? null,
      zCourtTerme: row.z_court_terme != null ? Number(row.z_court_terme) : null,
      zLongTerme: row.z_long_terme != null ? Number(row.z_long_terme) : null,
      fenetreGlissante: row.fenetre_glissante ?? null,
      streakOrange: row.streak_orange ?? null,
      streakRouge: row.streak_rouge ?? null,
    }))
    .filter((o) => o.secteur !== "");

  return {
    zCourtTerme: Number(config.z_court_terme),
    zLongTerme: Number(config.z_long_terme),
    fenetreGlissante: config.fenetre_glissante,
    streakOrange: config.streak_orange,
    streakRouge: config.streak_rouge,
    overrides,
  };
}

// ─── Écriture ─────────────────────────────────────────────────────────────────

/**
 * Persiste les seuils dans Supabase.
 * — Met à jour seuils_config (singleton id = 1).
 * — Remplace intégralement seuils_overrides (delete + insert).
 * — Seuls les admins peuvent écrire (vérification explicite + RLS).
 */
export async function saveSeuils(
  seuils: SeuilsConfig
): Promise<{ error?: string }> {
  const supabase = await createClient();

  // Vérifier authentification et rôle admin
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Non authentifié." };

  const { data: profile } = unwrap<{ role: string }>(
    await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single()
  );

  if (profile?.role !== "admin") {
    return {
      error:
        "Permission refusée : seuls les administrateurs peuvent modifier les seuils.",
    };
  }

  // Pour les opérations mutantes (update/insert), le client générique @supabase/supabase-js
  // v2.49 ne résout pas correctement les types d'arguments avec un Database manuel :
  // les paramètres apparaissent comme `never`. On utilise un alias `any` localement
  // pour ces opérations uniquement — la sécurité métier est assurée par SeuilsConfig.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sbMut = supabase as any;

  // 1. Mise à jour config globale
  const { error: configError } = (await sbMut
    .from("seuils_config")
    .update({
      z_court_terme: seuils.zCourtTerme,
      z_long_terme: seuils.zLongTerme,
      fenetre_glissante: seuils.fenetreGlissante,
      streak_orange: seuils.streakOrange,
      streak_rouge: seuils.streakRouge,
      updated_by: user.id,
    })
    .eq("id", 1)) as { error: { message: string } | null };

  if (configError) return { error: configError.message };

  // 2. Remplacement complet des overrides (delete all + insert)
  const { error: deleteError } = (await sbMut
    .from("seuils_overrides")
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000")) as {
    error: { message: string } | null;
  };

  if (deleteError) return { error: deleteError.message };

  if (!seuils.overrides.length) return {};

  // Résoudre libellés → IDs dans le référentiel
  const secteurLibelles = [...new Set(seuils.overrides.map((o) => o.secteur))];

  const { data: secteursData, error: secteursError } = unwrap<RefRow[]>(
    await supabase
      .from("secteurs")
      .select("id, libelle")
      .in("libelle", secteurLibelles)
  );

  if (secteursError) return { error: secteursError.message };

  const familleLibelles = seuils.overrides
    .map((o) => o.famille_caisse)
    .filter((f): f is string => f !== null);

  let famillesData: RefRow[] = [];
  if (familleLibelles.length > 0) {
    const { data: fd, error: famillesError } = unwrap<RefRow[]>(
      await supabase
        .from("familles_caisse")
        .select("id, libelle")
        .in("libelle", familleLibelles)
    );
    if (famillesError) return { error: famillesError.message };
    famillesData = fd ?? [];
  }

  const secteurMap = new Map((secteursData ?? []).map((s) => [s.libelle, s.id]));
  const familleMap = new Map(famillesData.map((f) => [f.libelle, f.id]));

  const rows = seuils.overrides
    .map((o) => {
      const secteur_id = secteurMap.get(o.secteur);
      if (!secteur_id) return null; // secteur inconnu du référentiel → ignoré
      return {
        secteur_id,
        famille_caisse_id: o.famille_caisse
          ? (familleMap.get(o.famille_caisse) ?? null)
          : null,
        z_court_terme: o.zCourtTerme ?? null,
        z_long_terme: o.zLongTerme ?? null,
        fenetre_glissante: o.fenetreGlissante ?? null,
        streak_orange: o.streakOrange ?? null,
        streak_rouge: o.streakRouge ?? null,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  if (rows.length === 0) return {};

  const { error: insertError } = (await sbMut
    .from("seuils_overrides")
    .insert(rows)) as { error: { message: string } | null };

  if (insertError) return { error: insertError.message };

  return {};
}
