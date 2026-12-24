import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, Square, X } from "lucide-react";
import { tr } from "../../i18n/locale.js";
import { formatarTempo } from "../../i18n/display.js";
import { nomeModelo } from "../../studio/modelos.js";
import {
  aceitarRevisaoVisual,
  analisarRevisaoVisual,
  cancelarRevisaoVisual,
  mensagemDeErro,
  prepararRevisaoVisual,
} from "./studioApi.js";

const JPEG_DATA_URL = /^data:image\/jpe?g;base64,[A-Za-z0-9+/=\s]+$/i;
const SEM_TENTAR = new Set(["SEM_VISAO", "MIDIA_PRIVADA", "LIMITE"]);
const INVALIDA_CHAVE = new Set(["DESATUALIZADA", "CANCELADO", "SEM_VISAO", "MIDIA_PRIVADA", "LIMITE"]);

const MENSAGENS_CODIGO = {
  SEM_VISAO: () => tr("The selected account or model can’t review frames right now. No frames were sent and no other account or model was used."),
  MIDIA_PRIVADA: () => tr("Only drafts made entirely of studio artwork, without contact details or local media, can be reviewed."),
  OCUPADO: () => tr("The studio is busy with another step. Wait a moment and try again. Your preview is unchanged."),
  LIMITE: () => tr("This scene has used its two reviews. Your preview is unchanged."),
  DESATUALIZADA: () => tr("This preview changed before the review finished. Prepare frames again to review the latest version."),
  CAPTURA: () => tr("Couldn’t capture the preview frames locally. Your preview is unchanged."),
  CONECTOR: () => tr("Couldn’t reach the selected model connector. Check your account and try again. Your preview is unchanged."),
  RESPOSTA: () => tr("The model’s visual review reply couldn’t be applied. Your preview is unchanged."),
  CANCELADO: () => tr("Visual review was canceled. Your preview is unchanged."),
  DISCO: () => tr("Couldn’t save the review to this draft. Check free space and try again."),
};

// Quem libera o envio é o marcador revisaoVisual do modelo da conta escolhida.
// Conta e modelo precisam ser explícitos. Sem o marcador, a conferência fica só estrutural.
export function motivoSemRevisaoVisual({ selecao, conta, modelo, modo }) {
  if (modo !== "Build") return "modo";
  if (selecao?.permissao === "leitura") return "leitura";
  if (!selecao?.ia || !selecao.modelo) return "automatico";
  if (!conta || conta.id !== selecao.ia || conta.metodo !== "assinatura") return "assinatura";
  if (!modelo || modelo.id !== selecao.modelo || modelo.revisaoVisual !== true) return "sem_suporte";
  return "";
}

const MENSAGENS_MOTIVO = {
  carregando: () => tr("Checking model…"),
  indisponivel: () => tr("This model isn’t available. Only the local structural check runs and no images are sent."),
  modo: () => tr("Switch to Create mode to review frames. In other modes only the local structural check runs and no images are sent."),
  leitura: () => tr("Read-only permission disables visual review. Local checks remain structural only and no images are sent."),
  automatico: () => tr("Choose an account and a specific model in the chat to review frames. With automatic selection only the local structural check runs and no images are sent."),
  assinatura: () => tr("Visual review needs an account connected by subscription. With this account only the local structural check runs and no images are sent."),
  sem_suporte: destino => tr("{0} doesn’t offer visual review. Only the local structural check runs and no images are sent. To send frames, choose a model with visual review.", destino || tr("This model")),
};

// Só o nome do perfil e o do modelo aparecem na confirmação. Nada de e-mail, link ou chave.
export function rotuloSeguro(texto) {
  const limpo = typeof texto === "string" ? texto.replace(/[\p{Cc}\p{Cf}]/gu, "").trim() : "";
  return limpo && limpo.length <= 120 && !/[@<>]|:\/\/|\b(?:sk|pk|key|token)[-_=:]\S{8,}/i.test(limpo) ? limpo : "";
}

export function erroRevisaoVisual(erro) {
  const code = typeof erro?.code === "string" ? erro.code : "";
  const tradutor = Object.hasOwn(MENSAGENS_CODIGO, code) ? MENSAGENS_CODIGO[code] : null;
  return {
    code,
    mensagem: tradutor ? tradutor() : mensagemDeErro(erro),
    podeTentar: !SEM_TENTAR.has(code),
    invalidaChave: INVALIDA_CHAVE.has(code),
  };
}

