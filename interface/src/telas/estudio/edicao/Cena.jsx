import { tr, studioLabel } from "../../../i18n/locale.js";
import { ArrowLeft, ArrowRight, CopyPlus, Plus, Trash2 } from "lucide-react";
import { CAMPOS_CENA, DESENHOS, EFEITOS_CENA, FONTES_CENA, MAX_CENAS, SOM_CENA,
  montagemValida, moverCena, somCena, temDesenho, textoCena, atrasoLegenda, percentualLegenda, linhaDoTempo } from "../../../studio/montagem.js";
import { instanteDePrevia } from "../../../studio/ensaioCinetic.js";
import { novaCena } from "../../../studio/revisao.js";
import { Arquivo, Controle, Escolha, Icone, Tempo } from "./Controles.jsx";
import Camera3D from "./Camera3D.jsx";
import Desenho from "./Desenho.jsx";

function Desenhos({ cena, mudar }) {
  return <div className="st-escolha-desenho">
    <div className="st-desenhos" role="group" aria-label={tr("2D drawings")}>
      {Object.entries(DESENHOS).map(([tipo,nome])=><button key={tipo} type="button" aria-label={studioLabel(nome)} title={studioLabel(nome)}
        aria-pressed={cena.desenho===tipo} onClick={()=>mudar({desenho:tipo})}><Desenho tipo={tipo}/></button>)}
    </div>
    <Controle rotulo={tr("Line width")} valor={cena.traco ?? 2.6} min={1} max={8} passo={.1} unidade=""
      aoMudar={traco=>mudar({traco},"traco")}/>
  </div>;
}

