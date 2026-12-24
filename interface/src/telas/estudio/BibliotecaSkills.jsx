import { tr, regional, studioLabel } from "../../i18n/locale.js";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, Paperclip, ExternalLink, FileCode2, Search, X } from "lucide-react";
import { ThreeDots } from "@/components/ui/three-dots";
import { tituloSkill as titulo } from "../../studio/titulosSkills.js";
import DirecaoCinetic from "./DirecaoCinetic.jsx";
import "../../estilo/skills-video.css";

const pagina = 24;
const limite = 5200;
const direitos = d => ({ bloqueada: tr("Details only"), desconhecida: tr("Check license"), restrita: tr("Restricted"), propria: tr("Original") })[d.status] || studioLabel(d.licenca);
const quantidade = n => n === 1 ? "1 script" : numero(n) + " scripts";
const base = "/api/studio/skills";
const tamanho = bytes => new Intl.NumberFormat(regional(), { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024) + " MiB";
const numero = n => (n || 0).toLocaleString(regional());

function useConsulta(url, espera = 0) {
  const [resposta, setResposta] = useState({});
  const [tentativa, tentar] = useState(0);
  useEffect(() => {
    if (!url) return;
    const ac = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(url, {signal: ac.signal});
        const valor = await r.json();
        if (!r.ok) throw new Error(valor.erro || tr("Couldn’t reach the library."));
        if (!ac.signal.aborted) setResposta({ url, valor });
      } catch (err) {
        if (!ac.signal.aborted) setResposta({ url, erro: err.message });
      }
    }, espera);
    return () => { clearTimeout(timer); ac.abort(); };
  }, [url, tentativa, espera]);
  const atual = resposta.url === url ? resposta : {};
  const aviso = atual.erro ? <p role="alert">{atual.erro} <button className="st-btn" onClick={() => {
    setResposta({}); tentar(n => n + 1);
  }}>{tr("Try again")}</button></p> : url && !atual.valor ? <p role="status"><ThreeDots/> {tr("Checking local files…")}</p> : null;
  return [atual.valor, aviso, resposta.valor];
}

function Arquivos({ grupo, rotulo, nome, script, abrir }) {
  if (!grupo?.length) return null;
  return <label><FileCode2 size={16}/><select aria-label={rotulo} className="st-select"
    value={grupo.some(x => x.id === script) ? script : ""} onChange={e=>abrir(e.target.value)}>
    <option value="">{nome} ({grupo.length})</option>
    {grupo.map(s=><option key={s.id} value={s.id}>{s.nome}</option>)}
  </select></label>;
}

