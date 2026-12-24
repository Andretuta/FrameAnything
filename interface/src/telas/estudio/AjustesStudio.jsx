import { tr, locale } from "../../i18n/locale.js";
import { caminhoDe } from "../rotas.js";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Cpu, RotateCcw, Save, Sliders } from "lucide-react";
import { api } from "../../api.js";
import { fetchAdsState, mensagemDeErro, navigateTransition } from "./studioApi.js";
import { Aviso } from "./ControlesIA.jsx";
import Wordmark from "./Wordmark.jsx";
import { abrirGravacao } from "../../studio/gravacao.js";
import { avisoAtivo, configurarAviso } from "../../studio/sonsEstudio.js";

function EncerrarEstudio() {
  const modal = useRef(null);
  const [falha, avisar] = useState("");
  const [fechando, iniciar] = useState(false);
  async function fechar() {
    iniciar(true);
    try {
      await api("/api/studio/sistema/encerrar", { confirmar: true });
      location.replace("/encerrado?lang=" + locale());
    } catch (e) {
      avisar(e.message || tr("Couldn’t quit the app."));
      iniciar(false);
    }
  }
  return <>
    <button type="button" className="st-btn" onClick={() => { avisar(""); modal.current.showModal(); }}>{tr("Quit FrameAnything")}</button>
    <dialog ref={modal} className="st-dialog" aria-labelledby="st-fechar-titulo">
      <div className="st-panel-box">
        <h2 id="st-fechar-titulo">{tr("Quit the app?")}</h2>
        <p>{tr("This stops the local server for every tab. Save your edits and finish any uploads before quitting.")}</p>
        {falha && <p role="alert">{falha}</p>}
        <div className="st-grv-comandos">
          <button className="st-btn" type="button" disabled={fechando} onClick={()=>modal.current.close()}>{tr("Cancel")}</button>
          <button className="st-btn st-btn-primary" type="button" disabled={fechando} onClick={fechar}>{tr("Quit")}</button>
        </div>
      </div>
    </dialog>
  </>;
}