function normalizarQuadros(lista) {
  if (!Array.isArray(lista)) return [];
  return lista
    .filter(q => q && Number.isInteger(q.quadro) && q.quadro >= 0 && typeof q.imagem === "string" && JPEG_DATA_URL.test(q.imagem))
    .map(q => ({ quadro: q.quadro, imagem: q.imagem }));
}

export function parearQuadros(antes = [], depois = []) {
  const originais = normalizarQuadros(antes);
  const revisados = normalizarQuadros(depois);
  const porQuadro = new Map(revisados.map(q => [q.quadro, q.imagem]));
  if (porQuadro.size !== originais.length || revisados.length !== originais.length ||
      originais.some(q => !porQuadro.has(q.quadro))) return [];
  return originais.map(q => ({ quadro: q.quadro, antes: q.imagem, depois: porQuadro.get(q.quadro) }));
}

function tempoDoQuadro(quadro, fps) {
  const base = Number.isFinite(fps) && fps > 0 ? fps : 30;
  return formatarTempo(Math.max(0, Number(quadro) || 0) / base);
}

function rotuloCena(cena) {
  const titulo = cena.campo === "livre" && cena.texto ? cena.texto : cena.nome || tr("Scene {0}", cena.indice + 1);
  const tipo = cena.composicao?.v === 2 ? "3D" : "2D";
  return `${cena.indice + 1}. ${titulo} · ${tipo} (${formatarTempo(cena.de)}–${formatarTempo(cena.ate)})`;
}

