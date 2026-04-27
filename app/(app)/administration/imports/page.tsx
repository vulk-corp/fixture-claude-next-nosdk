import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { CalendarCheck2, Clock, Database, Sparkles } from 'lucide-react';
import ImportsClient from '@/components/imports/ImportsClient';
import HelpButton from '@/components/help/HelpButton';
import PageGuide from '@/components/help/PageGuide';
import { ADMIN_IMPORTS_KPIS, ADMIN_IMPORTS_GUIDE } from '@/lib/help/admin-imports';
import type { KpiDef } from '@/lib/help/types';

export const dynamic = 'force-dynamic';

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

/** Semaine ISO courante - 1 (on importe toujours la semaine précédente). */
function getDefaultAnneeSemaine(now: Date = new Date()): { annee: number; semaine: number } {
  // Semaine ISO 8601 : jeudi de la semaine détermine l'année ISO
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = d.getUTCDay() || 7; // 1..7 (lundi=1, dimanche=7)
  d.setUTCDate(d.getUTCDate() + 4 - dayNum); // au jeudi de la semaine courante
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekCurrent = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);

  // On retire 1 pour cibler la semaine précédente
  if (weekCurrent > 1) return { annee: d.getUTCFullYear(), semaine: weekCurrent - 1 };
  // Si on est en S1, la semaine précédente est en décembre de l'année précédente.
  // Nombre de semaines ISO de l'année précédente : dernier jeudi de décembre.
  const prevYear = d.getUTCFullYear() - 1;
  const lastDayPrev = new Date(Date.UTC(prevYear, 11, 31));
  const lastDayNum = lastDayPrev.getUTCDay() || 7;
  const lastThursday = new Date(lastDayPrev);
  lastThursday.setUTCDate(lastThursday.getUTCDate() + 4 - lastDayNum);
  const prevYearStart = new Date(Date.UTC(prevYear, 0, 1));
  const weeksInPrevYear = Math.ceil(
    ((lastThursday.getTime() - prevYearStart.getTime()) / 86400000 + 1) / 7,
  );
  return { annee: prevYear, semaine: weeksInPrevYear };
}

export default async function ImportsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Role gate : admin ou uploader uniquement
  const admin = getAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('id, role, nom, prenom')
    .eq('id', user.id)
    .single();

  if (!profile || (profile.role !== 'admin' && profile.role !== 'uploader')) {
    redirect('/dashboard');
  }

  // ─── KPIs ───────────────────────────────────────────────────────
  const anneeCourante = new Date().getFullYear();

  const [
    { count: nbSemaines },
    { data: dernierUpload },
    { count: nbRowsCa },
    { count: nbFamillesAuto },
  ] = await Promise.all([
    admin
      .from('ca_uploads')
      .select('id', { count: 'exact', head: true })
      .eq('annee', anneeCourante)
      .eq('statut', 'ok'),
    admin
      .from('ca_uploads')
      .select('id, annee, semaine, created_at, user_id, fichier, statut')
      .eq('statut', 'ok')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin.from('ca_data').select('id', { count: 'exact', head: true }),
    admin
      .from('familles_caisse')
      .select('id', { count: 'exact', head: true })
      .eq('auto_created', true),
  ]);

  // Nom de l'auteur du dernier import
  let dernierImportAuteur: string | null = null;
  if (dernierUpload?.user_id) {
    const { data: authorProfile } = await admin
      .from('profiles')
      .select('nom, prenom')
      .eq('id', dernierUpload.user_id)
      .maybeSingle();
    if (authorProfile) {
      dernierImportAuteur =
        [authorProfile.prenom, authorProfile.nom].filter(Boolean).join(' ') || null;
    }
  }

  const defaults = getDefaultAnneeSemaine();

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">
          Importer des données
        </h1>
        <PageGuide guide={ADMIN_IMPORTS_GUIDE} />
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-4 gap-3.5 mb-5">
        <KpiCard
          label={`Semaines importées (${anneeCourante})`}
          value={String(nbSemaines ?? 0)}
          accent="brand"
          icon={<CalendarCheck2 className="w-[18px] h-[18px]" />}
          helpDef={ADMIN_IMPORTS_KPIS.semainesImportees}
        />
        <KpiCard
          label="Dernier import"
          value={
            dernierUpload
              ? `S${dernierUpload.semaine} · ${dernierUpload.annee}`
              : '—'
          }
          sub={dernierImportAuteur ?? (dernierUpload ? 'Auteur inconnu' : 'Aucun import')}
          accent="info"
          icon={<Clock className="w-[18px] h-[18px]" />}
          helpDef={ADMIN_IMPORTS_KPIS.dernierImport}
        />
        <KpiCard
          label="Lignes de CA en base"
          value={(nbRowsCa ?? 0).toLocaleString('fr-FR')}
          accent="success"
          icon={<Database className="w-[18px] h-[18px]" />}
          helpDef={ADMIN_IMPORTS_KPIS.lignesEnBase}
        />
        <KpiCard
          label="Familles auto-créées"
          value={String(nbFamillesAuto ?? 0)}
          sub={(nbFamillesAuto ?? 0) > 0 ? 'À vérifier dans les familles' : 'Rien à valider'}
          accent="warning"
          icon={<Sparkles className="w-[18px] h-[18px]" />}
          helpDef={ADMIN_IMPORTS_KPIS.famillesAuto}
        />
      </div>

      <ImportsClient
        defaultAnnee={defaults.annee}
        defaultSemaine={defaults.semaine}
      />
    </div>
  );
}

// ─── KPI Card (local) ─────────────────────────────────────────────
type Accent = 'brand' | 'info' | 'success' | 'warning';

const ACCENT_STYLES: Record<Accent, { barBg: string; valueText: string; iconBg: string; iconText: string }> = {
  brand:   { barBg: 'bg-brand',   valueText: 'text-brand',   iconBg: 'bg-brand/10',   iconText: 'text-brand' },
  info:    { barBg: 'bg-info',    valueText: 'text-info',    iconBg: 'bg-info/10',    iconText: 'text-info' },
  success: { barBg: 'bg-success', valueText: 'text-success', iconBg: 'bg-success/10', iconText: 'text-success' },
  warning: { barBg: 'bg-warning', valueText: 'text-warning', iconBg: 'bg-warning/10', iconText: 'text-warning' },
};

function KpiCard({
  label,
  value,
  sub,
  accent,
  icon,
  helpDef,
}: {
  label: string;
  value: string;
  sub?: string;
  accent: Accent;
  icon: React.ReactNode;
  helpDef?: KpiDef;
}) {
  const s = ACCENT_STYLES[accent];
  return (
    <div className="bg-surface border border-border rounded-xl px-6 py-5 relative overflow-hidden">
      <div className={`absolute left-0 inset-y-0 w-1 rounded-l-xl ${s.barBg}`} />
      <div className="flex items-center justify-between mb-3.5">
        <span className="text-[11px] font-semibold text-text-muted uppercase tracking-[0.07em] inline-flex items-center">
          {label}
          {helpDef && <HelpButton def={helpDef} />}
        </span>
      </div>
      <div className="flex items-end justify-between">
        <div className="flex flex-col">
          <span className={`text-[40px] font-bold tracking-tight ${s.valueText} leading-none`}>
            {value}
          </span>
          {sub && (
            <span className="text-[11.5px] text-text-muted mt-1.5">{sub}</span>
          )}
        </div>
        <div className={`w-9 h-9 rounded-[10px] ${s.iconBg} ${s.iconText} flex items-center justify-center mb-1`}>
          {icon}
        </div>
      </div>
    </div>
  );
}
