import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { compativelAcp, entradaAcp, revisarKiro, revisarOpenCode } from "./revisaoVisualAcp.js";
import { ErroIa } from "./rodar.js";
import { catalogoOpenCode } from "./outros.js";

const jpegBase64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).toString("base64");
const modeloOc = "opencode/nemotron-3.5-super-vl-free";

function montarEntrada(content = [
  { type: "text", text: "Inspecione o quadro 1" },
  { type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpegBase64 } },
]) {
  return JSON.stringify({ type: "user", message: { role: "user", content } }) + "\n";
}

function opcaoModelo(atual = modeloOc, valores = [modeloOc, "opencode/outro-free"]) {
  return {
    id: "model",
    category: "model",
    currentValue: atual,
    options: valores.map(value => ({ value, name: value })),
  };
}

function criarDublê({
  imageCap = true,
  configOptions = [opcaoModelo()],
  models,
  aoSetConfig,
  aoSetModel,
  aoPrompt,
  aoDelete,
  stopReason = "end_turn",
  resposta = '{"parecer":"Quadro nítido e sem cortes."}',
} = {}) {
  const chamadas = [];
  let opcoesRecebidas;
  const transporte = async (opcoes, iniciar) => {
    opcoesRecebidas = opcoes;
    let sessaoId = "sessao-teste-1";
    const res = await iniciar({
      enviar() {},
      pedir: async (metodo, params) => {
        chamadas.push({ metodo, params });
        if (metodo === "initialize") {
          return {
            protocolVersion: 1,
            agentCapabilities: { promptCapabilities: { image: imageCap } },
          };
        }
        if (metodo === "session/new") {
          return {
            sessionId: sessaoId,
            ...(models ? { models } : { configOptions }),
          };
        }
        if (metodo === "session/set_config_option") {
          if (aoSetConfig) return aoSetConfig(params);
          const atualizadas = configOptions.map(c =>
            c.id === params.configId ? { ...c, currentValue: params.value } : c
          );
          return { configOptions: atualizadas };
        }
        if (metodo === "session/set_model") {
          if (aoSetModel) return aoSetModel(params);
          return { currentModelId: params.modelId };
        }
        if (metodo === "session/prompt") {
          if (aoPrompt) {
            await aoPrompt(params, opcoes.notificar, sessaoId);
          } else {
            opcoes.notificar({
              method: "session/update",
              params: {
                sessionId: sessaoId,
                update: { sessionUpdate: "agent_thought_chunk", content: { type: "text", text: "interno" } },
              },
            });
            opcoes.notificar({
              method: "session/update",
              params: {
                sessionId: "outra-sessao",
                update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "vazamento" } },
              },
            });
            opcoes.notificar({
              method: "session/update",
              params: {
                sessionId: sessaoId,
                update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: resposta } },
              },
            });
          }
          return { stopReason };
        }
        if (metodo === "session/delete") {
          aoDelete?.(params);
          return {};
        }
        throw new Error("Método inesperado: " + metodo);
      },
    });
    opcoes.aoFechar?.();
    return res;
  };
  return { transporte, chamadas, info: () => opcoesRecebidas };
}

test("OpenCode só mostra o selo no modelo gratuito com OAuth exclusivo e compatível", () => {
  const modelos = [modeloOc, "opencode/texto-free"].join("\n");
  const listar = (...methods) => catalogoOpenCode(modelos, [{ id: "opencode", connections: methods.map(method => ({ method })) }]);
  assert.deepEqual(listar("oauth").map(m => m.revisaoVisual), [true, undefined]);
  assert.deepEqual(listar("oauth", "api").map(m => m.revisaoVisual), [undefined, undefined]);
  assert.deepEqual(listar("api"), []);
});

