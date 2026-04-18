'use client';

// ─── Orchestrateur client du flow d'import hebdomadaire ──────────────────────
//
//   1. Upload      : dropzone + année/semaine
//   2. Preview     : bannière + magasins + familles + warnings
//   3. Résultat    : écran succès post-commit
//
// Le fichier File + le ParsedFile + le ValidationReport restent en state
// côté client. Quand l'uploader mappe ou crée un magasin, on re-exécute
// parseAndValidate pour refléter l'état réel de la BDD (rapide : ~300ms).
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useTransition } from 'react';
import type { ParsedFile, ValidationReport, CommitResult } from '@/lib/ingestion/types';
import {
  parseAndValidateAction,
  commitImportAction,
} from '@/app/(app)/administration/imports/actions';
import UploadStep from './UploadStep';
import PreviewStep from './PreviewStep';
import ResultStep from './ResultStep';

type Phase =
  | { kind: 'upload' }
  | { kind: 'parsing' }
  | {
      kind: 'preview';
      file: File;
      annee: number;
      semaine: number;
      parsed: ParsedFile;
      report: ValidationReport;
      fichierNom: string;
    }
  | {
      kind: 'committing';
      file: File;
      annee: number;
      semaine: number;
      parsed: ParsedFile;
      report: ValidationReport;
      fichierNom: string;
    }
  | {
      kind: 'done';
      annee: number;
      semaine: number;
      fichierNom: string;
      result: CommitResult;
    };

interface Props {
  defaultAnnee: number;
  defaultSemaine: number;
}

export default function ImportsClient({ defaultAnnee, defaultSemaine }: Props) {
  const [phase, setPhase] = useState<Phase>({ kind: 'upload' });
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // ─── Handlers ─────────────────────────────────────────────────

  async function handleUpload(file: File, annee: number, semaine: number) {
    setError(null);
    setPhase({ kind: 'parsing' });
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('annee', String(annee));
      fd.append('semaine', String(semaine));
      const res = await parseAndValidateAction(fd);
      setPhase({
        kind: 'preview',
        file,
        annee,
        semaine,
        parsed: res.parsed,
        report: res.report,
        fichierNom: res.fichierNom,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inattendue');
      setPhase({ kind: 'upload' });
    }
  }

  /**
   * Appelé par PreviewStep après qu'un magasin ait été mappé ou créé —
   * on relance parseAndValidate pour rafraîchir la preview.
   */
  async function refreshValidation() {
    if (phase.kind !== 'preview') return;
    setError(null);
    const { file, annee, semaine } = phase;
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('annee', String(annee));
      fd.append('semaine', String(semaine));
      const res = await parseAndValidateAction(fd);
      setPhase({
        kind: 'preview',
        file,
        annee,
        semaine,
        parsed: res.parsed,
        report: res.report,
        fichierNom: res.fichierNom,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inattendue');
    }
  }

  function handleCommit() {
    if (phase.kind !== 'preview') return;
    setError(null);

    const {
      file,
      annee,
      semaine,
      parsed,
      report,
      fichierNom,
    } = phase;

    setPhase({ kind: 'committing', file, annee, semaine, parsed, report, fichierNom });

    startTransition(async () => {
      try {
        const result = await commitImportAction({
          parsed,
          report,
          annee,
          semaine,
          fichier: fichierNom,
        });
        setPhase({ kind: 'done', annee, semaine, fichierNom, result });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur inattendue');
        setPhase({
          kind: 'preview',
          file,
          annee,
          semaine,
          parsed,
          report,
          fichierNom,
        });
      }
    });
  }

  function handleRestart() {
    setError(null);
    setPhase({ kind: 'upload' });
  }

  // ─── Rendu ─────────────────────────────────────────────────────
  return (
    <div className="bg-surface border border-border rounded-xl overflow-hidden">
      {/* Stepper */}
      <Stepper phase={phase.kind} />

      {error && (
        <div className="mx-5 mt-5 rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-[13px] text-danger">
          <strong className="font-semibold">Erreur :</strong> {error}
        </div>
      )}

      <div className="p-5">
        {phase.kind === 'upload' && (
          <UploadStep
            defaultAnnee={defaultAnnee}
            defaultSemaine={defaultSemaine}
            onSubmit={handleUpload}
          />
        )}

        {phase.kind === 'parsing' && (
          <div className="py-12 text-center">
            <div className="inline-flex items-center gap-3 text-text-muted">
              <Spinner />
              Lecture du fichier et vérification des magasins…
            </div>
          </div>
        )}

        {(phase.kind === 'preview' || phase.kind === 'committing') && (
          <PreviewStep
            annee={phase.annee}
            semaine={phase.semaine}
            report={phase.report}
            fichierNom={phase.fichierNom}
            isCommitting={phase.kind === 'committing'}
            onCommit={handleCommit}
            onCancel={handleRestart}
            onRefresh={refreshValidation}
          />
        )}

        {phase.kind === 'done' && (
          <ResultStep
            annee={phase.annee}
            semaine={phase.semaine}
            fichierNom={phase.fichierNom}
            result={phase.result}
            onRestart={handleRestart}
          />
        )}
      </div>
    </div>
  );
}

// ─── Stepper ──────────────────────────────────────────────────────────────

function Stepper({ phase }: { phase: Phase['kind'] }) {
  const steps: { key: string; label: string; match: Phase['kind'][] }[] = [
    { key: '1', label: 'Fichier',    match: ['upload', 'parsing'] },
    { key: '2', label: 'Vérification', match: ['preview', 'committing'] },
    { key: '3', label: 'Terminé',    match: ['done'] },
  ];

  const activeIdx = steps.findIndex((s) => s.match.includes(phase));

  return (
    <div className="flex items-center gap-3 px-5 py-3 border-b border-border bg-background-alt/40">
      {steps.map((s, i) => {
        const isActive = i === activeIdx;
        const isDone = i < activeIdx;
        return (
          <div key={s.key} className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div
                className={
                  'w-6 h-6 rounded-full text-[11.5px] font-semibold flex items-center justify-center transition ' +
                  (isDone
                    ? 'bg-brand text-white'
                    : isActive
                    ? 'bg-brand text-white'
                    : 'bg-background border border-border text-text-muted')
                }
              >
                {isDone ? '✓' : s.key}
              </div>
              <span
                className={
                  'text-[12.5px] font-medium ' +
                  (isActive ? 'text-text-primary' : isDone ? 'text-text-primary' : 'text-text-muted')
                }
              >
                {s.label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className="w-8 h-px bg-border" />
            )}
          </div>
        );
      })}
    </div>
  );
}

function Spinner() {
  return (
    <svg className="animate-spin h-4 w-4 text-brand" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
    </svg>
  );
}
