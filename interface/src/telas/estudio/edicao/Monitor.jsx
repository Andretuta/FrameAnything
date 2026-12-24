import { tr } from "../../../i18n/locale.js";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Crosshair, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { Quadro } from "../PalcoMontagem.jsx";
import { prepararSom } from "../../../studio/sonsEstudio.js";
import { instanteDePrevia } from "../../../studio/ensaioCinetic.js";
import { temComposicao, faltaMidia, FORMATOS, linhaDoTempo, temDesenho } from "../../../studio/montagem.js";
import { formatarTempo } from "../../../i18n/display.js";
import "../../../estilo/montagem.css";
import "../../../estilo/monitor-chat.css";

function fita(plano) {
  const linha = linhaDoTempo(plano.cenas);
  return { linha, fim:linha.at(-1).ate, faltantes:linha.filter(faltaMidia).length };
}

function Imagem({ ficha, plano, fita, instante, tocando, ouvir }) {
  const { cena, frame, t } = instanteDePrevia(fita.linha, Math.min(instante, fita.fim), plano.fps);
  const [w,h] = FORMATOS[plano.formato];
  const v = useMemo(() => ({ ...ficha.roteiro, montagem:plano }), [ficha.roteiro, plano]);
  return <div className="st-cena-visor" data-formato={plano.formato} data-cena={cena.id}
    style={{ "--st-razao":w/h, "--st-cor-montagem":v.typography.highlightColor }}>
    <Quadro v={v} cena={cena} t={t} frame={frame} tocando={tocando && instante < fita.fim}
      ouvir={ouvir} clip={ficha.clip} prova={ficha.prova}/>
  </div>;
}

function coordenadas(e) {
  const r = e.currentTarget.getBoundingClientRect();
  const eixo = n => Math.round(Math.max(0, Math.min(100, n * 100)));
  return { x:eixo((e.clientX-r.left)/r.width), y:eixo((e.clientY-r.top)/r.height) };
}

function Marcar({ cena, tempo, ponto, posicionar, cancelar }) {
  const controle = useRef(null);
  const inicio = useRef(null);
  const [alvo, set] = useState(ponto ?? { x:50, y:50, largura:0, altura:0 });
  useLayoutEffect(() => {
    controle.current.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
    controle.current.focus({preventScroll:true});
  }, []);
  function aceitar(a) {
    posicionar(tempo,{...a,tempo,cenaId:cena.id});
    cancelar();
  }
  function regiao(e) {
    const p=coordenadas(e), de=inicio.current;
    return { x:(p.x+de.x)/2, y:(p.y+de.y)/2, largura:Math.abs(p.x-de.x), altura:Math.abs(p.y-de.y) };
  }
  return <button ref={controle} type="button" className="st-marcar-quadro"
    aria-label={tr("Position ") + alvo.x + tr("% by ") + alvo.y + tr("%. Move with the arrows and mark with Enter, or drag on the frame.")}
    onPointerDown={e=>{
      if (!e.isPrimary || e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId); inicio.current=coordenadas(e); set(regiao(e));
    }}
    onPointerMove={e=>{ if (inicio.current && e.isPrimary) set(regiao(e)); }}
    onPointerUp={e=>{ if(inicio.current && e.isPrimary) { aceitar(regiao(e)); inicio.current=null; } }}
    onPointerCancel={()=>{inicio.current=null;}}
    onKeyDown={e=>{
      if (e.key==="Escape") { e.stopPropagation(); cancelar(); return; }
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if (!delta) return;
      e.preventDefault();
      const eixo = (n,d) => Math.max(0,Math.min(100,n+d*(e.shiftKey?10:1)));
      set({...alvo,x:eixo(alvo.x,delta[0]),y:eixo(alvo.y,delta[1]),largura:0,altura:0});
    }}
    onClick={e=>{if(e.detail===0) aceitar(alvo);}}>
    <Marca p={alvo}/>
  </button>;
}
function Marca({ p }) {
  return <i className="st-ponto-video" aria-hidden="true" data-retangulo={p.largura > 2 && p.altura > 2}
    style={{ left:p.x+"%", top:p.y+"%", width:p.largura+"%", height:p.altura+"%" }}><Crosshair size={22}/></i>;
}

