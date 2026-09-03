import DashboardClient from "./dashboard-client";
import Script from "next/script";

// Kept in sync with next.config.ts's basePath so the vendored script resolves
// correctly both at the domain root and on a GitHub Pages project sub-path.
const basePath = process.env.NEXT_BASE_PATH ?? "";

export default function Home() {
  return (
    <>
      <Script
        src={`${basePath}/vendor/xlsx.full.min.js`}
        strategy="afterInteractive"
      />
      <DashboardClient />
    </>
  );
}
