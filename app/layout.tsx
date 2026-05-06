import './bworlds-init';
import type { Metadata } from "next";
import { Toaster } from "sonner";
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
        {children}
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
