-- =====================================================================
-- Migration 003 — Ajout colonne service_station_service
--
-- Ajoute le service "Station service" à la table magasins,
-- au même titre que service_drive, service_livraison, etc.
-- =====================================================================

ALTER TABLE public.magasins
  ADD COLUMN IF NOT EXISTS service_station_service boolean NOT NULL DEFAULT false;
