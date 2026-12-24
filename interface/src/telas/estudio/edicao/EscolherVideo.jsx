import { tr } from "../../../i18n/locale.js";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BookOpen, CheckCheck, Clapperboard, Film, PencilLine, Search } from "lucide-react";
import { caminhoDe } from "../../rotas.js";
import { listarMontagens, mensagemDeErro } from "../studioApi.js";
import { lerPedido } from "../../../studio/revisao.js";
import { emSegundos } from "../../../i18n/display.js";
import { Arquivo, Dialogo } from "./Controles.jsx";
import "../../../estilo/mesa-chat.css";

const atalhos = () => ({ conversa:tr("Chat"),campanhas:tr("Campaigns"),editor:tr("Full editor"),estilos:tr("Styles"),vozes:tr("Voices"),
  oraculo:tr("Reference hub"),aprendeu:tr("Rules and memory"),higgsfield:"Higgsfield",ias:tr("Settings and providers"),ajustes:tr("Queue and settings") });
const normalizar = t=>t.normalize("NFD").replace(/\p{M}/gu,"").trim().toLowerCase();

function Escolha({ r, navegar, abrirSkills, pedido }) {
  const [busca,buscar] = useState("");
  const [lista,receber] = useState(null);
  const [erro,falhar] = useState("");
  const [tentativa,atualizar] = useState(0);
  const ref = useRef(null);
  const buscaRef = useRef(null);
  const fechar = ()=>r.listar(false);
  useEffect(()=>{
    let ativo = true;
    buscaRef.current?.focus();
    falhar("");
    listarMontagens().then(itens=>{if(ativo)receber(itens);}).catch(e=>{if(ativo)falhar(mensagemDeErro(e));});
    return ()=>{ativo=false;};
  },[tentativa]);
  const q = normalizar(busca);
  const incluir = nome => normalizar(nome).includes(q);
  const itens = lista?.filter(v=>incluir(v.code+" "+v.nome)) ?? [];
  const destinos = Object.entries(atalhos()).filter(([,nome])=>incluir(nome));
  const animar = incluir(tr("New 2D animation drawing video"));
  const importar = incluir(tr("Import media photo image file video audio sound music"));
  const skills = incluir(tr("Video skills"));
  function teclado(e) {
    if(!["ArrowUp","ArrowDown","Enter"].includes(e.key))return;
    const botoes = [...ref.current.querySelectorAll("button:not(:disabled)")];
    if(!botoes.length)return;
    const i = botoes.indexOf(document.activeElement);
    if(e.key==="Enter"){
      if(i===-1 && q && e.target===buscaRef.current){e.preventDefault();botoes[0].click();}
      return;
    }
    e.preventDefault();
    const alvo = i + (e.key==="ArrowDown"?1:-1);
    (botoes[alvo] ?? buscaRef.current).focus();
  }
  return <Dialogo titulo={tr("Edit video")} fechar={fechar}>
    <div onKeyDown={teclado} className="st-busca-acoes">
      <label><Search size={17}/><input ref={buscaRef} aria-label={tr("Search videos and tools")} type="search"
        placeholder={tr("Search the campaign or open a tool…")} value={busca} onChange={e=>buscar(e.target.value)}/></label>
      <div className="st-dialog-body" ref={ref}>
        {(animar || importar) && <div className="st-acoes-montar">
          {animar && <button type="button" className="st-btn" disabled={r.bloqueio}
            onClick={()=>r.abrir("novo", lerPedido(pedido).metas)}><PencilLine size={17}/>{tr("New 2D animation")}</button>}
          {importar && <Arquivo nome={tr("Import media")} desativado={r.bloqueio} aoAbrir={f=>{fechar();r.importar(f);}}/>}
        </div>}
        {r.s && importar && <small>{tr("Files go into the open edit. Close it first to start from scratch.")}</small>}
        {r.bloqueio && <p role="status">{tr("Wait for the current task to finish before opening another video.")}</p>}
        {!lista && !erro && <p role="status">{tr("Loading campaign…")}</p>}
        {erro && <div><p role="alert">{erro}</p><button type="button" className="st-btn" onClick={()=>atualizar(t=>t+1)}>{tr("Retry")}</button></div>}
        {!!itens.length && <div className="st-itens-escolha"><h3>{tr("In this campaign")}</h3>
          {itens.map(v=><button type="button" key={v.id} disabled={r.bloqueio} onClick={()=>r.abrir(v.id,lerPedido(pedido).metas,v.versao)}>
            {v.aprovadaEm ? <CheckCheck size={16} aria-label={tr("Approved")}/> : <Film size={16}/>}
            <span className="st-mono">{v.code}</span><b>{v.nome}</b><small>{v.segundos ? emSegundos(v.segundos) + " · " + v.formato : tr("Script")}</small>
          </button>)}
        </div>}
        {(destinos.length>0 || skills) && <div className="st-itens-escolha"><h3>{tr("Tools")}</h3>
          {skills && <button type="button" onClick={()=>{fechar();abrirSkills();}}><BookOpen size={16}/>{tr("Video skills")}</button>}
          {destinos.map(([id,nome])=><button type="button" key={id}
            onClick={()=>{fechar();navegar(caminhoDe(id,id==="editor" && r.s && r.s.ficha.id!=="novo" ? r.s.ficha.id : undefined));}}>
            <Clapperboard size={16}/>{nome}<ArrowUpRight size={14}/></button>)}
        </div>}
        {lista && !animar && !importar && !skills && !destinos.length && !itens.length && <p role="status">{tr("No videos or tools with this name.")}</p>}
      </div>
    </div>
  </Dialogo>;
}
export default function EscolherVideo(props) {
  const r=props.r;
  if (!r.confirmacao) return r.lista ? <Escolha {...props}/> : null;
  const cancelar = ()=>r.confirmar(null);
  return <Dialogo titulo={tr("Discard this draft?")} fechar={cancelar}>
    <div className="st-dialog-body"><p>{tr("You’ll lose unapplied edits. Saved versions stay in the campaign.")}</p></div>
    <footer className="st-dialog-foot">
      <button type="button" className="st-btn" onClick={cancelar}>{tr("Keep editing")}</button>
      <button type="button" className="st-btn st-btn-danger" onClick={()=>{cancelar();r.confirmacao.acao();}}>{tr("Discard draft")}</button>
    </footer>
  </Dialogo>;
}
