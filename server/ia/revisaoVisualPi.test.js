import test from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { pastaTemporaria } from "../apoioTeste.js";
import { adicionais, catalogoPi } from "./outros.js";
import { ErroIa } from "./rodar.js";
import { entradaVisual } from "./revisaoVisual.js";
import { idPiVisual, mensagemPi, piIsolado, revisarPi } from "./revisaoVisualPi.js";

// Processo falso que fala o RPC do Pi (JSONL por LF). Nenhuma rede, conta ou IA real.
const falso = `
const fs = require("node:fs");
const [, , modo, log, ...resto] = process.argv;
const gravar = o => fs.appendFileSync(log, JSON.stringify(o) + "\\n");
gravar({ argv: resto, pid: process.pid });
const ref = resto[resto.indexOf("--model") + 1], barra = ref.indexOf("/");
const provider = ref.slice(0, barra), id = ref.slice(barra + 1);
const modelo = { provider, id, input: modo === "sem-imagem" ? ["text"] : ["text", "image"] };
const saida = o => process.stdout.write(JSON.stringify(o) + "\\n");
const resposta = (pedido, data) => saida({ id: pedido.id, type: "response", command: pedido.type, success: true, data });
function assistente(texto, extra = {}) {
  return { role: "assistant", content: [{ type: "text", text: texto }], provider, model: id, stopReason: "stop", ...extra };
}
function turno(msg) {
  saida({ type: "agent_start" });
  saida({ type: "message_end", message: msg });
  saida({ type: "agent_end", messages: [msg], willRetry: false });
  saida({ type: "agent_settled" });
}
const dados = {
  get_state: () => ({ model: modo === "outro-modelo" ? { ...modelo, id: "outro" } : modelo, isStreaming: false, messageCount: 0 }),
  get_available_models: () => ({ models: modo === "indisponivel" ? [] : [modelo] }),
  get_commands: () => ({ commands: modo === "comandos" ? [{ name: "skill:x", source: "skill" }] : [] }),
  set_auto_retry: () => undefined,
};
let pendente = "";
process.stdin.setEncoding("utf8").on("data", s => {
  pendente += s;
  let i;
  while ((i = pendente.indexOf("\\n")) >= 0) {
    const pedido = JSON.parse(pendente.slice(0, i));
    pendente = pendente.slice(i + 1);
    gravar({ tipo: pedido.type, mensagem: pedido.message, imagens: pedido.images?.length, mime: pedido.images?.[0]?.mimeType,
      habilitado: pedido.enabled });
    if (modo === "sai-cedo") { console.error("401 authentication"); process.exit(1); }
    if (pedido.type !== "prompt") { resposta(pedido, dados[pedido.type]?.()); continue; }
    resposta(pedido);
    if (modo === "travado") continue;
    if (modo === "ferramenta") { saida({ type: "tool_execution_start", toolName: "bash" }); continue; }
    if (modo === "chamada") return turno(assistente("", { content: [{ type: "toolCall", id: "1", name: "bash", arguments: {} }] }));
    if (modo === "cota") return turno(assistente("", { content: [], stopReason: "error", errorMessage: "usage limit reached" }));
    if (modo === "resposta-outro-modelo") return turno(assistente("{}", { model: "outro" }));
    if (modo === "sem-fim") process.exit(0);
    if (modo === "longo") return turno(assistente("x".repeat(130000)));
    if (modo === "separador") return turno(assistente('{"parecer":"a\\u2028b"}'));
    turno(assistente('{"parecer":"ok"}'));
  }
});
`;

const imagem = "data:image/jpeg;base64,/9j/AAAA";
const entrada = entradaVisual({
  quadros: [{ quadro: 1, imagem }, { quadro: 2, imagem }, { quadro: 5, imagem: imagem + "BBBB" }],
  inicio: 1, fim: 5, idioma: "pt",
  programa: { v: 1, formas: [{ tipo: "circulo", cor: "#ffffff", chaves: [{ x: 0, y: 0 }], raio: 10 }] },
});
const tarefa = "Review the images. Return one JSON object.";
const selecao = { ia: "pi", modelo: "openai-codex/astra" };

function ambiente(t, modo, extra = {}) {
  const pasta = pastaTemporaria(t);
  const script = join(pasta, "pi-falso.js"), log = join(pasta, "log.jsonl");
  writeFileSync(script, falso);
  const lancamento = { cmd: process.execPath, prefixo: [script, modo, log], ...extra };
  const linhas = () => existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").map(l => JSON.parse(l)) : [];
  return {
    log, linhas, rodar: (parcial = {}) => revisarPi({ selecao, cwd: import.meta.dirname, entrada, tarefa, ...parcial }, lancamento),
    tipos: () => linhas().slice(1).map(l => l.tipo),
  };
}
const falha = (motivo, mensagem) => e => e instanceof ErroIa && e.motivo === motivo && (!mensagem || mensagem.test(e.message));

