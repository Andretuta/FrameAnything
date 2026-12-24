import { tr, studioLabel } from "../../i18n/locale.js";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import ValorDoSeletor from "./ValorDoSeletor.jsx";
import {
  Check,
  Clapperboard,
  Copy,
  Film,
  Lock,
  Mic,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Type,
  Upload,
  Volume2,
  Wrench,
} from "lucide-react";
import {
  allowedFontsForTemplate,
  buildMetaCopyAndUtm,
  countWords,
  evaluateAllGates,
  isNativeTemplate,
  TEMPLATES,
} from "../../studio/engine.js";
import { detectTrackDrop, toggleOcrMask, uploadClipMeta } from "./studioApi.js";
import SeloSimulado from "./SeloSimulado.jsx";

const TABS = () => ([
  { id: "tipografia", label: tr("Typography"), Icon: Type },
  { id: "estrutura", label: tr("Script"), Icon: Sliders },
  { id: "clipes", label: tr("Clips and evidence"), Icon: Film },
  { id: "audio", label: tr("Audio and voice"), Icon: Volume2 },
  { id: "destino", label: tr("Destination"), Icon: ShieldCheck },
]);
const ABAS_MONTAGEM = () => ([{ id: "montagem", label: tr("Scenes"), Icon: Clapperboard }, ...TABS()]);
const VERIFICACOES = () => ({
  anti_slop_lint: tr("Style and type"),
  policy_lint: tr("Meta and TikTok"),
  privacy_rights: tr("Privacy"),
  technical_qa: tr("Format and sound"),
});

const CLIP_PREFIXES = ["Todos", "P", "M", "B", "R", "Y", "X", "H", "U"];
const ELEVEN_VOICES = () => ([
  { id: "jonas", nome: tr("Jonas · Garage talk (BR)") },
  { id: "diego", nome: tr("Diego · Fast deals (BR)") },
  { id: "lucas", nome: tr("Lucas · Conversational (BR)") },
  { id: "ezreal", nome: tr("Ezreal · Dynamic pace (BR)") },
]);

function AudioWaveform({ samples, dropSec }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const bars = samples && samples.length ? samples : Array.from({ length: 72 }, (_, i) => {
      const t = i / 72;
      const beforeDrop = t < (dropSec / 14);
      const base = beforeDrop ? 0.25 : 0.72;
      return Math.min(0.95, Math.max(0.12, base + Math.sin(i * 1.9) * 0.22 + Math.cos(i * 0.7) * 0.12));
    });

    const barW = w / bars.length;
    bars.forEach((amp, i) => {
      const barH = Math.max(4, amp * (h - 14));
      const x = i * barW;
      const y = (h - barH) / 2;
      const tSec = (i / bars.length) * 14;
      ctx.fillStyle = tSec >= dropSec ? "#e89c2e" : "#4b5563";
      ctx.fillRect(x + 1, y, Math.max(2, barW - 2), barH);
    });

    // Linha vertical marcando o drop
    const dropX = Math.min(w - 2, Math.max(2, (dropSec / 14) * w));
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(dropX, 0);
    ctx.lineTo(dropX, h);
    ctx.stroke();
  }, [samples, dropSec]);

  return <canvas ref={canvasRef} width={520} height={68} className="st-waveform" aria-label={tr("Audio waveform and drop point")} />;
}

