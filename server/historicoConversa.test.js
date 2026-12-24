import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { criarConversa } from "./conversa.js";
import { criarAdsStore } from "./adsStore.js";
import { criarAcoes } from "./acoes.js";
import { apiTeste, pastaTemporaria } from "./apoioTeste.js";
import { dadosValidos } from "./persistencia.js";
import { aplicarEvento, estadoInicial } from "../interface/src/studio/conversaEstado.js";

function montar(salvar, pastaDados) {
  const ads = criarAdsStore();
  const chamadas = [];
  const c = criarConversa({ ads, salvar, pastaDados, acoes: criarAcoes({ ads }), rodarIa: async a => {
    chamadas.push(a);
    if (a.partes.mensagem === "briefing")
      await c.executarAcao(a.token, "perguntar", { pergunta:"Qual ritmo?", opcoes:["Devagar","Rápido"] });
    return { ia: "claude", sessaoId: "privado-" + chamadas.length, texto: "Respondido" };
  } });
  let tela = aplicarEvento(estadoInicial(), { tipo: "sincronizar", estado: c.estado() });
  c.assinar(e => { tela = aplicarEvento(tela, e); });
  function enviar(texto) {
    return new Promise(resolve => {
      const parar = c.assinar(e => {
        if (e.tipo === "turno" && e.fase === "fim") { parar(); resolve(); }
      });
      c.enviar({ texto, tela: "/" });
    });
  }
  return { c, enviar, chamadas, tela: () => tela };
}

test("nova conversa e retomada isolam sessões, perguntas, mensagens e os dados enviados à IA", async () => {
  const { c, enviar, chamadas, tela } = montar();
  const primeira = c.estado().conversaId;
  assert.equal(c.nova(), primeira);
  await enviar("briefing");
  assert.ok(c.estado().mensagens[1].atividades[0].escolha);
  const segunda = c.nova();
  assert.notEqual(segunda, primeira);
  assert.equal(c.nova(), segunda);
  assert.equal(tela().conversaId, segunda);
  assert.equal(tela().mensagens.length, 0);
  assert.equal(tela().conversas.length, 1);
  assert.deepEqual(Object.keys(tela().conversas[0]).sort(), ["fixada","id","quando","titulo"]);
  assert.doesNotMatch(JSON.stringify(tela()), /privado-|Qual ritmo/);
  await enviar("  Lançamento   de café\nConteúdo do arquivo");
  assert.equal(chamadas[1].partes.historico, "");
  assert.deepEqual(chamadas[1].sessoes, {});
  assert.equal(tela().conversas.find(x => x.id === segunda).titulo, "Lançamento de café");
  c.alterar(primeira, { titulo: "Perguntas da abertura", fixada: true });
  assert.equal(tela().conversas.find(x => x.id === primeira).fixada, true);
  c.abrir(primeira);
  assert.equal(tela().mensagens.at(-1).atividades[0].escolha.pergunta, "Qual ritmo?");
  assert.equal(tela().conversas[0].titulo, "Perguntas da abertura");
  await enviar("Quero um resultado mais curto");
  assert.equal(chamadas[2].sessoes.claude, "privado-1");
  assert.doesNotMatch(chamadas[2].partes.historico, /café/);
  const b = montar();
  b.c.importar(JSON.parse(JSON.stringify(c.exportar())));
  b.c.abrir(segunda);
  await b.enviar("Continue");
  assert.equal(b.chamadas[0].sessoes.claude, "privado-2");
  b.c.desvincular("claude");
  assert.doesNotMatch(JSON.stringify(b.c.exportar()), /privado-/);
  b.c.abrir(primeira);
  await b.enviar("Agora");
  assert.deepEqual(b.chamadas.at(-1).sessoes, {});
  assert.deepEqual(b.c.exportar().historico[0].sessoes, {});
});

