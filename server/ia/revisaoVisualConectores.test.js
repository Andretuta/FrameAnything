import test from "node:test";
import assert from "node:assert/strict";
import { pastaTemporaria } from "../apoioTeste.js";
import { criarIa } from "./index.js";
import { visualClaude } from "./claude.js";
import { lerModeloCodex } from "./codex.js";
import { entradaCodex, revisarCodex } from "./revisaoVisualCodex.js";
import { tarefa } from "./revisaoVisual.js";
import { dialogar } from "./stdio.js";

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]).toString("base64");
const entrada = JSON.stringify({ type: "user", message: { role: "user", content: [
  { type: "text", text: "Frames 1" }, { type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpeg } },
] } }) + "\n";

test("a revisão exige imagem JPEG local, texto limitado e uma única mensagem sem campos extras", async t => {
  const p = contas();
  const ia = criarIa({ pastaDados: pastaTemporaria(t), adaptadores: p.adaptadores });
  t.after(() => ia.fechar());
  const escolha = { ia: "codex", modelo: "gpt-x", esforco: "high" };
  const dados = JSON.parse(entrada);
  const [rotulo, imagem] = dados.message.content;
  const com = content => JSON.stringify({ ...dados, message: { role: "user", content } });
  for (const invalida of [entrada + entrada, "null", com([rotulo]), com([imagem]),
    com([rotulo, { ...imagem, url: "file:///privado" }]),
    com([rotulo, { ...imagem, source: { ...imagem.source, data: "aaaa" } }]),
    com([rotulo, { ...imagem, source: { ...imagem.source, media_type: "image/png" } }]),
    com([rotulo, ...Array(6).fill(imagem)]), com([{ type: "text", text: "x".repeat(20001) }, imagem])]) {
    await assert.rejects(ia.revisarVisual(escolha, invalida, sinal), /Quadros inválidos/);
  }
  assert.deepEqual(p.chamadas, []);
});

test("Claude só sinaliza identificadores oficiais conferidos com o nome exibido", () => {
  for (const [value, displayName] of [["opus", "Opus 5.5"], ["sonnet", "Sonnet 5.5"], ["fable", "Fable 5.2"],
    ["claude-opus-5-5", "Opus 5.5"], ["haiku", "Haiku 5.5"], ["claude-haiku-4-5-20251001", "Haiku 4.5"]]) {
    assert.equal(visualClaude({ value, displayName }), true, value);
  }
  for (const [value, displayName] of [["opus", "Default (recommended)"], ["opusplan", "Opus Plan"], ["sonnet[1m]", "Sonnet"],
    ["claude-opus-5-5-x", "Opus"], ["gpt-5", "Opus"], ["opus", undefined], [undefined, "Opus"]]) {
    assert.equal(visualClaude({ value, displayName }), false, String(value));
  }
});

test("Codex só sinaliza imagem declarada explicitamente no catálogo", () => {
  const base = { id: "gpt-x", displayName: "GPT X", supportedReasoningEfforts: [] };
  assert.equal(lerModeloCodex(base).revisaoVisual, false);
  assert.equal(lerModeloCodex({ ...base, inputModalities: ["text"] }).revisaoVisual, false);
  assert.equal(lerModeloCodex({ ...base, inputModalities: ["text", "image"] }).revisaoVisual, true);
});

function contas() {
  const chamadas = [];
  const catalogo = {
    claude: [{ id: "opus", nome: "Opus 5.5", esforcos: ["medium"], revisaoVisual: true }, { id: "texto", nome: "Texto", esforcos: [] }],
    codex: [{ id: "gpt-x", nome: "GPT X", esforcos: ["high"], revisaoVisual: true, rapido: true },
      { id: "gpt-sem", nome: "GPT", esforcos: [], revisaoVisual: "true" }],
    gemini: [{ id: "gemini-4-neon", nome: "Gemini 4 Neon", esforcos: ["high"], revisaoVisual: true }],
  };
  const estado = { instalada: true, versao: "1.0.0", logada: true, metodo: "assinatura" };
  const montar = id => ({
    estado: async () => estado,
    modelos: async () => catalogo[id],
    revisar: async op => { chamadas.push({ id, ...op }); return "{\"parecer\":\"ok\"}"; },
    rodar: async () => { throw new Error("o chat não participa da revisão"); },
  });
  return { chamadas, catalogo, estado, adaptadores: { claude: montar("claude"), codex: montar("codex"), gemini: montar("gemini") } };
}
const sinal = new AbortController().signal;

