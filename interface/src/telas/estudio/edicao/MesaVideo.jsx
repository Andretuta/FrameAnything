import { tr, regional, studioLabel } from "../../../i18n/locale.js";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, Check, CheckCheck, Columns2, History, MessageCircle, Redo2, Undo2, X } from "lucide-react";
import { duracao, linhaDoTempo, textoCena } from "../../../studio/montagem.js";
import { instanteDePrevia } from "../../../studio/ensaioCinetic.js";
import { formatarTempo } from "../../../i18n/display.js";
import { conferirPedido } from "../../../studio/revisao.js";
import { Film } from "lucide-react";
import { abrirGravacao } from "../../../studio/gravacao.js";
import { Dialogo, Icone } from "./Controles.jsx";
import Monitor from "./Monitor.jsx";
import Cena from "./Cena.jsx";
import Video from "./Video.jsx";
import Visual from "./Visual.jsx";
import ArteProgramada from "./ArteProgramada.jsx";
import Desenho from "./Desenho.jsx";
import CapaLocal from "../CapaLocal.jsx";
import "../../../estilo/mesa-chat.css";

function Versoes({ r, fechar }) {
  const { ficha } = r.s;
  function restaurar(v) {
    const plano = { ...v.plano, instancia:ficha.plano.instancia };
    const { plano:referencia, nome, tempo, ponto, metas } = r.s;
    r.mudar({ plano, nome:v.nome, tempo:0, ponto:null, referencia, original:{plano:referencia,nome,tempo,ponto,metas}, comparar:true });
    fechar();
  }
  return <Dialogo titulo={tr("Edit history")} fechar={fechar}>
    <div className="st-dialog-body">
      <p>{tr("Open a version as a draft to compare. Apply it to change the campaign.")}</p>
      <div className="st-versoes">
        {[ficha, ...ficha.historico].map((v,i)=>{
          const c = v.plano.cenas[0];
          return <button type="button" key={i} onClick={()=>restaurar(v)} disabled={r.bloqueio || (!i&&!r.sujo)}>
            <span className="st-foto-versao" style={{position:"relative"}}>
              {c.composicao ? <ArteProgramada programa={c.composicao} fundo={v.plano.visual?.fundo}/> : c.arquivo ? <CapaLocal id={c.arquivo.id}/> : c.desenho ? <Desenho tipo={c.desenho}/> : (i+1)}
            </span>
            <span><strong>{v.nome}</strong>
              <small>{i ? tr("Replaced on ")+new Date(v.quando).toLocaleString(regional(),{dateStyle:"short",timeStyle:"short"})
                : ficha.segundos ? tr("Saved version") : tr("Initial sketch")}</small>
            </span>
            <span className="st-mono">{v.plano.formato}<br/>{formatarTempo(duracao(v.plano.cenas))}</span>
          </button>;
        })}
      </div>
    </div>
  </Dialogo>;
}

export function AvisoEdicao({ r }) {
  if (!r.erro && !r.aviso && !r.temporario && !r.ocupado) return null;
  return <div className="st-aviso-edicao" data-erro={!!r.erro} role={r.erro ? "alert" : "status"}>
    <span>{r.ocupado ? tr("Updating edit…") : r.erro || (r.temporario ? tr("Your browser couldn’t keep the draft. Apply to save it.") : r.aviso)}</span>
    {r.conflito && r.s && <button type="button" className="st-btn st-btn-sm" disabled={r.bloqueio}
      onClick={()=>r.aplicar(false,true)}>{tr("Save a copy")}</button>}
    {!r.ocupado && !r.temporario && <Icone titulo={tr("Dismiss message")} onClick={()=>{r.falhar("");r.avisar("");}}><X size={14}/></Icone>}
  </div>;
}

