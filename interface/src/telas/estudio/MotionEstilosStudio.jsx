import { CriarNoChat } from "./PrimeiroVideo.jsx";
import { useLocale } from "../../i18n/useLocale.js";
import { tr, studioLabel } from "../../i18n/locale.js";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight, BookOpen, Check, ChevronLeft, ChevronRight, Film, Heart, Layers, Library, Palette, Pause, Play, RefreshCw, Search, VolumeX, X,
} from "lucide-react";
import { alterarEstilo, lerEstilos, navigateTransition } from "./studioApi.js";
import CapaReceita from "./CapaReceita.jsx";
import { DialogoExterno, DialogoReceita, DialogoReferencias } from "./ReceitaEstilo.jsx";
import "../../estilo/estilos-video.css";

const FAVORITOS = "estudio.estilos.favoritos.v1";
const ALVO = "estudio.estilos.destino";
const normalizar = s => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const tempo = t => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
function salvos() {
  try {
    const ids = JSON.parse(localStorage.getItem(FAVORITOS));
    return new Set(Array.isArray(ids) ? ids : []);
  } catch { return new Set(); }
}
function destinoInicial(query) {
  const escolhido = query.get("criativo");
  try { return escolhido || sessionStorage.getItem(ALVO); } catch { return escolhido; }
}

function VideoBreve({ item, parar }) {
  const ref = useRef(null);
  const linha = useRef(null);
  const [falha, setFalha] = useState(false);
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    const video = ref.current;
    if (!video.getAttribute("src")) video.src = item.video;
    let ativo = true;
    const fora = new IntersectionObserver(avisos => {
      if (!avisos.at(-1).isIntersecting) parar();
    });
    fora.observe(video);
    video.play().catch(() => { if (ativo) setFalha(true); });
    return () => {
      ativo = false;
      fora.disconnect();
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [parar, item.video]);
  return <>
    <video ref={ref} src={item.video} muted playsInline loop preload="none" aria-hidden="true"
      data-pronto={pronto} onPlaying={() => setPronto(true)} onError={() => setFalha(true)}
      onTimeUpdate={e => {
        const v = e.currentTarget;
        if (linha.current && v.duration) linha.current.style.transform = "scaleX(" + v.currentTime / v.duration + ")";
      }} />
    {falha ? <span className="st-estilo-abrir">{tr("Open example")}</span> :
      <span className="st-estilo-som"><VolumeX size={15} /></span>}
    <span className="st-estilo-progresso" ref={linha} />
  </>;
}

