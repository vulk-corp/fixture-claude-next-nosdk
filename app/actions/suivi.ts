"use server";

// ============================================================
// Server Actions — Suivi des tendances
// ============================================================
// Convention choisie (différente de seuils.ts / users.ts) :
// on utilise le client SESSION pour les mutations afin que `auth.uid()`
// soit propagé dans les triggers Postgres (log automatique de l'auteur
// dans suivi_activite). La RLS définie dans la migration 006 sert de
// garde-fou : un directeur ne peut modifier que les suivis de ses magasins.
// On utilise malgré tout `assertRole` pour vérifier la cohérence rôle + actif.
// ============================================================

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertRole } from "@/lib/auth/assert-role";
import type {
  SuiviStatut,
  SuiviOrigine,
  SuiviRow,
  SuiviActiviteRow,
  VSuiviRow,
  Role,
} from "@/lib/types/database";
import type { SuiviDetail, MagasinUser } from "@/lib/types/suivi-panel";

// ─── Helpers ──────────────────────────────────────────────────────────────────

type ActionError = { error: string };
type ActionOk<T> = { ok: true; data: T };
type ActionResult<T> = ActionOk<T> | ActionError;

function err(msg: string): ActionError {
  return { error: msg };
}

function ok<T>(data: T): ActionOk<T> {
  return { ok: true, data };
}

// Helper : extrait data/error en contournant les inférences `never`
// du client générique (même pattern que seuils.ts).
function unwrap<T>(result: {
  data: unknown;
  error: { message: string } | null;
}): { data: T | null; error: { message: string } | null } {
  return result as unknown as {
    data: T | null;
    error: { message: string } | null;
  };
}

// Clé composite utilisée côté UI : magasin||secteur||famille_caisse
// (cohérent avec alertKey() dans lib/data/types.ts)
// NB : non exportée — dans un fichier "use server", Next.js 15 exige que
// toute fonction exportée soit async. Helper interne uniquement.
function buildSuiviKey(
  magasin: string,
  secteur: string | null,
  famille_caisse: string,
): string {
  return `${magasin}||${secteur ?? ""}||${famille_caisse}`;
}

// ─── Lecture ──────────────────────────────────────────────────────────────────

/**
 * Liste tous les suivis visibles par l'utilisateur courant.
 * RLS filtre automatiquement :
 *  - admin : tous les suivis
 *  - directeur : uniquement les suivis de ses magasins (user_magasins)
 */
export async function listSuivis(): Promise<ActionResult<VSuiviRow[]>> {
  const auth = await assertRole(["admin", "directeur"]);
  if (!auth.ok) return err(auth.error);

  const sb = await createClient();
  const { data, error } = unwrap<VSuiviRow[]>(
    await sb.from("v_suivi").select("*").order("updated_at", { ascending: false }),
  );

  if (error) return err(error.message);
  return ok(data ?? []);
}

/**
 * Liste les activités d'un suivi donné, chronologiquement.
 */
export async function listSuiviActivite(
  suiviId: string,
): Promise<ActionResult<SuiviActiviteRow[]>> {
  const auth = await assertRole(["admin", "directeur"]);
  if (!auth.ok) return err(auth.error);

  const sb = await createClient();
  const { data, error } = unwrap<SuiviActiviteRow[]>(
    await sb
      .from("suivi_activite")
      .select("*")
      .eq("suivi_id", suiviId)
      // Ordre anti-chronologique : on affiche le plus récent en haut
      // (même logique que Slack/Jira/Linear sur les threads d'activité).
      .order("created_at", { ascending: false }),
  );

  if (error) return err(error.message);
  return ok(data ?? []);
}

