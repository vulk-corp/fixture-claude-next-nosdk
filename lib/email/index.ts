// Façade publique du module email.
//
// Importer toujours depuis `@/lib/email` plutôt que des sous-modules pour
// garder une surface d'API claire et pouvoir refactorer en interne.

export type {
  EmailTemplate,
  EmailMode,
  EmailStatus,
  EmailSettings,
  EmailLogRow,
} from "./types";

export {
  sendEmail,
  EMAIL_FROM,
  type SendEmailInput,
  type SendEmailResult,
  type SendEmailError,
} from "./client";

export {
  getEmailSettings,
  setEmailSetting,
  getTestRecipients,
  addTestRecipient,
  removeTestRecipient,
} from "./settings";

export {
  logEmail,
  alreadySent,
  listRecentLogs,
  type LogEmailInput,
} from "./log";

export {
  sendWeeklyDigests,
  type SendDigestsResult,
} from "./orchestrator";