test("compativelAcp aceita apenas modelos visuais permitidos e mantém Kiro indisponível", () => {
  assert.equal(compativelAcp("opencode", modeloOc), true);

  for (const id of [
    "",
    "auto",
    "opencode/auto",
    "opencode/nemotron-3.5-super-vl",
    "openrouter/nvidia/nemotron-3.5-super-vl:free",
    "anthropic/claude-sonnet-4-5",
    "opencode/modelo-desconhecido-free",
    ` ${modeloOc}`,
    `${modeloOc} `,
    null,
  ]) {
    assert.equal(compativelAcp("opencode", id), false, String(id));
  }

  for (const id of [
    "auto",
    "claude-sonnet-4.6",
    "claude-opus-4.6",
    "claude-opus-5.5",
    "claude-haiku-5.5",
    "nova-premier",
  ]) {
    assert.equal(compativelAcp("kiro", id), false, id);
  }

  assert.equal(compativelAcp("codex", "gpt-5"), false);
  assert.equal(compativelAcp("claude", "claude-opus-5-5"), false);
  assert.equal(compativelAcp("", modeloOc), false);
});

test("revisarKiro falha fechado sem criar sessão nem chamar o transporte", async () => {
  let chamado = false;
  await assert.rejects(
    revisarKiro({
      selecao: { ia: "kiro", modelo: "claude-sonnet-4.6", esforco: "" },
      cwd: tmpdir(),
      entrada: montarEntrada(),
      sinal: new AbortController().signal,
      tarefa: "Revise os quadros.",
      transporte: async () => { chamado = true; return ""; },
    }),
    e => e instanceof ErroIa && e.motivo === "outro" && /Kiro/.test(e.message)
  );
  assert.equal(chamado, false);
});

test("entradaAcp converte stream-json em blocos ACP inline e rejeita entradas inválidas", () => {
  const blocos = entradaAcp(montarEntrada());
  assert.deepEqual(blocos, [
    { type: "text", text: "Inspecione o quadro 1" },
    { type: "image", mimeType: "image/jpeg", data: jpegBase64 },
  ]);
  assert.equal("uri" in blocos[1], false);

  const ruins = [
    "nao json",
    JSON.stringify({ type: "user", message: { role: "user", content: [] } }),
    montarEntrada([{ type: "image", source: { type: "base64", media_type: "image/png", data: jpegBase64 } }]),
    montarEntrada([{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "não-base64!" } }]),
    montarEntrada([{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "" } }]),
    montarEntrada([{ type: "image", source: { type: "url", url: "file:///segredo.jpg" } }]),
    montarEntrada([{ type: "text", text: "x".repeat(20_001) }]),
    montarEntrada(Array.from({ length: 17 }, () => ({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: jpegBase64 },
    }))),
    montarEntrada([{ type: "resource_link", uri: "file:///etc/passwd" }]),
  ];
  for (const r of ruins) {
    assert.throws(() => entradaAcp(r), e => e instanceof ErroIa && e.motivo === "outro");
  }
});

