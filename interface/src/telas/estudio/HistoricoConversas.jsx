import { tr, regional } from "../../i18n/locale.js";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, Ellipsis, MessageSquare, PanelLeftClose, Pencil, Pin, PinOff, Search, SquarePen, X } from "lucide-react";

const normalizar = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase(regional()).trim();
const mes = () => new Intl.DateTimeFormat(regional(), { month: "long", year: "numeric" });
const dataHora = () => new Intl.DateTimeFormat(regional(), { dateStyle: "short", timeStyle: "short" });
const dia = data => Date.UTC(data.getFullYear(), data.getMonth(), data.getDate()) / 86400000;

function agrupar(conversas, consulta, hoje) {
  const busca = normalizar(consulta);
  const grupos = new Map();
  for (const c of conversas.filter(c => normalizar(c.titulo).includes(busca))
    .sort((a,b) => Number(b.fixada) - Number(a.fixada) || Date.parse(b.quando) - Date.parse(a.quando))) {
    const data = new Date(c.quando);
    const dias = hoje - dia(data);
    const grupo = c.fixada ? tr("Pinned") : dias <= 0 ? tr("Today") : dias === 1 ? tr("Yesterday") :
      dias < 7 ? tr("Last 7 days") : Number.isFinite(dias) ? mes().format(data) : tr("Earlier");
    if (!grupos.has(grupo)) grupos.set(grupo, []);
    grupos.get(grupo).push(c);
  }
  return Array.from(grupos);
}

function LinhaConversa({ item, atual, pendente, bloqueado, aoAbrir, editar }) {
  const [modo, exibir] = useState("");
  const campo = useRef(null);
  const opcoes = useRef(null);
  const nome = item.titulo;
  const data = new Date(item.quando);
  const descricao = Number.isNaN(data.valueOf()) ? nome : nome + " · " + dataHora().format(data);
  const Icone = item.fixada ? Pin : MessageSquare;
  const Alfinete = item.fixada ? PinOff : Pin;
  useLayoutEffect(() => {
    if (modo === "nome") campo.current?.select();
  }, [modo]);
  function fechar() {
    exibir("");
    requestAnimationFrame(() => opcoes.current?.focus({ preventScroll: true }));
  }
  async function salvar(evento) {
    evento.preventDefault();
    const titulo = campo.current.value.trim();
    if (!titulo) { campo.current.focus(); return; }
    if (titulo === nome || await editar(item.id, { titulo })) fechar();
  }
  return <li className="st-hist-linha" data-atual={atual} data-aberta={!!modo}
    onBlur={e => {
      if (modo === "opcoes" && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) exibir("");
    }}
    onKeyDown={e => {
      if (modo && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fechar(); }
    }}>
    {modo === "nome" ?
      <form className="st-hist-renomear" onSubmit={salvar}>
        <input className="st-input" type="text" ref={campo} autoComplete="off" aria-label={tr("Chat title")}
          defaultValue={nome} required pattern=".*\S.*" maxLength={90} />
        <button type="submit" aria-label={tr("Save title")} title={tr("Save title")} disabled={bloqueado}><Check size={16}/></button>
        <button type="button" aria-label={tr("Cancel renaming")} title={tr("Cancel")} onClick={fechar}><X size={15}/></button>
      </form> :
      <>
        <div className="st-hist-entrada">
          <button type="button" className="st-hist-abrir" title={descricao} aria-label={nome}
            aria-current={atual ? "page" : undefined} disabled={bloqueado && !atual}
            onClick={() => aoAbrir(item.id)}>
            <Icone size={15} aria-hidden="true"/>
            <span>{pendente && <em>{tr("Draft ·")} </em>}{nome}</span>
          </button>
          <button ref={opcoes} type="button" className="st-hist-mais" title={tr("Chat options")}
            aria-label={tr("Options for ") + nome} aria-expanded={modo === "opcoes"}
            onClick={() => exibir(modo ? "" : "opcoes")}><Ellipsis size={17}/></button>
        </div>
        {modo === "opcoes" && <div className="st-hist-acoes">
          <button type="button" onClick={() => exibir("nome")} disabled={bloqueado}>
            <Pencil size={14} aria-hidden="true"/>{tr("Rename")}</button>
          <button type="button" disabled={bloqueado} onClick={async () => {
            if (await editar(item.id, { fixada: !item.fixada })) fechar();
          }}><Alfinete size={14} aria-hidden="true"/>{item.fixada ? tr("Unpin") : tr("Pin")}</button>
        </div>}
      </>}
  </li>;
}

