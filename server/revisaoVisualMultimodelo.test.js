import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { apiTeste, pastaTemporaria } from "./apoioTeste.js";
import { criarAdsStore } from "./adsStore.js";
import { criarDirecao } from "./direcaoCriativa.js";
import { iniciarProducao, passo } from "./producao.js";
import { pedidoOrbital } from "./exemploProducaoTeste.js";
import { programaVinil } from "./exemploMotionTeste.js";
import { programarCena } from "./montagem.js";
import { exemploCena3d } from "../interface/src/studio/cena3d.js";

const executar = promisify(execFile);
const scriptQa = fileURLToPath(new URL("../scripts/qa-revisao-visual.mjs", import.meta.url));
const capacidades = { direcao: true, motion: true };
const jpg = n => Buffer.from([255, 216, 255, 224, 0, 1, n, 255, 217]).toString("base64");
const tridimensional = () => ({ v: 2, cena3d: exemploCena3d(), escolha: { motor: "raea", versao: "0.2.0", motivo: "Luz no objeto" } });

const catalogosPadrao = () => ({
  pi: [
    { id: "openai-codex/gpt-6.3-astra", nome: "Astra", esforcos: [], revisaoVisual: true },
    { id: "github-copilot/texto", nome: "Texto", esforcos: [] },
  ],
  opencode: [
    { id: "opencode/nemotron-3.5-super-vl-free", nome: "Nemotron", esforcos: [], revisaoVisual: true },
    { id: "opencode/texto-free", nome: "Texto", esforcos: [] },
  ],
  claude: [
    { id: "opus", nome: "Opus 5.5", esforcos: ["medium"], revisaoVisual: true },
    { id: "sonnet", nome: "Sonnet 5.5", esforcos: ["medium", "high"], revisaoVisual: true },
    { id: "haiku-texto", nome: "Haiku Texto", esforcos: ["low"] },
  ],
  codex: [
    { id: "gpt-6.3-astra", nome: "GPT-6.3 Astra", esforcos: ["medium", "high"], revisaoVisual: true },
    { id: "gpt-texto", nome: "GPT Texto", esforcos: ["medium"] },
  ],
  gemini: [
    { id: "gemini-4-neon", nome: "Gemini 4 Neon", esforcos: ["low", "high"], revisaoVisual: true },
    { id: "gemini-texto", nome: "Gemini Texto", esforcos: ["low"] },
  ],
});

const selecoesCompativeis = [
  { ia: "pi", modelo: "openai-codex/gpt-6.3-astra", esforco: "", nomeEsperado: /Pi · Astra/ },
  { ia: "opencode", modelo: "opencode/nemotron-3.5-super-vl-free", esforco: "", nomeEsperado: /OpenCode · Nemotron/ },
  { ia: "claude", modelo: "opus", esforco: "medium", nomeEsperado: /Opus 5\.5/ },
  { ia: "claude", modelo: "sonnet", esforco: "high", nomeEsperado: /Sonnet 5\.5/ },
  { ia: "codex", modelo: "gpt-6.3-astra", esforco: "high", nomeEsperado: /GPT-6\.3 Astra/ },
  { ia: "gemini", modelo: "gemini-4-neon", esforco: "high", nomeEsperado: /Gemini 4 Neon/ },
];

function previa(pasta, programa = programaVinil()) {
  const ads = criarAdsStore();
  const dados = criarDirecao(ads, pedidoOrbital());
  dados.entrada.plano = programarCena(dados.entrada.plano, "c1", programa);
  const id = randomUUID();
  const producao = passo(iniciarProducao(id, randomUUID(), dados), { tipo: "prever", revisao: 1 });
  const conversa = {
    id, titulo: "Orbital", fixada: false, pedidos: [], sessoes: {}, avisos: [], producao,
    mensagens: ["voce", "ia"].map(quem => ({ id: randomUUID(), quem, texto: "NÃO COMPARTILHAR", turnoId: randomUUID(), quando: new Date().toISOString() })),
  };
  writeFileSync(join(pasta, "estudio.json"), JSON.stringify({ formato: 1, ads: ads.exportar(), conversa }));
}

