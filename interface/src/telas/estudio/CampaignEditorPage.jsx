import PrimeiroVideo from "./PrimeiroVideo.jsx";
import { tr, studioLabel } from "../../i18n/locale.js";
import { useCampanha } from "./useCampanha.js";
import { caminhoDe } from "../rotas.js";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Layers, MessageCircle, PlayCircle, Wrench } from "lucide-react";
import { Film } from "lucide-react";
import { abrirGravacao } from "../../studio/gravacao.js";
import { alterarEstilo, autoFixVariation, edicoes, navigateTransition } from "./studioApi.js";
import { juntarMudancas } from "../../studio/mudancas.js";
import { quantidadeCenas } from "../../i18n/display.js";
import PreviewPlayer from "./PreviewPlayer.jsx";
import MontagemStudio from "./MontagemStudio.jsx";
import InspectorPanel from "./InspectorPanel.jsx";
import Separador from "./Separador.jsx";

function comEdicoes(data) {
  return { ...data, variations: data.variations.map(v => juntarMudancas(v, edicoes.pendente(v.id))) };
}

export default function AdEditorPage({ params, ir, revisaoLote, movimento, editarNoChat }) {
  const [activeId, setActiveId] = useState(params?.id || "ad-02");
  const [saving, setSaving] = useState(false);
  const [renderStage, setRenderStage] = useState("");
  const [renderPct, setRenderPct] = useState(0);
  const [erroSalvar, setErroSalvar] = useState(false);
  const simulacao = useRef(null);
  const [simulando, setSimulando] = useState(false);
  const [restaurando, setRestaurando] = useState(false);
  useEffect(() => () => simulacao.current?.close(), []);

  const { state, setState, loadError, loadState } = useCampanha(revisaoLote, data => {
    setActiveId(id => params?.id || (data.variations.some(v => v.id === id) ? id : data.variations[1]?.id || data.variations[0]?.id));
    return comEdicoes(data);
  });

  useEffect(() => {
    if (!activeId) return;
    const sair = edicoes.assinar(activeId, evento => {
      setSaving(evento.salvando);
      setErroSalvar(!!evento.erro);
      if (evento.state) {
        setState(comEdicoes(evento.state));
      }
    });
    const descarregar = () => { edicoes.enviar(activeId); };
    window.addEventListener("pagehide", descarregar);
    return () => {
      window.removeEventListener("pagehide", descarregar);
      sair();
      descarregar();
    };
  }, [activeId, setState]);

  const variation = state?.variations?.find(v => v.id === activeId);
  const carregado = !!state;

  useEffect(() => {
    if (!carregado) return;
    try {
      const chave = "estudio.estilos.destino";
      if (variation?.id) sessionStorage.setItem(chave, variation.id);
      else if (sessionStorage.getItem(chave) === params?.id) sessionStorage.removeItem(chave);
    } catch { /* modo privado */ }
  }, [variation?.id, carregado, params?.id]);

  async function desfazerEstilo() {
    if (restaurando || simulando) return;
    setRestaurando(true);
    try {
      const res = await alterarEstilo(variation.id, "desfazer", undefined, variation.montagem.instancia);
      setState(prev => ({ ...prev, variations: prev.variations.map(v => v.id === res.variation.id ? res.variation : v) }));
      setRenderStage("");
    } catch (e) { setRenderStage(e.message); setRenderPct(0); }
    finally { setRestaurando(false); }
  }

  const handleLocalChange = patch => {
    if (!variation) return;
    setState(prev => ({
      ...prev,
      variations: prev.variations.map(v => v.id === variation.id ? juntarMudancas(v, patch) : v),
    }));
    edicoes.editar(variation.id, patch);
  };

  const handleAutoFix = async () => {
    if (!variation) return;
    if (!await edicoes.enviar(variation.id)) return;
    try {
      const res = await autoFixVariation(variation.id);
      if (res.state) setState(comEdicoes(res.state));
    } catch { setRenderStage(tr("Couldn’t fix this variation. Try again.")); }
  };

  const handleRenderSingle = () => {
    if (!variation || simulando) return;
    setSimulando(true);
    setRenderStage(tr("Starting simulation…"));
    setRenderPct(10);
    const es = new EventSource(`/api/studio/render-stream?ids=${encodeURIComponent(variation.id)}`);
    simulacao.current = es;
    es.addEventListener("progress", e => {
      const d = JSON.parse(e.data);
      setRenderPct(d.pct);
      setRenderStage(tr("Simulation · {0} · {1} ({2}%)", d.code, d.stage, d.pct));
    });
    es.addEventListener("skipped", e => {
      const d = JSON.parse(e.data);
      setRenderStage(tr("Blocked by {0}", d.reason));
      setRenderPct(0);
    });
    es.addEventListener("done", e => {
      const d = JSON.parse(e.data);
      setSimulando(false);
      if (d.state) setState(comEdicoes(d.state));
      if (d.rendered > 0) setRenderStage(tr("Simulation complete. No file was created."));
      else if (d.state) {
        setRenderStage(tr("Simulation failed. Check the variation and try again."));
        setRenderPct(0);
      }
      es.close();
    });
    es.onerror = () => {
      setSimulando(false);
      setRenderPct(0);
      setRenderStage(tr("Simulation interrupted. Try again."));
      es.close();
    };
  };

  if (loadError && !state) {
    return (
      <div className="st-page">
        <div className="st-panel-box" role="alert" style={{ alignItems: "flex-start" }}>
          <strong>{tr("Couldn’t load the live editor")}</strong>
          <p style={{ fontSize: 13, color: "var(--st-muted)" }}>{loadError}</p>
          <button type="button" className="st-btn st-btn-primary" onClick={() => navigateTransition(ir, caminhoDe("campanhas"))}>
            {tr("Back to Campaigns")}
          </button>
        </div>
      </div>
    );
  }

  if (state?.campaign.id === "camp-local" && !state.variations.length) return <PrimeiroVideo ir={ir} editor/>;
  if (state && !variation) {
    return <div className="st-page"><div className="st-panel-box" role="status">
      <p>{params?.id && state.variations?.length ? tr("This cut is no longer in the campaign. Choose another variation.")
        : tr("There are no variations to edit. Create scripts in chat or Campaigns.")}</p>
      <button className="st-btn" onClick={() => ir(caminhoDe("campanhas"))}>{tr("Back to Campaigns")}</button>
    </div></div>;
  }

  if (!state) {
    return (
      <div className="st-page">
        <div className="st-panel-box">{tr("Loading live editor…")}</div>
      </div>
    );
  }

  const inspector = {
    variation, campaign: state.campaign, clipLibrary: state.clipLibrary, proofRecordings: state.proofRecordings,
    audioTracks: state.audioTracks, onChange: handleLocalChange, onAutoFix: handleAutoFix,
    onStateRefresh: data => setState(comEdicoes(data)),
  };
  return (
    <div className="st-page st-editor">
      <header className="st-header st-editor-cabecalho">
        <button type="button" className="st-btn st-voltar" title={tr("Back to campaigns")} aria-label={tr("Back to campaigns")}
          onClick={() => navigateTransition(ir, caminhoDe("campanhas"))}><ArrowLeft size={17} /></button>
        <div className="st-header-copy">
          <h1 className="st-title" title={variation.nome}>{variation.nome}</h1>
          <p className="st-subtitle">
            {variation.montagemCompativel ? variation.montagem.nome + " · " + quantidadeCenas(variation.montagem.cenas.length)
              : tr("Level ") + variation.nivel + " · " + variation.template + " · " + studioLabel(variation.awareness) + " (" + variation.framework + ")"}
            {variation.motionStyleName && variation.motionStyleName !== variation.montagem?.nome &&
              <span className="st-visual-aplicado"><i style={{ backgroundColor: variation.typography.highlightColor }} />{variation.motionStyleName}</span>}
            <span className="st-salvo" role="status" aria-atomic="true" data-erro={!!erroSalvar}>
              {saving ? tr("Saving…") : erroSalvar ? tr("Unsaved") : tr("Changes saved")}
            </span>
          </p>
        </div>

        <div className="st-actions">
          <label className="st-editor-destino">
          <span aria-hidden="true">{variation.code}</span>
          <select
            className="st-select"
            aria-label={tr("Switch the variation open in the editor")}
            disabled={restaurando || simulando}
            value={variation.id}
            onChange={async e => {
              const proxima = e.target.value;
              if (await edicoes.enviar(variation.id)) navigateTransition(ir, `/ads/editor/${proxima}`);
            }}
          >
            {state.variations.map(v => (
              <option key={v.id} value={v.id}>
                {v.code} · {v.nome}
              </option>
            ))}
          </select>
          </label>

          <button type="button" className="st-btn" disabled={restaurando || simulando || !!erroSalvar}
            onClick={async () => {
              if (await edicoes.enviar(variation.id)) editarNoChat(variation.id);
            }}><MessageCircle size={15} />{tr("Edit in chat")}</button>
          {!variation.montagem && <button type="button" className="st-btn" onClick={async () => {
            if (await edicoes.enviar(variation.id)) navigateTransition(ir, "/estilos?criativo=" + variation.id);
          }}><Layers size={15} />{tr("Choose style")}</button>}
          {!variation.qa?.canExport && (
            <button type="button" className="st-btn" onClick={handleAutoFix}>
              <Wrench className="ico-p" />
              {tr("Fix issues")}
            </button>
          )}

          <button
            type="button"
            className="st-btn"
            onClick={handleRenderSingle}
            disabled={saving || erroSalvar || restaurando || simulando || !variation.qa?.canExport}
            title={!variation.qa?.canExport ? tr("Resolve issues before simulating the export") : tr("This won’t create a file")}
          >
            <PlayCircle className="ico-p" />
            {tr("Simulate export")}
          </button>
          <button type="button" className="st-btn st-btn-primary" disabled={saving || !!erroSalvar || restaurando || simulando}
            onClick={async ()=>{ if (await edicoes.enviar(variation.id)) abrirGravacao(variation.id); }}>
            <Film className="ico-p"/>{tr("Export MP4")}
          </button>
        </div>
      </header>

      {loadError && <div className="st-alert" role="alert">{loadError} <button className="st-btn" onClick={loadState}>{tr("Try again")}</button></div>}
      {erroSalvar && (
        <div className="st-alert st-alert-block" role="alert">
          <span>{tr("Couldn’t save. We’ll retry on your next edit.")}</span>
          <button type="button" className="st-btn st-btn-sm" onClick={() => edicoes.enviar(variation.id)}>{tr("Retry now")}</button>
        </div>
      )}
      {renderStage && (
        <div className="st-alert" role="status">
          <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
            <span className="st-mono" style={{ fontSize: 12 }}>{renderStage}</span>
            {renderPct > 0 && (
              <div className="st-progress-track" style={{ width: "100%" }}>
                <div className="st-progress-fill" style={{ width: `${renderPct}%` }} data-done={renderPct >= 100 ? "true" : "false"} />
              </div>
            )}
          </div>
          <button type="button" className="st-btn st-btn-sm st-btn-ghost" onClick={() => setRenderStage("")}>
            {tr("Close")}
          </button>
        </div>
      )}

      {variation.montagem && !variation.montagemCompativel &&
        <div className="st-alert st-alert-block" role="alert">{tr("This edit uses a different version. Your scenes are safe. The preview shows the basic script.")}</div>}
      {variation.montagemCompativel ?
        <MontagemStudio key={variation.montagem.instancia} {...inspector} ir={ir} desfazer={desfazerEstilo}
          ocupado={restaurando || simulando} /> :
      <div className="st-editor-grid">
        <PreviewPlayer movimentoReduzido={movimento.parado}
          variation={variation}
          clipLibrary={state.clipLibrary}
          proofRecordings={state.proofRecordings}
        />
        <Separador nome={tr("Preview width")} chave="estudio.editor.largura" variavel="--st-largura-palco"
          painel=".st-monitor-corpo" min={306} max={840} />
        <InspectorPanel {...inspector} />
      </div>}
    </div>
  );
}
