import { tr } from "../../../i18n/locale.js";
import { lazy, Suspense, useState, useEffect } from "react";
import { Columns2, Play, SlidersHorizontal, X } from "lucide-react";
import { emSegundos } from "../../../i18n/display.js";
import { visualPadrao } from "../../../studio/montagem.js";
import ArteProgramada from "./ArteProgramada.jsx";
import { lerProposta } from "../studioApi.js";
import Desenho from "./Desenho.jsx";

const PreviaRapida = lazy(()=>import("./PreviaRapida.jsx"));

function CapaAnimada({ id }) {
  const [cena, receber] = useState(null);
  useEffect(() => {
    let atual = true;
    lerProposta(id).then(p => { if (atual) receber(p.plano.cenas[0]); }).catch(() => {});
    return () => { atual = false; };
  }, [id]);
  return cena?.composicao ? <ArteProgramada programa={cena.composicao}/> : <Play aria-hidden size={16}/>;
}

export default function Proposta({ mensagem, edicao, ocupado }) {
  const { proposta:p, id, metas } = mensagem;
  const aberta = edicao.previa === id;
  return <>
    <div className="st-proposta">
      {p.nova && <i className="st-proposta-capa" style={{backgroundColor:p.fundo || visualPadrao.fundo,
        position:"relative", overflow:"hidden", color:p.tinta || visualPadrao.tinta}}>
        {p.desenho ? <Desenho tipo={p.desenho}/> : <CapaAnimada key={id} id={id}/>}</i>}
      <div><b>{p.nova ? p.nome : tr("Proposed edit")}</b>
        <span>{emSegundos(p.segundos)} · {p.formato}{p.nova && tr(" · Draft")}</span></div>
      {p.nova && <button className="st-btn st-btn-sm" type="button" aria-expanded={aberta}
        onClick={()=>edicao.exibir(aberta ? null : id)}>
        {aberta ? <><X size={15}/>{tr("Close preview")}</> : <><Play size={15}/>{tr("Play")}</>}</button>}
      <button className="st-btn st-btn-sm" type="button" disabled={ocupado} onClick={()=>edicao.proposta(mensagem)}>
        {p.nova ? <><SlidersHorizontal size={15}/>{tr("Edit in chat")}</> : <><Columns2 size={15}/>{tr("Compare proposal")}</>}</button>
    </div>
    {aberta && <Suspense fallback={<p role="status">{tr("Opening preview…")}</p>}>
      <PreviaRapida propostaId={id} metas={metas}/>
    </Suspense>}
  </>;
}