function Detalhes({ id, previa, usar, verEstilos, selecionadas, aoAnexar, somenteTexto }) {
  const caminho = base + "/" + encodeURIComponent(id);
  const [d, aviso] = useConsulta(caminho);
  const [script, setScript] = useState("");
  const [codigo, erro] = useConsulta(script ? caminho + "/scripts/" + encodeURIComponent(script) : "");
  const [trecho, setTrecho] = useState(null);
  const [parte, setParte] = useState(0);
  if (!d) return aviso;
  const consulta = !["propria", "livre"].includes(d.status);
  const anexavel = !consulta && !!aoAnexar;
  const marcada = selecionadas.some(item => item.id === d.id);
  const limiteAtingido = selecionadas.length >= 3;
  const partes = Math.ceil(d.texto.length / limite);
  const material = trecho ?? d.texto.slice(parte * limite, (parte + 1) * limite);
  const inserir = !script && !consulta && <footer>
    <p>{partes > 1 && <>{tr("Excerpt")} {parte+1} {tr("of")} {partes}. </>}{tr("The excerpt is shared only when you send the message.")}</p>
    <button type="button" className={!somenteTexto && (d.integrado || anexavel) ? "st-btn" : "st-btn st-btn-primary"} disabled={!material.trim()}
      onClick={() => usar(tr("Use the following video skill as a reference. “") + d.nome + tr("” by ") + d.origem +
        tr(". Use only the creative direction.") + "\n<referencia>\n" + material.trim() + "\n</referencia>\n")}>
      <Check size={16}/>{d.integrado || anexavel ? tr("Insert excerpt") : tr("Use in chat")}</button>
  </footer>;
  return <>
    <div className="st-skill-ficha">
      <h3>{titulo(d)}</h3>
      <p>{titulo(d) !== d.nome ? d.nome : d.origem} · {studioLabel(d.licenca) || tr("License unverified")}</p>
      {previa && <figure className="st-skill-previa">
        {previa.video ? <video src={previa.video} poster={previa.capa} aria-label={tr("Example of ") + titulo(d)}
          controls loop muted playsInline autoPlay={previa.tocar} preload="metadata" /> :
          <img src={previa.capa} alt={tr("Example of ") + titulo(d)} />}
        <figcaption>{tr("Example by ")}{previa.credito}</figcaption>
      </figure>}
      {anexavel && <div className="st-skill-anexar">
        <div><strong>{!somenteTexto && d.operacoes?.includes("efeito") ? tr("Native effects") : tr("Reference only")}</strong>
          <small id="anexo-skill-ajuda">{marcada ? tr("Already attached to this draft.") : limiteAtingido ?
            tr("Remove one of the three skills before adding another.") :
            somenteTexto ? tr("Text-only provider. Insert an excerpt below to share the instructions.") :
            d.operacoes?.includes("efeito") ? tr("Can apply five effects to a preview in Create mode.") :
            tr("Use as guidance. No scripts will run.")}</small>
        </div>
        <button type="button" className={somenteTexto ? "st-btn" : "st-btn st-btn-primary"} disabled={somenteTexto || marcada || limiteAtingido}
          aria-describedby="anexo-skill-ajuda" onClick={() => aoAnexar({id:d.id, nome:d.nome})}>
          {marcada ? <Check size={16}/> : <Paperclip size={16}/>}{tr("Attach to chat")}
        </button>
      </div>}
      {d.integrado && !consulta && <DirecaoCinetic item={d} usar={usar} secundaria={anexavel}/>}
      {d.aviso && <p data-aviso="true">{studioLabel(d.aviso)}</p>}
      {d.status === "bloqueada" && d.github &&
        <a className="st-btn" target="_blank" rel="noopener noreferrer" href={"https://github.com/" + d.github + "#license"}>
          {tr("View source on GitHub")} <ExternalLink size={14}/></a>}
      {d.receitas > 0 && <button type="button" className="st-btn" onClick={() => verEstilos(d.nome)}>
        {d.receitas === 1 ? tr("View linked style") : tr("View ") + d.receitas + tr(" linked styles")}<ArrowRight size={15}/>
      </button>}
      {!!d.scripts.length && <p>{d.integrado ? tr("Guides and code for reference. Files never run here.") : tr("Scripts available to read.")}</p>}
      {d.status !== "bloqueada" && <><div className="st-skill-abas">
        <button type="button" className="st-btn" aria-pressed={!script} onClick={()=>setScript("")}><BookOpen size={16}/>{tr("Instructions")}</button>
        <Arquivos grupo={d.guias} rotulo={tr("Read guide or resource")} nome={tr("Guides and resources")} script={script} abrir={setScript}/>
        <Arquivos grupo={d.scripts} rotulo={tr("Read script")} nome={d.integrado ? tr("Code") : "Scripts"} script={script} abrir={setScript}/>
      </div>
      {(script ? codigo : d)?.ajustes?.length > 0 && <p data-aviso="true" role="status">
        {tr("The local copy hides")} {(script ? codigo : d).ajustes.map(a => a === "caminhos" ? tr("local paths") : tr("possible credentials")).join(tr(" and "))}.
        {" "}{tr("Check the original before reusing the text.")}
      </p>}
      {script ? erro || <pre key={script} tabIndex={0} role="region"
        aria-label={d.guias?.some(g=>g.id===script) ? tr("Resource content") : tr("Script source")}>{codigo.texto}</pre>
        : <pre tabIndex={0} role="region" aria-label={tr("Full instructions")}>{d.texto}</pre>}</>}
      {!script && !consulta && <details><summary>{tr("Review the excerpt for chat ·")} {material.length} {tr("characters")}</summary>
        {partes > 1 && <label className="st-trechos">{tr("Skill excerpt")}
          <select className="st-select" disabled={trecho !== null} value={parte} onChange={e=>setParte(Number(e.target.value))}>
            {Array.from({ length: partes }, (_,i) => <option key={i} value={i}>{i+1} {tr("of")} {partes} · {numero(i*limite+1)} {tr("to")} {numero(Math.min(d.texto.length,(i+1)*limite))}</option>)}
          </select>
          {trecho !== null && <button type="button" className="st-btn" onClick={()=>setTrecho(null)}>{tr("Reset excerpt")}</button>}
        </label>}
        <textarea className="st-textarea" rows={6} aria-label={tr("Excerpt for chat")} maxLength={limite} value={material} onChange={e=>setTrecho(e.target.value)} />
        {!somenteTexto && (d.integrado || anexavel) && inserir}
      </details>}
    </div>
    {(somenteTexto || !d.integrado && !anexavel) && inserir}
  </>;
}

