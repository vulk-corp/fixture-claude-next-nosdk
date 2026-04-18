'use client';

// ─── Étape 3 : écran de confirmation post-commit ────────────────────────────

import Link from 'next/link';
import { CheckCircle2, Upload, LayoutDashboard } from 'lucide-react';
import type { CommitResult } from '@/lib/ingestion/types';

interface Props {
  annee: number;
  semaine: number;
  fichierNom: string;
  result: CommitResult;
  onRestart: () => void;
}

export default function ResultStep({ annee, semaine, fichierNom, result, onRestart }: Props) {
  return (
    <div className="py-6">
      <div className="flex items-center gap-3 mb-5">
        <div className="w-11 h-11 rounded-full bg-success/10 text-success flex items-center justify-center">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <div>
          <div className="text-[18px] font-semibold text-text-primary">
            Import terminé
          </div>
          <div className="text-[13px] text-text-muted">
            Semaine {semaine} · {annee} · {fichierNom}
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Stat
          label="Lignes importées"
          value={result.rows_inserted.toLocaleString('fr-FR')}
          color="success"
        />
        <Stat
          label="Familles créées"
          value={String(result.familles_created)}
          color={result.familles_created > 0 ? 'warning' : 'neutral'}
          sub={result.familles_created > 0 ? 'à valider' : undefined}
        />
        <Stat
          label="Période"
          value={`${formatDate(result.date_debut)} → ${formatDate(result.date_fin)}`}
          color="neutral"
        />
        <Stat
          label="Durée"
          value={`${result.duration_ms} ms`}
          color="neutral"
        />
      </div>

      {/* Upload ID pour trace */}
      <div className="rounded-lg bg-background-alt/50 border border-border px-3 py-2 mb-6">
        <div className="text-[11px] uppercase font-semibold text-text-dim tracking-[0.08em]">
          Identifiant d'audit
        </div>
        <code className="text-[11.5px] font-mono text-text-muted break-all">
          {result.upload_id}
        </code>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onRestart}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-brand rounded-lg hover:opacity-90 transition"
        >
          <Upload className="w-4 h-4" />
          Importer un autre fichier
        </button>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-text-primary border border-border rounded-lg hover:border-brand hover:bg-brand-surface/30 transition"
        >
          <LayoutDashboard className="w-4 h-4" />
          Voir le tableau de bord
        </Link>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  color,
}: {
  label: string;
  value: string;
  sub?: string;
  color: 'success' | 'warning' | 'neutral';
}) {
  const valueColor =
    color === 'success'
      ? 'text-success'
      : color === 'warning'
      ? 'text-warning'
      : 'text-text-primary';
  return (
    <div className="border border-border rounded-xl bg-surface px-4 py-3">
      <div className="text-[10.5px] uppercase font-semibold text-text-dim tracking-[0.08em] mb-1">
        {label}
      </div>
      <div className={`text-[17px] font-semibold ${valueColor} leading-tight`}>
        {value}
      </div>
      {sub && (
        <div className="text-[11.5px] text-text-muted mt-0.5">{sub}</div>
      )}
    </div>
  );
}

function formatDate(iso: string): string {
  // iso : YYYY-MM-DD — évite les soucis de fuseau horaire
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
