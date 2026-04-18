'use client';

// ─── Étape 1 : sélection du fichier + année/semaine ──────────────────────────

import { useRef, useState } from 'react';
import { UploadCloud, FileSpreadsheet, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  defaultAnnee: number;
  defaultSemaine: number;
  onSubmit: (file: File, annee: number, semaine: number) => void | Promise<void>;
}

export default function UploadStep({ defaultAnnee, defaultSemaine, onSubmit }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [annee, setAnnee] = useState(defaultAnnee);
  const [semaine, setSemaine] = useState(defaultSemaine);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function handleFileChosen(f: File | undefined) {
    if (!f) return;
    if (!/\.(xlsx|xlsm)$/i.test(f.name)) {
      alert('Format non supporté — fichier .xlsx attendu');
      return;
    }
    setFile(f);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    handleFileChosen(e.dataTransfer.files?.[0]);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    onSubmit(file, annee, semaine);
  }

  const canSubmit =
    file !== null &&
    Number.isInteger(annee) &&
    annee >= 2000 &&
    annee <= 2100 &&
    Number.isInteger(semaine) &&
    semaine >= 1 &&
    semaine <= 53;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Dropzone */}
      <div>
        <Label>Fichier Excel UPERF</Label>
        {!file && (
          <div
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={cn(
              'border-2 border-dashed rounded-xl px-6 py-10 text-center cursor-pointer transition',
              isDragging
                ? 'border-brand bg-brand-surface/40'
                : 'border-border hover:border-brand/60 hover:bg-background-alt/30',
            )}
          >
            <UploadCloud className="w-8 h-8 mx-auto mb-2 text-text-dim" />
            <div className="text-[14px] text-text-primary font-medium">
              Glissez votre fichier ici ou cliquez pour parcourir
            </div>
            <div className="text-[12.5px] text-text-muted mt-1">
              Export hebdomadaire UPERF au format <code className="text-[11.5px]">.xlsx</code>
            </div>
          </div>
        )}

        {file && (
          <div className="flex items-center gap-3 px-4 py-3 bg-background-alt/40 border border-border rounded-xl">
            <div className="w-9 h-9 rounded-lg bg-brand-surface text-brand-dark flex items-center justify-center">
              <FileSpreadsheet className="w-[18px] h-[18px]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13.5px] font-medium text-text-primary truncate">
                {file.name}
              </div>
              <div className="text-[11.5px] text-text-muted">
                {(file.size / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} Ko
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setFile(null);
                if (inputRef.current) inputRef.current.value = '';
              }}
              className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-background transition"
              aria-label="Retirer le fichier"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(e) => handleFileChosen(e.target.files?.[0])}
        />
      </div>

      {/* Année / Semaine */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label>Année ISO</Label>
          <input
            type="number"
            min={2000}
            max={2100}
            value={annee}
            onChange={(e) => setAnnee(Number(e.target.value))}
            className="input-base"
          />
        </div>
        <div>
          <Label>Semaine ISO</Label>
          <input
            type="number"
            min={1}
            max={53}
            value={semaine}
            onChange={(e) => setSemaine(Number(e.target.value))}
            className="input-base"
          />
          <div className="text-[11.5px] text-text-muted mt-1">
            Par défaut : la semaine précédente
          </div>
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={!canSubmit}
          className={cn(
            'px-5 py-2.5 text-sm font-medium text-white rounded-lg transition',
            canSubmit ? 'bg-brand hover:opacity-90' : 'bg-brand/40 cursor-not-allowed',
          )}
        >
          Analyser le fichier
        </button>
      </div>

      <style jsx>{`
        .input-base {
          display: block;
          width: 100%;
          padding: 8px 12px;
          border: 1px solid #e2e6ea;
          border-radius: 8px;
          background: #fafbfc;
          font-size: 13.5px;
          color: #1a1d23;
          outline: none;
          transition: all 0.15s;
        }
        .input-base:focus {
          border-color: #0cbdb5;
          background: #fff;
          box-shadow: 0 0 0 3px rgba(12, 189, 181, 0.1);
        }
      `}</style>
    </form>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <label className="block text-[12.5px] font-medium text-text-primary mb-1.5">
      {children}
    </label>
  );
}
