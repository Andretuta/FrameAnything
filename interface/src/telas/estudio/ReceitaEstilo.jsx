import { tr, studioLabel, regional } from "../../i18n/locale.js";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Layers, MessageSquare, Palette, Search, X } from "lucide-react";
import { lerReceita } from "./studioApi.js";
import { linhaDoTempo, duracao, FONTES_CENA, EFEITOS_CENA } from "../../studio/montagem.js";
import { formatarTempo } from "../../i18n/display.js";
import { useLocale } from "../../i18n/useLocale.js";

function Dialogo({ nome, children, fechar, classe = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return <dialog ref={ref} className={"st-dialog st-receita-dialogo " + classe} aria-labelledby="receita-nome"
    onKeyDown={e => {
      if (e.key === "Escape" && e.target.type === "search") { e.preventDefault(); fechar(); }
    }}
    onCancel={fechar} onClick={e => { if (e.target === e.currentTarget) fechar(); }}>
    <header className="st-dialog-head">
      <h2 className="st-dialog-title" id="receita-nome">{nome}</h2>
      <button className="st-btn st-btn-ghost st-btn-sm" type="button" aria-label={tr("Close")} onClick={fechar}><X size={18} /></button>
    </header>
    {children}
  </dialog>;
}

function Plano({ receita, abrirSkills }) {
  return <>
    <p>{studioLabel(receita.direcao || receita.resumo)}</p>
    {receita.pacote && <>
      <div className="st-swatches">{receita.cores.map((c, i) => <span className="st-swatch" key={i} style={{ backgroundColor: c }} title={c} />)}</div>
      <p>{receita.uso.inteiras} {tr("full scenes ·")} {receita.uso.por_cima} {tr("overlays")}</p>
      <p>{receita.licenca}</p>
      <details><summary>{tr("Original motion recipe")}</summary><pre>{receita.texto}</pre></details>
    </>}
    <h3>{tr("Edit ·")} {receita.cenas.length} {tr("scenes ·")} {formatarTempo(duracao(receita.cenas))}</h3>
    <ol className="st-receita-lista">
      {linhaDoTempo(receita.cenas).map(c =>
        <li key={c.indice}><span className="st-mono">{formatarTempo(c.de)}</span>
          <div><strong>{studioLabel(c.nome)}</strong><small>{studioLabel(FONTES_CENA[c.fonte])} · {studioLabel(EFEITOS_CENA[c.efeito])}</small>
            <p>{studioLabel(c.dica)}</p></div>
        </li>)}
    </ol>
    {!receita.pacote && <details>
      <summary>{tr("Source and skills")}</summary>
      <p>{tr("Video Estilos · details")} {receita.guia} · {studioLabel(receita.rotulo)}</p>
      {receita.origem?.assinatura && <p>{receita.origem.assinatura}</p>}
      <p>{tr("Suggested source ·")} {receita.fonte}</p>
      {receita.origem?.skills.map(s => <p key={s.nome}>
        <button type="button" className="st-btn st-btn-sm" onClick={() => abrirSkills(s)}>
          <Search size={14}/>{s.nome}{s.id ? "" : tr(" · Search")}
        </button>
      </p>)}
      {!receita.origem?.ficha && <p>{tr("Local guide unavailable. The studio uses the included recipe.")}</p>}
      <small>{tr("Recipe review")} {receita.revisao}</small>
    </details>}
  </>;
}

export function DialogoReceita({ item, destino, tocar = false, aplicar, usarVisual, conversar, ocupado, erro, fechar, abrirSkills }) {
  const [dados, setDados] = useState(null);
  const [falhou, setFalhou] = useState(false);
  const [erroVideo, setErroVideo] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [{ feed, posicao }, setVersao] = useState({ feed: false, posicao: null });
  const ref = useRef(null);
  const exemplo = feed ? item.feed : item;
  const escolha = feed ? { ...item, ...item.feed } : item;
  function trocarFormato(novo) {
    if (novo === feed) return;
    const v = ref.current;
    setErroVideo(false);
    setVersao({ feed: novo, posicao: v ? { t: v.currentTime, tocar: !v.paused, mudo: v.muted } : null });
  }
  useEffect(() => {
    let vivo = true;
    setFalhou(false);
    lerReceita(item.id).then(d => { if (vivo) setDados(d); }).catch(() => { if (vivo) setFalhou(true); });
    return () => { vivo = false; };
  }, [item.id, tentativa]);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const pausar = () => { if (document.hidden) v.pause(); };
    document.addEventListener("visibilitychange", pausar);
    return () => {
      document.removeEventListener("visibilitychange", pausar);
      v.pause();
    };
  }, [exemplo.video]);
  return <Dialogo nome={studioLabel(item.nome)} fechar={fechar}>
    <div className="st-receita-corpo" data-paisagem={exemplo.formato === "16:9"}>
      <div className="st-receita-exemplo">
        {exemplo.video && !erroVideo ? <video key={exemplo.video} ref={ref} src={exemplo.video} poster={exemplo.capa || undefined}
          autoPlay={posicao?.tocar ?? tocar} preload={posicao?.t ? "auto" : "none"}
          controls muted playsInline aria-label={tr("Example of ") + studioLabel(item.nome)}
          onLoadedMetadata={e => {
            if (!posicao) return;
            const v = e.currentTarget;
            v.currentTime = Math.min(posicao.t, v.duration);
            v.muted = posicao.mudo;
          }}
          onError={() => setErroVideo(true)} /> : <p role="status">{tr("Sample video unavailable.")}</p>}
      </div>
      <section className="st-receita-conteudo" aria-label={tr("Style recipe")}>
        <div className="st-receita-topo">
          <span className="st-receita-meta">{studioLabel(item.rotulo)} · {exemplo.formato} · {item.fps} fps</span>
          {item.feed && <div role="group" aria-label={tr("Example format")} className="st-segmented">
            <button type="button" aria-pressed={!feed} onClick={() => trocarFormato(false)}>9:16</button>
            <button type="button" aria-pressed={feed} onClick={() => trocarFormato(true)}>4:5</button>
          </div>}
        </div>
        {dados ? <Plano receita={dados} abrirSkills={abrirSkills} /> : falhou
          ? <div role="alert">{tr("Couldn’t read this recipe.")}
            <button type="button" className="st-btn" onClick={() => setTentativa(t => t + 1)}>{tr("Retry")}</button>
          </div> : <p role="status">{tr("Loading recipe…")}</p>}
      </section>
    </div>
    <footer className="st-dialog-foot">
      {erro ? <span role="alert">{erro}</span> : <span>{tr("The sample stays in the library. Use your own files in the edit.")}</span>}
      {destino && conversar && <button type="button" className="st-btn" disabled={!dados || !!ocupado}
        title={tr("Draft a chat request without sending")} onClick={() => conversar(escolha, destino)}>
        <MessageSquare size={16} />{tr("Send to draft")}</button>}
      {destino && item.pacote && usarVisual && <button type="button" className="st-btn" disabled={!dados || !!ocupado}
        title={tr("Keep your scenes and apply the pack with its accent color")} onClick={() => usarVisual(item)}>
        <Palette size={16} />{tr("Use look only")}</button>}
      {destino && aplicar && <button type="button" className="st-btn st-btn-primary" disabled={!dados || !!ocupado}
        onClick={() => aplicar(escolha)}><Layers size={16} />
        {destino.receitaId === item.id ? tr("Edit ") : tr("Apply to ")}{destino.code}</button>}
    </footer>
  </Dialogo>;
}

