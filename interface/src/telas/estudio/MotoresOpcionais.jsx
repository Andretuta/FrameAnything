import { useEffect, useRef, useState } from "react";
import { Check, Download, RotateCcw } from "lucide-react";
import { tr } from "../../i18n/locale.js";
import { api } from "../../api.js";

const rota = "/api/studio/motores/opcionais";

function mensagem(m) {
  if (m.falha) {
    switch (m.falha) {
      case "ocupado": return tr("Another studio window is preparing this engine. Try again when it finishes.");
      case "espaco": return tr("Check free space and try again.");
      case "rede": return tr("Download interrupted. Retry to reuse files already received.");
      case "iniciar": return tr("The engine could not start on this computer.");
      case "integridade": return tr("File verification failed. This copy was not activated.");
      case "navegador": return tr("Install Chrome or Edge and verify again.");
      case "ffmpeg": return tr("Check FFmpeg and FFprobe on this computer.");
      case "memoria": return tr("Free up some memory by closing unused apps, then try again.");
      case "diagnostico": return tr("A required system check failed.");
      case "isolamento": return tr("This computer couldn’t isolate the engine, so it stays off. Your projects still work with Cinetic.");
      case "gpu": return tr("The test frame failed. Check graphics support.");
      case "ausente": return tr("The installed files are missing.");
      case "ambiente": return tr("The installation helper is unavailable.");
      default: return tr("Couldn’t prepare the files. Check access and try again.");
    }
  }
  switch (m.etapa) {
    case "preparando": return tr("Preparing files…");
    case "retomando": return tr("Resuming the download…") + (m.percentual ? " " + m.percentual + "%" : "");
    case "baixando": return tr("Downloading and unpacking…") + (m.percentual ? " " + m.percentual + "%" : "");
    case "integridade": return tr("Checking files…");
    case "verificando": return tr("Checking the engine…");
    case "quadro": return tr("Rendering a test frame…");
    case "verificado": return m.id === "raea" ? tr("Test frame passed.") : tr("Browser, Node.js and FFmpeg checks passed.");
    default: return m.instalada ? tr("Installed. Verify to check compatibility.") : "";
  }
}

export default function MotoresOpcionais() {
  const [estado, atualizar] = useState(null);
  const [erro, avisar] = useState("");
  const [tentativa, repetir] = useState(0);
  const [pendente, confirmar] = useState(null);
  const [enviando, enviar] = useState(false);
  const trava = useRef(false);
  useEffect(() => {
    let ativo = true, timer;
    async function ler() {
      try {
        const dados = await api(rota);
        if (!ativo || trava.current) return;
        avisar("");
        atualizar(dados);
        if (dados.ocupado) timer = setTimeout(ler, 1000);
      } catch {
        if (ativo) avisar(tr("Couldn’t reach the studio."));
      }
    }
    ler();
    return () => { ativo = false; clearTimeout(timer); };
  }, [tentativa]);

  async function executar(id, acao) {
    if (trava.current) return;
    trava.current = true;
    enviar(true);
    confirmar(null);
    avisar("");
    try {
      const r = await fetch(rota, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, acao, confirmar: true }) });
      if (r.status === 409) return avisar(tr("Close any active request, export or installation and try again."));
      if (!r.ok) return avisar(tr("Open the studio locally to manage engines."));
      atualizar(await r.json());
      repetir(t => t + 1);
    } catch { avisar(tr("Couldn’t reach the studio.")); }
    finally { trava.current = false; enviar(false); }
  }

  const travado = enviando || estado?.ocupado || !!erro;
  return <section className="st-panel-box st-app-preferences st-engines" aria-label={tr("Local engines")}>
    <div className="st-pref-row">
      <div><h2>{tr("Optional engines")}</h2><p>{tr("Install and verify optional engines for 2D art scenes and 3D rendering. The AI can pick an engine per scene, and you can switch 2D scenes when exporting. Cinetic remains the default for 2D and handles final assembly, audio and captions.")}</p></div>
      <span className="st-mono" title={tr("Default export engine")}><Check size={15} aria-hidden="true" /> Cinetic</span>
    </div>
    {erro ? <div className="st-pref-row"><p role="alert">{erro}</p>
      <button className="st-btn" onClick={() => repetir(t => t + 1)}>{tr("Try again")}</button></div>
      : !estado ? <p role="status">{tr("Checking installations…")}</p>
      : !estado.compativel && <p role="status">{tr("Only Windows and Linux on x64 are supported.")}</p>}
    {estado?.motores.map(m => {
      const mostrar = pendente?.id === m.id;
      const atualizacao = m.instalada && m.instalada !== m.versao;
      const baixar = !m.instalada || atualizacao || m.falha === "integridade";
      const voltar = pendente?.acao === "voltar";
      return <div className="st-pref-row" key={m.id}>
        <div>
          <h2>{m.nome} <span className="st-mono">v{m.instalada || m.versao}</span></h2>
          <p>{m.id === "raea"
            ? tr("Renders 2D scenes and 3D scenes with camera, lighting and materials. Verification checks graphics support with a 320 × 180 test frame.")
            : tr("Renders 2D scenes using the local browser and video tools. Verification tests the browser, Node.js and FFmpeg.")}</p>
          {baixar && estado.compativel && <p>{tr("Download {0} MB · allow {1} MB of free space",
            Math.ceil(m.download / 1e6), Math.ceil(m.reserva / 1e6))}</p>}
          <p role="status" className={m.falha ? "st-engine-error" : ""}>{mensagem(m)}</p>
          {mostrar && <p id="st-engine-confirm">{voltar ? tr("Test the previous version before switching?") :
            tr("Download from {0} and test locally? This may take several minutes.", m.id === "raea" ? "GitHub" : "npm")}</p>}
        </div>
        {estado.compativel && <div className="st-engine-actions">
          {mostrar ? <>
            <button className="st-btn" onClick={() => confirmar(null)}>{tr("Cancel")}</button>
            <button className="st-btn st-btn-primary" disabled={travado} aria-describedby="st-engine-confirm"
              onClick={() => executar(m.id, pendente.acao)}>{voltar ? tr("Switch version") : tr("Download and verify")}</button>
          </> : <>
            {m.instalada && <button className="st-btn" disabled={travado}
              onClick={() => executar(m.id, "verificar")}>{tr("Verify installation")}</button>}
            {m.anterior && m.anterior !== m.versao && <button className="st-btn" disabled={travado}
              onClick={() => confirmar({ id: m.id, acao: "voltar" })}><RotateCcw size={15}/>{tr("Restore {0}", m.anterior)}</button>}
            {baixar && <button className="st-btn" disabled={travado}
              onClick={() => confirmar({ id: m.id, acao: "instalar" })}><Download size={15}/>{m.retomavel ? tr("Resume download") : atualizacao ?
                tr("Update to {0}", m.versao) : tr("Install and verify")}</button>}
          </>}
        </div>}
      </div>;
    })}
  </section>;
}