async function montar(t, { programa, estados = {}, catalogos = catalogosPadrao(), revisarPor = {}, capturar } = {}) {
  const pastaDados = pastaTemporaria(t);
  previa(pastaDados, programa);
  const envios = [], capturas = [], redirecionamentos = [];
  const duble = id => ({
    estado: async () => (typeof estados[id] === "function" ? estados[id]() : estados[id])
      ?? { instalada: true, versao: "1.2.3", logada: true, metodo: "assinatura" },
    modelos: async () => (typeof catalogos[id] === "function" ? catalogos[id]() : catalogos[id]),
    rodar: async op => {
      redirecionamentos.push({ provedor: id, op });
      throw new Error("não deveria redirecionar para rodar()");
    },
    revisar: async dados => {
      dados.antesDeEnviar();
      envios.push({ provedor: id, ...dados });
      return revisarPor[id]
        ? revisarPor[id](dados)
        : JSON.stringify({ parecer: "Ajuste visual legível.", ajuste: { forma: 1, cor: "#90ACDE" } });
    },
  });
  const adaptadores = Object.fromEntries(Object.keys(catalogos).map(id => [id, duble(id)]));
  const { api, url, router } = await apiTeste(t, {
    pastaDados,
    recursosProducao: capacidades,
    capturarQuadros: async dados => {
      capturas.push(dados);
      return capturar ? capturar(dados) : dados.frames.map(jpg);
    },
    adaptadores,
  });
  const { conversaId } = await (await api("chat")).json();
  const abrir = async () => (await api("chat/producao?conversaId=" + conversaId)).json();
  const atual = await abrir();
  const headers = { Origin: url, "Sec-Fetch-Site": "same-origin" };
  const post = (acao, corpo, cabecalhos = headers) =>
    api("chat/revisao-visual/" + acao, { conversaId, ...corpo }, "POST", cabecalhos);
  const pedidoBase = selecao => ({ conversaId, producaoId: atual.producaoId, revisao: atual.revisao, cenaId: "c1", selecao });
  return { conversaId, atual, abrir, api, router, pastaDados, post, pedidoBase, envios, capturas, redirecionamentos, estados, catalogos };
}

async function ok(r) {
  const dados = await r.json();
  assert.equal(r.status, 200, JSON.stringify(dados).slice(0, 220));
  return dados;
}

async function falha(r, status, code) {
  const dados = await r.json().catch(() => ({}));
  assert.equal(r.status, status, JSON.stringify(dados).slice(0, 220));
  if (code) assert.equal(dados.code, code);
  return dados;
}

test("catálogo HTTP expõe revisaoVisual:true apenas para modelos compatíveis", async t => {
  const { api } = await montar(t);
  for (const [id, compativeis, textOnly] of [
    ["claude", ["opus", "sonnet"], ["haiku-texto"]],
    ["codex", ["gpt-6.3-astra"], ["gpt-texto"]],
    ["gemini", ["gemini-4-neon"], ["gemini-texto"]],
    ["pi", ["openai-codex/gpt-6.3-astra"], ["github-copilot/texto"]],
    ["opencode", ["opencode/nemotron-3.5-super-vl-free"], ["opencode/texto-free"]],
  ]) {
    const { modelos } = await ok(await api("ias/" + id + "/modelos"));
    for (const mid of compativeis) {
      const item = modelos.find(m => m.id === mid);
      assert.ok(item, `${id}:${mid} ausente`);
      assert.equal(item.revisaoVisual, true, `${id}:${mid} deveria expor revisaoVisual:true`);
    }
    for (const mid of textOnly) {
      const item = modelos.find(m => m.id === mid);
      assert.ok(item, `${id}:${mid} ausente`);
      assert.equal(Object.hasOwn(item, "revisaoVisual"), false, `${id}:${mid} não deveria expor revisaoVisual`);
    }
  }
});

