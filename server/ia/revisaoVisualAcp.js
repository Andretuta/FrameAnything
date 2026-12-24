import fs from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { dialogar, removerPasta } from "./stdio.js";
import { classificarErro, ErroIa } from "./rodar.js";

// Modelos específicos com suporte visual conhecido. Jamais aceitar "auto",
// provedores pagos ou modelos sem confirmação de entrada de imagem.
const modelosOpenCodeVisuais = new Set([
  "opencode/nemotron-3.5-super-vl-free",
]);

const base64 = /^[A-Za-z0-9+/]+={0,2}$/;
const recusa = "O provedor tentou usar uma ferramenta durante a revisão. Nada foi aplicado.";
const erroKiroIndisponivel =
  "A revisão visual pelo Kiro está indisponível: o ACP v3 não oferece isolamento de ferramentas nem descarte de sessão.";

const configOpenCodeIsolado = JSON.stringify({
  update: "disable",
  share: "disabled",
  snapshots: false,
  lsp: false,
  mcp: { servers: {} },
  permissions: [{ action: "*", resource: "*", effect: "deny" }],
});

export function compativelAcp(tipo, id) {
  if (typeof tipo !== "string" || typeof id !== "string") return false;
  if (!id || id !== id.trim() || id === "auto" || id.endsWith("/auto")) return false;
  if (tipo === "opencode") return modelosOpenCodeVisuais.has(id);
  // Kiro CLI v3 (3.5.0) rejeita flags v2 de restrição (--agent, --model, --effort,
  // --trust-tools), não documenta bloqueio de ferramentas/hooks/configuração global
  // via ACP e persiste sessões localmente em ~/.kiro/ sem ephemeral ou session/delete.
  if (tipo === "kiro") return false;
  return false;
}

export function entradaAcp(entrada) {
  let content;
  try { content = JSON.parse(entrada)?.message?.content; } catch { /* inválida abaixo */ }
  if (!Array.isArray(content) || !content.length || content.length > 40) throw new ErroIa("outro");
  let imagens = 0, bytes = 0;
  const blocos = content.map(c => {
    if (c?.type === "text" && typeof c.text === "string" && c.text.length <= 20_000) {
      return { type: "text", text: c.text };
    }
    const s = c?.source;
    if (c?.type !== "image" || s?.type !== "base64" || s.media_type !== "image/jpeg" ||
        typeof s.data !== "string" || !s.data.length || !base64.test(s.data) ||
        ++imagens > 16 || (bytes += s.data.length) > 24_000_000) {
      throw new ErroIa("outro");
    }
    return { type: "image", mimeType: "image/jpeg", data: s.data };
  });
  if (!imagens) throw new ErroIa("outro");
  return blocos;
}

function opcoesDe(lista, matcher) {
  return Array.isArray(lista) ? lista.find(matcher) : undefined;
}

function valoresDaOpcao(opcao) {
  if (!Array.isArray(opcao?.options) || !opcao.options.length) return null;
  const valores = [];
  for (const item of opcao.options) {
    if (Array.isArray(item?.options)) {
      for (const sub of item.options) {
        if (typeof sub?.value === "string") valores.push(sub.value);
      }
    } else if (typeof item?.value === "string") {
      valores.push(item.value);
    }
  }
  return valores;
}

const ehOpcaoModelo = c => c?.category === "model" || c?.id === "model";
const ehOpcaoEsforco = c => c?.category === "thought_level" || c?.id === "effort" || c?.id === "effortLevel";

