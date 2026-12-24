import { consultar, versaoDe } from "./ambiente.js";
import { dialogar } from "./stdio.js";

// O catálogo do Claude Code não declara entrada de imagem. Todas as famílias
// atuais leem imagens, mas só um identificador oficial da conta recebe o sinal,
// conferido com o nome exibido. Apelidos, sufixos ou nomes estranhos ficam de fora.
const familiaClaude = /^(?:claude-)?(opus|sonnet|haiku|fable)(?:-\d{1,2}){0,2}(?:-\d{8})?$/;
export function visualClaude({ value, displayName } = {}) {
  const familia = typeof value === "string" && familiaClaude.exec(value)?.[1];
  return !!familia && typeof displayName === "string" && displayName.toLowerCase().includes(familia);
}

// A inicialização em JSON informa os modelos da conta sem enviar uma mensagem ao Claude.
export async function modelosClaude({ cwd, sinal }) {
  const args = ["-p", "--verbose", "--no-session-persistence", "--input-format", "stream-json",
    "--output-format", "stream-json", "--restricted", "--tools", "", "--disable-slash-commands",
    "--setting-sources", "", "--strict-mcp-config"];
  return dialogar({ cmd: "claude", args, cwd, sinal }, async ({ pedir }) => {
    const { models } = await pedir("initialize", {}, true);
    return models.filter(m => m.value !== "default").map(m => ({
      id: m.value, nome: m.displayName, esforcos: m.supportedEffortLevels, esforcoPadrao: m.defaultEffortLevel,
      revisaoVisual: visualClaude(m),
    }));
  });
}

export function traduzirClaude(o) {
  if (o?.type === "system" && o.subtype === "init") {
    if (o.tools?.some(t => !t.startsWith("mcp__estudio__")) ||
        o.mcp_servers?.some(s => s.name !== "estudio" || s.status !== "connected") ||
        o.mcp_servers?.length === 0 || o.skills?.length || o.plugins?.some(p => !p.source?.endsWith("@builtin"))) {
      return { tipo: "erro", mensagem: "ponte", parar: true };
    }
    return { tipo: "sessao", id: o.session_id };
  }
  if (o?.type === "stream_event" && o.event?.type === "content_block_delta") {
    const delta = o.event.delta;
    if (delta?.type === "text_delta") return { tipo: "texto", delta: delta.text };
    // Nunca repassar raciocínio, argumentos parciais ou assinaturas.
    if (delta?.type === "thinking_delta") return { tipo: "progresso", etapa: "processando" };
    if (delta?.type === "input_json_delta") return { tipo: "progresso", etapa: "preparando" };
  }
  if (o?.type === "result") return o.is_error
    ? { tipo: "erro", mensagem: o.result || o.subtype } : { tipo: "fim", texto: o.result };
  return null;
}

export function argsClaude({ modelo, esforco, sessaoId, arquivoInstrucoes, ponte: { script, url } }) {
  return ["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
    "--restricted", "--setting-sources", "", "--strict-mcp-config",
    "--mcp-config", JSON.stringify({ mcpServers: { estudio: { command: process.execPath, args: [script, url],
      env: { ESTUDIO_TURNO_TOKEN: "${ESTUDIO_TURNO_TOKEN}" } } } }),
    "--tools", "", "--allowedTools", "mcp__estudio", "--permission-prompts", "none", "--disable-slash-commands",
    "--append-system-prompt-file", arquivoInstrucoes,
    ...(modelo ? ["--model", modelo] : []), ...(esforco ? ["--effort", esforco] : []),
    ...(sessaoId ? ["--resume", sessaoId] : [])];
}

export async function estadoClaude(executar = consultar, sinal, { identificar } = {}) {
  const versao = await versaoDe("claude", executar, sinal);
  const estado = { id: "claude", nome: "Claude Code", instalada: !!versao, versao, logada: false, metodo: null, plano: null };
  if (!versao || sinal?.aborted) return estado;
  const { codigo, saida } = await executar("claude", ["auth", "status", "--json"], sinal);
  try {
    const info = JSON.parse(saida);
    if (codigo === 0 && info?.loggedIn === true) {
      estado.logada = true;
      identificar?.(info.email);
      estado.metodo = info.authMethod === "claude.ai" ? "assinatura" : "chave";
      if (/^(free|pro|max|team|enterprise|premium|education)$/i.test(info.subscriptionType)) estado.plano = info.subscriptionType;
    }
  } catch { /* Um estado ilegível não dá permissão para usar a conta. */ }
  return estado;
}