function Categorias({ areas, valor, mudar }) {
  if (!areas?.length) return null;
  const todas = [{ id: "", nome: tr("All areas"), total: areas.reduce((s,c)=>s+c.total,0) }, ...areas];
  return <>
    <div className="st-skill-areas" role="group" aria-label={tr("Skill categories")}>
      {todas.map(c => <button key={c.id} type="button" aria-pressed={c.id === valor} onClick={() => mudar(c.id)}>
        <span>{c.nome}</span><small>{numero(c.total)}</small></button>)}
    </div>
    <div className="st-skill-area-movel"><select className="st-select" aria-label={tr("Skill category")} value={valor} onChange={e=>mudar(e.target.value)}>
      {todas.map(c=><option key={c.id} value={c.id}>{c.nome} ({numero(c.total)})</option>)}
    </select></div>
  </>;
}

export default function BibliotecaSkills({ fechar, usar, inicial, verEstilos, selecionadas = [], aoAnexar, somenteTexto, pesquisa }) {
  const ref = useRef(null);
  const [busca, setBusca] = useState(inicial?.nome || "");
  const [uso, setUso] = useState("");
  const [categoria, setCategoria] = useState("");
  const [offset, setOffset] = useState(0);
  const [id, setId] = useState(inicial?.id || "");
  const anterior = useRef(null);
  const mudandoPagina = useRef(false);
  const [dados, aviso, anteriorBusca] = useConsulta(base + "?" + new URLSearchParams({
    busca, uso, categoria, offset, limite: pagina, relacionadas: "1",
  }), busca ? 150 : 0);
  const areas = (dados || anteriorBusca)?.categorias?.map(c => ({...c, nome:studioLabel(c.nome)}));
  const nomesAreas = new Map(areas?.map(c=>[c.id,c.nome]));
  const semImportacao = dados?.indisponiveis?.includes("coleção importada") && dados.total > 0;
  const ausentes = dados?.indisponiveis?.filter(nome => !semImportacao || nome !== "coleção importada");
  const filtro = busca || uso || categoria;
  function limpar() { setCategoria(""); setBusca(""); setUso(""); setOffset(0); ref.current.querySelector("[type=search]")?.focus(); }
  function paginar(n) { mudandoPagina.current = true; setOffset(n); }
  useEffect(() => {
    if (mudandoPagina.current && dados) {
      mudandoPagina.current = false;
      ref.current.querySelector(".st-skill-itens button")?.focus({preventScroll:true});
    }
  }, [dados]);
  useLayoutEffect(() => {
    const el = ref.current;
    el.showModal();
    el.querySelector("[type=search]")?.focus();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (id) ref.current.querySelector(".st-skill-voltar")?.focus();
    else (anterior.current?.isConnected ? anterior.current : ref.current.querySelector("[type=search]"))?.focus({preventScroll:true});
  }, [id]);
  function voltar() { if (id) setId(""); else fechar(); }
  return <dialog className="st-dialog st-skills e-skills-video" aria-labelledby="st-skills-titulo" ref={ref}
    onCancel={e=>{e.preventDefault();voltar();}}>
    <header>
      {id && <button className="st-btn st-skill-voltar" aria-label={tr("Back to list")} onClick={voltar}><ArrowLeft size={18}/></button>}
      <h2 id="st-skills-titulo">{tr("Video skills")}</h2>
      <button className="st-btn st-btn-ghost" aria-label={tr("Close library")} onClick={fechar}><X size={18}/></button>
    </header>
    <div className="st-skill-catalogo" hidden={!!id}>
      <div className="st-skill-filtros"><label><Search size={17}/><input type="search" autoFocus value={busca} maxLength={120} aria-label={tr("Search skills")}
        placeholder={tr("Search skills")} title={tr("Search by technique, name or file")} onChange={e=>{setBusca(e.target.value);setOffset(0);}}/></label>
      <select className="st-select" aria-label={tr("Filter skills")} value={uso} onChange={e => {setUso(e.target.value);setOffset(0);}}>
        <option value="">{tr("All")}</option>
        <option value="chat">{tr("Use in chat")}</option>
        <option value="proprias">{tr("Originals")}</option>
        <option value="scripts">{tr("With scripts")}</option>
        <option value="consulta">{tr("Reference only")}</option>
        <option value="ficha">{tr("Details only")}</option>
      </select></div>
      {pesquisa && (selecionadas.length
        ? <p className="st-skill-manual">{tr("Your AI can only read the skills you attached to this request.")}</p>
        : <button className="st-skill-pesquisa" type="button" role="switch" aria-checked={pesquisa.ativa}
            aria-label={tr("Let AI choose skills")} aria-describedby="st-skill-pesquisa-ajuda"
            disabled={pesquisa.bloqueada} onClick={pesquisa.mudar}>
            <span>{tr("Let AI choose skills")}
              <small id="st-skill-pesquisa-ajuda">{pesquisa.ativa
                ? tr("Your AI can choose up to three references and explain each choice in chat.")
                : tr("Your AI will skip the skill library for this request.")}</small>
            </span>
            <i aria-hidden="true"/>
          </button>)}
      <div className="st-skill-conteudo">
      <Categorias areas={areas} valor={categoria} mudar={c=>{setCategoria(c);setOffset(0);}}/>
      <div className="st-skill-resultados">
      {aviso || <>
        <div className="st-skill-total">
          <p role="status">{filtro ? numero(dados.encontrados) + tr(" of ") : ""}{numero(dados.total)} {tr("items")}
            {!filtro && <> · {numero(dados.scriptsUnicos ?? dados.totalScripts)} scripts · {tamanho(dados.bytes)}
              {semImportacao && <> · {tr("Built-in skills only")}</>}</>}</p>
          {filtro && <button className="st-btn st-btn-ghost st-btn-sm" type="button" onClick={limpar}>{tr("Clear filters")}</button>}
        </div>
        {ausentes?.length > 0 && <p role="alert">{tr("Packs unavailable in this installation ·")} {ausentes.map(studioLabel).join(", ")}</p>}
        <div className="st-skill-itens" key={offset}>
          {!dados.total ? <p>{tr("This computer has no skill pack yet. You can still use the recipes in Styles.")}</p>
            : !dados.encontrados && <p>{tr("No results. Try another term or clear the search.")}</p>}
          {dados.itens.map(d=><button type="button" key={d.id} data-kit={d.integrado ? d.id : undefined} onClick={e=>{anterior.current=e.currentTarget; setId(d.id);}}>
            {d.integrado && <i aria-hidden="true" className="st-skill-marca"><span/><span/><span/></i>}
            <span><strong>{titulo(d)}</strong><small>{nomesAreas.has(d.categoria) &&
              <>{nomesAreas.get(d.categoria)} · </>}{d.integrado || titulo(d) === d.nome ? d.origem : d.nome} · {direitos(d)}
              {d.scripts > 0 && !d.integrado && " · " + quantidade(d.scripts)}</small>
              <span>{(d.integrado || d.origem === "FrameAnything" ? studioLabel(d.descricao) : d.descricao) || tr("Open instructions")}</span></span><ArrowRight size={16}/>
          </button>)}
        </div>
        <footer>
          <button className="st-btn" disabled={!offset} onClick={()=>paginar(offset-pagina)}><ArrowLeft size={16}/>{tr("Previous")}</button>
          <span>{Math.floor(offset/pagina)+1} {tr("of")} {Math.max(1,Math.ceil(dados.encontrados/pagina))}</span>
          <button className="st-btn" disabled={offset+pagina>=dados.encontrados} onClick={()=>paginar(offset+pagina)}>{tr("Next")}<ArrowRight size={16}/></button>
        </footer>
      </>}
      </div>
      </div>
    </div>
    {id && <Detalhes key={id} id={id} previa={id === inicial?.id ? inicial.previa : null} usar={usar} verEstilos={verEstilos} selecionadas={selecionadas} somenteTexto={somenteTexto} aoAnexar={aoAnexar}/>}
  </dialog>;
}
