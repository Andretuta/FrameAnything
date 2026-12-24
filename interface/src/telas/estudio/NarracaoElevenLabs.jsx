import { tr, regional } from "../../i18n/locale.js";
import { useEffect, useRef, useState } from "react";
import { AudioLines, Download } from "lucide-react";
import { DialogoMidia } from "./ContaMidia.jsx";
import { requisitarMidia } from "./midiaApi.js";
import ValorDoSeletor from "./ValorDoSeletor.jsx";

const chamar = (acao, dados = {}) => requisitarMidia("/elevenlabs/" + acao, dados, acao === "narrar");

export default function NarracaoElevenLabs({ dados, vozes, aoFechar, aoGerar, anterior }) {
  const [modelos, setModelos] = useState(null);
  const [tentativa, setTentativa] = useState(0);
  const [texto, setTexto] = useState(dados.texto);
  const [voz, setVoz] = useState(vozes.find(v => v.id === dados.voz)?.id || "");
  const [modelo, setModelo] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [revisao, setRevisao] = useState(null);
  const [resultado, setResultado] = useState(null);
  const trava = useRef(false);
  const vivo = useRef(false);
  const area = useRef(null);
  useEffect(() => {
    let cancelado = false;
    vivo.current = true;
    setErro("");
    chamar("modelos").then(lista => {
      if (cancelado) return;
      setModelos(lista);
      setModelo(lista.find(m => m.id === dados.modelo)?.id || lista.find(m => m.id === "eleven_multilingual_v2")?.id || lista[0]?.id || "");
    }).catch(e => { if (!cancelado) setErro(e.message); });
    return () => { vivo.current = false; cancelado = true; };
  }, [tentativa, dados.modelo]);
  useEffect(() => { area.current?.focus(); }, [revisao, resultado]);

  async function enviar() {
    if (trava.current) return;
    trava.current = true;
    setOcupado(true);
    setErro("");
    try {
      if (!revisao) {
        const r = await chamar("preparar", { voz, modelo, texto });
        setRevisao(r);
      } else {
        const blob = await chamar("narrar", { id: revisao.id, confirmar: true });
        if (!vivo.current) return;
        const audio = { nome: revisao.voz, url: URL.createObjectURL(blob) };
        setResultado(audio);
        aoGerar(audio);
      }
    } catch (e) {
      setErro(e.message);
      setRevisao(null);
    } finally { trava.current = false; setOcupado(false); }
  }
  return <DialogoMidia titulo={resultado ? tr("Voice-over ready") : revisao ? tr("Confirm voice-over") : tr("Create voice-over")} ocupado={ocupado} aoFechar={aoFechar}>
    <div className="st-dialog-body" ref={area} tabIndex={-1}>
      {resultado ? <>
        <strong>{resultado.nome}</strong>
        <audio controls src={resultado.url} aria-label={tr("Listen to voice-over")} />
        <p>{tr("Download the file before changing screens. The recording stays in Voices until you leave or generate another one.")}</p>
      </> : revisao ? <>
        <strong>{revisao.voz} · {revisao.modelo}</strong>
        <p className="st-bloco-leitura">{texto.trim()}</p>
        <p>{revisao.caracteres.toLocaleString(regional())} {tr("characters. Confirming sends the text to ElevenLabs and uses account credits. Cost depends on your voice, model and plan.")}</p>
        {anterior && <a className="st-btn" href={anterior.url} download="narracao-anterior.mp3">{tr("Download previous audio before replacing it")}</a>}
      </> : <>
        <label className="st-field"><span className="st-field-label">{tr("Account voice")}</span>
          <select className="st-select" disabled={ocupado} value={voz} onChange={e => setVoz(e.target.value)}>
            <ValorDoSeletor />
            <option value="">{tr("Choose voice")}</option>
            {vozes.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </label>
        <label className="st-field"><span className="st-field-label">{tr("Voice model")}</span>
          <select className="st-select" disabled={ocupado || !modelos?.length} value={modelo} onChange={e => setModelo(e.target.value)}>
            <ValorDoSeletor />
            {!modelos?.length && <option value="">{modelos || erro ? tr("No models available") : tr("Loading models…")}</option>}
            {modelos?.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </label>
        <label className="st-field">
          <span className="st-field-head"><span className="st-field-label">{tr("Voice-over text")}</span>
            <span className="st-field-counter" aria-hidden="true">{texto.length} / 2.500</span></span>
          <textarea rows={6} className="st-textarea" placeholder={tr("Write the words as you want them spoken.")}
            disabled={ocupado} maxLength={2500} value={texto} onChange={e => setTexto(e.target.value)} />
        </label>
        <p className="st-midia-nota">{tr("Review the text for free. You’ll receive an MP3.")}</p>
      </>}
      {erro && <p className="st-midia-erro" role="alert">{erro}</p>}
      {!modelos && erro && <button className="st-btn" type="button" onClick={() => setTentativa(n => n + 1)}>{tr("Try again")}</button>}
    </div>
    <div className="st-dialog-foot">
      <button type="button" className="st-btn" disabled={ocupado}
        onClick={() => revisao && !resultado ? setRevisao(null) : aoFechar()}>{resultado ? tr("Close") : revisao ? tr("Back") : tr("Cancel")}</button>
      {resultado ? <a className="st-btn st-btn-primary" href={resultado.url} download="narracao.mp3"><Download size={16} />{tr("Download MP3")}</a> :
        <button type="button" className="st-btn st-btn-primary" onClick={enviar} disabled={ocupado || !modelo || !voz || !texto.trim() || texto.length > 2500}>
          <AudioLines size={16} />{ocupado ? (revisao ? tr("Generating audio…") : tr("Checking files…")) : revisao ? tr("Generate with credits") : tr("Review voice-over")}
        </button>}
    </div>
  </DialogoMidia>;
}
