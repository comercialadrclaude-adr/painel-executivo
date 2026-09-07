import type { NextConfig } from "next";

// The dashboard is 100% client-side (it reads local spreadsheets through the
// File System Access API), so it ships as a static export that runs on any
// static host — GitHub Pages, Vercel, Netlify, Cloudflare Pages, or a plain
// file server. No Node.js server is required in production.
//
// GitHub Pages serves a project site from a `/<repo-name>` sub-path. Set
// NEXT_BASE_PATH only for that build (see .github/workflows/deploy-pages.yml).
// Leave it unset for local development and for hosts that serve from the
// domain root.
const basePath = (process.env.NEXT_BASE_PATH ?? "").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  allowedDevOrigins: ["terminal.local"],
  output: "export",
  images: { unoptimized: true },
  ...(basePath ? { basePath } : {}),
};

export default nextConfig;
