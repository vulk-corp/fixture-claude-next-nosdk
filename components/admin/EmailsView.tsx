"use client";

// UI client de la page /administration/emails.
//
// Layout :
//   1. Toggle global (master switch) + radio test/prod
//   2. Whitelist (mode test)
//   3. Bouton "Envoyer un test" → choisit un user + une semaine
//   4. Historique des 50 derniers envois

import { useState, useTransition } from "react";
import { Mail, Send, Trash2, Plus, AlertCircle, CheckCircle2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  setEmailEnabledAction,
  setEmailModeAction,
  addTestRecipientAction,
  removeTestRecipientAction,
  sendTestEmailAction,
} from "@/app/(app)/administration/emails/actions";
import type { EmailSettings, EmailLogRow } from "@/lib/email";

interface UserOption {
  id: string;
  email: string;
  role: "admin" | "directeur";
  prenom: string | null;
  nom: string | null;
}

interface Props {
  settings: EmailSettings;
  recipients: string[];
  logs: EmailLogRow[];
  users: UserOption[];
  weeks: number[];
  latestWeek: number;
}

export default function EmailsView({ settings, recipients, logs, users, weeks, latestWeek }: Props) {
  const [enabled, setEnabled] = useState(settings.enabled);
  const [mode, setMode]       = useState<"test" | "prod">(settings.mode);
  const [recipientList, setRecipientList] = useState<string[]>(recipients);
  const [newRecipient, setNewRecipient]   = useState("");
  const [errorMsg, setErrorMsg]           = useState<string | null>(null);
  const [successMsg, setSuccessMsg]       = useState<string | null>(null);

  const [testWeek, setTestWeek]       = useState<number>(latestWeek);
  const [testUserIds, setTestUserIds] = useState<string[]>([]);
  const [isPending, startTransition]  = useTransition();

  function toggleEnabled() {
    const next = !enabled;
    setEnabled(next);
    startTransition(async () => {
      await setEmailEnabledAction(next);
    });
  }

  function changeMode(next: "test" | "prod") {
    setMode(next);
    startTransition(async () => {
      await setEmailModeAction(next);
    });
  }

  async function handleAddRecipient() {
    setErrorMsg(null);
    const email = newRecipient.trim().toLowerCase();
    if (!email) return;
    const res = await addTestRecipientAction(email);
    if ("error" in res) {
      setErrorMsg(res.error);
      return;
    }
    setRecipientList((prev) => prev.includes(email) ? prev : [email, ...prev]);
    setNewRecipient("");
  }

  async function handleRemoveRecipient(email: string) {
    const res = await removeTestRecipientAction(email);
    if ("error" in res) {
      setErrorMsg(res.error);
      return;
    }
    setRecipientList((prev) => prev.filter((e) => e !== email));
  }

  function toggleTestUser(id: string) {
    setTestUserIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleSendTest() {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (testUserIds.length === 0) {
      setErrorMsg("Sélectionne au moins un destinataire.");
      return;
    }
    startTransition(async () => {
      const res = await sendTestEmailAction({
        semaine: testWeek,
        annee: 2026,
        userIds: testUserIds,
      });
      if (res.failed > 0 && res.sent === 0) {
        const reasons = res.details?.filter((d) => d.status === "failed").map((d) => d.reason).join(", ");
        setErrorMsg(`Échec : ${reasons || "raison inconnue"}`);
      } else {
        setSuccessMsg(`Test envoyé : ${res.sent} envoi(s), ${res.skipped} skip(s), ${res.failed} échec(s).`);
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3">
        <Mail className="w-6 h-6 text-brand" />
        <h1 className="text-[22px] font-bold tracking-[-0.03em] text-text-primary">
          Notifications email
        </h1>
      </div>

      {/* ── Bandeaux feedback ──────────────────────────────────────────────── */}
      {errorMsg && (
        <div className="flex items-start gap-2 px-4 py-3 rounded-[9px] bg-danger-light border border-danger/30 text-danger text-[13px]">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="flex-1">{errorMsg}</div>
          <button onClick={() => setErrorMsg(null)} className="text-danger/70 hover:text-danger"><X className="w-4 h-4" /></button>
        </div>
      )}
      {successMsg && (
        <div className="flex items-start gap-2 px-4 py-3 rounded-[9px] bg-success-light border border-success/30 text-success text-[13px]">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="flex-1">{successMsg}</div>
          <button onClick={() => setSuccessMsg(null)} className="text-success/70 hover:text-success"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* ── Section 1 : Master switch + mode ───────────────────────────────── */}
      <section className="bg-surface rounded-xl border border-border p-5 space-y-5">
        <div>
          <h2 className="text-[15px] font-bold text-text-primary">Configuration globale</h2>
          <p className="text-[12px] text-text-muted mt-1">
            Le digest hebdomadaire est envoyé automatiquement après chaque ingestion CA réussie.
          </p>
        </div>

        {/* Master switch */}
        <div className="flex items-center justify-between p-4 bg-background-alt rounded-[9px]">
          <div>
            <div className="text-[13px] font-semibold text-text-primary">
              Activer les emails hebdomadaires
            </div>
            <div className="text-[12px] text-text-muted mt-0.5">
              {enabled
                ? "Les emails partent après chaque import."
                : "Aucun email ne sera envoyé tant que ce switch est OFF."}
            </div>
          </div>
          <button
            onClick={toggleEnabled}
            disabled={isPending}
            role="switch"
            aria-checked={enabled}
            className={cn(
              "relative w-11 h-6 rounded-full transition-colors",
              enabled ? "bg-brand" : "bg-border",
              isPending && "opacity-60",
            )}
          >
            <span className={cn(
              "absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform",
              enabled ? "translate-x-[22px]" : "translate-x-0.5",
            )} />
          </button>
        </div>

        {/* Mode test/prod */}
        <div className="space-y-2">
          <div className="text-[12px] font-semibold text-text-muted uppercase tracking-wider">Mode</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => changeMode("test")}
              disabled={isPending}
              className={cn(
                "p-4 rounded-[9px] border-2 text-left transition-colors",
                mode === "test"
                  ? "border-brand bg-brand/5"
                  : "border-border hover:border-text-dim",
              )}
            >
              <div className={cn("text-[13px] font-semibold", mode === "test" ? "text-brand" : "text-text-primary")}>
                Test
              </div>
              <div className="text-[11.5px] text-text-muted mt-1">
                Envoi uniquement aux emails de la whitelist ci-dessous.
              </div>
            </button>
            <button
              onClick={() => changeMode("prod")}
              disabled={isPending}
              className={cn(
                "p-4 rounded-[9px] border-2 text-left transition-colors",
                mode === "prod"
                  ? "border-brand bg-brand/5"
                  : "border-border hover:border-text-dim",
              )}
            >
              <div className={cn("text-[13px] font-semibold", mode === "prod" ? "text-brand" : "text-text-primary")}>
                Production
              </div>
              <div className="text-[11.5px] text-text-muted mt-1">
                Envoi à tous les directeurs et admins actifs avec opt-in ON.
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* ── Section 2 : Whitelist (visible en mode test) ───────────────────── */}
      {mode === "test" && (
        <section className="bg-surface rounded-xl border border-border p-5 space-y-4">
          <div>
            <h2 className="text-[15px] font-bold text-text-primary">Whitelist mode test</h2>
            <p className="text-[12px] text-text-muted mt-1">
              Seuls ces emails recevront les digests tant que le mode est sur Test.
            </p>
          </div>

          <div className="flex gap-2">
            <input
              type="email"
              value={newRecipient}
              onChange={(e) => setNewRecipient(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleAddRecipient(); }}
              placeholder="email@exemple.fr"
              className="flex-1 h-10 px-3 rounded-[9px] border border-border bg-surface text-[13px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/10"
            />
            <button
              onClick={handleAddRecipient}
              disabled={isPending}
              className="flex items-center gap-1.5 h-10 px-4 rounded-[9px] bg-brand text-white text-[13px] font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Ajouter
            </button>
          </div>

          {recipientList.length === 0 ? (
            <div className="text-center py-6 text-[12.5px] text-text-dim italic">
              Aucun email dans la whitelist. Aucun envoi ne partira en mode Test.
            </div>
          ) : (
            <div className="space-y-1.5">
              {recipientList.map((email) => (
                <div
                  key={email}
                  className="flex items-center justify-between px-3 py-2 rounded-[7px] bg-background-alt border border-border"
                >
                  <span className="text-[13px] text-text-primary">{email}</span>
                  <button
                    onClick={() => handleRemoveRecipient(email)}
                    disabled={isPending}
                    className="text-text-dim hover:text-danger transition-colors"
                    aria-label={`Retirer ${email}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── Section 3 : Envoyer un test ────────────────────────────────────── */}
      <section className="bg-surface rounded-xl border border-border p-5 space-y-4">
        <div>
          <h2 className="text-[15px] font-bold text-text-primary">Envoyer un test</h2>
          <p className="text-[12px] text-text-muted mt-1">
            Bypass le master switch et la whitelist. Idéal pour relire le rendu visuel.
            L&apos;email part vers l&apos;adresse réelle du user sélectionné.
          </p>
        </div>

        <div className="grid grid-cols-[140px_1fr] gap-3 items-start">
          <label className="text-[12px] font-semibold text-text-muted pt-2.5">Semaine</label>
          <select
            value={testWeek}
            onChange={(e) => setTestWeek(Number(e.target.value))}
            className="h-10 px-3 rounded-[9px] border border-border bg-surface text-[13px] outline-none focus:border-brand"
          >
            {weeks.slice(-12).reverse().map((w) => (
              <option key={w} value={w}>Semaine {w}{w === latestWeek ? " (dernière)" : ""}</option>
            ))}
          </select>

          <label className="text-[12px] font-semibold text-text-muted pt-2.5">Destinataires</label>
          <div className="space-y-1.5 max-h-[280px] overflow-y-auto border border-border rounded-[9px] p-2 bg-background-alt">
            {users.length === 0 ? (
              <div className="text-[12.5px] text-text-dim italic px-2 py-3">Aucun user éligible.</div>
            ) : (
              users.map((u) => {
                const checked = testUserIds.includes(u.id);
                const fullName = [u.prenom, u.nom].filter(Boolean).join(" ") || u.email;
                return (
                  <label
                    key={u.id}
                    className={cn(
                      "flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] cursor-pointer transition-colors",
                      checked ? "bg-brand/10" : "hover:bg-surface",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTestUser(u.id)}
                      className="w-4 h-4"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-[12.5px] font-medium text-text-primary truncate">
                        {fullName}
                        <span className={cn(
                          "ml-2 inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase",
                          u.role === "admin" ? "bg-warning/15 text-warning" : "bg-info-light text-info",
                        )}>
                          {u.role}
                        </span>
                      </div>
                      <div className="text-[11px] text-text-dim truncate">{u.email}</div>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>

        <button
          onClick={handleSendTest}
          disabled={isPending || testUserIds.length === 0}
          className="flex items-center gap-2 h-10 px-5 rounded-[9px] bg-brand text-white text-[13px] font-semibold hover:opacity-90 disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          {isPending ? "Envoi…" : `Envoyer un test (${testUserIds.length} destinataire${testUserIds.length > 1 ? "s" : ""})`}
        </button>
      </section>

      {/* ── Section 4 : Historique ─────────────────────────────────────────── */}
      <section className="bg-surface rounded-xl border border-border p-5 space-y-3">
        <div>
          <h2 className="text-[15px] font-bold text-text-primary">Historique des envois (50 derniers)</h2>
        </div>

        {logs.length === 0 ? (
          <div className="text-center py-6 text-[12.5px] text-text-dim italic">
            Aucun envoi pour le moment.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="text-left text-text-dim uppercase text-[10.5px] font-semibold tracking-wider border-b border-border">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Destinataire</th>
                  <th className="py-2 pr-3">Template</th>
                  <th className="py-2 pr-3">Semaine</th>
                  <th className="py-2 pr-3">Statut</th>
                  <th className="py-2 pr-3">Détail</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id} className="border-b border-border last:border-b-0">
                    <td className="py-2 pr-3 text-text-muted whitespace-nowrap">
                      {new Date(l.sentAt).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </td>
                    <td className="py-2 pr-3 text-text-primary truncate max-w-[200px]">{l.recipientEmail}</td>
                    <td className="py-2 pr-3 text-text-muted">{l.template.replace("weekly_digest_", "")}</td>
                    <td className="py-2 pr-3 text-text-muted">{l.semaine ?? "—"}</td>
                    <td className="py-2 pr-3">
                      <span className={cn(
                        "inline-block px-2 py-0.5 rounded text-[10.5px] font-bold uppercase",
                        l.status === "sent"    && "bg-success-light text-success",
                        l.status === "failed"  && "bg-danger-light text-danger",
                        l.status === "skipped" && "bg-background-alt text-text-dim",
                      )}>
                        {l.status}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-text-dim text-[11.5px] truncate max-w-[260px]">
                      {l.error ?? l.resendId ?? ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