test("aceita só o modelo escolhido com sinal visual, assinatura e permissão de criação", async t => {
  const p = contas();
  const ia = criarIa({ pastaDados: pastaTemporaria(t), adaptadores: p.adaptadores });
  assert.equal(await ia.modeloVisual({ ia: "claude", modelo: "opus", esforco: "medium" }, sinal), "Claude · Opus 5.5");
  assert.equal(await ia.modeloVisual({ ia: "codex", modelo: "gpt-x", esforco: "high", velocidade: "fast" }, sinal), "Codex · GPT X");
  assert.equal(await ia.modeloVisual({ ia: "gemini", modelo: "gemini-4-neon", esforco: "" }, sinal), "Antigravity · Gemini 4 Neon");
  for (const s of [null, { ia: "claude", modelo: "", esforco: "" }, { ia: "claude", modelo: "texto", esforco: "" },
    { ia: "codex", modelo: "gpt-sem", esforco: "" }, { ia: "claude", modelo: "opus", esforco: "max" },
    { ia: "claude", modelo: "opus", esforco: "", permissao: "leitura" }, { ia: "codex", modelo: "desconhecido", esforco: "" },
    { ia: "opencode", modelo: "opus", esforco: "" }, { ia: "gemini", modelo: "opus", esforco: "" }]) {
    assert.equal(await ia.modeloVisual(s, sinal), null, JSON.stringify(s));
  }
  p.catalogo.claude[0].rapido = false;
  assert.equal(await ia.modeloVisual({ ia: "claude", modelo: "opus", esforco: "", velocidade: "fast" }, sinal), null);
  ia.vincular("gemini", false);
  assert.equal(await ia.modeloVisual({ ia: "gemini", modelo: "gemini-4-neon", esforco: "" }, sinal), null);
  for (const mudanca of [{ metodo: "chave" }, { logada: false }, { versao: null }]) {
    Object.assign(p.estado, { versao: "1.0.0", logada: true, metodo: "assinatura" }, mudanca);
    ia.contas.invalidar();
    assert.equal(await ia.modeloVisual({ ia: "codex", modelo: "gpt-x", esforco: "" }, sinal), null);
  }
});

test("envia só ao conector escolhido, sem alternativa, e confere o catálogo de novo", async t => {
  const p = contas();
  const ia = criarIa({ pastaDados: pastaTemporaria(t), adaptadores: p.adaptadores });
  const escolha = { ia: "codex", modelo: "gpt-x", esforco: "high", velocidade: "fast" };
  assert.equal(await ia.revisarVisual(escolha, entrada, sinal), "{\"parecer\":\"ok\"}");
  assert.deepEqual(p.chamadas.map(c => [c.id, c.selecao, c.entrada]), [["codex", escolha, entrada]]);
  p.adaptadores.codex.revisar = async () => { throw new Error("cota"); };
  await assert.rejects(ia.revisarVisual(escolha, entrada, sinal), /cota/);
  assert.equal(p.chamadas.length, 1);
  p.catalogo.codex[0] = { ...p.catalogo.codex[0], revisaoVisual: false };
  ia.contas.invalidar("codex");
  await assert.rejects(ia.revisarVisual(escolha, entrada, sinal), /indisponível/);
  const parado = new AbortController();
  parado.abort();
  await assert.rejects(ia.revisarVisual({ ia: "claude", modelo: "opus", esforco: "" }, entrada, parado.signal));
  assert.equal(p.chamadas.length, 1);
});

test("a entrada do Codex aceita só JPEG em base64 e respeita os limites", () => {
  assert.deepEqual(entradaCodex(entrada), [{ type: "text", text: "Frames 1" }, { type: "image", url: "data:image/jpeg;base64," + jpeg }]);
  const com = content => JSON.stringify({ message: { content } });
  const imagem = (data, media_type = "image/jpeg") => ({ type: "image", source: { type: "base64", media_type, data } });
  for (const ruim of ["x", com([]), com([imagem(jpeg, "image/png")]), com([imagem("não é base64")]),
    com([{ type: "image", source: { type: "url", url: "https://exemplo.org/a.jpg" } }]),
    com(Array(17).fill(imagem(jpeg))), com([{ type: "tool_use" }])]) {
    assert.throws(() => entradaCodex(ruim), /IA não conseguiu/);
  }
});

