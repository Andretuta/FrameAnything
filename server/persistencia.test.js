import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout as esperar } from "node:timers/promises";
import { criarAdsStore } from "./adsStore.js";
import { criarSalvador, dadosValidos, lerJson, limparAnexos } from "./persistencia.js";
import { apiTeste, pastaTemporaria } from "./apoioTeste.js";
import { criarDirecao } from "./direcaoCriativa.js";
import { pedidoOrbital } from "./exemploProducaoTeste.js";
import { iniciarProducao, passo } from "./producao.js";

const arquivo = t => path.join(pastaTemporaria(t), "estudio.json");
test("lerJson: ausente usa o padrão", t => assert.deepEqual(lerJson(arquivo(t), { a: 1 }), { a: 1 }));
test("lerJson: arquivo corrompido é preservado ao lado", t => {
  const arq = arquivo(t);
  fs.writeFileSync(arq, "{ isto não é json");
  assert.deepEqual(lerJson(arq, { a: 1 }), { a: 1 });
  const sobra = fs.readdirSync(path.dirname(arq)).find(n => n.startsWith("estudio.json.corrompido-"));
  assert.equal(fs.readFileSync(path.join(path.dirname(arq), sobra), "utf8"), "{ isto não é json");
});
test("salvador.agora cria a pasta e grava JSON válido sem sobras", t => {
  const arq = path.join(pastaTemporaria(t), "nova/estudio.json");
  const salvar = criarSalvador(arq, () => ({ texto: "Ação" }));
  salvar.agora();
  assert.deepEqual(lerJson(arq), { texto: "Ação" });
  assert.deepEqual(fs.readdirSync(path.dirname(arq)), ["estudio.json"]);
});
test("salvador.agendar agrupa cinco chamadas", async t => {
  const arq = arquivo(t);
  let vezes = 0;
  const salvar = criarSalvador(arq, () => ({ vezes: ++vezes }), 20);
  for (let i = 0; i < 5; i++) salvar.agendar();
  await esperar(70);
  assert.deepEqual(lerJson(arq), { vezes: 1 });
});
test("adsStore: exportação é independente e volta sem perder nenhum campo", () => {
  const a = criarAdsStore();
  a.updateVariation("ad-02", { hookPhrase1: "Teste de ida e volta" });
  const b = criarAdsStore();
  const dump = a.exportar();
  b.importar(JSON.parse(JSON.stringify(dump)));
  assert.deepEqual(b.getState(), a.getState());
  a.campaign.nome = "Outro";
  assert.notEqual(dump.campaign.nome, "Outro");
});
test("importar substitui a lista no lugar e aceita lista vazia", () => {
  const a = criarAdsStore();
  const { variations, campaign, clipLibrary } = a;
  a.importar({ variations: [a.exportar().variations[0]], campaign: { nome: "Outro" }, clipLibrary: [] });
  assert.equal(variations.size, 1);
  assert.equal(campaign.nome, "Outro");
  assert.equal(clipLibrary.length, 0);
  a.importar({ variations: [] });
  assert.equal(variations.size, 0);
});
test("marcarMudanca aumenta versão e avisa até o cancelamento da assinatura", () => {
  const a = criarAdsStore();
  const versoes = [];
  const sair = a.aoMudar(() => versoes.push(a.versao()));
  const base = a.versao();
  a.marcarMudanca();
  sair();
  a.marcarMudanca();
  assert.deepEqual(versoes, [base + 1]);
  assert.equal(a.versao(), base + 2);
});
test("API: edições voltam depois de reiniciar", async t => {
  const pastaDados = pastaTemporaria(t);
  const a = await apiTeste(t, { pastaDados });
  const r = await a.api("variations/ad-02", { hookPhrase1: "X" }, "PATCH");
  assert.ok(r.ok);
  a.router.fechar();
  const b = await apiTeste(t, { pastaDados });
  assert.equal((await (await b.api("state")).json()).variations[1].hookPhrase1, "X");
  assert.equal(lerJson(path.join(pastaDados, "estudio.json")).formato, 1);
});
const salvarMistura = (url, mistura) => fetch(url + "/api/config", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mistura }),
});
test("a proporção escolhida volta após reiniciar e orienta as próximas sugestões de cenas", async t => {
  const pastaDados = pastaTemporaria(t);
  const a = await apiTeste(t, { pastaDados });
  const mistura = { realPct: 55, motionPct: 15, iaPct: 30 };
  assert.ok((await salvarMistura(a.url, { ...mistura, campoEstranho: "descartar" })).ok);
  a.router.fechar();
  assert.deepEqual(lerJson(path.join(pastaDados, "estudio.json")).mistura, mistura);
  const partes = [];
  const b = await apiTeste(t, { pastaDados, rodarIa: async entrada => {
    partes.push(entrada.partes);
    return { texto: "Exemplo" };
  } });
  assert.deepEqual((await (await fetch(b.url + "/api/config")).json()).mistura, mistura);
  assert.equal((await b.api("chat", { texto: "Sugerir cenas" })).status, 202);
  assert.match(partes[0].contexto, /55% de filmagens reais, 15% de animações e 30% de clipes de IA/);
  assert.doesNotMatch(partes[0].contexto, /descartar/);
});
test("salvar proporções inválidas ou sem espaço conserva a última escolha", async t => {
  const pastaDados = pastaTemporaria(t);
  const { url } = await apiTeste(t, { pastaDados });
  const mistura = { realPct: 40, motionPct: 20, iaPct: 40 };
  assert.ok((await salvarMistura(url, mistura)).ok);
  for (const campos of [{ realPct: 80, motionPct: 30 }, { realPct: "20", motionPct: 5 }, { realPct: 40 }, null]) {
    assert.equal((await salvarMistura(url, campos)).status, 400);
  }
  const alvo = path.join(pastaDados, "estudio.json.tmp");
  fs.mkdirSync(alvo);
  try {
    assert.equal((await salvarMistura(url, { realPct: 30, motionPct: 15 })).status, 503);
    assert.deepEqual((await (await fetch(url + "/api/config")).json()).mistura, mistura);
    assert.deepEqual(lerJson(path.join(pastaDados, "estudio.json")).mistura, mistura);
  } finally { fs.rmdirSync(alvo); }
});
test("API: sem pastaDados trabalha em memória", async t => {
  const a = await apiTeste(t);
  await a.api("campaign", { nome: "Só na memória" }, "PATCH");
  a.router.fechar();
  const b = await apiTeste(t);
  assert.notEqual((await (await b.api("state")).json()).campaign.nome, "Só na memória");
});
test("API: ao confirmar a edição e a preferência, ambas já estão em disco", async t => {
  const arq = arquivo(t);
  const { api } = await apiTeste(t, { pastaDados: path.dirname(arq) });
  assert.ok((await api("variations/ad-02", { hookPhrase1: "Nova edição" }, "PATCH")).ok);
  assert.equal(lerJson(arq)?.ads.variations[1].hookPhrase1, "Nova edição");
  assert.ok((await api("ias/config", { ordem: ["codex", "claude"] })).ok);
  assert.equal(lerJson(arq).ias.ordem[0], "codex");
});
test("API: falha no disco não confirma a edição nem inicia a IA", async t => {
  const arq = arquivo(t);
  let iniciou = false;
  const { api } = await apiTeste(t, { pastaDados: path.dirname(arq), rodarIa: async () => {
    iniciou = true;
    return { texto: "ok" };
  } });
  fs.mkdirSync(arq + ".tmp");
  try {
    const r = await api("variations/ad-02", { hookPhrase1: "Não descartar" }, "PATCH");
    assert.equal(r.status, 503);
    assert.match((await r.json()).erro, /salvar/);
    assert.equal((await api("chat", { texto: "Olá" })).status, 503);
    assert.equal(iniciou, false);
    const estado = await (await api("chat")).json();
    assert.equal(estado.turno, null);
    assert.deepEqual(estado.mensagens, []);
  } finally {
    fs.rmdirSync(arq + ".tmp");
  }
  assert.ok((await api("variations/ad-02", { hookPhrase1: "Não descartar" }, "PATCH")).ok);
  assert.equal(lerJson(arq).ads.variations[1].hookPhrase1, "Não descartar");
});
test("API: dados com estrutura inválida são preservados e não impedem iniciar", async t => {
  const arq = arquivo(t);
  fs.writeFileSync(arq, JSON.stringify({ formato: 1, ads: { variations: [null] } }));
  const { api } = await apiTeste(t, { pastaDados: path.dirname(arq) });
  assert.equal((await (await api("state")).json()).variations.length, 5);
  assert.ok(fs.readdirSync(path.dirname(arq)).some(n => n.startsWith("estudio.json.corrompido-")));
});
test("arquivo legível com valor incompatível com o motor é preservado sem quebrar a campanha", async t => {
  const arq = arquivo(t);
  const ads = criarAdsStore().exportar();
  ads.variations[0].framework = {};
  const original = JSON.stringify({ formato: 1, ads });
  fs.writeFileSync(arq, original);
  const { api } = await apiTeste(t, { pastaDados: path.dirname(arq) });
  const res = await api("state");
  assert.ok(res.ok);
  assert.equal((await res.json()).variations.length, 5);
  const copia = fs.readdirSync(path.dirname(arq)).find(n => n.startsWith("estudio.json.corrompido-"));
  assert.equal(fs.readFileSync(path.join(path.dirname(arq), copia), "utf8"), original);
});
test("validação protege os tipos das telas, os ids, a conversa e as sessões", () => {
  const base = { formato: 1, ads: criarAdsStore().exportar(), conversa: { mensagens: [], pedidos: [], sessoes: {} } };
  assert.ok(dadosValidos(base));
  for (const mudar of [
    d => { d.ads.variations[2].audio.masterLufs = "alto"; },
    d => { d.ads.variations[2].hookPhrase2 = {}; },
    d => { d.ads.variations[1].id = "ad-01"; },
    d => { d.ads.proofRecordings[0].ofertas = {}; },
    d => { d.ads.higgsfield.takes.push(null); },
    d => { d.conversa.mensagens.push({ id: "m1", quem: "ia", texto: "", turnoId: "id", atividades: {} }); },
    d => { d.conversa.sessoes.codex = ["opção"]; },
    d => { d.conversa.sessoes.claude = "--invalido"; },
  ]) {
    const dados = structuredClone(base);
    mudar(dados);
    assert.equal(dadosValidos(dados), false, String(mudar));
  }
});
test("interromper uma simulação não deixa progresso sem tarefa nem altera o estado salvo", async t => {
  const { api } = await apiTeste(t);
  const antes = (await (await api("state")).json()).variations[0];
  const leitor = (await api("render-stream?ids=ad-01")).body.pipeThrough(new TextDecoderStream()).getReader();
  assert.match((await leitor.read()).value, /progress/);
  await leitor.cancel();
  await esperar(260);
  const depois = (await (await api("state")).json()).variations[0];
  assert.deepEqual([depois.status, depois.renderProgress], [antes.status, antes.renderProgress]);
});
test("ao importar, a simulação interrompida vira rascunho e pode recomeçar", () => {
  const store = criarAdsStore();
  const dados = store.exportar();
  Object.assign(dados.variations[1], { status: "renderizando", renderProgress: 20 });
  store.importar(dados);
  assert.equal(store.variations.get("ad-02").status, "rascunho");
  assert.equal(store.variations.get("ad-02").renderProgress, 0);
});
test("metadados inválidos não podem tornar uma campanha salva ilegível", async t => {
  const pastaDados = pastaTemporaria(t);
  const { api, router } = await apiTeste(t, { pastaDados });
  assert.ok((await api("campaign", { nome: "Campanha que precisa voltar" }, "PATCH")).ok);
  const original = await (await api("state")).json();
  for (const [rota, corpo] of [
    ["clips", { duracaoSec: "abc" }], ["clips", { licenca: {} }], ["clips", { categoria: [] }],
    ["higgsfield/generate", { durationSec: "Infinity" }], ["higgsfield/generate", { model: {} }],
    ["higgsfield/generate", { mode: [] }],
  ]) {
    assert.equal((await api(rota, corpo)).status, 400, JSON.stringify(corpo));
  }
  router.fechar();
  const b = await apiTeste(t, { pastaDados });
  const recarregada = await (await b.api("state")).json();
  assert.equal(recarregada.campaign.nome, original.campaign.nome);
  assert.equal(recarregada.clipLibrary.length, original.clipLibrary.length);
  assert.equal(recarregada.higgsfield.credits, original.higgsfield.credits);
});