export default function AdInspector({
  variation,
  campaign,
  clipLibrary,
  proofRecordings,
  audioTracks,
  onChange,
  onAutoFix,
  onStateRefresh,
  painelCenas,
}) {
  const painelId = useId();
  const abas = painelCenas ? ABAS_MONTAGEM() : TABS();
  const [escolhida, setTab] = useState(abas[0].id);
  const tab = abas.some(aba => aba.id === escolhida) ? escolhida : abas[0].id;
  const [prefixFilter, setPrefixFilter] = useState("Todos");
  const [copiedKey, setCopiedKey] = useState("");
  const [audioSamples, setAudioSamples] = useState(null);
  const [audioFileName, setAudioFileName] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const qa = useMemo(
    () => evaluateAllGates(variation, clipLibrary, proofRecordings),
    [variation, clipLibrary, proofRecordings]
  );

  const allowedFonts = useMemo(
    () => allowedFontsForTemplate(variation.template),
    [variation.template]
  );
  const nativeLocked = isNativeTemplate(variation.template);
  const metaCopy = useMemo(() => buildMetaCopyAndUtm(variation, campaign), [variation, campaign]);

  const fieldErrors = useMemo(() => {
    const map = {};
    for (const issue of qa.issues) {
      if (issue.field) map[issue.field] = issue.message;
    }
    return map;
  }, [qa.issues]);

  const filteredClips = useMemo(
    () => clipLibrary.filter(c => prefixFilter === "Todos" || c.prefixo === prefixFilter),
    [clipLibrary, prefixFilter]
  );

  const activeProof = useMemo(
    () => proofRecordings.find(p => p.id === variation.proofId),
    [proofRecordings, variation.proofId]
  );

  const update = patch => onChange(patch);

  const handleCopy = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 1600);
    } catch {
      setStatusMsg(tr("Couldn’t copy automatically in this browser."));
    }
  };

  const handleAudioFile = async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAudioFileName(file.name);
    try {
      const arrayBuf = await file.arrayBuffer();
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        const channel = decoded.getChannelData(0);
        const buckets = 72;
        const step = Math.max(1, Math.floor(channel.length / buckets));
        const peaks = [];
        for (let i = 0; i < buckets; i += 1) {
          let max = 0;
          for (let j = 0; j < step; j += 1) {
            const v = Math.abs(channel[i * step + j] || 0);
            if (v > max) max = v;
          }
          peaks.push(Math.max(0.1, Math.min(0.95, max)));
        }
        setAudioSamples(peaks);
        ctx.close().catch(() => {});
      }
      setStatusMsg(tr("Loaded “{0}” in the local workspace.", file.name));
    } catch {
      setStatusMsg(tr("Selected “{0}” (estimated waveform).", file.name));
    }
  };

  const handleClipUpload = async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadClipMeta({
        prefixo: "U",
        categoria: tr("My videos"),
        nome: file.name,
        duracaoSec: 7.5,
        autorizadoAds: true,
      });
      if (res.state) onStateRefresh(res.state);
      if (res.clip?.id) update({ clipId: res.clip.id });
      setStatusMsg(tr("Simulation saved the name “{0}” only. The video wasn’t uploaded.", file.name));
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  const handleDetectDrop = async () => {
    try {
      const res = await detectTrackDrop(variation.audio?.trackId);
      update({
        cutSec: res.dropSec,
        audio: { ...variation.audio, dropSec: res.dropSec },
      });
      setStatusMsg(tr("Simulation used the sample time of {0}s to sync the cut.", res.dropSec));
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  const handleToggleOcr = async () => {
    if (!activeProof) return;
    try {
      const res = await toggleOcrMask(activeProof.id, !activeProof.cobrirTelefones);
      if (res.state) onStateRefresh(res.state);
      setStatusMsg(
        res.proof?.cobrirTelefones
          ? tr("Marked phone masking as enabled in the simulation. No videos were analyzed.")
          : tr("Simulated masking is off. The privacy check will block this variation.")
      );
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  return (
    <div className="st-inspector">
      {/* Abas do Inspetor */}
      <div className="st-tabs" role="tablist" aria-label={tr("Cut inspector")}>
        {abas.map(({ id, label, Icon }, indice) => (
          <button
            key={id}
            type="button"
            role="tab"
            className="st-tab"
            id={`${painelId}-${id}`}
            aria-controls={painelId}
            aria-selected={tab === id}
            tabIndex={tab === id ? 0 : -1}
            onKeyDown={e => {
              const destino = {
                ArrowRight: (indice + 1) % abas.length,
                ArrowLeft: (indice + abas.length - 1) % abas.length,
                Home: 0,
                End: abas.length - 1,
              }[e.key];
              if (!Number.isInteger(destino) || e.altKey || e.metaKey || e.ctrlKey) return;
              e.preventDefault();
              const botao = e.currentTarget.parentElement.children[destino];
              botao.focus();
              botao.click();
            }}
            onClick={e => {
              e.currentTarget.closest(".st-inspector")?.scrollTo({ top: 0 });
              setTab(id);
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Icon className="ico-p" />
              {label}
            </span>
          </button>
        ))}
      </div>

      {/* Faixa dos 4 Gates Obrigatórios ao Vivo */}
      {tab !== "montagem" && <div className="st-gates-bar" data-testid="gates-strip">
        {qa.gates.map(g => (
          <div className="st-gate-cell" key={g.gate} data-status={g.status} title={g.title}>
            <span className="st-gate-title">{VERIFICACOES()[g.gate] || g.title}</span>
            <span className={`st-status st-status-${g.status.toLowerCase()}`}>
              <span className="st-dot" />
              {g.status === "PASS" ? tr("Passed") : `${g.issues.length} ${g.issues.length === 1 ? "alerta" : "alertas"}`}
            </span>
          </div>
        ))}
      </div>}

      {/* Lista de bloqueios ativos com ação direta de correção */}
      {tab !== "montagem" && qa.issues.length > 0 && (
        <div className={"st-alert" + (qa.blockedCount ? " st-alert-block" : "")} role="alert" data-testid="gate-blocker-alert">
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <strong style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <ShieldAlert className="ico-p" />
              {qa.blockedCount ? (qa.blockedCount === 1 ? tr("1 issue") : qa.blockedCount + tr(" issues")) + tr(" in this check") : tr("Review edit")}
            </strong>
            <ul style={{ paddingLeft: 18, listStyle: "disc", fontSize: 12, color: "var(--st-text)" }}>
              {qa.issues.map((item, idx) => (
                <li key={`${item.code}-${idx}`}>{item.message}</li>
              ))}
            </ul>
          </div>
          {!!qa.blockedCount && <button
            type="button"
            className="st-btn st-btn-sm st-btn-primary"
            onClick={onAutoFix}
          >
            <Wrench className="ico-p" />
            {tr("Fix automatically")}
          </button>}
        </div>
      )}

      {statusMsg && (
        <div className="st-alert" role="status">
          <span>{statusMsg}</span>
          <button type="button" className="st-btn st-btn-sm st-btn-ghost" onClick={() => setStatusMsg("")}>
            {tr("Close")}
          </button>
        </div>
      )}

      <div role="tabpanel" id={painelId} aria-labelledby={`${painelId}-${tab}`}>
      {tab === "montagem" && painelCenas}
      {tab === "tipografia" && (
        <section className="st-panel-box st-tipografia" aria-label={tr("Typography settings")}>
          <div className="st-alert" style={{ padding: "8px 12px" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--st-muted)" }}>
              <Lock className="ico-p" />
              {nativeLocked
                ? tr("Feed style supports Baloo 2, Titan One, TikTok Sans and Arimo.")
                : tr("All 15 studio fonts are available for this edit.")}
            </span>
          </div>

          <div className="st-grid-2">
            <label className="st-field">
              <span className="st-field-label">{tr("Font family")}</span>
              <select
                className="st-select"
                value={variation.typography?.fontFamily || "Baloo 2"}
                title={allowedFonts.find(f => f.id === (variation.typography?.fontFamily || "Baloo 2"))?.note}
                onChange={e => update({ typography: { ...variation.typography, fontFamily: e.target.value } })}
              >
                {allowedFonts.map(f => (
                  <option key={f.id} value={f.id}>
                    {f.label}{f.id !== (variation.typography?.fontFamily || "Baloo 2") && " — " + studioLabel(f.note)}
                  </option>
                ))}
              </select>
            </label>

            <label className="st-field">
              <span className="st-field-label">{tr("Caption entrance")}</span>
              <select
                className="st-select"
                value={variation.typography?.animation || "pop_letter"}
                onChange={e => update({ typography: { ...variation.typography, animation: e.target.value } })}
              >
                <option value="pop_letter">{tr("Letter pop (AdNarrado)")}</option>
                <option value="bounce_word">{tr("Word bounce (TikTok/Reels)")}</option>
                <option value="static_phrase">{tr("Static phrase (CapCut)")}</option>
              </select>
            </label>
          </div>

          <div className="st-grid-2">
            <label className="st-field">
              <div className="st-field-head">
                <span className="st-field-label">{tr("Font size (1080p)")}</span>
                <span className="st-field-counter">{variation.typography?.fontSize ?? 56}px</span>
              </div>
              <input
                type="range"
                className="st-range"
                min={36}
                max={78}
                step={2}
                value={variation.typography?.fontSize ?? 56}
                onChange={e => update({ typography: { ...variation.typography, fontSize: Number(e.target.value) } })}
              />
            </label>

            <label className="st-field">
              <div className="st-field-head">
                <span className="st-field-label">{tr("Outline width")}</span>
                <span className="st-field-counter">{variation.typography?.strokeWidth ?? 9}px</span>
              </div>
              <input
                type="range"
                className="st-range"
                min={0}
                max={14}
                step={1}
                value={variation.typography?.strokeWidth ?? 9}
                onChange={e => update({ typography: { ...variation.typography, strokeWidth: Number(e.target.value) } })}
              />
            </label>
          </div>

          <div className="st-grid-3 st-cores-legenda">
            <div className="st-field">
              <span className="st-field-label">{tr("Text color")}</span>
              <div className="st-segmented">
                {[
                  { hex: "#FFFFFF", label: tr("White") },
                  { hex: "#FFE14D", label: tr("Yellow") },
                  { hex: "#A6FF2E", label: tr("Lemon") },
                ].map(c => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label + " · " + c.hex}
                    aria-label={c.label}
                    aria-pressed={(variation.typography?.color || "#FFFFFF") === c.hex}
                    onClick={() => update({ typography: { ...variation.typography, color: c.hex } })}
                  >
                    <i style={{ background: c.hex }} /><span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="st-field">
              <span className="st-field-label">{tr("Text glow")}</span>
              <div className="st-segmented">
                {[
                  { id: "none", label: tr("No glow") },
                  { id: "cyan", label: tr("Cyan"), cor: "#35F2D8" },
                  { id: "lime", label: tr("Lemon"), cor: "#A6FF2E" },
                ].map(g => (
                  <button
                    key={g.id}
                    type="button"
                    title={g.cor ? g.label + " · " + g.cor : g.label}
                    aria-label={g.label}
                    aria-pressed={(variation.typography?.glow || "none") === g.id}
                    onClick={() => update({ typography: { ...variation.typography, glow: g.id } })}
                  >
                    <i style={{ background: g.cor, color: g.cor }} /><span>{g.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="st-field">
              <span className="st-field-label">{tr("White TikTok box")}</span>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 8, height: 32, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={!!variation.typography?.tiktokBox}
                  onChange={e => update({ typography: { ...variation.typography, tiktokBox: e.target.checked } })}
                />
                {tr("White caption background")}
              </label>
            </div>
          </div>
        </section>
      )}

      {/* ABA 2 · ESTRUTURA, GANCHO & SAFE ZONE */}
      {tab === "estrutura" && (
        <section className="st-panel-box" aria-label={tr("Structure, hook and safe area")}>
          <div className="st-grid-2">
            <label className="st-field">
              <span className="st-field-label">{tr("Production template")}</span>
              <select
                className="st-select"
                value={variation.template}
                onChange={e => {
                  const tpl = TEMPLATES.find(t => t.id === e.target.value);
                  const nextAllowed = allowedFontsForTemplate(e.target.value);
                  const currentFont = variation.typography?.fontFamily || "Baloo 2";
                  const nextFont = nextAllowed.some(f => f.id === currentFont) ? currentFont : "Baloo 2";
                  update({
                    template: e.target.value,
                    nivel: tpl?.nivel || variation.nivel,
                    typography: { ...variation.typography, fontFamily: nextFont },
                  });
                }}
              >
                {TEMPLATES.map(t => (
                  <option key={t.id} value={t.id}>
                    {tr("Level")} {t.nivel} · {studioLabel(t.nome)}
                  </option>
                ))}
              </select>
            </label>

            <div className="st-grid-2">
              <label className="st-field">
                <span className="st-field-label">{tr("Audience stage")}</span>
                <select
                  className="st-select"
                  value={variation.awareness}
                  onChange={e => update({ awareness: e.target.value })}
                >
                  <option value="Frio">{tr("Cold")}</option>
                  <option value="Dor">{tr("Pain point")}</option>
                  <option value="Prova Direta">{tr("Direct evidence")}</option>
                  <option value="Meme">Meme</option>
                  <option value="Remarketing">Remarketing</option>
                </select>
              </label>
              <label className="st-field">
                <span className="st-field-label">{tr("Structure")}</span>
                <select
                  className="st-select"
                  value={variation.framework}
                  onChange={e => update({ framework: e.target.value })}
                >
                  <option value="AIDA">AIDA</option>
                  <option value="PAS">PAS</option>
                  <option value="Prova">{tr("Evidence")}</option>
                  <option value="Humor">Humor</option>
                  <option value="BAB">BAB</option>
                </select>
              </label>
            </div>
          </div>

          <div className="st-grid-2">
            {[
              { key: "hookPhrase1", label: tr("Opening hook") },
              { key: "hookPhrase2", label: tr("Follow-up line") },
              { key: "midLabel1", label: tr("First caption") },
              { key: "midLabel2", label: tr("Second caption") },
              { key: "barraTexto", label: tr("Banner highlight") },
              { key: "ctaText", label: tr("Call to action") },
            ].map(f => {
              const wc = countWords(variation[f.key]);
              const invalid = Boolean(fieldErrors[f.key]) || wc > 9;
              return (
                <label className="st-field" key={f.key}>
                  <div className="st-field-head">
                    <span className="st-field-label">{f.label}</span>
                    <span className="st-field-counter" data-over={wc > 9 ? "true" : "false"}>
                      {wc}/9 palavras
                    </span>
                  </div>
                  <input
                    type="text"
                    className="st-input"
                    data-invalid={invalid ? "true" : "false"}
                    value={variation[f.key] || ""}
                    onChange={e => update({ [f.key]: e.target.value })}
                  />
                </label>
              );
            })}
          </div>

          <div className="st-grid-2">
            <label className="st-field">
              <div className="st-field-head">
                <span className="st-field-label">{tr("Caption height")}</span>
                <span className="st-field-counter">{variation.layout?.topoLegendaY ?? 340}px</span>
              </div>
              <input
                type="range"
                className="st-range"
                min={140}
                max={1620}
                step={10}
                value={variation.layout?.topoLegendaY ?? 340}
                onChange={e => update({ layout: { ...variation.layout, topoLegendaY: Number(e.target.value) } })}
              />
            </label>

            <label className="st-field">
              <div className="st-field-head">
                <span className="st-field-label">{tr("Call-to-action height")}</span>
                <span className="st-field-counter">{variation.layout?.barraTopY ?? 1380}px</span>
              </div>
              <input
                type="range"
                className="st-range"
                min={900}
                max={1720}
                step={10}
                value={variation.layout?.barraTopY ?? 1380}
                onChange={e => update({ layout: { ...variation.layout, barraTopY: Number(e.target.value) } })}
              />
            </label>
          </div>

          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--st-muted)" }}>
            <input
              type="checkbox"
              checked={!!variation.layout?.fadeFromBlack}
              onChange={e => update({ layout: { ...variation.layout, fadeFromBlack: e.target.checked } })}
            />
            {tr("Simulate a black fade on frame 0 (blocks the technical check)")}
          </label>
        </section>
      )}

      {/* ABA 3 · CLIPES, PROVA & TRANSIÇÃO */}
      {tab === "clipes" && (
        <section className="st-panel-box" aria-label={tr("Opening clips, evidence and transition")}>
          <div className="st-toolbar" style={{ padding: "8px 10px" }}>
            <div className="st-toolbar-group" role="group" aria-label={tr("Filter clips by prefix")}>
              {CLIP_PREFIXES.map(p => (
                <button
                  key={p}
                  type="button"
                  className={`st-btn st-btn-sm ${prefixFilter === p ? "st-btn-primary" : ""}`}
                  onClick={() => setPrefixFilter(p)}
                >
                  {p === "Todos" ? tr("All") : p}
                </button>
              ))}
            </div>
            <label className="st-btn st-btn-sm" style={{ cursor: "pointer" }}>
              <Upload className="ico-p" />
              {tr("Simulate clip upload")}
              <input type="file" accept="video/*" hidden onChange={handleClipUpload} />
            </label>
          </div>

          <SeloSimulado />
          <div className="st-clip-list">
            {filteredClips.map(c => (
              <button
                key={c.id}
                type="button"
                className="st-clip-item"
                data-selected={variation.clipId === c.id ? "true" : "false"}
                onClick={() =>
                  update({
                    clipId: c.id,
                    selfAiDisclosure: c.prefixo === "H" ? true : variation.selfAiDisclosure,
                  })
                }
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
                  <span className="st-row-code">{c.id} · {c.categoria}</span>
                  <span className="st-mono" style={{ fontSize: 11, color: "var(--st-subtle)" }}>{c.duracaoSec}s</span>
                </div>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--st-text)" }}>{c.nome}</span>
                <span className={`st-status ${c.autorizadoAds ? "st-status-pass" : "st-status-block"}`} style={{ fontSize: 11 }}>
                  <span className="st-dot" />
                  {c.autorizadoAds ? tr("Cleared for ads") : tr("Needs ad clearance")}
                </span>
              </button>
            ))}
          </div>

          <div className="st-grid-3">
            <label className="st-field">
              <div className="st-field-head">
                <span className="st-field-label">{tr("Clip start (hookStartFrom)")}</span>
                <span className="st-field-counter">{Number(variation.hookStartFrom ?? 0).toFixed(1)}s</span>
              </div>
              <input
                type="range"
                className="st-range"
                min={0}
                max={4}
                step={0.1}
                value={variation.hookStartFrom ?? 0}
                onChange={e => update({ hookStartFrom: Number(e.target.value) })}
              />
            </label>

            <label className="st-field">
              <div className="st-field-head">
                <span className="st-field-label">{tr("Cut to evidence (cutSec)")}</span>
                <span className="st-field-counter">{Number(variation.cutSec ?? 2.8).toFixed(1)}s</span>
              </div>
              <input
                type="range"
                className="st-range"
                min={1.4}
                max={5.5}
                step={0.1}
                value={variation.cutSec ?? 2.8}
                onChange={e => update({ cutSec: Number(e.target.value) })}
              />
            </label>

            <label className="st-field">
              <span className="st-field-label">{tr("Cut transition")}</span>
              <select
                className="st-select"
                value={variation.transition || "zoom_blur"}
                onChange={e => update({ transition: e.target.value })}
              >
                <option value="zoom_blur">{tr("Radial zoom blur (CapCut)")}</option>
                <option value="corte_seco">{tr("Hard cut on the beat")}</option>
                <option value="empurrao_5f">{tr("Side push (5 frames)")}</option>
              </select>
            </label>
          </div>

          <div className="st-grid-2">
            <label className="st-field">
              <span className="st-field-label">{tr("Full-screen WhatsApp recording")}</span>
              <select
                className="st-select"
                value={variation.proofId || ""}
                onChange={e => update({ proofId: e.target.value })}
              >
                {!variation.proofId && <option value="">{tr("No recording selected")}</option>}
                {proofRecordings.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.nome} {p.cobrirTelefones ? tr("(simulated mask)") : tr("(no mask)")}
                  </option>
                ))}
              </select>
            </label>

            <div className="st-field">
              <span className="st-field-label">{tr("Mask on sample recording")} <SeloSimulado /></span>
              <small>{tr("For real files, choose Group recording or Video + group in the scene. MP4 exports always mask group footage.")}</small>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button type="button" className="st-btn st-btn-sm" disabled={!activeProof} onClick={handleToggleOcr}>
                  {activeProof?.cobrirTelefones ? tr("Turn off simulated mask") : tr("Simulate mask")}
                </button>
                <span className="st-mono" style={{ fontSize: 12, color: "var(--st-muted)" }}>
                  {tr("Segment")} {String(variation.proofSlice || tr("to")).toUpperCase()} · {Number(variation.groupStartFrom ?? 1.2).toFixed(1)}s
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ABA 4 · ÁUDIO, VOZ & MASTERIZAÇÃO */}
      {tab === "audio" && (
        <section className="st-panel-box" aria-label={tr("Audio, voice and mastering")}>
          <div className="st-field">
            <span className="st-field-label">{tr("Voice mode")}</span>
            <div className="st-segmented" style={{ flexWrap: "wrap" }}>
              {[
                { id: "minha_voz", label: tr("My voice (mic)") },
                { id: "elevenlabs", label: "ElevenLabs" },
                { id: "tts_local", label: tr("Local TTS / Edge") },
                { id: "sem_voz", label: tr("No voice") },
              ].map(m => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={variation.voice?.mode === m.id}
                  onClick={() =>
                    update({
                      voice: { ...variation.voice, mode: m.id },
                      selfAiDisclosure: m.id === "elevenlabs" ? true : variation.selfAiDisclosure,
                    })
                  }
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {variation.voice?.mode === "minha_voz" && (
            <div className="st-grid-2">
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={!!variation.voice?.deepFilterNet}
                    onChange={e => update({ voice: { ...variation.voice, deepFilterNet: e.target.checked } })}
                  />
                  {tr("DeepFilterNet 3 (microphone noise reduction)")}
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={!!variation.voice?.ultimaTomada}
                    onChange={e => update({ voice: { ...variation.voice, ultimaTomada: e.target.checked } })}
                  />
                  {tr("Remove mistakes automatically (last take)")}
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={!!variation.voice?.whisperAlign}
                    onChange={e => update({ voice: { ...variation.voice, whisperAlign: e.target.checked } })}
                  />
                  {tr("Word-level alignment (Whisper large-v3-turbo)")}
                </label>
              </div>
              <div className="st-field">
                <span className="st-field-label">{tr("Local recording (.wav / .mp3)")}</span>
                <label className="st-btn st-btn-sm" style={{ width: "fit-content", cursor: "pointer" }}>
                  <Mic className="ico-p" />
                  {tr("Load recorded voice-over")}
                  <input type="file" accept="audio/*" hidden onChange={handleAudioFile} />
                </label>
                <span style={{ fontSize: 12, color: "var(--st-subtle)" }}>
                  {audioFileName || tr("No take uploaded · using the default voice profile")}
                </span>
              </div>
            </div>
          )}

          {variation.voice?.mode === "elevenlabs" && (
            <div className="st-grid-3">
              <label className="st-field">
                <span className="st-field-label">{tr("ElevenLabs voice")}</span>
                <select
                  className="st-select"
                  value={variation.voice?.voiceId || "jonas"}
                  onChange={e => update({ voice: { ...variation.voice, voiceId: e.target.value,
                    name: ELEVEN_VOICES().find(v => v.id === e.target.value)?.nome || variation.voice.name } })}
                >
                  <ValorDoSeletor />
                  {variation.voice.voiceId && !ELEVEN_VOICES().some(v => v.id === variation.voice.voiceId) &&
                    <option value={variation.voice.voiceId}>{variation.voice.name || tr("Linked voice")}</option>}
                  {ELEVEN_VOICES().map(v => (
                    <option key={v.id} value={v.id}>{v.nome} {tr("· sample")}</option>
                  ))}
                </select>
              </label>
              <label className="st-field">
                <div className="st-field-head">
                  <span className="st-field-label">{tr("Stability")}</span>
                  <span className="st-field-counter">{Math.round((variation.voice?.stability ?? 0.5) * 100)}%</span>
                </div>
                <input
                  type="range"
                  className="st-range"
                  min={0.1}
                  max={0.95}
                  step={0.05}
                  value={variation.voice?.stability ?? 0.5}
                  onChange={e => update({ voice: { ...variation.voice, stability: Number(e.target.value) } })}
                />
              </label>
              <label className="st-field">
                <div className="st-field-head">
                  <span className="st-field-label">{tr("Style / Expression")}</span>
                  <span className="st-field-counter">{Math.round((variation.voice?.style ?? 0.4) * 100)}%</span>
                </div>
                <input
                  type="range"
                  className="st-range"
                  min={0.05}
                  max={0.95}
                  step={0.05}
                  value={variation.voice?.style ?? 0.4}
                  onChange={e => update({ voice: { ...variation.voice, style: Number(e.target.value) } })}
                />
              </label>
            </div>
          )}

          <div className="st-grid-2">
            <label className="st-field">
              <span className="st-field-label">{tr("Music track")}</span>
              <select
                className="st-select"
                value={variation.audio?.trackId || ""}
                onChange={e => update({ audio: { ...variation.audio, trackId: e.target.value } })}
              >
                <option value="">{variation.montagem?.trilha ? tr("Local soundtrack") : tr("No sample music")}</option>
                {audioTracks.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.nome} ({t.bpm} BPM · {t.origem})
                  </option>
                ))}
              </select>
            </label>

            <div className="st-field">
              <span className="st-field-label">{tr("Beat / Drop sync")}</span>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <button type="button" className="st-btn st-btn-sm" onClick={handleDetectDrop} disabled={!variation.audio?.trackId}>
                  <Sparkles className="ico-p" />
                  {tr("Simulate beat")}
                </button>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                  <input
                    type="checkbox"
                    checked={!!variation.audio?.musicOnlyOnDrop}
                    onChange={e => update({ audio: { ...variation.audio, musicOnlyOnDrop: e.target.checked } })}
                  />
                  {tr("Start music on the drop")}
                </label>
              </div>
            </div>
          </div>

          <AudioWaveform samples={audioSamples} dropSec={Number(variation.audio?.dropSec ?? variation.cutSec ?? 2.6)} />

          <div className="st-kpi-strip">
            <div className="st-kpi-cell">
              <span className="st-kpi-label">{tr("Master target")}</span>
              <span className="st-kpi-value">{Number(variation.audio?.masterLufs ?? -14.0).toFixed(1)} LUFS</span>
            </div>
            <div className="st-kpi-cell">
              <span className="st-kpi-label">True Peak</span>
              <span className="st-kpi-value">{Number(variation.audio?.truePeakDbfs ?? -1.2).toFixed(1)} dBFS</span>
            </div>
            <div className="st-kpi-cell">
              <span className="st-kpi-label">Sidechain Ducking</span>
              <span className="st-kpi-value">{variation.audio?.duckingDb ?? -9} dB</span>
            </div>
            <div className="st-kpi-cell">
              <span className="st-kpi-label">{tr("Drop synced")}</span>
              <span className="st-kpi-value">{Number(variation.audio?.dropSec ?? 2.6).toFixed(1)}s</span>
            </div>
          </div>
        </section>
      )}

      {/* ABA 5 · DESTINO & COMPLIANCE */}
      {tab === "destino" && (
        <section className="st-panel-box" aria-label={tr("Distribution and Meta/TikTok compliance")}>
          <div className="st-grid-2">
            <div className="st-field">
              <span className="st-field-label">{tr("Cut destination")}</span>
              <div className="st-segmented">
                <button
                  type="button"
                  aria-pressed={variation.destination === "organico"}
                  onClick={() =>
                    update({
                      destination: "organico",
                      ctaStyle: "link_pill",
                      ctaText: "🔗 LINK NA BIO",
                    })
                  }
                >
                  {tr("Organic (Reels / TikTok)")}
                </button>
                <button
                  type="button"
                  aria-pressed={variation.destination === "meta_ads"}
                  onClick={() =>
                    update({
                      destination: "meta_ads",
                      ctaStyle: "barra_branca",
                      ctaText: "toca aqui embaixo 👇",
                    })
                  }
                >
                  {tr("Meta / TikTok Ads (paid)")}
                </button>
              </div>
              <span style={{ fontSize: 12, color: "var(--st-subtle)" }}>
                {tr("Paid ads use a native white banner instead of the link badge, create 9:16 and 4:5 versions and enable strict policy checks.")}
              </span>
            </div>

            <div className="st-field">
              <span className="st-field-label">{tr("Synthetic media disclosure (Meta/TikTok)")}</span>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 8, height: 34, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={!!variation.selfAiDisclosure}
                  onChange={e => update({ selfAiDisclosure: e.target.checked })}
                />
                {tr("self_ai_disclosure enabled (required for Higgsfield or ElevenLabs)")}
              </label>
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--st-border)", paddingTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>{tr("Meta ad copy (5 fields) and UTM tracking")}</span>
              <span className="st-mono" style={{ fontSize: 11, color: "var(--st-subtle)" }}>copy-meta.json</span>
            </div>

            {[
              { key: "textoCurto", label: tr("1. Short primary text"), value: metaCopy.textoCurto },
              { key: "textoLongo", label: tr("2. Long primary text"), value: metaCopy.textoLongo },
              { key: "headline1", label: tr("3. Headline"), value: metaCopy.headline1 },
              { key: "headline2", label: tr("4. Alternate headline"), value: metaCopy.headline2 },
              { key: "descricao", label: tr("5. Link description"), value: metaCopy.descricao },
              { key: "utmUrl", label: tr("URL with automatic UTM tags"), value: metaCopy.utmUrl },
            ].map(item => (
              <div
                key={item.key}
                className="st-bloco-leitura"
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr) auto",
                  gap: 10,
                  alignItems: "start",
                  padding: "8px 10px",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div className="st-field-label" style={{ marginBottom: 2 }}>{item.label}</div>
                  <div
                    className={item.key === "utmUrl" ? "st-mono" : ""}
                    style={{ fontSize: 12, color: "var(--st-text)", whiteSpace: "pre-line", wordBreak: "break-word" }}
                  >
                    {item.value}
                  </div>
                </div>
                <button
                  type="button"
                  className="st-btn st-btn-sm"
                  onClick={() => handleCopy(item.key, item.value)}
                  aria-label={tr("Copy {0}", item.label)}
                >
                  {copiedKey === item.key ? <Check className="ico-p" /> : <Copy className="ico-p" />}
                  {copiedKey === item.key ? tr("Copied") : tr("Copy")}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
      </div>
    </div>
  );
}
