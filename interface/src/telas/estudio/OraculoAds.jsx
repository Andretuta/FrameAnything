import { tr } from "../../i18n/locale.js";
import ConfirmarRemocao from "./ConfirmarRemocao.jsx";
import { caminhoDe } from "../rotas.js";
import { useEffect, useState } from "react";
import { CheckCircle2, Compass, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { api } from "../../api.js";
import { generateAndromeda, navigateTransition } from "./studioApi.js";

export default function OraculoAds({ ir }) {
  const [canais, setCanais] = useState([]);
  const [ativoId, setAtivoId] = useState("");
  const [novoNome, setNovoNome] = useState("");
  const [novaPlataforma, setNovaPlataforma] = useState("Meta Ads Library");
  const [novoNicho, setNovoNicho] = useState("");
  const [notaTitulo, setNotaTitulo] = useState("");
  const [notaTexto, setNotaTexto] = useState("");
  const [feedback, setFeedback] = useState("");
  const [falha, setFalha] = useState("");
  const [remocao, setRemocao] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let alive = true;
    api("/api/oraculo/canais")
      .then(res => {
        if (!alive) return;
        const lista = Array.isArray(res?.canais) ? res.canais : [];
        setCanais(lista);
        const preferido = lista.find(c => c.id !== "canal-principal") || lista[0];
        if (preferido) setAtivoId(preferido.id);
      })
      .catch(err => {
        if (alive) setErro(err?.message || tr("Couldn’t load reference channels."));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, []);

  const canalAtivo = canais.find(c => c.id === ativoId) || canais[0] || null;

  const adicionarCanal = async e => {
    e.preventDefault();
    const nome = novoNome.trim();
    if (!nome) return;
    if (busy) return;
    setBusy(true);
    setFalha("");
    setFeedback("");
    try {
      const id = `ref-${Date.now()}`;
      const registro = {
        id,
        name: nome,
        platform: novaPlataforma,
        color: "amber",
        stage: "active",
        posts: [],
        notes: [],
        folders: ["Hooks", tr("Examples")],
        briefing: {
          niche: novoNicho.trim() || nome,
          audience: tr("Buyers in Brazil"),
          tone: tr("Direct, grounded in real examples and free of jargon"),
          guidelines: tr("9:16 and 4:5 · Hook within 2.8s · Safe area on."),
          references: tr("{0} · Manually added reference", novaPlataforma),
        },
        logins: [],
        createdAt: new Date().toISOString(),
        revision: null,
      };
      const res = await api("/api/oraculo/canais/adicionar", { canais: [registro] });
      const salvo = res?.canais?.[0] || registro;
      setCanais(prev => [...prev, salvo]);
      setAtivoId(salvo.id);
      setNovoNome("");
      setNovoNicho("");
      setFeedback(tr("Added “{0}” to References.", salvo.name));
    } catch (e) {
      setFalha(e.message || tr("Couldn’t complete this action. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const salvarNota = async e => {
    e.preventDefault();
    if (!canalAtivo || !notaTitulo.trim()) return;
    if (busy) return;
    setBusy(true);
    setFalha("");
    setFeedback("");
    try {
      const atualizado = {
        ...canalAtivo,
        notes: [
          {
            id: `n-${Date.now()}`,
            title: notaTitulo.trim(),
            body: notaTexto.trim() || tr("Hook pattern saved for batch use."),
          },
          ...(canalAtivo.notes || []),
        ],
      };
      const res = await api("/api/oraculo/gravar", { registro: atualizado });
      const salvo = res?.registro || atualizado;
      setCanais(prev => prev.map(c => (c.id === salvo.id ? salvo : c)));
      setNotaTitulo("");
      setNotaTexto("");
      setFeedback(tr("Saved hook note in “{0}” (revision #{1}).", salvo.name, salvo.revision));

    } catch (e) {
      setFalha(e.message || tr("Couldn’t complete this action. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const salvarBriefing = campoPatch => {
    if (!canalAtivo) return;
    const atualizado = {
      ...canalAtivo,
      briefing: { ...(canalAtivo.briefing || {}), ...campoPatch },
    };
    setCanais(prev => prev.map(c => (c.id === atualizado.id ? atualizado : c)));
  };

  const persistirBriefing = async () => {
    if (!canalAtivo) return;
    if (busy) return;
    setBusy(true);
    setFalha("");
    setFeedback("");
    try {
      const res = await api("/api/oraculo/gravar", { registro: canalAtivo });
      const salvo = res?.registro || canalAtivo;
      setCanais(prev => prev.map(c => (c.id === salvo.id ? salvo : c)));
      setFeedback(tr("Saved channel brief for “{0}” (revision #{1}).", salvo.name, salvo.revision));
    } catch (e) {
      setFalha(e.message || tr("Couldn’t complete this action. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const apagarCanal = async id => {
    if (busy) return;
    setBusy(true);
    setFalha("");
    setFeedback("");
    try {
      await api(`/api/oraculo/canais/${encodeURIComponent(id)}/apagar`, {});
      const restantes = canais.filter(c => c.id !== id);
      setCanais(restantes);
      if (ativoId === id) setAtivoId(restantes[0]?.id || "");
      setFeedback(tr("Reference removed."));
    } catch (e) {
      setFalha(e.message || tr("Couldn’t complete this action. Try again."));
    } finally { setBusy(false); }
  };

  const transformarEmLote = async () => {
    if (!canalAtivo) return;
    if (busy) return;
    setBusy(true);
    setFalha("");
    setFeedback("");
    try {
      const tema = canalAtivo.briefing?.niche || canalAtivo.name;
      await generateAndromeda(tema);
      setFeedback(tr("Created five Andromeda angles from “{0}”. Opening Campaigns…", tema));
      navigateTransition(ir, caminhoDe("campanhas"));
    } catch (e) {
      setFalha(e.message || tr("Couldn’t complete this action. Try again."));
    } finally {
      setBusy(false);
    }
  };

  if (erro) {
    return (
      <div className="st-page">
        <div className="st-panel-box" role="alert">
          <strong>{tr("Couldn’t load References.")}</strong> {erro}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="st-page">
        <div className="st-panel-box">{tr("Loading references…")}</div>
      </div>
    );
  }

  return (
    <div className="st-page st-recursos st-oraculo">
      <header className="st-header">
        <div className="st-header-copy">
          <h1 className="st-title">{tr("Reference library")}</h1>
          <p className="st-subtitle">{tr("Organize examples from Meta, TikTok and your own channels to create variations.")}</p>
        </div>

        <div className="st-actions">
          <button
            type="button"
            className="st-btn st-btn-primary"
            disabled={!canalAtivo || busy}
            onClick={transformarEmLote}
          >
            <Sparkles className="ico-p" />
            {tr("Generate 5 angles")}
          </button>
        </div>
      </header>

      {remocao && <ConfirmarRemocao tipo="referência" nome={remocao.name} cancelar={() => setRemocao(null)}
        confirmar={() => { setRemocao(null); apagarCanal(remocao.id); }} />}
      {falha && <div className="st-alert st-alert-block" role="alert">{falha}
        <button type="button" className="st-btn st-btn-sm" onClick={() => setFalha("")}>{tr("Close")}</button>
      </div>}
      {feedback && !falha && (
        <div className="st-alert" role="status" data-testid="oraculo-feedback-banner">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <CheckCircle2 className="ico-p" style={{ color: "var(--st-pass)" }} />
            {feedback}
          </span>
          <button type="button" className="st-btn st-btn-sm st-btn-ghost" onClick={() => setFeedback("")}>
            {tr("Close")}
          </button>
        </div>
      )}

      <div className="st-split-layout">
        {/* Lista de Canais / Bibliotecas Monitoradas */}
        <aside className="st-panel-box" aria-label={tr("Channels and reference libraries")}>
          <h2 style={{ fontSize: 14, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Compass className="ico-p" style={{ color: "var(--st-accent)" }} />
            {tr("Libraries (")}{canais.length})
          </h2>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {canais.map(c => (
              <div
                key={c.id}
                className="st-clip-item"
                data-selected={canalAtivo?.id === c.id ? "true" : "false"}
                style={{ cursor: "pointer" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <button
                    type="button"
                    aria-pressed={canalAtivo?.id === c.id}
                    onClick={() => setAtivoId(c.id)}
                    style={{
                      textAlign: "left",
                      flex: 1,
                      fontWeight: 700,
                      fontSize: 13,
                      color: "var(--st-text)",
                    }}
                  >
                    {c.name}
                  </button>
                  {canais.length > 1 && (
                    <button
                      type="button"
                      className="st-btn st-btn-sm st-btn-ghost"
                      aria-label={tr("Remove reference {0}", c.name)}
                      disabled={busy} onClick={() => setRemocao(c)}
                      style={{ padding: "0 6px" }}
                    >
                      <Trash2 className="ico-p" />
                    </button>
                  )}
                </div>
                <span style={{ fontSize: 11, color: "var(--st-subtle)" }}>
                  {c.platform || tr("Reference")} · {(c.notes || []).length} {tr("notes · rev #")}{c.revision || 1}
                </span>
              </div>
            ))}
          </div>

          <form onSubmit={adicionarCanal} style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 10, borderTop: "1px solid var(--st-border)" }}>
            <span className="st-field-label">{tr("Add library or channel")}</span>
            <input
              type="text"
              className="st-input"
              placeholder={tr("For example, Meta Ads · Supplements")}
              value={novoNome}
              onChange={e => setNovoNome(e.target.value)}
            />
            <select
              className="st-select"
              aria-label={tr("Reference platform")}
              value={novaPlataforma}
              onChange={e => setNovaPlataforma(e.target.value)}
            >
              <option value="Meta Ads Library">Meta Ads Library</option>
              <option value="TikTok Ads">TikTok Creative Center</option>
              <option value="YouTube Shorts">YouTube Shorts</option>
              <option value="Instagram Reels">Instagram Reels</option>
            </select>
            <input
              type="text"
              className="st-input"
              placeholder={tr("Main niche (optional)")}
              value={novoNicho}
              onChange={e => setNovoNicho(e.target.value)}
            />
            <button type="submit" className="st-btn" disabled={!novoNome.trim() || busy}>
              <Plus className="ico-p" />
              {tr("Save reference")}
            </button>
          </form>
        </aside>

        {/* Detalhe do Canal Ativo: Ficha + Swipe File de Hooks */}
        {canalAtivo ? (
          <section style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="st-panel-box">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <h2 style={{ fontSize: 16, fontWeight: 700 }}>{canalAtivo.name}</h2>
                  <p style={{ fontSize: 12, color: "var(--st-muted)" }}>
                    {canalAtivo.platform} · {canalAtivo.briefing?.references || tr("Brief for batch creation")}
                  </p>
                </div>
                <button type="button" className="st-btn st-btn-sm" disabled={busy} onClick={persistirBriefing}>
                  <Save className="ico-p" />
                  {tr("Save brief")}
                </button>
              </div>

              <div className="st-grid-2">
                <label className="st-field">
                  <span className="st-field-label">{tr("Niche or offer")}</span>
                  <input
                    type="text"
                    className="st-input"
                    value={canalAtivo.briefing?.niche || ""}
                    onChange={e => salvarBriefing({ niche: e.target.value })}
                  />
                </label>
                <label className="st-field">
                  <span className="st-field-label">{tr("Target audience")}</span>
                  <input
                    type="text"
                    className="st-input"
                    value={canalAtivo.briefing?.audience || ""}
                    onChange={e => salvarBriefing({ audience: e.target.value })}
                  />
                </label>
                <label className="st-field">
                  <span className="st-field-label">{tr("Tone and pacing")}</span>
                  <textarea rows={2}
                    className="st-textarea"
                    value={canalAtivo.briefing?.tone || ""}
                    onChange={e => salvarBriefing({ tone: e.target.value })}
                  />
                </label>
                <label className="st-field">
                  <span className="st-field-label">{tr("Format and caption")}</span>
                  <textarea rows={2}
                    className="st-textarea"
                    value={canalAtivo.briefing?.guidelines || ""}
                    onChange={e => salvarBriefing({ guidelines: e.target.value })}
                  />
                </label>
              </div>
            </div>

            <div className="st-panel-box">
              <h3 style={{ fontSize: 15, fontWeight: 700 }}>{tr("Hooks and evidence")}</h3>
              <form onSubmit={salvarNota} className="st-grid-2" style={{ alignItems: "end" }}>
                <label className="st-field">
                  <span className="st-field-label">{tr("Note title")}</span>
                  <input
                    type="text"
                    className="st-input"
                    placeholder={tr("For example, compare prices in 2s")}
                    value={notaTitulo}
                    onChange={e => setNotaTitulo(e.target.value)}
                  />
                </label>
                <div className="st-oraculo-resumo">
                  <input
                    type="text"
                    className="st-input"
                    aria-label={tr("Note summary")}
                    placeholder={tr("Cut, text or evidence")}
                    value={notaTexto}
                    onChange={e => setNotaTexto(e.target.value)}
                  />
                  <button type="submit" className="st-btn st-btn-primary" disabled={!notaTitulo.trim() || busy}>
                    <Plus className="ico-p" />
                    {tr("Add note")}
                  </button>
                </div>
              </form>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {(canalAtivo.notes || []).length === 0 ? (
                  <p style={{ fontSize: 12, color: "var(--st-subtle)" }}>
                    {tr("No hook notes for this channel yet. Save the patterns that work above.")}
                  </p>
                ) : (
                  (canalAtivo.notes || []).map(nota => (
                    <div key={nota.id} className="st-oraculo-nota">
                      <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>{nota.title}</div>
                      <div style={{ fontSize: 12, color: "var(--st-muted)", lineHeight: 1.5 }}>{nota.body}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        ) : (
          <div className="st-panel-box">{tr("Select or add a reference.")}</div>
        )}
      </div>
    </div>
  );
}