// Um relógio alimenta os dois lados da comparação. O áudio vem só da proposta.
// A pausa devolve o instante ao rascunho sem redesenhar o chat a cada quadro.
export default function Monitor({ s, posicionar, compacto = false, ativo = true, bloqueado = false, rodar = false }) {
  const { ficha, plano, comparar, tempo, ponto } = s;
  const base = s.referencia ?? ficha.plano;
  const atual = useMemo(()=>fita(plano),[plano]);
  const anterior = useMemo(()=>fita(base),[base]);
  const [tocando, tocar] = useState(rodar);
  const [ouvir, som] = useState(false);
  const [marcando, marcar] = useState(false);
  const [t, mostrar] = useState(tempo);
  const [divisor, dividir] = useState(50);
  const raiz = useRef(null);
  const pontoBtn = useRef(null);
  const posicao = useRef(tempo);
  const { linha, fim, faltantes } = atual;
  const [w,h] = FORMATOS[plano.formato];
  const audio = plano.trilha || plano.visual?.efeitosSonoros>0 || linha.some(c => c.arquivo?.tipo === "video" || (c.fonte === "dupla" && c.segundo?.tipo === "video"));
  const instante = tocando ? Math.min(t, fim) : tempo;
  const { cena } = instanteDePrevia(linha, instante, plano.fps);
  const progresso = instante / fim;
  const soDesenhos = linha.every(c => temDesenho(c) || temComposicao(c));
  const status = faltantes ? tr("Sketch · ") + faltantes + (faltantes === 1 ? tr(" scene missing media") : tr(" scenes missing media"))
    : soDesenhos ? tr("2D drawing") : tr("Local media");
  const mudou = useRef(plano);
  useLayoutEffect(()=>{
    if (mudou.current !== plano || !ativo || bloqueado) { tocar(false); marcar(false); }
    mudou.current = plano;
    posicao.current = tempo;
  },[plano,ativo,bloqueado,tempo]);
  useEffect(()=>{ if(comparar) marcar(false); },[comparar]);
  function buscar(n, p=null) {
    tocar(false); marcar(false);
    posicionar(Math.min(fim,Math.max(0,Math.round(n*100)/100)),p);
  }
  const callback = useRef(posicionar);
  callback.current = posicionar;
  useEffect(()=>{
    if(!tocando) return;
    let raf, parou=false;
    const de = posicao.current >= fim ? 0 : posicao.current;
    const inicio = performance.now() - de*1000;
    function pausar() {
      if(parou)return;
      parou=true;cancelAnimationFrame(raf);tocar(false);
      callback.current(posicao.current);
    }
    function frame(agora) {
      if(parou)return;
      const tempo = Math.max(0,(agora-inicio)/1000);
      const n = tempo>=fim ? fim : Math.floor(tempo*plano.fps)/plano.fps;
      posicao.current=n;
      mostrar(n);
      if(n>=fim)pausar(); else raf=requestAnimationFrame(frame);
    }
    const visivel=()=>{if (document.hidden) pausar();};
    const monitor = new IntersectionObserver(avisos=>{if (!avisos.at(-1).isIntersecting)pausar();});
    monitor.observe(raiz.current);
    document.addEventListener("visibilitychange",visivel);
    raf=requestAnimationFrame(frame);
    return ()=>{parou=true;cancelAnimationFrame(raf);monitor.disconnect();document.removeEventListener("visibilitychange",visivel);};
  },[tocando,plano,fim]);
  function iniciar() {
    if(tocando){buscar(t);return;}
    marcar(false); mostrar(tempo>=fim ? 0 : tempo); posicao.current=tempo;
    tocar(true);
  }
  function cancelarMarca() { marcar(false); pontoBtn.current?.focus({ preventScroll:true }); }
  const titulo = tocando ? tr("Pause preview") : tr("Play preview");
  return <div ref={raiz} className="st-monitor-chat e-montagem" data-compacto={compacto}>
    <div className="st-tela-chat">
      <div className="st-recorte" style={{"--st-razao": w/h, "--st-divisor":divisor+"%"}}>
        <Imagem ficha={ficha} plano={plano} fita={atual} instante={instante} tocando={tocando} ouvir={!!ouvir}/>
        {comparar && <>
          <div className="st-antes" aria-hidden="true">
            <Imagem ficha={ficha} plano={base} fita={anterior} instante={instante} tocando={tocando} ouvir={false}/>
          </div>
          <span className="st-antes-rotulo">{tr("Before")}</span>
          <span className="st-depois-rotulo">{tr("After")}</span>
          <input className="st-divisor-previsao" type="range" min="0" max="100" step="1" value={divisor}
            aria-label={tr("Compare before and after")} aria-valuetext={divisor+tr("% of previous version")} onChange={e=>dividir(+e.target.value)}/>
        </>}
        {!comparar && marcando && <Marcar cena={cena} tempo={tempo} ponto={ponto} posicionar={buscar} cancelar={cancelarMarca}/>}
        {!tocando && !marcando && !comparar && ponto && <Marca p={ponto}/>}
      </div>
    </div>
    <div className="st-monitor-dados">
      <span>{marcando ? tr("Tap, drag or use the arrow keys and Enter") : comparar ? tr("Drag to compare") : status}</span>
      <span className="st-mono">{plano.formato} · {plano.fps} fps</span>
    </div>
    <div className="st-monitor-controles">
      <button className="st-icone-chat st-ouvir-play" type="button" onClick={iniciar} aria-label={titulo} title={titulo}>
        {tocando ? <Pause size={16} fill="currentColor"/> : <Play size={16} fill="currentColor"/>}
      </button>
      <button className="st-icone-chat" type="button" aria-label={tr("Restart preview")} title={tr("Restart preview")}
        onClick={()=>buscar(0)}><RotateCcw size={16}/></button>
      <span className="st-mono">{formatarTempo(instante)} <b>/</b> {formatarTempo(fim)}</span>
      {audio && <button className="st-icone-chat" type="button" aria-pressed={ouvir}
        aria-label={tr("Listen to music and clips")} title={tr("Listen to clips, music and effects")} onClick={()=>{if(!ouvir)prepararSom();som(!ouvir);}}>
        {ouvir?<Volume2 size={17}/>:<VolumeX size={17}/>}</button>}
      {!compacto && <button ref={pontoBtn} className="st-icone-chat" type="button" aria-pressed={marcando}
        disabled={comparar || bloqueado} aria-label={tr("Mark an area")} title={comparar ? tr("Close comparison to mark an area") : tr("Mark an area")}
        onClick={()=>{if(tocando)buscar(t);marcar(!marcando);}}>
        <Crosshair size={17}/><span>{tr("Mark")}</span></button>}
    </div>
    <input className="st-busca-video" type="range" aria-label={tr("Chat preview time")} min="0" max={fim} step=".01"
      style={{"--st-progresso":(progresso*100)+"%"}} value={instante} aria-valuetext={formatarTempo(instante)+" · "+cena.nome}
      onChange={e=>buscar(+e.target.value)}/>
    {!compacto && <div className="st-planos-tempo" role="group" aria-label={tr("Choose preview scene")}>
      {linha.map(c=><button key={c.id} type="button" style={{flexGrow:c.segundos}} aria-pressed={c.id===cena.id}
        onClick={()=>buscar(c.de)} title={c.nome+" · "+formatarTempo(c.segundos)}>
        <span className="st-so-leitor">{tr("Scene")} </span><b>{c.indice+1}</b> <span>{c.nome}</span></button>)}
    </div>}
  </div>;
}
