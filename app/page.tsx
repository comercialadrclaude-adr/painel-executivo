import DashboardClient from "./dashboard-client";
import Script from "next/script";

// Kept in sync with next.config.ts's basePath so the vendored script resolves
// correctly both at the domain root and on a GitHub Pages project sub-path.
const basePath = process.env.NEXT_BASE_PATH ?? "";
const APP_BUILD = "2026-12-31-ligacao-potencial-nao-e-implantada";

export default function Home() {
  return (
    <>
      {/* Toda abertura apaga caches e service workers antigos do navegador, para ninguém ficar preso numa
          versão velha. A única exceção é a cópia do painel offline (public/sw.js, caches "painel-offline-"),
          que só é usada sem internet: com internet o sw.js busca tudo na rede (30/10/2026). */}
      <Script id="dashboard-cache-reset" strategy="beforeInteractive">
        {`
          (() => {
            const version = "${APP_BUILD}";
            try {
              const offlineWorker = "${basePath}/sw.js";
              // No GitHub Pages o endereço é dividido com os outros painéis: ali só mexe no que é deste.
              const ownOrigin = ${basePath === ""};
              const ownScope = window.location.origin + "${basePath}/";
              if (ownOrigin && "caches" in window) {
                caches.keys().then((keys) =>
                  Promise.all(
                    keys
                      .filter((key) => !key.startsWith("painel-offline-"))
                      .map((key) => caches.delete(key))
                  )
                );
              }
              if ("serviceWorker" in navigator) {
                navigator.serviceWorker
                  .getRegistrations()
                  .then((items) =>
                    Promise.all(
                      items
                        .filter((item) => {
                          if (!ownOrigin && !item.scope.startsWith(ownScope)) return false;
                          const worker = item.active || item.waiting || item.installing;
                          return !worker || new URL(worker.scriptURL).pathname !== offlineWorker;
                        })
                        .map((item) => item.unregister())
                    )
                  )
                  .then(() =>
                    navigator.serviceWorker.register(offlineWorker, { scope: "${basePath}/" })
                  )
                  .catch(() => {});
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
