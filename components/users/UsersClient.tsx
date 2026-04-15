"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import type { UserWithMagasins, Magasin } from "@/lib/types/database";
import UserTable from "./UserTable";
import InviteModal from "./InviteModal";
import EditUserModal from "./EditUserModal";

interface UsersClientProps {
  initialUsers: UserWithMagasins[];
  magasins: Pick<Magasin, "id" | "nom">[];
}

export default function UsersClient({ initialUsers, magasins }: UsersClientProps) {
  const [users, setUsers] = useState<UserWithMagasins[]>(initialUsers);
  const [showInvite, setShowInvite] = useState(false);
  const [editingUser, setEditingUser] = useState<UserWithMagasins | null>(null);

  function handleUserInvited(newUser: UserWithMagasins) {
    setUsers((prev) => [newUser, ...prev]);
    setShowInvite(false);
  }

  function handleUserUpdated(updatedUser: UserWithMagasins) {
    setUsers((prev) =>
      prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
    );
    setEditingUser(null);
  }

  function handleUserToggled(userId: string, actif: boolean) {
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, actif } : u))
    );
  }

  return (
    <>
      {/* Header avec compteur + bouton inviter */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="text-sm text-text-muted">
            {users.filter((u) => u.actif).length} utilisateur
            {users.filter((u) => u.actif).length > 1 ? "s" : ""} actif
            {users.filter((u) => u.actif).length > 1 ? "s" : ""}
          </span>
          {users.filter((u) => !u.actif).length > 0 && (
            <span className="text-sm text-text-dim">
              · {users.filter((u) => !u.actif).length} inactif
              {users.filter((u) => !u.actif).length > 1 ? "s" : ""}
            </span>
          )}
        </div>

        <button
          onClick={() => setShowInvite(true)}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-brand
                     rounded-lg transition-opacity hover:opacity-90"
        >
          <UserPlus className="w-4 h-4" />
          Inviter un utilisateur
        </button>
      </div>

      {/* Table */}
      <UserTable
        users={users}
        onEdit={setEditingUser}
        onToggle={handleUserToggled}
      />

      {/* Modal invitation */}
      {showInvite && (
        <InviteModal
          magasins={magasins}
          onClose={() => setShowInvite(false)}
          onSuccess={handleUserInvited}
        />
      )}

      {/* Modal édition */}
      {editingUser && (
        <EditUserModal
          user={editingUser}
          magasins={magasins}
          onClose={() => setEditingUser(null)}
          onSuccess={handleUserUpdated}
        />
      )}
    </>
  );
}
