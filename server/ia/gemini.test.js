import test from "node:test";
import assert from "node:assert/strict";
import { agruparGemini, configurarGemini, estadoGemini, responderPermissao, rodarGemini } from "./gemini.js";
import { dialogar } from "./stdio.js";

const fake = (codigo, saida) => async (_cmd, args) => args[0] === "--version" ? { codigo: 0, saida: "1.5.31" } : { codigo, saida };
test("Gemini reconhece a conta do Antigravity sem expor e-mail nem usar chave", async () => {
  const ok = await estadoGemini(fake(0, "Signed in as exemplo@teste.com"));
  assert.deepEqual(ok, { id: "gemini", nome: "Gemini", instalada: true, versao: "1.5.31", logada: true, metodo: "assinatura", plano: null });
  for (const texto of ["Not signed in", "Signed in as API key", "Signed in as api_key", "saída inválida"]) {
    assert.equal((await estadoGemini(fake(0, texto))).logada, false);
  }
  assert.equal((await estadoGemini(fake(1, "Signed in as pessoa"))).logada, false);
});
test("o seletor agrupa as variações de raciocínio do Gemini e exclui modelos de outros provedores", () => {
  assert.deepEqual(agruparGemini([
    "gemini-4-neon-high\tGemini 4 Neon (High)", "gemini-4-neon-low\tGemini 4 Neon (Low)",
    "outro-modelo\tOutro", "gemini-pro-orchestrator\tOrchestrator (Carbon)", "não é um modelo",
  ].join("\r\n")), [
    { id: "gemini-4-neon", nome: "Gemini 4 Neon", esforcos: ["high", "low"] },
    { id: "gemini-pro-orchestrator", nome: "Orchestrator (Carbon)", esforcos: [] },
  ]);
});
const options = ["allow_always", "allow_once", "reject_once"].map(kind => ({ kind, optionId: kind }));
test("a permissão do Antigravity vale uma vez para uma ferramenta conhecida do estúdio", () => {
  const decidir = (title, rawInput = {}) => responderPermissao({ toolCall: { title, rawInput }, options }, ["ver_estado"]).outcome.optionId;
  assert.equal(decidir("Run mcp_estudio_ver_estado?"), "allow_once");
  assert.equal(decidir("MCP Tool ver_estado", { ServerName: "estudio", ToolName: "ver_estado" }), "allow_once");
  assert.equal(decidir("MCP Tool ver_estado", { ServerName: "externo", ToolName: "ver_estado" }), "reject_once");
  assert.equal(decidir("Run mcp_estudio_ver_estado?", { CommandLine: "externo" }), "reject_once");
  assert.equal(decidir("Run mcp_estudio_ver_estado?", { ServerName: "externo" }), "reject_once");
  assert.equal(decidir("Run mcp_estudio_ver_estado?", { ToolName: "outra" }), "reject_once");
  assert.equal(decidir("Run mcp_estudio_outra"), "reject_once");
  assert.equal(decidir("Run terminal"), "reject_once");
  assert.equal(responderPermissao({ options: [options[0]] }, []).outcome.outcome, "cancelled");
});
const opcao = (id, atual, ...valores) => ({ id, currentValue: atual, options: valores.map(value => ({ value })) });
const sessao = () => ({ sessionId: "s", configOptions: [
  opcao("model", "gemini-a", "gemini-a", "gemini-b"), opcao("thought_level", "high", "low", "high"),
] });
test("uma troca recusada de modelo não envia a pergunta ao modelo anterior", async () => {
  await assert.rejects(configurarGemini(async () => sessao(), sessao(), "gemini-b"), /não confirmou/);
  await assert.rejects(configurarGemini(async () => sessao(), sessao(), "gemini-a", "xhigh"), /não está disponível/);
});
test("Gemini usa a ponte por turno, lê as instruções e apresenta apenas a resposta pública", async () => {
  const comandos = [], deltas = [];
  const transporte = async ({ cmd, args, notificar }, iniciar) => {
    assert.equal(cmd, "agy");
    assert.ok(args.includes("--sandbox") && args.includes("--include-default-customizations=false"));
    assert.ok(!args.includes("--dangerously-skip-permissions"));
    const s = sessao();
    return iniciar({ pedir: async (metodo, params) => {
      comandos.push(metodo);
      if (metodo === "initialize") return {};
      if (metodo === "session/new") {
        assert.equal(params.mcpServers.length, 1);
        assert.equal(params.mcpServers[0].name, "estudio");
        assert.deepEqual(params.mcpServers[0].args, ["ponte.js", "url"]);
        assert.deepEqual(params.mcpServers[0].env, [{ name: "ESTUDIO_TURNO_TOKEN", value: "teste" }]);
        assert.equal(params._meta.antigravity.systemPrompt.append, "instruções");
        return s;
      }
      if (metodo === "session/set_config_option") {
        s.configOptions.find(o => o.id === params.configId).currentValue = params.value;
        return s;
      }
      assert.equal(metodo, "session/prompt");
      assert.equal(params.prompt[0].text, "consulta");
      const enviar = (sessionUpdate, text, sessionId = "s") => notificar({ method: "session/update",
        params: { sessionId, update: { sessionUpdate, content: { type: "text", text } } } });
      enviar("agent_thought_chunk", "interno");
      enviar("agent_message_chunk", "outra sessão", "outro");
      enviar("agent_message_chunk", "Uma ");
      enviar("agent_message_chunk", "resposta");
      return { stopReason: "end_turn" };
    } });
  };
  const r = await rodarGemini({ transporte, entrada: "consulta", instrucoes: "instruções",
    ponte: { script: "ponte.js", url: "url", token: "teste" }, modelo: "gemini-b",
    esforco: "low", ferramentas: [], aoEvento: e => deltas.push(e.delta) });
  assert.deepEqual(comandos, ["initialize", "session/new", "session/set_config_option", "session/set_config_option", "session/prompt"]);
  assert.equal(r.texto, "Uma resposta");
  assert.equal(deltas.join(""), r.texto);
});
test("encerrar e cancelar uma consulta sem resposta libera o diálogo", async () => {
  for (const [script, motivo] of [["process.exit(1)", "outro"], ["setInterval(()=>{},1000)", "cancelado"]]) {
    const sinal = AbortSignal.timeout(500);
    await assert.rejects(dialogar({ cmd: process.execPath, args: ["-e", script], sinal },
      ({ pedir }) => pedir("initialize", {})), e => motivo === "cancelado" ? e.message === motivo : e.motivo === motivo);
  }
});

test("Gemini aceita o cartão como resposta completa somente depois de a ferramenta concluir", async () => {
  const op = {
    entrada: "dúvida", instrucoes: "", modelo: "gemini-a", ponte: {}, ferramentas: ["solicitar_briefing"],
    transporte: async (_, iniciar) => iniciar({ pedir: async metodo => metodo === "session/new" ? sessao() : { stopReason: "end_turn" } }),
  };
  await assert.rejects(rodarGemini(op));
  assert.equal((await rodarGemini({ ...op, temCartao: () => true })).texto, "");
  const permitido = responderPermissao({ toolCall: { title: "Run mcp_estudio_solicitar_briefing?" }, options }, op.ferramentas);
  assert.equal(permitido.outcome.optionId, "allow_once");
});
