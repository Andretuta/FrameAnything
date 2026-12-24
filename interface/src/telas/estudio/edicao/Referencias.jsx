import { tr } from "../../../i18n/locale.js";
import { useEffect, useRef, useState } from "react";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { aceitarVisual } from "../../../studio/midiaCenas.js";
import { analisarReferencias } from "../../../studio/amostrarReferencia.js";
import { FONTES_LEGENDA, TIPOS_LEGENDA, TRANSICOES, visualValido } from "../../../studio/montagem.js";
import { ajustarDuracao } from "../../../studio/revisao.js";
import { emSegundos } from "../../../i18n/display.js";
import { Dialogo, Icone } from "./Controles.jsx";

const chave="estudio.visual.pessoal.v1";
function ler() {
  try {
    const itens = JSON.parse(localStorage.getItem(chave));
    return Array.isArray(itens) ? itens.filter(i=>i && typeof i.nome==="string" && typeof i.id==="string" && visualValido(i.visual)) : [];
  } catch { return []; }
}

function Cores({ paleta }) {
  return <div className="st-paleta-dna">{paleta.map((cor,i)=><i key={i} style={{backgroundColor:cor}} title={cor}/>)}</div>;
}

export default function Referencias({ visual, plano, alterarPlano, fechar }) {
  const [resultado, definir] = useState(null);
  const [nome, nomear] = useState("");
  const [selecao, selecionar] = useState(null);
  const [salvos, listar] = useState(ler);
  const [erro, falhar] = useState("");
  const [progresso, mostrar] = useState(null);
  const [ritmo, seguir] = useState("atual");
  const [texto, usarTexto] = useState(false);
  const [remover, indicar] = useState(null);
  const [aviso, avisar] = useState("");
  const ref=useRef(null);
  const lerAgora=useRef(null);
  const estilo=selecao?.visual ?? (resultado ? {...visual,...resultado.visual,...(texto && resultado.texto)} : visual);
  const duracao=selecao ? selecao.duracaoMedia : resultado?.duracaoMedia;
  const bpm=(selecao || resultado)?.bpm;
  const alvoTempo=ritmo==="pulsos" && bpm ? 4*60/bpm : ritmo==="cortes" ? duracao : null;
  const tempoTotal=Math.round(alvoTempo*plano.cenas.length*100)/100;
  const carregando=progresso!==null;
  useEffect(()=>()=>lerAgora.current?.abort(),[]);
  async function abrir(arquivos) {
    if(!arquivos.length || lerAgora.current)return;
    const ctrl = new AbortController();
    lerAgora.current=ctrl;
    falhar("");avisar("");mostrar(0);
    try{
      const medidas=await analisarReferencias(arquivos,ctrl.signal,mostrar);
      if(!ctrl.signal.aborted){selecionar(null);definir(medidas);seguir("atual");usarTexto(false);}
    }catch(e){if(!ctrl.signal.aborted)falhar(e.message);}
    finally { if(!ctrl.signal.aborted)mostrar(null);lerAgora.current=null; }
  }
  function guardar(itens) {
    try {localStorage.setItem(chave,JSON.stringify(itens));listar(itens);falhar("");return true;}
    catch {falhar(tr("This browser couldn’t save the style."));return false;}
  }
  function salvar(){
    const item = {id:crypto.randomUUID(), nome:nome.trim(), visual:estilo, duracaoMedia:duracao ?? null, bpm:bpm ?? null};
    if(guardar([item,...ler()])){
      nomear("");avisar(tr("Saved the style in this browser."));indicar(null);
    }
  }
  function aplicar(){
    try{
      const alvo={...plano,visual:estilo};
      // O ritmo é optativo. Ao segui-lo, todas as cenas recebem o mesmo
      // intervalo, inclusive quando o rascunho tinha cortes irregulares.
      alterarPlano(alvoTempo ? ajustarDuracao({...alvo,cenas:alvo.cenas.map(c=>({...c,segundos:1}))},tempoTotal) : alvo);
      fechar();
    }catch(e){falhar(e.message);}
  }
  return <Dialogo titulo={tr("Visual DNA")} fechar={fechar} classe="st-dialogo-dna">
    <div className="st-dialog-body">
      <p>{tr("Combine up to three photos or videos. The studio analyzes the first 15 seconds of each video in this browser.")}</p>
      <input type="file" ref={ref} hidden multiple accept={aceitarVisual} aria-label={tr("Visual references")}
        onChange={e=>{const arquivos=Array.from(e.target.files);e.target.value="";abrir(arquivos);}}/>
      <button type="button" className="st-soltar-dna" disabled={carregando} onClick={()=>ref.current.click()}
        onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();e.stopPropagation();abrir(Array.from(e.dataTransfer.files));}}>
        <ImagePlus size={19}/>{carregando ? tr("Analyzing ") + progresso + "%" : tr("Drop or choose references")}
      </button>
      {resultado && !selecao && <div className="st-leitura-visual">
        <Cores paleta={resultado.paleta}/>
        <b>{resultado.quadros} {resultado.quadros===1 ? tr("frame") : tr("frames")} · {resultado.segundos ?
          resultado.cortes+tr(" likely cuts") : tr("Still image")}</b>
        {resultado.segundos>0 && <dl className="st-sinais-dna">
          <div><dt>{tr("Motion")}</dt><dd>{resultado.eixo || tr("No dominant direction")}</dd></div>
          <div><dt>{tr("Suggested transition")}</dt><dd>{TRANSICOES[resultado.transicao]}</dd></div>
          <div><dt>{tr("Time per scene")}</dt><dd>{duracao ? "≈ "+emSegundos(duracao) : tr("No clear cuts")}</dd></div>
          <div><dt>{tr("Music beat")}</dt><dd>{bpm ? "≈ "+bpm+tr(" per minute") : tr("No beat confirmed")}</dd></div>
        </dl>}
        {resultado.texto && <label className="st-usar-ritmo">
          <input type="checkbox" checked={texto} onChange={e=>usarTexto(e.target.checked)}/>
          <span>{tr("Use suggested caption settings")} <small>{FONTES_LEGENDA[resultado.texto.fonte]} · {TIPOS_LEGENDA[resultado.texto.legenda]} ·
            {" "+resultado.texto.escala}{tr("% · vertical position of")} {resultado.texto.alturaLegenda}%</small></span>
        </label>}
        <small>{tr("Colors guide the drawings. Light, contrast, saturation and vignette affect the whole edit. Check the preview before applying.")}</small>
      </div>}
      <div className="st-amostra-dna">
        <Cores paleta={[estilo.fundo,estilo.tinta]}/>
        <div><strong>{selecao?.nome ?? (resultado ? tr("Suggested style") : tr("Current look"))}</strong>
          <p>{tr("Light")} {estilo.luz}{tr("% · Contrast")} {estilo.contraste}{tr("% · Saturation")} {estilo.saturacao}%</p></div>
      </div>
      {(duracao>0 || bpm>0) && <label className="st-atributo">{tr("Edit pacing")}
        <select className="st-input" value={ritmo} onChange={e=>seguir(e.target.value)}>
          <option value="atual">{tr("Keep my cuts")}</option>
          {duracao>0 && <option value="cortes">{tr("Use an average of")} {emSegundos(duracao)} {tr("per scene")}</option>}
          {bpm>0 && <option value="pulsos">{tr("Four beats per scene ·")} {bpm} BPM</option>}
        </select>
        {alvoTempo>0 && <small>{tr("Duration after applying ·")} {emSegundos(tempoTotal)}</small>}
      </label>}
      <div className="st-salvar-visual">
        <input className="st-input" type="text" placeholder={tr("Name for this style")} maxLength="65" aria-label={tr("Style name")}
          value={nome} onChange={e=>nomear(e.target.value)}/>
        <button type="button" disabled={!nome.trim() || carregando} className="st-btn" onClick={salvar}><Plus size={15}/>{tr("Save style")}</button>
      </div>
      {(aviso || erro) && <p role={erro ? "alert":"status"}>{erro || aviso}</p>}
      {salvos.length>0 && <div className="st-lista-dna">
        <h3>{tr("My styles")}</h3>
        {salvos.map(v=><div key={v.id}>
          <button type="button" aria-pressed={v.id===selecao?.id} onClick={()=>{selecionar(v.id===selecao?.id ? null : v);seguir("atual");indicar(null);}}>
            <Cores paleta={[v.visual.fundo,v.visual.tinta]}/><span>{v.nome}</span>
          </button>
          {remover===v.id ? <>
            <button type="button" className="st-btn st-btn-sm" onClick={()=>indicar(null)}>{tr("Cancel")}</button>
            <button type="button" className="st-btn st-btn-sm" onClick={()=>{
              if(guardar(ler().filter(item=>item.id!==v.id))) { indicar(null);if(selecao?.id===v.id){selecionar(null);seguir("atual");}avisar(tr("Style removed.")); }
            }}>{tr("Remove")}</button></> : <Icone titulo={tr("Remove ")+v.nome} onClick={()=>indicar(v.id)}><Trash2 size={15}/></Icone>}
        </div>)}
      </div>}
      <small>{tr("The studio suggests type based on stroke size and spacing. Adjust the font in Visual.")}
        {" "}{tr("Audio analysis works on videos lasting 3–30s and up to 16 MB. Only settings are saved.")}</small>
    </div>
    <footer className="st-dialog-foot">
      <button type="button" className="st-btn" onClick={fechar}>{carregando ? tr("Stop analysis") : tr("Close")}</button>
      <button type="button" className="st-btn st-btn-primary" onClick={aplicar} disabled={carregando || (!resultado&&!selecao)}>{tr("Use in draft")}</button>
    </footer>
  </Dialogo>;
}