test("Pi revisa com RPC isolado: confirma modelo e imagem antes de enviar e devolve o JSON", async t => {
  const a = ambiente(t, "ok");
  assert.equal(await a.rodar(), '{"parecer":"ok"}');
  assert.deepEqual(a.tipos(), ["get_state", "get_available_models", "get_commands", "set_auto_retry", "prompt"]);
  const [inicio, , , , retry, prompt] = a.linhas();
  const args = inicio.argv;
  for (const flag of [...piIsolado, "--offline", "--no-approve"]) assert.ok(args.includes(flag), flag);
  assert.equal(args[args.indexOf("--mode") + 1], "rpc");
  assert.equal(args[args.indexOf("--model") + 1], "openai-codex/astra");
  assert.equal(args[args.indexOf("--system-prompt") + 1], tarefa);
  assert.ok(!args.includes("--print") && !args.includes("--api-key"));
  assert.equal(retry.habilitado, false);
  assert.equal(prompt.imagens, 2);
  assert.equal(prompt.mime, "image/jpeg");
  assert.match(prompt.mensagem, /Image 1: Frames 1, 2\nImage 2: Frames 5/);
  assert.match(prompt.mensagem, /Target frames 1–5/);
});

test("Pi não envia imagem se modelo, imagem, disponibilidade ou isolamento não forem comprovados", async t => {
  for (const modo of ["outro-modelo", "sem-imagem", "indisponivel", "comandos"]) {
    const a = ambiente(t, modo);
    await assert.rejects(a.rodar(), falha("outro", /Nenhuma imagem foi enviada/), modo);
    assert.ok(!a.tipos().includes("prompt"), modo);
  }
});

test("Pi recusa modelo fora da lista de assinaturas e entrada inválida antes de abrir o processo", async t => {
  for (const modelo of ["openai/pago", "openai-codex/astra:high", "openai-codex/", "astra", "github-copilot/a b", undefined]) {
    const a = ambiente(t, "ok");
    await assert.rejects(a.rodar({ selecao: { ia: "pi", modelo } }), falha("outro", /não está disponível/), String(modelo));
    assert.equal(existsSync(a.log), false);
  }
  const ruins = [
    "", "não é json", JSON.stringify({ type: "user", message: { role: "assistant", content: [] } }),
    JSON.stringify({ type: "user", message: { role: "user", content: [{ type: "text", text: "sem imagem" }] } }),
    JSON.stringify({ type: "user", message: { role: "user", content: [{ type: "text", text: "a" },
      { type: "image", source: { type: "base64", media_type: "image/png", data: "/9j/AAAA" } }] } }),
    JSON.stringify({ type: "user", message: { role: "user", content: [{ type: "text", text: "a" },
      { type: "image", source: { type: "url", url: "https://exemplo.test/x.jpg" } }] } }),
    JSON.stringify({ type: "user", message: { role: "user", content: [{ type: "text", text: "a" },
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "iVBORw0KGgo=" } }] } }),
  ];
  for (const ruim of ruins) {
    const a = ambiente(t, "ok");
    await assert.rejects(a.rodar({ entrada: ruim }), falha("outro", /entrada da revisão visual/));
    assert.equal(existsSync(a.log), false);
  }
  const a = ambiente(t, "ok");
  await assert.rejects(a.rodar({ tarefa: "  " }), falha("outro"));
  assert.equal(existsSync(a.log), false);
});

test("Pi interrompe a análise se aparecer ferramenta, outro modelo na resposta, erro ou texto excessivo", async t => {
  for (const [modo, motivo] of [["ferramenta", "outro"], ["chamada", "outro"], ["resposta-outro-modelo", "outro"],
    ["cota", "cota"], ["longo", "outro"], ["sem-fim", "outro"], ["sai-cedo", "login"]]) {
    await assert.rejects(ambiente(t, modo).rodar(), falha(motivo), modo);
  }
});

test("Pi lê JSONL só por LF e preserva U+2028 dentro do texto", async t => {
  assert.equal(await ambiente(t, "separador").rodar(), '{"parecer":"a\u2028b"}');
});

test("Pi respeita cancelamento e prazo encerrando o processo", async t => {
  const a = ambiente(t, "travado");
  const controle = new AbortController();
  const execucao = a.rodar({ sinal: controle.signal });
  while (!a.tipos().includes("prompt")) await esperar(20);
  controle.abort();
  await assert.rejects(execucao, falha("outro", /cancelado/));
  const { pid } = a.linhas()[0];
  let vivo = true;
  for (let i = 0; i < 100 && vivo; i++) {
    try { process.kill(pid, 0); await esperar(30); } catch { vivo = false; }
  }
  assert.equal(vivo, false);
  await assert.rejects(a.rodar({ sinal: controle.signal }), falha("outro", /cancelado/));
  await assert.rejects(ambiente(t, "travado", { limiteMs: 300 }).rodar(), falha("outro", /demorou/));
});

test("Pi: executável ausente vira motivo ausente", async t => {
  const a = ambiente(t, "ok", { cmd: join(pastaTemporaria(t), "nao-existe") });
  await assert.rejects(a.rodar(), falha("ausente"));
});

