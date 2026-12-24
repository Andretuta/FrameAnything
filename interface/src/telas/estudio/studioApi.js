import { locale, studioLabel, tr } from "../../i18n/locale.js";
import { api } from "../../api.js";
import { criarFilaEdicao } from "../../studio/mudancas.js";

export async function fetchAdsState() {
  try {
    return await api("/api/studio/state");
  } catch (firstErr) {
    await new Promise(r => setTimeout(r, 350));
    try {
      return await api("/api/studio/state");
    } catch {
      throw firstErr;
    }
  }
}

export function patchCampaign(data) {
  return fetch("/api/studio/campaign", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  }).then(async r => {
    const res = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(studioLabel(res.erro) || tr("Couldn’t update the campaign."));
    return res;
  });
}

export function generateAndromeda(topic) {
  return api("/api/studio/andromeda-batch", { topic });
}

export function patchVariation(id, patch) {
  const body = JSON.stringify(patch);
  return fetch(`/api/studio/variations/${encodeURIComponent(id)}`, {
    method: "PATCH",
    // keepalive salva mesmo com a página fechando, mas o navegador recusa mais de 64 KiB.
    // Acima disso, o que ainda não terminou de salvar ao fechar a página pode se perder.
    keepalive: new Blob([body]).size <= 60_000,
    headers: { "Content-Type": "application/json" },
    body,
  }).then(async r => {
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(studioLabel(data.erro) || tr("Couldn’t save the variation."));
    return data;
  });
}

export function autoFixVariation(id) {
  return api(`/api/studio/variations/${encodeURIComponent(id)}/autofix`, {});
}

export function deleteVariation(id) {
  return fetch(`/api/studio/variations/${encodeURIComponent(id)}`, { method: "DELETE" }).then(async r => {
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(studioLabel(data.erro) || tr("Couldn’t delete the variation."));
    return data;
  });
}

export function bulkApplyProof(proofId, cobrirTelefones = true) {
  return api("/api/studio/bulk/proof", { proofId, cobrirTelefones });
}

export function bulkAutoFix() {
  return api("/api/studio/bulk/autofix", {});
}

export function toggleOcrMask(proofId, enabled) {
  return api("/api/studio/ocr-mask", { proofId, enabled });
}

export function uploadClipMeta(clip) {
  return api("/api/studio/clips", clip);
}

export function detectTrackDrop(trackId) {
  return api("/api/studio/detect-drop", { trackId });
}

export function toggleHiggsfieldConnect(connected) {
  return api("/api/studio/higgsfield/connect", { connected });
}

export function generateHiggsfieldClip(payload) {
  return api("/api/studio/higgsfield/generate", payload);
}

export const lerIas = (conferir = false) => api("/api/studio/ias" +
  (conferir ? "?conferir=" + (conferir === true ? "1" : encodeURIComponent(conferir)) : ""));
export const salvarConfigIas = parcial => api("/api/studio/ias/config", parcial);
export const entrarNaIa = (id, trocar = false, dispositivo = false) => api(`/api/studio/ias/${encodeURIComponent(id)}/entrar`,
  { trocar, confirmar: trocar, dispositivo });
export const cancelarLogin = id => api(`/api/studio/ias/${encodeURIComponent(id)}/cancelar-login`, {});
export const atualizarPrograma = (id, versao) => api(`/api/studio/ias/${encodeURIComponent(id)}/atualizar`,
  { confirmar: true, versao });
export const alterarPerfil = (acao, id, campos, conectar) =>
  api("/api/studio/ias/perfis", { acao, id, campos, conectar, confirmar: acao === "remover" });
export const lerBinarios = tipo => api("/api/studio/ias/programas/" + encodeURIComponent(tipo));
export const desconectarIa = (id, sairDoPrograma) =>
  api(`/api/studio/ias/${encodeURIComponent(id)}/desconectar`, { confirmar: true, sairDoPrograma });
