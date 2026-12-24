import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import { apiTeste, servir } from "./apoioTeste.js";
import { hostPermitido, lerOpcoes, soDestePc } from "./rede.js";
import { prepararPacote } from "./pacote.js";

test("lerOpcoes: só o próprio PC por padrão", () => {
  assert.deepEqual(lerOpcoes(["node", "server.js"], {}), { porta: 3000, host: "127.0.0.1", aberto: false, prod: false });
});
test("lerOpcoes: --port, --host e --prod", () => {
  assert.deepEqual(lerOpcoes(["node", "server.js", "--port", "3917", "--host", "0.0.0.0", "--prod"], {}),
    { porta: 3917, host: "0.0.0.0", aberto: true, prod: true });
});
test("lerOpcoes: aceita as variáveis e só considera local o endereço de loopback", () => {
  const o = lerOpcoes([], { NODE_ENV: "production", DEFAULT_APP_PORT: "4000" });
  assert.equal(o.prod, true);
  assert.equal(o.porta, 4000);
  for (const h of ["127.0.0.1", "localhost", "::1"]) assert.equal(lerOpcoes(["--host", h], {}).aberto, false);
  assert.equal(lerOpcoes(["--host", "192.168.0.3"], {}).aberto, true);
});
test("hostPermitido aceita só este PC na porta certa", () => {
  for (const h of ["127.0.0.1:3000", "localhost:3000", "[::1]:3000"]) assert.equal(hostPermitido(h, 3000), true);
  for (const h of ["evil.com", "192.168.0.5:3000", "localhost:9999", "localhost.evil.com:3000", undefined])
    assert.equal(hostPermitido(h, 3000), false);
});

for (const [caso, headers, aberto, status] of [
  ["Host externo", { Host: "evil.com" }, false, 403],
  ["Host local", {}, false, 200],
  ["Origin externo", { Origin: "http://evil.com" }, false, 403],
  ["Origin inválido", { Origin: "null" }, false, 403],
  ["Origin do próprio estúdio", { Origin: "http://127.0.0.1:3000" }, false, 200],
  ["Host externo com --host", { Host: "evil.com" }, true, 200],
]) {
  test("soDestePc: " + caso, async t => {
    const app = express().use(soDestePc({ porta: 3000, aberto })).get("/", (_req, res) => res.json({}));
    const { url } = await servir(t, app);
    const r = await new Promise((resolve, reject) => http.get(url, {
      headers: { Host: "127.0.0.1:3000", ...headers },
    }, resolve).on("error", reject));
    let texto = "";
    for await (const bloco of r) texto += bloco;
    assert.equal(r.statusCode, status);
    if (status === 403) assert.deepEqual(JSON.parse(texto), { erro: "Este estúdio só atende este computador." });
  });
}
test("pacotes instalado e portátil recusam rede ou desenvolvimento antes de tocar nos dados", () => {
  for (const modo of ["--instalado", "--portatil"]) {
    for (const args of [[], ["--prod", "--host", "0.0.0.0"], ["--prod", "--host", "localhost"]]) {
      const argv = ["node", "server.js", modo, ...args];
      assert.throws(() => prepararPacote(".", lerOpcoes(argv, {}), argv), /só pode iniciar neste computador/);
    }
  }
});
test("a API bloqueia requisição de outro site mesmo em GET sem Origin e preserva a navegação", async t => {
  const app = express().use(soDestePc({ porta: 3000, aberto: false }));
  let chamadas = 0;
  app.get("/api/studio/render-stream", (_req, res) => res.json(++chamadas));
  app.get("/", (_req, res) => res.sendStatus(200));
  const { url } = await servir(t, app);
  for (const [caminho, site, esperado] of [
    ["/api/studio/render-stream", "cross-site", 403], ["/API/studio/render-stream", "cross-site", 403],
    ["/api/studio/render-stream", "same-site", 403], ["/", "cross-site", 200],
    ["/api/studio/render-stream", "same-origin", 200], ["/api/studio/render-stream", "none", 200],
  ]) {
    const r = await new Promise((resolve, reject) => http.get(new URL(caminho, url), {
      headers: { Host: "127.0.0.1:3000", "Sec-Fetch-Site": site },
    }, resolve).on("error", reject));
    r.resume();
    assert.equal(r.statusCode, esperado, site + " " + caminho);
  }
  assert.equal(chamadas, 2);
});
test("rota desconhecida da API responde 404 em GET e POST", async t => {
  const { api } = await apiTeste(t);
  for (const metodo of ["GET", "POST"]) {
    const r = await api("nao-existe", undefined, metodo);
    assert.equal(r.status, 404);
    assert.deepEqual(await r.json(), { erro: "Rota não encontrada." });
  }
});