test("mensagemPi e idPiVisual validam a forma", () => {
  assert.deepEqual(mensagemPi(entrada).images.map(i => i.data), ["/9j/AAAA", "/9j/AAAABBBB"]);
  assert.ok(idPiVisual("openai-codex/astra") && idPiVisual("google-gemini-cli/gemini-4.0-neon"));
  assert.ok(!idPiVisual("openai/astra") && !idPiVisual("openai-codex/a:b") && !idPiVisual("../x"));
});

test("catálogo do Pi só marca revisaoVisual com images=yes em linha completa e provedor de assinatura", () => {
  const tabela = [
    "provider      model        context  max-out  thinking  images",
    "openai-codex  astra        400K     128K     yes       yes",
    "openai-codex  texto        200K     64K      yes       no",
    "openai        pago         200K     64K      yes       yes",
    "github-copilot  neon       1M       64K      no        yes",
    "github-copilot  falso      sim      64K      no        yes",
    "google-antigravity  extra  1M       64K      no        yes  sobra",
    "\x1b[32mgoogle-gemini-cli  gem  1.5M  8K  no  yes\x1b[0m",
  ].join("\n");
  const lista = catalogoPi(tabela);
  assert.deepEqual(lista.map(m => m.id), ["openai-codex/astra", "openai-codex/texto", "github-copilot/neon",
    "github-copilot/falso", "google-antigravity/extra", "google-gemini-cli/gem"]);
  assert.deepEqual(lista.filter(m => m.revisaoVisual === true).map(m => m.id),
    ["openai-codex/astra", "github-copilot/neon", "google-gemini-cli/gem"]);
  for (const m of lista) if (!m.revisaoVisual) assert.equal(Object.hasOwn(m, "revisaoVisual"), false);
  // Formato antigo de duas colunas continua válido para o chat, sem revisão visual.
  assert.deepEqual(catalogoPi("provider model\nopenai-codex astra\nopenai pago\nsem login"),
    [{ id: "openai-codex/astra", nome: "astra" }]);
});

test("adaptador Pi expõe a revisão e preserva o chat de texto e a consulta do catálogo", async () => {
  const pi = adicionais.pi;
  assert.equal(pi.revisar, revisarPi);
  assert.equal(pi.cmd, "pi");
  assert.deepEqual(pi.args({ modelo: "openai-codex/astra", arquivoInstrucoes: "i.md" }),
    [...piIsolado, "--mode", "json", "--print", "--model", "openai-codex/astra", "--append-system-prompt", "i.md"]);
  const chamadas = [];
  const modelos = await pi.modelos({ cwd: "pasta" }, async (cmd, args) => {
    chamadas.push([cmd, args]);
    return { codigo: 0, saida: "provider model context max-out thinking images\nopenai-codex astra 400K 128K yes yes" };
  });
  assert.deepEqual(chamadas, [["pi", [...piIsolado, "--offline", "--list-models"]]]);
  assert.deepEqual(modelos, [{ id: "openai-codex/astra", nome: "astra", revisaoVisual: true }]);
});

test("Pi: antesDeEnviar roda uma vez logo antes do prompt e nunca nas recusas prévias", async t => {
  const contar = a => { let n = 0; return { f: () => { n++; appendFileSync(a.log, JSON.stringify({ tipo: "antes" }) + "\n"); }, n: () => n }; };
  const a = ambiente(t, "ok"), c = contar(a);
  assert.equal(await a.rodar({ antesDeEnviar: c.f }), '{"parecer":"ok"}');
  assert.equal(c.n(), 1);
  assert.deepEqual(a.tipos(), ["get_state", "get_available_models", "get_commands", "set_auto_retry", "antes", "prompt"]);
  for (const modo of ["outro-modelo", "sem-imagem", "indisponivel", "comandos"]) {
    const b = ambiente(t, modo), d = contar(b);
    await assert.rejects(b.rodar({ antesDeEnviar: d.f }), falha("outro", /Nenhuma imagem/), modo);
    assert.equal(d.n(), 0, modo);
  }
  const e = ambiente(t, "ok"), f = contar(e);
  await assert.rejects(e.rodar({ antesDeEnviar: f.f, selecao: { ia: "pi", modelo: "openai/pago" } }), falha("outro"));
  assert.equal(f.n(), 0);
});

test("Pi: se antesDeEnviar lançar, o prompt não sai, o erro é o mesmo e o processo termina", async t => {
  const a = ambiente(t, "ok");
  const recusa = new Error("limite do estúdio");
  await assert.rejects(a.rodar({ antesDeEnviar: () => { throw recusa; } }), e => e === recusa);
  assert.ok(!a.tipos().includes("prompt"));
  const { pid } = a.linhas()[0];
  let vivo = true;
  for (let i = 0; i < 100 && vivo; i++) {
    try { process.kill(pid, 0); await esperar(30); } catch { vivo = false; }
  }
  assert.equal(vivo, false);
});
