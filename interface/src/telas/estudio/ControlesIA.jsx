import { tr } from "../../i18n/locale.js";
import { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, Check, CheckCircle2, LoaderCircle, X } from "lucide-react";
import { lerBinarios } from "./studioApi.js";

export function Aviso({ erro, aviso, repetir, dispensar }) {
  if (!erro && !aviso) return null;
  return <div className="st-alert st-conta-aviso" role={erro ? "alert" : "status"}>
    {erro ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
    <span>{erro || aviso}</span>
    {erro && repetir && <button className="st-btn st-btn-sm" onClick={repetir}>{tr("Try again")}</button>}
    {erro && dispensar && <button className="st-btn st-btn-sm st-btn-ghost" aria-label={tr("Dismiss notice")} onClick={dispensar}><X size={15} /></button>}
  </div>;
}

export function Dialogo({ titulo, fechar, children, ocupado, confirmar, acao, erro, bloqueado, alternativa, cancelar = tr("Cancel") }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const modal = ref.current;
    modal.showModal();
    return () => modal.close();
  }, []);
  return <dialog ref={ref} className="st-dialog st-conta-dialogo" aria-labelledby={id}
    onCancel={e => { e.preventDefault(); if (!ocupado) fechar(); }}
    onClick={e => {
      if (e.target !== ref.current || ocupado) return;
      const r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) fechar();
    }}>
    <header className="st-dialog-head">
      <h2 id={id} className="st-dialog-title">{titulo}</h2>
      <button className="st-btn st-btn-sm st-btn-ghost" aria-label={tr("Close")} disabled={ocupado} onClick={fechar}><X size={16} /></button>
    </header>
    <div className="st-dialog-body">{children}<Aviso erro={erro} /></div>
    <footer className="st-dialog-foot">
      <button className="st-btn st-btn-ghost" disabled={ocupado} onClick={fechar}>{cancelar}</button>
      {alternativa}
      {confirmar && <button className="st-btn st-btn-primary" disabled={ocupado || bloqueado}
        onClick={confirmar}>{ocupado ? <><LoaderCircle size={15} className="st-girar" />{tr("Please wait…")}</> : acao}</button>}
    </footer>
  </dialog>;
}

const cores = () => ([["", tr("No color")], ["#ef4444", tr("Red")], ["#f59e0b", tr("Amber")], ["#a3e635", tr("Lime")],
  ["#34d399", tr("Green")], ["#3b82f6", tr("Blue")], ["#ad75ff", tr("Violet")], ["#e879f9", tr("Pink")], ["#f472b6", "Coral"]]);

export function CamposPerfil({ programa, campos, mudar, bloqueado }) {
  const id = useId();
  const [binarios, mostrar] = useState([]);
  const [falha, informar] = useState(false);
  const definir = novos => mudar({ ...campos, ...novos });
  async function consultar() {
    if (binarios.length) return;
    try { mostrar((await lerBinarios(programa.id)).binarios); informar(false); }
    catch { informar(true); }
  }
  return <div className="st-conta-campos">
    <label className="st-field"><span className="st-field-label">{tr("Display name")}</span>
      <input className="st-input" value={campos.nome} maxLength={42} placeholder={programa.nome}
        disabled={bloqueado} onChange={e => definir({ nome: e.target.value })} />
    </label>
    <div className="st-field" role="group" aria-label={tr("Identification color")}>
      <span className="st-field-label">{tr("Profile color")}</span>
      <div className="st-conta-cores">
        {cores().map(([cor, nome]) => <button key={nome} type="button" disabled={bloqueado} style={{ "--cor": cor || "transparent" }}
          title={nome} aria-label={nome} aria-pressed={campos.cor === cor} onClick={() => definir({ cor })}>
          {!cor ? <X size={12} /> : campos.cor === cor && <Check size={12} />}
        </button>)}
      </div>
    </div>
    {programa.id !== "grok" && <label className="st-field st-conta-instalacao">
      <span className="st-field-label">{tr("App on this computer")}</span>
      <input aria-label={tr("App path")} list={id} className="st-input st-mono" value={campos.binario}
        disabled={bloqueado} placeholder={programa.comando} spellCheck={false} autoComplete="off" onFocus={consultar}
        onChange={e => definir({ binario: e.target.value })} />
      <datalist id={id}>{binarios.map(c => <option key={c} value={c} />)}</datalist>
      <small>{falha ? tr("Couldn’t find installations. Try again or leave this field blank.") :
        tr("Leave blank to use the default app or select a detected installation.")}</small>
    </label>}
    <label className="st-conta-check">
      <input type="checkbox" checked={campos.uso} disabled={bloqueado} onChange={e => definir({ uso: e.target.checked })} />
      {tr("Show reply count in this conversation")}
    </label>
  </div>;
}
