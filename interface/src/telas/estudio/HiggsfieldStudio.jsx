import { tr, regional } from "../../i18n/locale.js";
import { useCampanha } from "./useCampanha.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Coins, Link2, ShieldAlert, Sparkles, Wand2, X } from "lucide-react";
import SeloSimulado from "./SeloSimulado.jsx";
import { buildSeedancePrompt } from "../../studio/engine.js";
import { generateHiggsfieldClip, toggleHiggsfieldConnect } from "./studioApi.js";
import { ContaMidia, useContaMidia } from "./ContaMidia.jsx";
import ClipeHiggsfield from "./ClipeHiggsfield.jsx";
import ValorDoSeletor from "./ValorDoSeletor.jsx";

const MODES = () => ([
  {
    id: "A",
    titulo: tr("A · 3–5 second opening"),
    custo: 18,
    resumo: tr("A short scene that cuts straight to the group recording."),
  },
  {
    id: "B",
    titulo: tr("B · Character or product"),
    custo: 32,
    resumo: tr("Keep the mascot or product consistent across scenes."),
  },
  {
    id: "C",
    titulo: tr("C · Framing and clarity"),
    custo: 12,
    resumo: tr("Crop to 9:16, sharpen the footage or remove its background."),
  },
]);

export default function HiggsfieldStudio({ revisaoLote, preparo }) {
  const fonte = useContaMidia("higgsfield");
  const [escolha, setEscolha] = useState(null);
  const [sugestao, setSugestao] = useState(null);
  const [travada, setTravada] = useState(false);
  const [abriuSimulador, setAbriuSimulador] = useState(false);
  const simulando = escolha === "exemplo";
  useEffect(() => {
    if (preparo?.servico === "higgsfield") { setSugestao(preparo); setEscolha("conta"); }
  }, [preparo]);
  useEffect(() => { if (simulando) setAbriuSimulador(true); }, [simulando]);
  return <div className="st-page st-recursos st-higgsfield">
    <header className="st-header">
      <div className="st-header-copy">
        <h1 className="st-title">Higgsfield MCP</h1>
        <p className="st-subtitle">{simulando ? tr("Try a scene with sample credits. The simulation runs locally.") :
          tr("Describe a scene, check the cost and decide whether to generate the clip.")}</p>
      </div>
      <div className="st-segmented" role="group" aria-label={tr("Higgsfield mode")}>
        <button type="button" disabled={travada} aria-pressed={!simulando} onClick={() => setEscolha("conta")}>{tr("My account")}</button>
        <button type="button" disabled={travada} aria-pressed={simulando} onClick={() => setEscolha("exemplo")}>{tr("Simulation")}</button>
      </div>
    </header>
    {!simulando && <ContaMidia fonte={fonte} travada={travada}>
      {fonte.catalogo?.creditos != null &&
        <span className="st-midia-saldo"><Coins size={16} />{fonte.catalogo.creditos.toLocaleString(regional())} {tr("credits")}</span>}
    </ContaMidia>}
    <div className="st-midia-conteudo" hidden={simulando}>
      <ClipeHiggsfield fonte={fonte} sugestao={sugestao} aoTravar={setTravada} />
    </div>
    {(simulando || abriuSimulador) && <div className="st-midia-conteudo" hidden={!simulando}>
      <Simulador revisaoLote={revisaoLote} enviarDescricao={fonte.conta?.configurado ? texto => {
        setSugestao({ texto }); setEscolha("conta");
      } : null} />
    </div>}
  </div>;
}