test("revisarOpenCode isola pastas temporárias, desabilita ferramentas/config e exclui sessão", async () => {
  const pastaProjeto = fs.mkdtempSync(path.join(tmpdir(), "estudio-proj-"));
  let cwdUsado, cfgUsado;
  const dublê = criarDublê({
    configOptions: [opcaoModelo("opencode/outro-free")],
    aoPrompt: async (params, notificar, sid) => {
      assert.equal(fs.readdirSync(cwdUsado).length, 0);
      assert.equal(fs.readdirSync(cfgUsado).length, 0);
      assert.deepEqual(params.prompt, [
        { type: "text", text: "Revise os quadros." },
        { type: "text", text: "Inspecione o quadro 1" },
        { type: "image", mimeType: "image/jpeg", data: jpegBase64 },
      ]);
      notificar({
        method: "session/update",
        params: {
          sessionId: sid,
          update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: '{"parecer":"Sem cortes."}' } },
        },
      });
    },
  });

  try {
    const original = dublê.transporte;
    const texto = await revisarOpenCode({
      selecao: { ia: "opencode", modelo: modeloOc, esforco: "" },
      cwd: pastaProjeto,
      entrada: montarEntrada(),
      sinal: new AbortController().signal,
      tarefa: "Revise os quadros.",
      transporte: async (opcoes, iniciar) => {
        cwdUsado = opcoes.cwd;
        cfgUsado = opcoes.env?.OPENCODE_CONFIG_DIR;
        return original(opcoes, iniciar);
      },
    });

    assert.equal(texto, '{"parecer":"Sem cortes."}');
    const op = dublê.info();
    assert.equal(op.cmd, "opencode");
    assert.deepEqual(op.args, ["acp"]);
    assert.notEqual(cwdUsado, pastaProjeto);
    assert.ok(cwdUsado && cfgUsado && cwdUsado !== cfgUsado);
    assert.equal(fs.existsSync(cwdUsado), false);
    assert.equal(fs.existsSync(cfgUsado), false);

    assert.equal(op.env.OPENCODE_DB, ":memory:");
    assert.equal(op.env.OPENCODE_DISABLE_PROJECT_CONFIG, "1");
    assert.equal(op.env.OPENCODE_CONFIG_PROJECT_DISABLE, "1");
    assert.equal(op.env.OPENCODE_DISABLE_CLAUDE_CODE, "1");
    assert.equal(op.env.OPENCODE_DISABLE_CLAUDE_CODE_SKILLS, "1");
    assert.equal(op.env.OPENCODE_DISABLE_CLAUDE_CODE_PROMPT, "1");
    assert.deepEqual(JSON.parse(op.env.OPENCODE_CONFIG_CONTENT), {
      update: "disable",
      share: "disabled",
      snapshots: false,
      lsp: false,
      mcp: { servers: {} },
      permissions: [{ action: "*", resource: "*", effect: "deny" }],
    });

    assert.deepEqual(
      dublê.chamadas.map(c => c.metodo),
      ["initialize", "session/new", "session/set_config_option", "session/prompt", "session/delete"]
    );
    assert.deepEqual(dublê.chamadas[1].params, { cwd: cwdUsado, mcpServers: [] });
  } finally {
    fs.rmSync(pastaProjeto, { recursive: true, force: true });
  }
});

test("revisarOpenCode exige suporte a imagem e confirmação explícita do modelo antes do prompt", async () => {
  const semImagem = criarDublê({ imageCap: false });
  await assert.rejects(
    revisarOpenCode({
      selecao: { ia: "opencode", modelo: modeloOc, esforco: "" },
      cwd: tmpdir(),
      entrada: montarEntrada(),
      sinal: new AbortController().signal,
      tarefa: "Revise.",
      transporte: semImagem.transporte,
    }),
    e => e instanceof ErroIa && /imagens/.test(e.message)
  );
  assert.deepEqual(semImagem.chamadas.map(c => c.metodo), ["initialize"]);

  const naoConfirmou = criarDublê({
    configOptions: [opcaoModelo("opencode/outro-free")],
    aoSetConfig: async () => ({ configOptions: [opcaoModelo("opencode/outro-free")] }),
  });
  await assert.rejects(
    revisarOpenCode({
      selecao: { ia: "opencode", modelo: modeloOc, esforco: "" },
      cwd: tmpdir(),
      entrada: montarEntrada(),
      sinal: new AbortController().signal,
      tarefa: "Revise.",
      transporte: naoConfirmou.transporte,
    }),
    e => e instanceof ErroIa && /não confirmou/.test(e.message)
  );
  assert.deepEqual(
    naoConfirmou.chamadas.map(c => c.metodo),
    ["initialize", "session/new", "session/set_config_option", "session/delete"]
  );

  const modeloViaSetModel = criarDublê({
    models: { currentModelId: "opencode/outro-free", availableModels: [{ modelId: modeloOc }] },
    aoSetModel: async () => ({ currentModelId: "opencode/outro-free" }),
  });
  await assert.rejects(
    revisarOpenCode({
      selecao: { ia: "opencode", modelo: modeloOc, esforco: "" },
      cwd: tmpdir(),
      entrada: montarEntrada(),
      sinal: new AbortController().signal,
      tarefa: "Revise.",
      transporte: modeloViaSetModel.transporte,
    }),
    e => e instanceof ErroIa && /não confirmou/.test(e.message)
  );
  assert.ok(!modeloViaSetModel.chamadas.some(c => c.metodo === "session/prompt"));
});