/**
 * Retourne la map des suivis actifs (en_attente + en_cours) indexée par
 * clé composite "magasin||secteur||famille_caisse" → suiviId.
 * Utile pour TendancesView (bouton Suivre/Suivi) et SuiviView.
 *
 * IMPORTANT : on utilise `magasins.nom_uperf` comme nom du magasin dans la
 * clé, car la source côté UI (TendanceAlert.magasin, depuis ca_data.magasin)
 * est la version UPerf majuscule. Utiliser magasin_nom humain (comme la vue
 * v_suivi le fait) casserait le matching avec alertKey() côté TendancesView.
 * Fallback sur magasins.nom si nom_uperf est NULL (ne devrait pas arriver
 * pour les 13 magasins seed, mais garde-fou).
 */
export async function listActiveSuivisKeys(): Promise<
  ActionResult<Record<string, string>>
> {
  const auth = await assertRole(["admin", "directeur"]);
  if (!auth.ok) return err(auth.error);

  const sb = await createClient();
  const { data, error } = unwrap<
    Array<{
      id: string;
      secteur: string | null;
      famille_caisse: string;
      magasins: { nom: string; nom_uperf: string | null } | null;
    }>
  >(
    await sb
      .from("suivi")
      .select("id, secteur, famille_caisse, magasins!inner(nom, nom_uperf)")
      .in("statut", ["en_attente", "en_cours"]),
  );

  if (error) return err(error.message);

  const map: Record<string, string> = {};
  for (const row of data ?? []) {
    const magasinName = row.magasins?.nom_uperf ?? row.magasins?.nom;
    if (!magasinName) continue;
    map[buildSuiviKey(magasinName, row.secteur, row.famille_caisse)] = row.id;
  }
  return ok(map);
}

// ─── Mutations ────────────────────────────────────────────────────────────────

interface CreateSuiviParams {
  magasinNom: string;              // nom tel qu'affiché dans TendanceAlert.magasin
  filiere: string | null;
  secteur: string | null;
  familleCaisse: string;
  tag: "court" | "long" | "both";
  streak: number;
  caEnJeu: number;
  evol: number;
  ecart: number;

  // ─── Patch initial (Lot 6 — option A auto-create) ─────────────────────────
  // Optionnels : quand le SidePanel détecte que l'user interagit avant d'avoir
  // cliqué "Suivre" (ex: clic statut/origine/responsable ou envoi d'un
  // commentaire), il passe les valeurs directement à la création du suivi
  // plutôt que de faire create + update(×N) séparément. Garantit un seul
  // round-trip BDD et un activity log propre (pas de changements successifs
  // juste pour configurer l'état initial).
  //
  // NB : si `initialResponsableId` est undefined, on laisse
  // `resolveDefaultResponsable()` décider (directeur du magasin ou null).
  // Si `null` est explicitement passé, on force "non assigné" (écrase l'auto).
  initialStatut?: SuiviStatut;
  initialOrigine?: SuiviOrigine | null;
  initialResponsableId?: string | null;
  initialResolvedSummary?: string;
  initialComment?: string;
}

/**
 * Cherche le directeur (role='directeur', actif=true) affecté à ce magasin.
 * Utilisé pour auto-assigner le responsable d'un nouveau suivi.
 *
 * Règle métier (Nico, 2026-04-22) : quand un admin du groupement suit une
 * tendance pour un magasin, c'est le directeur du magasin qui doit être
 * responsable par défaut — on peut toujours réassigner manuellement ensuite.
 * Si aucun directeur actif n'est affecté au magasin → null ("non assigné"),
 * PAS de fallback sur le créateur : un admin qui suit pour un magasin sans
 * directeur identifié ne doit pas se retrouver assigné à sa propre place
 * (c'est à lui de choisir explicitement qui prend la main).
 *
 * Si plusieurs directeurs sont affectés (rare), on prend le plus ancien
 * (ORDER BY created_at ASC sur user_magasins).
 *
 * Utilise le client admin pour bypasser la RLS sur user_magasins (même
 * pattern que listMagasinUsers).
 */
