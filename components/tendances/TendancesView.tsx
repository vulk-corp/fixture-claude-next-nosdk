"use client";

import { useState, useMemo, useEffect, useRef, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Info, TrendingDown, TrendingUp, Bookmark, BookmarkCheck, Search, X } from "lucide-react";
import { Suspense } from "react";
import type { TendancesData, TendanceAlert } from "@/lib/data/types";
import { alertKey } from "@/lib/data/types";
import { formatMagasin, fmtPct, fmtPts, fmtEur } from "@/lib/data/tendancesCalculations";
import { recomputeTendancesAction } from "@/app/(app)/actions";
import { createSuiviFromTendance, retirerSuivi, getSuivi } from "@/app/actions/suivi";
import { humanizeSuiviError } from "@/lib/data/suivi-errors";
import type { SuiviInitialPatch } from "@/lib/types/suivi-panel";
import { useSeuils } from "@/lib/hooks/useSeuils";
import WeekPicker from "@/components/ui/WeekPicker";
import KpiCard from "@/components/dashboard/KpiCard";
import Chip from "@/components/ui/Chip";
import StreakBadge from "@/components/ui/StreakBadge";
import SidePanel from "./SidePanel";
import ConfirmRetirerModal from "./ConfirmRetirerModal";
import DataFreshnessBadge from "@/components/shared/DataFreshnessBadge";
import type { FreshnessState } from "@/lib/data/freshness";
import { cn } from "@/lib/utils";
import HelpButton from "@/components/help/HelpButton";
import PageGuide from "@/components/help/PageGuide";
import { TENDANCES_KPIS, TENDANCES_GUIDE } from "@/lib/help/tendances";

// ─── Types filtres ────────────────────────────────────────────────────────────
type FilterPerf   = 'all' | 'baisse' | 'hausse';
type FilterDuree  = 'all' | '1' | '2+' | '4+';
type FilterSignal = 'all' | 'court' | 'long';

interface Props {
  data: TendancesData;
  weeks: number[];
  dateRange: string;
  showMethodologie?: boolean;
  freshness: FreshnessState;
  canImport: boolean;
  /** Map clé composite "magasin||secteur||famille_caisse" → suiviId (suivis actifs uniquement) */
  initialSuivisKeys: Record<string, string>;
  /** profile.id de l'user connecté — utilisé pour comparer au responsable d'un suivi */
  currentUserId: string;
  /**
   * Scope magasins du user (noms UPerf). `null` = admin = pas de scope = toggle masqué.
   * `[]` = directeur sans magasin affecté = toggle masqué, mode "Tous" forcé.
   */
  scopeUperfNames: string[] | null;
  /** Nombre de magasins affectés au user — pour formater le libellé du toggle */
  scopeHumanCount: number;
}

// ─── Methodologie Modal ──────────────────────────────────────────────────────
function MethodologieModal({ onClose }: { onClose: () => void }) {
  return (
    <>
      <div className="fixed inset-0 bg-black/35 backdrop-blur-sm z-50" onClick={onClose} />
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 bg-surface rounded-xl border border-border shadow-xl w-[580px] max-h-[80vh] overflow-y-auto p-6">
        <div className="flex justify-between items-start mb-4">
          <h2 className="text-base font-bold text-text-primary">Methodologie de detection</h2>
          <button onClick={onClose} className="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-background transition-colors">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="space-y-4 text-[13px] text-text-muted leading-relaxed">
          <p>
            <strong className="text-text-primary">Signal Courtes</strong> — Anomalie ponctuelle sur la semaine courante.
            Calcule le Z-score de chaque magasin x famille par rapport a la moyenne du groupement.
            Seuil : |Z| &gt; 2 (top/bottom 5% du groupe).
          </p>
          <p>
            <strong className="text-text-primary">Signal Longues</strong> — Tendance de fond sur 4 semaines consecutives.
            Moyenne des Z-scores sur la fenetre glissante. Seuil : |Z| &gt; 1,5, avec
            le Z de la semaine courante dans le meme sens (tendance encore active).
          </p>
          <p>
            <strong className="text-text-primary">Duree (streak)</strong> — Nombre de semaines consecutives en alerte
            (court ou long). Badge orange a 2 semaines, rouge a 4+ semaines.
          </p>
          <p>
            <strong className="text-text-primary">Ecart groupe</strong> — Difference entre l&apos;evolution du magasin
            et la moyenne du groupe pour ce secteur x famille (en points de %).
          </p>
        </div>
      </div>
    </>
  );
}

