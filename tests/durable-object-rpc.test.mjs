import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

// O worker chama os métodos do Durable Object direto no stub
// (object.latest(), object.publish(update)) — isso é RPC, e o runtime só
// aceita RPC numa classe declarada com `extends DurableObject`. Sem isso a
// rota /api/dashboard-update respondia 500 em TODA chamada:
//
//   TypeError: The receiving Durable Object does not support RPC, because
//   its class was not declared with `extends DurableObject`.
//
// O que tornou isso difícil de ver: o HTML continuava servindo 200, então a
// tela abria normal e só o aviso de "alguém atualizou o dashboard" ficava
// mudo. O erro aparecia apenas no contador de exceções do Worker — 763 em
// 24 horas, 91% das invocações.
test("keeps the Durable Object declared for RPC, as the worker calls it", async () => {
  const worker = await readFile(`${root}/worker.js`, "utf8");

  const chamaPorRpc =
    /object\.latest\(\)/.test(worker) || /object\.publish\(/.test(worker);
  assert.ok(
    chamaPorRpc,
    "o worker deixou de chamar o Durable Object por RPC — reveja este teste",
  );

  assert.match(worker, /import \{ DurableObject \} from "cloudflare:workers";/);
  assert.match(worker, /export class DashboardUpdate extends DurableObject/);

  // A classe base já fornece this.ctx e this.env. Um construtor próprio que
  // não repasse os dois para super() devolve o mesmo erro por outro caminho.
  const corpo = worker.slice(worker.indexOf("export class DashboardUpdate"));
  const construtor = corpo.match(/constructor\s*\(([^)]*)\)\s*\{([^}]*)\}/);
  if (construtor) {
    assert.match(
      construtor[2],
      /super\(\s*ctx\s*,\s*env\s*\)/,
      "um construtor próprio precisa chamar super(ctx, env)",
    );
  }
});
