import { init } from '@bworlds/launchkit';
init({ buildSlug: 'zyouane-8a76' });
import type { Metadata } from "next";
import { Toaster } from "sonner";
import { PostHogProvider } from "@/components/posthog-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Zyouane",
  description: "Zyouane — Pilotage du chiffre d'affaires",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr">
      <body>
        {/* PostHogProvider wrap toute l'app pour que usePostHog() soit
            disponible partout (analytics, error tracking, future feature
            flags). L'init est lazy : si NEXT_PUBLIC_POSTHOG_KEY est absent,
            le provider no-op silencieusement (utile en dev). */}
        <PostHogProvider>{children}</PostHogProvider>
        {/* Toast global (sonner) — utilisé par SidePanel / AutresUSidePanel
            pour confirmer les clôtures de suivi. Position bas-droite. */}
        <Toaster
          position="bottom-right"
          richColors
          closeButton
          toastOptions={{
            style: { fontFamily: "var(--font-sans, inherit)" },
          }}
        />
      </body>
    </html>
  );
}
