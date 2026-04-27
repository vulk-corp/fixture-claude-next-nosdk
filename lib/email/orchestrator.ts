// Orchestrateur : envoi des digests hebdomadaires.
//
// Appelé après la fin de l'ingestion CA (`commitImportAction`) via `after()`.
// Peut aussi être appelé manuellement via le bouton "Envoyer un test" admin.
//
// Logique :
//   1. Lire les settings (master switch + mode test/prod) → bail si OFF
//   2. Si mode = test → charger la whitelist
//   3. Lister les users éligibles (admins + directeurs actifs avec opt-in ON)
//   4. Charger ca_data + comptes suivi (1 fois, partagé)
//   5. Pour chaque user :
//      a. Skip si email pas dans whitelist (mode test)
//      b. Skip si alreadySent (anti-doublon)
//      c. Build payload selon role
//      d. Skip si payload vide (cas directeur sans data semaine N)
//      e. sendEmail + logEmail
//   6. Retour : compteurs sent / skipped / failed

import "server-only";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { sendEmail } from "./client";
import { getEmailSettings, getTestRecipients } from "./settings";
import { logEmail, alreadySent } from "./log";
import { buildDirecteurEmail } from "./templates/weekly-digest-directeur";
import { buildAdminEmail } from "./templates/weekly-digest-admin";
import { buildDirecteurPayload, buildAdminPayload } from "./payload";
import { getAllCaData } from "@/lib/data/ca-repository";
import type { CaRow } from "@/lib/data/types";

export interface SendDigestsResult {
  sent: number;
  skipped: number;
  failed: number;
  reason?: string;
  details?: Array<{ userId: string | null; email: string; status: string; reason?: string }>;
}

interface EligibleUser {
  id: string;
  email: string;
  role: "admin" | "directeur";
  optIn: boolean;
  uperfNames: string[];   // [] pour admin
}

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

/**
 * Lit tous les users éligibles + leur scope magasin.
 *
 * Eligible = profile.actif=true ET role IN ('admin','directeur').
 * On ne filtre PAS encore sur l'opt-in ici, c'est fait dans la boucle
 * (pour pouvoir logger en 'skipped' avec une raison claire).
 */
async function listEligibleUsers(): Promise<EligibleUser[]> {
  const admin = getAdminClient();

  // 1. Profiles actifs (admin + directeur)
  const { data: profiles, error: pErr } = await admin
    .from("profiles")
    .select("id, role, actif, email_weekly_digest")
    .in("role", ["admin", "directeur"])
    .eq("actif", true);

  if (pErr || !profiles) {
    console.error("[email/orchestrator] profiles fetch failed:", pErr);
    return [];
  }

  // 2. Emails depuis auth.users (admin API)
  const userIds = profiles.map((p: { id: string }) => p.id);
  const emailMap = new Map<string, string>();
  // listUsers() max 1000/page, suffisant pour notre volume
  const { data: authData, error: aErr } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (aErr || !authData) {
    console.error("[email/orchestrator] auth.listUsers failed:", aErr);
    return [];
  }
  for (const u of authData.users) {
    if (u.email && userIds.includes(u.id)) emailMap.set(u.id, u.email);
  }

  // 3. user_magasins (scope par directeur)
  const { data: userMags, error: umErr } = await admin
    .from("user_magasins")
    .select("user_id, magasins!inner(nom, nom_uperf)");
  if (umErr) {
    console.warn("[email/orchestrator] user_magasins fetch failed:", umErr);
  }
  const scopeByUser = new Map<string, string[]>();
  type UMRow = { user_id: string; magasins: { nom: string; nom_uperf: string | null } | null };
  for (const row of (userMags ?? []) as unknown as UMRow[]) {
    const m = row.magasins;
    if (!m) continue;
    const arr = scopeByUser.get(row.user_id) ?? [];
    arr.push(m.nom_uperf ?? m.nom.toUpperCase());
    scopeByUser.set(row.user_id, arr);
  }

  // 4. Build EligibleUser[]
  const users: EligibleUser[] = [];
  type ProfileRow = { id: string; role: "admin" | "directeur"; email_weekly_digest: boolean };
  for (const p of profiles as ProfileRow[]) {
    const email = emailMap.get(p.id);
    if (!email) continue; // pas d'email = pas d'envoi (cas user supprimé sur auth)
    users.push({
      id: p.id,
      email,
      role: p.role,
      optIn: p.email_weekly_digest,
      uperfNames: scopeByUser.get(p.id) ?? [],
    });
  }
  return users;
}