test("revisarOpenCode bloqueia tool_call, pedido de permissão, RPC do agente e troca de modelo no turno", async () => {
  const eventos = [
    sid => ({ method: "session/update", params: { sessionId: sid, update: { sessionUpdate: "tool_call", toolCallId: "t1" } } }),
    sid => ({ method: "session/update", params: { sessionId: sid, update: { sessionUpdate: "tool_call_update", toolCallId: "t1" } } }),
    sid => ({ id: 99, method: "session/request_permission", params: { sessionId: sid, options: [] } }),
    () => ({ id: 100, method: "fs/read_text_file", params: { path: "segredo" } }),
    sid => ({
      method: "session/update",
      params: { sessionId: sid, update: { sessionUpdate: "config_option_update", configOptions: [opcaoModelo("opencode/outro-free")] } },
    }),
  ];

  for (const criarEvento of eventos) {
    const dublê = criarDublê({
      aoPrompt: async (_params, notificar, sid) => {
        notificar(criarEvento(sid));
      },
    });
    await assert.rejects(
      revisarOpenCode({
        selecao: { ia: "opencode", modelo: modeloOc, esforco: "" },
        cwd: tmpdir(),
        entrada: montarEntrada(),
        sinal: new AbortController().signal,
        tarefa: "Revise.",
        transporte: dublê.transporte,
      }),
      e => e instanceof ErroIa && /ferramenta/.test(e.message)
    );
  }
});

test("revisarOpenCode sanitiza erros brutos, respeita cancelamento e recusa stopReason inválido", async () => {
  const erroBruto = "Bearer sk-segredo-123 email@exemplo.com C:\\segredo\\arquivo";
  await assert.rejects(
    revisarOpenCode({
      selecao: { ia: "opencode", modelo: modeloOc, esforco: "" },
      cwd: tmpdir(),
      entrada: montarEntrada(),
      sinal: new AbortController().signal,
      tarefa: "Revise.",
      transporte: async () => { throw new Error(erroBruto); },
    }),
    e => e instanceof ErroIa && !e.message.includes("sk-segredo") && !e.message.includes("email@exemplo.com")
  );

  let chamado = false;
  const abortado = new AbortController();
  abortado.abort();
  await assert.rejects(
    revisarOpenCode({
      selecao: { ia: "opencode", modelo: modeloOc, esforco: "" },
      cwd: tmpdir(),
      entrada: montarEntrada(),
      sinal: abortado.signal,
      tarefa: "Revise.",
      transporte: async () => { chamado = true; return ""; },
    }),
    e => e instanceof ErroIa && e.message === "cancelado"
  );
  assert.equal(chamado, false);

  const dublêCortado = criarDublê({ stopReason: "max_tokens" });
  await assert.rejects(
    revisarOpenCode({
      selecao: { ia: "opencode", modelo: modeloOc, esforco: "" },
      cwd: tmpdir(),
      entrada: montarEntrada(),
      sinal: new AbortController().signal,
      tarefa: "Revise.",
      transporte: dublêCortado.transporte,
    }),
    e => e instanceof ErroIa && e.motivo === "outro"
  );
});

test("revisarOpenCode recusa modelo não permitido ou esforço não confirmado antes de abrir sessão", async () => {
  let chamado = false;
  for (const modelo of ["auto", "opencode/auto", "anthropic/claude-sonnet-4-5"]) {
    await assert.rejects(
      revisarOpenCode({
        selecao: { ia: "opencode", modelo, esforco: "" },
        cwd: tmpdir(),
        entrada: montarEntrada(),
        sinal: new AbortController().signal,
        tarefa: "Revise.",
        transporte: async () => { chamado = true; return ""; },
      }),
      e => e instanceof ErroIa && /indisponível/.test(e.message)
    );
  }
  assert.equal(chamado, false);

  const semEsforco = criarDublê({
    configOptions: [
      opcaoModelo(),
      { id: "effort", category: "thought_level", currentValue: "high", options: [{ value: "low" }, { value: "high" }] },
    ],
  });
  await assert.rejects(
    revisarOpenCode({
      selecao: { ia: "opencode", modelo: modeloOc, esforco: "xhigh" },
      cwd: tmpdir(),
      entrada: montarEntrada(),
      sinal: new AbortController().signal,
      tarefa: "Revise.",
      transporte: semEsforco.transporte,
    }),
    e => e instanceof ErroIa && /esforço/.test(e.message)
  );
  assert.ok(!semEsforco.chamadas.some(c => c.metodo === "session/prompt"));
});

