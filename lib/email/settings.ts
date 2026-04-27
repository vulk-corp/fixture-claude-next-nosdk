// Helpers de lecture/écriture des settings email.
//
// L'orchestrateur lit ces settings AVANT chaque envoi pour respecter les
// 3 niveaux de contrôle (master switch, mode test/prod, opt-in user).

import "server-only";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import type { EmailMode, EmailSettings } from "./types";

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

/**
 * Lit les settings globaux (master switch + mode).
 * Fallback safe : si la table n'existe pas ou que la lecture échoue,
 * on retourne `{ enabled: false }` → rien ne part. Sécurité par défaut.
 */
export async function getEmailSettings(): Promise<EmailSettings> {
  try {
    const admin = getAdminClient();
    const { data, error } = await admin
      .from("email_settings")
      .select("key, value");

    if (error || !data) {
      console.warn("[email/settings] read error, fallback OFF:", error);
      return { enabled: false, mode: "test" };
    }

    const map = new Map(data.map((r: { key: string; value: unknown }) => [r.key, r.value]));
    const enabled = Boolean(map.get("weekly_digest_enabled"));
    const modeRaw = map.get("weekly_digest_mode");
    const mode: EmailMode = modeRaw === "prod" ? "prod" : "test";

    return { enabled, mode };
  } catch (e) {
    console.error("[email/settings] threw, fallback OFF:", e);
    return { enabled: false, mode: "test" };
  }
}

/**
 * Met à jour un setting (admin uniquement — la RLS bloque les autres,
 * mais ici on utilise le service role donc le check d'autorisation doit
 * être fait EN AMONT côté Server Action).
 */
export async function setEmailSetting(
  key: "weekly_digest_enabled" | "weekly_digest_mode",
  value: boolean | EmailMode,
  updatedBy: string,
): Promise<void> {
  const admin = getAdminClient();
  // JSONB : on stocke booléen ou string JSON
  const jsonbValue = typeof value === "boolean" ? value : value;

  const { error } = await admin
    .from("email_settings")
    .upsert(
      { key, value: jsonbValue, updated_by: updatedBy, updated_at: new Date().toISOString() },
      { onConflict: "key" },
    );

  if (error) throw new Error(`setEmailSetting ${key} failed: ${error.message}`);
}

/**
 * Retourne la liste des emails whitelistés (mode test).
 * Tableau vide si table inaccessible.
 */
export async function getTestRecipients(): Promise<string[]> {
  try {
    const admin = getAdminClient();
    const { data, error } = await admin
      .from("email_test_recipients")
      .select("email")
      .order("added_at", { ascending: false });

    if (error || !data) return [];
    return data.map((r: { email: string }) => r.email);
  } catch {
    return [];
  }
}

/** Ajoute un email à la whitelist test. Idempotent (ON CONFLICT DO NOTHING). */
export async function addTestRecipient(email: string, addedBy: string): Promise<void> {
  const admin = getAdminClient();
  const { error } = await admin
    .from("email_test_recipients")
    .upsert({ email, added_by: addedBy }, { onConflict: "email" });
  if (error) throw new Error(`addTestRecipient failed: ${error.message}`);
}

/** Retire un email de la whitelist test. */
export async function removeTestRecipient(email: string): Promise<void> {
  const admin = getAdminClient();
  const { error } = await admin
    .from("email_test_recipients")
    .delete()
    .eq("email", email);
  if (error) throw new Error(`removeTestRecipient failed: ${error.message}`);
}