test("uma conversa inválida é preservada à parte sem apagar a campanha nem a mistura", async t => {
  const arq = arquivo(t);
  const ads = criarAdsStore().exportar();
  ads.campaign.nome = "Esta campanha precisa continuar";
  const original = JSON.stringify({ formato: 1, ads, mistura: { realPct: 55, motionPct: 15, iaPct: 30 },
    conversa: { sessoes: {}, pedidos: [], mensagens: [{
      id: "test", quem: "ia", texto: "Teste", turnoId: "n", quando: "2026-01-01",
      atividades: [{ id: "p", nome: "perguntar", rotulo: "Escolha", escolha: { pergunta: {}, opcoes: [null, 1] } }],
    }] } });
  fs.writeFileSync(arq, original);
  const { api, router } = await apiTeste(t, { pastaDados: path.dirname(arq) });
  assert.equal((await (await api("state")).json()).campaign.nome, ads.campaign.nome);
  assert.match((await (await api("chat")).json()).mensagens.at(-1).texto, /histórico/);
  router.fechar();
  const copia = fs.readdirSync(path.dirname(arq)).find(n => n.startsWith("estudio.json.historico-"));
  assert.equal(fs.readFileSync(path.join(path.dirname(arq), copia), "utf8"), original);
  const dados = lerJson(arq);
  assert.ok(dadosValidos(dados));
  assert.equal(dados.mistura.realPct, 55);
});

