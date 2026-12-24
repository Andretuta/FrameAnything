import { consultar, versaoDe } from "./ambiente.js";
import { dialogar } from "./stdio.js";

// A mesma leitura local do T3. Nunca enviamos e-mail, identificadores ou tokens
// do app-server à interface, nem renovamos o login para consultar o plano.
export async function iniciarCodex({ pedir, enviar }) {
  await pedir("initialize", { clientInfo: { name: "estudio", title: "FrameAnything", version: "1.0.0" } });
  enviar({ method: "initialized" });
}

const planos = { free: "Free", go: "Go", plus: "Plus", pro: "Pro 200", prolite: "Pro 100", promax: "Pro 500",
  self_serve_business_prolite: "Business Premium", team: "Business", business: "Business",
  enterprise: "Enterprise", ent26: "Enterprise", edu: "Edu", edu_plus: "Edu", edu_pro: "Edu" };

export async function detalhesCodex({ cwd, sinal }) {
  return dialogar({ cmd: "codex", args: ["app-server", "--stdio"], cwd, sinal }, async canal => {
    await iniciarCodex(canal);
    const { account } = await canal.pedir("account/read", { refreshToken: false });
    if (account?.type !== "chatgpt") return {};
    return { plano: Object.hasOwn(planos, account.planType) ? planos[account.planType] : null,
      email: account.email };
  });
}

export const lerModeloCodex = m => ({
  id: m.id, nome: m.displayName?.replace(/-(Astra|Sol|Luna|Terra)$/i, " $1"),
  esforcos: m.supportedReasoningEfforts?.map(e => e.reasoningEffort),
  esforcoPadrao: m.defaultReasoningEffort,
  rapido: m.serviceTiers?.some(t => t.id === "priority" && t.name === "Fast"),
  cyber: m.availableAccessPrograms?.cyber?.includes("standard"),
  padrao: m.isDefault,
  // Só o suporte declarado pelo catálogo da conta. O padrão do protocolo não conta.
  revisaoVisual: Array.isArray(m.inputModalities) && m.inputModalities.includes("image"),
});

export async function modelosCodex({ cwd, sinal }) {
  return dialogar({ cmd: "codex", args: ["app-server", "--stdio"], cwd, sinal }, async ({ pedir, enviar }) => {
    await iniciarCodex({ pedir, enviar });
    const { data } = await pedir("model/list", { limit: 100, includeHidden: false });
    return data.filter(m => !m.hidden).map(lerModeloCodex);
  });
}

// Os parâmetros de inicialização limitam a CLI. Se a versão instalada sinalizar
// outra capacidade, o turno também falha, mesmo que depois chegue "concluído".
const itensInformativos = new Set(["agent_message", "reasoning", "todo_list", "plan", "error", "context_compaction"]);
function alvosDaAcao(tool, args) {
  const base = [tool, typeof args?.id === "string" ? args.id : null,
    typeof args?.cenaId === "string" ? args.cenaId : null];
  // Um ajuste de formato não confirma a duração, nem remover outra cena
  // confirma a remoção que foi recusada. Não registrar valores da arte.
  if (tool === "ajustar_montagem" && args) {
    const alvos = [];
    for (const campo of ["segundos", "formato", "visual", "removerCena", "adicionarApos"]) {
      if (!Object.hasOwn(args, campo)) continue;
      const cena = campo === "removerCena" || campo === "adicionarApos" ? args[campo] : null;
      alvos.push(JSON.stringify([...base, campo, typeof cena === "string" ? cena : null]));
    }
    if (alvos.length) return alvos;
  }
  return [JSON.stringify(base)];
}

