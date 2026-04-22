"use client";

// ============================================================
// useSuiviPanel — hook partagé par SidePanel.tsx + AutresUSidePanel.tsx
// ============================================================
// Gère l'intégralité de l'état BDD visible dans les 2 panneaux :
//   - statut, origine, responsable (fetch initial via getSuivi)
//   - activité (fetch initial via listSuiviActivite)
//   - magasinUsers (fetch initial via listMagasinUsers)
//
// Mutations :
//   - setStatut, setOrigine, setResponsable, addComment, resolve(summary)
//
// Chaque mutation fait du optimistic + rollback en cas d'erreur,
// avec protection contre les rapid-clicks (si pending, on refuse).
// Les erreurs sont transformées via humanizeSuiviError() et affichées
// via sonner (toast).
//
// Note architecturale : ce hook est intentionnellement lourd pour éviter
// la duplication de logique entre les 2 SidePanels. Les Views parents
// (TendancesView / AutresUView) gèrent leur propre toggleSuivi séparément
// (à factoriser plus tard une fois ce hook stabilisé).
// ============================================================

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  getSuivi,
  listSuiviActivite,
  listMagasinUsers,
  updateSuiviStatut,
  updateSuiviOrigine,
  updateSuiviResponsable,
  addSuiviComment,
} from "@/app/actions/suivi";
import { humanizeSuiviError } from "@/lib/data/suivi-errors";
import type {
  SuiviStatut,
  SuiviOrigine,
  SuiviActiviteRow,
} from "@/lib/types/database";
import type { SuiviDetail, MagasinUser } from "@/lib/types/suivi-panel";

// ─── Types exposés par le hook ────────────────────────────────────────────────

export type SuiviPanelState = {
  loading: boolean;
  pending: boolean;
  detail: SuiviDetail | null;
  activity: SuiviActiviteRow[];
  magasinUsers: MagasinUser[];
};