async function confirmarModeloAcp(sessao, modelo, pedir) {
  const sessionId = sessao.sessionId;
  const configOptions = Array.isArray(sessao.configOptions) ? sessao.configOptions : [];
  const opcao = opcoesDe(configOptions, ehOpcaoModelo);
  if (opcao) {
    const permitidos = valoresDaOpcao(opcao);
    if (permitidos && !permitidos.includes(modelo)) {
      throw new ErroIa("outro", "O provedor não confirmou o modelo selecionado.");
    }
    if (opcao.currentValue === modelo) return configOptions;
    const resposta = await pedir("session/set_config_option", { sessionId, configId: opcao.id, value: modelo });
    const atualizada = opcoesDe(resposta?.configOptions, c => c?.id === opcao.id);
    if (atualizada?.currentValue !== modelo) {
      throw new ErroIa("outro", "O provedor não confirmou o modelo selecionado.");
    }
    return resposta.configOptions;
  }
  const disponiveis = sessao.models?.availableModels;
  if (Array.isArray(disponiveis) && disponiveis.some(m => m?.modelId === modelo)) {
    if (sessao.models.currentModelId === modelo) return configOptions;
    const resposta = await pedir("session/set_model", { sessionId, modelId: modelo });
    const confirmado = resposta?.currentModelId === modelo ||
      resposta?.models?.currentModelId === modelo ||
      resposta?.modelId === modelo ||
      opcoesDe(resposta?.configOptions, ehOpcaoModelo)?.currentValue === modelo;
    if (!confirmado) {
      throw new ErroIa("outro", "O provedor não confirmou o modelo selecionado.");
    }
    return Array.isArray(resposta?.configOptions) ? resposta.configOptions : configOptions;
  }
  throw new ErroIa("outro", "O provedor não confirmou o modelo selecionado.");
}

async function confirmarEsforcoAcp(sessionId, configOptions, esforco, pedir) {
  const opcao = opcoesDe(configOptions, ehOpcaoEsforco);
  const permitidos = opcao && valoresDaOpcao(opcao);
  if (!opcao || (permitidos && !permitidos.includes(esforco))) {
    throw new ErroIa("outro", "O esforço selecionado não está disponível para este modelo.");
  }
  if (opcao.currentValue === esforco) return;
  const resposta = await pedir("session/set_config_option", { sessionId, configId: opcao.id, value: esforco });
  const atualizada = opcoesDe(resposta?.configOptions, c => c?.id === opcao.id);
  if (atualizada?.currentValue !== esforco) {
    throw new ErroIa("outro", "O provedor não confirmou o esforço selecionado.");
  }
}

function validarTarefa(tarefa) {
  if (tarefa === undefined) return [];
  if (typeof tarefa !== "string" || !tarefa.trim() || tarefa.length > 20_000) {
    throw new ErroIa("outro");
  }
  return [{ type: "text", text: tarefa }];
}