// Sem o guia neste PC, o nome, o resumo, as cores e o link do autor já orientam o pedido no chat.
export function DialogoExterno({ item, nome, usar, fechar }) {
  const en = useLocale() === "en";
  const exemplo = tr("Example of ") + nome;
  const texto = (item.movimento ? tr("Use the motion “") + nome + "” (Cinetic · " + item.original + tr(") in this video.")
    : tr("Use the style “") + nome + tr("” as the visual direction for this video.")) + (en ? "" : " " + item.resumo) +
    (item.cores.length ? "\n" + tr("Colors: ") + item.cores.join(", ") : "") + "\n" + tr("Author’s guide: ") + item.guia + "\n";
  return <Dialogo nome={nome} fechar={fechar}>
    <div className="st-receita-corpo" data-paisagem={item.formato !== "9:16"}>
      <div className="st-receita-exemplo">
        {item.video ? <video src={item.video} poster={item.capa} controls loop muted playsInline autoPlay={item.tocar} preload="metadata" aria-label={exemplo} />
          : item.capa ? <img src={item.capa} alt={exemplo} /> : <p>{tr("No preview yet")}</p>}
      </div>
      <section className="st-receita-conteudo" aria-label={tr("Style recipe")}>
        <span className="st-receita-meta">{studioLabel(item.area)}</span>
        <p>{en ? item.original : item.resumo}</p>
        <div className="st-swatches">{item.cores.map((c, i) => <span className="st-swatch" key={i} style={{ backgroundColor: c }} title={c} />)}</div>
        <p><a className="st-btn" href={item.guia} target="_blank" rel="noopener noreferrer">{tr("Open the author’s guide")} <ExternalLink size={14} /></a></p>
        {item.credito && <p>{tr("Example by ")}{item.credito}</p>}
      </section>
    </div>
    <footer className="st-dialog-foot">
      <span>{tr("The excerpt is shared only when you send the message.")}</span>
      <button type="button" className="st-btn st-btn-primary" onClick={() => usar(texto)}><MessageSquare size={16} />{tr("Use in chat")}</button>
    </footer>
  </Dialogo>;
}

