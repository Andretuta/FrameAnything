import { dialogar } from "./stdio.js";
import { recursosDesligados } from "./codex.js";
import { classificarErro, ErroIa } from "./rodar.js";

// As imagens vão em memória, como data URL, para uma sessão efêmera do app-server.
// Sem terminal, arquivos, rede, MCP, skills, plugins ou memória. Qualquer item fora
// de texto/raciocínio ou pedido do programa encerra o processo antes do resultado.
const itensPermitidos = new Set(["userMessage", "agentMessage", "reasoning"]);
const recusa = "O Codex tentou usar uma ferramenta durante a revisão. Nada foi aplicado.";
const base64 = /^[A-Za-z0-9+/]+={0,2}$/;

export function entradaCodex(entrada) {
  let content;
  try { content = JSON.parse(entrada)?.message?.content; } catch { /* inválida abaixo */ }
  if (!Array.isArray(content) || !content.length || content.length > 40) throw new ErroIa("outro");
  let imagens = 0, bytes = 0;
  const blocos = content.map(c => {
    if (c?.type === "text" && typeof c.text === "string" && c.text.length <= 20_000) return { type: "text", text: c.text };
    const s = c?.source;
    if (c?.type !== "image" || s?.type !== "base64" || s.media_type !== "image/jpeg" ||
        typeof s.data !== "string" || !base64.test(s.data) || ++imagens > 16 || (bytes += s.data.length) > 24_000_000) {
      throw new ErroIa("outro");
    }
    return { type: "image", url: "data:image/jpeg;base64," + s.data };
  });
  if (!imagens) throw new ErroIa("outro");
  return blocos;
}

const configuracao = {
  web_search: "disabled", project_doc_max_bytes: 0,
  "skills.include_instructions": false, "skills.bundled.enabled": false,
  "memories.use_memories": false, "memories.generate_memories": false,
  ...Object.fromEntries(recursosDesligados.map(f => ["features." + f, false])),
  "features.code_mode": { enabled: false }, "features.multi_agent_v2": { enabled: false, disable_native_tools: true },
  "tools.experimental_request_user_input.enabled": false, "tools.update_plan.enabled": false,
};

export async function revisarCodex({ selecao, cwd, entrada, sinal, tarefa, antesDeEnviar, transporte = dialogar }) {
  const input = entradaCodex(entrada);
  let texto = "", violacao, terminar, falhar;
  const fim = new Promise((ok, erro) => { terminar = ok; falhar = erro; });
  fim.catch(() => {});
  const violar = () => { violacao = new ErroIa("outro", recusa); throw violacao; };
  function notificar({ method, params, id }) {
    // Aprovação, ferramenta dinâmica, elicitação ou renovação de login: nunca responder.
    if (id != null) violar();
    if (method === "model/rerouted") violar();
    if (/^item\/(started|completed)$/.test(method)) {
      const item = params?.item;
      if (!itensPermitidos.has(item?.type)) violar();
      if (method === "item/completed" && item.type === "agentMessage") {
        if (typeof item.text !== "string" || item.text.length > 128_000) throw new ErroIa("outro");
        texto = item.text;
      }
    }
    if (method === "error" && params?.willRetry === false) falhar(new ErroIa(classificarErro(String(params.error?.message ?? ""))));
    if (method === "turn/completed") {
      const turno = params?.turn;
      if (turno?.status === "completed") terminar(texto);
      else falhar(sinal.aborted ? new ErroIa("outro", "cancelado") : new ErroIa(classificarErro(String(turno?.error?.message ?? ""))));
    }
  }
  const aoFechar = () => falhar(violacao ?? new ErroIa("outro", sinal.aborted ? "cancelado" : undefined));
  const args = ["app-server", "--stdio", ...recursosDesligados.flatMap(f => ["--disable", f])];
  return transporte({ cmd: "codex", args, cwd, sinal, notificar, aoFechar }, async ({ pedir, enviar }) => {
    await pedir("initialize", { clientInfo: { name: "estudio", title: "FrameAnything", version: "1.0.0" },
      capabilities: { experimentalApi: true } });
    enviar({ method: "initialized" });
    const abrir = (extra = {}) => pedir("thread/start", {
      model: selecao.modelo, cwd, ephemeral: true, sandbox: "read-only", approvalPolicy: "never", environments: [],
      allowProviderModelFallback: false, baseInstructions: tarefa,
      config: { ...configuracao, ...(selecao.velocidade === "fast" && { service_tier: "fast" }), ...extra },
    });
    // Servidores MCP da configuração pessoal são desligados pelo nome, sem ler a
    // configuração. Se algum continuar ativo, as imagens não são enviadas.
    async function ativos(threadId) {
      const { data, nextCursor } = await pedir("mcpServerStatus/list", { threadId, detail: "toolsAndAuthOnly" });
      if (!Array.isArray(data) || nextCursor) violar();
      return data.filter(s => s?.runtimeStatus !== "disabled").map(s => s?.name);
    }
    let sessao = await abrir();
    const nomes = await ativos(sessao.thread?.id);
    if (nomes.length) {
      if (!nomes.every(n => typeof n === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(n))) violar();
      sessao = await abrir(Object.fromEntries(nomes.map(n => ["mcp_servers." + n + ".enabled", false])));
      if ((await ativos(sessao.thread?.id)).length) violar();
    }
    const threadId = sessao.thread?.id;
    if (typeof threadId !== "string" || sessao.model !== selecao.modelo || sessao.approvalPolicy !== "never" ||
        sessao.sandbox?.type !== "readOnly" || sessao.sandbox.networkAccess) violar();
    if (sinal?.aborted) throw new ErroIa("outro", "cancelado");
    antesDeEnviar?.();
    await pedir("turn/start", { threadId, input, model: selecao.modelo, ...(selecao.esforco && { effort: selecao.esforco }) });
    const resposta = await fim;
    if (!resposta.trim()) throw new ErroIa("outro");
    return resposta;
  });
}
