import { useLocale } from "../../../i18n/useLocale.js";
import { tr, studioLabel } from "../../../i18n/locale.js";
import { useEffect, useMemo, useState } from "react";
import { Film, Play, Search, X } from "lucide-react";
import { lerEstilos, mensagemDeErro } from "../studioApi.js";
import Amostra from "./Amostra.jsx";
import { Dialogo } from "./Controles.jsx";

const normalizar = s => s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim();

export default function EstilosDaMesa({ atual, fechar, escolher }) {
  const [itens, definir] = useState([]);
  const [busca, buscar] = useState("");
  const [erro, falhar] = useState("");
  const [ativo, destacar] = useState(null);
  const [amostra, tocar] = useState(null);
  const [grupo, filtrar] = useState("");
  useEffect(()=>{
    let vendo=true;
    lerEstilos(false).then(dados=>{ if(vendo) definir(dados.estilos); })
      .catch(e=>{ if(vendo) falhar(mensagemDeErro(e)); });
    return ()=>{ vendo=false; };
  },[]);
  const language = useLocale();
  const colecoes = useMemo(()=>[["video",tr("Video")],["motion","Motion"]].map(([id,titulo])=>({
    id, titulo, itens:itens.filter(e=>e.pacote===(id==="motion") && normalizar(studioLabel(e.nome)+" "+e.nome+" "+studioLabel(e.categoria)+" "+e.categoria+" "+e.familia+" "+e.id).includes(normalizar(busca)))
  })),[itens,busca,language]);
  return <Dialogo titulo={tr("Styles for this edit")} fechar={fechar} classe="st-dialogo-estilos-chat">
    <div className="st-acoes-estilos-chat">
      <label className="st-input"><Search size={16}/><input type="search" placeholder={tr("Search for a style")} aria-label={tr("Search for a style")}
        autoFocus value={busca} onChange={e=>{buscar(e.target.value);tocar(null);}}/></label>
      <div role="group" aria-label={tr("Collection")}>
        {colecoes.map(c=><button key={c.id} type="button" aria-pressed={grupo===c.id} onClick={()=>{filtrar(grupo===c.id ? "" : c.id);tocar(null);}}>
          {c.titulo} · {c.itens.length}</button>)}
      </div>
    </div>
    <div className="st-dialog-body">
      <p>{tr("Try effects and colors on your cuts. The examples serve as references. Your text and files stay in place.")}</p>
      {erro ? <p role="alert">{erro}</p> : !itens.length ? <p role="status">{tr("Loading styles…")}</p> : null}
      {itens.length>0 && !colecoes.some(c=>(!grupo || grupo===c.id) && c.itens.length>0) && <p role="status">{tr("No styles found.")}</p>}
      {colecoes.filter(c=>!grupo || c.id===grupo).map(c=>c.itens.length>0 && <section key={c.id} data-colecao={c.id} className="st-colecao-chat" aria-label={c.titulo}>
        <h3>{c.titulo} <small>{c.itens.length}</small></h3>
        <div>{c.itens.map(e=><article key={e.id}>
          <button type="button" aria-label={tr("Try ")+studioLabel(e.nome)} onClick={()=>escolher(e)} title={studioLabel(e.resumo)}
            data-usado={atual===e.id} onPointerEnter={p=>{if(p.pointerType==="mouse")destacar(e.id);}} onPointerLeave={()=>destacar(null)}>
            {amostra===e.id ? <video key={e.video} muted playsInline autoPlay src={e.video} onEnded={()=>tocar(null)}/> :
             e.capa ? <Amostra item={e} tipo={"receita:"+e.id} ativa={ativo===e.id && !amostra}/> : <Film size={32}/>}
            <b>{studioLabel(e.nome)}</b>
          </button>
          {e.video && <button type="button" className="st-abrir-exemplo" aria-pressed={amostra===e.id}
            aria-label={tr("View example for ")+studioLabel(e.nome)} onClick={()=>tocar(e.id===amostra ? null : e.id)}>
            {e.id===amostra ? <X size={16}/> : <Play size={15}/>}</button>}
        </article>)}</div>
      </section>)}
    </div>
  </Dialogo>;
}