export function DialogoReferencias({ fechar }) {
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState("");
  const [pagina, setPagina] = useState(1);
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const ref = useRef(null);
  useEffect(() => {
    const controle = new AbortController();
    setErro(false);
    setDados(null);
    const timer = setTimeout(async () => {
      try {
        const parametros = new URLSearchParams({ q: busca, tipo, pagina });
        const res = await fetch("/api/studio/estilos/referencias?" + parametros, { signal: controle.signal });
        if (!res.ok) throw new Error();
        const r = await res.json();
        if (controle.signal.aborted) return;
        setDados(r);
        ref.current?.scrollTo({ top: 0 });
      } catch { if (!controle.signal.aborted) setErro(true); }
    }, busca ? 160 : 0);
    return () => { clearTimeout(timer); controle.abort(); };
  }, [busca, tipo, pagina, tentativa]);

  return <Dialogo nome={tr("Library references")} fechar={fechar} classe="st-referencias">
    <div className="st-referencias-barra">
      <p>{tr("Browse local catalogs. Review asset licenses before using them.")}</p>
      <label className="st-estilos-busca"><Search size={16} />
        <input type="search" maxLength={100} value={busca} aria-label={tr("Search references")} placeholder={tr("Name, description, repository or license")}
          onChange={e => { setBusca(e.target.value); setPagina(1); }} />
      </label>
      <select className="st-select" value={tipo} aria-label={tr("Reference type")} onChange={e => { setTipo(e.target.value); setPagina(1); }}>
        <option value="">{tr("All types")}</option><option value="estilo">{tr("Styles")}</option><option value="skill">Skills</option>
      </select>
    </div>
    <div className="st-referencias-lista" ref={ref}>
      {erro ? <div role="alert">{tr("Couldn’t load references.")}
        <button type="button" className="st-btn" onClick={() => setTentativa(t => t + 1)}>{tr("Try again")}</button></div>
        : !dados ? <p role="status">{tr("Searching…")}</p> : !dados.total ? <p>{dados.disponiveis ? tr("No references found.") :
          tr("External catalogs are unavailable on this computer.")}</p> :
          dados.referencias.map((r, i) => <article key={i}>
            <h3>{r.nome} <small>{r.tipo === "skill" ? "Skill" : tr("Style")} · {r.licenca}</small></h3>
            <p>{r.descricao}</p>
            <a href={"https://github.com/" + r.repo} target="_blank" rel="noopener noreferrer">{r.repo} <ExternalLink size={12} /></a>
          </article>)}
    </div>
    <footer className="st-dialog-foot">
      <span role="status">{dados && dados.total.toLocaleString(regional()) + tr(" results")}</span>
      <button type="button" className="st-btn st-btn-sm" aria-label={tr("Previous page")} disabled={!dados || pagina <= 1}
        onClick={() => setPagina(p => p - 1)}><ChevronLeft size={16} /></button>
      {pagina} / {dados ? Math.max(1, Math.ceil(dados.total / 24)) : "…"}
      <button type="button" className="st-btn st-btn-sm" aria-label={tr("Next page")} disabled={!dados || pagina * 24 >= dados.total}
        onClick={() => setPagina(p => p + 1)}><ChevronRight size={16} /></button>
    </footer>
  </Dialogo>;
}