export function traduzirCodex(o) {
  if (o?.type === "thread.started") return { tipo: "sessao", id: o.thread_id };
  if (o?.type === "item.started" || o?.type === "item.updated" || o?.type === "item.completed") {
    const item = o.item;
    if (item?.type === "reasoning") return { tipo: "progresso", etapa: "processando" };
    const daPonte = item?.type === "mcp_tool_call" && item.server === "estudio";
    if (!daPonte && !itensInformativos.has(item?.type)) return { tipo: "erro", mensagem: "ponte", parar: true };
  }
  if (o?.type === "item.completed") {
    if (o.item?.type === "agent_message") {
      return { tipo: "texto", delta: o.item.text, completa: true, andamento: o.item.phase === "commentary" };
    }
    if (o.item?.type === "mcp_tool_call") {
      const { status, tool, error, result } = o.item;
      const local = !error && result && typeof tool === "string" && /^[a-z_]{2,64}$/.test(tool);
      // Correlacione só o alvo da chamada no processo deste turno. O conteúdo
      // da edição pode mudar ao corrigir e não vai para eventos ou histórico.
      if (status === "failed") {
        if (local && result.structured_content?.recusaDoEstudio === true) {
          if (result.structured_content.leitura === true) return null;
          return { tipo: "resultado_acao", alvos: alvosDaAcao(tool, o.item.arguments), ok: false };
        }
        return { tipo: "erro", mensagem: "ponte" };
      }
      if (local && status === "completed") {
        try {
          if (JSON.parse(result.content[0].text)?.ok === true)
            return { tipo: "resultado_acao", alvos: alvosDaAcao(tool, o.item.arguments), ok: true };
        } catch { /* uma resposta incompleta não comprova correção */ }
      }
    }
  }
  if (o?.type === "turn.completed") return { tipo: "fim" };
  if (o?.type === "turn.failed" || o?.type === "error") {
    const mensagem = o.error?.message || o.message;
    // Só o aviso numerado de nova tentativa é transitório. Não propague o
    // detalhe da conexão nem use seu status HTTP para escolher outra conta.
    if (o.type === "error" && typeof mensagem === "string" &&
        /^Reconnecting(?:\.{3}|…)?\s+\d+\/\d+(?:\s|$)/i.test(mensagem)) {
      return { tipo: "progresso", etapa: "reconectando" };
    }
    return { tipo: "erro", mensagem };
  }
  return null;
}

export const recursosDesligados = ["shell_tool", "view_image", "image_generation", "plugins", "apps", "hooks", "multi_agent",
  "browser_use", "computer_use", "unified_exec", "sleep_tool", "tool_suggest",
  "skill_mcp_dependency_install", "mcp_connection_sharing", "goals"];

export function argsCodex({ modelo, esforco, velocidade, sessaoId, ponte: { script, url } }) {
  const configuracao = [
    'sandbox_mode="read-only"', 'web_search="disabled"',
    'project_root_markers=["instrucoes.md"]', "project_doc_max_bytes=131072",
    "skills.include_instructions=false", "skills.bundled.enabled=false",
    "memories.use_memories=false", "memories.generate_memories=false",
    ...recursosDesligados.map(f => "features." + f + "=false"),
    // Alguns modelos habilitam orquestração por padrão. Mantenha a ponte direta
    // e retire ferramentas de sistema também do catálogo aninhado do modelo.
    'features.code_mode={enabled=false,excluded_tool_namespaces=["functions","clock","collaboration"],direct_only_tool_namespaces=["mcp__estudio"]}',
    "features.multi_agent_v2={enabled=false,disable_native_tools=true}",
    "tools.experimental_request_user_input.enabled=false", "tools.update_plan.enabled=false",
    "mcp_servers.estudio.required=true",
    // Autoriza só a ponte deste turno. Excluir por ela cria um pedido para o dono.
    'mcp_servers.estudio.default_tools_approval_mode="approve"',
    "mcp_servers.estudio.command=" + JSON.stringify(process.execPath),
    "mcp_servers.estudio.args=" + JSON.stringify([script, url]),
    'mcp_servers.estudio.env_vars=["ESTUDIO_TURNO_TOKEN"]',
  ];
  if (esforco) configuracao.push("model_reasoning_effort=" + JSON.stringify(esforco));
  if (velocidade === "fast") configuracao.push('service_tier="fast"');
  return ["exec", ...(sessaoId ? ["resume", sessaoId] : []),
    "--json", "--skip-git-repo-check", "--ignore-user-config", "--ignore-rules",
    ...configuracao.flatMap(c => ["-c", c]), ...(modelo ? ["-m", modelo] : []), "-"];
}

export async function estadoCodex(executar = consultar, sinal) {
  const versao = await versaoDe("codex", executar, sinal);
  const estado = { id: "codex", nome: "Codex", instalada: !!versao, versao, logada: false, metodo: null, plano: null };
  if (!versao || sinal?.aborted) return estado;
  const { codigo, saida } = await executar("codex", ["login", "status"], sinal);
  if (codigo === 0 && /\bLogged in\b/i.test(saida) && !/not logged in/i.test(saida)) {
    estado.metodo = /ChatGPT/i.test(saida) ? "assinatura" : /API key/i.test(saida) ? "chave" : null;
    estado.logada = !!estado.metodo;
  }
  return estado;
}
