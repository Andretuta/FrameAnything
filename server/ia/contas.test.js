import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, rmdirSync } from "node:fs";
import { join } from "node:path";
import { apiTeste, pastaTemporaria } from "../apoioTeste.js";
import { criarIa } from "./index.js";
import { sairDoPrograma, selecaoValida } from "./contas.js";
import { ambienteDaCli } from "./ambiente.js";
import { ErroIa } from "./rodar.js";

const escolha = { ia: "codex", modelo: "gpt-6.3-astra", esforco: "persistent" };
function programas() {
  const turnos = [], logins = [], catalogos = [];
  const montar = (id, modelo) => ({
    estado: async () => {
      logins.push(id);
      return { instalada: true, logada: true, metodo: "assinatura", email: "privado" };
    },
    modelos: async () => {
      catalogos.push(id);
      return [{ id: modelo, nome: modelo, esforcos: ["high", "persistent", "desconhecido"], token: "privado" },
        { id: "--help" }, { id: modelo }];
    },
    rodar: async op => {
      turnos.push({ id, ...op });
      return { texto: "ok", sessaoId: "sessao-" + id };
    },
  });
  const adaptadores = { claude: montar("claude", "opus"), codex: montar("codex", escolha.modelo), gemini: montar("gemini", "gemini-4-neon") };
  return { turnos, logins, catalogos, adaptadores };
}
const dados = { partes: { contexto: "contexto", mensagem: "pedido" }, aoEvento() {}, houveAcao: () => false,
  sinal: new AbortController().signal, selecao: escolha };
