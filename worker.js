import { DurableObject } from "cloudflare:workers";

const UPDATE_KEY = "latest";
// Trocas das matrículas provisórias de venda (926...) pela matrícula real, compartilhadas por todos os
// navegadores (pedido do usuário, 21/10/2026: "Deve trocar em todos os painéis que forem acessados. Não só no
// meu"). Só o par de números e quem trocou: nenhuma linha de planilha, nenhum nome de cliente.
const MATRICULA_EDITS_KEY = "matricula-edits";
const MAX_MATRICULA_EDITS = 5000;
const REAL_MATRICULA = /^1\d{8}$/;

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

  async matriculaEdits() {
    return (await this.ctx.storage.get(MATRICULA_EDITS_KEY)) ?? {};
  }

  // Leitura e gravação na mesma chamada: o Durable Object atende uma de cada vez, então duas pessoas trocando
  // matrículas diferentes ao mesmo tempo não se atropelam. Devolve o mapa inteiro, ou null se estourou o limite.
  async setMatriculaEdit(original, edit) {
    const edits = (await this.ctx.storage.get(MATRICULA_EDITS_KEY)) ?? {};
    if (
      !Object.hasOwn(edits, original) &&
      Object.keys(edits).length >= MAX_MATRICULA_EDITS
    )
      return null;
    edits[original] = edit;
    await this.ctx.storage.put(MATRICULA_EDITS_KEY, edits);
    return edits;
  }

  async removeMatriculaEdit(original) {
    const edits = (await this.ctx.storage.get(MATRICULA_EDITS_KEY)) ?? {};
    delete edits[original];
    await this.ctx.storage.put(MATRICULA_EDITS_KEY, edits);
    return edits;
  }
}

function digitsOnly(value) {
  return String(value ?? "").replace(/\D/g, "");
}

// A provisória tem de ser um número que NÃO é matrícula real (6 a 20 dígitos, fora de 1 + 8 dígitos), e a troca
// tem de ser uma matrícula real. O servidor confere de novo o que a tela já confere.
function validMatriculaPair(original, real) {
  return (
    /^\d{6,20}$/.test(original) &&
    !REAL_MATRICULA.test(original) &&
    REAL_MATRICULA.test(real)
  );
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

    if (url.pathname === "/api/matriculas-editadas") {
      const object = env.DASHBOARD_UPDATES.getByName("painel-executivo");

      if (request.method === "GET") {
        return json({ edits: await object.matriculaEdits() });
      }

      if (request.method === "POST" || request.method === "DELETE") {
        let body = {};
        try {
          body = await request.json();
        } catch {
          return json({ error: "Corpo inválido." }, { status: 400 });
        }
        const original = digitsOnly(body.original);

        if (request.method === "DELETE") {
          if (!/^\d{6,20}$/.test(original))
            return json({ error: "Matrícula inválida." }, { status: 400 });
          return json({ edits: await object.removeMatriculaEdit(original) });
        }

        const real = digitsOnly(body.real);
        if (!validMatriculaPair(original, real))
          return json(
            {
              error:
                "A matrícula provisória não pode ser de 9 dígitos começando em 1, e a matrícula real tem de ter 9 dígitos começando em 1.",
            },
            { status: 400 },
          );
        const accessEmail =
          request.headers.get("Cf-Access-Jwt-Assertion")
            ? request.headers.get("Cf-Access-Authenticated-User-Email")
            : null;
        const edits = await object.setMatriculaEdit(original, {
          real,
          updatedAt: new Date().toISOString(),
          updatedBy: cleanEmail(accessEmail || body.email),
        });
        if (!edits)
          return json(
            { error: "Limite de trocas atingido." },
            { status: 409 },
          );
        return json({ edits }, { status: 201 });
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