function Simulador({ revisaoLote, enviarDescricao }) {
  const [mode, setMode] = useState("A");
  const [model, setModel] = useState("Seedance 2.5");
  const [durationSec, setDurationSec] = useState(4);
  const [targetVariationId, setTargetVariationId] = useState("ad-05");
  const [fields, setFields] = useState({
    sujeito: tr("Brazilian motorcyclist stopping at a neighborhood garage"),
    acao: tr("holding a new sports helmet and showing the receipt in surprise"),
    camera: tr("handheld smartphone, 24 mm lens, slight natural shake"),
    iluminacao: tr("natural late-afternoon light through the garage door"),
    movimento: tr("quick push-in during the first two seconds, no cuts"),
    proporcao: "9:16",
  });
  const [statusMsg, setStatusMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const confirmDialogRef = useRef(null);

  const { state, setState, loadError, loadState } = useCampanha(revisaoLote, ({ variations: lista }) => {
    setTargetVariationId(id => lista.some(v => v.id === id) ? id : lista[4]?.id || lista[0]?.id || "");
  });

  const promptText = useMemo(() => buildSeedancePrompt(fields), [fields]);
  const activeMode = MODES().find(m => m.id === mode) || MODES()[0];

  const handleToggleConnect = async () => {
    if (!state) return;
    try {
      const res = await toggleHiggsfieldConnect(!state.higgsfield.connected);
      setState(prev => ({ ...prev, higgsfield: res.higgsfield }));
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  const handleConfirmGenerate = async () => {
    setBusy(true);
    try {
      const res = await generateHiggsfieldClip({
        mode,
        model,
        durationSec,
        prompt: promptText,
        targetVariationId,
      });
      if (res.state) setState(res.state);
      confirmDialogRef.current?.close();
      setStatusMsg(
        tr("Sample clip {0} added to the simulation. No credits spent or media generated.", res.clip.id)
      );
    } catch (err) {
      setStatusMsg(err.message);
      confirmDialogRef.current?.close();
    } finally {
      setBusy(false);
    }
  };

  if (loadError) {
    return (
      <div className="st-page">
        <div className="st-panel-box" role="alert">
          <strong>{tr("Couldn’t load Higgsfield MCP")}</strong> {loadError}
          <button className="st-btn" onClick={loadState}>{tr("Try again")}</button>
        </div>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="st-panel-box" role="status">{tr("Loading simulation…")}</div>
    );
  }

  const hf = state.higgsfield;

  return (
    <>
      <div className="st-midia-linha">
        <h2 className="st-midia-titulo">{tr("Scene lab")}</h2>
        <div className="st-actions">
          <div className="st-btn" style={{ cursor: "default" }} data-testid="hf-credits-display">
            <Coins className="ico-p" style={{ color: "var(--st-accent)" }} />
            <span className="st-mono">{hf.credits} {tr("credits")}</span> <SeloSimulado />
          </div>
          <button
            type="button"
            className={`st-btn ${hf.connected ? "" : "st-btn-primary"}`}
            onClick={handleToggleConnect}
          >
            <Link2 className="ico-p" />
            {hf.connected ? tr("Disable simulation") : tr("Enable simulation")}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="st-alert" role="status" data-testid="hf-status-banner">
          <span>{statusMsg}</span>
          <button type="button" className="st-btn st-btn-sm st-btn-ghost" onClick={() => setStatusMsg("")}>
            {tr("Close")}
          </button>
        </div>
      )}

      {/* Seleção dos 3 Modos MCP */}
      <section className="st-grid-3" aria-label={tr("Higgsfield MCP generation modes")}>
        {MODES().map(m => (
          <button
            key={m.id}
            type="button"
            className="st-clip-item"
            style={{ padding: 14 }}
            aria-pressed={mode === m.id}
            data-selected={mode === m.id ? "true" : "false"}
            onClick={() => setMode(m.id)}
          >
            <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "flex-start", gap: 10 }}>
              <span style={{ fontWeight: 700, color: "var(--st-text)", fontSize: 13, lineHeight: 1.35 }}>{m.titulo}</span>
              <span className="st-mono" style={{ fontSize: 11, color: "var(--st-accent)", whiteSpace: "nowrap", flexShrink: 0, paddingTop: 2 }}>
                -{m.custo} cr
              </span>
            </div>
            <p style={{ fontSize: 12, color: "var(--st-muted)", lineHeight: 1.45 }}>{m.resumo}</p>
          </button>
        ))}
      </section>

      {/* Construtor Guiado Seedance 2.5 */}
      <section className="st-panel-box" aria-label={tr("Guided Seedance 2.5 prompt builder")}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <h2 style={{ fontSize: 15, fontWeight: 700 }}>{tr("Scene description")}</h2>
            <p style={{ fontSize: 12, color: "var(--st-muted)" }}>
              {tr("The description follows your action, lighting and camera choices.")}
            </p>
          </div>
          <div className="st-toolbar-group">
            <select className="st-select" aria-label={tr("Higgsfield model")} value={model} onChange={e => setModel(e.target.value)}>
              <ValorDoSeletor />
              <option value="Seedance 2.5">{tr("Seedance 2.5 (Natural feed)")}</option>
              <option value="Higgsfield Soul">{tr("Higgsfield Soul (Mascot or person)")}</option>
              <option value="Kling 2.1">{tr("Kling 2.1 (Fast action)")}</option>
              <option value="Veo 3">{tr("Veo 3 (Cinematic camera)")}</option>
            </select>
            <select
              className="st-select"
              aria-label={tr("Link to variation")}
              value={targetVariationId}
              onChange={e => setTargetVariationId(e.target.value)}
            >
              <ValorDoSeletor />
              {state.variations.map(v => (
                <option key={v.id} value={v.id}>{tr("Link to")} {v.code}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="st-grid-2">
          {[
            { key: "sujeito", label: tr("Subject") },
            { key: "acao", label: tr("Main action (first 3s)") },
            { key: "camera", label: tr("Camera and lens") },
            { key: "iluminacao", label: tr("Lighting") },
            { key: "movimento", label: tr("Camera movement") },
          ].map(f => (
            <label className="st-field" key={f.key}>
              <span className="st-field-label">{f.label}</span>
              <input
                type="text"
                className="st-input"
                value={fields[f.key]}
                onChange={e => setFields(prev => ({ ...prev, [f.key]: e.target.value }))}
              />
            </label>
          ))}

          <label className="st-field">
            <div className="st-field-head">
              <span className="st-field-label">{tr("Opening duration")}</span>
              <span className="st-field-counter">{durationSec}s · 9:16</span>
            </div>
            <input
              type="range"
              className="st-range"
              min={3}
              max={6}
              step={1}
              value={durationSec}
              onChange={e => setDurationSec(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="st-field">
          <label htmlFor="st-descricao-cena" className="st-field-label">{tr("Scene description for the simulation")}</label>
          <textarea id="st-descricao-cena" className="st-textarea" readOnly value={promptText} />
          {enviarDescricao && <div><button type="button" className="st-btn" onClick={() => enviarDescricao(promptText)}>{tr("Send description to My account")}</button></div>}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <span style={{ fontSize: 12, color: "var(--st-muted)", display: "inline-flex", alignItems: "center", gap: 6 }}>
            <CheckCircle2 className="ico-p" style={{ color: "var(--st-pass)" }} />
            {tr("The sample goes into folder H and marks the selected variation as using AI.")}
          </span>

          <button
            type="button"
            className="st-btn st-btn-primary"
            disabled={!hf.connected || busy || !targetVariationId}
            onClick={() => confirmDialogRef.current?.showModal()}
          >
            <Wand2 className="ico-p" />
            {tr("Simulate clip")}
          </button>
        </div>
      </section>

      {/* Histórico de Takes Gerados (Pasta H) */}
      <section className="st-table-wrap" tabIndex={0} aria-label={tr("Sample clips in folder H")}>
        <table className="st-table" style={{ minWidth: 680 }}>
          <thead>
            <tr>
              <th style={{ width: 90 }}>{tr("Clip (H)")}</th>
              <th style={{ width: 150 }}>{tr("Model / Mode")}</th>
              <th>{tr("Sample description")}</th>
              <th style={{ width: 100 }}>{tr("Simulated cost")}</th>
              <th style={{ width: 155 }}>Compliance</th>
            </tr>
          </thead>
          <tbody>
            {hf.takes.map(t => (
              <tr key={t.id}>
                <td className="st-row-code">{t.id}</td>
                <td>
                  <span style={{ color: "var(--st-text)", fontWeight: 600 }}>{t.model}</span>
                  <span className="st-row-meta">{tr("Mode")} {t.mode} · {t.durationSec}s</span>
                </td>
                <td style={{ fontSize: 12, maxWidth: 420 }}>{t.prompt}</td>
                <td className="st-mono">-{t.creditsCost} cr</td>
                <td>
                  <span className="st-status st-status-pass">
                    <span className="st-dot" />
                    self_ai_disclosure
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Native <dialog> de Confirmação de Gasto de Créditos */}
      <dialog ref={confirmDialogRef} className="st-dialog" style={{ width: "min(500px, calc(100vw - 32px))" }} aria-labelledby="dlg-hf-confirm">
        <div className="st-dialog-head">
          <h2 id="dlg-hf-confirm" className="st-dialog-title">{tr("Confirm example")} <SeloSimulado /></h2>
          <button type="button" className="st-btn st-btn-sm" onClick={() => confirmDialogRef.current?.close()} aria-label={tr("Cancel")}>
            <X className="ico-p" />
          </button>
        </div>
        <div className="st-dialog-body">
          <div className="st-alert st-alert-warn">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
              <ShieldAlert className="ico-p" />
              {tr("Only the sample balance changes. No credits are spent.")}
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 12 }}>
            <div><span style={{ color: "var(--st-subtle)" }}>{tr("Before")}</span> <strong className="st-mono">{hf.credits} cr</strong></div>
            <div><span style={{ color: "var(--st-subtle)" }}>{tr("After")}</span> <strong className="st-mono">{hf.credits - activeMode.custo} cr</strong></div>
            <div><span style={{ color: "var(--st-subtle)" }}>Modelo:</span> <strong>{model}</strong></div>
            <div><span style={{ color: "var(--st-subtle)" }}>{tr("Duration ·")}</span> <strong className="st-mono">{durationSec}s (9:16)</strong></div>
          </div>
        </div>
        <div className="st-dialog-foot">
          <button type="button" className="st-btn" onClick={() => confirmDialogRef.current?.close()}>{tr("Cancel")}</button>
          <button
            type="button"
            className="st-btn st-btn-primary"
            disabled={busy}
            onClick={handleConfirmGenerate}
          >
            <Sparkles className="ico-p" />
            {tr("Confirm simulation")}
          </button>
        </div>
      </dialog>
    </>
  );
}
