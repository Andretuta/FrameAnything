import express from "express";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { criarApiRouter } from "./api.js";

// Cada recurso é encerrado antes daquele que o sustenta. O último salvamento
// do roteador precisa acontecer enquanto o diretório temporário ainda existe.
const encerramentos = new WeakMap();
export function aoEncerrar(t, acao) {
  if (!encerramentos.has(t)) {
    const acoes = [];
    encerramentos.set(t, acoes);
    t.after(async () => {
      const falhas = [];
      for (const fechar of acoes.reverse()) {
        try { await fechar(); } catch (erro) { falhas.push(erro); }
      }
      if (falhas.length) throw new AggregateError(falhas, "Falha ao fechar os recursos de teste");
    });
  }
  encerramentos.get(t).push(acao);
}

export function pastaTemporaria(t) {
  const pasta = mkdtempSync(join(tmpdir(), "estudio-teste-"));
  aoEncerrar(t, () => rmSync(pasta, { recursive: true, force: true, maxRetries: 3 }));
  return pasta;
}

export async function servir(t, app) {
  const servidor = app.listen(0, "127.0.0.1");
  await once(servidor, "listening");
  const porta = servidor.address().port;
  aoEncerrar(t, () => {
    servidor.close();
    servidor.closeAllConnections();
  });
  return { servidor, porta, url: "http://127.0.0.1:" + porta };
}

export async function apiTeste(t, opcoes = {}) {
  const app = express();
  const router = criarApiRouter(opcoes.store ?? {}, { exemplos: true, ...opcoes });
  app.use("/api", router);
  const { url, servidor } = await servir(t, app);
  aoEncerrar(t, () => router.fechar?.());
  const api = (caminho, corpo, method = corpo === undefined ? "GET" : "POST", headers = {}) =>
    fetch(url + "/api/studio/" + caminho, {
      method, headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(corpo),
    });
  return { api, url, servidor, router };
}