/** Compte les suivis actifs scopés par magasin UPerf (pour directeur). */
async function countSuivisActifsByScope(uperfNames: string[]): Promise<number> {
  if (uperfNames.length === 0) return 0;
  try {
    const admin = getAdminClient();
    // suivi.magasin contient le nom UPerf (cf. mémoire clé magasin).
    // En pratique on s'appuie sur magasins.nom pour matcher — un join pourrait être nécessaire
    // selon le schéma. Ici on assume que `magasin_id` peut être joined pour récupérer le nom.
    const { count, error } = await admin
      .from("suivi")
      .select("id, magasins!inner(nom_uperf, nom)", { count: "exact", head: false })
      .in("statut", ["en_attente", "en_cours"]);
    if (error) {
      console.warn("[email/orchestrator] count suivis failed:", error);
      return 0;
    }
    void count;
    // Filtrage côté JS car l'IN sur jointure n'est pas direct via PostgREST
    type SRow = { id: string; magasins: { nom_uperf: string | null; nom: string } | null };
    const set = new Set(uperfNames);
    const { data } = await admin
      .from("suivi")
      .select("id, magasins!inner(nom_uperf, nom)")
      .in("statut", ["en_attente", "en_cours"]);
    let n = 0;
    for (const row of (data ?? []) as unknown as SRow[]) {
      const m = row.magasins;
      if (!m) continue;
      const k = m.nom_uperf ?? m.nom.toUpperCase();
      if (set.has(k)) n++;
    }
    return n;
  } catch (e) {
    console.error("[email/orchestrator] countSuivisActifsByScope threw:", e);
    return 0;
  }
}

/** Compte les suivis actifs sur tout le groupement (admin). */
async function countSuivisActifsTotal(): Promise<{ actifs: number; resolusCetteSemaine: number }> {
  try {
    const admin = getAdminClient();
    const { count: actifs } = await admin
      .from("suivi")
      .select("id", { count: "exact", head: true })
      .in("statut", ["en_attente", "en_cours"]);

    const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
    const { count: resolus } = await admin
      .from("suivi")
      .select("id", { count: "exact", head: true })
      .eq("statut", "resolu")
      .gte("resolved_at", since);

    return { actifs: actifs ?? 0, resolusCetteSemaine: resolus ?? 0 };
  } catch {
    return { actifs: 0, resolusCetteSemaine: 0 };
  }
}

/**
 * Envoie les digests pour la semaine donnée. Idempotent (anti-doublon par user).
 *
 * @param opts.semaine semaine cible (ex: 14)
 * @param opts.annee   année cible (ex: 2026)
 * @param opts.baseUrl URL absolue (ex: "https://zyouane.fr") pour les liens
 * @param opts.forceUserIds (optionnel) ne dispatcher qu'à cette liste de user ids
 *   (utilisé pour le bouton "Envoyer un test" qui cible un user précis).
 */
