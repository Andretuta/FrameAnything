import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { mkdirSync, readFileSync, rmdirSync, writeFileSync, readdirSync } from "node:fs";
import { apiTeste, pastaTemporaria } from "./apoioTeste.js";
import { criarStore } from "./store.js";

async function iniciar(t, pastaDados, opcoes) {
  const app = await apiTeste(t, { store: criarStore(process.cwd()), pastaDados, ...opcoes });
  async function pedir(caminho, corpo, status = 200) {
    const r = await fetch(app.url + "/api/" + caminho, corpo === undefined ? {} : {
      method: "POST", body: JSON.stringify(corpo), headers: { "Content-Type": "application/json" },
    });
    const dados = await r.json();
    assert.equal(r.status, status, dados.erro || caminho);
    return dados;
  }
  return { pedir, fechar: () => app.router.fechar() };
}
const regra = { nome: "Cortes", texto: "Alternar ângulos de teste." };
const ref = { id: "ref-11", name: "Laboratório", logins: ["nao-persistir"], segredo: "nao-persistir" };

test("as três abas preservam a edição após reinícios, filtram logins e respeitam revisão", async t => {
  const pasta = pastaTemporaria(t);
  const a = await iniciar(t, pasta);
  await a.pedir("instrucoes", regra);
  await a.pedir("instrucoes", { ...regra, nome: "CORTES" }, 409);
  await a.pedir("instrucoes/toggle", regra);
  const vozes = await a.pedir("voz/favoritos", { id: "voz-local" });
  const { canais: [registro] } = await a.pedir("oraculo/canais/adicionar", { canais: [ref] });
  assert.equal(registro.logins, undefined);
  registro.notes.push({ id: "a", title: "Título", body: "Texto" });
  registro.briefing.tone = "Didático";
  await a.pedir("oraculo/gravar", { registro });
  await a.pedir("oraculo/gravar", { registro }, 409);
  await a.pedir("oraculo/canais/adicionar", { canais: [{ id: "extra", name: "Extra" }, ref] }, 409);
  assert.doesNotMatch(readFileSync(join(pasta, "estudio.json"), "utf8"), /nao-persistir/);
  await a.fechar();
  const b = await iniciar(t, pasta);
  assert.deepEqual((await b.pedir("instrucoes"))[0], { ...regra, categoria: "Roteiro", ativa: false });
  assert.deepEqual((await b.pedir("voz/favoritos")).ids, vozes.ids);
  const canais = (await b.pedir("oraculo/canais")).canais;
  assert.equal(canais.some(c => c.id === "extra"), false);
  assert.deepEqual(canais.at(-1), { ...registro, revision: 2 });
  await b.pedir("oraculo/canais/ref-11/apagar", {});
  await b.pedir("instrucoes/remover", regra);
  await b.pedir("voz/favoritos", { id: "voz-local" });
  await b.fechar();
  const c = await iniciar(t, pasta);
  assert.equal((await c.pedir("oraculo/canais")).canais.some(v => v.id === ref.id), false);
  assert.equal((await c.pedir("instrucoes")).some(v => v.nome === regra.nome), false);
  assert.equal((await c.pedir("voz/favoritos")).ids.includes("voz-local"), false);
});
test("falha de disco desfaz a edição e o modo de rede fecha o acervo", async t => {
  const pasta = pastaTemporaria(t);
  const a = await iniciar(t, pasta);
  const antes = await a.pedir("instrucoes");
  const tmp = join(pasta, "estudio.json.tmp");
  mkdirSync(tmp);
  try { await a.pedir("instrucoes", regra, 503); } finally { rmdirSync(tmp); }
  assert.deepEqual(await a.pedir("instrucoes"), antes);
  await a.fechar();
  const b = await iniciar(t, pasta, { aberto: true });
  await b.pedir("instrucoes", regra, 403);
  await b.pedir("oraculo/canais", undefined, 403);
});
test("o contexto da mensagem recebe somente regras em vigor", async t => {
  const contextos = [];
  const a = await iniciar(t, pastaTemporaria(t), { rodarIa: async ({ partes }) => {
    contextos.push(partes.contexto);
    return { ia: "claude", sessaoId: "s1", texto: "OK" };
  } });
  const enviar = () => a.pedir("studio/chat", { texto: "Novo vídeo", tela: "/" }, 202);
  await a.pedir("instrucoes", regra);
  await enviar();
  assert.ok(contextos[0].includes(regra.texto));
  await a.pedir("instrucoes/toggle", regra);
  await enviar();
  assert.ok(!contextos[1].includes(regra.texto));
});
test("acervo corrompido preserva uma cópia e o resto da campanha", async t => {
  const pasta = pastaTemporaria(t);
  const a = await iniciar(t, pasta);
  await a.fechar();
  const arquivo = join(pasta, "estudio.json");
  const dados = JSON.parse(readFileSync(arquivo, "utf8"));
  dados.ads.campaign.nome = "Mantida";
  dados.acervo.vozes = [false];
  writeFileSync(arquivo, JSON.stringify(dados));
  const b = await iniciar(t, pasta);
  assert.equal((await b.pedir("studio/state")).campaign.nome, "Mantida");
  assert.ok(readdirSync(pasta).some(nome => nome.startsWith("estudio.json.acervo-")));
});
