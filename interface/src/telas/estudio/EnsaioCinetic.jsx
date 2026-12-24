import { tr } from "../../i18n/locale.js";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, Captions, Download, Pause, Play, RotateCcw, X } from "lucide-react";
import { ensaiarPlano, leituraNoQuadro } from "../../studio/ensaioCinetic.js";
import { quantidadeCenas } from "../../i18n/display.js";
import "../../estilo/ensaio.css";

const tempo = n => n.toFixed(2).replace(".", ",") + " s";
const numero = n => String(n + 1).padStart(2, "0");
const papeis = () => ({ product: tr("Product"), action: tr("Action"), result: tr("Result"), context: tr("Context"),
  effect: tr("Effect"), copy: tr("Text"), brand: tr("Brand") });

function baixar(cenas) {
  const blob = new Blob([JSON.stringify(cenas.map(c => c.mapa), null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "edit.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function Leitor({ plano, roteiro, fechar, irParaCena }) {
  const ref = useRef(null);
  const lista = useRef(null);
  const id = useId();
  const [quadro, posicionar] = useState(0);
  const [inicio, tocar] = useState(null);
  const ensaio = useMemo(() => ensaiarPlano(plano, roteiro), [plano, roteiro]);
  const { cenas, quadros, fps, segundos, visiveis, alertas } = ensaio;
  const { indice, texto } = leituraNoQuadro(ensaio, quadro);
  const cena = cenas[indice];
  // Um corte pode começar em silêncio visual. Nesse caso, abra a primeira leitura da cena.
  const destino = Math.max(cena.visiveis ? cena.entradaTexto : cena.inicio, quadro / fps);
  const fim = quadro === quadros - 1;
  // Fechar antes de remover o nó preserva o retorno do foco ao botão de origem.
  useLayoutEffect(() => {
    const modal = ref.current;
    modal.showModal();
    const parar = () => { if (document.hidden) tocar(null); };
    document.addEventListener("visibilitychange", parar);
    return () => { document.removeEventListener("visibilitychange", parar); modal.close(); };
  }, []);
  useEffect(() => {
    if (!inicio) return;
    let frame;
    function avancar(agora) {
      const q = inicio.quadro + Math.floor(Math.max(0, agora - inicio.tempo) * fps / 1000);
      posicionar(Math.min(q, quadros - 1));
      if (q >= quadros) tocar(null);
      else frame = requestAnimationFrame(avancar);
    }
    frame = requestAnimationFrame(avancar);
    return () => cancelAnimationFrame(frame);
  }, [inicio, fps, quadros]);
  useEffect(() => {
    const el = lista.current;
    const atual = el.children[indice];
    if (el.scrollHeight > el.clientHeight && atual) {
      const y = atual.offsetTop - el.scrollTop;
      if (y < 0 || y + atual.offsetHeight > el.clientHeight) el.scrollTop = atual.offsetTop;
    }
  }, [indice]);
  function buscar(q) { tocar(null); posicionar(q); }
  function reproduzir() {
    if (inicio) return tocar(null);
    if (fim) posicionar(0);
    tocar({ quadro: fim ? 0 : quadro, tempo: performance.now() });
  }
  const Icone = inicio ? Pause : fim ? RotateCcw : Play;
  return <dialog ref={ref} className="st-dialog e-ensaio st-ensaio" aria-labelledby={id}
    onKeyDown={e => e.stopPropagation()} onCancel={e => { e.preventDefault(); e.stopPropagation(); fechar(); }}>
    <div className="st-dialog-head">
      <div><h2 id={id}>{tr("Reading rehearsal")}</h2><p>Cinetic Studio · {quantidadeCenas(cenas.length)} · {tempo(segundos)} · {fps} fps</p></div>
      <button type="button" className="st-btn st-btn-ghost" aria-label={tr("Close rehearsal")} onClick={fechar}><X size={18}/></button>
    </div>
    <div className="st-ensaio-corpo">
      <section aria-label={tr("Silent read-through")}>
        <div className="st-ensaio-quadro">
          <div className="st-ensaio-dados"><span>{numero(indice)} / {cenas.length}</span><span>{papeis()[cena.mapa.kind]}</span></div>
          <div className="st-ensaio-frase" data-longa={texto.length > 88}>
            {texto || <small>{tr("No on-screen text")}</small>}
          </div>
          <div className="st-ensaio-dados"><span>{plano.formato}</span><span>{tr("Frame")} {quadro}</span></div>
        </div>
        <div className="st-ensaio-controle">
          <button className="st-btn st-btn-primary" type="button" onClick={reproduzir}
            aria-label={inicio ? tr("Pause rehearsal") : fim ? tr("Replay rehearsal") : tr("Play rehearsal")}><Icone size={16}/></button>
          <div className="st-ensaio-regua">
            <div aria-hidden="true">{cenas.map(c => <i key={c.mapa.frame} style={{
              left: (100 * c.primeiro / quadros) + "%", width: (100 * c.visiveis / quadros) + "%" }}/>)}</div>
            <input type="range" min={0} max={quadros-1} value={quadro} aria-label={tr("Rehearsal frame")}
              aria-valuetext={tempo(quadro/fps) + tr(", scene ") + (indice+1)} onChange={e=>buscar(e.target.valueAsNumber)}/>
          </div>
          <span>{tempo(quadro / fps)}</span>
        </div>
        <p>{tr("Bars show when text appears. Check that each scene stays readable without images or sound.")}</p>
      </section>
      <section className="st-ensaio-cortes" aria-label={tr("Scene pacing")}>
        <h3>{tempo(visiveis / fps)} {tr("with text")}</h3>
        <p>{alertas ? alertas === 1 ? tr("1 point to review") : alertas + tr(" points to review") : tr("No pacing issues")}</p>
        <div className="st-ensaio-lista" ref={lista}>
          {cenas.map((c, i) => <button type="button" key={c.mapa.frame} aria-current={indice === i ? "step" : undefined}
            onClick={() => buscar(c.mapa.frame)}>
            <b>{numero(i)}</b><span><strong>{c.mapa.label}</strong>
              <small>{tempo(c.inicio)} · {c.palavras ? (c.palavras === 1 ? tr("1 word") : c.palavras + tr(" words")) +
                tr(" in ") + tempo(c.visiveis / fps) : tr("No text")}</small>
              {c.alertas.map(a=><span key={a}>{a}</span>)}</span>
          </button>)}
        </div>
      </section>
    </div>
    <div className="st-ensaio-rodape">
      <button className="st-btn" type="button" onClick={()=>baixar(cenas)}><Download size={15}/>{tr("Download cut map")}</button>
      {irParaCena && <button className="st-btn st-btn-primary" type="button" onClick={()=>{fechar();irParaCena(indice,destino);}}>
        {tr("Go to scene")} {indice+1}<ArrowUpRight size={15}/></button>}
    </div>
  </dialog>;
}

export default function EnsaioCinetic({ plano, roteiro, irParaCena, aoAbrir, aoFechar, nome=tr("Rehearse script") }) {
  const [aberto, abrir] = useState(false);
  function fechar() { abrir(false); aoFechar?.(); }
  return <>
    <button className="st-btn st-btn-sm" type="button" aria-haspopup="dialog"
      onClick={() => { aoAbrir?.(); abrir(true); }}><Captions size={15}/>{nome}</button>
    {aberto && createPortal(<Leitor {...{ plano, roteiro, fechar, irParaCena }}/>, document.querySelector(".studio-shell") || document.body)}
  </>;
}
