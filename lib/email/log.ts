// Helpers d'écriture/lecture du email_log.
//
// L'orchestrateur insère 1 ligne par tentative d'envoi (sent / failed / skipped).
// L'UI admin lit les N derniers pour debug.

import "server-only";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import type { EmailLogRow, EmailStatus, EmailTemplate } from "./types";

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

export interface LogEmailInput {
  userId: string | null;
  recipientEmail: string;
  template: EmailTemplate;
  semaine?: number;
  annee?: number;
  status: EmailStatus;
  resendId?: string;
  error?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Logge une tentative d'envoi. Ne lève jamais (best effort).
 *
 * Conflit unique sur (user_id, template, semaine, annee) WHERE status='sent' :
 * si un re-jeu d'ingestion essaie de re-envoyer un email déjà envoyé, l'INSERT
 * lèvera une violation → on catch silencieusement et on retourne false.
 */
export async function logEmail(input: LogEmailInput): Promise<boolean> {
  try {
    const admin = getAdminClient();
    const { error } = await admin.from("email_log").insert({
      user_id:         input.userId,
      recipient_email: input.recipientEmail,
      template:        input.template,
      semaine:         input.semaine ?? null,
      annee:           input.annee ?? null,
      status:          input.status,
      resend_id:       input.resendId ?? null,
      error:           input.error ?? null,
      metadata:        input.metadata ?? null,
    });
    if (error) {
      // 23505 = unique_violation → email déjà envoyé pour cette semaine, on ignore
      if (error.code === "23505") return false;
      console.error("[email/log] insert failed:", error);
      return false;
    }
    return true;
  } catch (e) {
    console.error("[email/log] threw:", e);
    return false;
  }
}

/**
 * Vérifie si un email a déjà été envoyé avec succès pour ce user+template+semaine.
 * Évite un envoi en double avant même d'appeler Resend (économie d'API call + spam).
 */
export async function alreadySent(
  userId: string,
  template: EmailTemplate,
  semaine: number,
  annee: number,
): Promise<boolean> {
  try {
    const admin = getAdminClient();
    const { data, error } = await admin
      .from("email_log")
      .select("id")
      .eq("user_id", userId)
      .eq("template", template)
      .eq("semaine", semaine)
      .eq("annee", annee)
      .eq("status", "sent")
      .limit(1)
      .maybeSingle();
    if (error) return false;
    return data !== null;
  } catch {
    return false;
  }
}

/** Lit les N derniers logs pour l'UI admin. */
export async function listRecentLogs(limit: number = 50): Promise<EmailLogRow[]> {
  try {
    const admin = getAdminClient();
    const { data, error } = await admin
      .from("email_log")
      .select("*")
      .order("sent_at", { ascending: false })
      .limit(limit);
    if (error || !data) return [];

    return data.map((r) => ({
      id:             r.id as string,
      userId:         r.user_id as string | null,
      recipientEmail: r.recipient_email as string,
      template:       r.template as EmailTemplate,
      semaine:        r.semaine as number | null,
      annee:          r.annee as number | null,
      status:         r.status as EmailStatus,
      resendId:       r.resend_id as string | null,
      error:          r.error as string | null,
      metadata:       r.metadata as Record<string, unknown> | null,
      sentAt:         r.sent_at as string,
    }));
  } catch {
    return [];
  }
}