for (const { ia, modelo, esforco, nomeEsperado } of selecoesCompativeis) {
  test(`fluxo HTTP completo para ${ia}/${modelo}: prepara, envia imagem ao mesmo adaptador, aceita e reverte`, async t => {
    const ambiente = await montar(t, {
      capturar: async ({ frames }) => frames.length === 4 ? [jpg(1), jpg(1), jpg(1), jpg(2)] : frames.map(() => jpg(3)),
    });
    const selecao = { ia, modelo, esforco };
    const preparoRes = await ambiente.post("preparar", ambiente.pedidoBase(selecao));
    const { chave, modelo: nomeRetornado, quadros, tentativa } = await ok(preparoRes);
    assert.equal(preparoRes.headers.get("cache-control"), "no-store");
    assert.match(chave, /^[a-f0-9-]{36}$/);
    assert.match(nomeRetornado, nomeEsperado);
    assert.equal(tentativa, 1);
    assert.deepEqual(quadros.map(q => q.quadro), [0, 44, 89, 90]);
    assert.equal(ambiente.envios.length, 0);
    assert.equal(ambiente.redirecionamentos.length, 0);

    const analise = await ok(await ambiente.post("analisar", { chave, autorizar: true }));
    assert.equal(analise.alterou, true);
    assert.equal(ambiente.envios.length, 1);
    assert.equal(ambiente.redirecionamentos.length, 0);
    assert.equal(ambiente.envios[0].provedor, ia);
    assert.deepEqual(ambiente.envios[0].selecao, selecao);
    const blocos = JSON.parse(ambiente.envios[0].entrada).message.content;
    assert.deepEqual(blocos.filter(b => b.type === "image").map(b => b.source.data), [jpg(1), jpg(2)]);
    assert.doesNotMatch(ambiente.envios[0].entrada, /NÃO COMPARTILHAR|Abertura|Noite Orbital|\.json|cinetic/);
    assert.deepEqual((await ambiente.abrir()).entrada, ambiente.atual.entrada);

    const recibo = await ok(await ambiente.post("aceitar", { chave }));
    assert.deepEqual(await ok(await ambiente.post("aceitar", { chave })), recibo);
    const aplicada = await ambiente.abrir();
    const esperado = structuredClone(ambiente.atual.entrada);
    esperado.plano.cenas[0].composicao.formas[0].cor = "#90ACDE";
    assert.deepEqual(aplicada.entrada, esperado);
    assert.deepEqual(aplicada.anterior.entrada, ambiente.atual.entrada);

    const descarte = await ambiente.api("chat/producao/descartar", {
      conversaId: ambiente.conversaId,
      producaoId: ambiente.atual.producaoId,
      revisao: aplicada.revisao,
    });
    assert.equal(descarte.status, 200);
    const restaurada = await ambiente.abrir();
    assert.deepEqual(restaurada.entrada, ambiente.atual.entrada);
    assert.deepEqual(restaurada.revisoesVisuais, [{ cenaId: "c1", total: 1 }]);
    assert.equal(ambiente.redirecionamentos.length, 0);
  });
}

