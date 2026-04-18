"use client";

import { useState, useEffect } from "react";
import type { SeuilsConfig } from "@/lib/data/types";
import { DEFAULT_SEUILS } from "@/lib/data/types";
import {
  getSeuils as getSeuilsFromDB,
  saveSeuils as saveSeuilsToDB,
} from "@/app/actions/seuils";

const LS_KEY = "superu_seuils";

// ─── Helpers cache localStorage ───────────────────────────────────────────────

/** Lit le cache localStorage (synchrone, 0 latence réseau). */
function readCache(): SeuilsConfig {
  if (typeof window === "undefined") return DEFAULT_SEUILS;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return { ...DEFAULT_SEUILS, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return DEFAULT_SEUILS;
}

/** Écrit dans le cache localStorage et broadcast dans l'onglet courant. */
function writeCache(s: SeuilsConfig): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(s));
    window.dispatchEvent(new CustomEvent("superu-seuils-updated"));
  } catch { /* ignore */ }
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

/**
 * Fournit les seuils de détection avec Supabase comme source de vérité.
 *
 * Stratégie :
 *   1. Démarre immédiatement avec DEFAULT_SEUILS (SSR-safe, pas de hydration mismatch).
 *   2. Après montage : applique le cache localStorage (0 latence, évite le flash).
 *   3. Puis : récupère depuis Supabase et met à jour le state React uniquement.
 *      ⚠️  On N'écrase PAS localStorage depuis Supabase : le cache est géré
 *      exclusivement par saveSeuils() pour éviter la race condition suivante :
 *      getSeuils() retourne DEFAULT (auth expirée, RLS, réseau…) → writeCache(DEFAULT)
 *      → écrase les seuils personnalisés → réinitialisation silencieuse.
 *   4. Se re-synchronise si les seuils changent dans un autre onglet
 *      ou depuis la page Paramètres (via `saveSeuils`).
 */
export function useSeuils(): SeuilsConfig {
  const [seuils, setSeuils] = useState<SeuilsConfig>(DEFAULT_SEUILS);

  useEffect(() => {
    // Étape 2 : cache localStorage (synchrone, immédiat)
    setSeuils(readCache());

    // Étape 3 : synchronisation depuis Supabase (state React uniquement, pas localStorage)
    getSeuilsFromDB()
      .then((remote) => {
        setSeuils(remote);
      })
      .catch(() => {
        // Supabase inaccessible : on reste sur le cache localStorage
      });

    // Ré-écoute : changement depuis un autre onglet
    const onStorage = (e: StorageEvent) => {
      if (e.key === LS_KEY) setSeuils(readCache());
    };
    // Ré-écoute : changement depuis la page Paramètres (même onglet)
    const onCustom = () => setSeuils(readCache());

    window.addEventListener("storage", onStorage);
    window.addEventListener("superu-seuils-updated", onCustom);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("superu-seuils-updated", onCustom);
    };
  }, []);

  return seuils;
}

// ─── Persistance ──────────────────────────────────────────────────────────────

/**
 * Sauvegarde les seuils en deux temps :
 *   1. Immédiatement dans localStorage + broadcast (UX optimiste, aucune latence).
 *   2. En fond via Server Action → Supabase (source de vérité).
 *
 * Retourne `void` pour rester compatible avec les appelants existants
 * qui n'awaite pas le résultat (page Paramètres, auto-save debounced).
 * Les erreurs Supabase sont loggées en console sans bloquer l'UI.
 */
export function saveSeuils(s: SeuilsConfig): void {
  // 1. Mise à jour locale optimiste
  writeCache(s);

  // 2. Persistance Supabase en fond
  saveSeuilsToDB(s).then(({ error }) => {
    if (error) {
      console.error("[saveSeuils] Supabase:", error);
    }
  });
}