export default function RevisaoVisual({
  conversaId,
  producaoId,
  revisao,
  cenas,
  fps = 30,
  formato,
  selecao,
  contaSelecionada,
  modeloSelecionado,
  modeloPronto,
  modeloCarregando,
  modeloInvalida,
  modo,
  ocupado,
  chatOcupado,
  emTurno,
  emCurso,
}) {
  const [cenaId, setCenaId] = useState(() => cenas[0]?.id || "");
  const [etapa, setEtapa] = useState("ocioso");
  const [preparo, setPreparo] = useState(null);
  const [analise, setAnalise] = useState(null);
  const [indiceQuadro, setIndiceQuadro] = useState(0);
  const [erro, setErro] = useState(null);
  const [aviso, setAviso] = useState(null);

  const conteudo = useRef(null);
  const abortRef = useRef(null);
  const chaveAtivaRef = useRef(null);
  const seqRef = useRef(0);
  const descartou = useRef(false);

  const cenaAtiva = cenas.some(c => c.id === cenaId) ? cenaId : (cenas[0]?.id || "");
  useEffect(() => {
    if (cenaAtiva !== cenaId) setCenaId(cenaAtiva);
  }, [cenaAtiva, cenaId]);

  const motivo = modeloCarregando ? "carregando" : modeloInvalida ? "indisponivel"
    : motivoSemRevisaoVisual({ selecao, conta: contaSelecionada, modelo: modeloSelecionado, modo });
  const podeRevisar = !motivo;
  const segunda = etapa === "conferir" || etapa === "refinando";
  const emAndamento = ["preparando", "analisando", "refinando", "aceitando"].includes(etapa);
  const bloqueado = ocupado || chatOcupado || emTurno || emCurso || !modeloPronto;
  const contaNome = rotuloSeguro(contaSelecionada?.nome);
  const modeloNome = rotuloSeguro(modeloSelecionado
    ? nomeModelo(contaSelecionada?.tipo, modeloSelecionado.nome) : selecao?.modelo);
  const destino = [contaNome, modeloNome].filter(Boolean).join(" · ");
  const passo = etapa === "ocioso" || etapa === "preparando" ? 0 : etapa === "analisado" || etapa === "aceitando" ? 2 : 1;

  const contexto = JSON.stringify([
    conversaId || "",
    producaoId || "",
    revisao ?? "",
    selecao?.ia || "",
    selecao?.modelo || "",
    selecao?.esforco || "",
    selecao?.velocidade || "",
    selecao?.permissao || "",
    modo || "",
    // A atualização do catálogo bloqueia o botão temporariamente e preserva a comparação em curso.
    motivo === "carregando" ? "" : (motivo || ""),
  ]);

  function cancelarServidor(alvo) {
    if (!alvo?.conversaId || !alvo?.chave) return;
    cancelarRevisaoVisual(alvo, { keepalive: true }).catch(() => {});
  }

  useEffect(() => {
    if (!["preparado", "analisado", "conferir"].includes(etapa)) return;
    const id = requestAnimationFrame(() => {
      conteudo.current?.focus({preventScroll:true});
      conteudo.current?.scrollIntoView({block:etapa === "analisado" ? "start" : "end", inline:"nearest"});
    });
    return () => cancelAnimationFrame(id);
  }, [etapa]);

  function limparExecucao() {
    seqRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    const pendente = chaveAtivaRef.current;
    chaveAtivaRef.current = null;
    if (pendente) cancelarServidor(pendente);
  }

  // Trocar de conta, modelo, esforço, modo ou revisão encerra a sessão. Os quadros
  // autorizados para um destino nunca seguem para outro.
  useEffect(() => {
    pararOuFechar();
    if (descartou.current) setAviso({ texto: tr("The account, model or draft changed. The prepared frames were discarded and nothing else was sent.") });
    descartou.current = false;
    return () => {
      descartou.current = !!chaveAtivaRef.current;
      limparExecucao();
    };
  }, [contexto]);

  function pararOuFechar() {
    limparExecucao();
    setEtapa("ocioso");
    setPreparo(null);
    setAnalise(null);
    setIndiceQuadro(0);
    setErro(null);
    setAviso(null);
  }

  function trocarCena(proximaId) {
    if (emAndamento) return;
    pararOuFechar();
    setCenaId(proximaId);
  }

  async function preparar(alvoCena = cenaAtiva) {
    if (!podeRevisar || bloqueado || !alvoCena || !conversaId || !producaoId) return;
    limparExecucao();
    const seq = seqRef.current;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setEtapa("preparando");
    setPreparo(null);
    setAnalise(null);
    setIndiceQuadro(0);
    setErro(null);
    setAviso(null);
    try {
      const res = await prepararRevisaoVisual({
        conversaId,
        producaoId,
        revisao,
        cenaId: alvoCena, formato,
        selecao,
      }, { signal: ctrl.signal });
      const chave = typeof res?.chave === "string" && res.chave ? res.chave : "";
      if (seq !== seqRef.current || ctrl.signal.aborted) {
        if (chave) cancelarServidor({ conversaId, chave });
        return;
      }
      const quadros = normalizarQuadros(res?.quadros);
      if (!chave || !quadros.length) {
        if (chave) cancelarServidor({ conversaId, chave });
        setErro({ ...erroRevisaoVisual({ code: "CAPTURA" }), acao: "preparar" });
        setEtapa("ocioso");
        return;
      }
      chaveAtivaRef.current = { conversaId, chave };
      const tentativa = Number.isInteger(res?.tentativa) && res.tentativa > 0 ? res.tentativa : 1;
      const modelo = rotuloSeguro(res?.modelo) || destino;
      setPreparo({ chave, modelo, quadros, tentativa, cenaId: alvoCena });
      setEtapa("preparado");
    } catch (e) {
      if (seq !== seqRef.current || ctrl.signal.aborted || e?.name === "AbortError") return;
      setErro({ ...erroRevisaoVisual(e), acao: "preparar" });
      setEtapa("ocioso");
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
    }
  }

  async function analisar(refinar) {
    if (!podeRevisar || bloqueado || !preparo?.chave || !conversaId || !contaNome || !modeloNome) return;
    seqRef.current += 1;
    const seq = seqRef.current;
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setEtapa(refinar ? "refinando" : "analisando");
    setErro(null);
    setAviso(null);
    try {
      const res = await analisarRevisaoVisual({
        conversaId,
        chave: preparo.chave,
        autorizar: true, refinar,
      }, { signal: ctrl.signal });
      if (seq !== seqRef.current || ctrl.signal.aborted) return;
      const alterou = res?.alterou === true;
      const parecer = typeof res?.parecer === "string" ? res.parecer : "";
      const quadros = alterou ? normalizarQuadros(res?.quadros) : [];
      const pares = parearQuadros(preparo.quadros, quadros);
      if (alterou && !pares.length) throw Object.assign(new Error(), { code: "RESPOSTA" });
      setAnalise({ ...res, parecer, alterou, quadros });
      setPreparo(p => ({ ...p, tentativa: res.tentativa ?? p.tentativa }));
      const modificados = pares.map((p, i) => p.antes !== p.depois ? i : -1).filter(i => i >= 0);
      setIndiceQuadro(modificados[Math.floor(modificados.length / 2)] ?? 0);
      setEtapa("analisado");
    } catch (e) {
      if (seq !== seqRef.current || ctrl.signal.aborted || e?.name === "AbortError") return;
      pararOuFechar();
      setErro({ ...erroRevisaoVisual(e), acao: "preparar" });
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
    }
  }

  async function aceitar() {
    if (!podeRevisar || bloqueado || !preparo?.chave || !conversaId) return;
    seqRef.current += 1;
    const seq = seqRef.current;
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setEtapa("aceitando");
    // O evento da nova revisão pode desmontar este cartão antes do retorno HTTP.
    chaveAtivaRef.current = null;
    setErro(null);
    try {
      await aceitarRevisaoVisual({ conversaId, chave: preparo.chave }, { signal: ctrl.signal });
      if (seq !== seqRef.current || ctrl.signal.aborted) return;
      chaveAtivaRef.current = null;
      setPreparo(null);
      setAnalise(null);
      setIndiceQuadro(0);
      setEtapa("ocioso");
    } catch (e) {
      if (seq !== seqRef.current || ctrl.signal.aborted || e?.name === "AbortError") return;
      const info = erroRevisaoVisual(e);
      if (info.invalidaChave) {
        chaveAtivaRef.current = null;
        setPreparo(null);
        setAnalise(null);
        setEtapa("ocioso");
        setErro({ ...info, acao: "preparar" });
      } else {
        chaveAtivaRef.current = { conversaId, chave: preparo.chave };
        setEtapa("analisado");
        setErro({ ...info, acao: "aceitar" });
      }
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
    }
  }

  function tentarNovamente() {
    if (!erro?.podeTentar || bloqueado || emAndamento) return;
    if (erro.acao === "aceitar" && preparo?.chave && analise?.alterou) aceitar();
    else preparar();
  }

  const pares = useMemo(
    () => (analise?.alterou ? parearQuadros(preparo?.quadros, analise.quadros) : []),
    [preparo, analise],
  );
  const camera = cenas.find(c=>c.id===cenaAtiva)?.composicao?.cena3d?.camera;
  const indiceSeguro = pares.length ? Math.min(indiceQuadro, pares.length - 1) : 0;
  const parAtual = pares[indiceSeguro] || null;
  const mostrarFechar = !emAndamento && (etapa !== "ocioso" || !!erro || !!aviso);

  const destinoEnvio = (
    <div className="st-rv-destino" role="group" aria-label={tr("Frames will be sent to")}>
      <strong>{tr("Frames will be sent to")}</strong>
      <dl>
        <div><dt>{tr("Account")}</dt><dd data-destino="conta">{contaNome}</dd></div>
        <div><dt>{tr("Model")}</dt><dd data-destino="modelo">{modeloNome}</dd></div>
      </dl>
    </div>
  );

  return (
    <section
      className="st-rv"
      style={{ "--rv-formato": formato.replace(":", " / ") }}
      data-revisao-visual=""
      data-etapa={etapa}
      data-elegivel={podeRevisar}
      data-motivo={motivo || undefined}
      aria-label={tr("Visual review")}
    >
      <div className="st-rv-topo">
        <span className="st-rv-titulo">
          <Eye size={14} aria-hidden="true" />
          <strong>{tr("Visual review")}</strong>
        </span>
        {!podeRevisar && motivo !== "carregando" && (
          <span className="st-rv-selo">{tr("Structural check only")}</span>
        )}
        {preparo && (
          <span className="st-rv-meta st-mono">
            {preparo.modelo} · {tr("Attempt {0} of 2", preparo.tentativa)}
          </span>
        )}
        {emAndamento && etapa !== "aceitando" && (
          <button
            type="button"
            className="st-btn st-btn-sm st-btn-ghost st-rv-parar"
            data-acao="parar"
            onClick={pararOuFechar}
          >
            <Square size={12} aria-hidden="true" />
            {tr("Stop")}
          </button>
        )}
        {mostrarFechar && (
          <button
            type="button"
            className="st-btn st-btn-sm st-btn-ghost st-rv-fechar"
            data-acao="fechar"
            aria-label={tr("Close visual review")}
            onClick={pararOuFechar}
          >
            <X size={14} aria-hidden="true" />
            {tr("Close")}
          </button>
        )}
      </div>

      {!podeRevisar ? (
        <p className="st-rv-nota" role="status">{MENSAGENS_MOTIVO[motivo](destino)}</p>
      ) : (
        <>
          <ol className="st-rv-passos" aria-label={tr("Visual review steps")}>
            {[tr("Prepare"), tr("Confirm sending"), tr("Compare")].map((nome, i) => (
              <li key={i} aria-current={i === passo ? "step" : undefined}>{nome}</li>
            ))}
          </ol>
          <div className="st-rv-controles">
            <select
              className="st-select st-rv-seletor"
              aria-label={tr("Scene for visual review")}
              value={cenaAtiva}
              disabled={emAndamento}
              onChange={e => trocarCena(e.target.value)}
            >
              {cenas.map(c => (
                <option key={c.id} value={c.id}>{rotuloCena(c)}</option>
              ))}
            </select>
            {etapa === "ocioso" && (
              <button
                type="button"
                className="st-btn st-btn-sm st-rv-preparar"
                data-acao="preparar"
                disabled={bloqueado || !cenaAtiva}
                onClick={() => preparar()}
              >
                {tr("Prepare frames")}
              </button>
            )}
          </div>
          {etapa === "ocioso" && !erro && (
            <p className="st-rv-dica">
              {tr("Frames go to {0} only after you confirm. Up to two reviews per scene.", destino)}
            </p>
          )}

          {emAndamento && (
            <p className="st-rv-status" role="status" aria-live="polite">
              {etapa === "preparando"
                ? tr("Preparing preview frames…")
                : etapa === "analisando" || etapa === "refinando"
                  ? tr("Reviewing frames with {0}…", preparo?.modelo || destino)
                  : tr("Applying visual proposal…")}
            </p>
          )}

          {preparo && (segunda || etapa === "preparado" || etapa === "analisando") && (
            <div className="st-rv-preparo" ref={conteudo} tabIndex={-1}>
              <div className="st-rv-quadros" role="list" aria-label={tr("Prepared preview frames")}>
                {(segunda ? analise.quadros : preparo.quadros).map((q, i) => {
                  const tempo = tempoDoQuadro(q.quadro, fps);
                  return (
                    <figure className="st-rv-quadro" role="listitem" key={q.quadro + "-" + i}>
                      <div className="st-rv-midia">
                        <img
                          src={q.imagem}
                          alt={tr("Frame {0} at {1}", q.quadro, tempo)}
                        />
                      </div>
                      <figcaption className="st-mono">
                        <span>{tr("Frame {0}", q.quadro)}</span>
                        <span>{tempo}</span>
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
              {destinoEnvio}
              <p className="st-rv-aviso">
                {tr("Each send requires your approval and uses chat quota. Only the account and model shown here will receive the frames.")}
                {camera && <> {tr("Final 3D lighting may differ from this preview.")}</>}
              </p>
              <div className="st-rv-acoes">
                <button
                  type="button"
                  className="st-btn st-btn-sm st-btn-primary st-rv-analisar"
                  data-acao="analisar"
                  disabled={bloqueado || emAndamento || !contaNome || !modeloNome}
                  onClick={() => analisar(segunda)}
                >
                  {segunda ? tr("Send adjusted frames for a second review") : tr("Send frames and review")}
                </button>
                <button
                  type="button"
                  className="st-btn st-btn-sm st-btn-ghost"
                  disabled={emAndamento}
                  onClick={segunda ? () => setEtapa("analisado") : pararOuFechar}
                >
                  {tr("Cancel")}
                </button>
              </div>
            </div>
          )}

          {analise && (etapa === "analisado" || etapa === "aceitando") && (
            <div className="st-rv-resultado" ref={conteudo} tabIndex={-1}>
              {analise.parecer && <p className="st-rv-parecer">{analise.parecer}</p>}
              {analise.segunda && <p className="st-rv-parecer">{tr("Second review")} · {analise.segunda}</p>}
              {/* Vale para as duas revisões: parearQuadros só aceita respostas com os mesmos quadros enviados. */}
              <p className="st-rv-dica">
                {tr("Frames reviewed · {0}. To check motion, play the preview.", preparo.quadros.map(q => "#" + q.quadro).join(", "))}
              </p>
              {analise.falhou && <p role="status">{tr("The second review failed. You can still compare the first proposal.")}</p>}
              {analise.mantida && <p role="status">{tr("The second change increased clipping. Keeping the first proposal.")}</p>}
              {!analise.alterou ? (
                <p className="st-rv-mantida" role="status">
                  {tr("No visual changes were proposed. The current preview was kept.")}
                </p>
              ) : (
                <>
                  <div className="st-rv-nota">
                    {camera && analise.ajuste?.fov != null && <div>{tr("Field of view")} · {camera.fov ?? 40}° → {analise.ajuste.fov}°</div>}
                    {camera && analise.ajuste?.orbita != null && <div>{tr("Orbit angle")} · {camera.orbita ?? 0}° → {analise.ajuste.orbita}°</div>}
                    {analise.ajuste?.forma && <div>{tr("Layer {0}", analise.ajuste.forma)}</div>}
                    {tr("Possible crops in samples · {0} → {1}", analise.alertasAntes, analise.alertasDepois)}
                  </div>
                  {parAtual && (
                    <div className="st-rv-comparar" role="group" aria-label={tr("Compare frames")}>
                      <div className="st-rv-comparar-topo">
                        <span className="st-mono">
                          {tr("Frame {0} · {1}", parAtual.quadro, tempoDoQuadro(parAtual.quadro, fps))}
                        </span>
                        {pares.length > 1 && (
                          <div className="st-rv-instantes" role="group" aria-label={tr("Choose frame")}>
                            <button
                              type="button"
                              className="st-rv-nav"
                              aria-label={tr("Previous frame")}
                              disabled={indiceSeguro <= 0}
                              onClick={() => setIndiceQuadro(i => Math.max(0, i - 1))}
                            >
                              <ChevronLeft size={14} aria-hidden="true" />
                            </button>
                            {pares.map((p, i) => (
                              <button
                                key={p.quadro + "-" + i}
                                type="button"
                                className="st-rv-instante st-mono"
                                aria-pressed={i === indiceSeguro}
                                onClick={() => setIndiceQuadro(i)}
                              >
                                #{p.quadro}
                              </button>
                            ))}
                            <button
                              type="button"
                              className="st-rv-nav"
                              aria-label={tr("Next frame")}
                              disabled={indiceSeguro >= pares.length - 1}
                              onClick={() => setIndiceQuadro(i => Math.min(pares.length - 1, i + 1))}
                            >
                              <ChevronRight size={14} aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="st-rv-lado-a-lado">
                        <figure className="st-rv-lado" data-lado="antes">
                          <figcaption>{tr("Before")}</figcaption>
                          <div className="st-rv-midia">
                            {parAtual.antes ? (
                              <img
                                src={parAtual.antes}
                                alt={tr("Before · Frame {0} at {1}", parAtual.quadro, tempoDoQuadro(parAtual.quadro, fps))}
                              />
                            ) : (
                              <span className="st-rv-indisponivel">{tr("Frame unavailable")}</span>
                            )}
                          </div>
                        </figure>
                        <figure className="st-rv-lado" data-lado="depois">
                          <figcaption>{tr("After")}</figcaption>
                          <div className="st-rv-midia">
                            {parAtual.depois ? (
                              <img
                                src={parAtual.depois}
                                alt={tr("After · Frame {0} at {1}", parAtual.quadro, tempoDoQuadro(parAtual.quadro, fps))}
                              />
                            ) : (
                              <span className="st-rv-indisponivel">{tr("Frame unavailable")}</span>
                            )}
                          </div>
                        </figure>
                      </div>
                    </div>
                  )}
                  <div className="st-rv-acoes">
                    <button
                      type="button"
                      className="st-btn st-btn-sm st-btn-primary st-rv-aceitar"
                      data-acao="aceitar"
                      disabled={bloqueado || emAndamento}
                      onClick={aceitar}
                    >
                      {tr("Accept proposal")}
                    </button>
                    <button
                      type="button"
                      className="st-btn st-btn-sm st-btn-ghost st-rv-manter"
                      data-acao="manter"
                      disabled={emAndamento}
                      onClick={pararOuFechar}
                    >
                      {tr("Keep previous")}
                    </button>
                    {analise.tentativa === 1 && <button type="button" className="st-btn st-btn-sm st-rv-refinar"
                      disabled={bloqueado || emAndamento} onClick={() => setEtapa("conferir")}>
                      {tr("Review adjustment")}
                    </button>}
                  </div>
                  <p className="st-rv-dica">
                    {tr("To restore this preview after accepting, choose “Discard changes” before saving.")}
                  </p>
                </>
              )}
            </div>
          )}

          {erro && (
            <div className="st-rv-erro" role="alert" data-erro-code={erro.code}>
              <p>{erro.mensagem}</p>
              {erro.podeTentar && (
                <button
                  type="button"
                  className="st-btn st-btn-sm"
                  disabled={bloqueado || emAndamento}
                  onClick={tentarNovamente}
                >
                  {tr("Try again")}
                </button>
              )}
            </div>
          )}
        </>
      )}

      {aviso && !erro && etapa === "ocioso" && (
        <p className="st-rv-status" role="status">{aviso.texto}</p>
      )}
    </section>
  );
}
