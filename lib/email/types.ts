// Types partagés du module email.
//
// On garde les libellés des modes/templates en dur ici pour qu'ils soient
// importables depuis n'importe quel fichier (UI admin, orchestrateur, log)
// sans risque de typo entre client et serveur.

/** Templates d'email supportés — doivent matcher email_log.template */
export type EmailTemplate =
  | "weekly_digest_directeur"
  | "weekly_digest_admin"
  | "test_envoi";                  // bouton "Envoyer un test" UI admin

/** Mode d'envoi global */
export type EmailMode = "test" | "prod";

/** Statut d'un envoi (matche email_log.status) */
export type EmailStatus = "sent" | "failed" | "skipped";

/** Settings globaux exposés à l'app (résultat de getEmailSettings()) */
export interface EmailSettings {
  enabled: boolean;
  mode: EmailMode;
}

/** Une ligne de email_log telle qu'on l'expose à l'UI admin */
export interface EmailLogRow {
  id: string;
  userId: string | null;
  recipientEmail: string;
  template: EmailTemplate;
  semaine: number | null;
  annee: number | null;
  status: EmailStatus;
  resendId: string | null;
  error: string | null;
  metadata: Record<string, unknown> | null;
  sentAt: string;
}