test("a escolha no chat vale só para esse envio e respeita o esforço do modelo", async t => {
  const p = programas();
  const ia = criarIa({ pastaDados: pastaTemporaria(t), ...p });
  const config = ia.config();
  const r = await ia.rodar(dados);
  assert.equal(r.ia, "codex");
  assert.equal(p.turnos[0].modelo, escolha.modelo);
  assert.equal(p.turnos[0].esforco, "persistent");
  assert.deepEqual(ia.config(), config);
  assert.equal((await ia.rodar({ ...dados, selecao: undefined })).ia, "claude");
  await assert.rejects(ia.rodar({ ...dados, selecao: { ...escolha, esforco: "ultra" } }), /indisponível/);
  await assert.rejects(ia.rodar({ ...dados, selecao: { ...escolha, modelo: "outro" } }), /indisponível/);
  assert.equal(p.turnos.length, 2);
});
test("não troca a conta escolhida nem quando faltam login ou cota", async t => {
  const p = programas();
  const ia = criarIa({ pastaDados: pastaTemporaria(t), ...p });
  p.adaptadores.codex.rodar = async () => { throw new ErroIa("cota"); };
  await assert.rejects(ia.rodar(dados), e => e.motivo === "cota");
  p.adaptadores.codex.estado = async () => ({ instalada: true, logada: false });
  await assert.rejects(ia.rodar(dados), e => e.motivo === "login");
  assert.equal(p.turnos.length, 0);
});
test("as listas de modelos são filtradas, compartilhadas entre consultas e atualizadas sob demanda", async t => {
  const p = programas();
  const { api } = await apiTeste(t, p);
  const ler = async () => (await (await api("ias/codex/modelos")).json()).modelos;
  const [lista, outra] = await Promise.all([ler(), ler()]);
  assert.deepEqual(lista, outra);
  assert.deepEqual(lista, [{ id: escolha.modelo, nome: escolha.modelo, esforcos: ["high", "persistent"], padrao: false }]);
  assert.deepEqual(p.catalogos, ["codex"]);
  await api("ias?conferir=1");
  await ler();
  assert.equal(p.catalogos.length, 2);
  assert.equal((await api("ias/__proto__/modelos")).status, 404);
});
test("desconectar só do estúdio persiste, bloqueia o envio direto e a troca automática, reconectar usa a conta existente", async t => {
  const p = programas(), pastaDados = pastaTemporaria(t);
  let comandos = 0;
  const ambiente = { ...p, pastaDados, iniciarLogin: async () => { comandos++; }, sairDoPrograma: async () => { comandos++; } };
  const a = await apiTeste(t, ambiente);
  assert.equal((await a.api("ias/claude/desconectar", {})).status, 400);
  assert.ok((await a.api("ias/claude/desconectar", { confirmar: true, sairDoPrograma: false })).ok);
  a.router.fechar();
  const b = await apiTeste(t, ambiente);
  const estado = async () => (await (await b.api("ias")).json()).ias.find(x => x.id === "claude");
  assert.ok((await estado()).desconectada);
  assert.equal((await b.api("chat", { texto: "x", selecao: { ia: "claude", modelo: "opus", esforco: "" } })).status, 400);
  assert.deepEqual((await (await b.api("ias/claude/modelos")).json()).modelos, []);
  assert.ok((await b.api("chat", { texto: "automático" })).ok);
  assert.equal(p.turnos[0].id, "codex");
  assert.ok(!p.logins.includes("claude"));
  assert.ok((await b.api("ias/claude/entrar", {})).ok);
  assert.ok((await estado()).logada);
  assert.equal(comandos, 0);
});
test("a tela de contas abre o login oficial só se necessário e exige confirmação para sair no PC", async t => {
  const p = programas(), comandos = [];
  p.adaptadores.gemini.estado = async () => ({ instalada: true, logada: false });
  const { api } = await apiTeste(t, { ...p, iniciarLogin: async id => { comandos.push(["entrar", id]); },
    sairDoPrograma: async id => {
      comandos.push(["sair", id]);
      p.adaptadores[id].estado = async () => ({ instalada: true, logada: false });
      return true;
    } });
  assert.equal((await (await api("ias/gemini/entrar", {})).json()).aguardando, true);
  assert.equal((await api("ias/codex/desconectar", { sairDoPrograma: true })).status, 400);
  assert.equal((await api("ias/naoexiste/desconectar", { confirmar: true, sairDoPrograma: true })).status, 404);
  assert.ok((await api("ias/codex/desconectar", { confirmar: true, sairDoPrograma: true })).ok);
  assert.deepEqual(comandos, [["entrar", "gemini"], ["sair", "codex"]]);
});
test("não confirma a saída do programa quando ele ainda relata login ativo", async t => {
  const { api } = await apiTeste(t, { ...programas(), sairDoPrograma: async () => true });
  const r = await api("ias/codex/desconectar", { confirmar: true, sairDoPrograma: true });
  assert.equal(r.status, 502);
  assert.match((await r.json()).erro, /não confirmei/);
  const estado = await (await api("ias")).json();
  assert.ok(estado.ias.find(i => i.id === "codex").desconectada);
});
test("uma falha ao gravar preserva a conta, a sessão e o login do programa", async t => {
  const p = programas(), pastaDados = pastaTemporaria(t);
  let saidas = 0;
  const { api } = await apiTeste(t, { ...p, pastaDados, sairDoPrograma: async () => { saidas++; return true; } });
  const enviar = () => api("chat", { texto: "teste", selecao: escolha });
  await enviar();
  const obstrucao = join(pastaDados, "estudio.json.tmp");
  mkdirSync(obstrucao);
  try {
    assert.equal((await api("ias/codex/desconectar", { confirmar: true, sairDoPrograma: true })).status, 503);
  } finally { rmdirSync(obstrucao); }
  assert.equal(saidas, 0);
  assert.ok((await enviar()).ok);
  assert.equal(p.turnos.at(-1).sessaoId, "sessao-codex");
});
test("o estúdio recusa alterações de conta durante um turno e libera depois de parar", async t => {
  const { api } = await apiTeste(t, { ...programas(), rodarIa: () => new Promise(() => {}) });
  assert.equal((await api("chat", { texto: "teste" })).status, 202);
  const desligar = () => api("ias/claude/desconectar", { confirmar: true, sairDoPrograma: false });
  assert.equal((await desligar()).status, 409);
  assert.equal((await api("ias/codex/entrar", {})).status, 409);
  const { turno } = await (await api("chat")).json();
  assert.deepEqual(await (await api("chat/cancelar", { turnoId: "antigo" })).json(), { ok: false });
  assert.equal((await desligar()).status, 409);
  assert.deepEqual(await (await api("chat/cancelar", { turnoId: turno.id })).json(), { ok: true });
  assert.ok((await desligar()).ok);
});
test("troca de IA mantém o contexto recente e dispensa a sessão antiga ao voltar", async t => {
  const p = programas();
  const { api } = await apiTeste(t, p);
  for (const [ia, modelo] of [["codex", escolha.modelo], ["gemini", "gemini-4-neon"], ["codex", escolha.modelo]]) {
    assert.equal((await api("chat", { texto: "mensagem " + ia, selecao: { ia, modelo, esforco: "" } })).status, 202);
  }
  assert.equal(p.turnos.length, 3);
  assert.match(p.turnos[2].entrada, /mensagem gemini/);
  assert.equal(p.turnos[2].sessaoId, undefined);
  assert.ok(p.turnos[1].ferramentas.includes("ver_estado"));
  const mensagens = (await (await api("chat")).json()).mensagens;
  assert.deepEqual(mensagens.filter(m => m.quem === "ia").map(m => m.ia), ["codex", "gemini", "codex"]);
  assert.equal(mensagens.at(-1).modelo, escolha.modelo);
});
test("rejeita opções que não são seleções e não deixa executar comandos arbitrários", async t => {
  const { api } = await apiTeste(t, programas());
  for (const selecao of [null, {}, [], { ...escolha, ia: "constructor" }, { ...escolha, ia: ["codex"] },
    { ...escolha, modelo: "--help" }, { ...escolha, args: [] }, { ...escolha, esforco: "teste" },
    { ...escolha, ia: "gemini" }, { ...escolha, acesso: "chave" }]) {
    assert.ok(!selecaoValida(selecao));
    assert.equal((await api("chat", { texto: "x", selecao })).status, 400);
  }
  assert.deepEqual((await (await api("chat")).json()).mensagens, []);
});
test("desconectar no PC chama somente os comandos oficiais e não repassa saídas privadas", async () => {
  const comandos = [];
  const executar = async (cmd, args) => { comandos.push([cmd, ...args]); return { codigo: 0, saida: "privado" }; };
  for (const id of ["claude", "codex", "gemini"]) assert.equal(await sairDoPrograma(id, executar), true);
  await assert.rejects(sairDoPrograma("outro", executar));
  assert.deepEqual(comandos, [["claude", "auth", "logout"], ["codex", "logout"], ["agy", "logout"]]);
  assert.deepEqual(ambienteDaCli("conta", { Gemini_API_KEY: "x", GOOGLE_API_KEY: "x", ANTIGRAVITY_AUTH_METHOD: "x", PATH: "p" }), { PATH: "p" });
});
test("todo acesso às novas rotas fica bloqueado quando o servidor é aberto para a rede", async t => {
  const { api } = await apiTeste(t, { aberto: true, ...programas() });
  assert.equal((await api("ias/codex/modelos")).status, 403);
  assert.equal((await api("ias/gemini/entrar", {})).status, 403);
  assert.equal((await api("ias/claude/desconectar", { confirmar: true, sairDoPrograma: true })).status, 403);
});