const Cartao = memo(function Cartao({ item, ativo, escolhido, favorito, semAlvo, ocupado, reproduzir,
  parar, abrir, marcar, aplicar, usarVisual, visual, reduzido, indice, completo }) {
  useLocale();
  const [semCapa, setSemCapa] = useState(false);
  const [visivel, setVisivel] = useState(indice < 4);
  const botao = useRef(null);
  useEffect(() => {
    if (visivel) return;
    const perto = new IntersectionObserver(avisos => {
      if (avisos.at(-1).isIntersecting) { setVisivel(true); perto.disconnect(); }
    }, { rootMargin: "180px" });
    perto.observe(botao.current);
    return () => perto.disconnect();
  }, [visivel]);

  return (
    <article className="st-estilo-item" data-escolhido={escolhido} data-estilo={item.id} data-pacote={item.pacote} data-visual={visual}>
      <div className="st-estilo-quadro">
        <button ref={botao} type="button" className="st-estilo-capa" aria-label={item.video ? tr("View example for ") + studioLabel(item.nome) + " · " + tempo(item.duracao) : tr("Example unavailable · view recipe for ") + studioLabel(item.nome)}
          onPointerEnter={e => {
            if (!reduzido && e.pointerType === "mouse" && item.video) reproduzir(item.id);
          }}
          onPointerLeave={parar} onPointerCancel={parar} onClick={() => abrir(item, !!item.video)}>
          {item.capa && !semCapa ? visivel &&
            <CapaReceita src={item.capa} aoFalhar={() => setSemCapa(true)}/> :
            <span className="st-estilo-ausente"><Film size={23} />{item.video ? tr("View example") : tr("Example unavailable")}</span>}
          {ativo && <VideoBreve item={item} parar={parar} />}
          {item.video && <span className="st-estilo-tempo">
            {ativo ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
            {tempo(item.duracao)}
          </span>}
        </button>
        {(escolhido || visual) && <span className="st-estilo-atual"><Check size={13} />{escolhido ? tr("In use") : "Visual"}</span>}
        <button type="button" className="st-estilo-favorito" aria-label={tr("Favorite ") + studioLabel(item.nome)} aria-pressed={favorito}
          title={favorito ? tr("Remove from favorites") : tr("Add to favorites")} onClick={() => marcar(item.id)}>
          <Heart size={16} fill={favorito ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="st-estilo-info">
        <div className="st-estilo-nome">
          <h3 title={studioLabel(item.nome)}>{studioLabel(item.nome)}</h3>
          {item.pacote && !!item.cores?.length && <div className="st-swatches" role="img"
            aria-label={tr("Palette for ") + studioLabel(item.nome) + " · " + item.cores.slice(0, 5).join(", ")}>
            {item.cores?.slice(0, 5).map((cor, i) =>
              <span key={i} className="st-swatch" style={{ backgroundColor: cor }} title={cor} />)}
          </div>}
        </div>
        <span>{studioLabel(item.pacote ? item.rotulo : item.categoria)} · {item.formato}{item.feed && tr(" and 4:5")}</span>
        {completo && <div className="st-estilo-ficha">
          <p title={studioLabel(item.resumo)}>{studioLabel(item.resumo)}</p>
          <div>
            <span>{item.uso?.inteiras} {tr("scenes ·")} {item.uso?.por_cima} {tr("overlays")}</span>
            <small title={item.licenca}>{item.licenca}</small>
          </div>
        </div>}
      </div>
      <div className="st-estilo-acoes">
        <button type="button" className="st-btn st-btn-sm st-btn-ghost" aria-label={tr("Recipe for ") + studioLabel(item.nome)} onClick={() => abrir(item, false)}>
          <BookOpen size={15} /> {tr("Recipe")}
        </button>
        {item.pacote && <button type="button" className="st-btn st-btn-sm st-btn-ghost st-estilo-visual"
          disabled={semAlvo || !!ocupado} aria-label={tr("Look only · ") + studioLabel(item.nome)}
          title={tr("Use only the pack and color, keeping current scenes")} onClick={() => usarVisual(item)}>
          <Palette size={15} /><span>{tr("Look only")}</span>
        </button>}
        <button type="button" title={escolhido ? tr("Edit scenes") : tr("Apply the full recipe and open the editor")}
          className="st-btn st-btn-sm st-estilo-aplicar" aria-label={(escolhido ? tr("Edit ") : tr("Apply ")) + studioLabel(item.nome)}
          disabled={semAlvo || !!ocupado} onClick={() => aplicar(item)}>
          {escolhido ? <Check size={15} /> : <Layers size={14} />}
          {ocupado === item.id ? tr("Opening…") : escolhido ? tr("Edit") : tr("Apply")}
        </button>
      </div>
    </article>
  );
});

// Na vitrine, uma amostra de cada linguagem logo no início. A coleção
// completa mantém a ordem dos pacotes na biblioteca original.
const destaques = ["pandora.arquivo", "herk.vox-explainer", "lemo.satellite-briefing", "code2mp4.cinematic", "mg15.06-collage"];
function FaixaMotion({ children, quantidade, verTodos, reduzido }) {
  const trilho = useRef(null);
  const [limites, setLimites] = useState({ inicio: true, fim: false });
  useEffect(() => {
    const el = trilho.current;
    const medir = () => {
      const inicio = el.scrollLeft < 2;
      const fim = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
      setLimites(l => l.inicio === inicio && l.fim === fim ? l : { inicio, fim });
    };
    const observer = new ResizeObserver(medir);
    observer.observe(el);
    el.addEventListener("scroll", medir, { passive: true });
    return () => { observer.disconnect(); el.removeEventListener("scroll", medir); };
  }, [quantidade]);
  const avancar = sentido => {
    const el = trilho.current;
    const passo = el.children[1]?.offsetLeft - el.children[0]?.offsetLeft;
    if (!passo) return;
    el.scrollBy({ left: sentido * passo * Math.round(el.clientWidth / passo), behavior: reduzido ? "instant" : "smooth" });
  };
  return <section className="st-colecao" aria-label={tr("Original motion packs")}>
    <div className="st-colecao-topo">
      <h2>{tr("Original motion")}</h2>
      <button type="button" className="st-colecao-todos" onClick={verTodos}>{tr("View all")} {quantidade} <ArrowUpRight size={14} /></button>
      <div className="st-colecao-setas">
        <button type="button" aria-label={tr("Previous packs")} disabled={limites.inicio} onClick={() => avancar(-1)}><ChevronLeft size={17} /></button>
        <button type="button" aria-label={tr("Next packs")} disabled={limites.fim} onClick={() => avancar(1)}><ChevronRight size={17} /></button>
      </div>
    </div>
    <div ref={trilho} className="st-estilos-trilho st-estilos-paisagem">{children}</div>
  </section>;
}

const categorias = ["Ofertas", "Produto", "3D", "Editorial", "Cortes"];
function FiltroVideos({ categoria, escolher }) {
  return <div className="st-estilos-filtros" role="group" aria-label={tr("Video categories")}>
    {["", ...categorias].map(c => <button key={c} type="button" aria-pressed={categoria === c}
      onClick={() => escolher(c)}>{studioLabel(c) || tr("All categories")}</button>)}
  </div>;
}

// Estilos externos: o guia abre na biblioteca com a demonstração do autor. Sem ele, abre só a demonstração.
const Novo = memo(function Novo({ item, ativo, reproduzir, parar, reduzido, abrir }) {
  const en = useLocale() === "en";
  const nome = en ? item.original : item.nome;
  const [semCapa, setSemCapa] = useState(false);
  return <button type="button" className="st-estilo-novo" data-estilo={item.id}
    onPointerEnter={e => { if (!reduzido && e.pointerType === "mouse" && item.video) reproduzir(item.id); }}
    onPointerLeave={parar} onPointerCancel={parar}
    onClick={() => abrir(item, nome)}>
    {item.capa && !semCapa ? <span className="st-novo-capa">
      <CapaReceita src={item.capa} aoFalhar={() => setSemCapa(true)} />
      {ativo && <VideoBreve item={item} parar={parar} />}
    </span> : <span className="st-novo-cores" aria-hidden="true">{item.cores.map((cor, i) => <i key={i} style={{ backgroundColor: cor }} />)}</span>}
    <strong>{nome}</strong>
    {!en && <span className="st-novo-resumo">{item.resumo}</span>}
    <small>{studioLabel(item.area)} · {studioLabel(item.licenca) || item.origem}</small>
    {!item.capa && <small>{tr("No preview yet")}</small>}
  </button>;
});

const termosDeBusca = {
  "reel-feed-nativo-br": "WhatsApp CapCut grupo cupom ofertas Brasil feed nativo",
  "video-ads-criativos": "anúncio criativo produto lançamento comercial ad gringo",
  "reel-3d-curiosidade": "explicação ciência kit personagem low poly",
  "reel-motion-3d-dados": "números gráfico mapa globo comparação",
  "reel-ps2-ecom-skit": "humor comédia jogo console low poly",
  "video-vox-colagem": "Vox reportagem documentário",
  "reel-gameplay-hud": "tutorial jogo HUD",
  "demo-sistema": "SaaS app aplicativo interface demo software recursos features",
  "sistema-tour": "SaaS app interface demo software recursos features",
};
export default function MotionEstilosStudio({ ir, query, movimento, pedirEstilo, abrirSkills, revisaoLote }) {
  const [biblioteca, setBiblioteca] = useState(null);
  const [alvo, setAlvo] = useState(() => destinoInicial(query));
  const colecao = query.get("colecao") === "motion" ? "Motion" : query.get("colecao") === "videos" ? "Vídeos" : query.get("colecao") === "novos" ? "Novos" : "Todos";
  const alvoDaRota = query.get("criativo");
  const [categoria, setCategoria] = useState("");
  const [familia, setFamilia] = useState("");
  const [area, setArea] = useState("");
  const skill = query.get("skill")?.slice(0, 120) || "";
  const [busca, setBusca] = useState(skill);
  const [favoritos, setFavoritos] = useState(salvos);
  const [soFavoritos, setSoFavoritos] = useState(false);
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [ocupado, setOcupado] = useState("");
  const [dialogo, setDialogo] = useState(null);
  const [ativo, setAtivo] = useState("");
  const [revisao, setRevisao] = useState(0);
  const trava = useRef(false);

  const parar = useCallback(() => setAtivo(""), []);
  const abrir = useCallback((item, tocar) => { parar(); setErro(""); setDialogo({ item, tocar }); }, [parar]);
  const marcar = useCallback(id => setFavoritos(atuais => {
    const novos = new Set(atuais);
    if (novos.has(id)) novos.delete(id);
    else novos.add(id);
    return novos;
  }), []);

  useEffect(() => {
    try { localStorage.setItem(FAVORITOS, JSON.stringify([...favoritos])); } catch { /* modo privado */ }
  }, [favoritos]);
  useEffect(() => {
    document.addEventListener("visibilitychange", parar);
    window.addEventListener("blur", parar);
    return () => { document.removeEventListener("visibilitychange", parar); window.removeEventListener("blur", parar); };
  }, [parar]);
  useEffect(() => { parar(); }, [colecao, categoria, familia, busca, soFavoritos, movimento.parado, parar]);
  useEffect(() => {
    setSoFavoritos(false);
    setFamilia("");
    setArea("");
    if (colecao !== "Vídeos") setCategoria("");
    setBusca(skill);
  }, [colecao, skill]);

  useEffect(() => {
    let vivo = true;
    if (!biblioteca) setCarregando(true);
    setErro("");
    lerEstilos(revisao > 0).then(b => {
      if (!vivo) return;
      setBiblioteca(b);
      setAlvo(id => b.variacoes.some(v => v.id === id) ? id : (b.variacoes[1] ?? b.variacoes[0])?.id || "");
    }).catch(e => { if (vivo) setErro(e.message || tr("Couldn’t open the library.")); })
      .finally(() => { if (vivo) setCarregando(false); });
    return () => { vivo = false; };
  }, [revisao, revisaoLote]);
  useEffect(() => {
    if (alvo) try { sessionStorage.setItem(ALVO, alvo); } catch { /* modo privado */ }
  }, [alvo]);

  useEffect(() => {
    if (alvoDaRota && biblioteca?.variacoes.some(v => v.id === alvoDaRota)) setAlvo(alvoDaRota);
  }, [alvoDaRota, biblioteca?.variacoes]);
  const destino = biblioteca?.variacoes.find(v => v.id === alvo);
  const editor = useCallback(() => navigateTransition(ir, "/ads/editor/" + alvo), [ir, alvo]);
  const usarVisual = useCallback(async item => {
    if (!destino || trava.current || !item.pacote) return;
    parar();
    trava.current = true;
    setOcupado("visual-" + item.id);
    setErro("");
    setAviso("");
    try {
      const { variation } = await alterarEstilo(destino.id, "visual", item.id, destino.instancia);
      setBiblioteca(b => ({ ...b, variacoes: b.variacoes.map(v => v.id !== destino.id ? v :
        { ...v, motionStyleId: variation.motionStyleId, motionStyleName: variation.motionStyleName }) }));
      setDialogo(null);
      setAviso(tr("Look “") + studioLabel(item.nome) + tr("” applied to ") + destino.code + tr(". Scenes and script preserved."));
    } catch (e) {
      setErro(e.message || tr("Couldn’t apply the look."));
      if (!document.querySelector("dialog[open]")) document.querySelector(".studio-main")?.scrollTo({ top: 0 });
    } finally { setOcupado(""); trava.current = false; }
  }, [destino, parar]);

  const aplicar = useCallback(async item => {
    if (!destino || trava.current) return;
    parar();
    if (destino.receitaId === item.id) { editor(); return; }
    trava.current = true;
    setOcupado(item.id);
    setErro("");
    try {
      await alterarEstilo(destino.id, "aplicar", item.id, destino.instancia, item.formato === "4:5" ? item.formato : undefined);
      setDialogo(null);
      editor();
    } catch (e) {
      setErro(e.message || tr("Couldn’t apply the recipe."));
      document.querySelector(".studio-main")?.scrollTo({ top: 0 });
    } finally { setOcupado(""); trava.current = false; }
  }, [destino, editor, parar]);

  useEffect(() => {
    if (!aviso) return;
    const timer = setTimeout(() => setAviso(""), 5500);
    return () => clearTimeout(timer);
  }, [aviso]);

  const language = useLocale();
  const lista = useMemo(() => {
    const termos = normalizar(busca).trim().split(/\s+/);
    return (biblioteca?.estilos || []).filter(e => {
      if (skill && busca === skill && !e.skills?.includes(skill)) return false;
      if (colecao === "Novos" || (colecao === "Motion" && !e.pacote)) return false;
      if (colecao === "Vídeos" && e.pacote) return false;
      if (colecao === "Vídeos" && categoria && categoria !== e.categoria) return false;
      if (colecao === "Motion" && familia && e.familia !== familia) return false;
      if (soFavoritos && !favoritos.has(e.id)) return false;
      const s = normalizar([e.nome, e.id, studioLabel(e.nome), studioLabel(e.rotulo), studioLabel(e.categoria), studioLabel(e.resumo), e.categoria, e.rotulo, e.resumo, e.licenca, e.formato, e.feed?.formato, e.skills?.join(" "),
        termosDeBusca[e.familia], termosDeBusca[e.id]].join(" "));
      return termos.every(t => s.includes(t));
    });
  }, [biblioteca, busca, categoria, familia, colecao, soFavoritos, favoritos, skill, language]);
  const novos = useMemo(() => {
    if (skill || soFavoritos || !["Todos", "Novos"].includes(colecao)) return [];
    const termos = normalizar(busca).trim().split(/\s+/);
    return (biblioteca?.novos || []).filter(e => {
      if (area && e.area !== area) return false;
      const s = normalizar([e.nome, e.original, e.area, studioLabel(e.area), e.resumo, e.origem, e.licenca].join(" "));
      return termos.every(t => s.includes(t));
    });
  }, [biblioteca, busca, area, colecao, soFavoritos, skill, language]);
  const areas = [...new Set(biblioteca?.novos?.map(e => e.area))];
  const abrirNovo = useCallback((item, nome) => {
    parar();
    const previa = { ...item, tocar: !movimento.parado };
    if (item.skillId) abrirSkills({ id: item.skillId, nome, previa: item.capa && previa });
    else setDialogo({ externo: previa, nome });
  }, [parar, abrirSkills, movimento.parado]);
  const familias = new Map(biblioteca?.estilos.filter(e => e.pacote).map(e => [e.familia, e.rotulo]));
  const recarregar = () => { parar(); setRevisao(n => n + 1); };
  const endereco = (c, criativo) => {
    const params = new URLSearchParams();
    if (c !== "Todos") params.set("colecao", { Motion: "motion", "Vídeos": "videos", Novos: "novos" }[c]);
    if (criativo) params.set("criativo", criativo);
    return "/estilos" + (params.size ? "?" + params : "");
  };
  const escolher = c => {
    if (c !== colecao || skill) ir(endereco(c, alvoDaRota));
    setSoFavoritos(false);
    setBusca("");
    setCategoria("");
    setFamilia("");
    setArea("");
    parar();
    document.querySelector(".studio-main")?.scrollTo({ top: 0 });
  };
  const limpar = () => { setSoFavoritos(false); setBusca(""); escolher("Todos"); };
  const itens = biblioteca?.estilos || [];
  const totalMotion = itens.filter(e => e.pacote).length;
  const totalNovos = biblioteca?.novos?.length || 0;
  const contagem = { Todos: itens.length + totalNovos, Motion: totalMotion, "Vídeos": itens.length - totalMotion,
    ...(totalNovos && { Novos: totalNovos }) };
  const vitrine = colecao === "Todos" && !soFavoritos && !busca.trim();
  const pacotes = lista.filter(e => e.pacote);
  const videos = lista.filter(e => !e.pacote);
  const faixa = vitrine ? [
    ...destaques.map(id => pacotes.find(e => e.id === id)).filter(Boolean),
    ...pacotes.filter(e => !destaques.includes(e.id)),
  ] : [];

  function cartoes(grupo, inicio = 0) {
    return grupo.map((e, i) => <Cartao key={e.id + revisao} item={e} indice={i + inicio}
      ativo={ativo === e.id && !dialogo} escolhido={destino?.receitaId === e.id} ocupado={ocupado} semAlvo={!destino}
      favorito={favoritos.has(e.id)} marcar={marcar} reproduzir={setAtivo} parar={parar} abrir={abrir} aplicar={aplicar}
      usarVisual={usarVisual} visual={destino?.motionStyleId === e.id} completo={e.pacote && !vitrine}
      reduzido={movimento.parado} />);
  }

  const verticais = videos.filter(e => e.formato !== "16:9");
  const horizontais = videos.filter(e => e.formato === "16:9");
  return (
    <div className="st-page st-estilos">
      <header className="st-header">
        <div className="st-header-copy">
          <h1 className="st-title">{tr("Video styles")}</h1>
          <p className="st-subtitle">{movimento.parado ? tr("Open a thumbnail to play the sample.") :
            <><span className="st-com-mouse">{tr("Hover to play.")} </span><span className="st-sem-mouse">{tr("Tap to play.")} </span></>}
            {" "}{tr("Open a recipe to see its scenes.")}</p>
        </div>
        <div className="st-actions st-estilos-destino">
          {destino && <>
            <label htmlFor="estilo-destino">{tr("Cut")}</label>
            <select className="st-select" id="estilo-destino" value={alvo} disabled={!!ocupado}
              title={destino.nome} onChange={e => { setAlvo(e.target.value); setAviso(""); ir(endereco(colecao, e.target.value)); }}>
              {biblioteca.variacoes.map(v => <option key={v.id} value={v.id}>
                {v.code} · {v.id === alvo ? v.nome.split(" · ")[0] : v.nome}
              </option>)}
            </select>
            <button type="button" className="st-btn" onClick={editor} disabled={!!ocupado}>Editor <ArrowUpRight size={16} /></button>
          </>}
        </div>
      </header>
      <div className="st-estilos-ferramentas">
        <div className="st-estilos-colecoes" role="group" aria-label={tr("Style collections")}>
          {Object.entries(contagem).map(([c, n]) => <button type="button" key={c} aria-pressed={colecao === c}
            onClick={() => escolher(c)}>{studioLabel(c)}<span aria-hidden="true">{carregando && !biblioteca ? "…" : n}</span></button>)}
          <button type="button" title={tr("Favorites only")} aria-label={tr("Favorites only")}
            aria-pressed={soFavoritos} onClick={() => setSoFavoritos(v => !v)}>
            <Heart size={16} fill={soFavoritos ? "currentColor" : "none"} /> <b>{tr("Favorites")}</b>
          </button>
        </div>
        <div className="st-estilos-opcoes">
          <label className="st-estilos-busca"><Search size={16} />
            <input type="search" value={busca} onChange={e => setBusca(e.target.value)} maxLength={120}
              aria-label={tr("Search styles")} placeholder={tr("Search styles")} />
          </label>
          <button type="button" className="st-btn" title={tr("Video skills")} aria-label={tr("Video skills")}
            onClick={() => { parar(); abrirSkills(); }}><BookOpen size={16}/><span>Skills</span></button>
          {biblioteca?.local && <button type="button" className="st-btn" aria-label={tr("References")} title={tr("References")}
            onClick={() => { parar(); setDialogo({ referencias: true }); }}>
            <Library size={16} /><span>{tr("References")}</span>
          </button>}
          <button type="button" className="st-btn st-btn-ghost" aria-label={tr("Refresh library")} title={tr("Refresh library")}
            disabled={carregando} onClick={recarregar}><RefreshCw size={16} /></button>
        </div>
      </div>
      {colecao === "Motion" && <div className="st-estilos-filtros" role="group" aria-label={tr("Motion families")}>
        {[["", tr("All categories")], ...familias].map(([id, nome]) =>
          <button key={id} type="button" aria-pressed={familia === id} onClick={() => setFamilia(id)}>{studioLabel(nome)}</button>)}
      </div>}
      {aviso && <div className="st-aviso-visual" role="status" data-testid="motion-feedback-banner">
        <Check size={18}/><span>{aviso}</span>
        <button type="button" aria-label={tr("Dismiss notice")} onClick={() => setAviso("")}><X size={16} /></button>
      </div>}
      {colecao === "Novos" && <div className="st-estilos-filtros" role="group" aria-label={tr("New style areas")}>
        {["", ...areas].map(a => <button key={a} type="button" aria-pressed={area === a}
          onClick={() => setArea(a)}>{studioLabel(a) || tr("All categories")}</button>)}
      </div>}
      {colecao === "Vídeos" && <FiltroVideos categoria={categoria} escolher={setCategoria} />}
      {erro && !dialogo && <div className="st-alert st-alert-block" role="alert">{erro}
        <button type="button" className="st-btn" onClick={recarregar}>{tr("Refresh")}</button></div>}
      {biblioteca && !destino && <div className="st-alert">
        {tr("Explore the examples now. Save a video in chat to apply a style.")}
        <CriarNoChat ir={ir}/>
      </div>}
      {carregando && <div className="st-estilos-carregando" role="status">{tr("Opening the library…")}</div>}
      {biblioteca && !carregando && (lista.length || novos.length ? <>
        {pacotes.length > 0 && (vitrine ?
          <FaixaMotion quantidade={pacotes.length} verTodos={() => escolher("Motion")} reduzido={movimento.parado}>
            {cartoes(faixa)}
          </FaixaMotion> :
          <section className="st-colecao" aria-label={tr("Available motion packs")}>
            <div className="st-colecao-topo">
              <h2>{tr("Original motion")} <span>{pacotes.length}</span></h2>
              <p>{tr("Look only keeps your scenes. Apply builds the complete recipe.")}</p>
            </div>
            <div className="st-estilos-grade st-estilos-paisagem">{cartoes(pacotes)}</div>
          </section>)}
        {novos.length > 0 && <section className="st-colecao" aria-label={tr("New styles")}>
          <div className="st-colecao-topo">
            <h2>{tr("New styles")} <span>{novos.length}</span></h2>
            {vitrine ? <button type="button" className="st-colecao-todos" onClick={() => escolher("Novos")}>{tr("View all")} {novos.length} <ArrowUpRight size={14} /></button>
              : <p>{tr("Open a style and send it to the chat to use it.")}</p>}
          </div>
          <div className="st-novos-grade">{(vitrine ? novos.slice(0, 8) : novos).map(e => <Novo key={e.id + revisao} item={e} abrir={abrirNovo}
            ativo={ativo === e.id} reproduzir={setAtivo} parar={parar} reduzido={movimento.parado} />)}</div>
        </section>}
        {videos.length > 0 && <section className="st-colecao" aria-label={tr("Video styles by category")}>
          <div className="st-colecao-topo">
            <h2>{tr("Videos")} <span>{videos.length}</span></h2>
            {colecao === "Todos" && <FiltroVideos categoria={categoria}
              escolher={c => { if (c) escolher("Vídeos"); setCategoria(c); }} />}
          </div>
          {verticais.length > 0 && <div className="st-estilos-grade">{cartoes(verticais, pacotes.length)}</div>}
          {horizontais.length > 0 && <div className="st-estilos-grade st-estilos-paisagem">{cartoes(horizontais, pacotes.length + verticais.length)}</div>}
        </section>}
      </> : <div className="st-estilos-vazio" role="status">
        {soFavoritos && !favoritos.size ? tr("Select the heart on a thumbnail to save a style.") : tr("No styles match these filters.")}
        <button type="button" className="st-btn" onClick={limpar}>{tr("Show all")}</button>
      </div>)}
      {dialogo?.item && <DialogoReceita item={dialogo.item} destino={destino} ocupado={ocupado} tocar={dialogo.tocar}
        abrirSkills={origem => { setDialogo(null); abrirSkills(origem); }}
        conversar={(item, v) => { setDialogo(null); pedirEstilo(item, v); }}
        aplicar={aplicar} usarVisual={usarVisual} erro={erro} fechar={() => setDialogo(null)} />}
      {dialogo?.externo && <DialogoExterno item={dialogo.externo} nome={dialogo.nome} fechar={() => setDialogo(null)}
        usar={texto => { setDialogo(null); pedirEstilo({ texto }); }} />}
      {dialogo?.referencias && <DialogoReferencias fechar={() => setDialogo(null)} />}
    </div>
  );
}
