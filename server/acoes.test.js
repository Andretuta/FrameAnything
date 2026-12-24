import test from "node:test";
import assert from "node:assert/strict";
import { criarAcoes } from "./acoes.js";
import { criarAdsStore } from "./adsStore.js";
import { apiTeste } from "./apoioTeste.js";
import { schemaPrograma } from "../interface/src/studio/programaVisual.js";
import { programaVinil } from "./exemploMotionTeste.js";

const A = { nome: "Capacete", hookPhrase1: "Seu próximo capacete", hookPhrase2: "pode estar por aqui", midLabel1: "Ofertas de hoje", midLabel2: "Compare modelos", barraTexto: "Veja o grupo" };
const B = { ...A, nome: "Manutenção", hookPhrase1: "Trocando a viseira?" };
test("as quatro simulações são explícitas e ver_estado preserva o contrato", async () => {
  const { ads, acoes } = novo();
  assert.deepEqual(ads.getState().simulado, ["render", "higgsfield", "ocr", "clipes"]);
  assert.deepEqual(Object.keys((await acoes.executar("ver_estado", {})).dados).sort(),
    ["avisos_de_repeticao", "campanha", "variacoes"]);
  assert.doesNotMatch(JSON.stringify(ads.getState().higgsfield), /@/);
});
function novo() {
  const ads = criarAdsStore();
  const ev = [];
  return { ads, ev, acoes: criarAcoes({ ads, emitir: e => ev.push(e) }) };
}
test("lista de ações, incluindo as montagens, com descrições e esquemas", () => {
  const lista = novo().acoes.lista();
  assert.deepEqual(lista.map(a => a.nome), ["ver_estado", "ver_variacao", "comparar_variacoes", "listar_opcoes", "perguntar", "solicitar_briefing", "criar_montagem", "planejar_producao", "aplicar_skill", "programar_cena", "editar_campanha",
    "criar_roteiros", "editar_variacao", "aplicar_receita", "editar_cena", "ajustar_montagem", "desfazer_receita",
    "corrigir_variacao", "abrir_tela", "excluir_variacao"]);
  for (const a of lista) {
    assert.ok(a.descricao.length > 10);
    assert.equal(a.entrada.type, "object");
    assert.equal(a.entrada.additionalProperties, false);
  }
});
test("a lista de ações não muda com as três chaves desligadas ou ligadas", () => {
  const nomes = a => a.lista().map(x => x.nome);
  const base = nomes(novo().acoes);
  for (const recursosProducao of [{ direcao: false, skills: false, motion: false }, { direcao: true, skills: true, motion: true }]) {
    const acoes = criarAcoes({ ads: criarAdsStore(), emitir() {}, recursosProducao });
    assert.deepEqual(nomes(acoes), base);
    assert.deepEqual(acoes.recursos, { direcao: recursosProducao.direcao, skills: recursosProducao.skills, motion: recursosProducao.motion });
  }
});
test("leituras ajudam a escolher sem mudar versão", async () => {
  const { ads, acoes } = novo();
  const v = ads.versao();
  assert.equal((await acoes.executar("ver_estado", {})).dados.variacoes.length, 5);
  const item = (await acoes.executar("ver_variacao", { id: "ad-02" })).dados;
  assert.ok(item.qa && item.metaCopy);
  const lista = (await acoes.executar("listar_opcoes", {})).dados;
  for (const k of ["modelos", "provas", "clipes", "trilhas"]) assert.ok(lista[k][0].id);
  assert.equal(ads.versao(), v);
});
test("valida o contrato completo da ação antes de iniciar a proposta ou editar o lote", async () => {
  const { acoes, ads } = novo();
  const schema = acoes.lista().find(a => a.nome === "criar_montagem").entrada;
  const desenho = schema.properties.cenas.items.properties.desenho.enum[0];
  const inicio = { nome: "Protótipo", formato: "16:9", segundos: 4.01, cenas: [{ desenho }] };
  let chamadas = 0;
  const iniciar = () => ++chamadas;
  for (const invalido of [
    { segundos: "4" }, { segundos: 0.3 }, { segundos: 1.001 }, { segundos: Infinity }, { formato: "1:3" },
    { visual: { contraste: 20 } }, { visual: { fundo: "azul" } }, { cenas: [{}] },
    { cenas: [{ desenho, extra: "não consta" }] }, { cenas: [{ desenho, segundos: false }] },
    { cenas: [{ desenho: "incorreto" }] }, { cenas: Array(31).fill({ desenho }) },
  ]) {
    const r = await acoes.executar("criar_montagem", { ...inicio, ...invalido }, { iniciar });
    assert.equal(r.ok, false, JSON.stringify(invalido));
    assert.doesNotMatch(r.erro, /não consta|incorreto/);
  }
  assert.equal(chamadas, 0);
  assert.equal((await acoes.executar("criar_montagem", inicio, { iniciar })).ok, true);
  assert.equal(chamadas, 1);
  assert.equal(ads.versao(), 0);
});
test("comparar variações respeita a ordem, valida o conjunto todo e não altera o lote", async () => {
  const { acoes, ads } = novo();
  const pedido = ids => acoes.executar("comparar_variacoes", { ids });
  const anterior = ads.exportar();
  for (const ids of [[], null, "ad-01", ["AD-02"], ["ad-01", "ad-01"], ["ad-02", "ad-90"],
    Array.from({ length: 11 }, (_, i) => "ad-" + i), [4]]) {
    assert.equal((await pedido(ids)).ok, false);
  }
  const ordem = ["ad-03", "ad-01", "ad-02"];
  const { dados } = await pedido(ordem);
  assert.deepEqual(dados.variacoes.map(v => v.id), ordem);
  assert.equal(dados.variacoes[0].gancho, ads.variations.get("ad-03").hookPhrase1);
  assert.equal(ads.versao(), 0);
  assert.deepEqual(ads.exportar(), anterior);
});
test("criar_roteiros usa os textos enviados e continua a numeração", async () => {
  const { ads, acoes } = novo();
  const r = await acoes.executar("criar_roteiros", { roteiros: [A, B] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.dados.variacoes.map(v => v.code), ["AD-06", "AD-07"]);
  assert.equal(ads.variations.get("ad-06").hookPhrase1, A.hookPhrase1);
  assert.equal(ads.variations.size, 7);
  assert.ok(Array.isArray(r.dados.variacoes[0].problemas));
  assert.equal(ads.versao(), 1);
});
test("lotes da IA e manuais não repetem código nem id após exclusão e importação", () => {
  const { ads } = novo();
  ads.criarVariacoes([A, B]);
  ads.criarVariacoes([A]);
  ads.deleteVariation("ad-02");
  ads.deleteVariation("ad-08");
  const b = criarAdsStore();
  b.importar(ads.exportar());
  assert.equal(b.createAndromedaBatch()[0].code, "AD-09");
  assert.equal(b.criarVariacoes([B])[0].code, "AD-14");
  assert.equal(new Set([...b.variations.values()].map(v => v.code)).size, 12);
  assert.equal(b.variations.size, 12);
});
test("um roteiro inválido recusa todo o lote sem qualquer alteração", async () => {
  const { ads, acoes } = novo();
  const antes = ads.exportar();
  for (const roteiros of [[], Array(11).fill(A), Array(50).fill(A), [A, {}], [null], [{ ...A, nome: " " }],
    [{ ...A, id: "ad-01" }], [{ ...A, hookPhrase1: "x".repeat(121) }], [{ ...A, template: "x" }],
    [{ ...A, clipId: "x" }], [{ ...A, proofId: "x" }]]) {
    const r = await acoes.executar("criar_roteiros", { roteiros });
    assert.equal(r.ok, false);
    assert.ok(r.erro && r.proximo_passo);
    assert.deepEqual(ads.exportar(), antes);
  }
  assert.equal(ads.versao(), 0);
});
test("editar_variacao aplica campos permitidos e informa os ignorados", async () => {
  const { ads, acoes } = novo();
  const r = await acoes.executar("editar_variacao", { id: "ad-02", mudancas: {
    hookPhrase1: "Novo gancho", status: "pronto", id: "zzz", cutSec: "abc",
  } });
  assert.equal(r.ok, true);
  assert.deepEqual(r.dados.ignorados.sort(), ["cutSec", "id", "status"]);
  const v = ads.variations.get("ad-02");
  assert.equal(v.hookPhrase1, "Novo gancho");
  assert.equal(v.id, "ad-02");
  assert.notEqual(v.status, "pronto");
});
test("edição só com campos inválidos não vira sucesso nem modifica o estado", async () => {
  const { ads, acoes } = novo();
  for (const mudancas of [{ id: "x" }, { audio: { masterLufs: "x" } }, { cutSec: NaN }, { typography: [] },
    { proofId: "fora" }, { hookPhrase1: 12 }, { layout: { nested: {} } }, {}]) {
    assert.equal((await acoes.executar("editar_variacao", { id: "ad-01", mudancas })).ok, false);
  }
  assert.equal(ads.versao(), 0);
  assert.equal(ads.variations.get("ad-01").status, "pronto");
});
test("PATCH manual também filtra id, status, dados derivados e tipos inválidos", async t => {
  const { api } = await apiTeste(t);
  const res = await api("variations/ad-02", { id: "ad-99", status: "pronto", cutSec: null,
    qa: {}, renderProgress: 94, voice: { name: "Teste", style: ["x"] }, typography: { highlightColor: "#abc" } }, "PATCH");
  const { variation: v } = await res.json();
  assert.equal(v.id, "ad-02");
  assert.notEqual(v.status, "pronto");
  assert.equal(v.renderProgress, 0);
  assert.equal(v.cutSec, 2.8);
  assert.equal(v.voice.name, "Teste");
  assert.equal(typeof v.voice.style, "number");
  assert.equal(v.typography.highlightColor, "#abc");
});
test("id inválido e ação desconhecida orientam sem alterar a versão", async () => {
  const { ads, acoes } = novo();
  assert.equal((await acoes.executar("editar_variacao", { id: "x", mudancas: { nome: "X" } })).erro,
    "Não existe variação com id 'x'. Chame ver_estado para ver os ids.");
  assert.equal((await acoes.executar("outra", {})).erro, "Ação desconhecida: outra. Use uma das ações da lista.");
  assert.equal(ads.versao(), 0);
});
test("excluir_variacao exige confirmação fora dos argumentos", async () => {
  const { ads, acoes } = novo();
  const args = { id: "ad-03" };
  assert.equal((await acoes.executar("excluir_variacao", { ...args, confirmado: true })).ok, false);
  const r = await acoes.executar("excluir_variacao", args);
  assert.ok(r.ok && r.pendente && ads.variations.has(args.id));
  assert.equal(ads.versao(), 0);
  assert.ok((await acoes.executar("excluir_variacao", args, { confirmado: true })).ok);
  assert.equal(ads.variations.has(args.id), false);
  assert.equal(ads.versao(), 1);
});
test("abrir_tela só navega para telas e ids existentes", async () => {
  const { acoes, ev } = novo();
  for (const tela of ["editor", "x", "constructor"]) assert.equal((await acoes.executar("abrir_tela", { tela })).ok, false);
  assert.ok((await acoes.executar("abrir_tela", { tela: "editor", id: "ad-02" })).ok);
  assert.deepEqual(ev, [{ tipo: "navegar", caminho: "/ads/editor/ad-02" }]);
});
test("editar_campanha é atômica, corrigir_variacao devolve os bloqueios", async () => {
  const { ads, acoes } = novo();
  for (const ruim of [{}, { nome: "X", objetivo: " " }, { nome: "a".repeat(201) }, { nicho: 3 }, { id: "x" }]) {
    assert.equal((await acoes.executar("editar_campanha", ruim)).ok, false);
  }
  assert.notEqual(ads.campaign.nome, "X");
  assert.ok((await acoes.executar("editar_campanha", { nome: "Teste" })).ok);
  const r = await acoes.executar("corrigir_variacao", { id: "ad-04" });
  assert.ok(Array.isArray(r.dados.variacao.problemas));
  assert.equal(ads.versao(), 2);
});
test("toda resposta orienta e o rótulo conta os roteiros", async () => {
  const { acoes } = novo();
  assert.equal(acoes.rotulo("criar_roteiros", { roteiros: [1, 2, 3] }), "Escrevendo 3 roteiros");
  for (const { nome } of acoes.lista()) {
    for (const args of [{}, null, { id: "ad-01" }]) assert.ok((await acoes.executar(nome, args)).proximo_passo);
  }
});
test("aplicar_skill tem esquema fechado e só age pelo retorno privado da conversa", async () => {
  const { acoes, ads } = novo();
  const def = acoes.lista().find(a => a.nome === "aplicar_skill");
  assert.equal(def.tipo, "rascunho");
  assert.equal(def.entrada.additionalProperties, false);
  assert.deepEqual([...def.entrada.required].sort(), ["cenaId", "efeito", "id", "operacao", "skill"]);
  const p = { id: "novo", skill: "cinetic-studio", operacao: "efeito", cenaId: "c2", efeito: "foco" };
  const antes = ads.exportar();
  // Sem o retorno interno a ação global só devolve erro e não toca na campanha.
  const global = await acoes.executar("aplicar_skill", p);
  assert.equal(global.ok, false);
  assert.ok(global.erro && global.proximo_passo);
  assert.deepEqual(ads.exportar(), antes);
  const chamadas = [];
  const aplicarPrivada = (nome, args) => { chamadas.push([nome, args]); return { ok: true, dados: { id: "novo", alterou: true } }; };
  const invalidos = [{ ...p, licenca: "MIT" }, { ...p, revisao: "x" }, { ...p, cmd: "ls" }, { ...p, efeito: " " },
    { ...p, cenaId: "c".repeat(41) }, ...Object.keys(p).map(k => Object.fromEntries(Object.entries(p).filter(([c]) => c !== k)))];
  for (const args of invalidos) assert.equal((await acoes.executar("aplicar_skill", args, { aplicarPrivada })).ok, false, JSON.stringify(args));
  assert.deepEqual(chamadas, []);
  assert.equal((await acoes.executar("aplicar_skill", p, { aplicarPrivada })).ok, true);
  assert.deepEqual(chamadas, [["aplicar_skill", p]]);
  const negado = await acoes.executar("aplicar_skill", p, { aplicarPrivada: () => ({ ok: false, erro: "Cena indisponível." }) });
  assert.deepEqual([negado.ok, negado.erro], [false, "Cena indisponível."]);
  // Outra ação nunca usa o retorno e a campanha global não avança.
  await acoes.executar("ver_estado", {}, { aplicarPrivada });
  assert.equal(chamadas.length, 1);
  assert.equal(ads.versao(), 0);
});

test("programar_cena tem esquema fechado de dados e só age pelo retorno privado da conversa", async () => {
  const { acoes, ads } = novo();
  const def = acoes.lista().find(a => a.nome === "programar_cena");
  assert.equal(def.tipo, "rascunho");
  assert.equal(def.entrada.additionalProperties, false);
  // programa, formas e edicoes são opcionais; a ação exige uma das fontes e confere o resultado expandido.
  assert.deepEqual([...def.entrada.required].sort(), ["cenaId", "id"]);
  assert.deepEqual(Object.keys(def.entrada.properties).sort(), ["camera3d", "cena3d", "cenaId", "edicoes", "formas", "id", "motivo", "motor", "programa"]);
  assert.deepEqual(def.entrada.properties.programa, schemaPrograma);
  assert.deepEqual(def.entrada.properties.id.enum, ["novo"]);
  const p = { id: "novo", cenaId: "c1", programa: programaVinil() };
  const antes = ads.exportar();
  const global = await acoes.executar("programar_cena", p);
  assert.equal(global.ok, false);
  assert.ok(global.erro && global.proximo_passo);
  assert.deepEqual(ads.exportar(), antes);
  const chamadas = [];
  const aplicarPrivada = (nome, args) => { chamadas.push([nome, args]); return { ok: true, dados: { cenaId: "c1", formas: 6, versao: 1 } }; };
  const invalidos = [{ ...p, arquivo: "x" }, { ...p, id: "ad-01" }, { ...p, cenaId: " " }, { ...p, cenaId: "c".repeat(41) },
    { ...p, programa: { ...p.programa, script: "x" } }, { ...p, programa: { v: 1, formas: [] } },
    { ...p, programa: { v: 1, formas: [{ ...p.programa.formas[0], cor: "red" }] } },
    ...Object.keys(p).map(k => Object.fromEntries(Object.entries(p).filter(([c]) => c !== k)))];
  for (const args of invalidos) assert.equal((await acoes.executar("programar_cena", args, { aplicarPrivada })).ok, false, JSON.stringify(args));
  assert.deepEqual(chamadas, []);
  assert.equal((await acoes.executar("programar_cena", p, { aplicarPrivada })).ok, true);
  assert.deepEqual(chamadas, [["programar_cena", p]]);
  const negado = await acoes.executar("programar_cena", p, { aplicarPrivada: () => ({ ok: false, erro: "Cena indisponível." }) });
  assert.deepEqual([negado.ok, negado.erro], [false, "Cena indisponível."]);
  await acoes.executar("ver_estado", {}, { aplicarPrivada });
  assert.equal(chamadas.length, 1);
  assert.equal(ads.versao(), 0);
});

test("programar_cena expande a escrita curta e só entrega ao rascunho o programa v1 validado", async () => {
  const { acoes } = novo();
  const chamadas = [];
  const aplicarPrivada = (nome, args) => { chamadas.push(args); return { ok: true, dados: { cenaId: args.cenaId, formas: args.programa.formas.length, versao: 1 } }; };
  const base = { id: "novo", cenaId: "c1" };
  const r = await acoes.executar("programar_cena", { ...base, formas: [
    { tipo: "disco", cor: "#16171A", raio: 420 },
    { tipo: "retangulo", cor: "#FFFFFF", largura: 6, altura: 30, chaves: [[0, 0, -400]], repetir: { n: 4 } }] }, { aplicarPrivada });
  assert.equal(r.ok, true, r.erro);
  assert.deepEqual(r.dados, { cenaId: "c1", formas: 5, versao: 1 });
  assert.deepEqual(Object.keys(chamadas[0]).sort(), ["cenaId", "id", "programa"]);
  assert.equal(chamadas[0].programa.v, 1);
  assert.deepEqual(chamadas[0].programa.formas[2].chaves[0], { t: 0, x: 400, y: 0, graus: 90, escala: 1, alpha: 1 });
  // Limites do resultado expandido, campos livres e edição sem arte: nada chega ao rascunho.
  const disco = { tipo: "disco", cor: "#000000", raio: 2 };
  const invalidos = [
    { ...base }, { ...base, programa: programaVinil(), formas: [disco] },
    { ...base, formas: [disco, { ...disco, repetir: { n: 96 } }] },
    { ...base, formas: [{ ...disco, chaves: [[0, 1200]] }] },
    { ...base, formas: [{ ...disco, script: "x" }] }, { ...base, formas: [{ ...disco, html: "<svg/>" }] },
    { ...base, formas: [{ ...disco, raio: 900, chaves: [[0], [1000, 0, 0, 0, 5]] }] },
    { ...base, edicoes: [{ formas: [1], cor: "#000000" }] },
    { ...base, edicoes: [{ formas: [1], codigo: "x" }] },
  ];
  for (const args of invalidos) {
    const falha = await acoes.executar("programar_cena", args, { aplicarPrivada });
    assert.equal(falha.ok, false, JSON.stringify(args));
    assert.ok(falha.erro, JSON.stringify(args));
  }
  assert.equal(chamadas.length, 1);
  const grande = await acoes.executar("programar_cena", { ...base, formas: [{ tipo: "poligono", cor: "#000000",
    pontos: Array.from({ length: 16 }, (_, i) => [i * 10.123, -i * 9.871]),
    chaves: Array.from({ length: 16 }, (_, i) => [i * 60, i * 1.111, -i * 2.222, i * 3.333, 1.111, .555]), repetir: { n: 96 } }] }, { aplicarPrivada });
  assert.match(grande.erro, /bytes e o limite é 98304/);
  // Um mostrador de 60 marcas entra inteiro.
  const mostrador = await acoes.executar("programar_cena", { ...base, formas: [
    { tipo: "retangulo", cor: "#FFFFFF", largura: 6, altura: 30, chaves: [[0, 0, -400]], repetir: { n: 60 } }] }, { aplicarPrivada });
  assert.equal(mostrador.ok, true, mostrador.erro);
  assert.equal(mostrador.dados.formas, 60);
  assert.match((await acoes.executar("programar_cena", { ...base, formas: [{ ...disco, chaves: [[0, 1200]] }] }, { aplicarPrivada })).erro,
    /^No programa expandido: Confira o campo formas\.0\.chaves\.0\.x/);
});
