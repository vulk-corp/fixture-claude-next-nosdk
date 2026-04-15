"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { ChevronRight, Plus, Trash2, Check, HelpCircle, AlertTriangle, Copy, Activity } from "lucide-react";
import type { SeuilsConfig, SeuilOverride } from "@/lib/data/types";
import { DEFAULT_SEUILS } from "@/lib/data/types";
import { getAllSecteurs, getSecteurFamilles, computeCombinedTendances } from "@/lib/data/tendancesCalculations";
import { getLatestWeek } from "@/lib/data/calculations";
import { saveSeuils } from "@/lib/hooks/useSeuils";

const SECTEURS = getAllSecteurs();
const SECTEUR_FAMILLES = getSecteurFamilles();

const LS_KEY = "superu_seuils";

function loadSeuils(): SeuilsConfig {
  if (typeof window === "undefined") return { ...DEFAULT_SEUILS };
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return { ...DEFAULT_SEUILS, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return { ...DEFAULT_SEUILS };
}

// ─── Input numérique réutilisable ────────────────────────────────────────────
function NumInput({
  value,
  onChange,
  placeholder,
  step = 0.1,
  min = 0.1,
  max = 20,
}: {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  placeholder?: string | number;
  step?: number;
  min?: number;
  max?: number;
}) {
  return (
    <input
      type="number"
      step={step}
      min={min}
      max={max}
      value={value ?? ""}
      placeholder={placeholder?.toString()}
      onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
      className="w-full px-3 py-2 rounded-lg border border-border text-sm text-center
                 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand
                 transition-colors placeholder:text-text-dim"
    />
  );
}

// ─── Label + description ─────────────────────────────────────────────────────
function FieldLabel({ label, desc }: { label: string; desc?: string }) {
  return (
    <div className="mb-2">
      <div className="text-xs font-semibold text-text-muted uppercase tracking-label">{label}</div>
      {desc && <div className="text-[11px] text-text-dim mt-1 leading-relaxed">{desc}</div>}
    </div>
  );
}

// ─── Composant principal ─────────────────────────────────────────────────────
export default function ParametresPage() {
  const [seuils, setSeuils] = useState<SeuilsConfig>(DEFAULT_SEUILS);
  const [overrides, setOverrides] = useState<SeuilOverride[]>([]);
  const [saved, setSaved] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [newSecteur, setNewSecteur] = useState("");
  const [newFamille, setNewFamille] = useState("");
  const [showGuide, setShowGuide] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [duplicateFromIdx, setDuplicateFromIdx] = useState<number | null>(null);

  const isLoadedRef = useRef(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const guideRef = useRef<HTMLDivElement | null>(null);

  // Chargement initial depuis localStorage
  useEffect(() => {
    const loaded = loadSeuils();
    setSeuils(loaded);
    setOverrides(loaded.overrides ?? []);
    // Marquer le chargement terminé au tick suivant pour éviter
    // que l'auto-save ne se déclenche sur les setState ci-dessus.
    const t = setTimeout(() => { isLoadedRef.current = true; }, 0);
    return () => clearTimeout(t);
  }, []);

  // Auto-save avec debounce (500ms) dès qu'une valeur change
  useEffect(() => {
    if (!isLoadedRef.current) return;
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => {
      const next: SeuilsConfig = {
        zCourtTerme: seuils.zCourtTerme,
        zLongTerme: seuils.zLongTerme,
        fenetreGlissante: seuils.fenetreGlissante,
        streakOrange: seuils.streakOrange,
        streakRouge: seuils.streakRouge,
        overrides,
      };
      saveSeuils(next);
      setSaved(true);
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = setTimeout(() => setSaved(false), 1800);
    }, 500);
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [seuils, overrides]);

  // Fermer le popover Méthodologie au clic extérieur ou touche Escape
  useEffect(() => {
    if (!showGuide) return;
    const onClick = (e: MouseEvent) => {
      if (guideRef.current && !guideRef.current.contains(e.target as Node)) {
        setShowGuide(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowGuide(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [showGuide]);

  // Ajout d'override (éventuellement à partir d'une duplication)
  const addOverride = () => {
    if (!newSecteur) return;
    const exists = overrides.some(
      (o) => o.secteur === newSecteur && (o.famille_caisse ?? "") === newFamille
    );
    if (exists) return;

    const source = duplicateFromIdx != null ? overrides[duplicateFromIdx] : null;

    setOverrides([
      ...overrides,
      {
        secteur: newSecteur,
        famille_caisse: newFamille || null,
        zCourtTerme: source?.zCourtTerme ?? null,
        zLongTerme: source?.zLongTerme ?? null,
        fenetreGlissante: source?.fenetreGlissante ?? null,
        streakOrange: source?.streakOrange ?? null,
        streakRouge: source?.streakRouge ?? null,
      },
    ]);
    setNewSecteur("");
    setNewFamille("");
    setShowAdd(false);
    setDuplicateFromIdx(null);
    setExpandedIdx(overrides.length); // ouvre automatiquement le nouveau
  };

  const removeOverride = (idx: number) => {
    setOverrides((prev) => prev.filter((_, i) => i !== idx));
    if (expandedIdx === idx) setExpandedIdx(null);
  };

  const updateOverride = (idx: number, field: keyof SeuilOverride, value: number | null) => {
    setOverrides((prev) =>
      prev.map((o, i) => (i === idx ? { ...o, [field]: value } : o))
    );
  };

  const familles = newSecteur ? SECTEUR_FAMILLES[newSecteur] ?? [] : [];

  // Preview d'impact : calcul des alertes avec les seuils live (recalculé à chaque change)
  const previewWeek = useMemo(() => getLatestWeek(), []);
  const previewResult = useMemo(() => {
    const liveConfig: SeuilsConfig = {
      zCourtTerme: seuils.zCourtTerme,
      zLongTerme: seuils.zLongTerme,
      fenetreGlissante: seuils.fenetreGlissante,
      streakOrange: seuils.streakOrange,
      streakRouge: seuils.streakRouge,
      overrides,
    };
    try {
      return computeCombinedTendances(previewWeek, liveConfig);
    } catch {
      return null;
    }
  }, [seuils, overrides, previewWeek]);

  return (
    <div className="max-w-4xl">
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">
            Paramètres des seuils
          </h1>
        </div>

        {/* Bouton Méthodologie + popover */}
        <div className="relative shrink-0" ref={guideRef}>
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            aria-expanded={showGuide}
            className={`flex items-center gap-2 px-4 py-2 rounded-[9px] border text-sm font-semibold transition-colors shadow-sm
              ${showGuide
                ? "border-brand bg-brand-light text-brand"
                : "border-border bg-surface text-text-primary hover:bg-background"}`}
          >
            <HelpCircle className="w-4 h-4" />
            Méthodologie
          </button>

          {showGuide && (
            <div
              className="absolute right-0 top-[calc(100%+8px)] z-30 w-[560px] max-w-[92vw]
                         bg-surface border border-border rounded-xl shadow-xl p-5"
              role="dialog"
              aria-label="Méthodologie des seuils"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-text-primary">Méthodologie</h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="text-text-dim hover:text-text-primary text-xs"
                  aria-label="Fermer"
                >
                  Fermer
                </button>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <h4 className="text-[13px] font-semibold mb-1">Z-score court terme</h4>
                  <p className="text-xs text-text-muted leading-relaxed">
                    Mesure l'écart d'un magasin par rapport au groupe sur une semaine.
                    Un seuil de 2 signifie que seuls les 5% les plus extrêmes déclenchent une alerte.
                    Baisser à 1.5 rend le système plus sensible, monter à 2.5 le rend plus strict.
                  </p>
                </div>
                <div>
                  <h4 className="text-[13px] font-semibold mb-1">Z-score long terme</h4>
                  <p className="text-xs text-text-muted leading-relaxed">
                    Moyenne des Z-scores sur la fenêtre glissante. Détecte les dérives installées.
                    Une moyenne est statistiquement plus stable qu'une valeur ponctuelle, donc un seuil plus
                    bas ne veut pas dire plus tolérant — voir "Comparer les deux seuils" ci-dessous.
                  </p>
                </div>
                <div>
                  <h4 className="text-[13px] font-semibold mb-1">Fenêtre glissante</h4>
                  <p className="text-xs text-text-muted leading-relaxed">
                    Nombre de semaines pour le calcul de tendance longue.
                    4 semaines = 1 mois glissant. Augmenter à 6 ou 8 pour détecter des tendances plus profondes mais avec plus de latence.
                  </p>
                </div>
                <div>
                  <h4 className="text-[13px] font-semibold mb-1">Streaks (badges)</h4>
                  <p className="text-xs text-text-muted leading-relaxed">
                    Les badges orange et rouge signalent la durée d'une anomalie.
                    Orange = récurrence, rouge = tendance installée.
                    Plus les seuils sont bas, plus les badges apparaissent tôt.
                  </p>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-border">
                <h4 className="text-[13px] font-semibold mb-2">Comparer les deux seuils</h4>
                <p className="text-xs text-text-muted leading-relaxed">
                  Les Z court et Z long ne se comparent pas en valeur absolue : le long est une
                  moyenne de 4 Z hebdo, donc sa variabilité est divisée par environ √4 = 2.
                  Un seuil de <span className="font-semibold text-text-primary">1,5 sur la moyenne</span> correspond
                  à peu près à <span className="font-semibold text-text-primary">3 sur une semaine isolée</span> —
                  c'est donc plus strict, pas plus tolérant. Traduit en pratique : il faut une dérive
                  soutenue sur 4 semaines (ex. Z hebdo [1, 1, 2, 2]) pour qu'elle remonte en alerte long.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Toast auto-save */}
      <div
        aria-live="polite"
        className={`fixed bottom-6 right-6 z-40 flex items-center gap-2 px-4 py-2.5 rounded-lg
                    bg-success text-white text-sm font-medium shadow-lg
                    transition-all duration-200 pointer-events-none
                    ${saved ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"}`}
      >
        <Check className="w-4 h-4" />
        Enregistré
      </div>

      {/* ── Seuils globaux ── */}
      <div className="bg-surface rounded-xl border border-border p-6 mb-5 shadow-sm">
        <div className="flex items-start justify-between mb-1 gap-4">
          <div>
            <h2 className="text-base font-semibold text-text-primary">Seuils globaux</h2>
            <p className="text-xs text-text-muted mt-1 mb-6">
              Valeurs par défaut appliquées à toutes les combinaisons secteur / famille de caisse.
            </p>
          </div>

          {/* Réinitialiser (valeurs d'usine) */}
          {(() => {
            const isDefault =
              seuils.zCourtTerme === DEFAULT_SEUILS.zCourtTerme &&
              seuils.zLongTerme === DEFAULT_SEUILS.zLongTerme &&
              seuils.fenetreGlissante === DEFAULT_SEUILS.fenetreGlissante &&
              seuils.streakOrange === DEFAULT_SEUILS.streakOrange &&
              seuils.streakRouge === DEFAULT_SEUILS.streakRouge;

            if (isDefault) return null;

            if (confirmReset) {
              return (
                <div className="flex items-center gap-2 text-xs shrink-0">
                  <span className="text-text-muted">Réinitialiser les 5 valeurs par défaut ?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSeuils({
                        ...seuils,
                        zCourtTerme: DEFAULT_SEUILS.zCourtTerme,
                        zLongTerme: DEFAULT_SEUILS.zLongTerme,
                        fenetreGlissante: DEFAULT_SEUILS.fenetreGlissante,
                        streakOrange: DEFAULT_SEUILS.streakOrange,
                        streakRouge: DEFAULT_SEUILS.streakRouge,
                      });
                      setConfirmReset(false);
                    }}
                    className="px-2.5 py-1 rounded-md bg-brand text-white font-semibold hover:bg-brand-dark transition-colors"
                  >
                    Oui
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2.5 py-1 rounded-md border border-border text-text-muted hover:bg-background transition-colors"
                  >
                    Annuler
                  </button>
                </div>
              );
            }

            return (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="text-xs text-text-muted hover:text-brand underline underline-offset-2 shrink-0 transition-colors"
              >
                Réinitialiser
              </button>
            );
          })()}
        </div>

        <div className="grid grid-cols-3 gap-6">
          <div>
            <FieldLabel
              label="Z-score court terme"
              desc="Seuil |Z| pour alerte hebdomadaire. 2 = top/flop 5% du groupe."
            />
            <NumInput
              value={seuils.zCourtTerme}
              onChange={(v) => setSeuils({ ...seuils, zCourtTerme: v ?? 2 })}
              min={0.5}
              max={5}
            />
          </div>
          <div>
            <FieldLabel
              label="Z-score long terme"
              desc="Seuil |Z moyen| sur la fenêtre glissante. Une moyenne est plus stable qu'une valeur ponctuelle : 1,5 ici équivaut à environ 3 en court terme."
            />
            <NumInput
              value={seuils.zLongTerme}
              onChange={(v) => setSeuils({ ...seuils, zLongTerme: v ?? 1.5 })}
              min={0.5}
              max={5}
            />
          </div>
          <div>
            <FieldLabel
              label="Fenêtre glissante"
              desc="Nombre de semaines pour le calcul de tendance longue."
            />
            <div className="flex items-center gap-2">
              <NumInput
                value={seuils.fenetreGlissante}
                onChange={(v) => setSeuils({ ...seuils, fenetreGlissante: v ?? 4 })}
                step={1}
                min={2}
                max={12}
              />
              <span className="text-xs text-text-muted whitespace-nowrap">sem.</span>
            </div>
          </div>
        </div>

        <div className="border-t border-border mt-6 pt-6">
          <div className="grid grid-cols-3 gap-6">
            <div>
              <FieldLabel
                label="Streak — badge orange"
                desc="Semaines consécutives en alerte pour déclencher le badge de récurrence."
              />
              <div className="flex items-center gap-2">
                <NumInput
                  value={seuils.streakOrange}
                  onChange={(v) => setSeuils({ ...seuils, streakOrange: v ?? 2 })}
                  step={1}
                  min={1}
                  max={12}
                />
                <span className="text-xs text-text-muted whitespace-nowrap">sem.</span>
              </div>
            </div>
            <div>
              <FieldLabel
                label="Streak — badge rouge"
                desc="Semaines consécutives pour le badge de tendance installée."
              />
              <div className="flex items-center gap-2">
                <NumInput
                  value={seuils.streakRouge}
                  onChange={(v) => setSeuils({ ...seuils, streakRouge: v ?? 4 })}
                  step={1}
                  min={1}
                  max={20}
                />
                <span className="text-xs text-text-muted whitespace-nowrap">sem.</span>
              </div>
            </div>
            <div /> {/* spacer */}
          </div>

          {seuils.streakOrange >= seuils.streakRouge && (
            <div className="mt-4 flex items-start gap-2 px-3 py-2 rounded-lg bg-warning/10 border border-warning/30">
              <AlertTriangle className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
              <p className="text-[11px] text-text-primary leading-relaxed">
                La streak orange ({seuils.streakOrange}) doit être strictement inférieure à la streak rouge ({seuils.streakRouge}).
                Sinon, le badge orange ne se déclenchera jamais avant le rouge.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ── Preview d'impact ── */}
      {previewResult && (() => {
        const nbCourtSeul = previewResult.alerts.filter((a) => a.tag === "court").length;
        const nbLongSeul = previewResult.alerts.filter((a) => a.tag === "long").length;
        const nbBoth = previewResult.alerts.filter((a) => a.tag === "both").length;
        const total = previewResult.alerts.length;

        return (
          <div className="flex items-center gap-3 px-5 py-3.5 rounded-xl bg-info-light border border-info/20 mb-5">
            <Activity className="w-4 h-4 text-info shrink-0" />
            <div className="flex items-center gap-5 flex-wrap flex-1 min-w-0">
              <span className="text-[12px] font-semibold text-text-muted uppercase tracking-label shrink-0">
                Aperçu — semaine {previewWeek}
              </span>
              <div className="flex items-center gap-4 flex-wrap text-[13px]">
                <span className="flex items-baseline gap-1.5">
                  <span className="text-lg font-bold text-text-primary">{total}</span>
                  <span className="text-text-muted">alerte{total > 1 ? "s" : ""}</span>
                </span>
                <span className="text-text-dim">·</span>
                <span className="flex items-baseline gap-1.5">
                  <span className="text-sm font-semibold text-text-primary">{nbCourtSeul}</span>
                  <span className="text-text-muted">court seul</span>
                </span>
                <span className="flex items-baseline gap-1.5">
                  <span className="text-sm font-semibold text-text-primary">{nbLongSeul}</span>
                  <span className="text-text-muted">long seul</span>
                </span>
                <span
                  className="flex items-baseline gap-1.5"
                  title="Combinaisons détectées à la fois en court et en long terme — cas les plus critiques"
                >
                  <span className="text-sm font-semibold text-danger">{nbBoth}</span>
                  <span className="text-text-muted">cumulé</span>
                </span>
              </div>
            </div>
            <span className="text-[11px] text-text-dim shrink-0">
              Mis à jour en temps réel
            </span>
          </div>
        );
      })()}

      {/* ── Surcharges par secteur / famille ── */}
      <div className="bg-surface rounded-xl border border-border p-6 mb-5 shadow-sm">
        <div className="flex items-start justify-between mb-1">
          <div>
            <h2 className="text-base font-semibold text-text-primary">
              Surcharges par secteur / famille
            </h2>
            <p className="text-xs text-text-muted mt-1 mb-4">
              Personnalisez les seuils pour des secteurs volatils. Les champs vides héritent de la valeur globale.
            </p>
          </div>
          {!showAdd && (
            <button
              onClick={() => setShowAdd(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-dashed border-brand
                         text-brand text-sm font-semibold hover:bg-brand-light transition-colors shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Ajouter
            </button>
          )}
        </div>

        {/* Formulaire d'ajout */}
        {showAdd && (
          <div className="bg-background rounded-lg border border-border p-4 mb-4">
            {duplicateFromIdx != null && overrides[duplicateFromIdx] && (
              <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-md bg-brand-light border border-brand/20">
                <Copy className="w-3.5 h-3.5 text-brand shrink-0" />
                <p className="text-[12px] text-text-primary">
                  Duplication des valeurs de{" "}
                  <span className="font-semibold">
                    {overrides[duplicateFromIdx].famille_caisse
                      ? `${overrides[duplicateFromIdx].secteur} — ${overrides[duplicateFromIdx].famille_caisse}`
                      : `${overrides[duplicateFromIdx].secteur} (tout le secteur)`}
                  </span>
                  . Choisissez la cible :
                </p>
              </div>
            )}
            <div className="flex items-end gap-4 flex-wrap">
            <div className="flex-1 min-w-[180px]">
              <div className="text-xs font-semibold text-text-muted uppercase tracking-label mb-1.5">
                Secteur
              </div>
              <select
                value={newSecteur}
                onChange={(e) => { setNewSecteur(e.target.value); setNewFamille(""); }}
                className="w-full px-3 py-2 rounded-lg border border-border text-sm bg-surface
                           focus:outline-none focus:ring-2 focus:ring-brand/30"
              >
                <option value="">Sélectionner…</option>
                {SECTEURS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="flex-1 min-w-[200px]">
              <div className="text-xs font-semibold text-text-muted uppercase tracking-label mb-1.5">
                Famille de caisse <span className="font-normal normal-case">(optionnel)</span>
              </div>
              <select
                value={newFamille}
                onChange={(e) => setNewFamille(e.target.value)}
                disabled={!newSecteur}
                className="w-full px-3 py-2 rounded-lg border border-border text-sm bg-surface
                           disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-brand/30"
              >
                <option value="">Tout le secteur</option>
                {familles.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button
                onClick={addOverride}
                disabled={!newSecteur}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors
                           bg-brand hover:bg-brand-dark disabled:bg-border disabled:cursor-default"
              >
                Ajouter
              </button>
              <button
                onClick={() => { setShowAdd(false); setNewSecteur(""); setNewFamille(""); setDuplicateFromIdx(null); }}
                className="px-4 py-2 rounded-lg text-sm text-text-muted border border-border
                           hover:bg-background transition-colors"
              >
                Annuler
              </button>
            </div>
            </div>
          </div>
        )}

        {/* Liste des overrides */}
        {overrides.length === 0 && !showAdd && (
          <p className="py-8 text-center text-text-dim text-sm">
            Aucune surcharge définie. Les seuils globaux s'appliquent partout.
          </p>
        )}

        {overrides.length > 0 && (() => {
          // Regroupement par secteur (préservant l'index original pour l'état)
          const groups = new Map<string, { idx: number; o: SeuilOverride }[]>();
          overrides.forEach((o, idx) => {
            if (!groups.has(o.secteur)) groups.set(o.secteur, []);
            groups.get(o.secteur)!.push({ idx, o });
          });
          // Secteurs triés alphabétiquement
          const sortedGroups = [...groups.entries()].sort(([a], [b]) =>
            a.localeCompare(b, "fr")
          );
          // Dans chaque groupe : "tout le secteur" (famille null) d'abord, puis familles triées
          sortedGroups.forEach(([, items]) => {
            items.sort((a, b) => {
              if (a.o.famille_caisse === null && b.o.famille_caisse !== null) return -1;
              if (b.o.famille_caisse === null && a.o.famille_caisse !== null) return 1;
              return (a.o.famille_caisse ?? "").localeCompare(b.o.famille_caisse ?? "", "fr");
            });
          });

          return (
            <div className="mt-2 space-y-5">
              {sortedGroups.map(([secteurName, items]) => (
                <div key={secteurName}>
                  <div className="text-[11px] font-semibold text-text-muted uppercase tracking-label mb-2 px-1">
                    {secteurName}
                    <span className="ml-2 font-medium normal-case tracking-normal text-text-dim">
                      · {items.length} surcharge{items.length > 1 ? "s" : ""}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {items.map(({ idx, o }) => {
              const isOpen = expandedIdx === idx;
              const label = o.famille_caisse ?? "Tout le secteur";

              const customCount = [
                o.zCourtTerme,
                o.zLongTerme,
                o.fenetreGlissante,
                o.streakOrange,
                o.streakRouge,
              ].filter((v) => v != null).length;

              const effStreakOrange = o.streakOrange ?? seuils.streakOrange;
              const effStreakRouge = o.streakRouge ?? seuils.streakRouge;
              const streakConflict = effStreakOrange >= effStreakRouge;

              return (
                <div key={`${o.secteur}-${o.famille_caisse ?? "all"}`} className="border border-border rounded-lg overflow-hidden">
                  {/* Accordion header */}
                  <button
                    type="button"
                    onClick={() => setExpandedIdx(isOpen ? null : idx)}
                    className={`w-full flex items-center justify-between px-4 py-3 text-left transition-colors
                      ${isOpen ? "bg-background" : "bg-surface hover:bg-background/60"}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ChevronRight
                        className={`w-3.5 h-3.5 text-text-dim shrink-0 transition-transform ${isOpen ? "rotate-90" : ""}`}
                      />
                      <span className="text-sm font-semibold text-text-primary truncate">{label}</span>
                      {customCount > 0 ? (
                        <span className="text-[10px] font-semibold uppercase tracking-label
                                         px-2 py-0.5 rounded-full bg-brand-light text-brand shrink-0">
                          {customCount} champ{customCount > 1 ? "s" : ""} personnalisé{customCount > 1 ? "s" : ""}
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium uppercase tracking-label
                                         px-2 py-0.5 rounded-full bg-background text-text-dim border border-border shrink-0">
                          Hérite du global
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDuplicateFromIdx(idx);
                          setNewSecteur("");
                          setNewFamille("");
                          setShowAdd(true);
                        }}
                        title="Dupliquer cette surcharge"
                        className="text-text-dim hover:text-brand p-1 rounded transition-colors"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); removeOverride(idx); }}
                        title="Supprimer"
                        className="text-danger/60 hover:text-danger p-1 rounded transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </button>

                  {/* Accordion body */}
                  {isOpen && (
                    <div className="px-4 py-4 border-t border-border bg-background-alt">
                      <div className="flex items-center justify-between mb-3 gap-3">
                        <p className="text-[11px] text-text-dim">
                          Laissez un champ vide pour hériter de la valeur globale.
                        </p>
                        {(o.zCourtTerme != null ||
                          o.zLongTerme != null ||
                          o.fenetreGlissante != null ||
                          o.streakOrange != null ||
                          o.streakRouge != null) && (
                          <button
                            type="button"
                            onClick={() => {
                              setOverrides((prev) =>
                                prev.map((ov, i) =>
                                  i === idx
                                    ? {
                                        ...ov,
                                        zCourtTerme: null,
                                        zLongTerme: null,
                                        fenetreGlissante: null,
                                        streakOrange: null,
                                        streakRouge: null,
                                      }
                                    : ov
                                )
                              );
                            }}
                            className="text-[11px] text-text-muted hover:text-brand underline underline-offset-2 shrink-0 transition-colors"
                          >
                            Tout hériter du global
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-5 gap-3">
                        <div>
                          <div className="text-[10px] font-semibold text-text-muted uppercase tracking-label mb-1">Z court terme</div>
                          <NumInput
                            value={o.zCourtTerme}
                            onChange={(v) => updateOverride(idx, "zCourtTerme", v)}
                            placeholder={seuils.zCourtTerme}
                            min={0.5}
                            max={5}
                          />
                        </div>
                        <div>
                          <div className="text-[10px] font-semibold text-text-muted uppercase tracking-label mb-1">Z long terme</div>
                          <NumInput
                            value={o.zLongTerme}
                            onChange={(v) => updateOverride(idx, "zLongTerme", v)}
                            placeholder={seuils.zLongTerme}
                            min={0.5}
                            max={5}
                          />
                        </div>
                        <div>
                          <div className="text-[10px] font-semibold text-text-muted uppercase tracking-label mb-1">Fenêtre (sem.)</div>
                          <NumInput
                            value={o.fenetreGlissante}
                            onChange={(v) => updateOverride(idx, "fenetreGlissante", v)}
                            placeholder={seuils.fenetreGlissante}
                            step={1}
                            min={2}
                            max={12}
                          />
                        </div>
                        <div>
                          <div className="text-[10px] font-semibold text-text-muted uppercase tracking-label mb-1">Streak orange</div>
                          <NumInput
                            value={o.streakOrange}
                            onChange={(v) => updateOverride(idx, "streakOrange", v)}
                            placeholder={seuils.streakOrange}
                            step={1}
                            min={1}
                            max={12}
                          />
                        </div>
                        <div>
                          <div className="text-[10px] font-semibold text-text-muted uppercase tracking-label mb-1">Streak rouge</div>
                          <NumInput
                            value={o.streakRouge}
                            onChange={(v) => updateOverride(idx, "streakRouge", v)}
                            placeholder={seuils.streakRouge}
                            step={1}
                            min={1}
                            max={20}
                          />
                        </div>
                      </div>

                      {streakConflict && (
                        <div className="mt-4 flex items-start gap-2 px-3 py-2 rounded-lg bg-warning/10 border border-warning/30">
                          <AlertTriangle className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
                          <p className="text-[11px] text-text-primary leading-relaxed">
                            La streak orange ({effStreakOrange}) doit être strictement inférieure à la streak rouge ({effStreakRouge}).
                            Sinon, le badge orange ne se déclenchera jamais avant le rouge.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </div>

    </div>
  );
}
