import { tr } from "../../i18n/locale.js";
import { familiaDaPrevia } from "./fontesDaPrevia.js";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ImageOff, MousePointer2, Pause, Play, RotateCcw, Scan, Search, Volume2, VolumeX } from "lucide-react";
import { atrasoLegenda, temComposicao, faltaMidia, FORMATOS, somCena, temDesenho, textoCena, visualPadrao } from "../../studio/montagem.js";
import { formatarTempo } from "../../i18n/display.js";
import { prepararSom, somDeEntrada } from "../../studio/sonsEstudio.js";
import { quadroCinetic } from "../../studio/movimentosCinetic.js";
import { instanteDePrevia, quadro } from "../../studio/ensaioCinetic.js";
import ArteProgramada from "./edicao/ArteProgramada.jsx";
import Desenho from "./edicao/Desenho.jsx";
import { buscarMidia } from "../../studio/midiaCenas.js";
import CapaLocal from "./CapaLocal.jsx";
import { ProceduralClipCanvas, WhatsAppProofFeed } from "./PreviewPlayer.jsx";

function Midia({ arquivo, cena, tempo, tocando, ouvir }) {
  const ref = useRef(null);
  const [src, setSrc] = useState("");
  const [falha, setFalha] = useState(false);
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    let ativo = true, url;
    buscarMidia(arquivo.id).then(blob => {
      if (!ativo) return;
      if (!blob) { setFalha(true); return; }
      url = URL.createObjectURL(blob);
      setSrc(url);
    }).catch(() => { if (ativo) setFalha(true); });
    return () => {
      ativo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [arquivo.id]);
  useEffect(() => {
    if (ref.current) ref.current.volume = (cena.volume ?? 100) / 100;
  }, [cena.volume, src]);
  useEffect(() => {
    const v = ref.current;
    if (!pronto || !v || !Number.isFinite(v.duration) || !v.duration) return;
    const t = tempo % v.duration;
    if (Math.abs(v.currentTime - t) > (tocando ? .18 : .016)) v.currentTime = t;
    if (tocando && v.paused) v.play().catch(e => { if (e.name !== "AbortError") setFalha(true); });
    if (!tocando && !v.paused) v.pause();
  }, [pronto, tempo, tocando]);
  if (falha) return <div className="st-cena-falta" role="alert"><ImageOff size={24} />{tr("Choose the file again in this browser.")}</div>;
  if (!src) return <div className="st-cena-falta">{tr("Opening file…")}</div>;
  if (arquivo.tipo === "audio") return <audio ref={ref} src={src} loop
    onLoadedMetadata={() => setPronto(true)} onError={() => setFalha(true)} />;
  const estilo = { objectFit: cena.ajuste === "conter" ? "contain" : "cover", objectPosition: cena.x + "% " + cena.y + "%" };
  return arquivo.tipo === "imagem"
    ? <img className="st-cena-midia" src={src} alt="" style={estilo} onError={() => setFalha(true)} />
    : <video className="st-cena-midia" ref={ref} src={src} style={estilo} playsInline muted={!ouvir} loop
        onLoadedMetadata={() => setPronto(true)} onError={() => setFalha(true)} />;
}

function Esboco({ fonte, v, clip, prova, tempo, p }) {
  if (fonte === "grupo") return <WhatsAppProofFeed proof={prova} elapsedProofSec={tempo} />;
  if (fonte === "video" && /^grupo-/.test(v.montagem.receitaId)) return <ProceduralClipCanvas clip={clip} timeSec={tempo} />;
  if (fonte === "tela") return <div className="st-cena-sistema">
    <div className="st-cena-janela">
      <strong>{v.nome}</strong>
      <span><Search size={14} />{v.hookPhrase2}</span>
      {[v.midLabel1, v.midLabel2, v.barraTexto].filter(Boolean).map((txt, i) =>
        <div key={i} style={{ opacity: Math.min(1, Math.max(.72, p * 8 - i)) }}><i />{txt}</div>)}
    </div>
  </div>;
  if (fonte === "modelo" || fonte === "produto") return <div className="st-cena-modelo">
    <div className="st-cena-cubo" style={{ transform: "rotateX(-22deg) rotateY(" + (28 + p * 75) + "deg)" }}>
      {["rotateY(0deg)", "rotateY(90deg)", "rotateY(180deg)", "rotateY(270deg)", "rotateX(90deg)", "rotateX(-90deg)"].map((rot, i) =>
        <i key={i} style={{ transform: rot + " translateZ(17cqw)" }}>{i < 4 && (i % 2 ? v.code : v.nome.slice(0, 32))}</i>)}
    </div>
  </div>;
  if (fonte === "grafico") return <div className="st-cena-dados">
    {[1, 2, 3].map(i => <i key={i} style={{ transform: "scaleY(" + Math.min(1, p * 4 / i) + ")" }} />)}
  </div>;
  if (fonte === "video") return <div className="st-cena-video"><Play size={48} strokeWidth={1} />{v.nome}</div>;
  return <div className="st-cena-papel">
    <div><small>{v.code}</small><strong>{v.nome}</strong><i /><i /><i /></div>
  </div>;
}