export default function HistoricoConversas({ chat, fechar, flutuante, trocar, bloqueado, impedimento }) {
  const { estado, editar, rascunhos, pronto, erro } = chat;
  const [consulta, buscar] = useState("");
  const painel = useRef(null);
  const busca = useRef(null);
  const [hoje, definirDia] = useState(() => dia(new Date()));
  const grupos = useMemo(() => agrupar(estado.conversas, consulta, hoje), [estado.conversas, consulta, hoje, regional()]);
  useEffect(() => {
    const atualizar = () => definirDia(dia(new Date()));
    window.addEventListener("focus", atualizar);
    const amanha = new Date();
    amanha.setHours(24, 0, 0, 0);
    const timer = setTimeout(atualizar, Math.max(1, amanha.getTime() - Date.now()));
    return () => { window.removeEventListener("focus", atualizar); clearTimeout(timer); };
  }, [hoje]);
  useLayoutEffect(() => {
    const el = painel.current;
    if (!flutuante) return;
    el.showModal();
    return () => el.close();
  }, [flutuante]);
  useEffect(() => {
    painel.current.querySelector("[aria-current=page]")?.scrollIntoView({ block: "nearest" });
  }, [estado.conversaId, flutuante]);
  async function abrir(id) {
    if (id === estado.conversaId) {
      if (flutuante) fechar();
      chat.caixa.current?.focus({ preventScroll: true });
      return;
    }
    if (await trocar(id)) {
      buscar("");
      if (flutuante) fechar();
    }
  }
  const Painel = flutuante ? "dialog" : "aside";
  const nomeFechar = flutuante ? tr("Close history") : tr("Collapse history");
  return <Painel ref={painel} id="st-historico" aria-label={tr("Chat history")}
    className="st-historico" onCancel={flutuante ? e => { e.preventDefault(); fechar(); } : undefined}
    onClick={flutuante ? e => {
      if (e.target === e.currentTarget && e.clientX >= e.currentTarget.getBoundingClientRect().right) fechar();
    } : undefined}>
    <header>
      <h2>{tr("Chats")}</h2>
      <button type="button" className="st-hist-icone" aria-label={nomeFechar} title={nomeFechar} onClick={fechar}>
        {flutuante ? <X size={18}/> : <PanelLeftClose size={17}/>}
      </button>
    </header>
    <button type="button" className="st-btn st-hist-nova" disabled={bloqueado} onClick={() => abrir(null)}>
      <SquarePen size={16} aria-hidden="true"/>{tr("New chat")}
    </button>
    <div className="st-hist-busca">
      <Search size={15} aria-hidden="true"/>
      <input ref={busca} type="search" aria-label={tr("Search chats")} placeholder={tr("Search chats")}
        value={consulta} onChange={e => buscar(e.target.value)} autoComplete="off" spellCheck={false}
        onKeyDown={e => {
          if (e.key === "Escape" && consulta) { e.preventDefault(); e.stopPropagation(); buscar(""); }
        }}/>
      {!!consulta && <button type="button" className="st-hist-icone" aria-label={tr("Clear search")} onClick={() => {
        buscar(""); busca.current.focus();
      }}><X size={15}/></button>}
    </div>
    {impedimento && <p role="status" className="st-hist-recado">{impedimento}</p>}
    {flutuante && erro && <p role="alert" className="st-hist-recado">{erro}</p>}
    <div className="st-hist-lista">
      {grupos.map(([grupo, itens]) => <section key={grupo}>
        <h3>{grupo}</h3>
        <ul>{itens.map(c => <LinhaConversa item={c} key={c.id} atual={c.id === estado.conversaId}
          pendente={c.id !== estado.conversaId && c.titulo !== "Rascunho" &&
            !!(rascunhos[c.id]?.texto.trim() || rascunhos[c.id]?.anexos.length || rascunhos[c.id]?.skills?.length)}
          bloqueado={bloqueado} aoAbrir={abrir} editar={editar}/>)}</ul>
      </section>)}
      {!grupos.length && <p role="status" className="st-hist-recado">
        {consulta ? tr("No matching chats.") : pronto ? tr("Your chats appear here after your first message.") : tr("Loading chats…")}
      </p>}
    </div>
  </Painel>;
}
