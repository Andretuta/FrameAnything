import { tr, studioLabel } from "../../i18n/locale.js";
import ConfirmarRemocao from "./ConfirmarRemocao.jsx";
import { useEffect, useMemo, useState } from "react";
import { BookMarked, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { api } from "../../api.js";

const CATEGORIAS = ["Todas", "Roteiro", "Policy", "Visual", "Áudio"];

const PRESETS = () => ([
  {
    nome: tr("Avoid agency jargon"),
    categoria: "Roteiro",
    texto: tr("Avoid phrases like “discover the secret”, “revolutionary” and “transform your life”. Use the everyday language of your audience."),
  },
  {
    nome: tr("Show real evidence within six seconds"),
    categoria: "Visual",
    texto: tr("Show a WhatsApp recording, the physical product or a redacted receipt before the six-second mark."),
  },
  {
    nome: tr("Keep text in the 4:5 safe area"),
    categoria: "Policy",
    texto: tr("Keep captions and calls to action between y = 285 and 1490 px so the 4:5 crop and Reels or TikTok controls don’t cover them."),
  },
]);

export default function AprendeuStudio() {
  const [regras, setRegras] = useState([]);
  const [filtro, setFiltro] = useState("Todas");
  const [nome, setNome] = useState("");
  const [categoria, setCategoria] = useState("Roteiro");
  const [texto, setTexto] = useState("");
  const [feedback, setFeedback] = useState("");
  const [falha, setFalha] = useState("");
  const [remocao, setRemocao] = useState(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let alive = true;
    api("/api/instrucoes")
      .then(lista => {
        if (alive) setRegras(Array.isArray(lista) ? lista : []);
      })
      .catch(err => {
        if (alive) setErro(err?.message || tr("Couldn’t load saved rules."));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, []);

  const filtradas = useMemo(() => {
    return regras.filter(r => filtro === "Todas" || (r.categoria || "Roteiro") === filtro);
  }, [regras, filtro]);

  const [ocupado, setOcupado] = useState(false);
  async function alterar(caminho, dados, aviso, limpar = false) {
    if (ocupado) return;
    setOcupado(true);
    setFalha("");
    setFeedback("");
    try {
      const res = await api("/api/instrucoes" + caminho, dados);
      if (Array.isArray(res?.itens)) setRegras(res.itens);
      if (limpar) { setNome(""); setTexto(""); }
      setFeedback(aviso);
    } catch (e) {
      setFalha(e.message || tr("Couldn’t update the rules. Try again."));
    } finally { setOcupado(false); }
  }
  const adicionarRegra = e => {
    e.preventDefault();
    if (nome.trim() && texto.trim()) alterar("", { nome: nome.trim(), categoria, texto: texto.trim() }, tr("New rule saved."), true);
  };
  const aplicarPreset = preset => alterar("", preset, tr("Rule “") + preset.nome + tr("” saved."));
  const alternarRegra = nome => alterar("/toggle", { nome }, tr("Rule “") + nome + tr("” updated."));
  const removerRegra = nome => alterar("/remover", { nome }, tr("Rule “") + nome + tr("” removed."));

  if (erro) {
    return (
      <div className="st-page">
        <div className="st-panel-box" role="alert">
          <strong>{tr("Couldn’t load rules.")}</strong> {erro}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="st-page">
        <div className="st-panel-box">{tr("Loading saved rules…")}</div>
      </div>
    );
  }

  return (
    <div className="st-page st-recursos st-regras">
      <header className="st-header">
        <div className="st-header-copy">
          <h1 className="st-title">{tr("Studio rules")}</h1>
          <p className="st-subtitle">{tr("The assistant receives active rules with your next message. Pause any you want to leave out and avoid including personal data.")}</p>
        </div>
      </header>

      {remocao && <ConfirmarRemocao tipo="regra" nome={remocao} cancelar={() => setRemocao(null)}
        confirmar={() => { setRemocao(null); removerRegra(remocao); }} />}
      {falha && <div className="st-alert st-alert-block" role="alert">{falha}
        <button type="button" className="st-btn st-btn-sm" onClick={() => setFalha("")}>{tr("Close")}</button>
      </div>}
      {feedback && !falha && (
        <div className="st-alert" role="status" data-testid="aprendeu-feedback-banner">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <CheckCircle2 className="ico-p" style={{ color: "var(--st-pass)" }} />
            {feedback}
          </span>
          <button type="button" className="st-btn st-btn-sm st-btn-ghost" onClick={() => setFeedback("")}>
            {tr("Close")}
          </button>
        </div>
      )}

      <section className="st-panel-box" aria-label={tr("Teach a new rule")}>
        <h2 style={{ fontSize: 15, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 8 }}>
          <BookMarked className="ico-p" style={{ color: "var(--st-accent)" }} />
          {tr("New rule")}
        </h2>

        <form onSubmit={adicionarRegra} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="st-grid-2">
            <label className="st-field">
              <span className="st-field-label">{tr("Rule name")}</span>
              <input
                type="text"
                className="st-input"
                placeholder={tr("For example, show the receipt within three seconds")}
                value={nome}
                maxLength={140}
                onChange={e => setNome(e.target.value)}
              />
            </label>
            <label className="st-field">
              <span className="st-field-label">{tr("Category")}</span>
              <select className="st-select" value={categoria} onChange={e => setCategoria(e.target.value)}>
                {CATEGORIAS.filter(c => c !== "Todas").map(c => (
                  <option key={c} value={c}>{studioLabel(c)}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="st-field">
            <span className="st-field-label">{tr("Instruction")}</span>
            <textarea
              className="st-textarea"
              style={{ minHeight: 68 }}
              placeholder={tr("Describe what the studio should always do or avoid in your cuts…")}
              value={texto}
              maxLength={2000}
              onChange={e => setTexto(e.target.value)}
            />
          </label>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {PRESETS().map(p => (
                <button key={p.nome} type="button" className="st-btn st-btn-sm" disabled={ocupado} onClick={() => aplicarPreset(p)}>
                  + {p.nome}
                </button>
              ))}
            </div>
            <button type="submit" className="st-btn st-btn-primary" disabled={ocupado || !nome.trim() || !texto.trim()}>
              <Plus className="ico-p" />
              {tr("Save rule")}
            </button>
          </div>
        </form>
      </section>

      <div className="st-toolbar">
        <div className="st-segmented" role="group" aria-label={tr("Filter rules by category")}>
          {CATEGORIAS.map(c => (
            <button key={c} type="button" aria-pressed={filtro === c} onClick={() => setFiltro(c)}>
              {studioLabel(c)}
            </button>
          ))}
        </div>
      </div>

      <section className="st-table-wrap st-regras-lista" aria-label={tr("Studio rules")}>
        <table className="st-table">
          <thead>
            <tr>
              <th style={{ width: 110 }}>{tr("Category")}</th>
              <th>{tr("Guidance")}</th>
              <th style={{ width: 120 }}>{tr("Status")}</th>
              <th style={{ width: 170, textAlign: "right" }}>{tr("Actions")}</th>
            </tr>
          </thead>
          <tbody>
            {filtradas.length === 0 && <tr><td colSpan={4}>{tr("No rules in this category.")}</td></tr>}
            {filtradas.map(r => {
              const ativa = r.ativa !== false;
              return (
                <tr key={r.nome}>
                  <td className="st-mono" style={{ fontSize: 12 }}>{studioLabel(r.categoria || "Roteiro")}</td>
                  <td>
                    <span className="st-row-title">{r.nome}</span>
                    <span className="st-row-meta">{r.texto}</span>
                  </td>
                  <td>
                    <span className={`st-status ${ativa ? "st-status-pass" : "st-status-neutral"}`}>
                      <span className="st-dot" />
                      {ativa ? tr("Active") : tr("Paused")}
                    </span>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <div style={{ display: "inline-flex", gap: 6 }}>
                      <button type="button" className="st-btn st-btn-sm" disabled={ocupado} onClick={() => alternarRegra(r.nome)}>
                        {ativa ? tr("Pause") : tr("Enable")}
                      </button>
                      <button
                        type="button"
                        className="st-btn st-btn-sm st-btn-ghost"
                        aria-label={tr("Remove rule {0}", r.nome)}
                        disabled={ocupado} onClick={() => setRemocao(r.nome)}
                      >
                        <Trash2 className="ico-p" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
