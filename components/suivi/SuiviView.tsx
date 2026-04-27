"use client";

import { useState, useMemo, useTransition } from "react";
import {
  Clock, Play, CheckCircle2,
  Bookmark, BookmarkCheck, Flame, TrendingDown,
} from "lucide-react";
import { Suspense } from "react";
import type { SuiviItem, SuiviStatut } from "@/lib/data/types";
import { retirerSuivi, getSuivi } from "@/app/actions/suivi";
import KpiCard from "@/components/dashboard/KpiCard";
import StreakBadge from "@/components/ui/StreakBadge";
import Chip from "@/components/ui/Chip";
import WeekPicker from "@/components/ui/WeekPicker";
import SidePanel from "@/components/tendances/SidePanel";
import AutresUSidePanel from "@/components/tendances/AutresUSidePanel";
import ConfirmRetirerModal from "@/components/tendances/ConfirmRetirerModal";
import DataFreshnessBadge from "@/components/shared/DataFreshnessBadge";
import type { FreshnessState } from "@/lib/data/freshness";
import { formatMagasin } from "@/lib/data/tendancesCalculations";
import { cn } from "@/lib/utils";
import HelpButton from "@/components/help/HelpButton";
import PageGuide from "@/components/help/PageGuide";
import { SUIVI_KPIS, SUIVI_GUIDE } from "@/lib/help/suivi";

// ─── Statut config ────────────────────────────────────────────────────────────
const STATUT_CFG: Record<SuiviStatut, {
  label: string;
  Icon: React.ElementType;
  textCls: string;
  bgCls: string;
  borderCls: string;
  borderColor: string;
}> = {
  en_attente: {
    label: "En attente", Icon: Clock,
    textCls: "text-warning", bgCls: "bg-signal-long-light",
    borderCls: "border-warning/30", borderColor: "before:bg-warning",
  },
  en_cours: {
    label: "En cours", Icon: Play,
    textCls: "text-info", bgCls: "bg-info-light",
    borderCls: "border-info/30", borderColor: "before:bg-info",
  },
  resolu: {
    label: "Resolu", Icon: CheckCircle2,
    textCls: "text-success", bgCls: "bg-success-light",
    borderCls: "border-success/30", borderColor: "before:bg-success",
  },
};

const GRID = "150px minmax(210px, 1fr) 120px 80px 130px 130px 140px 90px";

// ─── Adapter SuiviItem → TendanceAlert (pour le SidePanel existant) ───────────
function toAlert(s: SuiviItem) {
  return {
    magasin: s.magasin,
    filiere: s.filiere,
    secteur: s.secteur,
    famille_caisse: s.famille_caisse,
    ca2026: 0, ca2025: 0,
    caEnJeu: s.caEnJeu,
    evol: s.evol,
    mean: 0, sigma: 1,
    ecart: s.ecart,
    z: 0,
    tag: s.tag,
    zMoy: null, zScores: null, weeks4: null,
    streak: s.streak,
  };
}

// ─── Composant principal ──────────────────────────────────────────────────────
interface SuiviViewProps {
  weeks: number[];
  selectedWeek: number;
  dateRange: string;
  freshness: FreshnessState;
  canImport: boolean;
  initialSuivis: SuiviItem[];
  /** profile.id de l'user connecté — pour comparer au responsable */
  currentUserId: string;
}

