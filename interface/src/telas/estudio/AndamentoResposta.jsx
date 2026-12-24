import { useEffect, useState } from "react";
import { Clock3, Square, WifiOff } from "lucide-react";
import { tr } from "../../i18n/locale.js";
import { activityLabel } from "../../i18n/display.js";
import { tempoDaResposta } from "../../studio/conversaEstado.js";

function titulo(estado, etapa, autor, acao) {
  if (estado === "offline") return tr("Reconnecting to the studio…");
  if (estado === "demora") return tr("No recent updates");
  if (estado === "espera") return tr("Waiting for an update");
  if (etapa === "reconectando") return tr("Reconnecting to the AI…");
  if (acao) return activityLabel(acao.rotulo);
  if (etapa === "texto") return tr("Receiving reply");
  if (etapa === "preparando") return tr("Preparing an action");
  if (etapa === "processando") return tr("Processing the request");
  return etapa ? tr("Waiting for {0}", autor) : tr("Sending request");
}

export default function AndamentoResposta({ mensagem, autor, desde, conectado, ocupado, parar, salvo }) {
  const [agora, atualizar] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => atualizar(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const { progresso, atividades } = mensagem;
  const { estado, total, semSinal } = tempoDaResposta(desde, progresso?.quando, agora, conectado);
  const pendente = atividades.find(a => a.ok == null && !a.erro);
  const ultima = atividades.findLast(a => a.ok === true && !a.erro && !a.pendente);
  const tituloAtual = titulo(estado, progresso?.etapa, autor, pendente);
  const detalhe = ultima && activityLabel(ultima.resumo || ultima.rotulo);
  const espera = estado === "espera" || estado === "demora";
  return <section className="st-andamento" data-estado={estado} aria-label={tr("Request status")}>
    <div className="st-andamento-info">
      <div className="st-andamento-titulo" role="status">
        {estado === "offline" ? <WifiOff size={15} aria-hidden="true"/> : <i aria-hidden="true"/>}
        <strong>{tituloAtual}</strong>
      </div>
      <div className="st-andamento-tempos" aria-live="off">
        <span><Clock3 size={13} aria-hidden="true"/>{tr("Elapsed {0}", total)}</span>
        {progresso && <span>{tr("Last update {0} ago", semSinal)}</span>}
      </div>
      {detalhe && <p>{tr("Last completed step")} · <b>{detalhe}</b></p>}
      {salvo && <p className="st-andamento-salvo">{tr("Draft saved. You can resume it after stopping.")}</p>}
      {espera && <p className="st-andamento-aviso" role="status">{estado === "demora"
        ? tr("The request is still open. You can use other screens or stop here. Nothing will be resent automatically.")
        : tr("You can keep working in the studio while you wait.")}</p>}
    </div>
    <button type="button" className="st-btn st-btn-sm" onClick={parar} disabled={ocupado || !conectado}>
      <Square size={11} fill="currentColor" aria-hidden="true"/>{tr("Stop request")}
    </button>
  </section>;
}