async function resolveDefaultResponsable(
  magasinId: string,
): Promise<string | null> {
  const admin = await import("@supabase/supabase-js").then((m) =>
    m.createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    ),
  );

  // 2-step query au lieu d'un embedding PostgREST : la syntaxe
  // `profiles:profiles!FK(...)` peut retourner `profiles` comme tableau
  // au runtime selon la version de supabase-js, ce qui faisait échouer
  // silencieusement le find ci-dessous (bug observé 2026-04-22).
  //
  // Étape 1 — tous les user_id rattachés au magasin, par ordre chronologique.
  const { data: links } = await admin
    .from("user_magasins")
    .select("user_id, created_at")
    .eq("magasin_id", magasinId)
    .order("created_at", { ascending: true });

  const linkedIds = (links as { user_id: string }[] | null ?? []).map(
    (l) => l.user_id,
  );
  if (linkedIds.length === 0) return null;

  // Étape 2 — filtrer ces users : ne garder que les directeurs actifs.
  const { data: directeurs } = await admin
    .from("profiles")
    .select("id")
    .in("id", linkedIds)
    .eq("role", "directeur")
    .eq("actif", true);

  const directeurIds = new Set<string>(
    (directeurs as { id: string }[] | null ?? []).map((d) => d.id),
  );
  if (directeurIds.size === 0) return null;

  // Étape 3 — respecter l'ordre du rattachement (le plus ancien gagne)
  // en parcourant linkedIds (déjà trié par created_at ASC) et en prenant
  // le premier qui est aussi un directeur.
  const firstDirecteur = linkedIds.find((uid) => directeurIds.has(uid));
  return firstDirecteur ?? null;
}

/**
 * Crée un suivi depuis une tendance. On résout magasin_id via le nom.
 * Si un suivi actif existe déjà pour le même (magasin, secteur, famille),
 * on retourne son id sans en créer un nouveau (idempotent + garde-fou BDD).
 *
 * Lot 6 — option A auto-create : accepte un patch initial (statut / origine /
 * responsable / resolved_summary / commentaire) pour que la 1re interaction
 * utilisateur dans le SidePanel (avant clic explicite "Suivre") persiste
 * directement ces valeurs au lieu de faire INSERT + UPDATE(×N) séparés.
 */
