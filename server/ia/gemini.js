import { consultar, versaoDe } from "./ambiente.js";
import { dialogar } from "./stdio.js";
import { ErroIa } from "./rodar.js";

export async function estadoGemini(executar = consultar, sinal, { identificar } = {}) {
  const versao = await versaoDe("agy", executar, sinal);
  const resultado = { id: "gemini", nome: "Gemini", instalada: !!versao, versao, logada: false, metodo: null, plano: null };
  if (!versao || sinal?.aborted) return resultado;
  const { codigo, saida } = await executar("agy", ["login", "--status"], sinal);
  if (codigo === 0 && /^Signed in as\s+/im.test(saida) && !/api[ _-]?key/i.test(saida)) {
    resultado.logada = true;
    identificar?.(saida.match(/^Signed in as\s+(\S+)/im)?.[1]);
    resultado.metodo = "assinatura";
  }
  return resultado;
}

export function agruparGemini(saida) {
  const modelos = new Map();
  for (const linha of saida.split(/\r?\n/)) {
    const [slug, titulo] = linha.split("\t");
    if (!/^gemini-[a-z0-9.-]+$/.test(slug) || !titulo) continue;
    const nivel = /-(low|medium|high|xhigh|max)$/.exec(slug)?.[1];
    const id = nivel ? slug.slice(0, -nivel.length - 1) : slug;
    if (!modelos.has(id)) modelos.set(id, {
      id, nome: nivel ? titulo.replace(/\s+\((low|medium|high|xhigh|max)\)$/i, "") : titulo, esforcos: [],
    });
    if (nivel) modelos.get(id).esforcos.push(nivel);
  }
  return [...modelos.values()];
}

// Nomes novos permanecem sem selo até confirmação de que aceitam imagens.
const GEMINI_VISUAL = /^gemini-(?:4-(?:neon|carbon|hydrogen)|helium|(?:2\.5|3(?:\.1)?)-(?:flash|pro)(?:-preview)?)$/;
const NOME_NAO_VISUAL = /\b(?:orchestrator|embedding|audio|tts|speech|imagen|veo|computer use)\b/i;

export function modeloGeminiVisual(modelo) {
  if (typeof modelo?.id !== "string" || !GEMINI_VISUAL.test(modelo.id)) return false;
  if (typeof modelo.nome === "string" && NOME_NAO_VISUAL.test(modelo.nome)) return false;
  return true;
}

export async function modelosGemini({ sinal } = {}, executar = consultar) {
  const { codigo, saida } = await executar("agy", ["models"], sinal);
  if (codigo !== 0) return [];
  return agruparGemini(saida).map(m => modeloGeminiVisual(m) ? { ...m, revisaoVisual: true } : m);
}

// ACP pode perguntar por uma ferramenta direta ou pela chamada intermediária do Antigravity.
// Nunca aprovar terminal, arquivos, outros servidores ou permissões permanentes.
export function responderPermissao({ toolCall, options = [] }, ferramentas) {
  const titulo = toolCall?.title?.trim() ?? "";
  const args = toolCall?.rawInput ?? {};
  const direto = /^Run mcp_estudio_([a-z0-9_]+)\??$/.exec(titulo)?.[1];
  const indireto = /^MCP Tool ([a-z0-9_]+)\??$/.exec(titulo)?.[1];
  const nome = direto || (args.ServerName === "estudio" && indireto === args.ToolName && indireto);
  const autorizar = nome && typeof args === "object" && !("CommandLine" in args) &&
    (!args.ServerName || args.ServerName === "estudio") && (!args.ToolName || args.ToolName === nome) &&
    ferramentas.includes(nome);
  const opcao = options.find(o => o.kind === (autorizar ? "allow_once" : "reject_once"));
  return { outcome: opcao ? { outcome: "selected", optionId: opcao.optionId } : { outcome: "cancelled" } };
}