test("a produção da conversa volta após reiniciar e um registro desconhecido é devolvido ao disco sem aparecer no chat", async t => {
  const cid = randomUUID(), segredo = "C:/Users/privado/segredo.png";
  const valida = passo(iniciarProducao(cid, randomUUID(), criarDirecao(criarAdsStore(), pedidoOrbital())), { tipo: "prever", revisao: 1 });
  const futura = { v: 99, conversaId: cid, caminho: segredo };
  for (const producao of [valida, futura]) {
    const pastaDados = pastaTemporaria(t), arq = path.join(pastaDados, "estudio.json");
    const conversa = { id: cid, titulo: "Vinheta", fixada: false, pedidos: [], sessoes: {}, producao,
      mensagens: [{ id: "m1", quem: "ia", texto: "Pronto", turnoId: "t1", quando: "2026-01-01T00:00:00.000Z" }] };
    fs.writeFileSync(arq, JSON.stringify({ formato: 1, ads: criarAdsStore().exportar(), conversa }));
    const a = await apiTeste(t, { pastaDados });
    const publico = await (await a.api("chat")).json();
    assert.equal(publico.mensagens.at(-1).texto, "Pronto");
    assert.equal(publico.producaoIndisponivel, producao === futura);
    assert.equal(JSON.stringify(publico).includes("segredo"), false);
    a.router.fechar();
    const gravado = lerJson(arq);
    assert.ok(dadosValidos(gravado));
    assert.deepEqual(gravado.conversa.producao, producao);
  }
});