export async function createSuiviFromTendance(
  params: CreateSuiviParams,
): Promise<ActionResult<{ suiviId: string; already: boolean }>> {
  const auth = await assertRole(["admin", "directeur"]);
  if (!auth.ok) return err(auth.error);

  // Validation du patch initial (même règle que updateSuiviStatut) :
  // un statut='resolu' sans resolved_summary n'a pas de sens métier.
  if (params.initialStatut === "resolu") {
    const summary = (params.initialResolvedSummary ?? "").trim();
    if (!summary) {
      return err("Un résumé d'action est requis pour clôturer un suivi.");
    }
  }

  const sb = await createClient();

  // 1. Résoudre magasin_id depuis le nom.
  //    Le nom fourni peut être la version "humaine" (magasins.nom)
  //    ou la version UPerf MAJUSCULE (magasins.nom_uperf) selon la source CA.
  //    → on cherche sur les 2 colonnes en OR.
  const { data: magasins, error: magErr } = unwrap<{ id: string }[]>(
    await sb
      .from("magasins")
      .select("id")
      .or(`nom.eq.${params.magasinNom},nom_uperf.eq.${params.magasinNom}`)
      .limit(1),
  );
  if (magErr) return err(`Recherche magasin : ${magErr.message}`);
  const magasin = magasins && magasins[0];
  if (!magasin) return err(`Magasin introuvable : ${params.magasinNom}`);

  // 2. Vérifier un suivi actif existant
  const { data: existing } = unwrap<{ id: string }[]>(
    await sb
      .from("suivi")
      .select("id")
      .eq("magasin_id", magasin.id)
      .eq("famille_caisse", params.familleCaisse)
      .in("statut", ["en_attente", "en_cours"])
      .limit(1),
  );
  // NB: on n'applique pas eq sur secteur ici car l'index partiel utilise
  // COALESCE(secteur,'') — on laisse la BDD rejeter en cas de doublon réel.
  if (existing && existing.length > 0) {
    return ok({ suiviId: existing[0].id, already: true });
  }

  // 3. Résoudre le responsable : si le caller a explicitement fourni
  //    `initialResponsableId` (même avec la valeur null), on l'utilise ;
  //    sinon on retombe sur la règle métier "directeur du magasin".
  //    NB: on distingue `undefined` (pas de patch) de `null` (patch = non
  //    assigné explicite) — sans ça, impossible d'écraser l'auto-assign.
  const hasExplicitResponsable =
    Object.prototype.hasOwnProperty.call(params, "initialResponsableId");
  const responsableId = hasExplicitResponsable
    ? params.initialResponsableId ?? null
    : await resolveDefaultResponsable(magasin.id);

  // 4. INSERT — intègre le patch initial si présent.
  //    Défauts BDD : statut='en_attente', origine=NULL, resolved_summary=NULL.
  const initialStatut = params.initialStatut ?? "en_attente";
  const payload: Record<string, unknown> = {
    magasin_id: magasin.id,
    filiere: params.filiere,
    secteur: params.secteur,
    famille_caisse: params.familleCaisse,
    tag: params.tag,
    streak: params.streak,
    ca_en_jeu: params.caEnJeu,
    evol: params.evol,
    ecart: params.ecart,
    created_by: auth.userId,
    responsable_id: responsableId,
    statut: initialStatut,
  };
  if (params.initialOrigine !== undefined) {
    payload.origine = params.initialOrigine;
  }
  if (initialStatut === "resolu" && params.initialResolvedSummary) {
    payload.resolved_summary = params.initialResolvedSummary.trim();
  }

  // Cast forcé pour contourner l'inférence `never` du client typé
  const sbMut = sb as unknown as { from: (t: string) => { insert: (p: unknown) => { select: (c: string) => { single: () => Promise<{ data: unknown; error: { message: string } | null }> } } } };

  const { data, error } = unwrap<{ id: string }>(
    await sbMut.from("suivi").insert(payload).select("id").single(),
  );

  if (error) return err(error.message);
  if (!data) return err("Insertion sans retour");

  const suiviId = data.id;

  // 5. Commentaire initial (optionnel) : insertion directe dans suivi_activite
  //    avec type='comment'. On inline la logique plutôt que d'appeler
  //    addSuiviComment() pour éviter une 2e passe d'auth + la cascade
  //    d'assertions déjà faites ici.
  if (params.initialComment && params.initialComment.trim().length > 0) {
    const content = params.initialComment.trim().slice(0, 5000);

    const { data: profile } = unwrap<{ nom: string | null; prenom: string | null }>(
      await sb
        .from("profiles")
        .select("nom, prenom")
        .eq("id", auth.userId)
        .single(),
    );

    const authorName =
      [profile?.prenom, profile?.nom].filter(Boolean).join(" ").trim() || "Inconnu";

    const activityPayload = {
      suivi_id: suiviId,
      type: "comment" as const,
      content,
      author_id: auth.userId,
      author_name: authorName,
    };

    const { error: actErr } = await sbMut
      .from("suivi_activite")
      .insert(activityPayload)
      .select("id")
      .single();

    // On ne bloque pas la création si l'activity log échoue — on log + continue.
    // Le suivi est créé, le user peut retaper son commentaire. C'est moins
    // pire que de laisser un suivi fantôme non lié au flow utilisateur.
    if (actErr) {
      console.error("[createSuiviFromTendance] initialComment insert failed:", actErr);
    }
  }

  revalidatePath("/suivi");
  revalidatePath("/tendances");
  revalidatePath("/autres-u");

  return ok({ suiviId, already: false });
}

