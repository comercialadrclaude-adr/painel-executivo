import type { Metadata, Viewport } from "next";
import "./globals.css";

// Kept in sync with next.config.ts's basePath (see app/page.tsx) so the icon
// resolves correctly on a GitHub Pages project sub-path.
const basePath = process.env.NEXT_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: "Painel Executivo Interior Lagos",
  description:
    "Venda, implantação, termos, faturamento e produtividade VCG em uma única visão executiva.",
  icons: {
    icon: `${basePath}/favicon.svg`,
    shortcut: `${basePath}/favicon.svg`,
  },
  // Permite instalar o painel como aplicativo no Chrome/Edge (abre também sem internet; public/sw.js).
  manifest: `${basePath}/manifest.webmanifest`,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body className="antialiased">{children}</body>
    </html>
  );
}
