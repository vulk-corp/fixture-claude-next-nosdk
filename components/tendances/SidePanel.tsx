"use client";

import { useState } from "react";
import {
  X, Bookmark, BookmarkCheck, Flame,
  Clock, Play, CheckCircle2, EyeOff,
  CalendarDays, Tag, Truck, ShoppingCart, AlertTriangle, BarChart2, HelpCircle,
  Loader2,
} from "lucide-react";
import { alertKey, type TendanceAlert } from "@/lib/data/types";
import { formatMagasin, fmtPct, fmtPts, fmtEur } from "@/lib/data/tendancesCalculations";
import { cn } from "@/lib/utils";
import IconBadge from "@/components/ui/IconBadge";
import ResoluModal from "./ResoluModal";
import { useSuiviPanel } from "@/lib/hooks/useSuiviPanel";
import type { SuiviStatut, SuiviOrigine } from "@/lib/types/database";

// ─── Types ───────────────────────────────────────────────────────────────────

interface SidePanelProps {
  alert: TendanceAlert | null;
  /** Map composite-key → suiviId fourni par TendancesView (suivisMap) */
  suivis: Set<string>;
  /** suiviId si l'alerte est déjà suivie en BDD — alimente useSuiviPanel */
  suiviId: string | null;
  /** magasin_id du suivi pour listMagasinUsers (dropdown Responsable) */
  magasinId: string | null;
  onToggleSuivi: (key: string) => void;
  onClose: () => void;
}

// ─── Statut config ───────────────────────────────────────────────────────────
// Les `key` sont maintenant ALIGNÉES sur les valeurs BDD (SuiviStatut) —
// avant on avait "attente", "en-cours" côté UI et "en_attente", "en_cours"
// côté BDD, avec mapping manuel fragile. Maintenant c'est 1:1.

const STATUTS: Array<{
  key: SuiviStatut;
  label: string;
  Icon: React.ElementType;
  activeCls: string;
  iconBg: string;
  iconColor: string;
}> = [
  {
    key: "en_attente",
    label: "En attente",
    Icon: Clock,
    activeCls: "bg-signal-long-light border-warning/30 text-warning font-semibold",
    iconBg: "bg-warning/15",
    iconColor: "text-warning",
  },
  {
    key: "en_cours",
    label: "En cours",
    Icon: Play,
    activeCls: "bg-info-light border-info/30 text-info font-semibold",
    iconBg: "bg-info/15",
    iconColor: "text-info",
  },
  {
    key: "resolu",
    label: "Résolu",
    Icon: CheckCircle2,
    activeCls: "bg-success-light border-success/30 text-success font-semibold",
    iconBg: "bg-success/15",
    iconColor: "text-success",
  },
  {
    key: "ignore",
    label: "Ignoré",
    Icon: EyeOff,
    activeCls: "bg-background border-border text-text-muted font-semibold",
    iconBg: "bg-background",
    iconColor: "text-text-dim",
  },
];

// ─── Origine config ──────────────────────────────────────────────────────────
// Les `key` alignées sur l'enum BDD SuiviOrigine (underscore, pas tiret).

const ORIGINES: Array<{
  key: SuiviOrigine;
  label: string;
  Icon: React.ElementType;
  wide?: boolean;
}> = [
  { key: "saisonnalite",         label: "Saisonnalité",       Icon: CalendarDays },
  { key: "promo_concurrence",    label: "Promo concurrence",  Icon: Tag },
  { key: "rupture_fournisseur",  label: "Rupture fournisseur",Icon: Truck },
  { key: "action_commerciale",   label: "Action commerciale", Icon: ShoppingCart },
  { key: "probleme_qualite",     label: "Problème qualité",   Icon: AlertTriangle },
  { key: "conjoncture",          label: "Conjoncture",        Icon: BarChart2 },
  { key: "autre",                label: "Autre",              Icon: HelpCircle, wide: true },
];

// ─── Composant principal ──────────────────────────────────────────────────────