/**
 * Retire un suivi : passe en statut 'ignore' (soft-delete).
 * On conserve la ligne et son historique d'activité — utile pour traçabilité
 * et pour permettre à l'admin de voir l'historique même après retrait.
 */
export async function retirerSuivi(suiviId: string): Promise<ActionResult<null>> {
  return updateSuiviStatut({ suiviId, statut: "ignore" });
}

interface UpdateStatutParams {
  suiviId: string;
  statut: SuiviStatut;
  resolvedSummary?: string;
}

/**
 * Change le statut d'un suivi. Si 'resolu', le champ resolvedSummary est
 * OBLIGATOIRE (fil rouge : "qu'as-tu fait ?" / rendre compte).
 */
export async function updateSuiviStatut(
  params: UpdateStatutParams,
): Promise<ActionResult<null>> {
  const auth = await assertRole(["admin", "directeur"]);
  if (!auth.ok) return err(auth.error);

  if (params.statut === "resolu") {
    const summary = (params.resolvedSummary ?? "").trim();
    if (!summary) {
      return err("Un résumé d'action est requis pour clôturer un suivi.");
    }
  }

  const patch: Record<string, unknown> = { statut: params.statut };
  if (params.statut === "resolu" && params.resolvedSummary) {
    patch.resolved_summary = params.resolvedSummary.trim();
  }

  const sb = await createClient();
  const sbMut = sb as unknown as { from: (t: string) => { update: (p: unknown) => { eq: (c: string, v: string) => Promise<{ error: { message: string } | null }> } } };

  const { error } = await sbMut.from("suivi").update(patch).eq("id", params.suiviId);

  if (error) return err(error.message);

  // Le changement de statut peut rendre un suivi invisible côté UI :
  //   - 'ignore' et 'resolu' sortent de listActiveSuivisKeys (filtrée sur
  //     'en_attente' + 'en_cours'), donc le bouton Suivre/Suivi dans
  //     /tendances et /autres-u doit repasser en "Suivre".
  // On revalide les 3 chemins pour garder l'UI cohérente.
  revalidatePath("/suivi");
  revalidatePath("/tendances");
  revalidatePath("/autres-u");
  return ok(null);
}

/**
 * Change l'origine d'un suivi (single-select).
 * Passer `null` supprime l'origine.
 */
export async function updateSuiviOrigine(params: {
  suiviId: string;
  origine: SuiviOrigine | null;
}): Promise<ActionResult<null>> {
  const auth = await assertRole(["admin", "directeur"]);
  if (!auth.ok) return err(auth.error);

  const sb = await createClient();
  const sbMut = sb as unknown as { from: (t: string) => { update: (p: unknown) => { eq: (c: string, v: string) => Promise<{ error: { message: string } | null }> } } };

  const { error } = await sbMut
    .from("suivi")
    .update({ origine: params.origine })
    .eq("id", params.suiviId);

  if (error) return err(error.message);

  revalidatePath("/suivi");
  return ok(null);
}

/**
 * Change le responsable d'un suivi.
 * responsableId peut être null pour "désassigner".
 */
export async function updateSuiviResponsable(params: {
  suiviId: string;
  responsableId: string | null;
}): Promise<ActionResult<null>> {
  const auth = await assertRole(["admin", "directeur"]);
  if (!auth.ok) return err(auth.error);

  const sb = await createClient();
  const sbMut = sb as unknown as { from: (t: string) => { update: (p: unknown) => { eq: (c: string, v: string) => Promise<{ error: { message: string } | null }> } } };

  const { error } = await sbMut
    .from("suivi")
    .update({ responsable_id: params.responsableId })
    .eq("id", params.suiviId);

  if (error) return err(error.message);

  revalidatePath("/suivi");
  return ok(null);
}

/**
 * Ajoute un commentaire au fil d'activité d'un suivi.
 * Utilise INSERT explicite (type='comment') — différent du trigger
 * qui gère les changements d'état automatiquement.
 */
