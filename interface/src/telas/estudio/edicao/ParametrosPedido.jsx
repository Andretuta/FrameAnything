import { tr } from "../../../i18n/locale.js";
import { useMemo, useState } from "react";
import { Check, ChevronDown, Clock3, Frame, PenTool, X } from "lucide-react";
import { lerPedido } from "../../../studio/revisao.js";
import { emSegundos } from "../../../i18n/display.js";

const opcoes = { tecnica:["2D","3D"], formato:["9:16","4:5","16:9"] };
const nomes = () => ({tecnica:tr("Technique"),formato:tr("Format"),segundos:tr("Requested duration")});

function Duracao({ valor, escolher, cancelar }) {
  const [n,mudar]=useState(String(valor).replace(".",","));
  const t=Number(n.replace(",","."));
  const valido=/^\d{1,4}([,.]\d{1,2})?$/.test(n) && t>=.5 && t<=5400;
  return <span className="st-tempo-pedido">
    <input aria-label={tr("Requested duration in seconds")} type="text" maxLength={7} inputMode="decimal" autoFocus
      onFocus={e=>e.target.select()} aria-invalid={!valido} value={n} onChange={e=>mudar(e.target.value)}
      onKeyDown={e=>{
        if(e.key==="Escape"){e.preventDefault();e.stopPropagation();cancelar();}
        if(e.key==="Enter"){e.preventDefault();if(valido)escolher(emSegundos(t));}
      }}/>
    <span>s</span>
    <button type="button" aria-label={tr("Confirm duration")} disabled={!valido} onClick={()=>escolher(emSegundos(t))}><Check size={14}/></button>
    <button type="button" aria-label={tr("Cancel duration change")} onClick={cancelar}><X size={14}/></button>
    {!valido && <small role="status">{tr("Enter 0.5 to 5400 seconds.")}</small>}
  </span>;
}

export default function ParametrosPedido({ texto, setTexto, caixa }) {
  const {campos,metas} = useMemo(()=>lerPedido(texto),[texto]);
  const [editando,editar]=useState(null);
  function escolher(campo,valor) {
    const proximo=texto.slice(0,campo.de)+valor+texto.slice(campo.ate);
    setTexto(proximo);
    voltar(campo.de+valor.length);
  }
  function voltar(posicao) {
    editar(null);
    requestAnimationFrame(()=>{
      caixa.current?.focus({preventScroll:true});
      caixa.current?.setSelectionRange(posicao,posicao);
    });
  }
  if(!campos.length)return null;
  return <div className="st-parametros" role="group" aria-label={tr("Adjust request")}>
    {campos.map(c=>{
      if(c.chave==="segundos")return editando===texto ?
        <Duracao key={c.chave} valor={metas.segundos} escolher={v=>escolher(c,v)} cancelar={()=>voltar(c.ate)}/> :
        <button key={c.chave} type="button" onClick={()=>editar(texto)} aria-label={tr("Adjust the duration of ")+emSegundos(metas.segundos)}>
          <Clock3 size={14}/>{emSegundos(metas.segundos)}<ChevronDown size={12}/></button>;
      const valor=metas[c.chave];
      return <label key={c.chave}>
        {c.chave==="formato" ? <Frame size={14}/> : <PenTool size={14}/>}{valor}<ChevronDown size={12}/>
        <select aria-label={nomes()[c.chave]+tr(" in this request")} value={valor} onChange={e=>escolher(c,e.target.value)}>
          {opcoes[c.chave].map(v=><option key={v}>{v}</option>)}
        </select>
      </label>;
    })}
  </div>;
}