test("salvar a produção por HTTP dá o mesmo recibo antes e depois de reiniciar, sem cópia nova nem trabalho na fila", async t => {
  const cid = randomUUID(), pastaDados = pastaTemporaria(t), arq = path.join(pastaDados, "estudio.json");
  const producao = passo(iniciarProducao(cid, randomUUID(), criarDirecao(criarAdsStore(), pedidoOrbital())), { tipo: "prever", revisao: 1 });
  fs.writeFileSync(arq, JSON.stringify({ formato: 1, ads: criarAdsStore().exportar(),
    conversa: { id: cid, titulo: "Vinheta", fixada: false, pedidos: [], sessoes: {}, producao,
      mensagens: [{ id: "m1", quem: "ia", texto: "Pronto", turnoId: "t1", quando: "2026-01-01T00:00:00.000Z" }] } }));
  const corpo = { producaoId: producao.producaoId, revisao: producao.revisao, pedidoId: randomUUID(), conversaId: cid };
  const opcoes = { pastaDados, recursosProducao: { direcao: true } };
  const a = await apiTeste(t, opcoes);
  const antes = (await (await a.api("chat/montagens")).json()).length;
  // Campos que o cliente não pode escolher e identidades que não batem não criam nada.
  for (const extra of [{ plano: {} }, { aprovar: true }, { formatos: ["9:16"] }, { credito: 1 }])
    assert.equal((await a.api("chat/producao/salvar", { ...corpo, ...extra })).status, 400, JSON.stringify(extra));
  assert.equal((await a.api("chat/producao/salvar", { ...corpo, pedidoId: "x" })).status, 400);
  assert.equal((await a.api("chat/producao/salvar", { ...corpo, conversaId: undefined })).status, 400);
  assert.equal((await a.api("chat/producao/salvar", { ...corpo, conversaId: randomUUID() })).status, 409);
  assert.equal((await a.api("chat/producao/salvar", { ...corpo, producaoId: randomUUID() })).status, 409);
  assert.equal((await (await a.api("chat/montagens")).json()).length, antes);
  const primeiro = await a.api("chat/producao/salvar", corpo);
  assert.equal(primeiro.status, 200);
  const recibo = await primeiro.json();
  assert.deepEqual(Object.keys(recibo).sort(), ["id", "versao"]);
  assert.deepEqual(await (await a.api("chat/producao/salvar", corpo)).json(), recibo);
  assert.equal((await a.api("chat/producao/salvar", { ...corpo, pedidoId: randomUUID() })).status, 409);
  assert.equal((await (await a.api("gravacoes")).json()).trabalhos.length, 0);
  a.router.fechar();
  const gravado = lerJson(arq);
  assert.ok(dadosValidos(gravado));
  assert.equal(gravado.conversa.producao.fase, "salva");
  assert.equal(gravado.ads.variations.length, antes + 1);
  const b = await apiTeste(t, opcoes);
  assert.deepEqual(await (await b.api("chat/producao/salvar", corpo)).json(), recibo);
  assert.equal((await (await b.api("chat/montagens")).json()).length, antes + 1);
  assert.equal((await (await b.api("chat/montagens/" + recibo.id)).json()).aprovadaEm, null);
  assert.equal((await (await b.api("gravacoes")).json()).trabalhos.length, 0);
  b.router.fechar();
  const recuperacao = await apiTeste(t, { pastaDados });
  assert.deepEqual(await (await recuperacao.api("chat/producao/salvar", corpo)).json(), recibo);
  assert.equal((await (await recuperacao.api("chat/montagens")).json()).length, antes + 1);
});

