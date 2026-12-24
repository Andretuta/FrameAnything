import { tr, studioLabel } from "../../i18n/locale.js";
import { useEffect, useState } from "react";
import { ArrowUpRight, MessageSquarePlus, Play } from "lucide-react";
import EnsaioCinetic from "./EnsaioCinetic.jsx";
import { movimentosCinetic, quadroCinetic } from "../../studio/movimentosCinetic.js";

import { exemploCinetic as exemplo, ID_EXEMPLO } from "../../studio/exemploCinetic.js";
import { abrirGravacao } from "../../studio/gravacao.js";
import { Film } from "lucide-react";
const studio = () => ([
  [tr("Launch"), tr("Show the product in use within the first two seconds. Follow the same action through to the result and close with the brand.")],
  [tr("Demo"), tr("Choose a specific task. Show the gesture in the interface and its effect. Use the actual control names.")],
  [tr("Review cut"), tr("Review the pacing of this cut. Flag rushed sentences, caption gaps and cuts worth adjusting. Wait for my approval before editing.")],
]);
const remotion = () => ([
  [tr("Typography"), tr("Plan word entrances and exits by frame. Allow enough time to read the full sentence.")],
  [tr("Camera movement"), tr("Frame a real product detail. Alternate camera moves with pauses for reading.")],
  [tr("Sequence"), tr("Describe a Remotion sequence with timing, scenes, components and parameters. List the material you need from me.")],
]);

function Amostra({ movimento }) {
  const [inicio, tocar] = useState(null);
  const [tempo, posicionar] = useState(.45);
  const q = quadroCinetic(movimento.id, movimento.segundos * tempo, 1, 68, 53);
  useEffect(() => {
    if (!inicio) return;
    let frame;
    function atualizar(t) {
      const proporcao = Math.max(0,t-inicio)/(movimento.segundos*1000);
      posicionar(Math.min(1,proporcao));
      if (proporcao < 1) frame = requestAnimationFrame(atualizar);
      else tocar(null);
    }
    frame = requestAnimationFrame(atualizar);
    return ()=>cancelAnimationFrame(frame);
  },[inicio,movimento]);
  return <div className="st-cinetic-amostra">
    <div aria-hidden="true" className="st-cinetic-tela">
      <div style={q?.imagem}><i/><i/><i/></div>
      <strong style={q?.frase}>{tr("On screen.")}</strong>
      {q?.luz && <span style={q.luz}/>}
    </div>
    <div><button className="st-btn st-btn-sm" type="button" onClick={()=>tocar(performance.now())}>
      <Play size={13}/>{tr("See motion")}</button>
      <input type="range" aria-label={tr("Inspect motion")} min="0" max="100" value={Math.round(tempo * 100)}
        onChange={e=>{tocar(null);posicionar(e.target.valueAsNumber / 100);}}/>
    </div>
  </div>;
}

function Movimento({ movimento, selecionar }) {
  return <div className="st-cinetic-movimento">
    <label>{tr("Motion")}
      <select className="st-select" value={movimento?.guia || ""}
        onChange={e=>selecionar(movimentosCinetic.find(m=>m.guia===e.target.value))}>
        <option value="">{tr("Let the assistant choose")}</option>
        <optgroup label={tr("Editor effects")}>{movimentosCinetic.filter(m=>m.id).map(m=>
          <option key={m.id} value={m.guia}>{studioLabel(m.nome)}</option>)}</optgroup>
        <optgroup label={tr("Editing guidance")}>{movimentosCinetic.filter(m=>!m.id).map(m=>
          <option key={m.guia} value={m.guia}>{studioLabel(m.nome)}</option>)}</optgroup>
      </select>
    </label>
    {movimento && <div className="st-cinetic-metodo">
      {movimento.id && <Amostra key={movimento.id} movimento={movimento}/>}
      <div aria-live="polite"><b>{movimento.id ? tr("Preview in editor") : tr("Script direction")}</b>
        <span>{studioLabel(movimento.uso)}</span></div>
    </div>}
  </div>;
}

export default function DirecaoCinetic({ item, usar, secundaria }) {
  const [i, escolher] = useState(0);
  const [movimento, selecionar] = useState(null);
  const v3 = item.id === "cinetic-studio";
  const trilhas = v3 ? studio() : remotion();
  const [nome, texto] = trilhas[i];
  const comMovimento = v3 && i !== 2;
  const preparar = () => usar(tr("Use the skill ") + item.nome + " (" + nome + "). " + texto +
    (comMovimento && movimento ? "\n" + (movimento.id ? tr("Editor effect") : tr("Editing reference")) +
      " — " + studioLabel(movimento.nome) + ". " + studioLabel(movimento.uso) : "") +
    "\n" + tr("Keep my existing choices. If you need a decision, ask with a question card in the studio.") + "\n");
  return <section className="st-direcao-cinetic" aria-label={tr("Direct with Cinetic")}>
    <div role="group" aria-label={tr("Request goal")}>
      {trilhas.map(([rotulo], n) => <button type="button" key={rotulo} aria-pressed={i === n}
        onClick={()=>escolher(n)}>{rotulo}</button>)}
    </div>
    <p aria-live="polite">{texto}</p>
    {comMovimento && <Movimento {...{movimento,selecionar}}/>}
    <div className="st-actions">
      <button className={secundaria ? "st-btn" : "st-btn st-btn-primary"} type="button" onClick={preparar}><MessageSquarePlus size={15}/>{tr("Draft request")}</button>
      {v3 && <EnsaioCinetic nome={tr("Rehearse example")} plano={exemplo}/>}
      {v3 && <button className="st-btn st-btn-sm" type="button" onClick={()=>abrirGravacao(ID_EXEMPLO)}><Film size={15}/>{tr("Export example")}</button>}
    </div>
    <small>{tr("Adds your request to the chat draft.")} {v3 ? tr("The example uses a six-second script.") : tr("The kit files are available for reference.")}</small>
    <a href={"https://github.com/Leonxlnx/cinetic/tree/" + item.revisao + "/skills/" + item.id}
      target="_blank" rel="noreferrer">{tr("Source on GitHub")} <ArrowUpRight size={14}/></a>
  </section>;
}
