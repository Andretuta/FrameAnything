import { tr } from "../../i18n/locale.js";
import { useState } from "react";
import { ChevronDown, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Aviso, Dialogo } from "./ControlesIA.jsx";

const chave = "estudio.provedores.uso";
function enderecoValido(texto) {
  try {
    const url = new URL(texto);
    const local = ["127.0.0.1", "[::1]", "localhost"].includes(url.hostname);
    if (url.username || url.password || url.search || url.hash ||
        !(url.protocol === "https:" || (local && url.protocol === "http:"))) return null;
    return url.href;
  } catch { return null; }
}
function ler() {
  try {
    const fontes = JSON.parse(localStorage.getItem(chave));
    return fontes.filter(f => typeof f.nome === "string" && enderecoValido(f.url));
  } catch { return []; }
}

function Fonte({ fonte, remover }) {
  const [resultado, informar] = useState("");
  const [lendo, ocupar] = useState(false);
  async function consultar() {
    ocupar(true);
    try {
      const r = await fetch(fonte.url, { credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(8000), headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error();
      const dados = await r.json();
      const uso = dados.usage ?? dados;
      const total = uso.total_requests ?? uso.used ?? uso.usado;
      if (!Number.isFinite(total)) throw new Error();
      const limite = uso.limit ?? uso.limite;
      informar(String(total) + (Number.isFinite(limite) ? tr(" of ") + limite : tr(" requests")));
    } catch { informar(tr("Couldn’t load usage. Check the address and browser permissions.")); }
    finally { ocupar(false); }
  }
  return <div className="st-conta-fonte"><span>{fonte.nome}</span><small>{resultado || new URL(fonte.url).hostname}</small>
    <button className="st-btn st-btn-sm st-btn-ghost" disabled={lendo} aria-label={tr("Check ") + fonte.nome} onClick={consultar}>
      <RefreshCw size={14} className={lendo ? "st-girar" : ""} /></button>
    <button className="st-btn st-btn-sm st-btn-ghost" aria-label={tr("Delete ") + fonte.nome} onClick={remover}><Trash2 size={14} /></button>
  </div>;
}

export default function UsoProvedores() {
  const [fontes, setFontes] = useState(ler);
  const [novo, definir] = useState(null);
  const [erro, setErro] = useState("");
  function salvar(proximas) {
    try {
      localStorage.setItem(chave, JSON.stringify(proximas));
      setFontes(proximas);
      definir(null);
      setErro("");
    } catch { setErro(tr("The browser blocked storage for this source.")); }
  }
  function incluir() {
    const url = enderecoValido(novo.url);
    if (!url) { setErro(tr("Use HTTPS or a local address without passwords, parameters or fragments.")); return; }
    if (fontes.some(f => f.url === url)) { setErro(tr("This source is already listed.")); return; }
    salvar([...fontes, { nome: novo.nome.trim() || new URL(url).hostname, url }]);
  }
  return <details className="st-conta-relatorios">
    <summary><ChevronDown size={15} />{tr("External usage reports")}{fontes.length > 0 && <span className="st-mono">{fontes.length}</span>}</summary>
    <p>{tr("Check a usage report from the service address. Checks are manual and send no credentials.")}</p>
    {fontes.map((f, i) => <Fonte key={f.url} fonte={f} remover={() => salvar(fontes.filter((_, j) => i !== j))} />)}
    <button className="st-btn st-btn-sm" onClick={() => { setErro(""); definir({ nome: "", url: "" }); }}>
      <Plus size={14} />{tr("Add report")}</button>
    {!novo && <Aviso erro={erro} />}
    {novo && <Dialogo titulo={tr("Add usage report")} fechar={() => { definir(null); setErro(""); }}
      erro={erro} confirmar={incluir} bloqueado={!novo.url.trim()} acao={tr("Add")}>
      <label className="st-field"><span className="st-field-label">{tr("Service name")}</span>
        <input className="st-input" value={novo.nome} maxLength={45} onChange={e => definir({ ...novo, nome: e.target.value })} />
      </label>
      <label className="st-field"><span className="st-field-label">{tr("Report URL")}</span>
        <input type="url" className="st-input" value={novo.url} autoComplete="off" onChange={e => definir({ ...novo, url: e.target.value })} />
      </label>
      <p>{tr("Use an HTTPS or local URL that allows browser requests without a password. The report must include the fields")}
        <code> used</code> {tr("and")} <code>limit</code> {tr("or")} <code>usage.total_requests</code> {tr("as JSON.")}</p>
    </Dialogo>}
  </details>;
}
