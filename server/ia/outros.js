import { consultar, versaoDe } from "./ambiente.js";
import { dialogar } from "./stdio.js";
import { ErroIa } from "./rodar.js";
import { grok, muse } from "./sdk.js";
import { compativelAcp, revisarOpenCode } from "./revisaoVisualAcp.js";
import { idPiVisual, piIsolado, provedoresPi, revisarPi } from "./revisaoVisualPi.js";

function json(texto) {
  try { return JSON.parse(texto); } catch { return null; }
}

const limpar = t => t.replace(/\x1b\[[0-9;]*m/g, "");

export function catalogoOpenCode(saida, contas) {
  const permitidos = new Map();
  for (const item of Array.isArray(contas) ? contas : []) {
    if (!item.connections?.some(c => c.method === "oauth")) continue;
    permitidos.set(item.id, item.connections.some(c => c.method !== "oauth"));
  }
  return limpar(saida).split(/\r?\n/).map(l => l.trim().split(/\s+/)[0]).filter(id => {
    const [servico, modelo] = id.split("/");
    if (!modelo || !permitidos.has(servico)) return false;
    // O OpenCode pode conter OAuth e chaves no mesmo serviço. Nessa situação
    // só expor os modelos que o provedor identifica explicitamente como grátis.
    return !permitidos.get(servico) || (servico === "opencode" && modelo.endsWith("-free"));
  }).map(id => ({ id, nome: id.split("/").slice(1).join("/"),
    ...(permitidos.get("opencode") === false && compativelAcp("opencode", id) && { revisaoVisual: true }) }));
}

async function credenciaisOpenCode(cwd, sinal, executar = consultar) {
  const r = await executar("opencode", ["auth", "list", "--format", "json"], sinal, cwd);
  const lista = r.codigo === 0 && json(r.saida);
  return Array.isArray(lista) ? lista : [];
}

export function catalogoPi(texto) {
  // Só assinaturas. A tabela do Pi tem provider, model, context, max-out, thinking e images.
  // revisaoVisual exige a coluna images = yes numa linha completa; linhas curtas seguem só para o chat.
  const tamanho = /^\d+(?:\.\d)?[KM]?$/;
  return limpar(texto).split(/\r?\n/).flatMap(l => {
    const [provedor, modelo, contexto, saida, raciocinio, imagens, ...resto] = l.trim().split(/\s+/);
    if (!modelo || !provedoresPi.includes(provedor)) return [];
    const id = provedor + "/" + modelo;
    const visual = imagens === "yes" && !resto.length && tamanho.test(contexto) && tamanho.test(saida) &&
      /^(?:yes|no)$/.test(raciocinio) && idPiVisual(id);
    return [{ id, nome: modelo, ...(visual && { revisaoVisual: true }) }];
  });
}
async function modelosPi({ cwd, sinal }, executar = consultar) {
  const r = await executar("pi", [...piIsolado, "--offline", "--list-models"], sinal, cwd);
  return r.codigo === 0 ? catalogoPi(r.saida) : [];
}

function estado(cmd, verificar) {
  return async (executar = consultar, sinal, opcoes = {}) => {
    const versao = await versaoDe(cmd, executar, sinal);
    const logada = !!versao && !sinal?.aborted && !!await verificar(executar, sinal, opcoes);
    return { instalada: !!versao, versao, logada, metodo: logada ? "assinatura" : null };
  };
}

export async function selecionarAcp(sessao, modelo, pedir, cmd) {
  const { sessionId, configOptions = [] } = sessao;
  const opcao = configOptions.find(c => c.category === "model" || c.id === "model");
  // O Kiro V3 pode anunciar a opção de modelo só depois de session/new.
  // Como no adaptador do T3, a escrita explícita precisa preceder o pedido.
  if (opcao || cmd === "kiro-cli") {
    if (opcao?.currentValue === modelo) return;
    const configId = opcao?.id ?? "model";
    const resposta = await pedir("session/set_config_option", { sessionId, configId, value: modelo });
    const atualizado = resposta?.configOptions?.find(c => c.id === configId);
    if (atualizado?.currentValue === modelo || (!atualizado && cmd === "kiro-cli")) return;
  } else if (sessao.models?.availableModels?.some(m => m.modelId === modelo)) {
    if (sessao.models.currentModelId !== modelo) await pedir("session/set_model", { sessionId, modelId: modelo });
    return;
  }
  throw new ErroIa("outro", "O provedor não confirmou o modelo selecionado.");
}

function porAcp(cmd, args) {
  return async ({ cwd, sinal, entrada, instrucoes, modelo, aoEvento, transporte = dialogar }) => {
    let texto = "", id;
    // Sem permissões de terminal, arquivos ou outras ferramentas neste adaptador.
    function notificar({ method, params }) {
      if (method === "session/request_permission") return { outcome: { outcome: "cancelled" } };
      if (method !== "session/update" || !id || params?.sessionId !== id) return;
      const u = params.update;
      if (u?.sessionUpdate === "tool_call" || u?.sessionUpdate === "tool_call_update") {
        throw new ErroIa("outro", "O provedor solicitou uma ferramenta em uma conversa limitada a texto. O turno foi interrompido.");
      }
      if (u?.sessionUpdate !== "agent_message_chunk" || u.content?.type !== "text") return;
      const delta = u.content.text;
      if (typeof delta !== "string" || texto.length + delta.length > 128000) throw new ErroIa("outro");
      texto += delta;
      aoEvento({ tipo: "texto", delta });
    }
    return transporte({ cmd, args, cwd, sinal, notificar }, async ({ pedir }) => {
      await pedir("initialize", { protocolVersion: 1, clientCapabilities: {},
        clientInfo: { name: "estudio", version: "1.0.0" } });
      const sessao = await pedir("session/new", { cwd, mcpServers: [] });
      id = sessao?.sessionId;
      if (!id) throw new ErroIa("outro");
      await selecionarAcp(sessao, modelo, pedir, cmd);
      const r = await pedir("session/prompt", { sessionId: id,
        prompt: [{ type: "text", text: textoParaChat(instrucoes, entrada) }] });
      if (r.stopReason !== "end_turn" || !texto.trim()) throw new ErroIa("outro");
      return { texto };
    });
  };
}

function textoParaChat(instrucoes, entrada) {
  return [instrucoes, "Neste provedor, apenas responda em texto. Não execute ferramentas nem afirme que aplicou edições.", entrada].join("\n\n");
}
export const adicionais = {
  opencode: {
    estado: estado("opencode", async (executar, sinal, { cwd }) =>
      (await credenciaisOpenCode(cwd, sinal, executar)).some(x => x.connections?.some(c => c.method === "oauth"))),
    modelos: async ({ cwd, sinal }) => {
      const credenciais = await credenciaisOpenCode(cwd, sinal);
      const r = await consultar("opencode", ["models"], sinal, cwd);
      return r.codigo === 0 ? catalogoOpenCode(r.saida, credenciais) : [];
    },
    rodar: porAcp("opencode", ["acp"]),
    revisar: revisarOpenCode,
  },
  kiro: {
    estado: estado("kiro-cli", async (executar, sinal, { cwd, identificar }) => {
      const r = await executar("kiro-cli", ["whoami", "--format", "json"], sinal, cwd);
      const dados = json(r.saida.split(/\r?\n/)[0]);
      if (r.codigo !== 0 || !dados?.accountType || /api.?key/i.test(dados.accountType)) return false;
      identificar?.(dados.email);
      return true;
    }),
    modelos: async ({ cwd, sinal }) => {
      const r = await consultar("kiro-cli", ["chat", "--list-models", "--format", "json"], sinal, cwd);
      const dados = r.codigo === 0 && json(r.saida);
      return (dados?.models ?? []).map(m => ({ id: m.model_id, nome: m.model_name, padrao: dados.default_model === m.model_id }));
    },
    rodar: porAcp("kiro-cli", ["acp", "--agent-engine", "v3"]),
  },
  pi: {
    estado: estado("pi", async (executar, sinal, { cwd }) => (await modelosPi({ cwd, sinal }, executar)).length),
    modelos: modelosPi,
    revisar: revisarPi,
    cmd: "pi",
    args: ({ modelo, arquivoInstrucoes }) => [...piIsolado, "--mode", "json", "--print", "--model", modelo,
      "--append-system-prompt", arquivoInstrucoes],
    traduzir: evento => {
      if (evento?.type === "message_end" && evento.message?.role === "assistant") {
        if (evento.message.stopReason !== "stop") return { tipo: "erro" };
        const texto = evento.message.content.filter(c => c.type === "text").map(c => c.text).join("");
        return { tipo: "texto", delta: texto, completa: true };
      }
      return evento?.type === "agent_end" ? { tipo: "fim" } : null;
    },
  },
  grok, muse,
};
