import { tr } from "../../i18n/locale.js";
import { useEffect, useId, useRef } from "react";

export default function ConfirmarRemocao({ tipo, nome, cancelar, confirmar }) {
  const dialogo = useRef(null);
  const titulo = useId();
  useEffect(() => {
    const d = dialogo.current;
    d.showModal();
    return () => d.close();
  }, []);
  return <dialog ref={dialogo} className="st-dialog st-conv-dialogo" aria-labelledby={titulo} onCancel={cancelar}>
    <h2 id={titulo}>{tr("Remove")} {tipo}?</h2>
    <p>“{nome}{tr("” will be removed from the studio. You can’t undo this action.")}</p>
    <div className="st-actions">
      <button type="button" className="st-btn" onClick={cancelar}>{tr("Cancel")}</button>
      <button type="button" className="st-btn st-btn-primary" onClick={confirmar}>{tr("Remove")} {tipo}</button>
    </div>
  </dialog>;
}