test("a rede e a chave desligada recusam salvar a produção antes de tocar na campanha", async t => {
  const cid = randomUUID(), r = { producaoId: randomUUID(), revisao: 1, pedidoId: randomUUID(), conversaId: cid };
  const rede = await apiTeste(t, { aberto: true, recursosProducao: { direcao: true } });
  assert.equal((await rede.api("chat/producao/salvar", r)).status, 403);
  // Sem a chave, a produção não cria cópia nova, mesmo com um registro no disco.
  const pastaDados = pastaTemporaria(t), arq = path.join(pastaDados, "estudio.json");
  const producao = passo(iniciarProducao(cid, randomUUID(), criarDirecao(criarAdsStore(), pedidoOrbital())), { tipo: "prever", revisao: 1 });
  fs.writeFileSync(arq, JSON.stringify({ formato: 1, ads: criarAdsStore().exportar(),
    conversa: { id: cid, titulo: "V", fixada: false, pedidos: [], sessoes: {}, producao,
      mensagens: [{ id: "m1", quem: "ia", texto: "Pronto", turnoId: "t1", quando: "2026-01-01T00:00:00.000Z" }] } }));
  const sem = await apiTeste(t, { pastaDados });
  const antes = (await (await sem.api("chat/montagens")).json()).length;
  assert.equal((await sem.api("chat/producao/salvar", { ...r, producaoId: producao.producaoId })).status, 403);
  assert.equal((await (await sem.api("chat/montagens")).json()).length, antes);
});

