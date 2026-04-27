"use client";

import { useState, useTransition } from "react";
import { Mail, User as UserIcon, AlertCircle, CheckCircle2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { updateMyEmailDigestAction } from "@/app/actions/notifications";

interface Props {
  email: string;
  prenom: string | null;
  nom: string | null;
  role: "admin" | "directeur" | "uploader";
  initialOptIn: boolean;
}

const ROLE_LABEL: Record<Props["role"], string> = {
  admin:     "Administrateur",
  directeur: "Directeur",
  uploader:  "Importateur",
};

export default function CompteView({ email, prenom, nom, role, initialOptIn }: Props) {
  const [optIn, setOptIn] = useState(initialOptIn);
  const [errorMsg, setErrorMsg]     = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const fullName = [prenom, nom].filter(Boolean).join(" ") || "—";

  function handleToggleOptIn() {
    const next = !optIn;
    setOptIn(next);
    setErrorMsg(null);
    setSuccessMsg(null);

    startTransition(async () => {
      const res = await updateMyEmailDigestAction(next);
      if ("error" in res) {
        // Rollback UI si erreur
        setOptIn(!next);
        setErrorMsg(res.error);
      } else {
        setSuccessMsg(next
          ? "Tu recevras le récap chaque semaine après l'import."
          : "Désabonné. Tu peux te ré-abonner à tout moment.");
      }
    });
  }

  return (
    <div className="space-y-6 max-w-3xl">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3">
        <UserIcon className="w-6 h-6 text-brand" />
        <h1 className="text-[22px] font-bold tracking-[-0.03em] text-text-primary">
          Mon compte
        </h1>
      </div>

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

      {/* ── Section : Profil (read-only) ───────────────────────────────────── */}
      <section className="bg-surface rounded-xl border border-border p-5 space-y-4">
        <h2 className="text-[15px] font-bold text-text-primary">Profil</h2>
        <div className="grid grid-cols-[140px_1fr] gap-y-3 text-[13px]">
          <div className="text-text-muted">Nom</div>
          <div className="text-text-primary font-medium">{fullName}</div>

          <div className="text-text-muted">Email</div>
          <div className="text-text-primary font-medium">{email}</div>

          <div className="text-text-muted">Rôle</div>
          <div>
            <span className={cn(
              "inline-block px-2 py-0.5 rounded text-[11px] font-bold uppercase",
              role === "admin"     && "bg-warning/15 text-warning",
              role === "directeur" && "bg-info-light text-info",
              role === "uploader"  && "bg-background-alt text-text-muted",
            )}>
              {ROLE_LABEL[role]}
            </span>
          </div>
        </div>
        <p className="text-[11.5px] text-text-dim">
          Ces infos sont gérées par l&apos;administrateur. Si tu repères une erreur, contacte-le.
        </p>
      </section>

      {/* ── Section : Notifications ────────────────────────────────────────── */}
      <section className="bg-surface rounded-xl border border-border p-5 space-y-4">
        <div>
          <h2 className="text-[15px] font-bold text-text-primary">Notifications email</h2>
          <p className="text-[12px] text-text-muted mt-1">
            Active ou désactive les emails que Zyouane t&apos;envoie.
          </p>
        </div>

        <div className="flex items-start justify-between p-4 bg-background-alt rounded-[9px] gap-4">
          <div className="flex gap-3 flex-1 min-w-0">
            <Mail className="w-4 h-4 text-brand mt-0.5 shrink-0" />
            <div>
              <div className="text-[13px] font-semibold text-text-primary">
                Récap hebdomadaire
              </div>
              <div className="text-[12px] text-text-muted mt-0.5">
                Un email après chaque import des données — ton CA, tes tendances à la baisse,
                tes tâches à suivre. Envoyé chaque semaine.
              </div>
            </div>
          </div>
          <button
            onClick={handleToggleOptIn}
            disabled={isPending}
            role="switch"
            aria-checked={optIn}
            className={cn(
              "relative w-11 h-6 rounded-full transition-colors shrink-0",
              optIn ? "bg-brand" : "bg-border",
              isPending && "opacity-60",
            )}
          >
            <span className={cn(
              "absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform",
              optIn ? "translate-x-[22px]" : "translate-x-0.5",
            )} />
          </button>
        </div>
      </section>
    </div>
  );
}
