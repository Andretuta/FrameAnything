import { tr } from "../../../i18n/locale.js";
import { useRef, useState } from "react";
import { Layers, Paintbrush, RotateCcw } from "lucide-react";
import { duracao, FONTES_LEGENDA, temDesenho, TIPOS_LEGENDA, visualPadrao, TRANSICOES } from "../../../studio/montagem.js";
import { ajustarDuracao } from "../../../studio/revisao.js";
import { Controle, Escolha } from "./Controles.jsx";
import Referencias from "./Referencias.jsx";
import EstilosDaMesa from "./EstilosDaMesa.jsx";

const intensidades = () => ([
  ["movimento",tr("Animation settings"),0,150], ["cinema",tr("Cinematography"),0,100],
  ["naturalidade",tr("Natural look"),0,100], ["efeitosSonoros",tr("Sound effects"),0,100],
]);
const cor = () => ([
  ["contraste",tr("Contrast"),50,150],
  ["saturacao",tr("Saturation"),0,200],
  ["luz",tr("Light"),50,150],
  ["vinheta",tr("Vignette"),0,100],
]);

export default function Visual({ r, alterarPlano }) {
  const { plano } = r.s;
  const visual = { ...visualPadrao, ...plano.visual };
  const [referencias, abrir] = useState(false);
  const desenho = plano.cenas.some(temDesenho);
  const animada = plano.cenas.some(c => c.composicao);
  const base = useRef(duracao(plano.cenas));
  const velocidade = Math.round(100*base.current/duracao(plano.cenas));
  function alterar(campos,grupo) {
    alterarPlano({...plano,visual:{...visual,...campos}},grupo);
  }
  function acelerar(porcentagem) {
    try { alterarPlano(ajustarDuracao(plano, Math.round(base.current*10000/porcentagem)/100),"velocidade"); }
    catch (e) {r.falhar(e.message);}
  }
  return <>
    <div className="st-botoes-aparencia">
      <button type="button" className="st-btn" disabled={animada} onClick={()=>abrir("catalogo")}><Layers size={15}/>{tr("Styles")}</button>
      <button type="button" className="st-btn" onClick={()=>abrir("referencias")}><Paintbrush size={15}/>{tr("Visual DNA")}</button>
    </div>
    {plano.revisao && <small>{tr("Style ·")} {plano.nome}</small>}
    {(desenho || animada) && <div className="st-cores-desenho">
      {[["tinta",tr("Stroke")],["fundo",tr("Background")]].filter(([k]) => desenho || k === "fundo").map(([k,nome])=><label key={k}>
        <input type="color" value={visual[k]} aria-label={nome} onChange={e=>alterar({[k]:e.target.value},k)}/>
        {nome}
      </label>)}
    </div>}
    <Controle rotulo={tr("Cut pacing")} valor={velocidade} min={Math.max(25,Math.ceil(100*base.current/(180*plano.cenas.length)))}
      max={Math.min(300,Math.floor(100*base.current/(.5*plano.cenas.length)))} aoMudar={acelerar}/>
    {intensidades().map(([k,rotulo,min,max])=><Controle key={k} valor={visual[k]} rotulo={rotulo} min={min} max={max}
      aoMudar={n=>alterar({[k]:n},k)}/>)}
    <small>{tr("Cinematography warms the picture and darkens the corners. Natural look softens the effect and movement.")}</small>
    {visual.efeitosSonoros>0 && <small>{tr("Turn on preview audio to hear scene entrances.")}</small>}
    <Escolha rotulo={tr("Scene transition")} itens={TRANSICOES} valor={visual.transicao} aoMudar={transicao=>alterar({transicao})}/>
    <details className="st-grupo-atributos"><summary>{tr("Light and color")}</summary><div>
      {cor().map(([k,rotulo,min,max])=><Controle key={k} valor={visual[k]} rotulo={rotulo} min={min} max={max}
        aoMudar={n=>alterar({[k]:n},k)}/>)}
    </div></details>
    <details className="st-grupo-atributos"><summary>{tr("Typography")}</summary><div>
      <Escolha rotulo={tr("Caption font")} itens={FONTES_LEGENDA} valor={visual.fonte} aoMudar={fonte=>alterar({fonte})}/>
      <Escolha rotulo={tr("Text box")} itens={TIPOS_LEGENDA} valor={visual.legenda} aoMudar={legenda=>alterar({legenda})}/>
      <Controle rotulo={tr("Text size")} valor={visual.escala} min={60} max={160} aoMudar={escala=>alterar({escala},"escala")}/>
      <Controle rotulo={tr("Default height")} valor={visual.alturaLegenda} min={0} max={100} aoMudar={alturaLegenda=>alterar({alturaLegenda},"altura")}/>
      <small>{tr("Zero uses the cut’s default height. Positions set in individual scenes take priority.")}</small>
    </div></details>
    <button type="button" className="st-btn st-btn-sm" onClick={()=>alterar(visualPadrao)}><RotateCcw size={14}/>{tr("Reset look")}</button>
    {referencias==="referencias" && <Referencias {...{visual,plano,alterarPlano}} fechar={()=>abrir(false)}/>}
    {referencias==="catalogo" && <EstilosDaMesa atual={plano.receitaId} fechar={()=>abrir(false)}
      escolher={e=>{abrir(false);r.experimentar(e.id);}}/>}
  </>;
}
