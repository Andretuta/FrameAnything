import { tr, regional, locale } from "../../i18n/locale.js";
import { useEffect, useState } from "react";
import { ArrowLeft, Check, Cpu, FileText, Globe2, Plug, RotateCcw, SlidersHorizontal } from "lucide-react";
import { LanguagePreferences } from "./Language.jsx";
import UpdatePanel from "./UpdatePanel.jsx";
import { useProvedores } from "./useProvedores.js";
import { Aviso } from "./ControlesIA.jsx";
import PainelProvedores from "./PainelProvedores.jsx";
import MotoresOpcionais from "./MotoresOpcionais.jsx";
import AjustesStudio from "./AjustesStudio.jsx";
import { ProvedoresMidia } from "./ContaMidia.jsx";

const secoes = () => ([
  { id: "contas", nome: tr("Providers"), Icone: Plug, rota: "/configuracoes" },
  { id: "instrucoes", nome: tr("AI instructions"), Icone: FileText, rota: "/configuracoes/instrucoes" },
  { id: "estudio", nome: tr("Studio and queue"), Icone: SlidersHorizontal, rota: "/ajustes" },
  { id: "app", nome: tr("Language and updates"), Icone: Globe2, rota: "/configuracoes/aplicativo" },
  { id: "motores", nome: tr("Engines"), Icone: Cpu, rota: "/configuracoes/motores" },
]);

function IndiceDeSkills() {
  const idioma = locale();
  const [indice, carregar] = useState(null);
  const [tentativa, repetir] = useState(0);
  useEffect(() => {
    const ac = new AbortController();
    fetch("/api/studio/skills/sistema/indice?idioma=" + idioma, { signal: ac.signal }).then(r => {
      if (!r.ok) throw Error();
      return r.json();
    }).then(d => { if (!ac.signal.aborted) carregar(d); })
      .catch(() => { if (!ac.signal.aborted) carregar(false); });
    return () => ac.abort();
  }, [tentativa, idioma]);
  if (indice === null) return <p role="status">{tr("Checking the skill index…")}</p>;
  if (indice === false) return <p role="alert">{tr("Couldn’t read the local skill index.")}{" "}
    <button className="st-btn st-btn-sm" onClick={()=>{carregar(null);repetir(t=>t+1);}}>{tr("Try again")}</button></p>;
  if (!indice.total) return <p>{tr("Your skill library is empty.")}</p>;
  const numero = n => n.toLocaleString(regional());
  return <section className="st-indice-prompt" aria-label={tr("System skills")}>
    <h3>{tr("Skills in system instructions")}</h3>
    <p>{numero(indice.total)} {tr("skills across")} {indice.categorias.length} {tr("areas. When automatic selection is on, an AI with tools receives this index alongside your instructions. It doesn’t count toward your 8,000 characters.")}</p>
    <p>{tr("Chat tools can retrieve")} {numero(indice.disponiveis)} {tr("skills on demand. Attaching skills limits the assistant to those references for the request.")}</p>
    <details><summary>{tr("Show automatically added text")}</summary>
      <pre tabIndex={0} role="region" aria-label={tr("Index sent to the assistant")}>{indice.texto}</pre>
    </details>
  </section>;
}

function Instrucoes() {
  const { dados, erro, aviso, bloqueado, salvar, atualizar } = useProvedores();
  const [rascunho, escrever] = useState(null);
  const original = (locale() === "en" && dados?.defaultEnglish) || dados?.config.instrucoes || "";
  const texto = rascunho ?? original;
  async function gravar(campos) {
    if (await salvar(campos)) escrever(null);
  }
  if (!dados) return erro ? <Aviso erro={erro} repetir={() => atualizar()} /> :
    <p role="status" className="st-subtitle">{tr("Loading instructions…")}</p>;
  return <section className="st-panel-box st-instrucoes">
    <div className="st-field-head">
      <label htmlFor="st-instrucoes"><strong>{tr("How the assistant should work")}</strong></label>
      <span className="st-mono">{texto.length} / 8000</span>
    </div>
    <p>{tr("Set the tone of scripts and editing rules for all accounts. Use")} <code>solicitar_briefing</code> {tr("to specify when the assistant should ask questions in chat.")}</p>
    <textarea id="st-instrucoes" aria-label={tr("AI instructions")} className="st-textarea" rows={15}
      maxLength={8000} value={texto} disabled={bloqueado} onChange={e => escrever(e.target.value)} />
    <div className="st-actions">
      <button className="st-btn st-btn-ghost" disabled={bloqueado}
        onClick={() => gravar({ restaurarInstrucoes: true })}><RotateCcw size={14} />{tr("Restore defaults")}</button>
      <button className="st-btn st-btn-primary" disabled={bloqueado || !texto.trim() || texto === original}
        onClick={() => gravar({ instrucoes: texto })}><Check size={15} />{tr("Save instructions")}</button>
    </div>
    <Aviso erro={erro} aviso={aviso} />
    <IndiceDeSkills/>
  </section>;
}

export default function ConexoesIA({ ir, caminho, query, voltar, abrirChat, movimento, replayTour }) {
  const destinoMidia = query.get("producao");
  const secao = caminho === "/configuracoes/motores" ? "motores" : caminho === "/configuracoes/aplicativo" ? "app" : caminho === "/configuracoes/instrucoes" ? "instrucoes" :
    ["/ajustes", "/fila"].includes(caminho) ? "estudio" : "contas";
  useEffect(() => {
    function fechar(e) {
      if (e.key !== "Escape" || e.defaultPrevented || e.target.matches("input, textarea, select") || e.target.closest(".st-conversa") ||
        document.querySelector("dialog:modal, :popover-open")) return;
      voltar();
    }
    document.addEventListener("keydown", fechar);
    return () => document.removeEventListener("keydown", fechar);
  }, [voltar]);
  return <div className="st-page st-config">
    <header className="st-header">
      <div className="st-header-copy">
        <h1 className="st-title">{tr("Settings")}</h1>
      </div>
      <button className="st-btn st-btn-sm" onClick={voltar} title={tr("Back to studio (Esc)")} aria-label={tr("Back to studio")}>
        <ArrowLeft size={15} /><span className="st-back-full">{tr("Back to studio")}</span>
        <span className="st-back-short">{tr("Back")}</span>
      </button>
    </header>
    <nav className="st-tabs" aria-label={tr("Studio settings")}>
      {secoes().map(({ id, nome, Icone, rota }) =>
        <a key={id} className="st-tab" href={"#" + rota} aria-current={secao === id ? "page" : undefined}>
          <Icone size={15} />{nome}
        </a>)}
    </nav>
    {secao === "contas" && <ProvedoresMidia destino={destinoMidia} />}
    {secao === "contas" && <PainelProvedores abrirChat={abrirChat} criar={query.has("adicionar")}
      limparPedido={() => ir("/configuracoes")} />}
    {secao === "instrucoes" && <Instrucoes />}
    {secao === "motores" && <MotoresOpcionais />}
    {secao === "estudio" && <AjustesStudio ir={ir} mov={movimento} />}
    {secao === "app" && <>
      <LanguagePreferences replayTour={replayTour} />
      <UpdatePanel />
    </>}
  </div>;
}