const limitar = n => Math.min(1, Math.max(0, n));
export function Quadro({ v, cena, t, tocando, ouvir, clip, prova, midiaFinal, frame, arte }) {
  const p = limitar(t / cena.segundos);
  const entrada = 1 - (1 - limitar(t / .5)) ** 3;
  const e = cena.efeito;
  const visual = { ...visualPadrao, ...v.montagem.visual };
  const intensidade = 1 - visual.naturalidade / 100;
  const movimento = visual.movimento / 100 * (.45 + .55 * intensidade);
  const cinema = visual.cinema * intensidade;
  const vinheta = Math.min(100, visual.vinheta * intensidade + cinema * .44);
  const luz = 100 + (visual.luz - 100) * intensidade;
  const contraste = 100 + (visual.contraste - 100) * intensidade + cinema * .12;
  const saturacao = 100 + (visual.saturacao - 100) * intensidade - cinema * .08;
  const a = t - atrasoLegenda(cena);
  const cinetic = quadroCinetic(e, e === "foco" ? a : t, movimento, cena.x, cena.y);
  const faseTexto = limitar(a / Math.max(.01, cena.segundos - atrasoLegenda(cena)));
  const entradaTexto = 1 - (1 - limitar(a / .5)) ** 3;
  const mistura = Math.max(cena.indice ? 1 - t/.16 : 0,
    cena.indice < v.montagem.cenas.length-1 ? 1 - (cena.segundos-t)/.16 : 0);
  const entradaSonora = ouvir && tocando && visual.efeitosSonoros>0;
  const somAnterior = useRef(null);
  useEffect(()=>{
    if (entradaSonora && t<.09 && somAnterior.current!==cena.id) somDeEntrada(visual.efeitosSonoros);
    somAnterior.current=entradaSonora ? cena.id : null;
  },[entradaSonora,cena.id,t,visual.efeitosSonoros]);
  const ampliacao = 1 + movimento * (e === "aproximar" ? p * .22 : e === "recuar" ? .22 - p * .22 :
    e === "expandir" ? (entrada - 1) * .17 : e === "panorama" ? .2 : 0);
  const deslocamento = e === "panorama" ? (p - .5) * 18 * movimento : 0;
  const recorte = e === "recorte" ? "rotate(" + (Math.floor(t * 12) % 2 ? -.8 : .3) + "deg) scale(1.05)" : "";
  const texto = textoCena(cena, v);
  const palavras = texto.split(/\s+/);
  const corpo = a < -.00001 ? "" : e === "digitar" ? texto.slice(0, Math.max(1, Math.ceil(texto.length * Math.min(1, faseTexto * 1.7)))) :
    e === "palavras" ? palavras.slice(0, Math.max(1, Math.ceil(palavras.length * Math.min(1, faseTexto * 1.8)))).join(" ") : texto;
  const caixa = visual.legenda === "original" ? ["convite", "faixa"].includes(e) || v.typography.tiktokBox :
    visual.legenda === "caixa" || visual.legenda === "faixa";
  const topo = e === "convite" ? v.layout.barraTopY : v.layout.topoLegendaY;
  const y = Math.min(85, Math.max(10, (topo / 1920) * 100));
  const largura = FORMATOS[v.montagem.formato][0];
  const contorno = !caixa && v.typography.strokeWidth>0 ? v.typography.strokeWidth / largura * 100 + "cqw" : null;
  const brilho = v.typography.glow === "cyan" ? "#35f2d8b8" : v.typography.glow === "lime" ? "#a6ff2eb8" : "";
  const animar = !caixa && !["digitar","palavras","surgir","elastico","foco"].includes(e);
  const pop = animar && v.typography.animation === "pop_letter" && a < .32;
  const quique = animar && v.typography.animation === "bounce_word" && a < .45;
  const tx = cena.legendaX;
  const ty = cena.legendaY;
  const ancorar = n => Math.min(97,Math.max(3,n));
  const fontes = { estúdio:'"Plus Jakarta Sans", sans-serif', editorial:"Georgia, serif", mono:"var(--st-mono)" };
  const elastico = a>=0 && a < .85 ? 115 * Math.exp(-8*a) * Math.cos(15*a) * movimento : 0;
  const alturaTexto = ty !== undefined ? ancorar(ty) : visual.alturaLegenda ? Math.min(87,visual.alturaLegenda) : cena.composicao ? 83 : e === "faixa" ? 16 : y;
  // Reserve o espaço desde o primeiro quadro, mesmo quando a legenda entra
  // depois. Só reposicione o desenho com enquadramento e legenda automáticos.
  const tituloAlto = !!texto.trim() && alturaTexto<=27 && tx===undefined && ty===undefined &&
    cena.zoom===1 && cena.x===50 && cena.y===50;
  const estiloTexto = {
    top: alturaTexto + "%",
    ...(cena.legendaX !== undefined && {
      left: ancorar(tx) + "%", right: "auto", width: "94%",
      justifyContent: tx < 33 ? "flex-start" : tx > 67 ? "flex-end" : "center",
      translate: "-" + (tx<33 ? 0 : tx>67 ? 100 : 50) + "% " + (ty===undefined ? "0" : "-"+Math.max(0,Math.min(100,(ty-10)*1.25))+"%"),
      maxWidth: (tx<33 ? 97-ancorar(tx) : tx>67 ? ancorar(tx)-3 : Math.min(tx-3,97-tx)*2) + "%",
    }),
    fontFamily: fontes[visual.fonte] ?? familiaDaPrevia(v.typography.fontFamily),
    color: visual.legenda==="faixa" ? "#fff" : caixa ? "#101014" : v.typography.color,
    textShadow: !caixa && brilho ? "0 0 1.1cqw " + brilho : undefined,
    fontSize: Math.max(2, Math.min(12, v.typography.fontSize * visual.escala / largura)) + "cqw",
    opacity: e === "surgir" ? .3 + .7 * entradaTexto : 1,
    transform: e === "elastico" ? "translateX("+elastico+"%)" :
      e === "surgir" ? "translateY(" + (1 - entradaTexto) * 40 * movimento + "%)" :
      pop ? "scale(" + (1 + movimento * (-.12 + .12 * entradaTexto + .1 * Math.sin(Math.PI * a / .32))) + ")" :
      quique ? "translateY(" + (-16 * movimento * Math.sin(Math.PI * a / .45)) + "%)" : undefined,
    ...cinetic?.frase,
  };
  const dupla = cena.fonte === "dupla";
  const som = ouvir && somCena(cena);
  const fundo = (arquivo, fonte, som) => midiaFinal ? midiaFinal(arquivo, cena) : arquivo
    ? <Midia key={arquivo.id} arquivo={arquivo} cena={cena} tempo={cena.inicio + t} tocando={tocando} ouvir={som} />
    : <Esboco fonte={fonte} v={v} clip={clip} prova={prova} tempo={cena.inicio + t} p={p} />;
  return <>
    <div className="st-cena-fundo" style={{ ...cinetic?.imagem, transformOrigin: cena.x + "% " + cena.y + "%",
      filter: contraste===100 && saturacao===100 && luz===100 && !cinema ? undefined :
        "brightness(" + luz + "%) contrast(" + contraste + "%) saturate(" + saturacao + "%) sepia(" + cinema*.19 + "%)",
      transform: "translateX(" + deslocamento + "%) scale(" + (cena.zoom * ampliacao) + ") " + recorte }}>
      {cena.composicao ? <ArteProgramada imagem={arte} programa={cena.composicao} fundo={visual.fundo} frame={frame}
        inicio={quadro(cena.de,v.montagem.fps)} fimExclusivo={quadro(cena.ate,v.montagem.fps)}/>
      : temDesenho(cena) ? <div className="st-cena-traco" data-titulo-alto={tituloAlto} style={{ background:visual.fundo, color:visual.tinta }}>
        <Desenho guia tipo={cena.desenho} progresso={1-Math.min(1,movimento)*(1-p**Math.max(.25,movimento))} traco={cena.traco}/>
      </div> : dupla ? <>
        <div className="st-split-top">{fundo(cena.arquivo, "video", som === "principal")}</div>
        <div className="st-split-bottom">{fundo(cena.segundo, "grupo", som === "segundo")}</div>
      </> : fundo(cena.arquivo, cena.fonte, som === "principal")}
    </div>
    {cinetic?.luz && <div aria-hidden="true" style={cinetic.luz}/>}
    {!!vinheta && <div className="st-cena-vinheta" style={{ opacity: vinheta / 100 }} />}
    {ouvir && v.montagem.trilha && <Midia key={v.montagem.trilha.id} arquivo={v.montagem.trilha}
      cena={{ volume:v.montagem.volumeTrilha ?? 65 }} tempo={cena.de + t} tocando={tocando} ouvir />}
    {e === "cursor" && <MousePointer2 className="st-cena-cursor" fill="white" stroke="black"
      style={{ left: (12 + (cena.x - 12) * entrada) + "%", top: (71 + (cena.y - 71) * entrada) + "%",
        transform: "scale(" + (t > .48 && t < .68 ? .72 : 1) + ")" }} />}
    {e === "painel" && <div className="st-cena-indicador"><i style={{ width: p * 100 + "%" }} /></div>}
    {corpo && <div className="st-cena-legenda" data-caixa={caixa} data-efeito={e} style={estiloTexto}>
      <span style={visual.legenda==="faixa" ? {background:"#101014e8"} : undefined}>
        {contorno && <i aria-hidden="true" data-contorno={corpo} style={{WebkitTextStroke:contorno+" #000"}}/>}
        {corpo}
      </span>
    </div>}
    {visual.transicao!=="corte" && mistura>0 && <div aria-hidden="true" style={{position:"absolute",inset:0,zIndex:6,
      background:visual.transicao==="clarear" ? "#fff" : "#000",opacity:limitar(mistura),pointerEvents:"none"}}/>}
  </>;
}

