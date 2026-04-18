'use client';

// ─── Ligne "magasin UPERF non reconnu" avec actions Mapper / Créer ───────────

import { useEffect, useState } from 'react';
import { AlertTriangle, Link2, Plus, Check } from 'lucide-react';
import type { MagasinMatchUnknown } from '@/lib/ingestion/types';
import {
  listMagasinsSansUperfAction,
  mapMagasinUperfAction,
  createMagasinFromImportAction,
  type MagasinSansUperf,
} from '@/app/(app)/administration/imports/actions';
import MagasinQuickAddModal, {
  type MagasinQuickAddPayload,
} from '@/components/magasins/MagasinQuickAddModal';
import { MOCK_DIRECTEURS } from '@/lib/data/magasins-mock';
import { cn } from '@/lib/utils';

interface Props {
  unknown: MagasinMatchUnknown;
  caTotal: number;
  /** Appelé après un mapping ou une création réussie — le parent doit relancer le validator. */
  onSuccess: () => void | Promise<void>;
}

export default function UnknownMagasinRow({ unknown, caTotal, onSuccess }: Props) {
  const [mode, setMode] = useState<'idle' | 'mapping' | 'creating'>('idle');
  const [showCreate, setShowCreate] = useState(false);

  // Données pour le mode "Mapper à existant"
  const [magasins, setMagasins] = useState<MagasinSansUperf[]>([]);
  const [loadingMagasins, setLoadingMagasins] = useState(false);
  const [selectedMagasinId, setSelectedMagasinId] = useState('');
  const [mapError, setMapError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (mode === 'mapping' && magasins.length === 0) {
      setLoadingMagasins(true);
      listMagasinsSansUperfAction()
        .then((data) => setMagasins(data))
        .catch((err) => setMapError(err instanceof Error ? err.message : 'Erreur'))
        .finally(() => setLoadingMagasins(false));
    }
  }, [mode, magasins.length]);

  async function handleMap() {
    if (!selectedMagasinId) return;
    setIsSubmitting(true);
    setMapError(null);
    try {
      await mapMagasinUperfAction(selectedMagasinId, unknown.nom_uperf);
      setMode('idle');
      setSelectedMagasinId('');
      await onSuccess();
    } catch (err) {
      setMapError(err instanceof Error ? err.message : 'Erreur inattendue');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreateAsync(payload: MagasinQuickAddPayload) {
    // On ne stocke que nom + nom_uperf en BDD à ce stade
    // (la table magasins ne connaît pas encore ville/format/etc.)
    await createMagasinFromImportAction({
      nom: payload.nom,
      ville: payload.ville,
      nom_uperf: payload.nom_uperf ?? unknown.nom_uperf,
    });
    setShowCreate(false);
    await onSuccess();
  }

  return (
    <>
      <div className="border border-danger/30 bg-danger/[0.03] rounded-xl p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-danger/10 text-danger flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle className="w-[18px] h-[18px]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-mono text-[13.5px] font-semibold text-text-primary">
                {unknown.nom_uperf}
              </div>
              <div className="text-[12px] text-text-muted mt-0.5">
                CA du fichier :{' '}
                <span className="font-medium text-text-primary">
                  {caTotal.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} €
                </span>
                {' · '}
                {unknown.suggestions.length === 0
                  ? 'Aucune suggestion proche'
                  : `${unknown.suggestions.length} suggestion(s) proche(s)`}
              </div>
            </div>
          </div>

          {mode === 'idle' && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setMode('mapping')}
                className="flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium text-text-primary border border-border rounded-lg hover:border-brand hover:bg-brand-surface/30 transition"
              >
                <Link2 className="w-[14px] h-[14px]" />
                Mapper à existant
              </button>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium text-white bg-brand rounded-lg hover:opacity-90 transition"
              >
                <Plus className="w-[14px] h-[14px]" />
                Créer un magasin
              </button>
            </div>
          )}
        </div>

        {/* Suggestions fuzzy (affichées si idle et des suggestions existent) */}
        {mode === 'idle' && unknown.suggestions.length > 0 && (
          <div className="mt-3 pl-12 flex flex-wrap gap-2">
            {unknown.suggestions.map((s) => (
              <button
                key={s.magasin_id}
                type="button"
                onClick={async () => {
                  setIsSubmitting(true);
                  setMapError(null);
                  try {
                    await mapMagasinUperfAction(s.magasin_id, unknown.nom_uperf);
                    await onSuccess();
                  } catch (err) {
                    setMapError(err instanceof Error ? err.message : 'Erreur');
                  } finally {
                    setIsSubmitting(false);
                  }
                }}
                disabled={isSubmitting}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] rounded-md border transition',
                  'bg-surface border-border text-text-primary hover:border-brand hover:bg-brand-surface/40',
                  isSubmitting && 'opacity-50 cursor-not-allowed',
                )}
                title={`Score ${(s.score * 100).toFixed(0)}%`}
              >
                <Check className="w-[12px] h-[12px] text-success" />
                {s.nom_officiel}
                <span className="text-text-dim">
                  {(s.score * 100).toFixed(0)}%
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Mode "Mapper à existant" */}
        {mode === 'mapping' && (
          <div className="mt-3 pl-12">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="block text-[11.5px] font-medium text-text-primary mb-1">
                  Sélectionner un magasin existant (sans nom UPERF renseigné)
                </label>
                <select
                  value={selectedMagasinId}
                  onChange={(e) => setSelectedMagasinId(e.target.value)}
                  disabled={loadingMagasins || isSubmitting}
                  className="block w-full px-3 py-2 border border-border rounded-lg bg-surface text-[13px] text-text-primary outline-none focus:border-brand focus:ring-[3px] focus:ring-brand/10"
                >
                  <option value="">
                    {loadingMagasins ? 'Chargement…' : '— Choisir un magasin —'}
                  </option>
                  {magasins.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nom}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleMap}
                disabled={!selectedMagasinId || isSubmitting}
                className={cn(
                  'px-3 py-2 text-[12.5px] font-medium text-white rounded-lg transition',
                  selectedMagasinId && !isSubmitting
                    ? 'bg-brand hover:opacity-90'
                    : 'bg-brand/40 cursor-not-allowed',
                )}
              >
                {isSubmitting ? 'Association…' : 'Associer'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('idle');
                  setSelectedMagasinId('');
                  setMapError(null);
                }}
                disabled={isSubmitting}
                className="px-3 py-2 text-[12.5px] text-text-muted hover:text-text-primary hover:bg-background rounded-lg transition"
              >
                Annuler
              </button>
            </div>
            {magasins.length === 0 && !loadingMagasins && (
              <div className="text-[11.5px] text-warning mt-1.5">
                Aucun magasin disponible sans nom UPERF — créez-en un nouveau.
              </div>
            )}
          </div>
        )}

        {mapError && (
          <div className="mt-2 pl-12 text-[12px] text-danger">{mapError}</div>
        )}
      </div>

      {showCreate && (
        <MagasinQuickAddModal
          directeurs={MOCK_DIRECTEURS}
          nomUperfPreset={unknown.nom_uperf}
          submitLabel="Créer le magasin"
          onClose={() => setShowCreate(false)}
          onSubmitAsync={handleCreateAsync}
        />
      )}
    </>
  );
}