export default function SidePanel({
  alert,
  suivis,
  suiviId,
  magasinId,
  onToggleSuivi,
  onClose,
}: SidePanelProps) {
  const {
    loading,
    pending,
    detail,
    activity,
    magasinUsers,
    setStatut,
    setOrigine,
    setResponsable,
    resolve,
    addComment,
  } = useSuiviPanel(suiviId, magasinId);

  const [comment, setComment] = useState("");
  const [resoluModalOpen, setResoluModalOpen] = useState(false);

  if (!alert) return null;

  // Utilise alertKey() partagé pour garantir l'alignement avec la clé BDD.
  const key = alertKey(alert);
  const isSuivi = suivis.has(key);
  const isFlop = alert.caEnJeu < 0;
  const isLong = alert.tag === "long" || alert.tag === "both";
  const isShort = alert.tag === "court" || alert.tag === "both";
  const groupEvol = alert.evol - alert.ecart;
  const currentWeek = alert.weeks4?.[alert.weeks4.length - 1];

  // Statut courant : vient du detail BDD si disponible, sinon défaut "en_attente"
  const currentStatut: SuiviStatut = detail?.statut ?? "en_attente";
  const currentOrigine: SuiviOrigine | null = detail?.origine ?? null;
  const currentResponsableId: string | null = detail?.responsable?.id ?? null;

  const currentStatutCfg = STATUTS.find((s) => s.key === currentStatut) ?? STATUTS[0];

  // ─── Handlers ──────────────────────────────────────────────────────────
  const handleStatutClick = (nextStatut: SuiviStatut) => {
    if (pending) return;
    // Pas de déclic : cliquer sur le statut courant ne fait rien
    if (nextStatut === currentStatut) return;
    if (nextStatut === "resolu") {
      // Ouvre la modal pour capturer le resolved_summary obligatoire
      setResoluModalOpen(true);
      return;
    }
    void setStatut(nextStatut).then(() => {
      // Après passage en ignore, fermeture auto (l'alerte sort de la liste active)
      if (nextStatut === "ignore") {
        onClose();
      }
    });
  };

  const handleResolve = async (summary: string) => {
    await resolve(summary);
    setResoluModalOpen(false);
    onClose();
  };

  const handleOrigineClick = (originKey: SuiviOrigine) => {
    if (pending) return;
    // Single-select : re-cliquer sur l'origine active la retire (toggle à None)
    const next = currentOrigine === originKey ? null : originKey;
    void setOrigine(next);
  };

  const handleResponsableChange = (userId: string) => {
    if (pending) return;
    void setResponsable(userId === "" ? null : userId);
  };

  const handleSendComment = async () => {
    const trimmed = comment.trim();
    if (!trimmed || pending) return;
    await addComment(trimmed);
    setComment("");
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/25 z-40 transition-opacity"
        onClick={onClose}
      />

      {/* Panel — 480px, border gauche 4px colorée */}
      <div
        className={cn(
          "fixed right-0 top-0 h-full w-[480px] bg-surface shadow-2xl z-50 flex flex-col overflow-hidden",
          "before:absolute before:inset-y-0 before:left-0 before:w-1",
          isFlop ? "before:bg-danger" : "before:bg-success"
        )}
      >

        {/* ── HEADER ─────────────────────────────────────────────────────── */}
        <div className="px-5 pt-[18px] pb-[14px] border-b border-border flex-shrink-0 bg-surface">
          <div className="flex items-start justify-between gap-2 mb-2.5">
            <div>
              {alert.filiere && (
                <div className="text-[10px] font-bold uppercase tracking-section text-text-dim mb-0.5">
                  {alert.filiere}
                </div>
              )}
              <h2 className="text-[17px] font-bold text-text-primary leading-tight tracking-[-0.02em]">
                {alert.famille_caisse}
              </h2>
              <p className="text-[12px] text-text-dim mt-0.5">
                {formatMagasin(alert.magasin)}
              </p>
            </div>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button
                onClick={() => onToggleSuivi(key)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-[5px] rounded-lg text-[12px] font-semibold border transition-all",
                  isSuivi
                    ? "bg-info-light border-info/30 text-info hover:bg-info/20"
                    : "bg-info-light/60 border-info/15 text-info hover:bg-info-light hover:border-info/30"
                )}
              >
                {isSuivi ? (
                  <BookmarkCheck className="w-3 h-3" />
                ) : (
                  <Bookmark className="w-3 h-3" />
                )}
                {isSuivi ? "Suivi" : "Suivre"}
              </button>
              <button
                onClick={onClose}
                className="w-7 h-7 rounded-lg border border-border bg-surface flex items-center justify-center text-text-dim hover:text-text-muted hover:bg-background transition-colors"
              >
                <X className="w-3 h-3" strokeWidth={2.5} />
              </button>
            </div>
          </div>

          {/* Header chips */}
          <div className="flex items-center gap-1.5">
            {/* Statut chip (seulement si suivi) */}
            {isSuivi && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 px-2.5 py-[3px] rounded-full text-[10.5px] font-semibold border",
                  currentStatutCfg.activeCls
                )}
              >
                <currentStatutCfg.Icon className="w-2.5 h-2.5" />
                {currentStatutCfg.label}
              </span>
            )}

            {/* Signal chip */}
            {isLong && (
              <span className="inline-flex items-center gap-1 px-2.5 py-[3px] rounded-full text-[10.5px] font-semibold border bg-signal-long-light border-warning/30 text-warning">
                <svg
                  className="w-2.5 h-2.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
                  <polyline points="16 7 22 7 22 13" />
                </svg>
                Longue durée
              </span>
            )}
            {isShort && !isLong && (
              <span className="inline-flex items-center gap-1 px-2.5 py-[3px] rounded-full text-[10.5px] font-semibold border bg-info-light border-info/30 text-info">
                <svg
                  className="w-2.5 h-2.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
                  <polyline points="16 7 22 7 22 13" />
                </svg>
                Court terme
              </span>
            )}
          </div>
        </div>

        {/* ── BANNIÈRE STREAK ≥ 4 ────────────────────────────────────────── */}
        {alert.streak >= 4 && (
          <div className="flex items-center gap-3 px-4 py-2.5 bg-danger/10 border-b border-danger/25 flex-shrink-0">
            <div className="w-7 h-7 rounded-lg bg-danger/15 flex items-center justify-center text-danger flex-shrink-0">
              <Flame className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-[12.5px] font-bold text-danger">
                {alert.streak} semaines consécutives
              </div>
              <div className="text-[11px] text-text-dim mt-0.5">
                Tendance installée · action prioritaire
              </div>
            </div>
            <div className="flex items-center gap-1 ml-auto">
              {Array.from({ length: Math.min(alert.streak, 5) }).map((_, i) => (
                <div key={i} className="w-2 h-2 rounded-full bg-danger/60" />
              ))}
            </div>
          </div>
        )}

        {/* ── BODY ───────────────────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto">

          {/* SECTION : PERFORMANCE DU MAGASIN */}
          <div className="px-5 py-4 border-b border-border bg-brand-surface">
            <div className="text-[10px] font-bold uppercase tracking-section text-brand mb-3.5">
              Performance du magasin
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {/* Carte 1 — Évolution */}
              <div
                className={cn(
                  "relative rounded-xl border border-border px-4 pt-3.5 pb-3.5 overflow-hidden",
                  "before:absolute before:left-0 before:top-0 before:bottom-0 before:w-1 before:rounded-l-xl",
                  isFlop ? "before:bg-danger" : "before:bg-success"
                )}
                style={{ paddingLeft: "20px" }}
              >
                <div className="text-[10px] font-bold uppercase tracking-label text-text-dim mb-2.5">
                  {currentWeek ? `Évolution S${currentWeek}` : "Évolution"}
                </div>
                <div
                  className={cn(
                    "text-[30px] font-extrabold leading-none tracking-[-0.03em] tabular-nums mb-1",
                    isFlop ? "text-danger" : "text-success"
                  )}
                >
                  {fmtPct(alert.evol)}
                </div>
                <div className="text-[11.5px] text-text-dim tabular-nums">
                  {fmtEur(alert.caEnJeu)} vs A-1
                </div>
              </div>

              {/* Carte 2 — Vs groupement */}
              <div
                className={cn(
                  "relative rounded-xl border border-border px-4 pt-3.5 pb-3.5 overflow-hidden",
                  "before:absolute before:left-0 before:top-0 before:bottom-0 before:w-1 before:rounded-l-xl",
                  isFlop ? "before:bg-danger" : "before:bg-success"
                )}
                style={{ paddingLeft: "20px" }}
              >
                <div className="text-[10px] font-bold uppercase tracking-label text-text-dim mb-2.5">
                  Vs groupement
                </div>
                <div
                  className={cn(
                    "text-[30px] font-extrabold leading-none tracking-[-0.03em] tabular-nums mb-1",
                    isFlop ? "text-danger" : "text-success"
                  )}
                >
                  {fmtPts(alert.ecart)}
                </div>
                <div className="text-[11.5px] text-text-dim tabular-nums">
                  groupe&nbsp;: {fmtPct(groupEvol)}
                </div>
              </div>
            </div>
          </div>

          {/* SECTION : QUALIFICATION — visible uniquement si suivi */}
          {isSuivi && (
            <div className="px-5 py-4 border-b border-border">
              <div className="flex items-center gap-2 mb-3.5">
                <div className="text-[10px] font-bold uppercase tracking-section text-brand">
                  Qualification
                </div>
                {loading && (
                  <Loader2 className="w-3 h-3 text-text-dim animate-spin" />
                )}
              </div>

              {/* Statut — 4 tags sur 1 ligne avec icon badges */}
              <div className="mb-4">
                <div className="text-[10.5px] font-semibold text-text-dim mb-2">Statut</div>
                <div className="flex items-center gap-1.5">
                  {STATUTS.map(({ key: sk, label, Icon, activeCls, iconBg, iconColor }) => {
                    const isActive = currentStatut === sk;
                    return (
                      <button
                        key={sk}
                        onClick={() => handleStatutClick(sk)}
                        disabled={pending || loading}
                        className={cn(
                          "flex-1 flex items-center justify-center gap-1.5 py-[7px] px-1 rounded-full border-[1.5px] text-[11.5px] font-medium transition-all",
                          isActive
                            ? activeCls
                            : "border-border text-text-dim hover:border-border hover:text-text-muted bg-surface",
                          (pending || loading) && "opacity-50 cursor-wait",
                        )}
                      >
                        <IconBadge
                          Icon={Icon}
                          bgCls={isActive ? iconBg : "bg-background"}
                          colorCls={isActive ? iconColor : "text-text-dim"}
                        />
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Origine — 2 colonnes avec icon badges (single-select) */}
              <div className="mb-4">
                <div className="text-[10.5px] font-semibold text-text-dim mb-2">Origine</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ORIGINES.map(({ key: ok, label, Icon, wide }) => {
                    const isActive = currentOrigine === ok;
                    return (
                      <button
                        key={ok}
                        onClick={() => handleOrigineClick(ok)}
                        disabled={pending || loading}
                        className={cn(
                          "flex items-center gap-2 px-3 py-[7px] rounded-lg border-[1.5px] text-[11.5px] font-medium transition-all text-left",
                          wide ? "col-span-2" : "",
                          isActive
                            ? "bg-brand/7 border-brand text-brand font-semibold"
                            : "border-border text-text-muted hover:border-border bg-surface",
                          (pending || loading) && "opacity-50 cursor-wait",
                        )}
                      >
                        <IconBadge
                          Icon={Icon}
                          bgCls={isActive ? "bg-brand/15" : "bg-background"}
                          colorCls={isActive ? "text-brand" : "text-text-dim"}
                        />
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Responsable — dropdown alimenté par listMagasinUsers */}
              <div>
                <div className="text-[10.5px] font-semibold text-text-dim mb-2">
                  Responsable
                </div>
                <select
                  value={currentResponsableId ?? ""}
                  onChange={(e) => handleResponsableChange(e.target.value)}
                  disabled={pending || loading || magasinUsers.length === 0}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[12.5px] text-text-primary outline-none cursor-pointer focus:border-brand focus:bg-surface font-sans disabled:opacity-50 disabled:cursor-wait"
                >
                  <option value="">— Non assigné —</option>
                  {magasinUsers.map((u) => {
                    const fullName =
                      [u.prenom, u.nom].filter(Boolean).join(" ") || u.initiales;
                    return (
                      <option key={u.id} value={u.id}>
                        {fullName}
                        {u.role === "admin" ? " (admin)" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          )}

          {/* SECTION : ACTIVITÉ — visible uniquement si suivi */}
          {isSuivi && (
            <div className="px-5 py-4 bg-brand-surface">
              <div className="text-[10px] font-bold uppercase tracking-section text-brand mb-3.5">
                Activité
              </div>

              {/* Composer */}
              <div className="flex items-start gap-2.5 mb-3.5">
                <div className="w-[30px] h-[30px] rounded-full bg-brand flex items-center justify-center text-white text-[11px] font-bold flex-shrink-0">
                  {detail?.responsable?.initiales ?? "—"}
                </div>
                <div className="flex-1">
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") void handleSendComment();
                    }}
                    placeholder="Ajouter un commentaire…"
                    disabled={pending}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[12.5px] text-text-muted resize-none h-16 outline-none focus:border-brand focus:bg-surface focus:text-text-primary font-sans transition-colors disabled:opacity-60"
                  />
                  <div className="flex justify-end mt-1.5">
                    <button
                      onClick={handleSendComment}
                      disabled={!comment.trim() || pending}
                      className="px-3.5 py-[5px] rounded-lg bg-brand text-white text-[12px] font-semibold hover:bg-brand/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {pending ? "…" : "Envoyer"}
                    </button>
                  </div>
                </div>
              </div>

              {/* Log activité (commentaires + changements de statut/origine/responsable) */}
              {loading ? (
                <div className="text-[12px] text-text-dim text-center py-4 italic">
                  Chargement de l&apos;activité…
                </div>
              ) : activity.length === 0 ? (
                <div className="text-[12px] text-text-dim text-center py-4 italic">
                  Aucune activité pour l&apos;instant
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {activity.map((a) => (
                    <ActivityItem key={a.id} row={a} />
                  ))}
                </div>
              )}
            </div>
          )}

        </div>
      </div>

      {/* Modal de clôture (résumé d'action obligatoire) */}
      <ResoluModal
        isOpen={resoluModalOpen}
        actionLabel="Clôturer"
        primaryLabel="Clôturer le suivi"
        onClose={() => setResoluModalOpen(false)}
        onConfirm={handleResolve}
        submitting={pending}
      />
    </>
  );
}

// ─── Sous-composant : rendu d'une ligne d'activité ───────────────────────────

function ActivityItem({ row }: { row: import("@/lib/types/database").SuiviActiviteRow }) {
  const created = new Date(row.created_at);
  const dateStr =
    created.toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }) +
    " · " +
    created.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });

  const authorInitiales = (row.author_name ?? "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase() || "??";

  // Label selon type
  let label: React.ReactNode = null;
  if (row.type === "comment") {
    label = <p className="text-[12px] text-text-primary whitespace-pre-wrap">{row.content}</p>;
  } else if (row.type === "created") {
    label = <p className="text-[12px] text-text-muted italic">a créé le suivi</p>;
  } else if (row.type === "statut_change") {
    label = (
      <p className="text-[12px] text-text-muted italic">
        a changé le statut : {row.from_value} → {row.to_value}
      </p>
    );
  } else if (row.type === "responsable_change") {
    label = (
      <p className="text-[12px] text-text-muted italic">
        a changé le responsable
      </p>
    );
  } else if (row.type === "origine_change") {
    label = (
      <p className="text-[12px] text-text-muted italic">
        a changé l&apos;origine : {row.to_value ?? "—"}
      </p>
    );
  } else if (row.type === "resolved") {
    label = (
      <p className="text-[12px] text-success whitespace-pre-wrap">
        <strong>Clôturé :</strong> {row.content}
      </p>
    );
  }

  return (
    <div className="flex items-start gap-2.5">
      <div className="w-[30px] h-[30px] rounded-full bg-brand flex items-center justify-center text-white text-[11px] font-bold flex-shrink-0">
        {authorInitiales}
      </div>
      <div className="flex-1 bg-background rounded-lg px-3 py-2 border border-border">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[11px] font-semibold text-text-primary">
            {row.author_name ?? "Inconnu"}
          </span>
          <span className="text-[10px] text-text-dim">{dateStr}</span>
        </div>
        {label}
      </div>
    </div>
  );
}
