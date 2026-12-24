import PrimeiroVideo from "./PrimeiroVideo.jsx";
import { tr, studioLabel } from "../../i18n/locale.js";
import { useCampanha } from "./useCampanha.js";
import { avisoAtivo, prepararSom, tocarAviso } from "../../studio/sonsEstudio.js";
import { familiaDaPrevia } from "./fontesDaPrevia.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { CabecalhoCampanha, FiltrosCampanha } from "./BarraCampanha.jsx";
import CartazRascunho from "./CartazRascunho.jsx";
import {
  CheckCircle2,
  Layers,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { PRODUCTION_LEVELS, REFERENCE_AUTOPSY } from "../../studio/engine.js";
import { duracao, textoCena, temDesenho } from "../../studio/montagem.js";
import { formatarTempo, quantidadeCenas } from "../../i18n/display.js";
import { CartazDesenho } from "./edicao/Desenho.jsx";
import CapaLocal from "./CapaLocal.jsx";
import {
  autoFixVariation,
  bulkApplyProof,
  bulkAutoFix,
  deleteVariation,
  generateAndromeda,
  navigateTransition,
} from "./studioApi.js";

const CLIP_GRADIENT = {
  P: "linear-gradient(165deg, #271a14 0%, #0e0c0d 100%)",
  M: "linear-gradient(165deg, #1b2434 0%, #0b0f15 100%)",
  B: "linear-gradient(165deg, #261b26 0%, #0d0d12 100%)",
  R: "linear-gradient(165deg, #162621 0%, #0a1010 100%)",
  H: "linear-gradient(165deg, #2c1e16 0%, #0d0d12 100%)",
  X: "linear-gradient(165deg, #20232b 0%, #0c0e12 100%)",
};

function BotaoEstilo({ v, ir }) {
  const m = v.montagemCompativel && v.montagem;
  return <button type="button" className="st-story-estilo" disabled={!!v.montagem && !m}
    aria-label={(m ? tr("Change style for ") : tr("Choose style for ")) + v.code}
    onClick={() => navigateTransition(ir, "/estilos?criativo=" + encodeURIComponent(v.id))}>
    <Layers size={14} /><span>{m ? m.nome + " · " + quantidadeCenas(m.cenas.length) :
      v.montagem ? tr("Incompatible version") : v.motionStyleName || tr("Choose style")}</span>
  </button>;
}

function captionDisplayColor(typo) {
  if (typo?.tiktokBox) return "#111111";
  if (!typo?.color || typo.color.toLowerCase() === "#111111" || typo.color.toLowerCase() === "#000000") {
    return "#ffffff";
  }
  return typo.color;
}

const STATUS_LABEL = () => ({
  pronto: tr("Simulation complete"),
  renderizando: tr("Simulating"),
  bloqueado: tr("Blocked by a check"),
  rascunho: tr("Draft"),
});

export default function AdStudioHome({ ir, movimento, revisaoLote }) {
  const [viewMode, setViewMode] = useState("grade");
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("todos");
  const [topicInput, setTopicInput] = useState("");
  const [selectedProofId, setSelectedProofId] = useState("");
  const [maskPhones, setMaskPhones] = useState(true);
  const [renderFeed, setRenderFeed] = useState("");
  const [rendering, setRendering] = useState(false);
  const [busy, setBusy] = useState(false);

  const exclusao = useRef(null);
  const [excluir, setExcluir] = useState(null);
  function confirmarExclusao(v) {
    setExcluir(v);
    exclusao.current.showModal();
  }
  async function remover() {
    if (!excluir || busy) return;
    setBusy(true);
    try {
      const res = await deleteVariation(excluir.id);
      if (res.state) setState(res.state);
    } catch (e) { setRenderFeed(e.message || tr("Couldn’t delete this cut.")); }
    finally { setBusy(false); exclusao.current?.close(); }
  }
  const contactDialogRef = useRef(null);
  const refDialogRef = useRef(null);
  const proofDialogRef = useRef(null);
  const simulacao = useRef(null);

  const { state, setState, loadError, loadState } = useCampanha(revisaoLote, (data, anterior) => {
    if (!anterior || topicInput === anterior.campaign?.nicho) setTopicInput(data.campaign.nicho);
    if (!data.proofRecordings.some(p => p.id === selectedProofId)) setSelectedProofId(data.proofRecordings[0]?.id || "");
  });
  useEffect(() => () => simulacao.current?.close(), []);

  const variations = state?.variations || [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return variations.filter(v => {
      if (filterStatus === "liberado" ? !v.qa?.canExport : filterStatus !== "todos" && v.status !== filterStatus) return false;
      if (!q) return true;
      return (
        v.code.toLowerCase().includes(q) ||
        v.nome.toLowerCase().includes(q) ||
        v.template.toLowerCase().includes(q) ||
        (v.motionStyleName || "").toLowerCase().includes(q) ||
        (v.montagemCompativel && [v.montagem.nome, v.montagem.formato].join(" ").toLowerCase().includes(q)) ||
        v.awareness.toLowerCase().includes(q) ||
        (v.hookPhrase1 || "").toLowerCase().includes(q)
      );
    });
  }, [variations, search, filterStatus]);

  const metrics = useMemo(() => {
    const total = variations.length;
    const ready = variations.filter(v => v.status === "pronto").length;
    const blocked = variations.filter(v => !v.qa?.canExport).length;
    const passing = total - blocked;
    const drafts = variations.filter(v => v.status === "rascunho").length;
    return { total, ready, blocked, passing, drafts };
  }, [variations]);

  const handleGenerateAndromeda = async () => {
    setBusy(true);
    try {
      const res = await generateAndromeda(topicInput);
      if (res.state) setState(res.state);
      setSearch("");
      setFilterStatus("todos");
      setRenderFeed(tr("Created five Andromeda angles for “{0}”.", topicInput));
    } catch (e) {
      setRenderFeed(e.message || tr("Couldn’t complete this operation."));
    } finally {
      setBusy(false);
    }
  };

  const corrigir = async id => {
    setBusy(true);
    try {
      const res = await autoFixVariation(id);
      if (res.state) setState(res.state);
      const item = res.state?.variations.find(v => v.id === id);
      setRenderFeed(item?.qa?.canExport ? tr("Applied fixes. Review the preview.") : tr("Review outstanding issues in the editor."));
    } catch (e) {
      setRenderFeed(e.message || tr("Couldn’t fix this cut. Try again."));
    } finally { setBusy(false); }
  };

  const handleBulkAutoFix = async () => {
    setBusy(true);
    try {
      const res = await bulkAutoFix();
      if (res.state) setState(res.state);
      const restantes = res.state.variations.filter(v => !v.qa.canExport).length;
      setRenderFeed(restantes ? tr("Variations still blocked · {0}", restantes) :
        tr("Batch review complete. Cinetic checks group recordings for phone numbers during export."));
    } catch (e) {
      setRenderFeed(e.message || tr("Couldn’t complete this operation."));
    } finally {
      setBusy(false);
    }
  };

  const handleApplyBulkProof = async () => {
    setBusy(true);
    try {
      const res = await bulkApplyProof(selectedProofId, maskPhones);
      if (res.state) setState(res.state);
      proofDialogRef.current?.close();
      setRenderFeed(tr("Sample evidence applied to the batch. No videos were analyzed."));
    } catch (e) {
      setRenderFeed(e.message || tr("Couldn’t complete this operation."));
    } finally {
      setBusy(false);
    }
  };

  const handleRenderQueue = () => {
    if (rendering) return;
    if (avisoAtivo()) prepararSom();
    setRendering(true);
    setRenderFeed(tr("Starting batch simulation…"));
    const es = new EventSource("/api/studio/render-stream");
    simulacao.current = es;

    es.addEventListener("progress", e => {
      const d = JSON.parse(e.data);
      setRenderFeed(tr("Simulation · {0} · {1} ({2}%)", d.code, d.stage, d.pct));
      setState(prev =>
        prev
          ? {
              ...prev,
              variations: prev.variations.map(v =>
                v.id === d.id ? { ...v, status: d.status, renderProgress: d.pct } : v
              ),
            }
          : prev
      );
    });

    es.addEventListener("skipped", e => {
      const d = JSON.parse(e.data);
      setRenderFeed(tr("Skipped {0} · {1}", d.code, d.reason));
    });

    es.addEventListener("done", e => {
      const d = JSON.parse(e.data);
      if (d.rendered > 0) tocarAviso();
      if (d.state) setState(d.state);
      setRenderFeed(
        d.rendered > 0
          ? tr("Simulation complete. {0} eligible for export. No files were created.", d.rendered)
          : tr("No cuts are ready. Fix issues to simulate the queue.")
      );
      setRendering(false);
      es.close();
    });

    es.onerror = () => {
      setRenderFeed(tr("Simulation interrupted. Try again."));
      setRendering(false);
      setState(prev => prev && ({ ...prev, variations: prev.variations.map(v =>
        v.status === "renderizando" ? { ...v, status: "rascunho", renderProgress: 0 } : v) }));
      es.close();
    };
  };

  if (loadError && !state) {
    return (
      <div className="st-page">
        <div className="st-panel-box" role="alert" style={{ alignItems: "flex-start" }}>
          <strong>{tr("Couldn’t load campaigns")}</strong>
          <p style={{ fontSize: 13, color: "var(--st-muted)" }}>{loadError}</p>
          <button type="button" className="st-btn st-btn-primary" onClick={loadState}>
            {tr("Try again")}
          </button>
        </div>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="st-page">
        <div className="st-panel-box">{tr("Loading campaigns…")}</div>
      </div>
    );
  }

  if (!loadError && state.campaign.id === "camp-local" && !variations.length) {
    return <PrimeiroVideo ir={ir}/>;
  }

  return (
    <div className="st-page st-campanhas">
      {loadError && <div className="st-alert" role="alert">{loadError} <button className="st-btn" onClick={loadState}>{tr("Try again")}</button></div>}
      <CabecalhoCampanha campanha={state.campaign} ids={filtered.map(v=>v.id)} referencias={() => refDialogRef.current.showModal()}
        contato={() => contactDialogRef.current.showModal()} simular={handleRenderQueue} simulando={rendering}
        bloqueados={metrics.blocked} tema={topicInput} mudarTema={setTopicInput} gerar={handleGenerateAndromeda}
        corrigir={handleBulkAutoFix} prova={() => proofDialogRef.current.showModal()} ocupado={busy} />
      <FiltrosCampanha metricas={metrics} filtro={filterStatus} filtrar={setFilterStatus}
        busca={search} buscar={setSearch} modo={viewMode} exibir={setViewMode} />

      {/* Aviso real do Detector de Clones Andromeda */}
      {state.andromedaWarnings?.length > 0 && (
        <div className="st-alert st-alert-warn" role="alert">
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <strong style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <ShieldAlert className="ico-p" />
              {tr("Andromeda found")} {state.andromedaWarnings.length} {tr("very similar pairs in the batch")}
            </strong>
            {state.andromedaWarnings.slice(0, 3).map((w, idx) => (
              <span key={idx} style={{ fontSize: 12 }}>{w.message}</span>
            ))}
          </div>
        </div>
      )}

      {/* Feed de Progresso SSE / Ações */}
      {renderFeed && (
        <div className="st-alert" role="status" data-testid="render-status-banner">
          <span className="st-mono" style={{ fontSize: 12 }}>{renderFeed}</span>
          <button type="button" className="st-btn st-btn-sm st-btn-ghost" onClick={() => setRenderFeed("")}>
            {tr("Close")}
          </button>
        </div>
      )}

      {viewMode === "grade" && filtered.length > 0 && <div className="st-lote-galeria">
        <h2>{tr("Cuts")} <span>{filtered.length}</span></h2>
        <span>{tr("Illustrations stand in for missing media")}</span>
      </div>}

      {/* Grade Visual 9:16 (Storyboard) ou Tabela de Lote */}
      {viewMode === "grade" ? (
        filtered.length === 0 ? (
          <div className="st-panel-box" style={{ textAlign: "center", padding: "36px 16px", color: "var(--st-muted)" }}>
            {tr("No variations match this filter.")}
          </div>
        ) : (
          <section className="st-storyboard-grid" aria-label={tr("9:16 cut gallery")}>
            {filtered.map((v, idx) => {
              const gateStatus = v.qa?.status || "PASS";
              const statusClass =
                v.status === "pronto"
                  ? "st-status-pass"
                  : v.status === "bloqueado"
                    ? "st-status-block"
                    : v.status === "renderizando"
                      ? "st-status-warn"
                      : "st-status-neutral";
              const clipKey = (v.clipId || "M")[0];
              const frameBg = CLIP_GRADIENT[clipKey] || CLIP_GRADIENT.M;
              const plano = v.montagemCompativel && v.montagem;
              const abertura = plano?.cenas?.[0];
              const desenhada = abertura && temDesenho(abertura);
              const clip = state.clipLibrary.find(c => c.id === v.clipId);
              const [curto, ...resto] = v.nome.split(" · ");

              return (
                <motion.article
                  key={v.id}
                  className="st-story-card"
                  data-testid={`variation-card-${v.code}`}
                  initial={movimento.parado ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={movimento.parado ? { duration: 0 } : { duration: 0.22, delay: Math.min(idx * 0.035, 0.25), ease: [0.22, 1, 0.36, 1] }}
                >
                  <button type="button" className="st-story-stage" aria-description={tr("Open ") + v.code + tr(" in the editor")}
                    title={tr("Open ") + v.nome + tr(" in the editor")} onClick={() => navigateTransition(ir, "/ads/editor/" + v.id)}>
                    <span className="st-so-leitor">{tr("Open in editor")} </span>
                    <div className="st-mini-frame" style={{ background: frameBg }} data-formato={plano?.formato}>
                      {(!plano || (!abertura?.arquivo && plano.receitaId.startsWith("grupo-") &&
                        ["dupla", "video"].includes(abertura?.fonte))) && <CartazRascunho cena={clip?.cena} />}
                      {desenhada && <CartazDesenho tipo={abertura.desenho} traco={abertura.traco}
                        fundo={plano.visual?.fundo} tinta={plano.visual?.tinta}/>}
                      {abertura?.arquivo && <div className="st-mini-midia">
                        <CapaLocal key={abertura.arquivo.id} id={abertura.arquivo.id} />
                        {abertura.fonte === "dupla" && abertura.segundo &&
                          <CapaLocal key={"dupla-" + abertura.segundo.id} id={abertura.segundo.id} />}
                      </div>}
                      <div className="st-mini-dados st-mono">
                        <span>{v.code}</span>
                        <span>{plano ? plano.formato + " · " + formatarTempo(duracao(plano.cenas)) : tr("L") + v.nivel + " · " + v.cutSec + "s"}</span>
                      </div>
                      {!desenhada && <div
                        className="st-mini-caption"
                        data-tiktok-box={v.typography?.tiktokBox ? "true" : "false"}
                        style={{
                          fontFamily: familiaDaPrevia(v.typography?.fontFamily),
                          fontSynthesis: "none",
                          color: captionDisplayColor(v.typography),
                        }}
                      >
                        {abertura ? textoCena(abertura, v) : v.hookPhrase1}
                      </div>}
                      {(!desenhada || textoCena(abertura,v)) &&
                        <div className="st-mini-cta" data-pill={v.ctaStyle === "link_pill" ? "true" : "false"}>
                          {desenhada ? textoCena(abertura,v) : plano ? textoCena(plano.cenas.at(-1), v) || plano.nome : v.ctaStyle === "link_pill" ? v.ctaText : v.barraTexto}
                        </div>}
                    </div>
                    {(v.renderProgress > 0 || v.status === "renderizando") && (
                      <div className="st-progress-track">
                        <div className="st-progress-fill" style={{ width: `${v.renderProgress || 0}%` }}
                          data-done={v.renderProgress >= 100 ? "true" : "false"} />
                      </div>
                    )}
                  </button>
                  <div className="st-story-body">
                    {v.aprovadaEm && <span className="st-aprovada-chat"><CheckCircle2 size={14}/>{tr("Edit approved")}</span>}
                    <div className="st-lote-nome">
                      <h3 title={v.nome}>{curto}</h3>
                      <span data-gate-status={gateStatus} className={"st-status st-status-" + gateStatus.toLowerCase()}
                        title={v.qa?.issues?.[0]?.code || tr("Export checks")}>
                        <span className="st-dot" />
                        {gateStatus === "PASS" ? "4/4" : gateStatus === "WARN" ? tr("Review") : v.qa?.blockedCount + tr(" blocked")}
                      </span>
                    </div>
                    <details className="st-lote-ficha">
                      <summary title={tr("Cut details")}>{resto.join(" · ") || v.template}</summary>
                      <div>
                        <span>{studioLabel(v.awareness)} · {v.framework}{v.clipId && " · "+v.clipId}</span>
                        <span>{v.typography?.fontFamily} · {v.destination === "meta_ads" ? "Meta Ads" : tr("Organic")}</span>
                        <span className={"st-status " + statusClass}>{STATUS_LABEL()[v.status] || v.status}</span>
                        {v.motionStyleName && <span>{tr("Look ·")} {v.motionStyleName}</span>}
                        {v.qa?.blockedCount > 0 && <span className="st-status-block">{v.qa.issues[0].code}</span>}
                        {!abertura?.arquivo && !desenhada && <span>{tr("Draft without opening media")}</span>}
                      </div>
                    </details>
                    <BotaoEstilo v={v} ir={ir} />
                  </div>

                  <div className="st-story-foot">
                    <div style={{ display: "flex", gap: 6, alignItems: "center", flex: 1, minWidth: 0 }}>
                      {!v.qa?.canExport && (
                        <button
                          type="button"
                          className="st-btn st-btn-sm st-btn-primary"
                          style={{ flex: 1 }}
                          aria-label={tr("Fix issues in {0}", v.code)}
                          disabled={busy} onClick={() => corrigir(v.id)}
                        >
                          <Wrench className="ico-p" />
                          {tr("Fix")}
                        </button>
                      )}
                      <button
                        type="button"
                        className="st-btn st-btn-sm"
                        style={{ flex: 1 }}
                        aria-label={tr("Open {0} in Editor", v.code)}
                        onClick={() => navigateTransition(ir, `/ads/editor/${v.id}`)}
                      >
                        <SlidersHorizontal className="ico-p" />
                        Editor
                      </button>
                    </div>
                    <button
                      type="button"
                      className="st-btn st-btn-sm st-btn-ghost"
                      aria-label={tr("Delete {0}", v.code)}
                      onClick={() => confirmarExclusao(v)}
                    >
                      <Trash2 className="ico-p" />
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </section>
        )
      ) : (
      <div className="st-table-wrap" tabIndex={0} role="region" aria-label={tr("Cuts table")}>
        <table className="st-table">
          <thead>
            <tr>
              <th style={{ width: 88 }}>{tr("Code")}</th>
              <th>{tr("Cut and hook (frame 0)")}</th>
              <th style={{ width: 190 }}>{tr("Level · Format")}</th>
              <th style={{ width: 135 }}>{tr("Angle")}</th>
              <th style={{ width: 145 }}>{tr("Four quality checks")}</th>
              <th style={{ width: 155 }}>{tr("Status / Output")}</th>
              <th style={{ width: 185, textAlign: "right" }}>{tr("Actions")}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: "center", padding: "32px 16px" }}>
                  {tr("No variations match this filter.")}
                </td>
              </tr>
            ) : (
              filtered.map(v => {
                const gateStatus = v.qa?.status || "PASS";
                const statusClass =
                  v.status === "pronto"
                    ? "st-status-pass"
                    : v.status === "bloqueado"
                      ? "st-status-block"
                      : v.status === "renderizando"
                        ? "st-status-warn"
                        : "st-status-neutral";

                return (
                  <tr key={v.id} data-testid={`variation-row-${v.code}`}>
                    <td>
                      <span className="st-row-code">{v.code}</span>
                      <span className="st-row-meta">
                        {v.destination === "meta_ads" ? "Meta Ads" : tr("Organic")}
                      </span>
                    </td>
                    <td>
                      <span className="st-row-title">{v.nome}</span>
                      {v.aprovadaEm && <span className="st-aprovada-chat"><CheckCircle2 size={14}/>{tr("Edit approved")}</span>}
                      <span className="st-row-meta">
                        &ldquo;{v.hookPhrase1}&rdquo; · {v.typography?.fontFamily}{v.clipId && " · "+v.clipId}
                      </span>
                    </td>
                    <td>
                      <span style={{ color: "var(--st-text)", fontWeight: 500 }}>{tr("Level")} {v.nivel}</span>
                      <span className="st-row-meta">{v.montagemCompativel ? v.montagem.formato + " · " + formatarTempo(duracao(v.montagem.cenas)) : v.template}</span>
                      <BotaoEstilo v={v} ir={ir} />
                    </td>
                    <td>
                      <span style={{ color: "var(--st-text)" }}>{studioLabel(v.awareness)}</span>
                      <span className="st-row-meta">{v.framework}</span>
                    </td>
                    <td data-gate-status={gateStatus}>
                      <span className={`st-status st-status-${gateStatus.toLowerCase()}`}>
                        <span className="st-dot" />
                        {gateStatus === "PASS" ? "4/4 PASS" : gateStatus === "WARN" ? tr("Review") : `BLOCK (${v.qa?.blockedCount})`}
                      </span>
                      {!!v.qa?.blockedCount && (
                        <span className="st-row-meta" style={{ color: "var(--st-block)", maxWidth: 165, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {v.qa.issues[0].code}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className={`st-status ${statusClass}`}>
                        <span className="st-dot" />
                        {STATUS_LABEL()[v.status] || v.status}
                      </span>
                      {(v.renderProgress > 0 || v.status === "renderizando") && (
                        <div className="st-progress-track">
                          <div
                            className="st-progress-fill"
                            style={{ width: `${v.renderProgress || 0}%` }}
                            data-done={v.renderProgress >= 100 ? "true" : "false"}
                          />
                        </div>
                      )}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                        {!v.qa?.canExport && (
                          <button
                            type="button"
                            className="st-btn st-btn-sm"
                            aria-label={tr("Fix issues in {0}", v.code)}
                            disabled={busy} onClick={() => corrigir(v.id)}
                          >
                            <Wrench className="ico-p" />
                            {tr("Fix")}
                          </button>
                        )}
                        <button
                          type="button"
                          className="st-btn st-btn-sm"
                          onClick={() => navigateTransition(ir, `/ads/editor/${v.id}`)}
                        >
                          <SlidersHorizontal className="ico-p" />
                          Editor
                        </button>
                        <button
                          type="button"
                          className="st-btn st-btn-sm st-btn-ghost"
                          aria-label={tr("Delete {0}", v.code)}
                          onClick={() => confirmarExclusao(v)}
                        >
                          <Trash2 className="ico-p" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      )}

      <dialog className="st-dialog st-lote-dialogo" ref={exclusao} aria-labelledby="excluir-criativo">
        <div className="st-dialog-head">
          <h2 className="st-dialog-title" id="excluir-criativo">{tr("Delete")} {excluir?.code}?</h2>
        </div>
        <div className="st-dialog-body">
          <strong>{excluir?.nome}</strong>
          <p>{tr("This removes the script and edit from the campaign. You can’t undo this action.")}</p>
        </div>
        <div className="st-dialog-foot">
          <button type="button" className="st-btn" onClick={() => exclusao.current.close()}>{tr("Cancel")}</button>
          <button type="button" className="st-btn st-btn-primary" onClick={remover} disabled={busy}>{tr("Delete cut")}</button>
        </div>
      </dialog>

      {/* DIALOG 1 · Folha de Contato Comparativa (QC) */}
      <dialog ref={contactDialogRef} className="st-dialog" aria-labelledby="dlg-contact-title">
        <div className="st-dialog-head">
          <div>
            <h2 id="dlg-contact-title" className="st-dialog-title">{tr("Compare cuts")}</h2>
            <p className="st-subtitle">{tr("Check frame 0, the 4:5 safe area, type and audio side by side before publishing to Meta or TikTok.")}</p>
          </div>
          <button type="button" className="st-btn st-btn-sm" onClick={() => contactDialogRef.current?.close()} aria-label={tr("Close contact sheet")}>
            <X className="ico-p" />
            {tr("Close")}
          </button>
        </div>
        <div className="st-dialog-body">
          <div className="st-contact-grid">
            {variations.map(v => (
              <div className="st-contact-card" key={v.id}>
                <div className="st-contact-thumb" style={{ background: CLIP_GRADIENT[(v.clipId || "M")[0]] || CLIP_GRADIENT.M }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10 }} className="st-mono">
                    <span style={{ color: "var(--st-accent)" }}>{v.code}</span>
                    <span>{v.montagemCompativel ? formatarTempo(duracao(v.montagem.cenas)) : tr("L") + v.nivel + " · " + v.cutSec + "s"}</span>
                  </div>
                  <div
                    className="st-mini-caption"
                    data-tiktok-box={v.typography?.tiktokBox ? "true" : "false"}
                    style={{
                      fontFamily: familiaDaPrevia(v.typography?.fontFamily),
                      fontSize: 12,
                      color: captionDisplayColor(v.typography),
                    }}
                  >
                    {v.montagemCompativel ? textoCena(v.montagem.cenas[0], v) : v.hookPhrase1}
                  </div>
                  <div className="st-mini-cta" data-pill={v.ctaStyle === "link_pill" ? "true" : "false"}>
                    {v.ctaStyle === "link_pill" ? v.ctaText : v.barraTexto}
                  </div>
                </div>
                <div style={{ padding: 10, display: "flex", flexDirection: "column", gap: 4, fontSize: 11 }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ fontWeight: 600, color: "var(--st-text)" }}>{studioLabel(v.awareness)} · {v.framework}</span>
                    <span className={`st-status st-status-${(v.qa?.status || "PASS").toLowerCase()}`} style={{ fontSize: 11 }}>
                      <span className="st-dot" />
                      {v.qa?.status}
                    </span>
                  </div>
                  <span className="st-mono" style={{ color: "var(--st-subtle)" }}>
                    {v.audio?.masterLufs?.toFixed(1)} LUFS · TP {v.audio?.truePeakDbfs?.toFixed(1)} dB
                  </span>
                  <span style={{ color: "var(--st-muted)" }}>
                    {v.outputs ? tr("Simulation · no files") : tr("Simulation pending")}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="st-dialog-foot">
          <button type="button" className="st-btn" onClick={() => contactDialogRef.current?.close()}>
            {tr("Finish review")}
          </button>
        </div>
      </dialog>

      {/* DIALOG 2 · Anatomia das 4 Referências & Matriz dos 5 Níveis */}
      <dialog ref={refDialogRef} className="st-dialog" aria-labelledby="dlg-ref-title">
        <div className="st-dialog-head">
          <div>
            <h2 id="dlg-ref-title" className="st-dialog-title">{tr("References and five production levels")}</h2>
            <p className="st-subtitle">{tr("Proven approaches for vertical ads in Brazil, from level 5 (Higgsfield) to level 1 (minimal setup).")}</p>
          </div>
          <button type="button" className="st-btn st-btn-sm" onClick={() => refDialogRef.current?.close()} aria-label={tr("Close references")}>
            <X className="ico-p" />
            {tr("Close")}
          </button>
        </div>
        <div className="st-dialog-body">
          <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h3 style={{ fontSize: 13, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Layers className="ico-p" />
              {tr("Choose a production level")}
            </h3>
            <div className="st-table-wrap" tabIndex={0} role="region" aria-label={tr("Cuts table")}>
              <table className="st-table" style={{ minWidth: 620 }}>
                <thead>
                  <tr>
                    <th style={{ width: 76 }}>{tr("Level")}</th>
                    <th style={{ width: 170 }}>{tr("Category")}</th>
                    <th>{tr("Engines")}</th>
                    <th>{tr("When to use")}</th>
                  </tr>
                </thead>
                <tbody>
                  {PRODUCTION_LEVELS.map(lvl => (
                    <tr key={lvl.nivel}>
                      <td className="st-row-code">{tr("Level")} {lvl.nivel}</td>
                      <td style={{ color: "var(--st-text)", fontWeight: 600 }}>{lvl.nome}</td>
                      <td style={{ fontSize: 12 }}>{lvl.motores}</td>
                      <td style={{ fontSize: 12 }}>{lvl.quandoUsar}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h3 style={{ fontSize: 13, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6 }}>
              <CheckCircle2 className="ico-p" />
              {tr("Four reference videos, broken down")}
            </h3>
            <div className="st-grid-2">
              {REFERENCE_AUTOPSY.map(refItem => (
                <div className="st-panel-box" key={refItem.id} style={{ padding: 12, gap: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>{refItem.nome}</strong>
                    <span className="st-mono" style={{ fontSize: 11, color: "var(--st-accent)" }}>{refItem.formato}</span>
                  </div>
                  <p style={{ fontSize: 12, color: "var(--st-muted)" }}>{refItem.padrao}</p>
                  <p style={{ fontSize: 12, color: "var(--st-text)" }}>Regra: {refItem.regraChave}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </dialog>

      {/* DIALOG 3 · Aplicar Gravação de Prova em Massa */}
      <dialog ref={proofDialogRef} className="st-dialog" style={{ width: "min(520px, calc(100vw - 32px))" }} aria-labelledby="dlg-proof-title">
        <div className="st-dialog-head">
          <h2 id="dlg-proof-title" className="st-dialog-title">{tr("Add a recording to the batch")}</h2>
          <button type="button" className="st-btn st-btn-sm" onClick={() => proofDialogRef.current?.close()} aria-label={tr("Close evidence dialog")}>
            <X className="ico-p" />
          </button>
        </div>
        <div className="st-dialog-body">
          <label className="st-field">
            <span className="st-field-label">{tr("Full-screen WhatsApp group recording")}</span>
            <select
              className="st-select"
              value={selectedProofId}
              onChange={e => setSelectedProofId(e.target.value)}
            >
              {state.proofRecordings.map(p => (
                <option key={p.id} value={p.id}>
                  {p.nome} · {p.cobrirTelefones ? tr("Simulated mask") : tr("No mask")}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input type="checkbox" checked={maskPhones} onChange={e => setMaskPhones(e.target.checked)} />
            {tr("Simulate a mask on the sample. Group recordings are protected during MP4 export.")}
          </label>
          <p style={{ fontSize: 12, color: "var(--st-muted)" }}>
            {tr("Use different segments and start times for each cut to reduce repetition across the batch.")}
          </p>
        </div>
        <div className="st-dialog-foot">
          <button type="button" className="st-btn" onClick={() => proofDialogRef.current?.close()}>{tr("Cancel")}</button>
          <button type="button" className="st-btn st-btn-primary" onClick={handleApplyBulkProof} disabled={busy || !selectedProofId}>
            {tr("Apply to")} {variations.length} {tr("cuts")}
          </button>
        </div>
      </dialog>
    </div>
  );
}
