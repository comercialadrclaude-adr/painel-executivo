import { DurableObject } from "cloudflare:workers";

const UPDATE_KEY = "latest";

function json(value, init = {}) {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(value), { ...init, headers });
}

function cleanEmail(value) {
  const email = String(value ?? "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? email.slice(0, 254)
    : "Usuário não identificado";
}

// Precisa estender DurableObject: o worker chama object.latest() e
// object.publish() como métodos (RPC), e o runtime só aceita RPC numa classe
// declarada assim. Sem isso toda chamada a /api/dashboard-update morria em
// "The receiving Durable Object does not support RPC" — o HTML continuava
// servindo normal, então o erro não aparecia na tela, só no contador de
// exceções do Worker. A classe base já expõe this.ctx e this.env, por isso o
// construtor próprio sai.
export class DashboardUpdate extends DurableObject {
  async latest() {
    return (await this.ctx.storage.get(UPDATE_KEY)) ?? null;
  }

  async publish(update) {
    await this.ctx.storage.put(UPDATE_KEY, update);
    return update;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/dashboard-update") {
      const object = env.DASHBOARD_UPDATES.getByName("painel-executivo");

      if (request.method === "GET") {
        const latest = await object.latest();
        const accessEmail =
          request.headers.get("Cf-Access-Jwt-Assertion")
            ? request.headers.get("Cf-Access-Authenticated-User-Email")
            : null;
        return json({
          latest,
          viewerEmail: accessEmail ? cleanEmail(accessEmail) : null,
        });
      }

      if (request.method === "POST") {
        let body = {};
        try {
          body = await request.json();
        } catch {
          return json({ error: "Corpo inválido." }, { status: 400 });
        }
        const accessEmail =
          request.headers.get("Cf-Access-Jwt-Assertion")
            ? request.headers.get("Cf-Access-Authenticated-User-Email")
            : null;
        const update = {
          revision: crypto.randomUUID(),
          updatedAt: new Date().toISOString(),
          updatedBy: cleanEmail(accessEmail || body.email),
        };
        await object.publish(update);
        return json({ latest: update }, { status: 201 });
      }

      return json({ error: "Método não permitido." }, { status: 405 });
    }

    const asset = await env.ASSETS.fetch(request);
    const contentType = asset.headers.get("content-type") ?? "";
    if (!contentType.includes("text/html")) return asset;

    // O HTML nunca deve ficar preso no cache do navegador. Os arquivos
    // JavaScript e CSS gerados pelo Next têm nomes versionados e continuam
    // podendo usar o cache normalmente.
    const headers = new Headers(asset.headers);
    headers.set("cache-control", "no-store, no-cache, must-revalidate, max-age=0");
    headers.set("pragma", "no-cache");
    headers.set("expires", "0");
    return new Response(asset.body, {
      status: asset.status,
      statusText: asset.statusText,
      headers,
    });
  },
};