export async function sendWeeklyDigests(opts: {
  semaine: number;
  annee: number;
  baseUrl: string;
  forceUserIds?: string[];
}): Promise<SendDigestsResult> {
  const { semaine, annee, baseUrl, forceUserIds } = opts;
  const result: SendDigestsResult = { sent: 0, skipped: 0, failed: 0, details: [] };

  // 1. Settings
  const settings = await getEmailSettings();
  if (!settings.enabled && !forceUserIds) {
    result.reason = "master_switch_off";
    return result;
  }

  // 2. Whitelist si mode test (sauf si forceUserIds qui bypasse)
  let whitelist: Set<string> | null = null;
  if (settings.mode === "test" && !forceUserIds) {
    whitelist = new Set(await getTestRecipients());
  }

  // 3. Users éligibles
  let users = await listEligibleUsers();
  if (forceUserIds) {
    const set = new Set(forceUserIds);
    users = users.filter((u) => set.has(u.id));
  }
  if (users.length === 0) {
    result.reason = "no_eligible_users";
    return result;
  }

  // 4. Données partagées (CA + comptes admin)
  let rawData: CaRow[];
  try {
    rawData = await getAllCaData();
  } catch (e) {
    console.error("[email/orchestrator] getAllCaData failed:", e);
    result.reason = "ca_data_unavailable";
    return result;
  }
  const adminCounts = await countSuivisActifsTotal();

  // 5. Loop
  for (const u of users) {
    // a. Opt-in
    if (!u.optIn && !forceUserIds) {
      result.skipped++;
      result.details!.push({ userId: u.id, email: u.email, status: "skipped", reason: "opt_in_off" });
      await logEmail({
        userId: u.id, recipientEmail: u.email,
        template: u.role === "admin" ? "weekly_digest_admin" : "weekly_digest_directeur",
        semaine, annee, status: "skipped", error: "opt_in_off",
      });
      continue;
    }

    // b. Whitelist test
    if (whitelist && !whitelist.has(u.email)) {
      result.skipped++;
      result.details!.push({ userId: u.id, email: u.email, status: "skipped", reason: "not_in_test_whitelist" });
      continue; // pas de log : éviter de polluer email_log avec des skip prévisibles en mode test
    }

    // c. Anti-doublon
    const template = u.role === "admin" ? "weekly_digest_admin" : "weekly_digest_directeur";
    if (await alreadySent(u.id, template, semaine, annee)) {
      result.skipped++;
      result.details!.push({ userId: u.id, email: u.email, status: "skipped", reason: "already_sent" });
      continue;
    }

    // d. Build payload + email
    try {
      let subject: string;
      let html: string;
      let text: string;
      let metadata: Record<string, unknown>;

      if (u.role === "admin") {
        const payload = buildAdminPayload({
          rawData, week: semaine, annee,
          nbSuivisActifs: adminCounts.actifs,
          nbSuivisResolusCetteSemaine: adminCounts.resolusCetteSemaine,
          baseUrl,
        });
        if (!payload) {
          result.skipped++;
          result.details!.push({ userId: u.id, email: u.email, status: "skipped", reason: "no_dashboard_data" });
          await logEmail({
            userId: u.id, recipientEmail: u.email, template,
            semaine, annee, status: "skipped", error: "no_dashboard_data",
          });
          continue;
        }
        ({ subject, html, text } = buildAdminEmail(payload));
        metadata = {
          nbBaisse: payload.nbBaisse,
          nbHausse: payload.nbHausse,
          nbStable: payload.nbStable,
          topBaissesCount: payload.topBaissesGroupement.length,
        };
      } else {
        // Directeur — skip s'il n'a aucun magasin affecté
        if (u.uperfNames.length === 0) {
          result.skipped++;
          result.details!.push({ userId: u.id, email: u.email, status: "skipped", reason: "no_magasins_assigned" });
          await logEmail({
            userId: u.id, recipientEmail: u.email, template,
            semaine, annee, status: "skipped", error: "no_magasins_assigned",
          });
          continue;
        }
        const nbSuivis = await countSuivisActifsByScope(u.uperfNames);
        const payload = buildDirecteurPayload({
          rawData, week: semaine, annee,
          scopeUperfNames: u.uperfNames,
          nbSuivisActifs: nbSuivis,
          baseUrl,
        });
        // Skip si tous les magasins sont sans data pour la semaine (rare mais possible)
        if (payload.magasins.length === 0) {
          result.skipped++;
          result.details!.push({ userId: u.id, email: u.email, status: "skipped", reason: "no_magasin_data" });
          await logEmail({
            userId: u.id, recipientEmail: u.email, template,
            semaine, annee, status: "skipped", error: "no_magasin_data",
          });
          continue;
        }
        ({ subject, html, text } = buildDirecteurEmail(payload));
        metadata = {
          nbMagasins: payload.magasins.length,
          nbTendancesBaisse: payload.nbTendancesBaisse,
          nbSuivisActifs: payload.nbSuivisActifs,
        };
      }

      // e. Send + log
      const sendResult = await sendEmail({
        to: u.email,
        subject,
        html,
        text,
        tags: [
          { name: "template", value: template },
          { name: "semaine", value: String(semaine) },
        ],
      });

      if (sendResult.ok) {
        result.sent++;
        result.details!.push({ userId: u.id, email: u.email, status: "sent" });
        await logEmail({
          userId: u.id, recipientEmail: u.email, template,
          semaine, annee, status: "sent",
          resendId: sendResult.resendId,
          metadata,
        });
      } else {
        result.failed++;
        result.details!.push({ userId: u.id, email: u.email, status: "failed", reason: sendResult.error });
        await logEmail({
          userId: u.id, recipientEmail: u.email, template,
          semaine, annee, status: "failed",
          error: sendResult.error,
          metadata,
        });
      }
    } catch (e) {
      result.failed++;
      const msg = e instanceof Error ? e.message : String(e);
      result.details!.push({ userId: u.id, email: u.email, status: "failed", reason: msg });
      await logEmail({
        userId: u.id, recipientEmail: u.email,
        template: u.role === "admin" ? "weekly_digest_admin" : "weekly_digest_directeur",
        semaine, annee, status: "failed", error: msg,
      });
    }
  }

  return result;
}
