// Rode com o Node do pacote e informe a pasta app. Não usa perfis, contas ou mídia.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as pausa } from "node:timers/promises";
import { pathToFileURL } from "node:url";

if (!process.argv[2]) throw Error("Informe a pasta app do estágio de teste.");
const raiz = resolve(process.argv[2]);
const express = createRequire(join(raiz, "package.json"))("express");
const carregar = nome => import(pathToFileURL(join(raiz, "server", nome + ".js")));
const { criarApiRouter } = await carregar("api");
const { rodarCli } = await carregar("ia/rodar");
const pastaDados = mkdtempSync(join(tmpdir(), "fa-pedido-longo-"));
const inicio = performance.now();
const duracao = process.argv.includes("--rapido") ? 3_000 : 605_000;
let chamadas = 0;
const router = criarApiRouter({}, {
  pastaDados, pacote: { portatil: true, contas: join(pastaDados, "contas") },
  async rodarIa({ sinal, aoEvento }) {
    chamadas++;
    const resposta = await rodarCli({
      cmd: process.execPath, args: ["-e", `setTimeout(() => console.log(JSON.stringify({ tipo: "fim", texto: "teste finalizado" })), ` + duracao + ")"],
      traduzir: evento => evento, sinal, aoEvento, entrada: "", cwd: pastaDados,
    });
    return { ...resposta, ia: "teste" };
  },
});
const server = express().use("/api", router).listen(0, "127.0.0.1");
try {
  await once(server, "listening");
  const chat = "http://127.0.0.1:" + server.address().port + "/api/studio/chat";
  const estado = async () => (await fetch(chat)).json();
  const fluxo = async () => {
    const s = await fetch(chat + "/eventos");
    assert.equal(s.status, 200);
    return s.body;
  };
  const antes = await fluxo();
  const pedido = await fetch(chat, { method: "POST", body: JSON.stringify({ texto: "Teste de reconexão" }),
    headers: { "Content-Type": "application/json" } });
  assert.equal(pedido.status, 202);
  const id = (await estado()).turno.id;
  await antes.cancel();
  await pausa(500);
  const depois = await fluxo();
  assert.equal((await estado()).turno.id, id);
  console.log("Reconectado ao mesmo turno. Espera real de", duracao / 1000, "s.");
  await pausa(duracao - 2100);
  assert.equal((await estado()).turno.id, id);
  assert.equal(chamadas, 1);
  let resultado;
  for (let i = 0; i < 80; i++) {
    resultado = await estado();
    if (!resultado.turno) break;
    await pausa(250);
  }
  await depois.cancel();
  assert.equal(resultado.turno, null);
  assert.equal(resultado.mensagens.at(-1).texto, "teste finalizado");
  assert.equal(chamadas, 1);
  assert.ok(performance.now() - inicio >= duracao);
  console.log("Uma única chamada, resposta recebida após", Math.round(performance.now() - inicio), "ms.");
} finally {
  server.close();
  server.closeAllConnections();
  await router.fechar();
  rmSync(pastaDados, { recursive: true, force: true });
}
