import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cofreDeTeste } from "../../scripts/apoio-midia.mjs";
import { pastaTemporaria } from "../apoioTeste.js";
import { criarCofre } from "./cofre.js";
import { criarOauthHiggsfield, endpointMcp } from "./oauthHiggsfield.js";

const emissor = "https://higgsfield.ai/_clerk";
const metadados = {
  issuer: emissor, response_types_supported: ["code"], code_challenge_methods_supported: ["S256"],
  authorization_endpoint: emissor + "/oauth/authorize", registration_endpoint: emissor + "/oauth/register",
  token_endpoint: emissor + "/oauth/token", token_endpoint_auth_methods_supported: ["none"],
};

async function montar(t, modificar = {}) {
  const cofre = cofreDeTeste();
  await cofre.remover("higgsfield");
  let agora = 10000;
  const trocas = [];
  const rede = async (alvo, init) => {
    const url = new URL(alvo);
    assert.equal(init.redirect, "error");
    if (url.hostname === "mcp.higgsfield.ai") return Response.json({ resource: endpointMcp, authorization_servers: [emissor] });
    if (url.pathname.startsWith("/.well-known/")) return Response.json({ ...metadados, ...modificar });
    if (url.href === metadados.registration_endpoint) {
      const r = JSON.parse(init.body);
      assert.equal(r.token_endpoint_auth_method, "none");
      assert.match(r.redirect_uris[0], /^http:\/\/127\.0\.0\.1:\d+\/retorno$/);
      return Response.json({ client_id: "teste", ...r });
    }
    if (url.href === metadados.token_endpoint) {
      trocas.push(new URLSearchParams(init.body));
      return Response.json({ token_type: "Bearer", access_token: "resposta-" + trocas.length,
        expires_in: 240, ...(trocas.length === 1 && { refresh_token: "renovacao" }) });
    }
    throw new Error("Chamada inesperada");
  };
  const sessao = criarOauthHiggsfield({ cofre, rede, relogio: () => agora });
  t.after(() => sessao.cancelar());
  const iniciar = async () => {
    const entrada = await sessao.iniciar();
    assert.match(entrada, /^http:\/\/127\.0\.0\.1:\d+\/entrar\/[\w-]+$/);
    assert.equal(entrada, await sessao.iniciar());
    const r = await fetch(entrada, { redirect: "manual" });
    assert.equal(r.status, 302);
    const autorizacao = new URL(r.headers.get("location"));
    assert.equal(autorizacao.origin + autorizacao.pathname, metadados.authorization_endpoint);
    const p = autorizacao.searchParams;
    assert.equal(p.get("code_challenge_method"), "S256");
    assert.equal(p.get("resource"), endpointMcp);
    const url = new URL(p.get("redirect_uri"));
    url.searchParams.set("state", p.get("state"));
    url.searchParams.set("iss", emissor);
    return { url, p };
  };
  return { sessao, iniciar, trocas, cofre, avancar: n => { agora += n; } };
}

test("login MCP usa PKCE, valida state e emissor e renova uma vez sob concorrência", async t => {
  const { sessao, iniciar, trocas, avancar } = await montar(t);
  const { url, p } = await iniciar();
  const errado = new URL(url);
  errado.searchParams.set("state", "invalido");
  assert.equal((await fetch(errado)).status, 400);
  errado.searchParams.set("state", p.get("state"));
  errado.searchParams.set("iss", "https://example.invalid");
  assert.equal((await fetch(errado)).status, 400);
  assert.equal(trocas.length, 0);
  url.searchParams.set("code", "teste-autorizado");
  const resposta = await fetch(url);
  assert.equal(resposta.status, 200);
  assert.equal(resposta.headers.get("referrer-policy"), "no-referrer");
  assert.doesNotMatch(await resposta.text(), /teste-autorizado|resposta-1|renovacao/);
  assert.equal(trocas[0].get("resource"), endpointMcp);
  assert.equal(createHash("sha256").update(trocas[0].get("code_verifier")).digest("base64url"), p.get("code_challenge"));
  assert.deepEqual(await sessao.situacao(), { configurado: true, aguardando: false, aviso: "" });
  assert.equal(await sessao.token(), "resposta-1");
  avancar(200_000);
  assert.deepEqual(await Promise.all([sessao.token(),sessao.token()]), ["resposta-2","resposta-2"]);
  assert.equal(trocas[1].get("refresh_token"), "renovacao");
  avancar(200_000);
  assert.equal(await sessao.token(), "resposta-3");
  assert.equal(trocas[2].get("refresh_token"), "renovacao");
  await sessao.sair();
  await assert.rejects(sessao.token(), { status: 401 });
});

test("negar, cancelar ou expirar a entrada não autoriza o MCP", async t => {
  const { sessao, iniciar, trocas, avancar } = await montar(t);
  const a = await iniciar();
  a.url.searchParams.set("error", "access_denied");
  a.url.searchParams.set("error_description", "texto-externo");
  const r = await fetch(a.url);
  assert.equal(r.status, 400);
  assert.doesNotMatch(await r.text(), /texto-externo/);
  assert.equal((await sessao.situacao()).configurado, false);
  const b = await iniciar();
  avancar(610000);
  assert.equal((await fetch(b.url)).status, 404);
  sessao.cancelar();
  assert.equal((await sessao.situacao()).aguardando, false);
  assert.equal(trocas.length, 0);
});

test("descoberta rejeita troca de emissor ou endpoint e ausência de S256", async t => {
  for (const m of [{issuer:"https://example.invalid"}, {token_endpoint:"https://example.invalid/oauth/token"},
    {code_challenge_methods_supported:["plain"]}]) {
    const { sessao } = await montar(t, m);
    await assert.rejects(sessao.iniciar(), { status: 502 });
    assert.equal((await sessao.situacao()).aguardando, false);
  }
});

test("cofre do Windows guarda dados cifrados, recupera após reiniciar e rejeita adulteração", { skip: process.platform !== "win32" }, async t => {
  const pasta = pastaTemporaria(t);
  const cofre = criarCofre(pasta);
  assert.equal(await cofre.ler("elevenlabs"), null);
  const v = { chave: "segredo-sintetico-de-teste" };
  await cofre.salvar("elevenlabs", v);
  const caminho = join(pasta, "credenciais", "elevenlabs.dpapi");
  const b = await readFile(caminho);
  assert.equal(b.includes(v.chave), false);
  assert.deepEqual(await criarCofre(pasta).ler("elevenlabs"), v);
  await assert.rejects(cofre.ler("../teste"), /desconhecido/);
  const { writeFile } = await import("node:fs/promises");
  b[0] ^= 255;
  await writeFile(caminho, b);
  await assert.rejects(cofre.ler("elevenlabs"), /proteção/);
  await cofre.remover("elevenlabs");
  assert.equal(await cofre.ler("elevenlabs"), null);
});