test("OpenCode: antesDeEnviar roda uma vez logo antes do session/prompt e nunca nas recusas prévias", async () => {
  const base = { selecao: { ia: "opencode", modelo: modeloOc, esforco: "" }, cwd: tmpdir(), entrada: montarEntrada(),
    sinal: new AbortController().signal, tarefa: "Revise." };
  const ok = criarDublê();
  let n = 0;
  assert.equal(await revisarOpenCode({ ...base, transporte: ok.transporte,
    antesDeEnviar: () => { n++; ok.chamadas.push({ metodo: "antes" }); } }), '{"parecer":"Quadro nítido e sem cortes."}');
  assert.equal(n, 1);
  assert.deepEqual(ok.chamadas.map(c => c.metodo).slice(-3), ["antes", "session/prompt", "session/delete"]);
  for (const [dublê, extra] of [[criarDublê({ imageCap: false }), {}],
    [criarDublê({ aoSetConfig: async () => ({ configOptions: [opcaoModelo("opencode/outro-free")] }),
      configOptions: [opcaoModelo("opencode/outro-free")] }), {}],
    [criarDublê(), { selecao: { ia: "opencode", modelo: "opencode/pago", esforco: "" } }]]) {
    let m = 0;
    await assert.rejects(revisarOpenCode({ ...base, ...extra, transporte: dublê.transporte, antesDeEnviar: () => m++ }), ErroIa);
    assert.equal(m, 0);
  }
  let k = 0;
  await assert.rejects(revisarKiro({ sinal: base.sinal, antesDeEnviar: () => k++ }), ErroIa);
  assert.equal(k, 0);
});

test("OpenCode: se antesDeEnviar lançar, o prompt não sai, o erro é o mesmo e as pastas somem", async () => {
  const dublê = criarDublê(), recusa = new Error("limite do estúdio");
  let pastas;
  await assert.rejects(revisarOpenCode({ selecao: { ia: "opencode", modelo: modeloOc, esforco: "" }, cwd: tmpdir(),
    entrada: montarEntrada(), sinal: new AbortController().signal, tarefa: "Revise.", antesDeEnviar: () => { throw recusa; },
    transporte: (op, iniciar) => { pastas = [op.cwd, op.env.OPENCODE_CONFIG_DIR]; return dublê.transporte(op, iniciar); } }),
  e => e === recusa);
  assert.ok(!dublê.chamadas.some(c => c.metodo === "session/prompt"));
  for (const p of pastas) assert.equal(fs.existsSync(p), false);
});

test("OpenCode: as pastas somem mesmo com o programa da IA demorando a sair", async () => {
  const dublê = criarDublê();
  let pastas, saiu;
  await revisarOpenCode({ selecao: { ia: "opencode", modelo: modeloOc, esforco: "" }, cwd: tmpdir(),
    entrada: montarEntrada(), sinal: new AbortController().signal, tarefa: "Revise.",
    transporte: (op, iniciar) => {
      pastas = [op.cwd, op.env.OPENCODE_CONFIG_DIR];
      saiu = once(spawn(process.execPath, ["-e", "setTimeout(()=>{},1000)"],
        { cwd: op.cwd, stdio: "ignore", windowsHide: true }), "exit");
      return dublê.transporte(op, iniciar);
    } });
  try {
    for (const p of pastas) assert.equal(fs.existsSync(p), false);
  } finally { await saiu; }
});