// Dublê do app-server num processo real: confirma o que chega pelo stdin.
const duble = String.raw`
const modo = process.argv[1];
const pedidos = [];
const enviar = o => process.stdout.write(JSON.stringify(o) + "\n");
let n = 0;
require("node:readline").createInterface({ input: process.stdin }).on("line", l => {
  const m = JSON.parse(l);
  if (!m.method || m.id == null) return;
  pedidos.push({ method: m.method, params: m.params });
  const p = m.params;
  if (m.method === "initialize") return enviar({ id: m.id, result: {} });
  if (m.method === "thread/start") return enviar({ id: m.id, result: { thread: { id: "t" + ++n },
    model: modo === "trocado" ? "outro" : p.model, approvalPolicy: p.approvalPolicy,
    sandbox: { type: p.sandbox === "read-only" ? "readOnly" : "x" } } });
  if (m.method === "mcpServerStatus/list") {
    const desligado = pedidos.some(x => x.params?.config?.["mcp_servers.pessoal.enabled"] === false);
    const lista = modo === "mcp" || modo === "mcp-teimoso" ? [{ name: "pessoal",
      runtimeStatus: desligado && modo === "mcp" ? "disabled" : "starting" }] : [];
    return enviar({ id: m.id, result: { data: lista } });
  }
  if (m.method === "turn/start") {
    enviar({ id: m.id, result: { turn: { id: "u" } } });
    const ev = (method, params) => enviar({ method, params: { threadId: p.threadId, ...params } });
    if (modo === "comando") ev("item/started", { item: { type: "commandExecution" } });
    if (modo === "aprovacao") return enviar({ id: 99, method: "item/tool/requestUserInput", params: {} });
    if (modo === "travado") return;
    if (modo === "cota") return ev("turn/completed", { turn: { status: "failed", error: { message: "usage limit reached" } } });
    ev("item/completed", { item: { type: "agentMessage", text: JSON.stringify(pedidos) } });
    ev("turn/completed", { turn: { status: "completed" } });
  }
});`;
const transporte = modo => (op, fn) => {
  assert.equal(op.cmd, "codex");
  assert.equal(op.args[0], "app-server");
  assert.ok(op.args.includes("shell_tool") && op.args.includes("view_image"));
  return dialogar({ ...op, cmd: process.execPath, args: ["-e", duble, modo] }, fn);
};
const revisar = (modo, extra = {}) => revisarCodex({ selecao: { ia: "codex", modelo: "gpt-x", esforco: "high" },
  cwd: process.cwd(), entrada, sinal, tarefa, transporte: transporte(modo), ...extra });

test("o Codex recebe a imagem real em memória numa sessão efêmera e isolada", async () => {
  const pedidos = JSON.parse(await revisar("ok"));
  const inicio = pedidos.find(p => p.method === "thread/start").params;
  assert.equal(pedidos[0].params.capabilities.experimentalApi, true);
  assert.deepEqual({ ...inicio, config: undefined }, { model: "gpt-x", cwd: process.cwd(), ephemeral: true, sandbox: "read-only",
    approvalPolicy: "never", environments: [], allowProviderModelFallback: false, baseInstructions: tarefa, config: undefined });
  for (const chave of ["features.shell_tool", "features.view_image", "features.plugins", "features.apps", "skills.include_instructions"]) {
    assert.equal(inicio.config[chave], false, chave);
  }
  assert.equal(inicio.config.web_search, "disabled");
  const turno = pedidos.find(p => p.method === "turn/start").params;
  assert.deepEqual(turno.input[1], { type: "image", url: "data:image/jpeg;base64," + jpeg });
  assert.equal(turno.model, "gpt-x");
  assert.equal(turno.effort, "high");
});

test("o Codex desliga MCP pessoal pelo nome e não envia imagens se continuar ativo", async () => {
  const pedidos = JSON.parse(await revisar("mcp"));
  assert.equal(pedidos.filter(p => p.method === "thread/start").length, 2);
  assert.equal(pedidos.find(p => p.method === "turn/start").params.threadId, "t2");
  await assert.rejects(revisar("mcp-teimoso"), /ferramenta/);
});

test("o Codex recusa ferramentas, pedidos, troca de modelo e falhas sem alternativa", async () => {
  for (const modo of ["comando", "aprovacao", "trocado"]) await assert.rejects(revisar(modo), /ferramenta/, modo);
  await assert.rejects(revisar("cota"), e => e.motivo === "cota");
  const parar = new AbortController();
  const pendente = revisar("travado", { sinal: parar.signal });
  setTimeout(() => parar.abort(), 200);
  await assert.rejects(pendente, /cancelado/);
});

const espiao = (modo, metodos) => (op, fn) => transporte(modo)(op, ({ pedir, enviar }) =>
  fn({ enviar, pedir: (m, p) => { metodos.push(m); return pedir(m, p); } }));

test("Codex: antesDeEnviar roda uma vez logo antes do turn/start e nunca nas recusas prévias", async () => {
  const metodos = [];
  let n = 0;
  await revisar("ok", { transporte: espiao("ok", metodos), antesDeEnviar: () => { n++; metodos.push("antes"); } });
  assert.equal(n, 1);
  assert.deepEqual(metodos.slice(-2), ["antes", "turn/start"]);
  for (const modo of ["trocado", "mcp-teimoso"]) {
    let m = 0;
    await assert.rejects(revisar(modo, { antesDeEnviar: () => m++ }), /ferramenta/, modo);
    assert.equal(m, 0, modo);
  }
  const parado = new AbortController();
  parado.abort();
  let m = 0;
  await assert.rejects(revisar("ok", { sinal: parado.signal, antesDeEnviar: () => m++ }), /cancelado/);
  assert.equal(m, 0);
});

test("Codex: se antesDeEnviar lançar, o turno não começa e o erro sai igual", async () => {
  const metodos = [], recusa = new Error("limite do estúdio");
  await assert.rejects(revisar("ok", { transporte: espiao("ok", metodos), antesDeEnviar: () => { throw recusa; } }), e => e === recusa);
  assert.ok(!metodos.includes("turn/start"));
});
