"use client";

import { useState, useMemo, useEffect, useRef, useTransition, Suspense } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, BookmarkCheck, TrendingUp, LayoutList, Grid3X3, Search, X } from "lucide-react";
import type { AutresUData, TendanceAlert } from "@/lib/data/types";
import { alertKey } from "@/lib/data/types";
import { formatMagasin, fmtPct, fmtPts, fmtEur } from "@/lib/data/tendancesCalculations";
import { MAGASINS_EXTERNES_DEFAULT } from "@/lib/data/calculations";
import { recomputeAutresUAction } from "@/app/(app)/actions";
import { createSuiviFromTendance, retirerSuivi, getSuivi } from "@/app/actions/suivi";
import { humanizeSuiviError } from "@/lib/data/suivi-errors";
import type { SuiviInitialPatch } from "@/lib/types/suivi-panel";
import { useSeuils } from "@/lib/hooks/useSeuils";
import WeekPicker from "@/components/ui/WeekPicker";
import KpiCard from "@/components/dashboard/KpiCard";
import Chip from "@/components/ui/Chip";
import StreakBadge from "@/components/ui/StreakBadge";
import AutresUSidePanel from "./AutresUSidePanel";
import ConfirmRetirerModal from "./ConfirmRetirerModal";
import DataFreshnessBadge from "@/components/shared/DataFreshnessBadge";
import type { FreshnessState } from "@/lib/data/freshness";
import { cn } from "@/lib/utils";
import HelpButton from "@/components/help/HelpButton";
import PageGuide from "@/components/help/PageGuide";
import { AUTRES_U_KPIS, AUTRES_U_GUIDE } from "@/lib/help/autres-u";

// ─── Types filtres ────────────────────────────────────────────────────────────
type FilterPerf   = 'all' | 'hausse' | 'baisse';
type FilterDuree  = 'all' | '1' | '2+' | '4+';
type FilterSignal = 'all' | 'court' | 'long';
type ViewMode     = 'tableau' | 'rayons';

interface Props {
  data: AutresUData;
  weeks: number[];
  dateRange: string;
  freshness: FreshnessState;
  canImport: boolean;
  /** Map clé composite "magasin||secteur||famille_caisse" → suiviId (suivis actifs uniquement) */
  initialSuivisKeys: Record<string, string>;
  /** profile.id de l'user connecté — pour comparer au responsable d'un suivi */
  currentUserId: string;
}

// ─── Vue Rayons ───────────────────────────────────────────────────────────────
interface SecteurGroup {
  secteur: string;
  alerts: TendanceAlert[];
  avgEcart: number;
  totalCaEnJeu: number;
  streakMoyen: number;
}