export default function Cena({ r, cena:c, indice:i, linha:linhaProp, quadroAtual:quadroProp, mudar, ordenar, bloqueado:bloqueadoProp, motionDesligado:motionProp }) {
  const { ficha, plano } = r.s;
  const { cenas } = plano;
  const n = cenas.length;
  const cheia = n>=MAX_CENAS;
  const animada = cenas.some(cena => cena.composicao);
  const eh3d = c.composicao?.v === 2 && !!c.composicao.cena3d?.camera;
  const bloqueado = Boolean(bloqueadoProp ?? (r.bloqueio || r.somenteLeitura || r.readOnly));
  const motionDesligado = Boolean(motionProp ?? (r.motion === false || r.recursosProducao?.motion === false ||
    ficha.motion === false || ficha.recursosProducao?.motion === false));
  const linha = linhaProp ?? linhaDoTempo(cenas);
  const quadroAtual = eh3d ? (quadroProp ?? instanteDePrevia(linha, r.s.tempo, plano.fps).frame) : undefined;
  const dupla = c.fonte==="dupla";
  const video = c.arquivo?.tipo==="video" || (dupla && c.segundo?.tipo==="video");
  const texto = textoCena(c,ficha.roteiro);
  function adicionar(duplicar) {
    const nova = duplicar ? { ...c, id:crypto.randomUUID() }
      : novaCena(animada || temDesenho(c) ? {fonte:"arte",desenho:"planeta",nome:tr("Drawing")} : {});
    const lista = [...cenas];
    lista.splice(i+1,0,nova);
    ordenar(lista,i+1);
  }
  function mudarCamera(composicao, campo) {
    if (bloqueado || motionDesligado) return;
    const cenasAtualizadas = cenas.map((item, j) => j === i ? { ...item, composicao } : item);
    if (!montagemValida({ ...plano, cenas: cenasAtualizadas })) return;
    mudar({ composicao }, "camera-" + campo);
  }
  function midia(campo,nome) {
    return <Arquivo nome={nome} modo="visual" arquivo={c[campo]}
      aoAbrir={arquivos=>r.importar(arquivos,{id:c.id,campo})} remover={()=>mudar({[campo]:null})}/>;
  }
  const topo = <>
    <div className="st-acoes-cena">
      <b>{i+1} {tr("of")} {n}</b>
      <Icone titulo={tr("Move scene back")} disabled={i===0} onClick={()=>ordenar(moverCena(cenas,i,i-1),i-1)}><ArrowLeft size={16}/></Icone>
      <Icone titulo={tr("Move scene forward")} disabled={i===n-1} onClick={()=>ordenar(moverCena(cenas,i,i+1),i+1)}><ArrowRight size={16}/></Icone>
      <Icone titulo={tr("Duplicate scene")} disabled={cheia || !!c.composicao} onClick={()=>adicionar(true)}><CopyPlus size={16}/></Icone>
      <Icone titulo={tr("Remove scene")} disabled={n===1 || !!c.composicao} onClick={()=>ordenar(cenas.filter((_,j)=>i!==j),Math.min(i,n-2))}><Trash2 size={15}/></Icone>
      <Icone titulo={tr("Add scene")} disabled={cheia} onClick={()=>adicionar(false)}><Plus size={18}/></Icone>
    </div>
    <div className="st-linha-cena">
      <label className="st-atributo">{tr("Scene name")}
        <input type="text" maxLength={80} value={c.nome} onChange={e=>mudar({nome:e.target.value},"nome")}/>
      </label>
      <Tempo rotulo={tr("Duration")} valor={c.segundos} aoMudar={segundos=>mudar({segundos})}/>
    </div>
    <label className="st-atributo">{tr("Scene caption")}
      <textarea rows={2} maxLength={350} value={texto} placeholder={tr("Write a caption…")}
        onChange={e=>mudar({campo:"livre",texto:e.target.value},"texto")}/>
    </label>
    <Escolha rotulo={tr("Effect")} itens={EFEITOS_CENA} valor={c.efeito} aoMudar={efeito=>mudar({efeito})}/>
    {temDesenho(c) && <Desenhos cena={c} mudar={mudar}/>}
  </>;
  const detalhes = <>
    <details className="st-grupo-atributos">
      <summary>{tr("Picture and sound")}</summary>
      <div>
        {animada ? <small>{tr("This animation uses drawings only. You can edit captions, timing and effects.")}</small> : <>
        <Escolha rotulo={tr("Content")} valor={c.fonte} itens={FONTES_CENA}
          aoMudar={fonte=>mudar({fonte,...(fonte==="arte" && !c.desenho && {desenho:"xicara"}),
            ...(fonte!=="dupla" && c.som==="segundo" && {som:"principal"})})}/>
        {midia("arquivo",dupla ? tr("Upper media") : tr("Media for this scene"))}
        {dupla && midia(tr("second"),tr("Lower media"))}
        {c.fonte==="arte" && c.arquivo && <small>{tr("Remove the media to reveal the drawing.")}</small>}
        {(c.arquivo || (dupla && c.segundo)) &&
          <Escolha rotulo={tr("Fit")} itens={{cobrir:"Preencher quadro",conter:"Mostrar por inteiro"}}
            valor={c.ajuste} aoMudar={ajuste=>mudar({ajuste})}/>}
        </>}
        <Controle rotulo="Zoom" valor={c.zoom} min={1} max={3} passo={.01} unidade="×" aoMudar={zoom=>mudar({zoom},"zoom")}/>
        <Controle rotulo={tr("Horizontal focus")} valor={c.x} aoMudar={x=>mudar({x},"x")}/>
        <Controle rotulo={tr("Vertical focus")} valor={c.y} aoMudar={y=>mudar({y},"y")}/>
        {video && <>
          <Tempo rotulo={tr("File start")} valor={c.inicio} min={0} max={86400} aoMudar={inicio=>mudar({inicio})}/>
          <Escolha rotulo={tr("Scene audio")} itens={dupla ? SOM_CENA : {principal:SOM_CENA.principal,mudo:SOM_CENA.mudo}}
            valor={somCena(c)} aoMudar={som=>mudar({som})}/>
          {somCena(c)!=="mudo" && <Controle rotulo={tr("Scene volume")} valor={c.volume ?? 100} aoMudar={volume=>mudar({volume},"volume")}/>}
        </>}
      </div>
    </details>
    <details className="st-grupo-atributos">
      <summary>{tr("Text and placement")}</summary>
      <div>
        <Escolha rotulo={tr("Text source")} itens={CAMPOS_CENA} valor={c.campo} aoMudar={campo=>mudar({campo})}/>
        <Tempo rotulo={tr("Caption start in scene")} valor={atrasoLegenda(c)} min={0} max={atrasoLegenda({...c,legendaInicio:99})}
          aoMudar={n=>mudar({legendaInicio:percentualLegenda(c,n)})}/>
        <button type="button" className="st-btn st-btn-sm" onClick={()=>mudar({
          legendaInicio:percentualLegenda(c,r.s.tempo-linha[i].de)
        })}>{tr("Start at playhead")}</button>
        <Controle rotulo={tr("Horizontal position")} valor={c.legendaX ?? 50} aoMudar={legendaX=>mudar({legendaX},"lx")}/>
        <Controle rotulo={tr("Vertical position")} valor={c.legendaY ?? Math.round((c.efeito==="convite" ? ficha.roteiro.layout.barraTopY : ficha.roteiro.layout.topoLegendaY)/19.2)}
          aoMudar={legendaY=>mudar({legendaY,legendaX:c.legendaX ?? 50},"ly")}/>
        <button type="button" className="st-btn st-btn-sm" onClick={()=>mudar({legendaX:undefined,legendaY:undefined})}>{tr("Original position")}</button>
        <label className="st-atributo">{tr("Direction for the assistant")}
          <textarea rows={3} value={c.nota ?? ""} maxLength={500} placeholder={c.dica || tr("Lighting, camera or pacing for this scene…")}
            onChange={e=>mudar({nota:e.target.value},"nota")}/>
        </label>
      </div>
    </details>
  </>;
  if (!eh3d) {
    return <fieldset disabled={bloqueado} aria-label={tr("Edit ") + studioLabel("Cena").toLowerCase()}>
      {topo}
      {detalhes}
    </fieldset>;
  }
  return <div className="st-cena-3d-painel">
    <fieldset className="st-cena-campos" disabled={bloqueado} aria-label={tr("Edit ") + studioLabel("Cena").toLowerCase()}>
      {topo}
    </fieldset>
    <Camera3D
      cena={c}
      cenaLinha={linha[i]}
      fps={plano.fps}
      quadroAtual={quadroAtual}
      posicionar={r.posicionar}
      aoMudarCamera={mudarCamera}
      bloqueado={bloqueado}
      motionDesligado={motionDesligado}
    />
    <fieldset className="st-cena-campos" disabled={bloqueado} aria-label={tr("More scene controls")}>
      {detalhes}
    </fieldset>
  </div>;
}
