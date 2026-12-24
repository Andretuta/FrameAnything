import test from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { pastaTemporaria } from "../apoioTeste.js";
import { ErroIa } from "./rodar.js";
import { entradaVisual, familiaClaude, revisarClaude, tarefa } from "./revisaoVisual.js";

test("a revisão distingue as amostras do intervalo da cena, inclusive se o quadro final repetir o primeiro", () => {
  const quadros = [0, 74, 149].map(quadro => ({
    quadro, imagem: "data:image/jpeg;base64," + (quadro === 74 ? "/9j/BBBB" : "/9j/AAAA"),
  }));
  const programa = { v: 1, formas: [{ tipo: "disco", raio: 30, cor: "#ffa400", chaves: [{x:0,y:0}] }] };
  const { message } = JSON.parse(entradaVisual({ quadros, inicio:0, fim:149, programa, idioma:"pt-BR" }));
  const textos = message.content.filter(b => b.type === "text").map(b => b.text);
  assert.match(textos[0], /Target frames 0–149/);
  assert.match(textos[0], /Sampled frames only.*0, 74, 149/);
  assert.deepEqual(textos.slice(1), ["Frames 0, 149", "Frames 74"]);
  assert.equal(message.content.filter(b => b.type === "image").length, 2);
  assert.match(tarefa, /smoothness/i);
});

// Claude falso em stream-json: grava o que recebeu e responde conforme o modo. Nenhuma rede ou conta.
const falso = `
const fs = require("node:fs");
const [, , modo, log] = process.argv;
const gravar = o => fs.appendFileSync(log, JSON.stringify(o) + "\\n");
gravar({ tipo: "inicio", pid: process.pid, semTitulo: process.env.CLAUDE_CODE_DISABLE_TERMINAL_TITLE });
let entrada = "";
process.stdin.setEncoding("utf8").on("data", s => { entrada += s; }).on("end", () => {
  gravar({ tipo: "stdin", tamanho: entrada.length });
  if (!entrada) return;
  const saida = o => process.stdout.write(JSON.stringify(o) + "\\n");
  saida({ type: "system", subtype: "init", session_id: "s", tools: [], mcp_servers: [],
    ...(modo !== "sem-modelo" && { model: modo === "init-outro" ? "claude-sonnet-5-5" : "claude-opus-5-5" }) });
  if (modo === "resposta-outra") saida({ type: "assistant", message: { model: "claude-sonnet-5-5" } });
  saida({ type: "result", subtype: "success", is_error: false, result: '{"parecer":"ok"}',
    ...(modo !== "sem-modelo" && { modelUsage: { "claude-opus-5-5": { inputTokens: 1 },
      ...(modo === "uso-outro" && { "claude-sonnet-5-5": { inputTokens: 1 } }) } }) });
});
`;
const entrada = JSON.stringify({ type: "user", message: { role: "user", content: [{ type: "text", text: "Frames 1" },
  { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "/9j/AAAA" } }] } }) + "\n";

function ambiente(t, modo, lancamento = {}) {
  const pasta = pastaTemporaria(t);
  const script = join(pasta, "claude-falso.js"), log = join(pasta, "log.jsonl");
  writeFileSync(script, falso);
  const linhas = () => existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").map(l => JSON.parse(l)) : [];
  let chamadas = 0;
  const antesDeEnviar = () => { chamadas++; appendFileSync(log, JSON.stringify({ tipo: "antes" }) + "\n"); };
  const rodar = (parcial = {}) => revisarClaude({ selecao: { ia: "claude", modelo: "opus", esforco: "" },
    cwd: pasta, entrada, sinal: new AbortController().signal, antesDeEnviar, ...parcial },
  { cmd: process.execPath, prefixo: [script, modo, log], ...lancamento });
  return { rodar, linhas, chamadas: () => chamadas, tipos: () => linhas().map(l => l.tipo) };
}