export default function MesaVideo({ r, ativo, aoEditar, somenteLeitura, readOnly, bloqueado, motion, recursosProducao }) {
  const { s } = r;
  const { ficha, plano, ponto, comparar } = s;
  const [aba, abrir] = useState("Cena");
  const [historico, verHistorico] = useState(false);
  const [emEnsaio, ensaiar] = useState(false);
  const ref = useRef(null);
  const id = useId();
  const bloqueadoEdicao = Boolean(r.bloqueio || bloqueado || somenteLeitura || readOnly || r.somenteLeitura || r.readOnly);
  const motionDesligado = motion === false || recursosProducao?.motion === false ||
    r.motion === false || r.recursosProducao?.motion === false ||
    ficha.motion === false || ficha.recursosProducao?.motion === false;
  const linha = linhaDoTempo(plano.cenas);
  const previa = instanteDePrevia(linha, s.tempo, plano.fps);
  const i = previa.cena.indice;
  const quadroAtual = previa.frame;
  const c = plano.cenas[i];
  const aprovada = !r.sujo && ficha.aprovadaEm;
  const precisaSalvar = r.sujo || !ficha.segundos;
  const gravar = f => abrirGravacao(f.id,{revisaoEdicao:f.versao});
  const divergencia = conferirPedido(s.metas,plano).some(a=>!a.ok && a.ajustavel);
  const status = ficha.producaoId && !r.sujo ? tr("Production preview") : r.sujo ? tr("Draft") : aprovada ? tr("Approved") : ficha.segundos ? tr("Saved") : tr("Sketch");
  useEffect(()=>{ ref.current?.scrollTo(0,0); },[aba,ficha.id]);
  function alterarPlano(novo, grupo) {
    if (bloqueadoEdicao) return;
    const tempo = linhaDoTempo(novo.cenas)[i]?.de ?? 0;
    const mudouTempo = novo.cenas.some((c,j)=>c.segundos!==plano.cenas[j]?.segundos);
    r.mudar({plano:novo,...(mudouTempo && {tempo,ponto:null})},grupo);
  }
  function ordenar(cenas, indice) {
    if (bloqueadoEdicao) return;
    r.mudar({plano:{...plano,cenas},tempo:linhaDoTempo(cenas)[indice].de,ponto:null});
  }
  function mudar(patch,grupo) {
    if (bloqueadoEdicao) return;
    const cenas = plano.cenas.map((c,j)=>i===j ? {...c,...patch} : c);
    alterarPlano({...plano,cenas},grupo && c.id+"-"+grupo);
  }
  function legendar() {
    mudar({legendaX:ponto.x,legendaY:ponto.y});
    abrir("Cena");
    requestAnimationFrame(()=>ref.current?.querySelector("textarea")?.focus());
  }
  return <section className="st-mesa-chat" aria-label={tr("Edit in chat workspace")}>
    <header className="st-cabecalho-mesa">
      <div>
        <span className="st-mono">{ficha.id === "novo" ? tr("New") : ficha.roteiro.code}</span>
        <input aria-label={tr("Edit name")} type="text" value={s.nome} maxLength={200} placeholder={tr("Edit name")}
          onChange={e=>r.mudar({nome:e.target.value},"nome")} disabled={bloqueadoEdicao}/>
      </div>
      <span className="st-estado-mesa" data-aprovada={!!aprovada}>{status}</span>
      <Icone titulo={tr("Undo edit")} disabled={!s.antes.length || bloqueadoEdicao} onClick={()=>r.voltar()}><Undo2 size={17}/></Icone>
      <Icone titulo={tr("Redo edit")} disabled={!s.depois.length || bloqueadoEdicao} onClick={()=>r.voltar(true)}><Redo2 size={17}/></Icone>
      {ficha.id!=="novo" && <Icone titulo={tr("Edit history")} disabled={bloqueadoEdicao} onClick={()=>verHistorico(true)}>
        <History size={17}/></Icone>}
      <Icone titulo={tr("Close edit")} onClick={r.fechar} disabled={r.bloqueio}><X size={18}/></Icone>
    </header>
    <div className="st-corpo-mesa">
      <div className="st-ilha-monitor">
        <Monitor s={s} posicionar={r.posicionar} ativo={ativo && !emEnsaio} bloqueado={bloqueadoEdicao}/>
        {comparar && <div className="st-comando-ponto">
          <button type="button" className="st-btn st-btn-sm" disabled={bloqueadoEdicao} onClick={()=>{
            const anterior = s.referencia && s.original ? s.original : {plano:ficha.plano,nome:ficha.nome,tempo:0,ponto:null};
            r.mudar({...anterior,comparar:false,referencia:null,original:null});
          }}><Undo2 size={14}/>{tr("Keep previous")}</button>
        </div>}
        {ponto && !comparar && <div className="st-comando-ponto">
          <span className="st-mono">{ponto.x}% · {ponto.y}%</span>
          <button type="button" className="st-btn st-btn-sm" disabled={bloqueadoEdicao} onClick={legendar}>
            {textoCena(c,ficha.roteiro) ? tr("Move caption") : tr("Caption here")}</button>
          <button type="button" className="st-btn st-btn-sm" onClick={r.conversa}><MessageCircle size={14}/>{tr("Ask AI")}</button>
          <Icone titulo={tr("Clear marker")} onClick={()=>r.posicionar(s.tempo)}><X size={14}/></Icone>
        </div>}
      </div>
      <div className="st-inspetor-chat">
        <div className="st-abas-mesa" role="group" aria-label={tr("Edit controls")}>
          {["Cena","Vídeo","Visual"].map(nome=><button type="button" key={nome} aria-pressed={aba===nome}
            aria-controls={id} onClick={()=>abrir(nome)}>{studioLabel(nome)}{nome==="Vídeo" && divergencia && <span aria-label={tr("Request mismatch")}> !</span>}</button>)}
        </div>
        <div className="st-rolar-controles" id={id} ref={ref}>
          {aba==="Cena"
            ? <Cena key={c.id} {...{r,indice:i,cena:c,linha,quadroAtual,mudar,ordenar,bloqueado:bloqueadoEdicao,motionDesligado}}/>
            : <fieldset disabled={bloqueadoEdicao} aria-label={tr("Edit ") + studioLabel(aba).toLowerCase()}>
                {aba==="Vídeo" && <Video {...{r,alterarPlano,ensaiar}}/>}
                {aba==="Visual" && <Visual {...{r,alterarPlano}}/>}
              </fieldset>}
        </div>
      </div>
    </div>
    <AvisoEdicao r={r}/>
    <footer className="st-mesa-rodape">
      <button type="button" className="st-btn st-btn-sm st-comparar" aria-pressed={comparar}
        disabled={!s.referencia && plano===ficha.plano} onClick={()=>r.set(a=>({...a,comparar:!a.comparar}))}>
        <Columns2 size={15}/>{comparar ? tr("View new version") : tr("Compare")}</button>
      {divergencia && <button type="button" className="st-ir-conferir" onClick={()=>abrir("Vídeo")}>
        {tr("Review request")} <ArrowUpRight size={14}/></button>}
      {ficha.producaoId ? <>
        <button type="button" className="st-btn st-btn-sm" disabled={r.bloqueio}
          onClick={r.fechar}>{tr("Back to proposal")}</button>
        {(r.sujo || ficha.copiaManual) && <button type="button" className="st-btn st-btn-sm st-btn-primary" disabled={bloqueadoEdicao || !s.nome.trim()}
          onClick={()=>r.aplicar(false)}><Check size={15}/>{tr("Save separate edit")}</button>}
      </> : <>
      {!r.sujo && ficha.segundos
        ? <button type="button" className="st-btn st-btn-sm" disabled={r.bloqueio}
            onClick={()=>{ r.fechar(); aoEditar(ficha.id); }}><ArrowUpRight size={15}/>{tr("Open in editor")}</button>
        : <button type="button" className="st-btn st-btn-sm" disabled={bloqueadoEdicao || !s.nome.trim()}
            onClick={()=>r.aplicar(false)}><Check size={15}/>{tr("Apply")}</button>}
      <button type="button" className="st-btn st-btn-sm" disabled={bloqueadoEdicao || !!aprovada || !s.nome.trim() || divergencia}
        title={divergencia ? tr("Review and adjust your request in the Video tab") : tr("Save and approve this version in the campaign")}
        onClick={()=>r.aplicar(true)}><CheckCheck size={16}/>{aprovada ? tr("Approved") : tr("Approve")}</button>
      <button type="button" className="st-btn st-btn-primary st-btn-sm" disabled={bloqueadoEdicao || !s.nome.trim() || divergencia}
        title={divergencia ? tr("Review the request in the Video tab") : tr("Select formats and export with Cinetic")}
        onClick={()=>precisaSalvar ? r.aplicar(false,false,gravar) : gravar(ficha)}>
        <Film size={16}/>{precisaSalvar ? tr("Save and export MP4") : tr("Export MP4")}</button>
      </>}
    </footer>
    {historico && <Versoes r={r} fechar={()=>verHistorico(false)}/>}
  </section>;
}
