"use client";

import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import type { MagasinFull, Appartenance, Format } from "@/lib/data/magasins-mock";
import { MOCK_DIRECTEURS } from "@/lib/data/magasins-mock";
import { cn } from "@/lib/utils";
import { updateMagasinNomUperf } from "@/app/actions/magasins";
import MagasinsTable from "./MagasinsTable";
import MagasinQuickAddModal from "./MagasinQuickAddModal";
import MagasinDrawer from "./MagasinDrawer";

interface Props {
  initialMagasins: MagasinFull[];
}

type Filter = "tous" | "groupement" | "reseau" | "archives";

export default function MagasinsClient({ initialMagasins }: Props) {
  const [magasins, setMagasins] = useState<MagasinFull[]>(initialMagasins);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("tous");
  const [showAdd, setShowAdd] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return magasins.filter((m) => {
      // Filtre actif / archivé
      if (filter === "archives" && !m.archived) return false;
      if (filter !== "archives" && m.archived) return false;
      if (filter === "groupement" && m.appartenance !== "groupement") return false;
      if (filter === "reseau" && m.appartenance !== "reseau") return false;

      // Recherche
      if (q) {
        const hay = `${m.nom} ${m.ville} ${m.code ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [magasins, search, filter]);

  const selected = magasins.find((m) => m.id === selectedId) ?? null;

  // ─── Handlers ───────────────────────────────────
  function handleAdd(partial: {
    nom: string;
    ville: string;
    appartenance: Appartenance;
    format: Format;
    directeur?: string;
  }) {
    const id =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `mag-${Date.now()}`;
    const newMag: MagasinFull = {
      id,
      nom: partial.nom,
      ville: partial.ville,
      appartenance: partial.appartenance,
      format: partial.format,
      enseigne: "cooperative-u",
      services: { drive: false, livraison: false, traiteur: false, location: false, stationService: false },
      directeurs: partial.directeur ? [partial.directeur] : [],
      notes: [],
      dataStatus: "none",
      archived: false,
      updatedAt: new Date().toISOString(),
    };
    setMagasins((prev) => [newMag, ...prev]);
    setShowAdd(false);
    setSelectedId(id); // ouvre directement le drawer pour compléter
  }

  function handleUpdate(updated: MagasinFull) {
    // Détection : nom_uperf a-t-il changé ?
    // Si oui → persister en BDD via la server action (optimistic UI :
    // on met à jour le state immédiatement et on revert en cas d'erreur).
    const previous = magasins.find((m) => m.id === updated.id);
    if (previous && previous.nomUperf !== updated.nomUperf) {
      void updateMagasinNomUperf(updated.nom, updated.nomUperf ?? null).then((res) => {
        if (res.error) {
          alert(`Impossible d'enregistrer le nom UPERF : ${res.error}`);
          // Revert local si la BDD a refusé l'écriture
          setMagasins((prev) =>
            prev.map((m) =>
              m.id === updated.id ? { ...m, nomUperf: previous.nomUperf } : m,
            ),
          );
        }
      });
    }

    setMagasins((prev) =>
      prev.map((m) => (m.id === updated.id ? { ...updated, updatedAt: new Date().toISOString() } : m)),
    );
  }

  function handleArchive(id: string) {
    setMagasins((prev) =>
      prev.map((m) =>
        m.id === id ? { ...m, archived: !m.archived, updatedAt: new Date().toISOString() } : m,
      ),
    );
  }

  return (
    <>
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-[15px] h-[15px] text-text-dim" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un magasin, une ville…"
            className="w-full pl-8 pr-3 py-2 text-sm bg-surface border border-border rounded-lg outline-none
                       focus:border-brand focus:ring-[3px] focus:ring-brand/10 transition"
          />
        </div>

        <div className="flex items-center gap-3">
          <FilterTabs value={filter} onChange={setFilter} />
          <button
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-brand
                       rounded-lg hover:opacity-90 transition"
          >
            <Plus className="w-4 h-4" />
            Ajouter un magasin
          </button>
        </div>
      </div>

      {/* Table */}
      <MagasinsTable
        magasins={filtered}
        selectedId={selectedId}
        onRowClick={(id) => setSelectedId(id)}
      />

      {/* Modal ajout rapide */}
      {showAdd && (
        <MagasinQuickAddModal
          directeurs={MOCK_DIRECTEURS}
          onClose={() => setShowAdd(false)}
          onSubmit={handleAdd}
        />
      )}

      {/* Drawer détail */}
      {selected && (
        <MagasinDrawer
          magasin={selected}
          directeurs={MOCK_DIRECTEURS}
          onClose={() => setSelectedId(null)}
          onUpdate={handleUpdate}
          onArchive={() => handleArchive(selected.id)}
        />
      )}
    </>
  );
}

// ─── Filter tabs ────────────────────────────────────────────────
function FilterTabs({
  value,
  onChange,
}: {
  value: Filter;
  onChange: (v: Filter) => void;
}) {
  const OPTIONS: { key: Filter; label: string }[] = [
    { key: "tous", label: "Tous" },
    { key: "groupement", label: "Mon groupement" },
    { key: "reseau", label: "Réseau" },
    { key: "archives", label: "Archivés" },
  ];
  return (
    <div className="flex items-center gap-1 bg-surface border border-border rounded-lg p-[3px]">
      {OPTIONS.map((o) => (
        <button
          key={o.key}
          onClick={() => onChange(o.key)}
          className={cn(
            "px-3 py-[5px] rounded-md text-[12.5px] transition",
            value === o.key
              ? "bg-background text-text-primary font-medium"
              : "text-text-muted hover:text-text-primary",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