export const lerModelos = id => api(`/api/studio/ias/${encodeURIComponent(id)}/modelos`);
export const lerConversa = () => api("/api/studio/chat");
export const lerProducao = conversaId => api("/api/studio/chat/producao?conversaId=" + encodeURIComponent(conversaId));
export const descartarProducao = pedido => api("/api/studio/chat/producao/descartar", pedido);
export const salvarProducao = async pedido => {
  await edicoes.enviarTudo();
  return api("/api/studio/chat/producao/salvar", pedido);
};
export const listarMontagens = () => api("/api/studio/chat/montagens");
export const preverEstilo = (edicao,receitaId) => api("/api/studio/chat/prever-estilo",{edicao,receitaId});
export const lerProposta = id => api("/api/studio/chat/propostas/" + encodeURIComponent(id));
export async function abrirMontagem(id) {
  await edicoes.enviarTudo();
  return api("/api/studio/chat/montagens/" + encodeURIComponent(id));
}
export async function aplicarMontagem(edicao, aprovar, origem) {
  await edicoes.enviarTudo();
  return api("/api/studio/chat/montagens", { edicao, aprovar, conversaId:origem?.conversaId, producao:origem?.producao });
}
export const edicoes = criarFilaEdicao(patchVariation);
// Fechar a aba com uma edição que não salvou perderia o texto: o navegador pergunta antes.
if (typeof window !== "undefined") window.addEventListener("beforeunload", ev => {
  if (edicoes.temErro()) { ev.preventDefault(); ev.returnValue = true; }
});
export const lerEstilos = atualizar => api("/api/studio/estilos" + (atualizar ? "?atualizar=1" : ""));
export const lerReceita = id => api("/api/studio/estilos/" + encodeURIComponent(id) + "/receita");
export async function alterarEstilo(id, acao, receitaId, instancia, formato) {
  if (!await edicoes.enviar(id)) throw new Error(tr("Resolve pending edits before switching styles."));
  return api("/api/studio/variations/" + encodeURIComponent(id) + "/estilo", { acao, receitaId, instancia, formato });
}
export const enviarMensagem = async mensagem => {
  await edicoes.enviarTudo();
  return api("/api/studio/chat", mensagem);
};
export const pararConversa = (conversaId, turnoId) => api("/api/studio/chat/cancelar", { conversaId, turnoId });
export const desfazerResposta = async conversaId => {
  await edicoes.enviarTudo();
  return api("/api/studio/chat/desfazer", { conversaId });
};
export const novaConversa = (conversaId, guardarVazia) => api("/api/studio/chat/nova", { conversaId, guardarVazia });
export const abrirConversa = (conversaId, id, guardarVazia) =>
  api("/api/studio/chat/conversas/" + encodeURIComponent(id) + "/abrir", { conversaId, guardarVazia });
export const lerAnteriores = (id, antes) =>
  api("/api/studio/chat/conversas/" + encodeURIComponent(id) + "/anteriores?antes=" + antes);
export const editarConversa = (conversaId, id, dados) =>
  api("/api/studio/chat/conversas/" + encodeURIComponent(id) + "/editar", { conversaId, ...dados });
export const responderPedido = async (id, aprovar, conversaId) => {
  if (aprovar) await edicoes.enviarTudo();
  return api(`/api/studio/chat/pedidos/${encodeURIComponent(id)}`, { aprovar, conversaId });
};

function limparSelecao(selecao) {
  if (!selecao || typeof selecao !== "object") return undefined;
  const limpa = {};
  for (const campo of ["ia", "modelo", "esforco", "velocidade", "permissao"]) {
    if (selecao[campo] !== undefined) limpa[campo] = selecao[campo];
  }
  return limpa;
}

async function postRevisaoVisual(caminho, corpo, { signal, keepalive = false } = {}) {
  const r = await fetch(caminho, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept-Language": locale() },
    body: JSON.stringify(corpo),
    signal,
    ...(keepalive ? { keepalive: true } : {}),
  });
  const j = await r.json().catch(() => ({ erro: tr("Invalid response ({0})", r.status) }));
  if (!r.ok || (j && typeof j === "object" && !Array.isArray(j) && j.erro)) {
    const erro = new Error(studioLabel(j?.erro) || r.statusText || tr("Error {0}", r.status));
    erro.code = typeof j?.code === "string" ? j.code : undefined;
    erro.status = r.status;
    throw erro;
  }
  return j;
}

export const prepararRevisaoVisual = ({ conversaId, producaoId, revisao, cenaId, formato, selecao }, opcoes) =>
  postRevisaoVisual("/api/studio/chat/revisao-visual/preparar", {
    conversaId,
    producaoId,
    revisao,
    cenaId, formato,
    selecao: limparSelecao(selecao),
  }, opcoes);

export const analisarRevisaoVisual = ({ conversaId, chave, autorizar, refinar = false }, opcoes) =>
  postRevisaoVisual("/api/studio/chat/revisao-visual/" + (refinar ? "refinar" : "analisar"), {
    conversaId,
    chave,
    autorizar: autorizar === true,
  }, opcoes);

export const aceitarRevisaoVisual = ({ conversaId, chave }, opcoes) =>
  postRevisaoVisual("/api/studio/chat/revisao-visual/aceitar", {
    conversaId,
    chave,
  }, opcoes);

export const cancelarRevisaoVisual = ({ conversaId, chave }, opcoes) =>
  postRevisaoVisual("/api/studio/chat/revisao-visual/cancelar", {
    conversaId,
    chave,
  }, { keepalive: true, ...opcoes });

export function mensagemDeErro(erro) {
  const removida = locale() === "en" && /^A skill «(.+)» saiu da biblioteca ou mudou\. Remova-a da lista para continuar\.$/.exec(erro?.message);
  if (removida) return tr("The skill “{0}” changed or is missing. Remove it to continue.", removida[1]);
  return erro instanceof TypeError || !erro?.message
    ? tr("Lost connection to the studio. Check that the server is running and try again.")
    : studioLabel(erro.message);
}

export function navigateTransition(ir, path) {
  const classes = typeof document !== "undefined" && document.documentElement?.classList;
  const parado = classes?.contains?.("movimento-nunca") ||
    (!classes?.contains?.("movimento-sempre") && globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  if (!parado && typeof document !== "undefined" && typeof document.startViewTransition === "function") {
    try {
      const vt = document.startViewTransition(() => ir(path));
      vt?.ready?.catch(() => {});
      vt?.finished?.catch(() => {});
    } catch {
      ir(path);
    }
  } else {
    ir(path);
  }
}
