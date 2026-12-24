import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Columns2, Film, Play, RotateCcw, SlidersHorizontal, VolumeX, X } from "lucide-react";
import { tr } from "../../i18n/locale.js";
import { emSegundos, formatarTempo } from "../../i18n/display.js";
import { duracao, linhaDoTempo } from "../../studio/montagem.js";
import { lerProducao, mensagemDeErro } from "./studioApi.js";
import ArteProgramada from "./edicao/ArteProgramada.jsx";
import Desenho from "./edicao/Desenho.jsx";
import RevisaoVisual from "./RevisaoVisual.jsx";

const PreviaRapida = lazy(() => import("./edicao/PreviaRapida.jsx"));
const etapas = () => ({
  rascunho: tr("Building the cut"), aguardando: tr("Waiting for your answer"),
  interrompida: tr("Paused at the last saved step"), previa: tr("Ready for review"), salva: tr("Saved in campaign"),
});

// A rede pode cair depois de o servidor gravar a cópia. A mesma revisão usa o
// mesmo identificador mesmo após recarregar a aba. O servidor arbitra a corrida.
function chaveDeSalvar(chave, memoria) {
  const nome = "frameanything.production." + chave;
  if (memoria.current?.chave === chave) return memoria.current.id;
  let id;
  try { id = sessionStorage.getItem(nome); } catch { /* use a memória desta aba */ }
  id ||= crypto.randomUUID();
  memoria.current = { chave, id };
  try { sessionStorage.setItem(nome, id); } catch { /* sessão sem armazenamento */ }
  return id;
}

// Cartão e compositor usam a mesma leitura da revisão, inclusive depois de uma reconexão.
export function useRegistroProducao(resumo, conversaId, conectado) {
  const { producaoId, revisao, fase } = resumo ?? {};
  const [dados, receber] = useState(null);
  const [erro, falhar] = useState("");
  const [tentativa, tentar] = useState(0);
  useEffect(() => {
    let ativa = true;
    falhar("");
    if (!producaoId || !conectado || fase === "rascunho" || fase === "descartada") return;
    lerProducao(conversaId).then(p => {
      if (!ativa) return;
      if (p.producaoId === producaoId && p.revisao === revisao) receber(p);
      else falhar(tr("This draft changed. Refresh the chat before continuing."));
    }).catch(e => { if (ativa) falhar(mensagemDeErro(e)); });
    return () => { ativa = false; };
  }, [conversaId, producaoId, revisao, fase, tentativa, conectado]);
  const atual = dados && dados.revisao === revisao && dados.producaoId === producaoId && dados.conversaId === conversaId ? dados : null;
  return { atual, erro, tentar };
}