const vinculo = { id: "cinetic-studio", nome: "Cinetic Studio", licenca: "MIT", revisao: "abc123", operacoes: ["efeito"] };
const mensagemComAnexo = skills => ({ id: "m1", quem: "voce", texto: "Oi", turnoId: "t1", quando: "2026-01-01T00:00:00.000Z", skills });

test("limparAnexos guarda só descritores completos e conta os ilegíveis sem tocar no original", () => {
  const entrada = [mensagemComAnexo([vinculo]), mensagemComAnexo("x"), mensagemComAnexo([{ ...vinculo, texto: "instrução" }]),
    mensagemComAnexo([]), mensagemComAnexo(Array(4).fill(vinculo)), mensagemComAnexo([vinculo, vinculo]), { ...mensagemComAnexo(), skills: undefined }];
  const antes = structuredClone(entrada);
  const { mensagens, ignorados } = limparAnexos(entrada);
  assert.deepEqual(entrada, antes);
  assert.deepEqual(mensagens[0].skills, [vinculo]);
  assert.notEqual(mensagens[0].skills[0], vinculo);
  assert.deepEqual(mensagens.slice(1).map(m => "skills" in m), Array(6).fill(false));
  assert.deepEqual(mensagens.map(m => m.texto), Array(7).fill("Oi"));
  assert.equal(ignorados, 4);
});

test("um anexo de skill ilegível no arquivo não reprova a conversa nem a campanha", async t => {
  const pastaDados = pastaTemporaria(t), arq = path.join(pastaDados, "estudio.json");
  const conversa = { id: randomUUID(), titulo: "Anexos", fixada: false, pedidos: [], sessoes: {},
    mensagens: [mensagemComAnexo([vinculo]), { ...mensagemComAnexo("x"), id: "m2" }, { id: "m3", quem: "ia", texto: "Pronto", turnoId: "t1", quando: "2026-01-01T00:00:00.000Z" }] };
  const dados = { formato: 1, ads: criarAdsStore().exportar(), conversa };
  assert.ok(dadosValidos(dados));
  fs.writeFileSync(arq, JSON.stringify(dados));
  const a = await apiTeste(t, { pastaDados });
  const publico = await (await a.api("chat")).json();
  a.router.fechar();
  assert.deepEqual(publico.mensagens.map(m => m.texto), ["Oi", "Oi", "Pronto"]);
  assert.deepEqual(publico.mensagens[0].skills, [vinculo]);
  assert.equal("skills" in publico.mensagens[1], false);
  assert.equal(fs.readdirSync(pastaDados).some(n => n.includes("corrompido") || n.includes("historico-")), false);
});

test("anexos com o id mais longo da biblioteca passam, acima disso são ignorados", () => {
  const longo = { ...vinculo, id: "x".repeat(120) };
  const { mensagens, ignorados } = limparAnexos([mensagemComAnexo([longo]), mensagemComAnexo([{...longo, id:longo.id+"x"}])]);
  assert.deepEqual(mensagens[0].skills,[longo]);
  assert.equal(ignorados, 1);
});