test("recusa modelos text-only, revisaoVisual:false, automático, esforço incompatível e leitura em todos os provedores", async t => {
  const catalogos = catalogosPadrao();
  catalogos.codex.push({ id: "gpt-falso", nome: "GPT Falso", esforcos: ["medium"], revisaoVisual: false });
  const { post, pedidoBase, capturas, envios, redirecionamentos } = await montar(t, { catalogos });
  const recusadas = [
    { ia: "pi", modelo: "github-copilot/texto", esforco: "" },
    { ia: "opencode", modelo: "opencode/texto-free", esforco: "" },
    { ia: "claude", modelo: "haiku-texto", esforco: "low" },
    { ia: "codex", modelo: "gpt-texto", esforco: "medium" },
    { ia: "codex", modelo: "gpt-falso", esforco: "medium" },
    { ia: "gemini", modelo: "gemini-texto", esforco: "low" },
    { ia: "claude", modelo: "", esforco: "" },
    { ia: "codex", modelo: "", esforco: "" },
    { ia: "codex", modelo: "inexistente", esforco: "medium" },
    { ia: "gemini", modelo: "gemini-4-neon", esforco: "max" },
    { ia: "codex", modelo: "gpt-6.3-astra", esforco: "medium", permissao: "leitura" },
    { ia: "codex", modelo: "gpt-texto", esforco: "medium", revisaoVisual: true },
  ];
  for (const selecao of recusadas) {
    await falha(await post("preparar", pedidoBase(selecao)), 403, "SEM_VISAO");
  }
  assert.equal(capturas.length, 0);
  assert.equal(envios.length, 0);
  assert.equal(redirecionamentos.length, 0);
});

test("backend recusa contas sem assinatura, desligadas, deslogadas ou desconectadas sem enviar a outra IA", async t => {
  for (const { ia: id, modelo, esforco } of selecoesCompativeis) {
    for (const estado of [
      { instalada: true, logada: true, metodo: "chave" },
      { instalada: true, logada: false, metodo: null },
      { instalada: false, logada: false, metodo: null },
    ]) {
      const { post, pedidoBase, capturas, envios, redirecionamentos } = await montar(t, { estados: { [id]: estado } });
      await falha(await post("preparar", pedidoBase({ ia: id, modelo, esforco })), 403, "SEM_VISAO");
      assert.equal(capturas.length, 0);
      assert.equal(envios.length, 0);
      assert.equal(redirecionamentos.length, 0);
    }
    const desconectado = await montar(t);
    await ok(await desconectado.api("ias/" + id + "/desconectar", { confirmar: true, sairDoPrograma: false }));
    await falha(await desconectado.post("preparar", desconectado.pedidoBase({ ia: id, modelo, esforco })), 403, "SEM_VISAO");
    assert.equal(desconectado.capturas.length, 0);
    assert.equal(desconectado.envios.length, 0);
    assert.equal(desconectado.redirecionamentos.length, 0);
  }
});

test("troca de estado (catálogo perde revisaoVisual) entre preparar e analisar bloqueia envio", async t => {
  let perdeuVisao = false;
  const casoCatalogo = await montar(t, {
    catalogos: {
      ...catalogosPadrao(),
      codex: () => [
        { id: "gpt-6.3-astra", nome: "GPT-6.3 Astra", esforcos: ["medium", "high"], ...(!perdeuVisao && { revisaoVisual: true }) },
      ],
    },
  });
  const p1 = await ok(await casoCatalogo.post("preparar", casoCatalogo.pedidoBase({ ia: "codex", modelo: "gpt-6.3-astra", esforco: "high" })));
  // O seletor tem 5 min de cache. Uma mudança de capacidade vale antes de a pessoa atualizar a tela.
  await ok(await casoCatalogo.api("ias/codex/modelos"));
  perdeuVisao = true;
  await falha(await casoCatalogo.post("analisar", { chave: p1.chave, autorizar: true }), 403, "SEM_VISAO");
  assert.equal(casoCatalogo.envios.length, 0);
  assert.deepEqual((await casoCatalogo.abrir()).revisoesVisuais, casoCatalogo.atual.revisoesVisuais);
  assert.equal(casoCatalogo.redirecionamentos.length, 0);
});