test("Claude: antesDeEnviar roda uma vez, depois de abrir o programa e antes da escrita das fotos", async t => {
  for (const modo of ["ok", "sem-modelo"]) {
    const a = ambiente(t, modo);
    assert.equal(await a.rodar(), '{"parecer":"ok"}', modo);
    assert.equal(a.chamadas(), 1, modo);
    assert.deepEqual(a.tipos().filter(x => x !== "inicio"), ["antes", "stdin"], modo);
    assert.equal(a.linhas().find(l => l.tipo === "inicio").semTitulo, "1");
    assert.ok(a.linhas().find(l => l.tipo === "stdin").tamanho > 0, modo);
  }
  // Sem o callback, o envio segue como antes.
  const a = ambiente(t, "ok");
  assert.equal(await a.rodar({ antesDeEnviar: undefined }), '{"parecer":"ok"}');
  assert.equal(a.chamadas(), 0);
});

test("Claude: recusas antes do envio não chamam antesDeEnviar", async t => {
  for (const modelo of ["gpt-x", "", undefined, "opusplan"]) {
    const a = ambiente(t, "ok");
    await assert.rejects(a.rodar({ selecao: { ia: "claude", modelo } }), /não está disponível/, String(modelo));
    assert.equal(a.chamadas(), 0);
    assert.deepEqual(a.linhas(), []);
  }
  const parado = new AbortController();
  parado.abort();
  const a = ambiente(t, "ok");
  await assert.rejects(a.rodar({ sinal: parado.signal }), /cancelado/);
  assert.equal(a.chamadas(), 0);
  const ausente = ambiente(t, "ok", { cmd: join(pastaTemporaria(t), "nao-existe"), prefixo: [] });
  await assert.rejects(ausente.rodar(), e => e instanceof ErroIa && e.motivo === "ausente");
  assert.equal(ausente.chamadas(), 0);
});

test("Claude: se antesDeEnviar lançar, nada é escrito, o erro sai igual e o processo termina", async t => {
  const a = ambiente(t, "ok");
  const recusa = new Error("limite do estúdio");
  await assert.rejects(a.rodar({ antesDeEnviar: () => { throw recusa; } }), e => e === recusa);
  assert.ok(!a.linhas().some(l => l.tipo === "stdin" && l.tamanho > 0));
  const inicio = a.linhas().find(l => l.tipo === "inicio");
  if (inicio) {
    let vivo = true;
    for (let i = 0; i < 100 && vivo; i++) {
      try { process.kill(inicio.pid, 0); await esperar(30); } catch { vivo = false; }
    }
    assert.equal(vivo, false);
  }
});

test("Claude: recusa outra família no início, na resposta e no consumo final", async t => {
  for (const modo of ["init-outro", "resposta-outra", "uso-outro"]) {
    const a = ambiente(t, modo);
    await assert.rejects(a.rodar(), e => e instanceof ErroIa && /modelo diferente/.test(e.message), modo);
    assert.equal(a.chamadas(), 1, modo);
  }
  const a = ambiente(t, "ok");
  assert.equal(await a.rodar({ selecao: { ia: "claude", modelo: "claude-opus-5-5", esforco: "" } }), '{"parecer":"ok"}');
  const sonnet = ambiente(t, "ok");
  await assert.rejects(sonnet.rodar({ selecao: { ia: "claude", modelo: "sonnet", esforco: "" } }), /modelo diferente/);
});

test("familiaClaude mapeia apelidos e IDs reais", () => {
  for (const [id, familia] of [["opus", "opus"], ["sonnet", "sonnet"], ["haiku", "haiku"], ["fable", "fable"],
    ["claude-opus-5-5", "opus"], ["claude-haiku-4-5-20251001", "haiku"], ["claude-3-5-haiku-20241022", "haiku"],
    ["claude-fable-5-2", "fable"], ["claude-opus-4-6[1m]", "opus"], ["us.anthropic.claude-sonnet-4-5-v1:0", "sonnet"]]) {
    assert.equal(familiaClaude(id), familia, id);
  }
  for (const id of ["gpt-5", "opusplan", "sonnetx", "", null]) assert.equal(familiaClaude(id), undefined, String(id));
});
