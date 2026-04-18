'use client';

// ─── Étape 2 : preview du ValidationReport ───────────────────────────────────
//
// Hiérarchie visuelle :
//   1. Titre + fichier               (identification du contexte)
//   2. KPI row 4 cartes              (résumé chiffré scannable d'un coup d'œil)
//   3. Bannière "tout est clean"     (quand l'import ne demande aucune action)
//   4. Bannière existingData         (alerte écrasement, orange)
//   5. Section Magasins              (collapse si 100% reconnus)
//   6. Section Familles              (ligne inline si 0 à créer)
//   7. Section Avertissements        (tableau 4 colonnes, tri montant décroissant)
//   8. Footer actions
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useRef, useMemo } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  AlertTriangle,
  Store,
  Layers,
  TriangleAlert,
  FileSpreadsheet,
} from 'lucide-react';
import type { ValidationReport, ValidationWarning } from '@/lib/ingestion/types';
import { cn } from '@/lib/utils';
import UnknownMagasinRow from './UnknownMagasinRow';

interface Props {
  annee: number;
  semaine: number;
  report: ValidationReport;
  fichierNom: string;
  isCommitting: boolean;
  onCommit: () => void;
  onCancel: () => void;
  onRefresh: () => void | Promise<void>;
}

export default function PreviewStep({
  annee,
  semaine,
  report,
  fichierNom,
  isCommitting,
  onCommit,
  onCancel,
  onRefresh,
}: Props) {
  const warningsRef = useRef<HTMLDivElement>(null);

  // Lookup UPERF → nom officiel (utile pour afficher le magasin dans les warnings)
  const uperfToOfficiel = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of report.magasins.recognized) {
      m.set(r.nom_uperf, r.nom_officiel);
    }
    return m;
  }, [report.magasins.recognized]);

  // Warnings enrichis + triés par |montant| décroissant, tous magasins confondus
  const sortedWarnings = useMemo(() => {
    return report.warnings
      .map((w) => ({ ...w, amount: extractAmount(w.message) }))
      .sort((a, b) => Math.abs(b.amount ?? 0) - Math.abs(a.amount ?? 0));
  }, [report.warnings]);

  const totalCa = totalCaFromReport(report);
  const magasinsTotal =
    report.totals.magasinsRecognized + report.totals.magasinsUnknown;
  const magasinsAllRecognized = report.magasins.unknown.length === 0;
  const famillesAllExisting = report.familles.new.length === 0;
  const hasExistingData =
    !!report.existingData && report.existingData.rowCount > 0;

  // "Tout est clean" = aucune action requise, aucune alerte
  const allGood =
    report.canCommit &&
    report.warnings.length === 0 &&
    famillesAllExisting &&
    !hasExistingData;

  function scrollToWarnings() {
    warningsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="space-y-5">
      {/* ─── Titre + fichier ─── */}
      <div>
        <h2 className="text-[17px] font-semibold text-text-primary">
          Prévisualisation — Semaine {semaine} · {annee}
        </h2>
        <div className="text-[12.5px] text-text-muted mt-1 flex items-center gap-1.5">
          <FileSpreadsheet className="w-[13px] h-[13px]" />
          <span className="font-mono">{fichierNom}</span>
        </div>
      </div>

      {/* ─── KPI row ─── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard
          label="Lignes"
          value={report.totals.rowsTotal.toLocaleString('fr-FR')}
        />
        <KpiCard
          label="Magasins"
          value={String(magasinsTotal)}
          sub={
            report.totals.magasinsUnknown > 0
              ? `${report.totals.magasinsRecognized} reconnus · ${report.totals.magasinsUnknown} à traiter`
              : `${report.totals.magasinsRecognized} reconnus`
          }
          tone={report.totals.magasinsUnknown > 0 ? 'danger' : 'neutral'}
        />
        <KpiCard label="CA total" value={formatEurosCompact(totalCa)} />
        <KpiCard
          label="Anomalies"
          value={String(report.warnings.length)}
          tone={report.warnings.length > 0 ? 'warning' : 'success'}
          sub={
            report.warnings.length > 0 ? 'Voir le détail' : 'Aucune à signaler'
          }
          onClick={report.warnings.length > 0 ? scrollToWarnings : undefined}
        />
      </div>

      {/* ─── Bannière "tout est clean" ─── */}
      {allGood && (
        <div className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/[0.05] px-4 py-3">
          <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" />
          <div className="text-[13px] text-text-primary leading-relaxed">
            <strong className="font-semibold">
              L&apos;import s&apos;est passé correctement.
            </strong>{' '}
            Toutes les données sont conformes, tu peux valider en toute
            sérénité. Merci et bonne journée ;-)
          </div>
        </div>
      )}

      {/* ─── Bannière existingData ─── */}
      {hasExistingData && report.existingData && (
        <div className="flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/[0.06] px-4 py-3">
          <AlertTriangle className="w-5 h-5 text-warning shrink-0 mt-0.5" />
          <div className="text-[13px] text-text-primary leading-relaxed">
            <strong className="font-semibold">Données déjà présentes.</strong>{' '}
            {report.existingData.rowCount.toLocaleString('fr-FR')} ligne(s)
            existent déjà en base pour la semaine {semaine}/{annee} sur{' '}
            {report.existingData.magasins.length} magasin(s) (
            {report.existingData.magasins.slice(0, 3).join(', ')}
            {report.existingData.magasins.length > 3 ? '…' : ''}). Elles seront{' '}
            <strong className="font-semibold">écrasées</strong> par ce commit.
          </div>
        </div>
      )}

      {/* ─── Section Magasins ─── */}
      <Section
        icon={<Store className="w-[16px] h-[16px]" />}
        title={
          magasinsAllRecognized
            ? `${report.totals.magasinsRecognized}/${magasinsTotal} magasins reconnus`
            : `Magasins (${report.totals.magasinsRecognized}/${magasinsTotal} reconnus)`
        }
        defaultOpen={!magasinsAllRecognized}
        tone={magasinsAllRecognized ? 'success' : 'danger'}
      >
        {/* Unknowns en tête — action prioritaire */}
        {report.magasins.unknown.length > 0 && (
          <div className="space-y-2 mb-3">
            {report.magasins.unknown.map((u) => (
              <UnknownMagasinRow
                key={u.nom_uperf}
                unknown={u}
                caTotal={report.totals.caParMagasinUperf[u.nom_uperf] ?? 0}
                onSuccess={onRefresh}
              />
            ))}
          </div>
        )}

        {/* Reconnus — table dense 2 colonnes */}
        {report.magasins.recognized.length > 0 && (
          <div className="border border-border rounded-lg overflow-hidden bg-surface">
            <table className="w-full text-[12.5px]">
              <thead className="bg-background-alt/50">
                <tr>
                  <ThCell>Nom UPERF</ThCell>
                  <ThCell>Nom officiel</ThCell>
                </tr>
              </thead>
              <tbody>
                {report.magasins.recognized.map((m, i) => (
                  <tr
                    key={m.magasin_id}
                    className={cn(
                      'border-t border-border/60',
                      i % 2 === 1 && 'bg-background-alt/20',
                    )}
                  >
                    <td className="px-3 py-1.5 font-mono text-text-muted">
                      {m.nom_uperf}
                    </td>
                    <td className="px-3 py-1.5 text-text-primary font-medium">
                      {m.nom_officiel}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {/* ─── Section Familles ─── */}
      {famillesAllExisting ? (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl border border-success/20 bg-success/[0.04]">
          <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
          <span className="text-[12.5px] text-text-primary">
            <strong className="font-semibold">
              {report.totals.famillesExisting} familles reconnues
            </strong>
            <span className="text-text-muted">
              {' '}— toutes connues du référentiel, rien à créer.
            </span>
          </span>
        </div>
      ) : (
        <Section
          icon={<Layers className="w-[16px] h-[16px]" />}
          title={
            `Familles de caisse (${report.totals.famillesExisting} existantes, ${report.totals.famillesNew} à créer)`
          }
          defaultOpen={true}
          tone="info"
        >
          <div className="space-y-2">
            <div className="text-[12.5px] text-text-muted">
              Ces familles seront créées automatiquement lors du commit et
              marquées à valider :
            </div>
            <ul className="text-[12.5px] text-text-primary divide-y divide-border border border-border rounded-lg bg-background-alt/30">
              {report.familles.new.slice(0, 50).map((f) => (
                <li
                  key={`${f.filiere}|${f.secteur}|${f.famille_caisse}`}
                  className="px-3 py-1.5 flex items-center gap-2"
                >
                  <span className="text-text-dim">{f.filiere}</span>
                  <span className="text-text-dim">›</span>
                  <span className="text-text-dim">{f.secteur}</span>
                  <span className="text-text-dim">›</span>
                  <span className="font-medium">{f.famille_caisse}</span>
                </li>
              ))}
              {report.familles.new.length > 50 && (
                <li className="px-3 py-1.5 text-text-muted italic">
                  …et {report.familles.new.length - 50} de plus
                </li>
              )}
            </ul>
          </div>
        </Section>
      )}

      {/* ─── Section Avertissements (tableau) ─── */}
      {report.warnings.length > 0 && (
        <div ref={warningsRef}>
          <Section
            icon={<TriangleAlert className="w-[16px] h-[16px]" />}
            title={`Avertissements (${report.warnings.length})`}
            defaultOpen={true}
            tone="warning"
          >
            <div className="border border-border rounded-lg overflow-hidden bg-surface">
              <table className="w-full text-[12.5px]">
                <thead className="bg-background-alt/50">
                  <tr>
                    <ThCell>Type</ThCell>
                    <ThCell>Magasin</ThCell>
                    <ThCell>Filière › Secteur › Famille</ThCell>
                    <ThCell align="right">Montant</ThCell>
                  </tr>
                </thead>
                <tbody>
                  {sortedWarnings.slice(0, 100).map((w, i) => (
                    <tr
                      key={`${w.magasin_uperf}|${w.filiere}|${w.secteur}|${w.famille_caisse}|${i}`}
                      className={cn(
                        'border-t border-border/60',
                        i % 2 === 1 && 'bg-background-alt/20',
                      )}
                    >
                      <td className="px-3 py-1.5 whitespace-nowrap">
                        <WarningBadge type={w.type} />
                      </td>
                      <td className="px-3 py-1.5 text-text-primary font-medium whitespace-nowrap">
                        {uperfToOfficiel.get(w.magasin_uperf) ?? w.magasin_uperf}
                      </td>
                      <td className="px-3 py-1.5">
                        <span className="text-text-dim">{w.filiere}</span>
                        <span className="text-text-dim mx-1">›</span>
                        <span className="text-text-dim">{w.secteur}</span>
                        <span className="text-text-dim mx-1">›</span>
                        <span className="font-medium text-text-primary">
                          {w.famille_caisse}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono text-danger whitespace-nowrap">
                        {w.amount !== null ? formatEurosPrecise(w.amount) : '—'}
                      </td>
                    </tr>
                  ))}
                  {sortedWarnings.length > 100 && (
                    <tr className="border-t border-border/60">
                      <td
                        colSpan={4}
                        className="px-3 py-2 text-center text-text-muted italic"
                      >
                        …et {sortedWarnings.length - 100} avertissements de plus
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Section>
        </div>
      )}

      {/* ─── Footer actions ─── */}
      <div className="flex items-center justify-between pt-3 border-t border-border">
        <button
          type="button"
          onClick={onCancel}
          disabled={isCommitting}
          className="px-4 py-2 text-sm font-medium text-text-muted hover:text-text-primary hover:bg-background rounded-lg transition disabled:opacity-50"
        >
          Choisir un autre fichier
        </button>
        <div className="flex items-center gap-3">
          {!report.canCommit && (
            <span className="text-[12.5px] text-danger">
              {report.totals.magasinsUnknown} magasin(s) à traiter avant commit
            </span>
          )}
          <button
            type="button"
            onClick={onCommit}
            disabled={!report.canCommit || isCommitting}
            className={cn(
              'px-5 py-2.5 text-sm font-semibold text-white rounded-lg transition',
              report.canCommit && !isCommitting
                ? 'bg-brand hover:opacity-90'
                : 'bg-brand/40 cursor-not-allowed',
            )}
          >
            {isCommitting ? 'Import en cours…' : 'Valider l\'import'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Sub-components ─────────────────────────────────────────────────────────

function KpiCard({
  label,
  value,
  sub,
  tone = 'neutral',
  onClick,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger';
  onClick?: () => void;
}) {
  const valueColor =
    tone === 'success'
      ? 'text-success'
      : tone === 'warning'
      ? 'text-warning'
      : tone === 'danger'
      ? 'text-danger'
      : 'text-text-primary';

  const commonClasses = cn(
    'text-left border rounded-xl bg-surface px-4 py-3 block w-full',
    tone === 'success' && 'border-success/25',
    tone === 'warning' && 'border-warning/30',
    tone === 'danger' && 'border-danger/30',
    tone === 'neutral' && 'border-border',
    onClick && 'cursor-pointer hover:border-brand hover:bg-brand-surface/20 transition',
  );

  const content = (
    <>
      <div className="text-[10.5px] uppercase font-semibold text-text-dim tracking-[0.08em] mb-1">
        {label}
      </div>
      <div className={cn('text-[17px] font-semibold leading-tight', valueColor)}>
        {value}
      </div>
      {sub && (
        <div className="text-[11.5px] text-text-muted mt-0.5">{sub}</div>
      )}
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={commonClasses}>
        {content}
      </button>
    );
  }
  return <div className={commonClasses}>{content}</div>;
}

function ThCell({
  children,
  align = 'left',
}: {
  children: React.ReactNode;
  align?: 'left' | 'right';
}) {
  return (
    <th
      className={cn(
        'px-3 py-2 text-[10.5px] uppercase font-semibold text-text-dim tracking-[0.08em]',
        align === 'right' ? 'text-right' : 'text-left',
      )}
    >
      {children}
    </th>
  );
}

function WarningBadge({ type }: { type: ValidationWarning['type'] }) {
  const label = type === 'negative_ca' ? 'CA négatif' : 'Doublon';
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase bg-warning/12 text-warning tracking-[0.04em]">
      {label}
    </span>
  );
}

// ─── Section (pliable) ─────────────────────────────────────────────────────

type Tone = 'success' | 'info' | 'warning' | 'danger' | 'neutral';

const TONE_STYLES: Record<Tone, { bg: string; border: string; icon: string }> = {
  success: { bg: 'bg-success/5',  border: 'border-success/20', icon: 'text-success' },
  info:    { bg: 'bg-info/5',     border: 'border-info/20',    icon: 'text-info' },
  warning: { bg: 'bg-warning/5',  border: 'border-warning/20', icon: 'text-warning' },
  danger:  { bg: 'bg-danger/5',   border: 'border-danger/20',  icon: 'text-danger' },
  neutral: { bg: 'bg-background-alt/40', border: 'border-border', icon: 'text-text-muted' },
};

function Section({
  icon,
  title,
  defaultOpen,
  tone,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  defaultOpen: boolean;
  tone: Tone;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const s = TONE_STYLES[tone];
  return (
    <div className={cn('border rounded-xl', s.border, s.bg)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-2.5 px-4 py-3 text-left"
      >
        <span className={s.icon}>{icon}</span>
        <span className="text-[13px] font-semibold text-text-primary flex-1">
          {title}
        </span>
        <ChevronDown
          className={cn(
            'w-4 h-4 text-text-muted transition-transform',
            open ? 'rotate-180' : 'rotate-0',
          )}
        />
      </button>
      {open && (
        <div className="px-4 pb-4 border-t border-border/60">{children}</div>
      )}
    </div>
  );
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Extrait le premier montant en euros d'un message warning ("... -8.60 € ..."). */
function extractAmount(msg: string): number | null {
  const m = msg.match(/-?\d+(?:[.,]\d+)?\s*€/);
  if (!m) return null;
  return parseFloat(m[0].replace(/\s*€/, '').replace(',', '.'));
}

/** Format euros compact — pas de décimales (pour les totaux en millions). */
function formatEurosCompact(n: number): string {
  return n.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) + ' €';
}

/** Format euros précis — 2 décimales (pour les montants de warnings). */
function formatEurosPrecise(n: number): string {
  return (
    n.toLocaleString('fr-FR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) + ' €'
  );
}

function totalCaFromReport(report: ValidationReport): number {
  return Object.values(report.totals.caParMagasinUperf).reduce((a, b) => a + b, 0);
}
