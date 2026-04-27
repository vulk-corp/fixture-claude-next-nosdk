import { createClient as createAdminClient } from "@supabase/supabase-js";
import { Store, CheckCircle2, AlertTriangle, Star } from "lucide-react";
import { getSeedMagasins } from "@/lib/data/magasins-mock";
import { requireRole } from "@/lib/auth/require-role";
import MagasinsClient from "@/components/magasins/MagasinsClient";
import HelpButton from "@/components/help/HelpButton";
import PageGuide from "@/components/help/PageGuide";
import { ADMIN_MAGASINS_KPIS, ADMIN_MAGASINS_GUIDE } from "@/lib/help/admin-magasins";
import type { KpiDef } from "@/lib/help/types";

export const dynamic = "force-dynamic";

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

export default async function GererMagasinsPage() {
  await requireRole(["admin"]);

  // NOTE: les magasins (à part nom_uperf) ne sont pas encore tous en base.
  // On seed côté serveur, puis on overrride nom_uperf depuis Supabase pour
  // que la fiche magasin reflète la vraie clé d'ingestion.
  const magasins = getSeedMagasins();

  // Charger les nom_uperf actuels en BDD pour les magasins du même nom
  const admin = getAdminClient();
  const { data: dbMagasins } = await admin
    .from("magasins")
    .select("nom, nom_uperf");

  if (dbMagasins) {
    const uperfByNom = new Map<string, string | null>(
      dbMagasins.map((m) => [m.nom, m.nom_uperf]),
    );
    for (const m of magasins) {
      if (uperfByNom.has(m.nom)) {
        m.nomUperf = uperfByNom.get(m.nom) ?? undefined;
      }
    }
  }

  const total = magasins.length;
  const nbGroupement = magasins.filter((m) => m.appartenance === "groupement").length;
  const nbDataOk = magasins.filter((m) => m.dataStatus === "ok").length;
  const nbDataProblem = magasins.filter((m) => m.dataStatus !== "ok").length;

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">
          Gestion des magasins
        </h1>
        <PageGuide guide={ADMIN_MAGASINS_GUIDE} />
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-4 gap-3.5 mb-5">
        <KpiCard
          label="Total magasins"
          value={total}
          accent="brand"
          icon={<Store className="w-[18px] h-[18px]" />}
          helpDef={ADMIN_MAGASINS_KPIS.totalMagasins}
        />
        <KpiCard
          label="Mon groupement"
          value={nbGroupement}
          accent="info"
          icon={<Star className="w-[18px] h-[18px]" />}
          helpDef={ADMIN_MAGASINS_KPIS.monGroupement}
        />
        <KpiCard
          label="Données OK"
          value={nbDataOk}
          accent="success"
          icon={<CheckCircle2 className="w-[18px] h-[18px]" />}
          helpDef={ADMIN_MAGASINS_KPIS.donneesOk}
        />
        <KpiCard
          label="À raccorder / en retard"
          value={nbDataProblem}
          accent="warning"
          icon={<AlertTriangle className="w-[18px] h-[18px]" />}
          helpDef={ADMIN_MAGASINS_KPIS.aRaccorder}
        />
      </div>

      <MagasinsClient initialMagasins={magasins} />
    </div>
  );
}

// ─── KPI Card (local) ────────────────────────────────────────────
type Accent = "brand" | "info" | "success" | "warning";

const ACCENT_STYLES: Record<Accent, { barBg: string; valueText: string; iconBg: string; iconText: string }> = {
  brand: {
    barBg: "bg-brand",
    valueText: "text-brand",
    iconBg: "bg-brand/10",
    iconText: "text-brand",
  },
  info: {
    barBg: "bg-info",
    valueText: "text-info",
    iconBg: "bg-info/10",
    iconText: "text-info",
  },
  success: {
    barBg: "bg-success",
    valueText: "text-success",
    iconBg: "bg-success/10",
    iconText: "text-success",
  },
  warning: {
    barBg: "bg-warning",
    valueText: "text-warning",
    iconBg: "bg-warning/10",
    iconText: "text-warning",
  },
};

function KpiCard({
  label,
  value,
  accent,
  icon,
  helpDef,
}: {
  label: string;
  value: number;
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
        <span className={`text-5xl font-bold tracking-tight ${s.valueText} leading-none`}>
          {value}
        </span>
        <div className={`w-9 h-9 rounded-[10px] ${s.iconBg} ${s.iconText} flex items-center justify-center mb-1`}>
          {icon}
        </div>
      </div>
    </div>
  );
}
