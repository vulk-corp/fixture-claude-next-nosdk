"use server";

// Server Actions pour la page admin /administration/emails.
//
// Toutes ces actions vérifient que l'user courant est admin avant de muter
// quoi que ce soit. Le service_role est utilisé en interne donc il faut
// gatekeep côté code (la RLS le ferait aussi mais on évite un round-trip).

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/require-role";
import {
  setEmailSetting,
  addTestRecipient,
  removeTestRecipient,
} from "@/lib/email/settings";
import { sendWeeklyDigests } from "@/lib/email/orchestrator";
import type { EmailMode, SendDigestsResult } from "@/lib/email";

const PATH = "/administration/emails";

/** Master switch ON/OFF */
export async function setEmailEnabledAction(enabled: boolean): Promise<{ ok: true }> {
  const { profile } = await requireRole(["admin"]);
  await setEmailSetting("weekly_digest_enabled", enabled, profile.id);
  revalidatePath(PATH);
  return { ok: true };
}

/** Mode test/prod */
export async function setEmailModeAction(mode: EmailMode): Promise<{ ok: true }> {
  const { profile } = await requireRole(["admin"]);
  await setEmailSetting("weekly_digest_mode", mode, profile.id);
  revalidatePath(PATH);
  return { ok: true };
}

/** Ajouter un email à la whitelist test */
export async function addTestRecipientAction(email: string): Promise<{ ok: true } | { error: string }> {
  const { profile } = await requireRole(["admin"]);
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || !trimmed.includes("@")) return { error: "Email invalide" };
  try {
    await addTestRecipient(trimmed, profile.id);
    revalidatePath(PATH);
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erreur inconnue" };
  }
}

/** Retirer un email de la whitelist test */
export async function removeTestRecipientAction(email: string): Promise<{ ok: true } | { error: string }> {
  await requireRole(["admin"]);
  try {
    await removeTestRecipient(email);
    revalidatePath(PATH);
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erreur inconnue" };
  }
}

/**
 * Bouton "Envoyer un test" — déclenche un envoi ponctuel pour la semaine donnée
 * vers la liste de users explicitement ciblée (admin uniquement).
 *
 * Bypass le master switch (forceUserIds), mais respecte alreadySent.
 * Si on veut renvoyer le même semaine, il faut d'abord supprimer les lignes
 * email_log correspondantes.
 */
export async function sendTestEmailAction(args: {
  semaine: number;
  annee: number;
  userIds: string[];
}): Promise<SendDigestsResult> {
  await requireRole(["admin"]);
  const baseUrl = inferBaseUrl();
  const result = await sendWeeklyDigests({
    semaine: args.semaine,
    annee: args.annee,
    baseUrl,
    forceUserIds: args.userIds,
  });
  revalidatePath(PATH);
  return result;
}

/**
 * Re-déclenche manuellement l'envoi pour une semaine donnée (utile si le
 * trigger après ingestion a foiré, ou pour back-filler).
 * Respecte le master switch.
 */
export async function triggerWeeklyDigestsAction(args: {
  semaine: number;
  annee: number;
}): Promise<SendDigestsResult> {
  await requireRole(["admin"]);
  const baseUrl = inferBaseUrl();
  const result = await sendWeeklyDigests({
    semaine: args.semaine,
    annee: args.annee,
    baseUrl,
  });
  revalidatePath(PATH);
  return result;
}

/**
 * Détermine l'URL absolue selon l'environnement.
 *   - Prod : NEXT_PUBLIC_SITE_URL si défini, sinon zyouane.fr
 *   - Preview Vercel : VERCEL_URL (sans protocole)
 *   - Dev local : localhost:3000
 */
function inferBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_ENV === "production") return "https://zyouane.fr";
  if (process.env.VERCEL_ENV === "preview") return "https://preprod.zyouane.fr";
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}