export default function SuiviView({ weeks, selectedWeek, dateRange, freshness, canImport, initialSuivis, currentUserId }: SuiviViewProps) {
  const [suivis, setSuivis]               = useState<SuiviItem[]>(initialSuivis);
  const [filterStatut, setFilterStatut]   = useState<SuiviStatut | "tous">("tous");
  const [filterMag, setFilterMag]         = useState("");
  const [filterResp, setFilterResp]       = useState("");
  const [selectedKey, setSelectedKey]     = useState<string | null>(null);
  const [hoveredBtnKey, setHoveredBtnKey] = useState<string | null>(null);
  const [pendingKey, setPendingKey]       = useState<string | null>(null);
  const [, startTransition]               = useTransition();
  // Modal de confirmation — même pattern que TendancesView / AutresUView.
  const [confirmState, setConfirmState]   = useState<{
    key: string;
    suiviId: string;
    responsableLabel: string;
  } | null>(null);

  const nbByStatut = useMemo(() => {
    const c = { en_attente: 0, en_cours: 0, resolu: 0 };
    suivis.forEach((s) => { c[s.statut]++; });
    return c;
  }, [suivis]);

  const magasins     = useMemo(() => [...new Set(suivis.map((s) => s.magasin))].sort(), [suivis]);
  const responsables = useMemo(() => (
    [...new Set(suivis.map((s) => s.responsable).filter(Boolean) as string[])].sort()
  ), [suivis]);

  const filtered = useMemo(() => {
    let r = [...suivis];
    if (filterStatut !== "tous") r = r.filter((s) => s.statut === filterStatut);
    if (filterMag)  r = r.filter((s) => s.magasin === filterMag);
    if (filterResp) r = r.filter((s) => s.responsable === filterResp);
    const order: Record<SuiviStatut, number> = { en_attente: 0, en_cours: 1, resolu: 2 };
    r.sort((a, b) => order[a.statut] - order[b.statut] || Math.abs(b.caEnJeu) - Math.abs(a.caEnJeu));
    return r;
  }, [suivis, filterStatut, filterMag, filterResp]);

  const selectedItem = suivis.find((s) => s.key === selectedKey) ?? null;

  /**
   * Exécute le retrait effectif d'un suivi (optimistic + BDD + rollback).
   * Appelé soit directement (retrait d'un suivi dont l'user est responsable),
   * soit après confirmation de la modal (retrait d'un suivi d'un tiers).
   */
  function doRetirer(key: string, suiviId: string) {
    const snapshot = suivis;

    // Optimistic : on retire immédiatement de la liste et on ferme le panel
    setSuivis((prev) => prev.filter((s) => s.key !== key));
    if (selectedKey === key) setSelectedKey(null);
    setPendingKey(key);

    startTransition(async () => {
      try {
        const res = await retirerSuivi(suiviId);
        if ("error" in res) {
          console.error("[SuiviView] retirerSuivi:", res.error);
          // Rollback : la ligne revient dans la liste
          setSuivis(snapshot);
          const msg = res.error.toLowerCase().includes("row-level security") ||
                      res.error.toLowerCase().includes("violates")
            ? "Impossible de retirer ce suivi : droits insuffisants."
            : `Échec du retrait : ${res.error}`;
          window.alert(msg);
        }
      } catch (e) {
        console.error("[SuiviView] retirerSuivi exception:", e);
        setSuivis(snapshot);
        window.alert("Erreur inattendue lors du retrait. Réessaye.");
      } finally {
        setPendingKey((k) => (k === key ? null : k));
      }
    });
  }

  /**
   * Retire un suivi : soft-delete BDD (statut = 'ignore') + retrait optimiste
   * de la liste locale. En cas d'échec server action, on restaure la ligne.
   *
   * Option C UX guard : avant le retrait, on fetch getSuivi pour comparer le
   * responsable courant au currentUserId. Si c'est un tiers (admin qui retire
   * un suivi attribué au directeur, par ex.), on ouvre la modal de confirmation
   * avant d'exécuter le retrait — qui ferme le suivi pour tout le monde
   * (shared au niveau magasin, pas par-user).
   *
   * Appelé depuis 2 endroits :
   *   - le bouton "Suivi" dans le tableau (hover → "Retirer")
   *   - la prop onToggleSuivi du SidePanel (mêmes sémantiques que TendancesView)
   */
  async function removeFromSuivi(key: string) {
    // Debounce : ignore les clics pendant qu'une mutation est en cours
    if (pendingKey === key) return;

    const item = suivis.find((s) => s.key === key);
    if (!item) return;

    // Fallback legacy : si l'item n'a pas d'id BDD (ne devrait plus arriver en
    // prod, mais la signature de SuiviItem marque id comme optionnel), on se
    // contente d'un retrait local sans persister.
    if (!item.id) {
      setSuivis((prev) => prev.filter((s) => s.key !== key));
      if (selectedKey === key) setSelectedKey(null);
      return;
    }

    const suiviId = item.id;

    // Pre-check : fetch le responsable_id actuel depuis la BDD.
    // On ne peut pas se baser sur SuiviItem.responsable (display name) car
    // on a besoin de l'ID pour comparer au currentUserId. Si le fetch échoue,
    // on laisse passer (best-effort — la modal est une sécurité UX, pas de
    // sécurité métier : la policy RLS reste le garde-fou réel).
    try {
      const detail = await getSuivi(suiviId);
      if ("ok" in detail && detail.data.responsable && detail.data.responsable.id !== currentUserId) {
        const r = detail.data.responsable;
        const full = [r.prenom, r.nom].filter(Boolean).join(" ").trim();
        setConfirmState({
          key,
          suiviId,
          responsableLabel: full || "un autre utilisateur",
        });
        return;
      }
    } catch (e) {
      // Silencieux : on continue vers le retrait direct si le pre-check casse.
      console.warn("[SuiviView] getSuivi pre-check failed:", e);
    }

    // Chemin par défaut : user est responsable (ou pas de responsable) → retrait direct.
    doRetirer(key, suiviId);
  }

  function fmtDate(iso: string) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }).replace(".", "");
  }

  // ── Empty state ──────────────────────────────────────────────────────────────
  if (suivis.length === 0) {
    return (
      <>
        <div className="flex items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-[22px] font-bold tracking-[-0.03em] text-text-primary">Suivi</h1>
            <DataFreshnessBadge state={freshness} canImport={canImport} />
          </div>
          <Suspense fallback={<div className="w-[260px] h-10 bg-border animate-pulse rounded-[9px]" />}>
            <WeekPicker weeks={weeks} selectedWeek={selectedWeek} dateRange={dateRange} basePath="/suivi" />
          </Suspense>
        </div>
        <div className="bg-surface rounded-xl border border-border p-14 text-center shadow-sm">
          <p className="text-[15px] font-semibold text-text-primary mb-2">Aucune tendance suivie</p>
          <p className="text-[13px] text-text-dim">
            Cliquez sur &ldquo;Suivre&rdquo; depuis la page Tendances pour commencer
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      {/* ── SidePanel ──────────────────────────────────────────────────────── */}
      {/* Routage : un suivi sur magasin externe (isAutresU) doit s'ouvrir dans
          AutresUSidePanel (hypothèses de surperformance) plutôt que SidePanel
          (origines de baisse). Les deux panels ont la MÊME signature de props,
          donc swap trivial. Le currentOrigine en BDD (ex: meilleur_assortiment)
          matchera alors bien un bouton de la liste rendue → le tag s'allume
          visuellement, ce qui n'était pas le cas avec SidePanel seul. */}
      {selectedItem && (
        selectedItem.isAutresU ? (
          <AutresUSidePanel
            alert={toAlert(selectedItem)}
            suivis={new Set([selectedItem.key])}
            suiviId={selectedItem.id ?? null}
            magasinId={null}
            onToggleSuivi={(key) => removeFromSuivi(key)}
            onClose={() => setSelectedKey(null)}
          />
        ) : (
          <SidePanel
            alert={toAlert(selectedItem)}
            suivis={new Set([selectedItem.key])}
            // suiviId : toujours présent ici (on liste des suivis BDD), fallback null
            // au cas où un item legacy sans id traînerait — SuiviItem.id est optionnel.
            suiviId={selectedItem.id ?? null}
            // magasinId : résolu via getSuivi.detail.magasin_id par le hook.
            magasinId={null}
            onToggleSuivi={(key) => removeFromSuivi(key)}
            onClose={() => setSelectedKey(null)}
          />
        )
      )}

      {/* ── Modal confirmation "Retirer un suivi attribué à un tiers" ──────── */}
      {confirmState && (
        <ConfirmRetirerModal
          isOpen={true}
          responsableLabel={confirmState.responsableLabel}
          submitting={pendingKey === confirmState.key}
          onConfirm={() => {
            const { key, suiviId } = confirmState;
            setConfirmState(null);
            doRetirer(key, suiviId);
          }}
          onClose={() => setConfirmState(null)}
        />
      )}

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-[22px] font-bold tracking-[-0.03em] text-text-primary">Suivi</h1>
          <DataFreshnessBadge state={freshness} canImport={canImport} />
        </div>
        <div className="flex items-center gap-2.5">
          <PageGuide guide={SUIVI_GUIDE} />
          <Suspense fallback={<div className="w-[260px] h-10 bg-border animate-pulse rounded-[9px]" />}>
            <WeekPicker weeks={weeks} selectedWeek={selectedWeek} dateRange={dateRange} basePath="/suivi" />
          </Suspense>
        </div>
      </div>

      {/* ── KPI Cards ─────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-3.5 mb-5">
        <KpiCard
          variant="warning"
          label="En attente"
          count={nbByStatut.en_attente}
          destLabel="Filtrer"
          icon={Clock}
          onClick={() => setFilterStatut(filterStatut === "en_attente" ? "tous" : "en_attente")}
          helpDef={SUIVI_KPIS.enAttente}
        />
        <KpiCard
          variant="info"
          label="En cours"
          count={nbByStatut.en_cours}
          destLabel="Filtrer"
          icon={Play}
          onClick={() => setFilterStatut(filterStatut === "en_cours" ? "tous" : "en_cours")}
          helpDef={SUIVI_KPIS.enCours}
        />
        <KpiCard
          variant="success"
          label="Resolu"
          count={nbByStatut.resolu}
          destLabel="Filtrer"
          icon={CheckCircle2}
          onClick={() => setFilterStatut(filterStatut === "resolu" ? "tous" : "resolu")}
          helpDef={SUIVI_KPIS.resolu}
        />
      </div>

      {/* ── Filter row ─────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-1.5 py-2.5 mb-3 flex-nowrap overflow-x-auto">
        <span className="text-[10px] font-semibold text-text-dim uppercase tracking-label mr-0.5 flex-shrink-0">
          Statut
        </span>
        <Chip active={filterStatut === "tous"} onClick={() => setFilterStatut("tous")}>Tous</Chip>
        <Chip active={filterStatut === "en_attente"} onClick={() => setFilterStatut("en_attente")}>En attente</Chip>
        <Chip active={filterStatut === "en_cours"} onClick={() => setFilterStatut("en_cours")}>En cours</Chip>
        <Chip active={filterStatut === "resolu"} onClick={() => setFilterStatut("resolu")}>Resolu</Chip>

        <div className="w-px h-5 bg-border mx-1 flex-shrink-0" />

        <select
          value={filterMag}
          onChange={(e) => setFilterMag(e.target.value)}
          className="h-[30px] px-2.5 rounded-[7px] border border-border bg-surface text-[11.5px] text-text-dim outline-none cursor-pointer flex-shrink-0"
        >
          <option value="">Tous les magasins</option>
          {magasins.map((m) => (
            <option key={m} value={m}>{formatMagasin(m)}</option>
          ))}
        </select>

        <div className="w-px h-5 bg-border mx-1 flex-shrink-0" />

        <select
          value={filterResp}
          onChange={(e) => setFilterResp(e.target.value)}
          className="h-[30px] px-2.5 rounded-[7px] border border-border bg-surface text-[11.5px] text-text-dim outline-none cursor-pointer flex-shrink-0"
        >
          <option value="">Tous les responsables</option>
          {responsables.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </div>

      {/* ── Table ──────────────────────────────────────────────────────────── */}
      <div className="bg-surface rounded-xl border border-border overflow-hidden shadow-sm">

        {/* En-tetes colonnes */}
        <div
          className="grid border-b border-border bg-background-alt"
          style={{ gridTemplateColumns: GRID, padding: "9px 24px" }}
        >
          {([
            { label: "Magasin", cls: "" },
            { label: "Famille de caisses", cls: "pr-4" },
            { label: "Signal", cls: "", helpKey: "colSignal" as const },
            { label: "Durée", cls: "", helpKey: "colDuree" as const },
            { label: "Statut", cls: "", helpKey: "colStatut" as const },
            { label: "Responsable", cls: "", helpKey: "colResponsable" as const },
            { label: "Dernière modif.", cls: "" },
            { label: "", cls: "" },
          ]).map((h, i) => (
            <div
              key={h.label || `actions-${i}`}
              className={cn("text-[10.5px] font-semibold text-text-dim uppercase tracking-label truncate inline-flex items-center", h.cls)}
            >
              {h.label}
              {h.helpKey && <HelpButton def={SUIVI_KPIS[h.helpKey]} size="sm" />}
            </div>
          ))}
        </div>

        {/* Lignes */}
        {filtered.length === 0 ? (
          <div className="py-14 text-center text-[13px] text-text-dim">
            Aucun suivi correspondant aux filtres.
          </div>
        ) : (
          filtered.map((s) => {
            const stCfg     = STATUT_CFG[s.statut];
            const isSelected = selectedKey === s.key;
            const isBtnHov  = hoveredBtnKey === s.key;
            const isShort   = s.tag === "court" || s.tag === "both";
            const isLong    = s.tag === "long"  || s.tag === "both";

            const respShort = s.responsable
              ? `${s.responsable.split(" ")[0]} ${(s.responsable.split(" ")[1] ?? "")[0]}.`
              : null;

            return (
              <div
                key={s.key}
                onClick={() => setSelectedKey(isSelected ? null : s.key)}
                className={cn(
                  "grid items-center cursor-pointer transition-colors border-b border-border last:border-b-0 relative",
                  // Left accent bar (before pseudo)
                  "before:absolute before:inset-y-0 before:left-0 before:w-1",
                  stCfg.borderColor,
                  isSelected ? "bg-brand/5" : "hover:bg-background/50"
                )}
                style={{ gridTemplateColumns: GRID, padding: "13px 24px" }}
              >
                {/* Magasin */}
                <div className="min-w-0 pr-3">
                  <span className="text-[13px] font-semibold text-text-primary break-words leading-snug">
                    {formatMagasin(s.magasin)}
                  </span>
                </div>

                {/* Famille de caisses (famille noir + secteur gris) */}
                <div className="pr-4 min-w-0">
                  <div className="text-[13px] font-semibold text-text-primary break-words leading-snug">
                    {s.famille_caisse}
                  </div>
                  {s.secteur && s.secteur !== s.famille_caisse && (
                    <div className="text-[11px] text-text-dim break-words leading-snug mt-0.5">{s.secteur}</div>
                  )}
                </div>

                {/* Signal */}
                <div>
                  <div className="flex flex-col gap-0.5">
                    {isShort && (
                      <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold bg-info-light text-info w-fit">
                        <TrendingDown className="w-2.5 h-2.5" />
                        Courte
                      </span>
                    )}
                    {isLong && (
                      <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold bg-signal-long-light text-warning w-fit">
                        <TrendingDown className="w-2.5 h-2.5" />
                        Longue
                      </span>
                    )}
                  </div>
                </div>

                {/* Duree */}
                <div>
                  <StreakBadge streak={s.streak} polarity="negative" showFlame />
                </div>

                {/* Statut */}
                <div>
                  <span className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold",
                    stCfg.bgCls, stCfg.textCls
                  )}>
                    <stCfg.Icon className="w-2.5 h-2.5" />
                    {stCfg.label}
                  </span>
                </div>

                {/* Responsable */}
                <div>
                  {s.responsable ? (
                    <div className="flex items-center gap-1.5">
                      <div className="w-[22px] h-[22px] rounded-full bg-brand flex items-center justify-center text-white text-[9px] font-bold flex-shrink-0">
                        {s.responsableInitiales ?? s.responsable[0]}
                      </div>
                      <span className="text-[12px] text-text-muted">{respShort}</span>
                    </div>
                  ) : (
                    <span className="text-[12px] text-text-dim">—</span>
                  )}
                </div>

                {/* Derniere modif */}
                <div>
                  <span className="text-[11.5px] text-text-dim whitespace-nowrap">
                    {fmtDate(s.updatedAt)}
                  </span>
                </div>

                {/* Bouton Suivi (aligné à droite) */}
                <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                  <button
                    onMouseEnter={() => setHoveredBtnKey(s.key)}
                    onMouseLeave={() => setHoveredBtnKey(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFromSuivi(s.key);
                    }}
                    disabled={pendingKey === s.key}
                    title="Retirer du suivi"
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-all",
                      pendingKey === s.key && "opacity-60 cursor-wait",
                      isBtnHov
                        ? "bg-danger-light text-danger"
                        : "bg-info-light text-info"
                    )}
                  >
                    {isBtnHov
                      ? <Bookmark className="w-3 h-3" />
                      : <BookmarkCheck className="w-3 h-3" />
                    }
                    Suivi
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