export async function addSuiviComment(params: {
  suiviId: string;
  content: string;
}): Promise<ActionResult<SuiviActiviteRow>> {
  const auth = await assertRole(["admin", "directeur"]);
  if (!auth.ok) return err(auth.error);

  const content = params.content.trim();
  if (!content) return err("Le commentaire est vide.");
  if (content.length > 5000) return err("Commentaire trop long (max 5000 caractères).");

  const sb = await createClient();

  // Récupérer nom + prénom pour dénormaliser author_name
  const { data: profile } = unwrap<{ nom: string | null; prenom: string | null }>(
    await sb
      .from("profiles")
      .select("nom, prenom")
      .eq("id", auth.userId)
      .single(),
  );

  const authorName =
    [profile?.prenom, profile?.nom].filter(Boolean).join(" ").trim() || "Inconnu";

  const payload = {
    suivi_id: params.suiviId,
    type: "comment" as const,
    content,
    author_id: auth.userId,
    author_name: authorName,
  };

  const sbMut = sb as unknown as { from: (t: string) => { insert: (p: unknown) => { select: (c: string) => { single: () => Promise<{ data: unknown; error: { message: string } | null }> } } } };

  const { data, error } = unwrap<SuiviActiviteRow>(
    await sbMut.from("suivi_activite").insert(payload).select("*").single(),
  );

  if (error) return err(error.message);
  if (!data) return err("Insertion sans retour");

  revalidatePath("/suivi");
  return ok(data);
}

// ─── Lecture enrichie pour SidePanel ──────────────────────────────────────────

/**
 * Détail d'un suivi enrichi pour le SidePanel :
 *   - statut, origine, resolved_summary, magasin_id
 *   - responsable (id + nom + prénom + initiales)
 *
 * Utilisé à l'ouverture du SidePanel pour synchroniser l'UI avec l'état BDD
 * (au lieu du useState local MOCK précédent).
 *
 * RLS : un directeur ne peut lire que les suivis de ses magasins
 * (policy `select_suivis_scoped` de la migration 006).
 */
export async function getSuivi(
  suiviId: string,
): Promise<ActionResult<SuiviDetail>> {
  const auth = await assertRole(["admin", "directeur"]);
  if (!auth.ok) return err(auth.error);

  const sb = await createClient();
  const { data, error } = unwrap<{
    id: string;
    magasin_id: string;
    statut: SuiviStatut;
    origine: SuiviOrigine | null;
    resolved_summary: string | null;
    responsable_id: string | null;
    responsable: { id: string; nom: string | null; prenom: string | null } | null;
  }>(
    await sb
      .from("suivi")
      .select(
        "id, magasin_id, statut, origine, resolved_summary, responsable_id, responsable:profiles!suivi_responsable_id_fkey(id, nom, prenom)",
      )
      .eq("id", suiviId)
      .single(),
  );

  if (error) return err(error.message);
  if (!data) return err("Suivi introuvable.");

  const responsable = data.responsable
    ? {
        id: data.responsable.id,
        nom: data.responsable.nom,
        prenom: data.responsable.prenom,
        initiales: computeInitiales(
          data.responsable.prenom,
          data.responsable.nom,
        ),
      }
    : null;

  return ok({
    id: data.id,
    magasin_id: data.magasin_id,
    statut: data.statut,
    origine: data.origine,
    resolved_summary: data.resolved_summary,
    responsable,
  });
}

/**
 * Liste TOUS les users actifs de rôle admin|directeur dans la BDD.
 * Alimente le dropdown "Responsable" du SidePanel.
 *
 * Décision produit (Nico, 2026-04-22) : un admin (ou un directeur) doit
 * pouvoir assigner un suivi à n'importe quel user admin/directeur actif,
 * pas seulement ceux explicitement rattachés au magasin dans user_magasins.
 * Motivation : agilité opérationnelle au sein du groupement (un directeur
 * d'un autre magasin peut prendre temporairement la main, un admin peut
 * se désigner lui-même, etc.).
 *
 * `magasinId` est conservé pour :
 *   1. Autorisation : un directeur ne peut obtenir la liste que s'il est
 *      rattaché au magasin (empêche l'énumération de suivis cross-magasin).
 *   2. Tri : le directeur du magasin (s'il existe) remonte en 1re position.
 *
 * RLS profiles : la table est lisible par admin seulement. On passe par
 * le service_role pour que les directeurs puissent aussi remonter la liste.
 */