export default function ProducaoChat({ resumo, conversaId, ocupado, habilitada, motion, aoComparar, aoRetomar, enviaMensagem,
  aoSalvar, aoGravar, aoDescartar, aoVoltar, aoSalvarEdicao, manual, editando, emCurso, registro,
  selecao, contaSelecionada, modeloSelecionado, modeloPronto, modeloCarregando, modeloInvalida, modo, emTurno, chatOcupado }) {
  const { producaoId, revisao, fase, salva, medicao } = resumo;
  const chave = [conversaId, producaoId, revisao].join(".");
  const { atual, erro, tentar } = registro;
  const [aberta, abrir] = useState(false);
  const [formato, selecionar] = useState("");
  const [confirmacao, confirmar] = useState(null);
  const confirmando = confirmacao === chave;
  const memoria = useRef(null);
  const foco = useRef(null);
  const descartar = useRef(null);
  const previaReportada = useRef(new Set());
  const entrada = atual?.entrada;
  const cenasLinha = useMemo(() => entrada ? linhaDoTempo(entrada.plano.cenas) : [], [entrada]);
  const cenasProgramadas = useMemo(() => cenasLinha.filter(c => c.composicao && !c.arquivo && !c.segundo), [cenasLinha]);
  const revisaoElegivel = !!(atual && fase === "previa" && habilitada && motion === true && !manual && !editando && !salva && cenasProgramadas.length > 0);
  const previsto = atual?.formatos.includes(formato) ? formato : entrada?.plano.formato;
  const previa = useMemo(() => entrada && { ...entrada, plano: { ...entrada.plano, formato: previsto } }, [entrada, previsto]);
  useEffect(() => { confirmar(null); abrir(false); }, [chave]);
  // A primeira prévia útil só é marcada depois de os quadros da revisão chegarem e pintarem na tela.
  useEffect(() => {
    if (fase !== "previa" || !entrada?.plano?.cenas?.length || !medicao) return;
    const marca = medicao + ":" + revisao;
    if (previaReportada.current.has(marca)) return;
    let cancelado = false, quadro1 = 0, quadro2 = 0;
    const notificar = () => {
      if (cancelado || previaReportada.current.has(marca)) return;
      previaReportada.current.add(marca);
      fetch("/api/studio/chat/diagnostico", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ evento: "previa_visivel", conversaId, medicao, revisao, em: Date.now() }),
      }).then(r => r.json()).catch(() => {});
    };
    if (typeof requestAnimationFrame === "function") {
      quadro1 = requestAnimationFrame(() => { quadro2 = requestAnimationFrame(notificar); });
    } else notificar();
    return () => {
      cancelado = true;
      if (typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(quadro1);
        cancelAnimationFrame(quadro2);
      }
    };
  }, [conversaId, fase, entrada, medicao, revisao]);
  if (fase === "descartada") return <p role="status" className="st-conv-aviso">{tr("Draft discarded")}</p>;
  const comando = { conversaId, producaoId, revisao };
  const mudo = atual && !entrada.plano.trilha && !entrada.plano.visual?.efeitosSonoros && !entrada.plano.cenas.some(c => c.arquivo || c.segundo);
  const travada = ocupado || !habilitada || manual;
  const legenda = etapas()[fase];
  async function salvar() {
    const pedidoId = chaveDeSalvar(chave, memoria);
    if (await aoSalvar({ ...comando, pedidoId })) {
      try { sessionStorage.removeItem("frameanything.production." + chave); } catch { /* sem armazenamento */ }
      foco.current?.focus({ preventScroll: true });
    }
  }
  return <section className="st-producao" aria-label={tr("Production plan")} aria-live="off">
    <div className="st-prod-estado" tabIndex={-1} ref={foco}>
      <span role="status" aria-live="polite">{salva ? <Check size={16}/> : <Film size={16}/>}{legenda}</span>
      <span className="st-mono">{tr("Revision {0}", revisao)}</span>
    </div>
    {resumo.visualAplicada && <p className="st-rv-status st-rv-aplicado" role="status">{tr("Visual proposal applied to the preview.")}</p>}
    {erro && <div role="alert">{erro} <button className="st-btn st-btn-sm" type="button" onClick={() => tentar(n => n + 1)}>{tr("Try again")}</button></div>}
    {atual && <>
      <div className="st-prod-topo">
        <div><h3>{entrada.nome}</h3>
          <span className="st-prod-dados">{emSegundos(duracao(entrada.plano.cenas))} · {entrada.plano.fps} fps
            {mudo && <><VolumeX size={15} aria-hidden="true"/>{tr("No audio")}</>}
          </span>
        </div>
        <div className="st-prod-formatos" role="group" aria-label={tr("Preview format")}>
          {atual.formatos.map(f => <button key={f} type="button" aria-pressed={previsto === f}
            onClick={() => selecionar(f)}>{f}</button>)}
        </div>
      </div>
      {!salva && habilitada && motion === false && entrada.plano.cenas.some(c => c.desenho) &&
        !entrada.plano.cenas.some(c => c.composicao) && <p role="status">{tr("Custom motion is off. This draft uses built-in drawings.")}</p>}
      <ol className="st-prod-cenas">
        {cenasLinha.map(c => <li key={c.id}>
          <span className="st-prod-capa" aria-hidden="true" style={{backgroundColor:entrada.plano.visual.fundo, color:entrada.plano.visual.tinta}}>
            {c.composicao ? <ArteProgramada programa={c.composicao}/> : c.desenho && <Desenho tipo={c.desenho}/>}
          </span>
          <div><small className="st-mono">{formatarTempo(c.de)} – {formatarTempo(c.ate)}</small>
            <strong>{c.campo === "livre" && c.texto ? c.texto : c.nome || tr("Scene {0}", c.indice+1)}</strong>
            {c.composicao?.v === 2 ? <small>RAEA · 3D</small> : c.composicao ? <small>{tr("Custom motion")} · {c.composicao.formas.length === 1
              ? tr("1 shape") : tr("{0} shapes", c.composicao.formas.length)}</small>
              : c.desenho && <small>{tr("Built-in drawing")}</small>}
          </div>
        </li>)}
      </ol>
      <details className="st-prod-direcao">
        <summary><ChevronDown size={14}/>{tr("Creative direction")}
          <span aria-hidden="true">{atual.direcao.paleta.map((cor,i)=><i key={i} style={{backgroundColor:cor}}/>)}</span>
        </summary>
        <dl>{[[tr("Concept"),"conceito"],[tr("Audience"),"publico"],[tr("Art direction"),"arte"],
          [tr("Typography"),"tipografia"],[tr("Camera"),"camera"],[tr("Rhythm"),"ritmo"],[tr("Audio direction"),"audio"]]
          .map(([label,k]) => <div key={k}><dt>{label}</dt><dd>{atual.direcao[k]}</dd></div>)}
          {atual.direcao.hipoteses.length > 0 && <div><dt>{tr("Assumptions")}</dt><dd>{atual.direcao.hipoteses.join(" · ")}</dd></div>}
        </dl>
        <p>{tr("No media credits used. Your chat provider’s usage limits still apply.")}</p>
      </details>
      {revisaoElegivel && <RevisaoVisual key={previsto} formato={previsto}
        conversaId={conversaId}
        producaoId={producaoId}
        revisao={revisao}
        cenas={cenasProgramadas}
        fps={entrada.plano.fps}
        selecao={selecao}
        contaSelecionada={contaSelecionada}
        modeloSelecionado={modeloSelecionado}
        modeloPronto={modeloPronto}
        modeloCarregando={modeloCarregando}
        modeloInvalida={modeloInvalida}
        modo={modo}
        ocupado={ocupado}
        chatOcupado={chatOcupado}
        emTurno={emTurno}
        emCurso={emCurso}
      />}
      {aberta && <Suspense fallback={<p role="status">{tr("Opening preview…")}</p>}>
        <PreviaRapida key={previsto} entrada={previa}/>
      </Suspense>}
      {!habilitada && !salva && <p>{tr("One prompt is off. You can still review this draft and save a separate edit.")}</p>}
      {manual && <p role="status">{tr("Your manual changes are separate. Return to the proposal or save a separate edit.")}</p>}
      {fase === "interrompida" && habilitada && !confirmando && !manual && !editando &&
        <p>{tr("Resuming sends a new request to the selected AI. You can save a separate copy in the editor without AI.")}</p>}
      {confirmando ? <div className="st-prod-fim" role="group" aria-label={resumo.anterior ? tr("Discard changes") : tr("Discard draft")}>
        <p>{resumo.anterior ? tr("Restore the previous preview and lose the changes saved before the interruption? This can’t be undone.")
          : tr("End this draft? Your campaign won’t change.")}</p>
        <button type="button" className="st-btn st-btn-sm" autoFocus onClick={()=>{
          confirmar(null);
          requestAnimationFrame(()=>descartar.current?.focus());
        }}>{tr("Cancel")}</button>
        <button type="button" className="st-btn st-btn-sm" disabled={travada} onClick={()=>aoDescartar(comando)}>
          {resumo.anterior ? tr("Discard changes") : tr("End draft")}</button>
      </div> : <div className="st-prod-acoes">
        <button type="button" className="st-btn st-btn-sm" aria-expanded={aberta} onClick={()=>abrir(v=>!v)}>
          {aberta ? <><X size={15}/>{tr("Close preview")}</> : <><Play size={15}/>{tr("Play")}</>}
        </button>
        {(editando || manual) && <button type="button" className="st-btn st-btn-sm" disabled={ocupado} onClick={aoVoltar}>
          {tr("Back to proposal")}</button>}
        {manual && <button type="button" className="st-btn st-btn-sm" disabled={ocupado} onClick={aoSalvarEdicao}>
          {tr("Save separate edit")}</button>}
        {!editando && !manual && (fase === "previa" || fase === "interrompida" || !habilitada && !salva) &&
          <button type="button" className="st-btn st-btn-sm" disabled={ocupado} onClick={()=>aoComparar(atual)}>
            {resumo.anterior ? <><Columns2 size={16}/>{tr("Compare proposal")}</> : <><SlidersHorizontal size={15}/>{tr("Edit in chat")}</>}
          </button>}
        {!salva && habilitada && <button type="button" ref={descartar} className="st-btn st-btn-sm st-btn-ghost" disabled={travada || editando}
          onClick={()=>resumo.anterior && fase !== "interrompida" ? aoDescartar(comando) : confirmar(chave)}>
          <RotateCcw size={14}/>{resumo.anterior ? tr("Discard changes") : tr("Discard draft")}
        </button>}
        {fase === "previa" && habilitada && <button type="button" className="st-btn st-btn-sm st-btn-primary"
          disabled={travada || editando} onClick={salvar}>{tr("Save a copy")}</button>}
        {(fase === "interrompida" || fase === "aguardando" && !emCurso) && habilitada &&
          <button type="button" className="st-btn st-btn-sm st-btn-primary" disabled={travada || !aoRetomar} onClick={aoRetomar}>
            {enviaMensagem ? tr("Resume and send message") : tr("Resume draft")}</button>}
        {salva && <button type="button" className="st-btn st-btn-sm st-btn-primary" disabled={ocupado}
          onClick={()=>aoGravar(salva.id, {formatos:atual.formatos, semSom:mudo, revisaoEdicao:salva.versao})}>
          <Film size={15}/>{tr("Prepare MP4")}</button>}
      </div>}
    </>}
  </section>;
}