async function executarRevisaoAcp({
  cmd,
  args,
  selecao,
  entrada,
  sinal,
  tarefa,
  transporte = dialogar,
  deletarSessao = false,
  criarEnv,
  antesDeEnviar,
}) {
  if (sinal?.aborted) throw new ErroIa("outro", "cancelado");
  if (selecao?.esforco && (typeof selecao.esforco !== "string" || !/^[a-z0-9_-]{1,32}$/i.test(selecao.esforco))) {
    throw new ErroIa("outro");
  }
  const prompt = [...validarTarefa(tarefa), ...entradaAcp(entrada)];
  const modelo = selecao.modelo;
  let dirTrabalho, dirConfig;
  let violacao, fechado = false, recusaAntes;
  try {
    dirTrabalho = fs.mkdtempSync(path.join(tmpdir(), "estudio-visual-acp-"));
    dirConfig = criarEnv ? fs.mkdtempSync(path.join(tmpdir(), "estudio-visual-acp-cfg-")) : null;
    const env = criarEnv ? criarEnv(dirConfig) : undefined;
    let texto = "", sessaoId = null;
    const violar = (erro = new ErroIa("outro", recusa)) => {
      violacao = erro;
      throw violacao;
    };
    const notificar = msg => {
      if (!msg || typeof msg !== "object") return;
      // Nenhuma permissão, leitura, escrita, terminal ou pedido do agente é permitido.
      if (msg.id != null || msg.method === "session/request_permission") violar();
      if (msg.method !== "session/update" || !sessaoId || msg.params?.sessionId !== sessaoId) return;
      const u = msg.params?.update;
      if (u?.sessionUpdate === "tool_call" || u?.sessionUpdate === "tool_call_update") violar();
      if (u?.sessionUpdate === "config_option_update") {
        const opcaoModelo = opcoesDe(u.configOptions, ehOpcaoModelo);
        if (opcaoModelo && opcaoModelo.currentValue !== modelo) violar();
        return;
      }
      if (u?.sessionUpdate !== "agent_message_chunk" || u.content?.type !== "text") return;
      const delta = u.content.text;
      if (typeof delta !== "string" || texto.length + delta.length > 128_000) violar(new ErroIa("outro"));
      texto += delta;
    };
    const aoFechar = () => { fechado = true; };
    const opcoesTransporte = {
      cmd, args, cwd: dirTrabalho, sinal, notificar, aoFechar,
      ...(env ? { env } : {}),
    };
    return await transporte(opcoesTransporte, async ({ pedir }) => {
      const init = await pedir("initialize", {
        protocolVersion: 1,
        clientCapabilities: {},
        clientInfo: { name: "estudio", version: "1.0.0" },
      });
      if (init?.agentCapabilities?.promptCapabilities?.image !== true) {
        throw new ErroIa("outro", "O provedor não anunciou suporte a imagens.");
      }
      const sessao = await pedir("session/new", { cwd: dirTrabalho, mcpServers: [] });
      if (typeof sessao?.sessionId !== "string" || !sessao.sessionId.trim()) {
        throw new ErroIa("outro");
      }
      sessaoId = sessao.sessionId;
      try {
        const opcoesAtuais = await confirmarModeloAcp(sessao, modelo, pedir);
        if (selecao.esforco) {
          await confirmarEsforcoAcp(sessaoId, opcoesAtuais, selecao.esforco, pedir);
        }
        if (violacao) throw violacao;
        if (sinal?.aborted) throw new ErroIa("outro", "cancelado");
        try { antesDeEnviar?.(); } catch (e) { recusaAntes = { erro: e }; throw e; }
        const r = await pedir("session/prompt", { sessionId: sessaoId, prompt });
        if (violacao) throw violacao;
        if (sinal?.aborted) throw new ErroIa("outro", "cancelado");
        if (r?.stopReason !== "end_turn" || !texto.trim()) throw new ErroIa("outro");
        return texto;
      } finally {
        if (deletarSessao && sessaoId && !violacao && !fechado) {
          try { await pedir("session/delete", { sessionId: sessaoId }); } catch { /* melhor esforço */ }
        }
      }
    });
  } catch (e) {
    if (recusaAntes) throw recusaAntes.erro;
    if (violacao) throw violacao;
    if (sinal?.aborted) throw new ErroIa("outro", "cancelado");
    if (e instanceof ErroIa) throw e;
    throw new ErroIa(classificarErro(String(e?.message ?? "")));
  } finally {
    await Promise.all([removerPasta(dirConfig), removerPasta(dirTrabalho)]);
  }
}

function envOpenCode(dirConfig) {
  return {
    // O modelo gratuito deve estar disponível na sessão em memória, sem abrir o histórico da pessoa.
    OPENCODE_DB: ":memory:",
    OPENCODE_DISABLE_PROJECT_CONFIG: "1",
    OPENCODE_CONFIG_PROJECT_DISABLE: "1",
    OPENCODE_DISABLE_CLAUDE_CODE: "1",
    OPENCODE_DISABLE_CLAUDE_CODE_SKILLS: "1",
    OPENCODE_DISABLE_CLAUDE_CODE_PROMPT: "1",
    OPENCODE_CONFIG_DIR: dirConfig,
    OPENCODE_CONFIG_CONTENT: configOpenCodeIsolado,
  };
}

export async function revisarOpenCode({ selecao, cwd, entrada, sinal, tarefa, antesDeEnviar, transporte = dialogar }) {
  void cwd; // Nunca encaminha o diretório de projeto ao servidor ACP.
  if (sinal?.aborted) throw new ErroIa("outro", "cancelado");
  if (!selecao || typeof selecao !== "object" || !compativelAcp("opencode", selecao.modelo)) {
    throw new ErroIa("outro", "Modelo indisponível para revisão visual.");
  }
  return executarRevisaoAcp({
    cmd: "opencode",
    args: ["acp"],
    selecao,
    entrada,
    sinal,
    tarefa,
    transporte,
    deletarSessao: true,
    criarEnv: envOpenCode,
    antesDeEnviar,
  });
}

export async function revisarKiro({ sinal }) {
  if (sinal?.aborted) throw new ErroIa("outro", "cancelado");
  throw new ErroIa("outro", erroKiroIndisponivel);
}
