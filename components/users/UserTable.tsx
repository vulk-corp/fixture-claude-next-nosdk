"use client";

import { useState } from "react";
import { Pencil, PowerOff, Power } from "lucide-react";
import type { UserWithMagasins } from "@/lib/types/database";
import { cn, formatDateTime, getInitials, getDisplayName } from "@/lib/utils";
import { toggleUserActif } from "@/app/actions/users";

interface UserTableProps {
  users: UserWithMagasins[];
  onEdit: (user: UserWithMagasins) => void;
  onToggle: (userId: string, actif: boolean) => void;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  directeur: "Directeur",
};

const ROLE_COLORS: Record<string, string> = {
  admin: "bg-brand-light text-brand-dark",
  directeur: "bg-blue-50 text-blue-700",
};

export default function UserTable({ users, onEdit, onToggle }: UserTableProps) {
  const [loadingId, setLoadingId] = useState<string | null>(null);

  async function handleToggle(user: UserWithMagasins) {
    setLoadingId(user.id);
    const newActif = !user.actif;

    const result = await toggleUserActif(user.id, newActif);

    if (!result.error) {
      onToggle(user.id, newActif);
    }
    setLoadingId(null);
  }

  if (users.length === 0) {
    return (
      <div className="bg-surface border border-border rounded-xl p-14 text-center shadow-sm">
        <p className="text-[13px] text-text-dim">Aucun utilisateur pour l&apos;instant.</p>
      </div>
    );
  }

  return (
    <div className="bg-surface border border-border rounded-xl overflow-hidden shadow-sm">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-background-alt">
            <th className="text-left px-6 py-3 text-[10.5px] font-semibold text-text-dim uppercase tracking-label">
              Utilisateur
            </th>
            <th className="text-left px-4 py-3 text-[10.5px] font-semibold text-text-dim uppercase tracking-label">
              Role
            </th>
            <th className="text-left px-4 py-3 text-[10.5px] font-semibold text-text-dim uppercase tracking-label">
              Magasins
            </th>
            <th className="text-left px-4 py-3 text-[10.5px] font-semibold text-text-dim uppercase tracking-label">
              Derniere connexion
            </th>
            <th className="text-left px-4 py-3 text-[10.5px] font-semibold text-text-dim uppercase tracking-label">
              Statut
            </th>
            <th className="px-6 py-3" />
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {users.map((user) => {
            const initials = getInitials(user.nom, user.prenom, user.email);
            const displayName = getDisplayName(user.nom, user.prenom, user.email);
            const isPending = !user.last_sign_in_at && user.invited_at;

            return (
              <tr
                key={user.id}
                className={cn(
                  "hover:bg-background/50 transition-colors",
                  !user.actif && "opacity-50"
                )}
              >
                {/* Utilisateur */}
                <td className="px-6 py-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        "w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-semibold",
                        user.actif
                          ? "bg-brand-light text-brand"
                          : "bg-gray-100 text-gray-400"
                      )}
                    >
                      {initials}
                    </div>
                    <div>
                      <div className="font-medium text-text-primary">
                        {displayName}
                      </div>
                      <div className="text-text-dim text-xs">{user.email}</div>
                    </div>
                  </div>
                </td>

                {/* Rôle */}
                <td className="px-4 py-3">
                  <span
                    className={cn(
                      "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold",
                      ROLE_COLORS[user.role] ?? "bg-gray-100 text-gray-600"
                    )}
                  >
                    {ROLE_LABELS[user.role] ?? user.role}
                  </span>
                </td>

                {/* Magasins */}
                <td className="px-4 py-3">
                  {user.magasins.length === 0 ? (
                    <span className="text-text-dim">—</span>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {user.magasins.slice(0, 2).map((m) => (
                        <span
                          key={m.id}
                          className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold bg-gray-100 text-text-muted"
                        >
                          {m.nom}
                        </span>
                      ))}
                      {user.magasins.length > 2 && (
                        <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold bg-gray-100 text-text-muted">
                          +{user.magasins.length - 2}
                        </span>
                      )}
                    </div>
                  )}
                </td>

                {/* Dernière connexion */}
                <td className="px-4 py-3 text-text-muted">
                  {isPending ? (
                    <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold bg-signal-long-light text-warning">
                      Invitation envoyée
                    </span>
                  ) : (
                    <span className="text-xs">
                      {formatDateTime(user.last_sign_in_at)}
                    </span>
                  )}
                </td>

                {/* Statut */}
                <td className="px-4 py-3">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold",
                      user.actif
                        ? "bg-success-light text-success"
                        : "bg-gray-100 text-text-muted"
                    )}
                  >
                    <span
                      className={cn(
                        "w-1.5 h-1.5 rounded-full",
                        user.actif ? "bg-success" : "bg-text-dim"
                      )}
                    />
                    {user.actif ? "Actif" : "Inactif"}
                  </span>
                </td>

                {/* Actions */}
                <td className="px-6 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => onEdit(user)}
                      className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-background transition-colors"
                      title="Modifier"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleToggle(user)}
                      disabled={loadingId === user.id}
                      className={cn(
                        "p-1.5 rounded-lg transition-colors",
                        user.actif
                          ? "text-text-muted hover:text-danger hover:bg-red-50"
                          : "text-text-muted hover:text-success hover:bg-success-light"
                      )}
                      title={user.actif ? "Désactiver" : "Réactiver"}
                    >
                      {user.actif ? (
                        <PowerOff className="w-3.5 h-3.5" />
                      ) : (
                        <Power className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