function VueRayons({
  filtered,
  suivis,
  onToggleSuivi,
  onSelectAlert,
  selectedAlert,
  streakOrange,
  streakRouge,
}: {
  filtered: TendanceAlert[];
  suivis: Set<string>;
  onToggleSuivi: (key: string) => void;
  onSelectAlert: (a: TendanceAlert | null) => void;
  selectedAlert: TendanceAlert | null;
  streakOrange: number;
  streakRouge: number;
}) {
  const groups = useMemo<SecteurGroup[]>(() => {
    const map: Record<string, TendanceAlert[]> = {};
    filtered.forEach((a) => {
      const s = a.secteur ?? 'Autres';
      if (!map[s]) map[s] = [];
      map[s].push(a);
    });
    return Object.entries(map).map(([secteur, alerts]) => {
      const avgEcart = alerts.reduce((s, a) => s + a.ecart, 0) / alerts.length;
      const totalCaEnJeu = alerts.reduce((s, a) => s + a.caEnJeu, 0);
      const streakMoyen = alerts.reduce((s, a) => s + a.streak, 0) / alerts.length;
      return { secteur, alerts, avgEcart, totalCaEnJeu, streakMoyen };
    }).sort((a, b) => b.avgEcart - a.avgEcart);
  }, [filtered]);

  if (groups.length === 0) {
    return (
      <div className="bg-surface rounded-xl border border-border py-14 text-center text-[13px] text-text-dim shadow-sm">
        Aucun signal ne correspond aux filtres selectionnes.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {groups.map(({ secteur, alerts, avgEcart, totalCaEnJeu, streakMoyen }) => (
        <div key={secteur} className="bg-surface rounded-xl border border-border overflow-hidden shadow-sm">
          {/* Secteur header */}
          <div className="flex items-center justify-between px-6 py-3.5 bg-background-alt border-b border-border">
            <div className="flex items-center gap-3">
              <div className="w-1 h-6 rounded-full bg-success flex-shrink-0" />
              <span className="text-[14px] font-bold text-text-primary">{secteur}</span>
              <span className="text-[11px] text-text-dim bg-background px-2 py-0.5 rounded-md font-medium">
                {alerts.length} magasin{alerts.length > 1 ? 's' : ''}
              </span>
            </div>
            <div className="flex items-center gap-4 text-right">
              <div>
                <div className="text-[10px] font-semibold text-text-dim uppercase tracking-label">Ecart moy.</div>
                <div className="text-[13px] font-bold text-success">{fmtPts(avgEcart)}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-text-dim uppercase tracking-label">CA gagne</div>
                <div className="text-[13px] font-bold text-success">{fmtEur(totalCaEnJeu)}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-text-dim uppercase tracking-label">Duree moy.</div>
                <div className="text-[13px] font-bold text-text-muted">{Math.round(streakMoyen)} sem.</div>
              </div>
            </div>
          </div>

          {/* Store rows */}
          <div className="divide-y divide-border">
            {alerts.map((a) => {
              const key = alertKey(a);
              const isSuivi = suivis.has(key);
              const isSelected = selectedAlert && alertKey(selectedAlert) === key;
              const isPos = a.caEnJeu >= 0;

              return (
                <div
                  key={key}
                  onClick={() => onSelectAlert(isSelected ? null : a)}
                  className={cn(
                    "flex items-center py-3 gap-4 cursor-pointer transition-colors",
                    isSelected ? "bg-brand/5" : "hover:bg-background/50"
                  )}
                  style={{ padding: '12px 24px' }}
                >
                  <div className="flex-1 min-w-0 pr-2">
                    <span className="text-[13px] font-semibold text-text-primary break-words leading-snug">
                      {formatMagasin(a.magasin)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {(a.tag === 'court' || a.tag === 'both') && (
                      <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold bg-info-light text-info">C</span>
                    )}
                    {(a.tag === 'long' || a.tag === 'both') && (
                      <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold bg-signal-long-light text-warning">L</span>
                    )}
                  </div>
                  <StreakBadge streak={a.streak} polarity="positive" streakOrange={streakOrange} streakRouge={streakRouge} />
                  <span className={cn(
                    "inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums min-w-[64px] justify-center",
                    isPos ? "bg-success-light text-success" : "bg-danger-light text-danger"
                  )}>
                    {fmtPts(a.ecart)}
                  </span>
                  <div className={cn("text-right min-w-[70px] text-[13px] font-bold tabular-nums", isPos ? "text-success" : "text-danger")}>
                    {fmtPct(a.evol)}
                  </div>
                  <div className={cn("text-right min-w-[90px] text-[13px] font-bold tabular-nums", isPos ? "text-success" : "text-danger")}>
                    {fmtEur(a.caEnJeu)}
                  </div>
                  <div onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => onToggleSuivi(key)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-bold transition-all whitespace-nowrap",
                        isSuivi
                          ? "bg-info-light text-info"
                          : "bg-surface border border-border text-text-dim hover:bg-info-light hover:border-transparent hover:text-info"
                      )}
                    >
                      {isSuivi ? <><BookmarkCheck className="w-3 h-3" /> Suivi</> : <><Bookmark className="w-3 h-3" /> Suivre</>}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Composant principal ──────────────────────────────────────────────────────
export default function AutresUView({ data: initialData, weeks, dateRange, freshness, canImport, initialSuivisKeys, currentUserId }: Props) {
  const router = useRouter();
  // Recalcul via Server Action quand les seuils changent
  const seuils      = useSeuils();
  const [data, setData] = useState<AutresUData>(initialData);
  const timerRef    = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef  = useRef(false);

  useEffect(() => {
    if (!mountedRef.current) { mountedRef.current = true; return; }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      try {
        const result = await recomputeAutresUAction(initialData.semaine, MAGASINS_EXTERNES_DEFAULT, seuils);
        setData(result);
      } catch { /* keep previous data */ }
    }, 250);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [seuils, initialData.semaine]);

  const { alerts, nbSurperf, semaine } = data;

  const [filterPerf, setFilterPerf]     = useState<FilterPerf>('hausse');
  const [filterDuree, setFilterDuree]   = useState<FilterDuree>('2+');
  const [filterSignal, setFilterSignal] = useState<FilterSignal>('all');
  const [filterMagasin, setFilterMagasin] = useState('');
  const [search, setSearch]             = useState('');
  const [showSuivisOnly, setShowSuivisOnly] = useState(false);

  const [viewMode, setViewMode]           = useState<ViewMode>('tableau');
  const [selectedAlert, setSelectedAlert] = useState<TendanceAlert | null>(null);
  // Map clé composite → suiviId (suivis actifs). Hydratée depuis la BDD via le RSC.
  // Même pattern que TendancesView : une Map pour retrouver le suiviId à partir
  // de la clé UI ; un Set dérivé pour les `has()` et la compat des composants
  // enfants (VueTableau / VueRayons / AutresUSidePanel) qui attendent Set<string>.
  const [suivisMap, setSuivisMap]         = useState<Map<string, string>>(
    () => new Map(Object.entries(initialSuivisKeys)),
  );
  const suivis = useMemo(() => new Set(suivisMap.keys()), [suivisMap]);
  const [pendingKey, setPendingKey]       = useState<string | null>(null);
  const [, startTransition]               = useTransition();
  // Modal de confirmation (cf. TendancesView — même logique) : s'ouvre quand
  // l'user tente de retirer un suivi attribué à quelqu'un d'autre.
  const [confirmState, setConfirmState] = useState<{
    key: string;
    suiviId: string;
    responsableLabel: string;
  } | null>(null);

  async function doRetirer(key: string, suiviId: string) {
    setPendingKey(key);
    try {
      const res = await retirerSuivi(suiviId);
      if ("error" in res) {
        console.error("[AutresUView] retirerSuivi:", res.error);
        window.alert(humanizeSuiviError(res.error, "retirer"));
        return;
      }
      setSuivisMap((prev) => {
        const next = new Map(prev);
        next.delete(key);
        return next;
      });
      startTransition(() => router.refresh());
    } finally {
      setPendingKey(null);
      setConfirmState(null);
    }
  }

  // humanizeSuiviError est maintenant importé depuis lib/data/suivi-errors.ts
  // (factorisé avec TendancesView et le hook useSuiviPanel).

  /**
   * Toggle suivi pour une alerte. En création, accepte un patch initial
   * (Lot 6 — option A) pour persister la 1re interaction UI directement
   * à l'INSERT. Cf. TendancesView pour le détail du pattern.
   */
  async function toggleSuivi(key: string, initialPatch?: SuiviInitialPatch) {
    // Debounce : ignore les clics pendant qu'une mutation est en cours sur cette clé
    if (pendingKey === key) return;

    const existingId = suivisMap.get(key);

    if (existingId) {
      // ─── Retirer du suivi ─ check responsable → modal ou direct ─────────
      // `initialPatch` est ignoré en mode retirer (ne s'applique qu'à la création).
      const detail = await getSuivi(existingId);
      if ("error" in detail) {
        console.error("[AutresUView] getSuivi pre-retirer:", detail.error);
        void doRetirer(key, existingId);
        return;
      }
      const resp = detail.data.responsable;
      if (resp && resp.id !== currentUserId) {
        const label = [resp.prenom, resp.nom].filter(Boolean).join(" ").trim()
          || "un autre utilisateur";
        setConfirmState({ key, suiviId: existingId, responsableLabel: label });
        return;
      }
      void doRetirer(key, existingId);
      return;
    } else {
      // ─── Créer un suivi depuis l'alerte ─────────────────────────────────
      const a = alerts.find((x) => alertKey(x) === key);
      if (!a) return;

      setPendingKey(key);
      try {
        const res = await createSuiviFromTendance({
          magasinNom:   a.magasin,
          filiere:      a.filiere,
          secteur:      a.secteur,
          familleCaisse: a.famille_caisse,
          tag:          a.tag,
          streak:       a.streak,
          caEnJeu:      a.caEnJeu,
          evol:         a.evol,
          ecart:        a.ecart,
          // Patch initial transmis depuis AutresUSidePanel (option A) ou vide
          // pour un simple clic sur "Suivre".
          initialStatut:          initialPatch?.statut,
          initialOrigine:         initialPatch?.origine,
          ...(initialPatch && "responsableId" in initialPatch
            ? { initialResponsableId: initialPatch.responsableId }
            : {}),
          initialResolvedSummary: initialPatch?.resolvedSummary,
          initialComment:         initialPatch?.comment,
        });
        if ("error" in res) {
          console.error("[AutresUView] createSuivi:", res.error);
          window.alert(humanizeSuiviError(res.error, "suivre"));
          return;
        }
        setSuivisMap((prev) => new Map(prev).set(key, res.data.suiviId));
        startTransition(() => router.refresh());
      } finally {
        setPendingKey(null);
      }
    }
  }

  const filtered = useMemo(() => {
    let result = [...alerts];
    if (filterPerf === 'hausse') result = result.filter((a) => a.caEnJeu >= 0);
    if (filterPerf === 'baisse') result = result.filter((a) => a.caEnJeu < 0);
    if (filterDuree === '1')  result = result.filter((a) => a.streak === 1);
    if (filterDuree === '2+') result = result.filter((a) => a.streak >= seuils.streakOrange);
    if (filterDuree === '4+') result = result.filter((a) => a.streak >= seuils.streakRouge);
    if (filterSignal === 'court') result = result.filter((a) => a.tag === 'court' || a.tag === 'both');
    if (filterSignal === 'long')  result = result.filter((a) => a.tag === 'long'  || a.tag === 'both');
    if (filterMagasin) result = result.filter((a) => a.magasin === filterMagasin);
    if (showSuivisOnly) result = result.filter((a) => suivis.has(alertKey(a)));
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter((a) =>
        (a.magasin ?? '').toLowerCase().includes(q) ||
        (a.famille_caisse ?? '').toLowerCase().includes(q) ||
        (a.secteur ?? '').toLowerCase().includes(q)
      );
    }
    return result;
  }, [alerts, filterPerf, filterDuree, filterSignal, filterMagasin, search, showSuivisOnly, suivis]);

  const magasinList = useMemo(() => [...new Set(alerts.map((a) => a.magasin))].sort(), [alerts]);

  return (
    <>
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-[22px] font-bold tracking-[-0.03em] text-text-primary">
            Tendances &gt; Autres magasins
          </h1>
          <DataFreshnessBadge state={freshness} canImport={canImport} />
        </div>
        <div className="flex items-center gap-2">
          <PageGuide guide={AUTRES_U_GUIDE} />
          {/* Toggle Tableau / Rayons */}
          <div className="flex items-center rounded-[9px] border border-border bg-surface overflow-hidden h-10">
            <button
              onClick={() => setViewMode('tableau')}
              className={cn(
                "flex items-center gap-1.5 px-3 h-full text-[12px] font-medium transition-all",
                viewMode === 'tableau' ? "bg-brand text-white" : "text-text-dim hover:text-text-muted"
              )}
            >
              <LayoutList className="w-3.5 h-3.5" />
              Tableau
            </button>
            <button
              onClick={() => setViewMode('rayons')}
              className={cn(
                "flex items-center gap-1.5 px-3 h-full text-[12px] font-medium transition-all",
                viewMode === 'rayons' ? "bg-brand text-white" : "text-text-dim hover:text-text-muted"
              )}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              Rayons
            </button>
          </div>

          <Suspense fallback={
            <div className="flex items-center border border-border rounded-[9px] bg-surface h-10 px-4 min-w-[220px] text-[13px] text-text-dim">
              Semaine {semaine}
            </div>
          }>
            <WeekPicker weeks={weeks} selectedWeek={semaine} dateRange={dateRange} basePath="/tendances/autres-u" />
          </Suspense>
        </div>
      </div>

      {/* ── KPI Card (composant partage) ───────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-3.5 mb-5">
        <KpiCard
          variant="success"
          label="Surperformances reperees"
          count={nbSurperf}
          destLabel="≥ 2 semaines"
          icon={TrendingUp}
          helpDef={AUTRES_U_KPIS.surperformances}
        />
      </div>

      {/* ── Filter row ─────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-1.5 py-2.5 mb-3 flex-nowrap overflow-x-auto">

        {/* Recherche — en premier à gauche */}
        <div className="relative flex-shrink-0 w-[190px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-dim pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Magasin, rayon…"
            className="w-full h-[30px] pl-[26px] pr-7 rounded-[7px] border border-border bg-surface text-[12px] text-text-primary placeholder:text-text-dim outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition-all"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-text-dim hover:text-text-muted">
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="w-px h-5 bg-border mx-1 flex-shrink-0" />

        <Chip active={filterPerf === 'all'}    onClick={() => setFilterPerf('all')}>Tous</Chip>
        <Chip active={filterPerf === 'hausse'} onClick={() => setFilterPerf('hausse')}>Performances</Chip>
        <Chip active={filterPerf === 'baisse'} onClick={() => setFilterPerf('baisse')}>En baisse</Chip>

        <div className="w-px h-5 bg-border mx-1 flex-shrink-0" />

        <Chip active={filterDuree === 'all'} onClick={() => setFilterDuree('all')}>Tous</Chip>
        <Chip active={filterDuree === '1'}   onClick={() => setFilterDuree('1')}>1 sem.</Chip>
        <Chip active={filterDuree === '2+'}  onClick={() => setFilterDuree('2+')}>≥ 2 sem.</Chip>
        <Chip active={filterDuree === '4+'}  onClick={() => setFilterDuree('4+')}>≥ 4 sem.</Chip>

        <div className="w-px h-5 bg-border mx-1 flex-shrink-0" />

        <Chip active={filterSignal === 'all'}   onClick={() => setFilterSignal('all')}>Tous</Chip>
        <Chip active={filterSignal === 'court'} onClick={() => setFilterSignal('court')}>Courtes</Chip>
        <Chip active={filterSignal === 'long'}  onClick={() => setFilterSignal('long')}>Longues</Chip>

        <button
          onClick={() => setShowSuivisOnly((v) => !v)}
          className={cn(
            "flex items-center gap-1.5 ml-auto px-2.5 py-1 rounded-[7px] border text-[11.5px] font-medium whitespace-nowrap flex-shrink-0 transition-all",
            showSuivisOnly
              ? "bg-info-light border-info/30 text-info"
              : "bg-surface border-border text-text-dim hover:border-gray-300"
          )}
        >
          <Bookmark className="w-3.5 h-3.5" />
          Suivis
        </button>

      </div>

      {/* ── Contenu ────────────────────────────────────────────────────────── */}
      {viewMode === 'tableau' ? (
        <VueTableau
          filtered={filtered}
          suivis={suivis}
          onToggleSuivi={toggleSuivi}
          onSelectAlert={setSelectedAlert}
          selectedAlert={selectedAlert}
          streakOrange={seuils.streakOrange}
          streakRouge={seuils.streakRouge}
        />
      ) : (
        <VueRayons
          filtered={filtered}
          suivis={suivis}
          onToggleSuivi={toggleSuivi}
          onSelectAlert={setSelectedAlert}
          selectedAlert={selectedAlert}
          streakOrange={seuils.streakOrange}
          streakRouge={seuils.streakRouge}
        />
      )}

      {confirmState && (
        <ConfirmRetirerModal
          isOpen={true}
          responsableLabel={confirmState.responsableLabel}
          submitting={pendingKey === confirmState.key}
          onConfirm={() => doRetirer(confirmState.key, confirmState.suiviId)}
          onClose={() => setConfirmState(null)}
        />
      )}

      {selectedAlert && (
        <AutresUSidePanel
          alert={selectedAlert}
          suivis={suivis}
          // suiviId : null si pas encore suivi (pas de fetch BDD), sinon id actif.
          suiviId={suivisMap.get(alertKey(selectedAlert)) ?? null}
          // magasinId : le hook useSuiviPanel résout magasin_id depuis le detail
          // fetché — on passe null ici.
          magasinId={null}
          onToggleSuivi={toggleSuivi}
          onClose={() => setSelectedAlert(null)}
        />
      )}
    </>
  );
}

// ─── Vue Tableau ──────────────────────────────────────────────────────────────
function VueTableau({
  filtered, suivis, onToggleSuivi, onSelectAlert, selectedAlert, streakOrange, streakRouge,
}: {
  filtered: TendanceAlert[]; suivis: Set<string>;
  onToggleSuivi: (key: string) => void;
  onSelectAlert: (a: TendanceAlert | null) => void;
  selectedAlert: TendanceAlert | null;
  streakOrange: number;
  streakRouge: number;
}) {
  return (
    <div className="bg-surface rounded-xl border border-border overflow-hidden shadow-sm">
      <div
        className="grid border-b border-border bg-background-alt"
        style={{ gridTemplateColumns: '150px minmax(210px, 1fr) 120px 80px 110px 95px 120px 95px', padding: '9px 24px' }}
      >
        {([
          { label: "Magasin", cls: "" },
          { label: "Famille de caisses", cls: "pr-4" },
          { label: "Signal", cls: "", helpKey: "colSignal" as const },
          { label: "Durée", cls: "", helpKey: "colDuree" as const },
          { label: "Écart groupe", cls: "", helpKey: "colEcartGroupe" as const },
          { label: "Évol. %", cls: "" },
          { label: "Évol. €", cls: "" },
          { label: "", cls: "" },
        ]).map((h, i) => (
          <div key={h.label || `actions-${i}`} className={cn("text-[10.5px] font-semibold text-text-dim uppercase tracking-label truncate inline-flex items-center", h.cls)}>
            {h.label}
            {h.helpKey && <HelpButton def={AUTRES_U_KPIS[h.helpKey]} size="sm" />}
          </div>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="py-14 text-center text-[13px] text-text-dim">
          Aucun signal ne correspond aux filtres selectionnes.
        </div>
      ) : (
        filtered.map((a) => {
          const key = alertKey(a);
          const isPos = a.caEnJeu >= 0;
          const isSuivi = suivis.has(key);
          const isSelected = selectedAlert && alertKey(selectedAlert) === key;

          return (
            <div
              key={key}
              onClick={() => onSelectAlert(isSelected ? null : a)}
              className={cn(
                "grid items-center border-b border-border last:border-b-0 cursor-pointer transition-colors relative before:absolute before:inset-y-0 before:left-0 before:w-1",
                isSelected ? "bg-brand/5" : "hover:bg-background/50",
                isPos ? "before:bg-success" : "before:bg-danger"
              )}
              style={{ gridTemplateColumns: '150px minmax(210px, 1fr) 120px 80px 110px 95px 120px 95px', padding: '13px 24px' }}
            >
              {/* Magasin */}
              <div className="min-w-0 pr-3">
                <span className="text-[13px] font-semibold text-text-primary break-words leading-snug">{formatMagasin(a.magasin)}</span>
              </div>

              {/* Famille de caisses (famille noir + secteur gris) */}
              <div className="pr-4 min-w-0">
                <div className="text-[13px] font-semibold text-text-primary break-words leading-snug">
                  {a.famille_caisse}
                </div>
                {a.secteur && a.secteur !== a.famille_caisse && (
                  <div className="text-[11px] text-text-dim break-words leading-snug mt-0.5">{a.secteur}</div>
                )}
              </div>

              {/* Signal */}
              <div>
                <div className="flex flex-col gap-1">
                  {(a.tag === 'court' || a.tag === 'both') && (
                    <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold bg-info-light text-info w-fit">Courte</span>
                  )}
                  {(a.tag === 'long' || a.tag === 'both') && (
                    <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold bg-signal-long-light text-warning w-fit">Longue</span>
                  )}
                </div>
              </div>

              {/* Durée */}
              <div>
                <StreakBadge streak={a.streak} polarity={isPos ? "positive" : "negative"} streakOrange={streakOrange} streakRouge={streakRouge} />
              </div>

              {/* Écart groupe */}
              <div>
                <span className={cn("inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums", isPos ? "bg-success-light text-success" : "bg-danger-light text-danger")}>
                  {fmtPts(a.ecart)}
                </span>
              </div>

              {/* Évol. % */}
              <div className={cn("text-[13px] font-bold tabular-nums", isPos ? "text-success" : "text-danger")}>
                {fmtPct(a.evol)}
              </div>

              {/* Évol. € */}
              <div className={cn("text-[13px] font-bold tabular-nums", isPos ? "text-success" : "text-danger")}>
                {fmtEur(a.caEnJeu)}
              </div>

              {/* Action */}
              <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={() => onToggleSuivi(key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-bold transition-all whitespace-nowrap",
                    isSuivi
                      ? "bg-info-light text-info"
                      : "bg-surface border border-border text-text-dim hover:bg-info-light hover:border-transparent hover:text-info"
                  )}
                >
                  {isSuivi ? <><BookmarkCheck className="w-3 h-3" /> Suivi</> : <><Bookmark className="w-3 h-3" /> Suivre</>}
                </button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
