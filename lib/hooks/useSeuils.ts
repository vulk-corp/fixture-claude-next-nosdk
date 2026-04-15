"use client";

import { useState, useEffect } from "react";
import type { SeuilsConfig } from "@/lib/data/types";
import { DEFAULT_SEUILS } from "@/lib/data/types";

const LS_KEY = "superu_seuils";

/**
 * Lit les seuils depuis localStorage. Retourne DEFAULT_SEUILS en SSR
 * ou si rien n'est stocké. Se met à jour automatiquement quand les seuils
 * changent dans un autre onglet OU depuis la page Paramètres (via l'event 'storage'
 * pour les autres onglets, et un custom event 'superu-seuils-updated' pour le même onglet).
 */
export function useSeuils(): SeuilsConfig {
  const [seuils, setSeuils] = useState<SeuilsConfig>(DEFAULT_SEUILS);

  useEffect(() => {
    // Chargement initial
    const load = (): SeuilsConfig => {
      try {
        const raw = localStorage.getItem(LS_KEY);
        if (raw) return { ...DEFAULT_SEUILS, ...JSON.parse(raw) };
      } catch { /* ignore */ }
      return DEFAULT_SEUILS;
    };
    setSeuils(load());

    // Ré-écoute : changement depuis un autre onglet
    const onStorage = (e: StorageEvent) => {
      if (e.key === LS_KEY) setSeuils(load());
    };
    // Ré-écoute : changement depuis la page Paramètres (même onglet)
    const onCustom = () => setSeuils(load());

    window.addEventListener("storage", onStorage);
    window.addEventListener("superu-seuils-updated", onCustom);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("superu-seuils-updated", onCustom);
    };
  }, []);

  return seuils;
}

/** Sauvegarde les seuils et broadcast à toutes les vues ouvertes */
export function saveSeuils(s: SeuilsConfig) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(s));
    window.dispatchEvent(new CustomEvent("superu-seuils-updated"));
  } catch { /* ignore */ }
}
