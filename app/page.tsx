import DashboardClient from "./dashboard-client";
import Script from "next/script";

// Kept in sync with next.config.ts's basePath so the vendored script resolves
// correctly both at the domain root and on a GitHub Pages project sub-path.
const basePath = process.env.NEXT_BASE_PATH ?? "";
const APP_BUILD = "2026-10-21-outros-canais-na-tabela-legendas-e-termos-que-nao-faturam";

export default function Home() {
  return (
    <>
      <Script id="dashboard-cache-reset" strategy="beforeInteractive">
        {`
          (() => {
            const version = "${APP_BUILD}";
            try {
              if ("caches" in window) {
                caches.keys().then((keys) =>
                  Promise.all(keys.map((key) => caches.delete(key)))
                );
              }
              if ("serviceWorker" in navigator) {
                navigator.serviceWorker.getRegistrations().then((items) =>
                  Promise.all(items.map((item) => item.unregister()))
                );
              }
              const key = "painel-executivo:app-build";
              const url = new URL(window.location.href);
              if (
                sessionStorage.getItem(key) !== version &&
                url.searchParams.get("_appv") !== version
              ) {
                sessionStorage.setItem(key, version);
                url.searchParams.set("_appv", version);
                window.location.replace(url.toString());
              }
            } catch {
              // A aplicação continua abrindo mesmo em navegadores que
              // restrinjam alguma das APIs de armazenamento.
            }
          })();
        `}
      </Script>
      <Script
        src={`${basePath}/vendor/xlsx.full.min.js`}
        strategy="afterInteractive"
      />
      <DashboardClient />
    </>
  );
}
