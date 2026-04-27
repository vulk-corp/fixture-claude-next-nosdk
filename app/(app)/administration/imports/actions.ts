'use server';

// ─── Server Actions du module Imports hebdomadaires ──────────────────────────
//
//   parseAndValidateAction(file, annee, semaine) : parse + validate
//   commitImportAction(parsedFile, annee, semaine, fichier) : écrit en BDD
//   mapMagasinUperfAction(magasinId, nomUperf)   : MAJ magasins.nom_uperf
//   createMagasinFromImportAction(payload)       : INSERT nouveau magasin
//   listMagasinsSansUperfAction()                : liste des magasins non mappés
//
// Sécurité : chaque action vérifie que le user connecté a le rôle admin ou
// uploader (sinon throw). Les écritures BDD utilisent le service_role.
// ─────────────────────────────────────────────────────────────────────────────

import { createClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/types/database';
import type {
  ParsedFile,
  ValidationReport,
  CommitResult,
} from '@/lib/ingestion/types';
import { parseExcelFile } from '@/lib/ingestion/excel-parser';
import { validateParsedFile } from '@/lib/ingestion/validator';
import { commitValidatedFile } from '@/lib/ingestion/commit';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getAdminClient() {
  return createAdminClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

/** Assure que le user connecté est authentifié + admin ou uploader. */
async function assertCanImport(): Promise<{ userId: string; role: 'admin' | 'uploader' }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Non authentifié');

  const admin = getAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (!profile || (profile.role !== 'admin' && profile.role !== 'uploader')) {
    throw new Error('Accès refusé : rôle admin ou uploader requis');
  }
  return { userId: user.id, role: profile.role as 'admin' | 'uploader' };
}

// ─── Action 1 : parseAndValidate ────────────────────────────────────────────

export interface ParseAndValidateResult {
  parsed: ParsedFile;
  report: ValidationReport;
  fichierNom: string;
}

/**
 * Parse un fichier Excel UPERF et renvoie le ValidationReport.
 * N'écrit RIEN en BDD — juste une lecture + matching.
 */
export async function parseAndValidateAction(
  formData: FormData,
): Promise<ParseAndValidateResult> {
  await assertCanImport();

  const file = formData.get('file');
  const anneeStr = formData.get('annee');
  const semaineStr = formData.get('semaine');

  if (!(file instanceof File)) throw new Error('Fichier manquant');
  if (typeof anneeStr !== 'string' || typeof semaineStr !== 'string') {
    throw new Error('Année et semaine requises');
  }

  const annee = Number(anneeStr);
  const semaine = Number(semaineStr);
  if (!Number.isInteger(annee) || annee < 2000 || annee > 2100) {
    throw new Error(`Année invalide : ${anneeStr}`);
  }
  if (!Number.isInteger(semaine) || semaine < 1 || semaine > 53) {
    throw new Error(`Semaine invalide : ${semaineStr}`);
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  const parsed = await parseExcelFile(buffer);

  // La validation a besoin de la BDD en lecture — on utilise le client admin
  // pour accéder aux familles + magasins sans RLS.
  const admin = getAdminClient();
  const report = await validateParsedFile(parsed, admin, { annee, semaine });

  return { parsed, report, fichierNom: file.name };
}

// ─── Action 2 : commitImport ────────────────────────────────────────────────

export interface CommitImportInput {
  parsed: ParsedFile;
  report: ValidationReport;
  annee: number;
  semaine: number;
  fichier: string;
}

/**
 * Commit atomique d'un upload validé.
 * Important : le ParsedFile et le Report sont renvoyés par le client depuis
 * le state (on évite de re-uploader le fichier). Côté sécurité, on ne fait
 * confiance qu'aux données qu'on re-vérifie : on recalcule canCommit sur le
 * report reçu avant d'appeler la fonction SQL.
 */
export async function commitImportAction(
  input: CommitImportInput,
): Promise<CommitResult> {
  const { userId } = await assertCanImport();

  if (!input.report.canCommit) {
    throw new Error(
      `Commit impossible : ${input.report.magasins.unknown.length} magasin(s) UPERF non mappé(s).`,
    );
  }

  const admin = getAdminClient();
  const result = await commitValidatedFile(input.parsed, input.report, admin, {
    annee: input.annee,
    semaine: input.semaine,
    userId,
    fichier: input.fichier,
  });

  // ── Trigger digest hebdomadaire (fire-and-forget, ne bloque pas la réponse).
  //    Respecte le master switch (settings.weekly_digest_enabled). Si OFF, no-op.
  //    Erreurs catch silencieusement → l'ingestion reste un succès même si
  //    l'envoi email échoue (séparation des préoccupations).
  triggerDigestAfterIngestion(input.semaine, input.annee).catch((e) => {
    console.error("[imports] digest trigger failed (non-bloquant):", e);
  });

  return result;
}

/** Helper : déclenche l'envoi des digests, isolé pour clarté (et test). */
async function triggerDigestAfterIngestion(semaine: number, annee: number): Promise<void> {
  // Import dynamique pour éviter d'embarquer Resend dans le bundle si on
  // n'arrive jamais ici (et de casser les autres actions si la lib Resend
  // n'est pas installée en local).
  const { sendWeeklyDigests } = await import("@/lib/email/orchestrator");
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ??
    (process.env.VERCEL_ENV === "production"
      ? "https://zyouane.fr"
      : process.env.VERCEL_ENV === "preview"
      ? "https://preprod.zyouane.fr"
      : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000");

  const result = await sendWeeklyDigests({ semaine, annee, baseUrl });
  console.info(
    `[imports] digest semaine ${semaine}/${annee} : ${result.sent} envoyé(s), ${result.skipped} skip, ${result.failed} échec`,
    result.reason ? `(reason: ${result.reason})` : "",
  );
}

// ─── Action 3 : mapMagasinUperf ─────────────────────────────────────────────

/**
 * Associe un `nom_uperf` issu du fichier à un magasin existant (celui sélectionné
 * par l'uploader dans le dropdown). N'écrase jamais un nom_uperf déjà posé
 * (sécurité : on ne veut pas qu'un uploader détourne accidentellement le
 * mapping d'un autre magasin).
 */
export async function mapMagasinUperfAction(
  magasinId: string,
  nomUperf: string,
): Promise<{ ok: true }> {
  await assertCanImport();

  if (!magasinId) throw new Error('magasinId requis');
  if (!nomUperf.trim()) throw new Error('nom_uperf requis');

  const admin = getAdminClient();

  // Vérif conflit : on n'écrase pas
  const { data: existing } = await admin
    .from('magasins')
    .select('id, nom, nom_uperf')
    .eq('id', magasinId)
    .single();

  if (!existing) throw new Error('Magasin introuvable');
  if (existing.nom_uperf && existing.nom_uperf !== nomUperf) {
    throw new Error(
      `Le magasin "${existing.nom}" est déjà associé à "${existing.nom_uperf}". ` +
      `Modifiez la fiche magasin manuellement si c'est incorrect.`,
    );
  }

  const { error } = await admin
    .from('magasins')
    .update({ nom_uperf: nomUperf })
    .eq('id', magasinId);

  if (error) throw new Error(`Échec du mapping : ${error.message}`);
  return { ok: true };
}

// ─── Action 4 : createMagasinFromImport ─────────────────────────────────────

export interface CreateMagasinInput {
  nom: string;
  ville: string;
  nom_uperf: string;
}

/**
 * Crée un nouveau magasin dans public.magasins avec son nom_uperf déjà câblé.
 * Version minimale : on ne stocke que les champs que la table `magasins`
 * connaît aujourd'hui (nom, nom_uperf, actif). Les champs UI supplémentaires
 * (ville, appartenance, format) ne seront exploités qu'à l'Étape suivante
 * quand on branchera la page Gérer mes magasins sur Supabase.
 */
export async function createMagasinFromImportAction(
  input: CreateMagasinInput,
): Promise<{ id: string; nom: string }> {
  await assertCanImport();

  const nom = input.nom.trim();
  const nomUperf = input.nom_uperf.trim();
  if (!nom) throw new Error('Nom requis');
  if (!nomUperf) throw new Error('Nom UPERF requis');

  const admin = getAdminClient();

  // Vérif unicité nom_uperf
  const { data: existingUperf } = await admin
    .from('magasins')
    .select('id, nom')
    .eq('nom_uperf', nomUperf)
    .maybeSingle();
  if (existingUperf) {
    throw new Error(
      `Le nom UPERF "${nomUperf}" est déjà rattaché au magasin "${existingUperf.nom}".`,
    );
  }

  const { data, error } = await admin
    .from('magasins')
    .insert({ nom, nom_uperf: nomUperf, actif: true })
    .select('id, nom')
    .single();

  if (error || !data) {
    throw new Error(`Échec de création : ${error?.message ?? 'inconnu'}`);
  }
  return { id: data.id, nom: data.nom };
}

// ─── Action 5 : listMagasinsSansUperf ───────────────────────────────────────

export interface MagasinSansUperf {
  id: string;
  nom: string;
}

/**
 * Liste les magasins actifs qui n'ont pas encore de nom_uperf renseigné —
 * candidats pour le dropdown "Mapper à un magasin existant".
 */
export async function listMagasinsSansUperfAction(): Promise<MagasinSansUperf[]> {
  await assertCanImport();

  const admin = getAdminClient();
  const { data, error } = await admin
    .from('magasins')
    .select('id, nom')
    .is('nom_uperf', null)
    .eq('actif', true)
    .order('nom');

  if (error) throw new Error(`Lecture magasins : ${error.message}`);
  return data ?? [];
}