// ─── Composant principal ──────────────────────────────────────────────────────
export default function TendancesView({
  data: initialData,
  weeks,
  dateRange,
  freshness,
  canImport,
  initialSuivisKeys,
  currentUserId,
  scopeUperfNames,
  scopeHumanCount,
}: Props) {
  const router = useRouter();
  // Recalcul via Server Action quand les seuils changent (lus depuis localStorage)
  const seuils = useSeuils();
  const [data, setData] = useState<TendancesData>(initialData);
  const timerRef        = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef      = useRef(false);

  useEffect(() => {
    if (!mountedRef.current) { mountedRef.current = true; return; }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      try {
        const result = await recomputeTendancesAction(initialData.semaine, seuils);
        setData(result);
      } catch (err) {
        console.error("[TendancesView] recompute failed:", err);
        /* keep previous data */
      }
    }, 250);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [seuils, initialData.semaine]);

  const { alerts, semaine } = data;

  // ── Scope magasins (directeur uniquement) ───────────────────────────────────
  // scopeUperfNames = null (admin) → pas de scope, pas de toggle.
  // scopeUperfNames = [] (directeur sans magasin affecté) → toggle masqué, mode "all" forcé.
  // scopeUperfNames = [...] (directeur avec magasins) → toggle visible, défaut "mine",
  //   persistance localStorage par user.
  const hasScope = scopeUperfNames !== null && scopeUperfNames.length > 0;
  const scopeSet = useMemo(
    () => (hasScope ? new Set(scopeUperfNames) : null),
    [hasScope, scopeUperfNames],
  );
  const scopeStorageKey = `tendances.scopeMode.${currentUserId}`;

  // Initial render (SSR-safe) : on démarre toujours en "mine" si le scope existe,
  // puis on lit localStorage au mount pour éviter l'hydration mismatch.
  const [scopeMode, setScopeMode] = useState<"mine" | "all">(
    () => (hasScope ? "mine" : "all"),
  );
  useEffect(() => {
    if (!hasScope) return;
    try {
      const stored = localStorage.getItem(scopeStorageKey);
      if (stored === "mine" || stored === "all") setScopeMode(stored);
    } catch { /* localStorage indispo (SSR / private browsing) : garde le défaut */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasScope, scopeStorageKey]);
  useEffect(() => {
    if (!hasScope) return;
    try { localStorage.setItem(scopeStorageKey, scopeMode); } catch { /* ignore */ }
  }, [scopeMode, hasScope, scopeStorageKey]);

  // Alerts filtrées par scope (amont de tous les autres filtres). Les KPI et le
  // magasinList en dépendent pour rester cohérents avec le mode choisi.
  const scopedAlerts = useMemo(() => {
    if (scopeMode === "all" || !scopeSet) return alerts;
    return alerts.filter((a) => scopeSet.has(a.magasin));
  }, [alerts, scopeMode, scopeSet]);

  const nbCourt = useMemo(
    () => scopedAlerts.filter((a) => a.tag === "court" || a.tag === "both").length,
    [scopedAlerts],
  );
  const nbLong = useMemo(
    () => scopedAlerts.filter((a) => a.tag === "long" || a.tag === "both").length,
    [scopedAlerts],
  );

  // Lecture du param URL ?magasin=X pour initialiser le filtre (depuis le dashboard)
  const searchParams = useSearchParams();
  const magasinFromUrl = searchParams.get('magasin') ?? '';

  // Filtres
  const [filterPerf, setFilterPerf]     = useState<FilterPerf>('baisse');
  const [filterDuree, setFilterDuree]   = useState<FilterDuree>('all');
  const [filterSignal, setFilterSignal] = useState<FilterSignal>('all');
  const [filterMagasin, setFilterMagasin] = useState(magasinFromUrl);
  const [search, setSearch]             = useState('');
  const [showSuivisOnly, setShowSuivisOnly] = useState(false);

  // Sync si l'URL change (navigation interne)
  useEffect(() => {
    setFilterMagasin(magasinFromUrl);
  }, [magasinFromUrl]);

  // UI state
  const [selectedAlert, setSelectedAlert] = useState<TendanceAlert | null>(null);
  // Map clé composite → suiviId (suivis actifs). Hydratée depuis la BDD via le RSC.
  const [suivisMap, setSuivisMap]         = useState<Map<string, string>>(
    () => new Map(Object.entries(initialSuivisKeys)),
  );
  // Set dérivé pour les `has()` et la compatibilité SidePanel (qui attend Set<string>)
  const suivis = useMemo(() => new Set(suivisMap.keys()), [suivisMap]);
  const [pendingKey, setPendingKey]       = useState<string | null>(null);
  const [, startTransition]               = useTransition();
  const [showMethodo, setShowMethodo]     = useState(false);
  // Modal de confirmation — ouverte quand l'user tente de retirer un suivi
  // attribué à quelqu'un d'autre (cas : admin groupement retirant le suivi
  // du directeur d'un magasin). Le retirage "normal" (propre suivi) skip la modal.
  const [confirmState, setConfirmState] = useState<{
    key: string;
    suiviId: string;
    responsableLabel: string;
  } | null>(null);

  /** Exécute le retirage réel — partagé entre "retirage direct" et "retirage confirmé". */
  async function doRetirer(key: string, suiviId: string) {
    setPendingKey(key);
    try {
      const res = await retirerSuivi(suiviId);
      if ("error" in res) {
        console.error("[TendancesView] retirerSuivi:", res.error);
        window.alert(humanizeSuiviError(res.error, "retirer"));
        return;
      }
      setSuivisMap((prev) => {
        const next = new Map(prev);
        next.delete(key);
        return next;
      });
      // Revalidation serveur (side effect sur /suivi si la page est en cache)
      startTransition(() => router.refresh());
    } finally {
      setPendingKey(null);
      setConfirmState(null);
    }
  }

  /**
   * Toggle suivi pour une alerte. En création, accepte un patch initial
   * (Lot 6 — option A) pour que le SidePanel puisse persister la 1re
   * interaction utilisateur (statut/origine/responsable/commentaire)
   * directement à l'INSERT, sans passer par un flow "créer puis updater".
   */
  async function toggleSuivi(key: string, initialPatch?: SuiviInitialPatch) {
    // Debounce : ignore les clics pendant qu'une mutation est en cours sur cette clé
    if (pendingKey === key) return;

    const existingId = suivisMap.get(key);

    if (existingId) {
      // ─── Retirer du suivi ────────────────────────────────────────────────
      // Avant de retirer, on check le responsable : si ≠ user courant,
      // on passe par une modal de confirmation (suivi partagé magasin,
      // le retirage ferme pour tout le monde y compris le responsable).
      // NB: `initialPatch` est ignoré en mode retirer — il ne s'applique
      // qu'au flow de création.
      const detail = await getSuivi(existingId);
      if ("error" in detail) {
        // Fallback : si on n'arrive pas à fetcher le detail, on bascule en direct
        console.error("[TendancesView] getSuivi pre-retirer:", detail.error);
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
      // Cas nominal : suivi à moi → retirage direct sans modal
      void doRetirer(key, existingId);
      return;
    } else {
      // ─── Créer un suivi depuis l'alerte ─────────────────────────────────
      const alert = alerts.find((a) => alertKey(a) === key);
      if (!alert) return;

      setPendingKey(key);
      try {
        const res = await createSuiviFromTendance({
          magasinNom:   alert.magasin,
          filiere:      alert.filiere,
          secteur:      alert.secteur,
          familleCaisse: alert.famille_caisse,
          tag:          alert.tag,
          streak:       alert.streak,
          caEnJeu:      alert.caEnJeu,
          evol:         alert.evol,
          ecart:        alert.ecart,
          // Patch initial transmis depuis le SidePanel (option A) ou vide
          // pour un simple clic sur "Suivre" dans le header/liste.
          initialStatut:          initialPatch?.statut,
          initialOrigine:         initialPatch?.origine,
          // `in` check : on veut distinguer "undefined" (auto-assign directeur)
          // de "null" (non assigné explicite). JS spread garde les champs
          // undefined, donc on doit les omettre manuellement si absents.
          ...(initialPatch && "responsableId" in initialPatch
            ? { initialResponsableId: initialPatch.responsableId }
            : {}),
          initialResolvedSummary: initialPatch?.resolvedSummary,
          initialComment:         initialPatch?.comment,
        });
        if ("error" in res) {
          console.error("[TendancesView] createSuivi:", res.error);
          // NB: `alert` ici = la variable locale TendanceAlert, pas window.alert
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

  // Filtrage (amont = scopedAlerts, pas alerts bruts, pour que tous les filtres
  // travaillent sur le périmètre actuel — scope + suivis + perf + etc.)
  const filtered = useMemo(() => {
    let result = [...scopedAlerts];
    if (filterPerf === 'baisse')  result = result.filter((a) => a.caEnJeu < 0);
    if (filterPerf === 'hausse')  result = result.filter((a) => a.caEnJeu >= 0);
    if (filterDuree === '1')   result = result.filter((a) => a.streak === 1);
    if (filterDuree === '2+')  result = result.filter((a) => a.streak >= seuils.streakOrange);
    if (filterDuree === '4+')  result = result.filter((a) => a.streak >= seuils.streakRouge);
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
  }, [scopedAlerts, filterPerf, filterDuree, filterSignal, filterMagasin, search, showSuivisOnly, suivis]);

  const magasinList = useMemo(() => [...new Set(scopedAlerts.map((a) => a.magasin))].sort(), [scopedAlerts]);

  return (
    <>
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-[22px] font-bold tracking-[-0.03em] text-text-primary">
            Tendances &gt; Nos magasins
          </h1>
          <DataFreshnessBadge state={freshness} canImport={canImport} />
        </div>
        <div className="flex items-center gap-2">
          <PageGuide guide={TENDANCES_GUIDE} />
          <button
            onClick={() => setShowMethodo(true)}
            className="flex items-center gap-1.5 h-10 px-4 rounded-[9px] text-[13px] font-medium
              bg-brand/10 border border-brand/30 text-brand hover:bg-brand/15 transition-colors whitespace-nowrap"
          >
            <Info className="w-3.5 h-3.5" />
            Methodologie
          </button>
          <Suspense fallback={
            <div className="flex items-center border border-border rounded-[9px] bg-surface h-10 px-4 min-w-[220px] text-[13px] text-text-dim">
              Semaine {semaine}
            </div>
          }>
            <WeekPicker weeks={weeks} selectedWeek={semaine} dateRange={dateRange} basePath="/tendances" />
          </Suspense>
        </div>
      </div>

      {/* ── KPI Cards (composant partage) ──────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3.5 mb-5">
        <KpiCard
          variant="info"
          label="Tendances Courtes"
          count={nbCourt}
          destLabel="Cette semaine"
          icon={TrendingDown}
          onClick={() => { setFilterSignal(filterSignal === 'court' ? 'all' : 'court'); }}
          helpDef={TENDANCES_KPIS.tendancesCourtes}
        />
        <KpiCard
          variant="warning"
          label="Tendances Longues"
          count={nbLong}
          destLabel="≥ 4 semaines"
          icon={TrendingUp}
          onClick={() => { setFilterSignal(filterSignal === 'long' ? 'all' : 'long'); }}
          helpDef={TENDANCES_KPIS.tendancesLongues}
        />
      </div>

      {/* ── Filter row ─────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-1.5 py-2.5 mb-3 flex-nowrap overflow-x-auto">

        {/* Recherche — reste à gauche (position historique, feedback Nico) */}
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

        {/* Scope toggle — directeur uniquement (admin : scopeUperfNames === null).
            Placé APRÈS la recherche pour préserver l'ordre de lecture historique. */}
        {hasScope && (
          <>
            <div
              className="inline-flex items-center rounded-[7px] border border-border bg-surface h-[30px] overflow-hidden shrink-0"
              role="group"
              aria-label="Périmètre magasins"
            >
              <button
                type="button"
                onClick={() => setScopeMode("mine")}
                className={cn(
                  "px-3 text-[11.5px] font-semibold h-full transition-colors",
                  scopeMode === "mine"
                    ? "bg-brand text-white"
                    : "text-text-muted hover:bg-background"
                )}
                aria-pressed={scopeMode === "mine"}
              >
                {scopeHumanCount === 1 ? "Mon magasin" : `Mes ${scopeHumanCount} magasins`}
              </button>
              <button
                type="button"
                onClick={() => setScopeMode("all")}
                className={cn(
                  "px-3 text-[11.5px] font-semibold h-full border-l border-border transition-colors",
                  scopeMode === "all"
                    ? "bg-brand text-white"
                    : "text-text-muted hover:bg-background"
                )}
                aria-pressed={scopeMode === "all"}
              >
                Groupement
              </button>
            </div>
            <div className="w-px h-5 bg-border mx-1 shrink-0" />
          </>
        )}

        <Chip active={filterPerf === 'all'}    onClick={() => setFilterPerf('all')}>Tous</Chip>
        <Chip active={filterPerf === 'hausse'} onClick={() => setFilterPerf('hausse')}>Performances</Chip>
        <Chip active={filterPerf === 'baisse'} onClick={() => setFilterPerf('baisse')}>A la baisse</Chip>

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

      {/* ── Table ──────────────────────────────────────────────────────────── */}
      <div className="bg-surface rounded-xl border border-border overflow-hidden shadow-sm">

        {/* En-tetes */}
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
            <div
              key={h.label || `actions-${i}`}
              className={cn("text-[10.5px] font-semibold text-text-dim uppercase tracking-label truncate inline-flex items-center", h.cls)}
            >
              {h.label}
              {h.helpKey && <HelpButton def={TENDANCES_KPIS[h.helpKey]} size="sm" />}
            </div>
          ))}
        </div>

        {/* Lignes */}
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
                onClick={() => setSelectedAlert(isSelected ? null : a)}
                className={cn(
                  "grid items-center relative border-b border-border last:border-b-0 cursor-pointer transition-colors before:absolute before:inset-y-0 before:left-0 before:w-1",
                  isSelected ? "bg-brand/5" : "hover:bg-background/50",
                  isPos ? "before:bg-success" : "before:bg-danger"
                )}
                style={{ gridTemplateColumns: '150px minmax(210px, 1fr) 120px 80px 110px 95px 120px 95px', padding: '13px 24px' }}
              >

                {/* Magasin */}
                <div className="min-w-0 pr-3">
                  <span className="text-[13px] font-semibold text-text-primary break-words leading-snug">
                    {formatMagasin(a.magasin)}
                  </span>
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
                      <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold bg-info-light text-info w-fit">
                        <TrendingDown className="w-2.5 h-2.5" />
                        Courtes
                      </span>
                    )}
                    {(a.tag === 'long' || a.tag === 'both') && (
                      <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold bg-signal-long-light text-warning w-fit">
                        <TrendingDown className="w-2.5 h-2.5" />
                        Longues
                      </span>
                    )}
                  </div>
                </div>

                {/* Duree */}
                <div>
                  <StreakBadge streak={a.streak} polarity={isPos ? "positive" : "negative"} streakOrange={seuils.streakOrange} streakRouge={seuils.streakRouge} />
                </div>

                {/* Ecart groupe */}
                <div>
                  <span className={cn(
                    "inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums",
                    isPos ? "bg-success-light text-success" : "bg-danger-light text-danger"
                  )}>
                    {fmtPts(a.ecart)}
                  </span>
                </div>

                {/* Evolution % */}
                <div className={cn("text-[13px] font-bold tabular-nums", isPos ? "text-success" : "text-danger")}>
                  {fmtPct(a.evol)}
                </div>

                {/* Evolution € */}
                <div className={cn("text-[13px] font-bold tabular-nums", isPos ? "text-success" : "text-danger")}>
                  {fmtEur(a.caEnJeu)}
                </div>

                {/* Action — Suivre / Suivi */}
                <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => toggleSuivi(key)}
                    disabled={pendingKey === key}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-bold transition-all whitespace-nowrap",
                      pendingKey === key && "opacity-60 cursor-wait",
                      isSuivi
                        ? "bg-info-light text-info"
                        : "bg-surface border border-border text-text-dim hover:bg-info-light hover:border-transparent hover:text-info"
                    )}
                  >
                    {isSuivi
                      ? <><BookmarkCheck className="w-3 h-3" /> Suivi</>
                      : <><Bookmark className="w-3 h-3" /> Suivre</>
                    }
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Methodologie modal */}
      {showMethodo && <MethodologieModal onClose={() => setShowMethodo(false)} />}

      {/* Modal de confirmation retirer (suivi attribué à autre user) */}
      {confirmState && (
        <ConfirmRetirerModal
          isOpen={true}
          responsableLabel={confirmState.responsableLabel}
          submitting={pendingKey === confirmState.key}
          onConfirm={() => doRetirer(confirmState.key, confirmState.suiviId)}
          onClose={() => setConfirmState(null)}
        />
      )}

      {/* Side panel */}
      {selectedAlert && (
        <SidePanel
          alert={selectedAlert}
          suivis={suivis}
          // suiviId : null si l'alerte n'est pas encore suivie (pas de fetch BDD),
          // sinon récupéré depuis la Map composite-key → id.
          suiviId={suivisMap.get(alertKey(selectedAlert)) ?? null}
          // magasinId : le hook useSuiviPanel résout magasin_id depuis le detail
          // fetché (getSuivi retourne magasin_id) — on passe null ici.
          magasinId={null}
          onToggleSuivi={toggleSuivi}
          onClose={() => setSelectedAlert(null)}
        />
      )}
    </>
  );
}