export interface UseSuiviPanelResult extends SuiviPanelState {
  setStatut: (next: SuiviStatut) => Promise<void>;
  setOrigine: (next: SuiviOrigine | null) => Promise<void>;
  setResponsable: (userId: string | null) => Promise<void>;
  resolve: (summary: string) => Promise<void>;
  addComment: (content: string) => Promise<void>;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useSuiviPanel(
  suiviId: string | null,
  magasinId: string | null,
): UseSuiviPanelResult {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [loading, setLoading]       = useState(false);
  const [pending, setPending]       = useState(false);
  const [detail, setDetail]         = useState<SuiviDetail | null>(null);
  const [activity, setActivity]     = useState<SuiviActiviteRow[]>([]);
  const [magasinUsers, setMagasinUsers] = useState<MagasinUser[]>([]);

  // Protection contre les races : si l'utilisateur change de suivi
  // pendant un fetch, on ignore la réponse du fetch précédent.
  const fetchIdRef = useRef(0);

  // ─── Fetch initial au mount / quand suiviId change ───────────────────────
  useEffect(() => {
    // Cas 1 : pas de suivi (user a cliqué sur une alerte non-suivie)
    // → reset total, pas de fetch.
    if (!suiviId) {
      setDetail(null);
      setActivity([]);
      setMagasinUsers([]);
      setLoading(false);
      return;
    }

    const currentFetchId = ++fetchIdRef.current;
    setLoading(true);

    (async () => {
      try {
        const [detailRes, activityRes] = await Promise.all([
          getSuivi(suiviId),
          listSuiviActivite(suiviId),
        ]);

        // Si un autre fetch a démarré entre-temps, on ignore
        if (currentFetchId !== fetchIdRef.current) return;

        if ("error" in detailRes) {
          toast.error(humanizeSuiviError(detailRes.error, "statut"));
          setDetail(null);
        } else {
          setDetail(detailRes.data);
          // Fetch magasin users en parallèle (on a besoin du magasin_id du suivi)
          const mid = magasinId ?? detailRes.data.magasin_id;
          if (mid) {
            const usersRes = await listMagasinUsers(mid);
            if (currentFetchId === fetchIdRef.current && "data" in usersRes) {
              setMagasinUsers(usersRes.data);
            }
          }
        }

        if ("error" in activityRes) {
          // Activité pas critique : on log mais on ne bloque pas le panneau
          console.error("[useSuiviPanel] listSuiviActivite:", activityRes.error);
          setActivity([]);
        } else {
          setActivity(activityRes.data);
        }
      } finally {
        if (currentFetchId === fetchIdRef.current) {
          setLoading(false);
        }
      }
    })();
  }, [suiviId, magasinId]);

  // ─── Mutations — pattern optimistic + rollback ───────────────────────────

  const setStatut = useCallback(
    async (next: SuiviStatut) => {
      if (!suiviId || !detail || pending) return;
      // Résolu exige un resolved_summary → on passe par resolve() depuis le UI.
      // Ici on ne gère que les transitions vers en_attente / en_cours / ignore.
      if (next === "resolu") {
        console.warn("[useSuiviPanel] setStatut('resolu') ignoré — utiliser resolve(summary)");
        return;
      }
      const previous = detail.statut;
      setDetail({ ...detail, statut: next });
      setPending(true);
      try {
        const res = await updateSuiviStatut({ suiviId, statut: next });
        if ("error" in res) {
          setDetail((d) => (d ? { ...d, statut: previous } : d));
          toast.error(humanizeSuiviError(res.error, "statut"));
          return;
        }
        if (next === "ignore") {
          toast.success("Suivi ignoré");
        }
        // router.refresh pour que la liste parent (Views) se mette à jour
        startTransition(() => router.refresh());
      } finally {
        setPending(false);
      }
    },
    [suiviId, detail, pending, router],
  );

  const resolve = useCallback(
    async (summary: string) => {
      if (!suiviId || !detail || pending) return;
      const trimmed = summary.trim();
      if (!trimmed) {
        toast.error("Une synthèse d'action est requise pour clôturer.");
        return;
      }
      const previous = detail.statut;
      setDetail({ ...detail, statut: "resolu", resolved_summary: trimmed });
      setPending(true);
      try {
        const res = await updateSuiviStatut({
          suiviId,
          statut: "resolu",
          resolvedSummary: trimmed,
        });
        if ("error" in res) {
          setDetail((d) => (d ? { ...d, statut: previous } : d));
          toast.error(humanizeSuiviError(res.error, "statut"));
          return;
        }
        toast.success("Suivi clôturé ✓");
        startTransition(() => router.refresh());
      } finally {
        setPending(false);
      }
    },
    [suiviId, detail, pending, router],
  );

  const setOrigine = useCallback(
    async (next: SuiviOrigine | null) => {
      if (!suiviId || !detail || pending) return;
      const previous = detail.origine;
      setDetail({ ...detail, origine: next });
      setPending(true);
      try {
        const res = await updateSuiviOrigine({ suiviId, origine: next });
        if ("error" in res) {
          setDetail((d) => (d ? { ...d, origine: previous } : d));
          toast.error(humanizeSuiviError(res.error, "origine"));
          return;
        }
      } finally {
        setPending(false);
      }
    },
    [suiviId, detail, pending],
  );

  const setResponsable = useCallback(
    async (userId: string | null) => {
      if (!suiviId || !detail || pending) return;
      const previous = detail.responsable;
      // Optimistic : construire l'objet responsable depuis magasinUsers si possible
      const nextUser = userId
        ? magasinUsers.find((u) => u.id === userId) ?? null
        : null;
      setDetail({
        ...detail,
        responsable: nextUser
          ? {
              id: nextUser.id,
              nom: nextUser.nom,
              prenom: nextUser.prenom,
              initiales: nextUser.initiales,
            }
          : null,
      });
      setPending(true);
      try {
        const res = await updateSuiviResponsable({ suiviId, responsableId: userId });
        if ("error" in res) {
          setDetail((d) => (d ? { ...d, responsable: previous } : d));
          toast.error(humanizeSuiviError(res.error, "responsable"));
          return;
        }
      } finally {
        setPending(false);
      }
    },
    [suiviId, detail, pending, magasinUsers],
  );

  const addComment = useCallback(
    async (content: string) => {
      if (!suiviId || pending) return;
      const trimmed = content.trim();
      if (!trimmed) return;
      setPending(true);
      try {
        const res = await addSuiviComment({ suiviId, content: trimmed });
        if ("error" in res) {
          toast.error(humanizeSuiviError(res.error, "commentaire"));
          return;
        }
        // Prepend optimiste côté UI : la liste est en ordre anti-chronologique
        // (le plus récent en haut), donc le nouveau commentaire s'insère en tête.
        setActivity((prev) => [res.data, ...prev]);
      } finally {
        setPending(false);
      }
    },
    [suiviId, pending],
  );

  return {
    loading,
    pending,
    detail,
    activity,
    magasinUsers,
    setStatut,
    setOrigine,
    setResponsable,
    resolve,
    addComment,
  };
}