test("falha de gravação preserva conversas, fixação e sessão da IA", async () => {
  let aceita = true;
  const { c, enviar, tela } = montar(() => aceita);
  await enviar("Primeira");
  const id = c.estado().conversaId;
  c.nova();
  await enviar("Segunda");
  const antes = structuredClone(c.exportar());
  aceita = false;
  for (const acao of [() => c.abrir(id), () => c.alterar(id, { fixada: true }), () => c.desvincular("claude")]) {
    assert.throws(acao, { status: 503 });
    assert.deepEqual(c.exportar(), antes);
    assert.deepEqual(tela(), c.estado());
  }
  assert.throws(() => c.abrir("../fora"), { status: 404 });
  assert.throws(() => c.alterar(id, { titulo: "  " }), { status: 400 });
  assert.throws(() => c.alterar(id, { titulo: "a".repeat(91) }), { status: 400 });
  assert.throws(() => c.alterar(id, { sessoes: {} }), { status: 400 });
});

test("não troca de conversa durante resposta, nem perde a conversa ativa por abrir a mesma", async () => {
  const { c, enviar } = montar();
  await enviar("Um");
  const id = c.estado().conversaId;
  assert.equal(c.abrir(id), id);
  c.nova();
  const fim = enviar("Dois");
  assert.throws(() => c.abrir(id), { status: 409 });
  assert.throws(() => c.alterar(id, { titulo: "Outro" }), { status: 409 });
  await fim;
  c.abrir(id);
  assert.equal(c.estado().mensagens.length, 2);
});

function instalarLegada(pasta) {
  const dados = { formato: 1, ads: criarAdsStore().exportar(), conversa: {
    mensagens: [
      { quem: "voce", texto: "Oferta de moto", turnoId: "m", id: "1", quando: "2026-11-01T10:00:00.000Z" },
      { quem: "ia", texto: "Um roteiro que deve permanecer", turnoId: "m", id: "2", quando: "2026-11-01T10:00:01.000Z" },
    ], pedidos: [], sessoes: { claude: "sessao-anterior" },
  } };
  writeFileSync(join(pasta,"estudio.json"), JSON.stringify(dados));
  return dados;
}

test("migração sem perder a conversa antiga, com retomada em disco e rejeição de envio atrasado", async t => {
  const pastaDados = pastaTemporaria(t);
  const legado = instalarLegada(pastaDados);
  const opcoes = { pastaDados, rodarIa: async () => ({ ia: "claude", sessaoId: "sessao-nova", texto: "Segunda resposta" }) };
  const a = await apiTeste(t, opcoes);
  const estado = async instancia => (await instancia.api("chat")).json();
  const primeira = await estado(a);
  const id = primeira.conversaId;
  assert.equal(primeira.conversas[0].titulo, "Oferta de moto");
  assert.deepEqual(primeira.mensagens, legado.conversa.mensagens);
  assert.equal((await a.api("chat/nova", { conversaId:id })).status, 200);
  const nova = await estado(a);
  assert.equal(nova.mensagens.length, 0);
  assert.equal((await a.api("chat", { conversaId: id, texto: "atrasada" })).status, 409);
  assert.equal((await a.api("chat/conversas/" + id + "/editar", { titulo: "Moto", fixada: true })).status, 200);
  assert.equal((await a.api("chat", { conversaId: nova.conversaId, texto: "Segundo assunto" })).status, 202);
  a.router.fechar();
  const salvo = JSON.parse(readFileSync(join(pastaDados,"estudio.json")));
  assert.ok(dadosValidos(salvo));
  assert.doesNotMatch(JSON.stringify(salvo), /deve permanecer/);
  const arq = join(pastaDados,"conversas",id + ".json");
  assert.doesNotMatch(readFileSync(arq,"utf8"), /sessao-anterior/);
  const b = await apiTeste(t, opcoes);
  assert.deepEqual((await estado(b)).mensagens.map(m => m.texto), ["Segundo assunto", "Segunda resposta"]);
  const rota = x => "chat/conversas/" + x + "/abrir";
  assert.equal((await b.api(rota(id), {})).status, 200);
  const retomada = await estado(b);
  assert.deepEqual(retomada.mensagens, primeira.mensagens);
  assert.equal(retomada.conversas[0].titulo, "Moto");
  assert.equal(retomada.conversas[0].fixada, true);
  assert.equal(retomada.conversas.length, 2);
  assert.equal((await b.api(rota(nova.conversaId), {})).status, 200);
  writeFileSync(arq, "corrompido");
  assert.equal((await b.api(rota(id), {})).status, 503);
  assert.equal((await estado(b)).conversaId, nova.conversaId);
  assert.equal(readFileSync(arq,"utf8"), "corrompido");
  b.router.fechar();
  const c = await apiTeste(t, { ...opcoes, aberto: true });
  assert.equal((await c.api(rota(id), {})).status, 403);
});

