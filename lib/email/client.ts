// Wrapper Resend.
//
// Singleton lazy : on n'instancie le client que si RESEND_API_KEY est posé.
// En dev/local sans clé, on retourne un stub qui no-op (log + return null) →
// permet de bosser sans envoyer d'emails de test à des vraies adresses.
//
// Le module est importable depuis Server Components / Server Actions / Route
// Handlers, mais JAMAIS côté client (la clé Resend ne doit pas leak).

import "server-only";
import { Resend } from "resend";

const FROM_ADDRESS = "Zyouane <noreply@zyouane.fr>";
const REPLY_TO     = "venet.n@gmail.com"; // pour que les directeurs puissent te répondre

let _resend: Resend | null = null;

function getClient(): Resend | null {
  if (_resend) return _resend;
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[email] RESEND_API_KEY absente — emails désactivés (mode dev safe).");
    }
    return null;
  }
  _resend = new Resend(key);
  return _resend;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  /** Optionnel — texte alternatif pour les clients sans HTML. Recommandé pour la délivrabilité. */
  text?: string;
  /** Tags Resend (pour filtrer les analytics). Ex : { template: 'weekly_digest_directeur' } */
  tags?: Array<{ name: string; value: string }>;
}

export interface SendEmailResult {
  ok: true;
  resendId: string;
}

export interface SendEmailError {
  ok: false;
  error: string;
}

/**
 * Envoie un email via Resend. Retourne `{ ok: false, error }` au lieu de
 * lever, pour que l'orchestrateur puisse logger l'échec et continuer
 * la boucle des autres destinataires.
 *
 * Si Resend n'est pas configuré (pas de clé), retourne `{ ok: false, error: 'no_client' }`.
 * L'orchestrateur logge en status='skipped' dans ce cas.
 */
export async function sendEmail(
  input: SendEmailInput,
): Promise<SendEmailResult | SendEmailError> {
  const client = getClient();
  if (!client) return { ok: false, error: "no_client" };

  try {
    const { data, error } = await client.emails.send({
      from:    FROM_ADDRESS,
      to:      [input.to],
      subject: input.subject,
      html:    input.html,
      text:    input.text,
      replyTo: REPLY_TO,
      tags:    input.tags,
    });

    if (error) {
      return { ok: false, error: error.message ?? String(error) };
    }
    if (!data?.id) {
      return { ok: false, error: "no_resend_id_returned" };
    }
    return { ok: true, resendId: data.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Adresse expéditeur visible des destinataires. Exposée pour les composants admin. */
export const EMAIL_FROM = FROM_ADDRESS;
