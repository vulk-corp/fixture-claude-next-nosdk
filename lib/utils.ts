import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: string | null) {
  if (!date) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(date));
}

export function formatDateTime(date: string | null) {
  if (!date) return "Jamais connecté";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

export function getInitials(nom: string | null, prenom: string | null, email: string) {
  if (prenom && nom) {
    return `${prenom[0]}${nom[0]}`.toUpperCase();
  }
  return email.substring(0, 2).toUpperCase();
}

export function getDisplayName(nom: string | null, prenom: string | null, email: string) {
  if (prenom || nom) {
    return [prenom, nom].filter(Boolean).join(" ");
  }
  return email;
}
