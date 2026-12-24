import { tr } from "../../../i18n/locale.js";
import { Check, CircleAlert, Eye, ListChecks } from "lucide-react";
import { duracao, FORMATOS } from "../../../studio/montagem.js";
import EnsaioCinetic from "../EnsaioCinetic.jsx";
import { ajustarDuracao, conferirPedido } from "../../../studio/revisao.js";
import { Arquivo, Controle, Tempo } from "./Controles.jsx";

export function Conferencia({ metas, plano, corrigir, manter }) {
  const itens = conferirPedido(metas,plano);
  if(!itens.length)return null;
  return <section className="st-conferir">
    <h3><ListChecks size={16}/>{tr("Check against request")}</h3>
    {itens.map(item=>{
      const Icone = item.ok ? Check : item.ajustavel ? CircleAlert : Eye;
      return <div key={item.campo} data-ok={item.ok}>
        <Icone size={16} aria-label={item.ok ? tr("Matched") : item.ajustavel ? tr("Different") : tr("Verify")}/>
        <b>{item.pedido}</b><span>{item.ok ? tr("Matches") : item.atual}</span>
      </div>;
    })}
    {corrigir && itens.some(item=>!item.ok && item.ajustavel) && <>
      <button type="button" className="st-btn st-btn-sm" onClick={()=>corrigir(metas)}>{tr("Match request")}</button>
      <button type="button" className="st-btn st-btn-sm" onClick={manter}>{tr("Keep my changes")}</button>
    </>}
  </section>;
}

export default function Video({ r, alterarPlano, ensaiar }) {
  const { plano, metas } = r.s;
  const n = plano.cenas.length;
  const [w,h] = FORMATOS[plano.formato];
  function ajustar({formato,segundos,receitaId}) {
    try {
      if(receitaId && plano.receitaId!==receitaId)return r.experimentar(receitaId,metas);
      const alvo = formato ? { ...plano, formato } : plano;
      alterarPlano(segundos ? ajustarDuracao(alvo,segundos) : alvo);
    } catch (e) { r.falhar(e.message); }
  }
  return <>
    <Conferencia metas={metas} plano={plano} corrigir={ajustar} manter={()=>{
      r.mudar({metas:{ ...metas, ...(metas.receitaId && { receitaId:plano.receitaId, estilo:plano.nome }), ...(metas.formato && {formato:plano.formato}),
        ...(metas.segundos && {segundos:duracao(plano.cenas)}) }});
    }}/>
    <div className="st-atributo">{tr("Format")}
      <div className="st-opcoes-formato" role="group" aria-label={tr("Video format")}>
        {Object.keys(FORMATOS).map(f=><button key={f} type="button" aria-pressed={plano.formato===f}
          onClick={()=>ajustar({formato:f})}><i style={{aspectRatio:f.replace(":","/")}}/>{f}</button>)}
      </div>
      <small>{w} × {h} px</small>
    </div>
    <div className="st-atributo">{tr("Frames per second")}
      <div className="st-opcoes-formato" role="group" aria-label={tr("Frames per second")}>
        {[24,30,60].map(fps=><button key={fps} type="button" aria-pressed={plano.fps===fps}
          onClick={()=>alterarPlano({...plano,fps})}>{fps} fps</button>)}
      </div>
    </div>
    <Tempo rotulo={tr("Total duration")} valor={duracao(plano.cenas)} min={n*.5} max={n*180} aoMudar={segundos=>ajustar({segundos})}/>
    {n>1 && <small>{tr("Timing will be spread across the")} {n} {tr("scenes while respecting cuts.")}</small>}
    <EnsaioCinetic plano={plano} roteiro={r.s.ficha.roteiro}
      aoAbrir={()=>ensaiar(true)} aoFechar={()=>ensaiar(false)}
      irParaCena={(_,instante)=>r.posicionar(instante)}/>
    {plano.cenas.some(c => c.composicao) ? <small>{tr("This animation uses drawings only. You can edit captions, timing and effects.")}</small> : <>
    <div className="st-atributo">{tr("Audio")}
      <Arquivo nome={tr("Video soundtrack")} arquivo={plano.trilha} modo="som" aoAbrir={arquivos=>r.importar(arquivos)}
        remover={()=>alterarPlano({...plano,trilha:null})}/>
      {plano.trilha && <Controle rotulo={tr("Soundtrack volume")} valor={plano.volumeTrilha ?? 65}
        aoMudar={volumeTrilha=>alterarPlano({...plano,volumeTrilha},"trilha")}/>}
    </div>
    <Arquivo nome={tr("Add media")} aoAbrir={arquivos=>r.importar(arquivos)}/>
    <small>{tr("Files stay in this browser. Videos and music loop if they end before the edit.")}</small>
    </>}
  </>;
}
