"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn, getInitials, getDisplayName } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import posthog from "posthog-js";
import type { Role } from "@/lib/types/database";
import {
  LayoutDashboard,
  TrendingUp,
  ClipboardList,
  Settings,
  Users,
  Store,
  Globe,
  LogOut,
  Upload,
  Mail,
} from "lucide-react";

// Utilise le token Tailwind via la classe — la constante n'est gardee que pour l'attribut style
// car Tailwind ne supporte pas les couleurs dynamiques sur `style`
const BRAND_HEX = "#0CBDB5";

interface SidebarProps {
  userEmail: string;
  userNom: string | null;
  userPrenom: string | null;
  userRole: Role;
}

export default function Sidebar({
  userEmail,
  userNom,
  userPrenom,
  userRole,
}: SidebarProps) {
  const pathname = usePathname();
  const supabase = createClient();
  const isAdmin = userRole === "admin";
  const isUploaderOnly = userRole === "uploader";
  const canUpload = userRole === "admin" || userRole === "uploader";

  async function handleLogout() {
    // Reset PostHog AVANT le redirect : sinon les events qui pourraient
    // partir entre signOut et le reload seraient encore attribués à
    // l'ancien distinct_id. reset() vide aussi le sessionId côté client.
    posthog.reset();
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  const initials = getInitials(userNom, userPrenom, userEmail);
  const displayName = getDisplayName(userNom, userPrenom, userEmail);

  /** Item avec icône — utilisé pour les entrées de premier niveau */
  function NavLink({
    href,
    label,
    icon: Icon,
    exact = false,
  }: {
    href: string;
    label: string;
    icon: React.ElementType;
    exact?: boolean;
  }) {
    const isActive = exact
      ? pathname === href
      : pathname === href || pathname.startsWith(href + "/");
    return (
      <Link
        href={href}
        className={cn(
          "flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors",
          isActive
            ? "bg-black/15 text-white font-medium"
            : "text-white/70 hover:bg-white/10 hover:text-white"
        )}
      >
        <Icon className="w-4 h-4 shrink-0" />
        {label}
      </Link>
    );
  }

  /** Sous-item (sans icône, indenté) — utilisé sous les sections */
  function NavSubLink({ href, label, exact = false }: { href: string; label: string; exact?: boolean }) {
    const isActive = exact
      ? pathname === href
      : pathname === href || pathname.startsWith(href + "/");
    return (
      <Link
        href={href}
        className={cn(
          "flex items-center pl-9 pr-3 py-1.5 rounded-lg text-sm transition-colors",
          isActive
            ? "bg-black/15 text-white font-medium"
            : "text-white/65 hover:bg-white/10 hover:text-white"
        )}
      >
        {label}
      </Link>
    );
  }

  /** Label de section (uppercase, muted) */
  function SectionLabel({ label }: { label: string }) {
    return (
      <div className="px-3 pt-5 pb-1.5">
        <span className="text-[10px] font-bold text-white/40 uppercase tracking-section">
          {label}
        </span>
      </div>
    );
  }

  return (
    <aside
      className="flex flex-col w-56 shrink-0 h-screen"
      style={{ backgroundColor: BRAND_HEX }}
    >
      {/* Logo */}
      <div className="px-5 py-5 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 bg-white/20 rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-sm">Z</span>
          </div>
          <div>
            <div className="text-white font-semibold text-sm leading-tight">Zyouane</div>
            <div className="text-white/60 text-xs">Pilotage du CA</div>
          </div>
        </div>
      </div>

      {/* Navigation principale */}
      <nav className="flex-1 px-3 py-4 overflow-y-auto">
        {/* Tableau de bord */}
        <NavLink href="/dashboard" label="Tableau de bord" icon={LayoutDashboard} exact />

        {/* — Tendances — (masqué pour uploader) */}
        {!isUploaderOnly && (
          <>
            <SectionLabel label="Tendances" />
            <div className="space-y-0.5">
              <NavLink href="/tendances" label="Nos magasins" icon={Store} exact />
              <NavLink href="/tendances/autres-u" label="Autres magasins" icon={Globe} />
            </div>
          </>
        )}

        {/* — Pilotage — (masqué pour uploader) */}
        {!isUploaderOnly && (
          <>
            <SectionLabel label="Pilotage" />
            <div className="space-y-0.5">
              <NavLink href="/suivi" label="Suivi" icon={ClipboardList} exact />
            </div>
          </>
        )}

        {/* — Administration — (masquée pour le directeur : il n'a aucun item admin) */}
        {(isAdmin || isUploaderOnly) && (
          <>
            <SectionLabel label="Administration" />
            <div className="space-y-0.5">
              {isAdmin && (
                <NavLink
                  href="/administration/utilisateurs"
                  label="Gérer les utilisateurs"
                  icon={Users}
                />
              )}
              {canUpload && (
                <NavLink
                  href="/administration/imports"
                  label="Importer des données"
                  icon={Upload}
                />
              )}
              {isAdmin && (
                <>
                  <NavLink href="/administration/magasins" label="Gérer les magasins" icon={Store} />
                  <NavLink href="/administration/emails" label="Notifications email" icon={Mail} />
                  <NavLink href="/parametres" label="Gérer les seuils" icon={Settings} exact />
                </>
              )}
            </div>
          </>
        )}
      </nav>

      {/* User + Logout */}
      <div className="px-3 py-4 border-t border-white/10">
        <Link
          href="/compte"
          className="flex items-center gap-2.5 px-3 py-2 mb-1 rounded-lg hover:bg-white/10 transition-colors"
        >
          <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center shrink-0">
            <span className="text-white text-xs font-semibold">{initials}</span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-white text-xs font-medium truncate">{displayName}</div>
            <div className="text-white/50 text-xs truncate">{userEmail}</div>
          </div>
        </Link>

        <button
          onClick={handleLogout}
          className="flex items-center gap-3 w-full px-3 py-2 rounded-lg text-sm
                     text-white/60 hover:bg-white/10 hover:text-white transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          Déconnexion
        </button>
      </div>
    </aside>
  );
}