export default function PalcoMontagem({ variation: v, clip, prova, linha, pedido, selecionar, mover, bloqueado }) {
  const m = v.montagem;
  const [t, definirTempo] = useState(0);
  const [tocando, tocar] = useState(false);
  const [segura, mostrarSegura] = useState(false);
  const [ouvir, setOuvir] = useState(false);
  const relogio = useRef(0);
  const trilho = useRef(null);
  const arrastando = useRef(null);
  const [destino, apontar] = useState(null);
  const fim = linha.at(-1).ate;
  const instante = Math.min(t, fim);
  const { cena, frame, t: local } = instanteDePrevia(linha, instante, m.fps);
  const [w, h] = FORMATOS[m.formato];
  const incompletas = useMemo(() => linha.filter(faltaMidia).length, [linha]);

  // Mantém a escala de tempo inclusive nas montagens com muitas cenas curtas.
  const largura = useMemo(() => {
    const menor = Math.min(...linha.map(c => c.segundos));
    return Math.min(32000, Math.max(linha.length * 104, fim / menor * 54));
  }, [linha, fim]);
  // A régua de busca sempre cobre o vídeo inteiro. A faixa de cenas, que
  // pode ser maior, acompanha o ponto de reprodução também em cenas longas.
  const posicao = Math.round(largura * instante / fim);
  useLayoutEffect(() => {
    const faixa = trilho.current;
    if (arrastando.current || largura <= faixa.clientWidth) return;
    if (posicao < faixa.scrollLeft || posicao > faixa.scrollLeft + faixa.clientWidth - 4) {
      faixa.scrollLeft = Math.max(0, posicao - faixa.clientWidth * .2);
    }
  }, [posicao, largura, cena.id]);

  function irPara(tempo) {
    tocar(false);
    relogio.current = tempo;
    definirTempo(tempo);
  }
  useLayoutEffect(() => {
    if (pedido) irPara(pedido.tempo);
  }, [pedido]);
  useEffect(() => { selecionar(cena.id); }, [cena.id, selecionar]);
  useEffect(() => {
    const parar = () => { if (document.hidden) tocar(false); };
    document.addEventListener("visibilitychange", parar);
    return () => document.removeEventListener("visibilitychange", parar);
  }, []);
  useEffect(() => {
    if (!tocando) return;
    let raf;
    const base = performance.now() - relogio.current * 1000;
    const quadro = agora => {
      const tempo = Math.min(fim, Math.max(0, (agora - base) / 1000));
      relogio.current = tempo;
      definirTempo(tempo === fim ? fim : Math.floor(tempo * m.fps) / m.fps);
      if (tempo < fim) raf = requestAnimationFrame(quadro);
      else tocar(false);
    };
    raf = requestAnimationFrame(quadro);
    return () => cancelAnimationFrame(raf);
  }, [tocando, fim, m.fps]);

  return <div className="st-stage-panel st-montagem-monitor">
    <div className="st-monitor-corpo">
    <div className="st-monitor-head">
      <span className="st-mono">{w} × {h} · {m.fps} fps</span>
      <button type="button" className="st-btn st-btn-sm" aria-pressed={segura}
        onClick={() => mostrarSegura(s => !s)}><Scan size={15} />{tr("Safe area")}</button>
    </div>
    <div className="st-monitor-well">
      <div className="st-cena-visor" style={{ aspectRatio: w + "/" + h, "--st-cor-montagem": v.typography.highlightColor }} data-formato={m.formato}
        data-testid="st-live-player" data-phase={cena.nome} data-cena={cena.id}>
        <Quadro v={v} cena={cena} t={local} frame={frame} tocando={tocando} ouvir={ouvir} clip={clip} prova={prova} />
        {segura && <div className="st-cena-segura" aria-hidden="true" />}
      </div>
    </div>
    </div>
    <div className="st-nle-deck">
      <div className="st-transport-row">
        <div className="st-transport-acoes">
          <button type="button" className="st-btn st-btn-sm st-btn-primary" aria-label={tocando ? tr("Pause preview") : tr("Play preview")}
            onClick={() => {
              if (instante >= fim) irPara(0);
              tocar(!tocando);
            }}>{tocando ? <Pause size={15} /> : <Play size={15} fill="currentColor" />}</button>
          <button className="st-btn st-btn-sm" type="button" aria-label={tr("Return to start")} onClick={() => irPara(0)}><RotateCcw size={15} /></button>
          <button className="st-btn st-btn-sm" type="button" aria-pressed={ouvir} aria-label={tr("Listen to edit")}
            title={tr("Play the audio selected for each scene")}
            disabled={!m.trilha && !m.visual?.efeitosSonoros && !linha.some(c => c.arquivo?.tipo === "video" || (c.fonte === "dupla" && c.segundo?.tipo === "video"))}
            onClick={() => {if (!ouvir) prepararSom(); setOuvir(a => !a);}}>
            {ouvir ? <Volume2 size={15} /> : <VolumeX size={15} />}</button>
        </div>
        <span className="st-mono">{formatarTempo(instante)} / {formatarTempo(fim)}</span>
        <div className="st-cena-rodape">
          <span>{cena.indice + 1} · {cena.nome}</span>
          {incompletas ? <small>{tr("Sketch ·")} {incompletas} {incompletas === 1 ? tr("scene missing media") : tr("scenes missing media")}</small> :
            <small>{linha.every(c => temDesenho(c) || temComposicao(c)) ? tr("2D animation") : tr("Local preview")}</small>}
        </div>
      </div>
      <div className="st-faixa-rolar" ref={trilho}>
        <div style={{ minWidth: largura }}>
          <div className="st-cena-faixas st-cenas-lista" role="group" aria-label={tr("Scenes in this edit")}
            style={{ gridTemplateColumns: linha.map(c => c.segundos + "fr").join(" ") }}>
            {linha.map(c => <button key={c.id} type="button" draggable={!bloqueado && linha.length > 1}
              title={c.nome + " · " + c.segundos + tr(" s · Drag to reorder")} aria-label={tr("Go to ") + c.nome}
              aria-pressed={c.id === cena.id} onClick={() => irPara(c.de)}
              data-destino={destino === c.id}
              onDragStart={e => {
                if (bloqueado) return e.preventDefault();
                arrastando.current = c.id;
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", c.nome);
                irPara(c.de);
              }}
              onDragOver={e => {
                if (!arrastando.current || bloqueado) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                apontar(c.id);
              }}
              onDragLeave={() => apontar(null)}
              onDragEnd={() => { arrastando.current = null; apontar(null); }}
              onDrop={e => {
                if (!arrastando.current) return;
                e.preventDefault();
                mover(arrastando.current, c.indice);
                arrastando.current = null;
                apontar(null);
              }}>
              {c.arquivo && <CapaLocal key={c.arquivo.id} id={c.arquivo.id} />}
              <b>{c.indice + 1}</b><em>{c.nome || tr("Scene")}</em><small>{String(c.segundos).replace(".", ",")} s</small>
            </button>)}
            <span style={{ left: instante / fim * 100 + "%" }} />
          </div>
        </div>
      </div>
      <input type="range" className="st-range" min="0" max={fim} step={.01} value={instante}
        aria-label={tr("Ad timeline")} aria-valuetext={formatarTempo(instante) + " · " + cena.nome}
        onChange={e => irPara(Number(e.target.value))} />
    </div>
  </div>;
}
