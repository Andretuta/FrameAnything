import { tr } from "../../i18n/locale.js";
import { useRef } from "react";
import {
  BookOpen, CheckCircle2, CircleDashed, Film, Grid, LayoutGrid, Play, Plus, Search, ShieldAlert,
  SlidersHorizontal, Table2, Video, Wrench, X,
} from "lucide-react";
import SeloSimulado from "./SeloSimulado.jsx";
import { abrirGravacao } from "../../studio/gravacao.js";
import "../../estilo/campanhas.css";

export function CabecalhoCampanha({ campanha, ids, referencias, contato, simular, simulando, bloqueados,
  tema, mudarTema, gerar, corrigir, prova, ocupado }) {
  const acoes = useRef(null);
  const [titulo, ...lote] = campanha.nome.split(" · ");
  return <>
    <header className="st-header st-lote-cabecalho">
      <div className="st-header-copy">
        <h1 className="st-title">{titulo}</h1>
        <p className="st-subtitle">{lote.length > 0 && <>{lote.join(" · ")} · </>}{campanha.objetivo}</p>
      </div>
      <div className="st-actions">
        <button type="button" className="st-btn st-btn-ghost st-lote-doc" aria-label={tr("References and five levels")}
          title={tr("References and five levels")} onClick={referencias}><BookOpen size={16} /><span>{tr("References")}</span></button>
        <button type="button" className="st-btn st-btn-ghost st-lote-doc" aria-label={tr("Contact sheet")}
          title={tr("Contact sheet")} onClick={contato}><Grid size={16} /><span>{tr("Contact sheet")}</span></button>
        <button type="button" className="st-btn" onClick={simular} disabled={simulando}
          title={tr("Simulate the queue without creating files")}>
          <Play size={15} />{simulando ? tr("Simulating batch…") : tr("Simulate queue")}
        </button>
        <button type="button" className="st-btn" onClick={() => acoes.current.showModal()}>
          <SlidersHorizontal size={16} />{tr("Batch actions")}
        </button>
        <button type="button" className="st-btn st-btn-primary" disabled={simulando}
          onClick={()=>abrirGravacao(ids)}><Film size={16}/>{ids.length?tr("Export MP4"):tr("Exports")}</button>
      </div>
    </header>
    <dialog ref={acoes} className="st-dialog st-lote-dialogo" aria-labelledby="st-lote-titulo">
      <div className="st-dialog-head">
        <h2 className="st-dialog-title" id="st-lote-titulo">{tr("Batch actions")}</h2>
        <button type="button" className="st-btn st-btn-sm st-btn-ghost" onClick={() => acoes.current.close()} aria-label={tr("Close")}><X size={18} /></button>
      </div>
      <div className="st-dialog-body">
        <form onSubmit={e => { e.preventDefault(); if (tema.trim() && !ocupado) { acoes.current.close(); gerar(); } }}>
          <label className="st-field"><span className="st-field-label">{tr("Topic for an Andromeda batch")}</span>
            <input type="text" className="st-input" value={tema} onChange={e => mudarTema(e.target.value)} placeholder={tr("Campaign topic")} />
          </label>
          <button type="submit" className="st-btn st-btn-primary" disabled={!tema.trim() || ocupado}><Plus size={16} />{tr("Generate 5 Andromeda angles")}</button>
          <p>{tr("Add five cuts and keep the current ones.")}</p>
        </form>
        <div className="st-lote-outras">
          <button type="button" className="st-btn" onClick={() => { acoes.current.close(); prova(); }} disabled={ocupado}>
            <Video size={16} />{tr("Add evidence to batch")}</button>
          <button type="button" className="st-btn" onClick={() => { acoes.current.close(); corrigir(); }} disabled={!bloqueados || ocupado}>
            <Wrench size={16} />{tr("Fix issues (")}{bloqueados})</button>
        </div>
        <p><SeloSimulado /> {tr("Simulate 9:16 (1080 × 1920) and 4:5 (1080 × 1350) at −14 LUFS. This won’t create files.")}</p>
      </div>
    </dialog>
  </>;
}

export function FiltrosCampanha({ metricas, filtro, filtrar, busca, buscar, modo, exibir }) {
  const filtros = [
    ["todos", tr("All"), metricas.total, Film, tr("Cuts in this batch"), "kpi-total"],
    ["liberado", tr("Ready"), metricas.passing, CheckCircle2, tr("Passed all four checks")],
    ["rascunho", tr("Drafts"), metricas.drafts, CircleDashed, tr("Draft cuts")],
    ["bloqueado", tr("Blocked"), metricas.blocked, ShieldAlert, tr("Cuts with issues")],
    ["pronto", tr("Simulated"), metricas.ready, Play, tr("Completed simulations without output files"), "kpi-ready"],
  ];
  return <div className="st-lote-barra">
    <div className="st-lote-estados" role="group" aria-label={tr("Campaign summary and status filter")}>
      {filtros.map(([id, nome, total, Icone, descricao, teste]) =>
        <button key={id} type="button" aria-pressed={filtro === id} onClick={() => filtrar(id)}
          data-filtro={id} title={descricao}><Icone size={15} />{nome} <span data-testid={teste}>{total}</span></button>)}
    </div>
    <div className="st-lote-opcoes">
      <label className="st-lote-busca">
        <Search size={16} />
        <input type="search" placeholder={tr("Search cuts")} aria-label={tr("Filter variations")} value={busca} onChange={e => buscar(e.target.value)} />
      </label>
      <div className="st-segmented" role="group" aria-label={tr("View mode")}>
        <button type="button" title={tr("Grid")} aria-label={tr("Grid")} aria-pressed={modo === "grade"} onClick={() => exibir("grade")}>
          <LayoutGrid size={16} /></button>
        <button type="button" title={tr("Table")} aria-label={tr("Table")} aria-pressed={modo === "tabela"} onClick={() => exibir("tabela")}>
          <Table2 size={16} /></button>
      </div>
    </div>
  </div>;
}