export async function configurarGemini(pedir, sessao, modelo, esforco) {
  const { sessionId } = sessao;
  let opcoes = sessao.configOptions || [];
  async function mudar(id, valor) {
    const op = opcoes.find(x => x.id === id);
    if (!op?.options?.some(x => x.value === valor)) {
      throw new ErroIa("outro", "Esta opção do Gemini não está disponível na conta. Atualize os modelos.");
    }
    if (op.currentValue === valor) return;
    const dados = await pedir("session/set_config_option", { sessionId, configId: id, value: valor });
    opcoes = dados?.configOptions ?? [];
    if (!opcoes.some(x => x.id === id && x.currentValue === valor)) {
      throw new ErroIa("outro", "O Antigravity não confirmou a escolha do modelo.");
    }
  }
  if (opcoes.some(o => o.id === "model")) {
    await mudar("model", modelo);
    if (esforco) {
      await mudar("thought_level", esforco);
      if (!opcoes.some(x => x.id === "model" && x.currentValue === modelo)) {
        throw new ErroIa("outro", "O Antigravity não confirmou a escolha do modelo.");
      }
    }
  } else {
    const modelId = [modelo, esforco].filter(Boolean).join("-");
    if (!sessao.models?.availableModels?.some(m => m.modelId === modelId)) throw new ErroIa("outro");
    const dados = await pedir("session/set_model", { sessionId, modelId });
    if (dados?.modelId && dados.modelId !== modelId) {
      throw new ErroIa("outro", "O Antigravity não confirmou a escolha do modelo.");
    }
  }
  if (sessao.modes?.currentModeId && sessao.modes.currentModeId !== "default") {
    if (Array.isArray(sessao.modes.availableModes) &&
        !sessao.modes.availableModes.some(m => (m?.id ?? m?.modeId) === "default")) {
      throw new ErroIa("outro", "O Antigravity não confirmou o modo seguro da sessão.");
    }
    const modo = await pedir("session/set_mode", { sessionId, modeId: "default" });
    if (modo?.currentModeId && modo.currentModeId !== "default") {
      throw new ErroIa("outro", "O Antigravity não confirmou o modo seguro da sessão.");
    }
  }
}

export async function rodarGemini({ cwd, ponte, instrucoes, modelo, esforco, entrada, aoEvento, sinal,
  ferramentas, temCartao, transporte = dialogar }) {
  // Uma sessão nova usa a ponte e a autorização deste turno. O histórico recente segue na entrada.
  let texto = "", sessionId, recusada = false;
  function notificar({ method, params }) {
    if (method === "session/request_permission") {
      const resposta = responderPermissao(params, sessionId && params.sessionId === sessionId ? ferramentas : []);
      if (!params.options?.some(o => o.kind === "allow_once" && o.optionId === resposta.outcome.optionId)) recusada = true;
      return resposta;
    }
    if (method !== "session/update" || !sessionId || params?.sessionId !== sessionId) return;
    const u = params.update;
    if (u?.sessionUpdate !== "agent_message_chunk" || u.content?.type !== "text") return;
    const delta = u.content.text;
    if (typeof delta !== "string" || texto.length + delta.length > 128000) throw new ErroIa("outro");
    texto += delta;
    aoEvento({ tipo: "texto", delta });
  }
  const args = ["acp", "--stdio", "--sandbox", "--include-default-customizations=false", "--disable-telemetry"];
  return transporte({ cmd: "agy", args, cwd, sinal, notificar }, async ({ pedir }) => {
    await pedir("initialize", { protocolVersion: 1, clientCapabilities: {}, clientInfo: { name: "estudio", version: "1.0.0" } });
    const sessao = await pedir("session/new", {
      cwd, mcpServers: [{ name: "estudio", command: process.execPath, args: [ponte.script, ponte.url],
        env: [{ name: "ESTUDIO_TURNO_TOKEN", value: ponte.token }] }],
      _meta: { antigravity: { systemPrompt: { append: instrucoes }, eagerMcpServers: ["estudio"] } },
    });
    sessionId = sessao.sessionId;
    if (!sessionId) throw new ErroIa("outro");
    await configurarGemini(pedir, sessao, modelo, esforco);
    const fim = await pedir("session/prompt", { sessionId, prompt: [{ type: "text", text: entrada }] });
    if (recusada) throw new ErroIa("outro", "O Gemini tentou usar uma ferramenta fora do estúdio. Confira as ações antes de repetir.");
    if (fim?.stopReason !== "end_turn" || (!texto.trim() && !temCartao?.())) throw new ErroIa("outro");
    return { texto };
  });
}
