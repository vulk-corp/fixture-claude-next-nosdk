"use client";

import { useState } from "react";
import { inviteUser } from "@/app/actions/users";
import type { Magasin, UserWithMagasins, Role } from "@/lib/types/database";
import { cn } from "@/lib/utils";
import Modal from "@/components/ui/Modal";

interface InviteModalProps {
  magasins: Pick<Magasin, "id" | "nom">[];
  onClose: () => void;
  onSuccess: (user: UserWithMagasins) => void;
}

export default function InviteModal({
  magasins,
  onClose,
  onSuccess,
}: InviteModalProps) {
  const [email, setEmail] = useState("");
  const [nom, setNom] = useState("");
  const [prenom, setPrenom] = useState("");
  const [role, setRole] = useState<Role>("directeur");
  const [selectedMagasins, setSelectedMagasins] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleMagasin(id: string) {
    setSelectedMagasins((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const result = await inviteUser({
        email,
        nom,
        prenom,
        role,
        magasinIds: selectedMagasins,
      });

      if (result.error) throw new Error(result.error);
      if (!result.user) throw new Error("Utilisateur non cree");

      const newUser: UserWithMagasins = {
        ...result.user,
        email,
        nom: nom || null,
        prenom: prenom || null,
        role,
        actif: true,
        created_at: new Date().toISOString(),
        last_sign_in_at: null,
        invited_at: new Date().toISOString(),
        magasins: magasins.filter((m) => selectedMagasins.includes(m.id)),
      };

      onSuccess(newUser);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Une erreur est survenue";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal title="Inviter un utilisateur" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Email */}
        <div>
          <label className="block text-sm font-medium text-text-primary mb-1.5">
            Email <span className="text-danger">*</span>
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background
                       focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent"
            placeholder="directeur@superU.fr"
          />
        </div>

        {/* Prenom + Nom */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-text-primary mb-1.5">Prenom</label>
            <input
              type="text"
              value={prenom}
              onChange={(e) => setPrenom(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background
                         focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent"
              placeholder="Jean"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-text-primary mb-1.5">Nom</label>
            <input
              type="text"
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background
                         focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent"
              placeholder="Dupont"
            />
          </div>
        </div>

        {/* Role */}
        <div>
          <label className="block text-sm font-medium text-text-primary mb-1.5">Role</label>
          <div className="grid grid-cols-2 gap-2">
            {(["directeur", "admin"] as Role[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={cn(
                  "px-3 py-2 text-sm rounded-lg border transition-colors text-left",
                  role === r
                    ? "border-brand bg-brand-light text-brand-dark font-medium"
                    : "border-border bg-background text-text-muted hover:border-brand/50"
                )}
              >
                <div className="font-medium">{r === "admin" ? "Admin" : "Directeur"}</div>
                <div className="text-xs mt-0.5 opacity-70">
                  {r === "admin" ? "Acces complet" : "Acces magasins affectes"}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Magasins */}
        <div>
          <label className="block text-sm font-medium text-text-primary mb-1.5">
            Magasins affectes
            <span className="text-text-dim font-normal ml-1">(optionnel)</span>
          </label>
          <div className="max-h-36 overflow-y-auto border border-border rounded-lg divide-y divide-border">
            {magasins.map((m) => (
              <label
                key={m.id}
                className="flex items-center gap-2.5 px-3 py-2 hover:bg-background cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selectedMagasins.includes(m.id)}
                  onChange={() => toggleMagasin(m.id)}
                  className="rounded border-border text-brand focus:ring-brand"
                />
                <span className="text-sm text-text-primary">{m.nom}</span>
              </label>
            ))}
          </div>
        </div>

        {error && (
          <div className="text-sm text-danger bg-danger-light border border-danger/25 rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2 px-4 text-sm font-medium text-text-muted bg-background
                       border border-border rounded-lg hover:bg-border/50 transition-colors"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex-1 py-2 px-4 text-sm font-medium text-white bg-brand rounded-lg
                       transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {loading ? "Envoi..." : "Envoyer l'invitation"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