export default function AjustesStudio({ ir, mov }) {
  const [som, definirSom] = useState(avisoAtivo);
  const [falhaSom, erroSom] = useState("");
  const [config, setConfig] = useState(null);
  const [maquina, setMaquina] = useState(null);
  const [novidades, setNovidades] = useState(null);
  const [variations, setVariations] = useState([]);
  const [realPct, setRealPct] = useState(40);
  const [motionPct, setMotionPct] = useState(20);
  const [feedback, setFeedback] = useState("");
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");
  const [salvando, gravar] = useState(false);
  const [tentativa, repetir] = useState(0);

  useEffect(() => {
    let alive = true;
    setErro("");
    setLoading(true);
    Promise.all([
      api("/api/config"),
      api("/api/perfil-maquina"),
      api("/api/studio/updates").catch(() => null),
      fetchAdsState(),
    ])
      .then(([cfg, perf, nov, adsState]) => {
        if (!alive) return;
        setConfig(cfg || {});
        setMaquina(perf?.maquina || null);
        setNovidades(nov || null);
        setVariations(adsState?.variations || []);
        setRealPct(cfg?.mistura?.realPct ?? 40);
        setMotionPct(cfg?.mistura?.motionPct ?? 20);
      })
      .catch(e => { if (alive) setErro(mensagemDeErro(e)); })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, [tentativa]);

  const iaPct = Math.max(0, 100 - realPct - motionPct);

  const salvarMistura = async (r = realPct, m = motionPct) => {
    const ia = Math.max(0, 100 - r - m);
    gravar(true);
    setFeedback("");
    setErro("");
    try {
      const atualizado = await api("/api/config", { mistura: { realPct: r, motionPct: m, iaPct: ia } });
      setRealPct(atualizado.mistura.realPct);
      setMotionPct(atualizado.mistura.motionPct);
      setFeedback(tr("Saved for future scenes. {0}% footage, {1}% animation and {2}% AI.", r, m, ia));
    } catch (e) { setErro(mensagemDeErro(e)); }
    finally { gravar(false); }
  };

  if (loading) return <p className="st-subtitle" role="status">{tr("Loading studio preferences…")}</p>;
  if (!config) return <Aviso erro={erro} repetir={() => repetir(n => n + 1)} />;

  const concluidas = variations.filter(v => v.status === "pronto").length;
  const bloqueados = variations.filter(v => !v.qa?.canExport).length;

  return (
    <div className="st-ajustes">
      <div className="st-contas-topo">
        <div>
          <h2>{tr("Campaign queue")}</h2>
          <p>{tr("View the Cinetic queue, play completed videos and download files from this computer.")}</p>
        </div>
        <div className="st-actions">
          <button className="st-btn st-btn-primary" type="button" onClick={()=>abrirGravacao()}>{tr("Exports")}</button>
          <button className="st-btn" onClick={() => navigateTransition(ir, caminhoDe("campanhas"))}>{tr("Open campaigns")} <ArrowRight size={14} /></button>
        </div>
      </div>
      <Aviso erro={erro} aviso={feedback} dispensar={() => setErro("")} />

      <section className="st-kpi-strip" aria-label={tr("Queue and hardware overview")}>
        <div className="st-kpi-cell">
          <span className="st-kpi-label">{tr("Cuts in this batch")}</span>
          <span className="st-kpi-value st-mono">{variations.length}</span>
          <span className="st-kpi-note">{concluidas} {concluidas === 1 ? tr("simulation complete") : tr("simulations complete")} · {bloqueados} {bloqueados === 1 ? tr("blocked cut") : tr("blocked cuts")}</span>
        </div>
        <div className="st-kpi-cell">
          <span className="st-kpi-label">{tr("Graphics card")}</span>
          <span className="st-kpi-value" style={{ fontSize: 16 }}>{maquina?.gpu_nome || tr("GPU information unavailable")}</span>
          <span className="st-kpi-note st-mono">{maquina ? (maquina.vram_mb ? maquina.vram_mb+tr(" MB of video memory · "):"")+maquina.ram_gb+tr(" GB RAM") : tr("Available in local mode")}</span>
        </div>
        <div className="st-kpi-cell">
          <span className="st-kpi-label">{tr("Media mix")}</span>
          <span className="st-kpi-value st-mono">{realPct}% / {motionPct}%</span>
          <span className="st-kpi-note">{tr("Footage · Animation (")}{iaPct}{tr("% AI)")}</span>
        </div>
        <div className="st-kpi-cell">
          <span className="st-kpi-label">{tr("App version")}</span>
          <span className="st-kpi-value st-mono">{novidades?.version ? "v" + novidades.version : tr("Unavailable")}</span>
          <span className="st-kpi-note"><Wordmark /> · {tr("Local video studio")}</span>
        </div>
      </section>

      <div className="st-grid-2">
        <section className="st-panel-box" aria-label={tr("Studio media mix")}>
          <div className="st-ajustes-linha">
            <h2 style={{ fontSize: 15, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Sliders className="ico-p" style={{ color: "var(--st-accent)" }} />
              {tr("Scene media")}
            </h2>
            <button type="button" className="st-btn st-btn-sm" disabled={salvando} onClick={() => salvarMistura(40, 20)}>
              <RotateCcw className="ico-p" />
              {tr("Default 40/20")}
            </button>
          </div>
          <p style={{ fontSize: 12, color: "var(--st-muted)" }}>
            {tr("The assistant uses this mix when suggesting scenes. Existing cuts stay as they are.")}
          </p>

          <label className="st-field">
            <div className="st-field-head">
              <span className="st-field-label">{tr("Real footage")}</span>
              <span className="st-field-counter">{realPct}%</span>
            </div>
            <input
              type="range" disabled={salvando}
              className="st-range"
              min={10}
              max={80}
              step={5}
              value={realPct}
              onChange={e => {
                setFeedback("");
                const next = Number(e.target.value);
                setRealPct(next);
                if (next + motionPct > 100) setMotionPct(100 - next);
              }}
            />
          </label>

          <label className="st-field">
            <div className="st-field-head">
              <span className="st-field-label">{tr("Animation")}</span>
              <span className="st-field-counter">{motionPct}%</span>
            </div>
            <input
              type="range" disabled={salvando}
              className="st-range"
              min={0}
              max={Math.min(50, 100 - realPct)}
              step={5}
              value={motionPct}
              onChange={e => { setFeedback(""); setMotionPct(Number(e.target.value)); }}
            />
          </label>

          <div className="st-ajustes-linha">
            <span className="st-mono" style={{ fontSize: 12, color: "var(--st-muted)" }}>
              {tr("AI clips ·")} <strong>{iaPct}%</strong>
            </span>
            <button type="button" className="st-btn st-btn-primary st-btn-sm" disabled={salvando} onClick={() => salvarMistura(realPct, motionPct)}>
              <Save className="ico-p" />
              {salvando ? tr("Saving…") : tr("Save mix")}
            </button>
          </div>
        </section>

        <section className="st-panel-box" aria-label={tr("Interface and storage")}>
          <h2 style={{ fontSize: 15, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Cpu className="ico-p" />
            {tr("Interface and storage")}
          </h2>

          <div className="st-field">
            <span className="st-field-label">{tr("Interface animations")}</span>
            <div className="st-segmented" role="group" aria-label={tr("Animation preference")}>
              <button type="button" aria-pressed={mov.modo === "sistema"} onClick={() => mov.definir("sistema")}>
                {tr("Use system setting")}
              </button>
              <button type="button" aria-pressed={mov.modo === "sempre"} onClick={() => mov.definir("sempre")}>
                {tr("Always on")}
              </button>
              <button type="button" aria-pressed={mov.modo === "nunca"} onClick={() => mov.definir("nunca")}>
                {tr("Reduce motion")}
              </button>
            </div>
          </div>

          <label className="st-som-fila">
            <input type="checkbox" checked={som} onChange={e=>{
              try { configurarAviso(e.target.checked); definirSom(e.target.checked); erroSom(""); }
              catch { erroSom(tr("Couldn’t save the sound preference in this browser.")); }
            }}/>
            {tr("Play a sound when exports and simulations finish")}
          </label>
          {falhaSom && <small role="alert">{falhaSom}</small>}
          <div style={{ fontSize: 12, color: "var(--st-muted)", display: "flex", flexDirection: "column", gap: 6 }}>
            <div>{maquina?.pacote === "portatil" ? tr("Portable edition · projects in Dados next to the app") :
              maquina?.pacote === "instalado" ? tr("Installed app · projects in your user data folder") :
              tr("Studio projects · local data folder")}</div>
            {maquina?.cpu_nucleos && <div>{tr("Logical processors ·")} <span className="st-mono">{maquina.cpu_nucleos}</span></div>}
            {maquina?.driver && <div>{tr("NVIDIA driver ·")} <span className="st-mono">{maquina.driver}</span></div>}
            {maquina?.vram_livre_mb!=null && <div>{tr("Available video memory ·")} <span className="st-mono">{maquina.vram_livre_mb} MB</span></div>}
          </div>
          {maquina?.pacote && <EncerrarEstudio/>}
        </section>
      </div>

      {novidades?.notes && (
        <section className="st-panel-box st-app-preferences" aria-label={tr("Release notes")}>
          <div className="st-pref-row">
            <div>
              <h2>{tr("What’s new in {0}", "FrameAnything " + novidades.version)}</h2>
              <ul className="st-pref-notes">
                {novidades.notes[locale()].map(item => <li key={item}>{item}</li>)}
              </ul>
            </div>
            <a className="st-btn" href="#/configuracoes/aplicativo">{tr("Language and updates")} <ArrowRight size={15} aria-hidden /></a>
          </div>
        </section>
      )}
    </div>
  );
}