test("troca de estado (conta vira chave ou desconecta) entre preparar e analisar bloqueia envio sem redirecionar", async t => {
  // Conta passa de assinatura para chave antes de analisar
  let mudouParaChave = false;
  const casoLogin = await montar(t, {
    estados: {
      claude: () => ({ instalada: true, versao: "1.2.3", logada: true, metodo: mudouParaChave ? "chave" : "assinatura" }),
    },
  });
  const p2 = await ok(await casoLogin.post("preparar", casoLogin.pedidoBase({ ia: "claude", modelo: "opus", esforco: "medium" })));
  mudouParaChave = true;
  await ok(await casoLogin.api("ias?conferir=1"));
  await falha(await casoLogin.post("analisar", { chave: p2.chave, autorizar: true }), 403, "SEM_VISAO");
  assert.equal(casoLogin.envios.length, 0);
  assert.equal(casoLogin.redirecionamentos.length, 0);

  // Conta é desconectada entre preparar e analisar (exigirLivre() fecha a sessão visual)
  const casoDesconectar = await montar(t);
  const p3 = await ok(await casoDesconectar.post("preparar", casoDesconectar.pedidoBase({ ia: "claude", modelo: "opus", esforco: "medium" })));
  await ok(await casoDesconectar.api("ias/claude/desconectar", { confirmar: true, sairDoPrograma: false }));
  await falha(await casoDesconectar.post("analisar", { chave: p3.chave, autorizar: true }), 409, "DESATUALIZADA");
  assert.equal(casoDesconectar.envios.length, 0);
  assert.equal(casoDesconectar.redirecionamentos.length, 0);
});

test("falha do adaptador escolhido não redireciona nem envia para outra IA", async t => {
  for (const { ia, modelo, esforco } of selecoesCompativeis) {
    const ambiente = await montar(t, {
      programa: tridimensional(),
      revisarPor: { [ia]: async () => { throw new Error("falha simulada com segredo sk-12345678901234"); } },
    });
    const { chave } = await ok(await ambiente.post("preparar", ambiente.pedidoBase({ ia, modelo, esforco })));
    const erro = await falha(await ambiente.post("analisar", { chave, autorizar: true }), 503, "CONECTOR");
    assert.doesNotMatch(JSON.stringify(erro), /sk-12345678901234|segredo/i);
    assert.deepEqual(ambiente.envios.map(e => e.provedor), [ia]);
    assert.equal(ambiente.redirecionamentos.length, 0);
    await falha(await ambiente.post("aceitar", { chave }), 409);
    assert.deepEqual((await ambiente.abrir()).entrada, ambiente.atual.entrada);
  }
});

test("qa-revisao-visual.mjs valida --real sem chamar GPU, navegador ou modelo e sem vazar valores", async () => {
  const invalidos = [
    ["--real"],
    ["--real", "--ia=codex"],
    ["--real", "--modelo=gpt-6.3-astra"],
    ["--real", "--ia=gemini", "--modelo=gpt-6.3-astra"],
    ["--real", "--ia=codex~0000000000000001", "--modelo=gpt-6.3-astra"],
    ["--real", "--ia=outro", "--modelo=abc"],
    ["--real", "--ia=claude", "--modelo=sonnet", "--esforco=invalido"],
    ["--real", "--ia=claude", "--modelo=sonnet", "--api-key=sk-segredo-12345678901234"],
    ["--ia=codex", "--modelo=gpt-6.3-astra"],
    ["--opus", "--real", "--ia=claude", "--modelo=sonnet"],
    ["--real", "--ia=claude", "--modelo=--sk-segredo-12345678901234"],
    ["--real", "--ia=claude", "--modelo=sonnet", "--modelo=opus"],
    ["--real", "--ia=gemini", "--modelo=gemini-4-neon", "--esforco="],
    ["--real", "--ia=claude", "--modelo=sonnet", "--saida="],
  ];
  for (const args of invalidos) {
    let codigo = 0, saida = "";
    try {
      await executar(process.execPath, [scriptQa, ...args], { timeout: 5000 });
    } catch (e) {
      codigo = e.code;
      saida = (e.stdout || "") + "\n" + (e.stderr || "");
    }
    assert.notEqual(codigo, 0, `esperava recusa para ${args.join(" ")}`);
    assert.doesNotMatch(saida, /sk-segredo|12345678901234|IRIS 50/i);
  }
  const salvo = readFileSync(scriptQa, "utf8");
  assert.match(salvo, /--real/);
  assert.match(salvo, /--saida=/);
});
