// Ensaio de GPU em pasta descartável. Por padrão roda em modo simulado.
// Apenas --opus ou --real --ia=codex|gemini|claude --modelo=ID [--esforco=...]
// usam cota de assinatura da conta ativa e enviam os quadros da lente sintética.
// Sem API key, sem troca de perfil, sem outras contas nem projetos.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";

const IAS_REAIS = new Set(["codex", "gemini", "claude"]);
const ESFORCOS_VALIDOS = new Set(["none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra", "persistent"]);
const MODELO_VALIDO = /^[a-z0-9][a-z0-9._:/-]{0,79}$/i;

function limparTexto(texto) {
  if (typeof texto !== "string") return "";
  return texto
    .replace(/(?:sk|rk|pk|key|tok|ai)[-_]?[a-z0-9_-]{12,}/gi, "[redigido]")
    .replace(/\b(?:bearer|token|api[_-]?key|password|secret)\s*[:=]?\s*\S+/gi, "[redigido]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/(?:[A-Za-z]:\\|\/(?:Users|home)\/)[^\s"'`]+/g, "[caminho]")
    .slice(0, 240);
}

function erroArgs(mensagem) {
  console.error(mensagem);
  process.exit(1);
}

function lerOpcoes(argv) {
  const vistas = new Set();
  const opcoes = { opus: false, real: false, refinar: false, ia: "", modelo: "", esforco: "", saida: "" };
  const registrar = chave => {
    if (vistas.has(chave)) erroArgs("Opção duplicada na linha de comando.");
    vistas.add(chave);
  };
  for (const arg of argv) {
    if (arg === "--opus") { registrar("opus"); opcoes.opus = true; continue; }
    if (arg === "--real") { registrar("real"); opcoes.real = true; continue; }
    if (arg === "--refinar") { registrar("refinar"); opcoes.refinar = true; continue; }
    if (arg.startsWith("--ia=")) { registrar("ia"); opcoes.ia = arg.slice(5); continue; }
    if (arg.startsWith("--modelo=")) { registrar("modelo"); opcoes.modelo = arg.slice(9); continue; }
    if (arg.startsWith("--esforco=")) { registrar("esforco"); opcoes.esforco = arg.slice(10); continue; }
    if (arg.startsWith("--saida=")) { registrar("saida"); opcoes.saida = arg.slice(8); continue; }
    erroArgs("Opção inválida ou não suportada. Use --real --ia=codex|gemini|claude --modelo=ID [--esforco=...] [--refinar] [--saida=DIR].");
  }
  if (opcoes.opus && (opcoes.real || vistas.has("ia") || vistas.has("modelo") || vistas.has("esforco"))) {
    erroArgs("Não combine --opus com --real, --ia, --modelo ou --esforco.");
  }
  if (!opcoes.real && (vistas.has("ia") || vistas.has("modelo") || vistas.has("esforco"))) {
    erroArgs("As opções --ia, --modelo e --esforco exigem --real.");
  }
  if (vistas.has("saida") && (!opcoes.saida.trim() || /[\0\r\n]/.test(opcoes.saida))) {
    erroArgs("Valor inválido para --saida.");
  }
  if (opcoes.real) {
    if (!vistas.has("ia") || !vistas.has("modelo")) {
      erroArgs("Com --real, informe --ia=codex|gemini|claude e --modelo=ID.");
    }
    if (!IAS_REAIS.has(opcoes.ia)) {
      erroArgs("Valor inválido para --ia. Use codex, gemini ou claude (sem trocar de perfil).");
    }
    if (!MODELO_VALIDO.test(opcoes.modelo)) {
      erroArgs("Valor inválido para --modelo.");
    }
    if (opcoes.ia === "gemini" && !opcoes.modelo.startsWith("gemini-")) {
      erroArgs("Para --ia=gemini, informe um modelo iniciado por gemini-.");
    }
    if (vistas.has("esforco") && !ESFORCOS_VALIDOS.has(opcoes.esforco)) {
      erroArgs("Valor inválido para --esforco.");
    }
  }
  return opcoes;
}

const opcoes = lerOpcoes(process.argv.slice(2));
// Valide os argumentos antes de carregar o estúdio, abrir a GPU ou consultar as contas.
const { apiTeste, pastaTemporaria } = await import("../server/apoioTeste.js");
const { criarAdsStore } = await import("../server/adsStore.js");
const { criarDirecao } = await import("../server/direcaoCriativa.js");
const { iniciarProducao, passo } = await import("../server/producao.js");
const { pedidoOrbital } = await import("../server/exemploProducaoTeste.js");
const { capturarQuadros } = await import("../server/motores/capturaVisual.js");
const { inspecionarCena3d } = await import("../interface/src/studio/cena3d.js");
const real = opcoes.opus || opcoes.real;
const selecao = opcoes.real
  ? { ia: opcoes.ia, modelo: opcoes.modelo, esforco: opcoes.esforco }
  : { ia: "claude", modelo: "opus", esforco: "medium" };
const origemSelecao = opcoes.opus ? "opus" : opcoes.real ? "real" : "simulado";
const evidencias = [];

function salvar(nome, bytes) {
  if (!opcoes.saida) return;
  const destino = resolve(opcoes.saida);
  mkdirSync(destino, { recursive: true });
  writeFileSync(join(destino, nome), bytes, { flag: "wx" });
  evidencias.push(nome);
}

const amostra = new URL("./amostra-iris-50.json", import.meta.url);
test("IRIS 50 · comparar a lente recortada, aceitar o ajuste de câmera e restaurar a prévia", async t => {
  const inicioEnsaio = performance.now();
  const temposEtapas = [];
  const temposCaptura = [];
  let etapaCaptura = "preparar";
  const pastaDados = pastaTemporaria(t);
  const ads = criarAdsStore(), conversaId = randomUUID(), producaoId = randomUUID();
  const dados = criarDirecao(ads, pedidoOrbital());
  dados.entrada.plano = JSON.parse(readFileSync(amostra, "utf8"));
  dados.formatos = ["4:5"];
  dados.entrada.nome = "IRIS 50";
  const producao = passo(iniciarProducao(conversaId, producaoId, dados), { tipo: "prever", revisao: 1 });
  const conversa = { id: conversaId, titulo: "IRIS 50", fixada: false, pedidos: [], sessoes: {}, avisos: [], producao,
    mensagens: ["voce", "ia"].map(quem => ({ id: randomUUID(), quem, texto: "IRIS", turnoId: randomUUID(), quando: new Date().toISOString() })) };
  writeFileSync(join(pastaDados, "estudio.json"), JSON.stringify({ formato: 1, ads: ads.exportar(), conversa }));
  const simulado = { claude: {
    estado: async () => ({ instalada: true, versao: "1.2.3", logada: true, metodo: "assinatura" }),
    modelos: async () => [{ id: "opus", nome: "Opus 5.5", esforcos: ["medium"], revisaoVisual: true }],
    revisar: async ({ antesDeEnviar }) => {
      antesDeEnviar();
      return JSON.stringify({ parecer: "A lente está cortada nas bordas.", ajuste: { fov: 36 } });
    },
  } };
  const capturarComTempo = async dadosCaptura => {
    const inicio = performance.now();
    let ok = false;
    try {
      const fotos = await capturarQuadros(dadosCaptura);
      ok = true;
      return fotos;
    } finally {
      temposCaptura.push({
        etapa: etapaCaptura,
        frames: [...dadosCaptura.frames],
        quantidade: dadosCaptura.frames.length,
        ms: Math.round(performance.now() - inicio),
        ok,
      });
    }
  };
  const { api, url } = await apiTeste(t, { pastaDados, recursosProducao: { direcao: true, motion: true },
    capturarQuadros: capturarComTempo,
    ...(!real && { adaptadores: simulado }) });
  const abrir = async () => (await api("chat/producao?conversaId=" + conversaId)).json();
  async function chamar(acao, campos, rotulo = acao) {
    etapaCaptura = rotulo;
    const inicio = performance.now();
    const r = await api("chat/revisao-visual/" + acao, { conversaId, ...campos }, "POST",
      { Origin: url, "Sec-Fetch-Site": "same-origin", "Accept-Language": "pt-BR" });
    let resposta = {};
    try { resposta = await r.json(); } catch { resposta = {}; }
    const ms = Math.round(performance.now() - inicio);
    const code = typeof resposta.code === "string" ? resposta.code : null;
    temposEtapas.push({ etapa: rotulo, status: r.status, code, ms });
    console.log(rotulo, ms, "ms", r.status, code ?? "");
    assert.equal(r.status, 200, limparTexto(resposta.erro) || `Falha HTTP ${r.status}${code ? " (" + code + ")" : ""}`);
    return resposta;
  }
  const { chave, modelo, quadros } = await chamar("preparar", { revisao: 2, producaoId, cenaId: "c2", selecao });
  assert.deepEqual(quadros.map(q => q.quadro), [74, 75, 157, 239]);
  const registrar = (lista, nome) => lista.forEach(q => salvar(nome + "-" + q.quadro + ".jpg", Buffer.from(q.imagem.split(",")[1], "base64")));
  registrar(quadros, "antes");
  console.log(real ? limparTexto(modelo) : "Análise simulada", quadros.map(q => q.quadro));
  let r = await chamar("analisar", { chave, autorizar: true });
  console.log(limparTexto(r.parecer));
  assert.equal(r.alterou, true);
  assert.deepEqual((await abrir()).entrada, producao.entrada);
  const primeira = { parecer: r.parecer, ajuste: r.ajuste, alertas: r.alertasDepois };
  if (opcoes.refinar) {
    registrar(r.quadros, "ajuste");
    r = await chamar("refinar", { chave, autorizar: true });
    assert.equal(r.tentativa, 2);
    assert(!r.falhou);
    console.log("Segunda revisão", limparTexto(r.segunda ?? r.parecer));
    assert(r.alertasDepois <= primeira.alertas);
  }
  registrar(r.quadros, "depois");
  assert.deepEqual(r.quadros.map(q => q.quadro), quadros.map(q => q.quadro));
  assert(quadros.slice(1).some((q, i) => q.imagem !== r.quadros[1 + i].imagem));
  const recibo = await chamar("aceitar", { chave });
  assert.deepEqual(await chamar("aceitar", { chave }, "aceitar-repetido"), recibo);
  const atual = await abrir();
  const cena = p => p.entrada.plano.cenas[1].composicao.cena3d;
  const esperado = structuredClone(producao);
  const antes = cena(producao), depois = cena(atual);
  cena(esperado).camera = depois.camera;
  assert.deepEqual(atual.entrada, esperado.entrada);
  assert.deepEqual(atual.anterior.entrada, producao.entrada);
  const cortes = c => Object.values(inspecionarCena3d(c)).map(a => a.length);
  console.log("Campo de visão", antes.camera.fov, depois.camera.fov, "Alertas", cortes(antes), cortes(depois));
  const inicioDescarte = performance.now();
  const descarte = await api("chat/producao/descartar", { conversaId, producaoId, revisao: atual.revisao });
  temposEtapas.push({ etapa: "descartar", status: descarte.status, code: null, ms: Math.round(performance.now() - inicioDescarte) });
  const relatorio = {
    real,
    modo: real ? "real" : "simulado",
    origemSelecao,
    selecao,
    modelo: real ? modelo : "simulado",
    primeira,
    parecer: r.segunda ?? r.parecer,
    tentativa: r.tentativa,
    quadros: quadros.map(q => q.quadro),
    antes: { camera: antes.camera, alertas: cortes(antes) },
    depois: { camera: depois.camera, alertas: cortes(depois) },
    evidencias: [...evidencias],
    tempos: {
      totalMs: Math.round(performance.now() - inicioEnsaio),
      capturaMs: temposCaptura.reduce((soma, c) => soma + c.ms, 0),
      capturas: temposCaptura,
      etapas: temposEtapas,
    },
  };
  salvar("conferencia.json", JSON.stringify(relatorio, null, 2));
  assert.equal(descarte.status, 200);
  assert.deepEqual((await abrir()).entrada, producao.entrada);
  assert.ok(cortes(depois).reduce((a, n) => a + n) < cortes(antes).reduce((a, n) => a + n));
});