test("um destino não gravável e uma entrada de índice inválida preservam a ativa", async t => {
  const pastaDados = pastaTemporaria(t);
  instalarLegada(pastaDados);
  writeFileSync(join(pastaDados,"conversas"),"arquivo alheio");
  const a = await apiTeste(t, { pastaDados });
  assert.equal((await a.api("chat/nova", {})).status, 503);
  assert.equal((await (await a.api("chat")).json()).mensagens.length, 2);
  a.router.fechar();
  const caminho = join(pastaDados, "estudio.json");
  const dados = JSON.parse(readFileSync(caminho));
  dados.conversa.historico = [{ id:"../caminho", conteudo: [] }];
  assert.equal(dadosValidos(dados), false);
  writeFileSync(caminho, JSON.stringify(dados));
  const b = await apiTeste(t, { pastaDados });
  assert.equal((await (await b.api("chat")).json()).mensagens.length, 2);
  assert.ok(readdirSync(pastaDados).some(x => x.startsWith("estudio.json.historico-")));
});

test("conversa longa abre em lotes, sem perder mensagens na troca, reinício ou falha em disco", async t => {
  const pastaDados = pastaTemporaria(t);
  let aceitar = true;
  const a = montar(() => aceitar, pastaDados);
  const id = a.c.estado().conversaId;
  for (let i = 0; i < 149; i++) await a.enviar("Mensagem " + i);
  assert.equal(a.tela().totalAnterior, 98);
  aceitar = false;
  assert.throws(() => a.c.enviar({ texto: "Não gravar" }), { status: 503 });
  assert.equal(a.c.estado().totalAnterior, 98);
  aceitar = true;
  for (let i = 149; i < 158; i++) await a.enviar("Mensagem " + i);
  assert.equal(a.tela().mensagens.length, 200);
  assert.equal(a.tela().totalAnterior, 116);
  assert.equal(a.chamadas.at(-1).partes.historico.split("\n").length, 8);
  assert.equal(a.tela().conversas[0].titulo, "Mensagem 0");
  a.c.nova();
  assert.throws(() => a.c.anteriores(id, 100), { status: 409 });
  const dados = { formato: 1, ads: criarAdsStore().exportar(), conversa: a.c.exportar() };
  assert.ok(dadosValidos(dados));
  writeFileSync(join(pastaDados, "estudio.json"), JSON.stringify(dados));
  const { api } = await apiTeste(t, { pastaDados });
  assert.equal((await api("chat/conversas/" + id + "/abrir", {})).status, 200);
  const ativa = await (await api("chat")).json();
  assert.equal(ativa.totalAnterior, 116);
  const mensagens = [...ativa.mensagens];
  const rota = "chat/conversas/" + id + "/anteriores?antes=";
  let antes = ativa.totalAnterior;
  for (const n of [16, 100]) {
    const bloco = await (await api(rota + antes)).json();
    assert.equal(bloco.mensagens.length, n);
    mensagens.unshift(...bloco.mensagens);
    antes = bloco.antes;
  }
  assert.equal(antes, 0);
  assert.equal(new Set(mensagens.map(m => m.id)).size, 316);
  assert.deepEqual(mensagens.filter(m => m.quem === "voce").map(m => m.texto),
    Array.from({ length: 158 }, (_, i) => "Mensagem " + i));
  for (const valor of [0, -1, 117, 1.5, "teste"]) assert.equal((await api(rota + valor)).status, 400);
  writeFileSync(join(pastaDados, "conversas", id + ".json.0"), "[]");
  assert.equal((await api(rota + 100)).status, 503);
  assert.equal((await (await api("chat")).json()).mensagens.length, 200);
});
