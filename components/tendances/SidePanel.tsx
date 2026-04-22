"use client";

import { useState } from "react";
import {
  X, Bookmark, BookmarkCheck, Flame,
  Clock, Play, CheckCircle2, EyeOff,
  CalendarDays, Tag, Truck, ShoppingCart, AlertTriangle, BarChart2, HelpCircle,
} from "lucide-react";
import { alertKey, type TendanceAlert } from "@/lib/data/types";
import { formatMagasin, fmtPct, fmtPts, fmtEur } from "@/lib/data/tendancesCalculations";
import { cn } from "@/lib/utils";
import IconBadge from "@/components/ui/IconBadge";

// ─── Types ───────────────────────────────────────────────────────────────────

type Statut = "attente" | "en-cours" | "resolu" | "ignore" | null;

interface SidePanelProps {
  alert: TendanceAlert | null;
  suivis: Set<string>;
  onToggleSuivi: (key: string) => void;
  onClose: () => void;
}

// ─── Statut config — icon badge format (identique KpiCard) ───────────────────

const STATUTS: Array<{
  key: Statut;
  label: string;
  Icon: React.ElementType;
  activeCls: string;
  iconBg: string;
  iconColor: string;
}> = [
  {
    key: "attente",
    label: "En attente",
    Icon: Clock,
    activeCls: "bg-signal-long-light border-warning/30 text-warning font-semibold",
    iconBg: "bg-warning/15",
    iconColor: "text-warning",
  },
  {
    key: "en-cours",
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

// ─── Origine config — icon badge format ──────────────────────────────────────

const ORIGINES: Array<{
  key: string;
  label: string;
  Icon: React.ElementType;
  wide?: boolean;
}> = [
  { key: "saisonnalite",       label: "Saisonnalité",       Icon: CalendarDays },
  { key: "promo-concurrence",  label: "Promo concurrence",  Icon: Tag },
  { key: "rupture-fournisseur",label: "Rupture fournisseur",Icon: Truck },
  { key: "action-commerciale", label: "Action commerciale", Icon: ShoppingCart },
  { key: "probleme-qualite",   label: "Problème qualité",   Icon: AlertTriangle },
  { key: "conjoncture",        label: "Conjoncture",        Icon: BarChart2 },
  { key: "autre",              label: "Autre",              Icon: HelpCircle, wide: true },
];

// ─── Composant principal ──────────────────────────────────────────────────────

export default function SidePanel({
  alert,
  suivis,
  onToggleSuivi,
  onClose,
}: SidePanelProps) {
  const [statut, setStatut] = useState<Statut>(null);
  const [origines, setOrigines] = useState<Set<string>>(new Set());
  const [comment, setComment] = useState("");
  const [comments, setComments] = useState<Array<{ text: string; date: Date }>>([]);

  if (!alert) return null;

  const handleSendComment = () => {
    const trimmed = comment.trim();
    if (!trimmed) return;
    setComments((prev) => [...prev, { text: trimmed, date: new Date() }]);
    setComment("");
  };

  // Utilise alertKey() partagé pour garantir l'alignement avec la clé BDD
  // (secteur null → "", pas "null" littéral — cf. commentaire dans types.ts).
  const key = alertKey(alert);
  const isSuivi = suivis.has(key);
  const isFlop = alert.caEnJeu < 0;
  const isLong = alert.tag === "long" || alert.tag === "both";
  const isShort = alert.tag === "court" || alert.tag === "both";

  // Évolution du groupement : evol_magasin − écart = evol_groupe
  const groupEvol = alert.evol - alert.ecart;

  // Semaine courante (dernier élément de weeks4 si dispo)
  const currentWeek = alert.weeks4?.[alert.weeks4.length - 1];

  const toggleOrigine = (k: string) => {
    setOrigines((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };

  // Chip statut courant
  const currentStatutCfg = STATUTS.find((s) => s.key === statut) ?? STATUTS[0];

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
            {/* Statut chip */}
            <span
              className={cn(
                "inline-flex items-center gap-1 px-2.5 py-[3px] rounded-full text-[10.5px] font-semibold border",
                currentStatutCfg.activeCls
              )}
            >
              <currentStatutCfg.Icon className="w-2.5 h-2.5" />
              {currentStatutCfg.label}
            </span>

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
              <div className="text-[10px] font-bold uppercase tracking-section text-brand mb-3.5">
                Qualification
              </div>

              {/* Statut — 4 tags sur 1 ligne avec icon badges */}
              <div className="mb-4">
                <div className="text-[10.5px] font-semibold text-text-dim mb-2">Statut</div>
                <div className="flex items-center gap-1.5">
                  {STATUTS.map(({ key: sk, label, Icon, activeCls, iconBg, iconColor }) => (
                    <button
                      key={sk as string}
                      onClick={() => setStatut(statut === sk ? null : sk)}
                      className={cn(
                        "flex-1 flex items-center justify-center gap-1.5 py-[7px] px-1 rounded-full border-[1.5px] text-[11.5px] font-medium transition-all",
                        statut === sk
                          ? activeCls
                          : "border-border text-text-dim hover:border-border hover:text-text-muted bg-surface"
                      )}
                    >
                      <IconBadge
                        Icon={Icon}
                        bgCls={statut === sk ? iconBg : "bg-background"}
                        colorCls={statut === sk ? iconColor : "text-text-dim"}
                      />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Origine — 2 colonnes avec icon badges */}
              <div className="mb-4">
                <div className="text-[10.5px] font-semibold text-text-dim mb-2">Origine</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ORIGINES.map(({ key: ok, label, Icon, wide }) => {
                    const isActive = origines.has(ok);
                    return (
                      <button
                        key={ok}
                        onClick={() => toggleOrigine(ok)}
                        className={cn(
                          "flex items-center gap-2 px-3 py-[7px] rounded-lg border-[1.5px] text-[11.5px] font-medium transition-all text-left",
                          wide ? "col-span-2" : "",
                          isActive
                            ? "bg-brand/7 border-brand text-brand font-semibold"
                            : "border-border text-text-muted hover:border-border bg-surface"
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

              {/* Responsable */}
              <div>
                <div className="text-[10.5px] font-semibold text-text-dim mb-2">
                  Responsable
                </div>
                <select className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[12.5px] text-text-primary outline-none cursor-pointer focus:border-brand focus:bg-surface font-sans">
                  <option>Max Sageau</option>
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
                  MS
                </div>
                <div className="flex-1">
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") handleSendComment();
                    }}
                    placeholder="Ajouter un commentaire…"
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[12.5px] text-text-muted resize-none h-16 outline-none focus:border-brand focus:bg-surface focus:text-text-primary font-sans transition-colors"
                  />
                  <div className="flex justify-end mt-1.5">
                    <button
                      onClick={handleSendComment}
                      disabled={!comment.trim()}
                      className="px-3.5 py-[5px] rounded-lg bg-brand text-white text-[12px] font-semibold hover:bg-brand/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Envoyer
                    </button>
                  </div>
                </div>
              </div>

              {/* Log commentaires */}
              {comments.length === 0 ? (
                <div className="text-[12px] text-text-dim text-center py-4 italic">
                  Aucune activité pour l&apos;instant
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {comments.map((c, i) => (
                    <div key={i} className="flex items-start gap-2.5">
                      <div className="w-[30px] h-[30px] rounded-full bg-brand flex items-center justify-center text-white text-[11px] font-bold flex-shrink-0">
                        MS
                      </div>
                      <div className="flex-1 bg-background rounded-lg px-3 py-2 border border-border">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[11px] font-semibold text-text-primary">Max Sageau</span>
                          <span className="text-[10px] text-text-dim">
                            {c.date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {c.date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                        <p className="text-[12px] text-text-primary whitespace-pre-wrap">{c.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>
      </div>
    </>
  );
}