export async function listMagasinUsers(
  magasinId: string,
): Promise<ActionResult<MagasinUser[]>> {
  const auth = await assertRole(["admin", "directeur"]);
  if (!auth.ok) return err(auth.error);

  // Autorisation : un directeur doit être rattaché au magasin pour accéder
  // au panel de ce magasin. On garde ce check même si la liste retournée
  // n'est plus magasin-dépendante — c'est une garde d'accès au panel.
  const sb = await createClient();
  if (auth.role === "directeur") {
    const { data: link } = unwrap<{ magasin_id: string }[]>(
      await sb
        .from("user_magasins")
        .select("magasin_id")
        .eq("user_id", auth.userId)
        .eq("magasin_id", magasinId)
        .limit(1),
    );
    if (!link || link.length === 0) {
      return err("Tu n'es pas affecté à ce magasin.");
    }
  }

  // Client admin : bypass RLS profiles (lecture admin-only) + user_magasins.
  const admin = await import("@supabase/supabase-js").then((m) =>
    m.createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    ),
  );

  // 1. Tous les profils admin/directeur actifs.
  const { data: profilesData, error: profilesErr } = await admin
    .from("profiles")
    .select("id, nom, prenom, role, actif")
    .in("role", ["admin", "directeur"])
    .eq("actif", true);

  if (profilesErr) return err(profilesErr.message);

  // 2. Set des user_id rattachés au magasin courant (pour le tri).
  const { data: linksData } = await admin
    .from("user_magasins")
    .select("user_id")
    .eq("magasin_id", magasinId);

  const linkedIds = new Set<string>(
    (linksData as { user_id: string }[] | null ?? []).map((l) => l.user_id),
  );

  type ProfileRow = {
    id: string;
    nom: string | null;
    prenom: string | null;
    role: "admin" | "directeur" | "uploader";
    actif: boolean;
  };

  const users: MagasinUser[] = ((profilesData as unknown) as ProfileRow[] | null ?? [])
    .map((p) => ({
      id: p.id,
      nom: p.nom,
      prenom: p.prenom,
      initiales: computeInitiales(p.prenom, p.nom),
      role: p.role as Role,
    }))
    // Tri à 3 niveaux :
    //   1. Directeur du magasin courant en tête (user_magasins linked)
    //   2. Puis tri par rôle : directeur > admin
    //   3. Puis alphabétique sur prénom (ou nom à défaut)
    .sort((a, b) => {
      const aLinked = linkedIds.has(a.id);
      const bLinked = linkedIds.has(b.id);
      if (aLinked !== bLinked) return aLinked ? -1 : 1;
      if (a.role !== b.role) {
        if (a.role === "directeur") return -1;
        if (b.role === "directeur") return 1;
      }
      const ap = (a.prenom ?? a.nom ?? "").toLowerCase();
      const bp = (b.prenom ?? b.nom ?? "").toLowerCase();
      return ap.localeCompare(bp);
    });

  return ok(users);
}

// ─── Helpers internes (doivent rester non-exportés en "use server") ──────────

function computeInitiales(
  prenom: string | null,
  nom: string | null,
): string {
  const p = (prenom ?? "").trim();
  const n = (nom ?? "").trim();
  if (p && n) return (p[0] + n[0]).toUpperCase();
  if (p) return p.slice(0, 2).toUpperCase();
  if (n) return n.slice(0, 2).toUpperCase();
  return "??";
}
