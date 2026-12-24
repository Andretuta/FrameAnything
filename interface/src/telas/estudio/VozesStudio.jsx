import { tr, studioLabel, regional } from "../../i18n/locale.js";
import { useCampanha } from "./useCampanha.js";
import { caminhoDe } from "../rotas.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Check, Play, Search, SlidersHorizontal, Square, Star } from "lucide-react";
import { api } from "../../api.js";
import { navigateTransition, patchVariation } from "./studioApi.js";
import { ContaMidia, useContaMidia } from "./ContaMidia.jsx";
import NarracaoElevenLabs from "./NarracaoElevenLabs.jsx";
import { amostraElevenLabs } from "./midiaApi.js";
import ValorDoSeletor from "./ValorDoSeletor.jsx";

export default function VozesStudio({ ir, revisaoLote, preparo }) {
  const fonte = useContaMidia("elevenlabs");
  const [perfis, setVoices] = useState([]);
  const [narracao, setNarracao] = useState(null);
  const [sugestao, setSugestao] = useState(null);
  const [audio, setAudio] = useState(null);
  const voices = useMemo(() => [...(fonte.catalogo?.vozes || []), ...perfis], [perfis, fonte.catalogo]);
  useEffect(() => {
    if (preparo?.servico === "elevenlabs") setSugestao(preparo);
  }, [preparo]);
  useEffect(() => () => { if (audio) URL.revokeObjectURL(audio.url); }, [audio]);
  const [favoritos, setFavoritos] = useState([]);
  const [ritmo, setRitmo] = useState({ cps: 15.5, palavras_min: 160 });
  const [ajustes, setAjustes] = useState({ velocidade: 1.04, pausa_ms: 280 });
  const [targetId, setTargetId] = useState("ad-02");
  const [busca, setBusca] = useState("");
  const [falha, setFalha] = useState("");
  const [enviando, setEnviando] = useState(false);
  const fala = useRef(null);
  const [filtro, setFiltro] = useState("todas");
  const [playingId, setPlayingId] = useState("");
  const [feedback, setFeedback] = useState("");
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");

  const [tentativa, setTentativa] = useState(0);
  const { state, setState, loadError, loadState } = useCampanha(revisaoLote, ({ variations: lista }) => {
    setTargetId(id => lista.some(v => v.id === id) ? id : lista[1]?.id || lista[0]?.id || "");
  });
  const variations = state?.variations || [];
  useEffect(() => {
    setLoading(true);
    setErro("");
    let alive = true;
    Promise.all([
      api("/api/vozlab/omnivoice/voices"),
      api("/api/voz/favoritos"),
      api("/api/voz-motor/ritmo"),
      api("/api/voz-motor/ajustes"),
    ])
      .then(([vRes, favRes, ritmoRes, ajRes]) => {
        if (!alive) return;
        setVoices(Array.isArray(vRes?.voices) ? vRes.voices : []);
        setFavoritos(Array.isArray(favRes?.ids) ? favRes.ids : []);
        if (ritmoRes) setRitmo(ritmoRes);
        if (ajRes) setAjustes(ajRes);
      })
      .catch(err => {
        if (alive) setErro(err?.message || tr("Couldn’t load the voice library."));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      pararAmostra();
    };
  }, [tentativa]);

  const favSet = useMemo(() => new Set(favoritos), [favoritos]);

  const filtradas = useMemo(() => {
    const normalizar = txt => txt.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    const termo = normalizar(busca.trim());
    return voices.filter(v => {
      if (termo && !normalizar([v.name, v.perfil, v.motor, v.lang].join(" ")).includes(termo)) return false;
      if (filtro === "favoritas") return favSet.has(v.id);
      if (filtro === "eleven") return !!v.real;
      if (filtro === "local") return !v.real;
      return true;
    });
  }, [voices, filtro, favSet, busca]);

  const toggleFavorito = async id => {
    try {
      setFalha("");
      const res = await api("/api/voz/favoritos", { id });
      if (Array.isArray(res?.ids)) setFavoritos(res.ids);
    } catch (e) { setFalha(e.message || tr("Couldn’t update favorites.")); }
  };

  function pararAmostra() {
    const atual = fala.current;
    fala.current = null;
    if (atual instanceof HTMLAudioElement) {
      atual.pause();
      atual.removeAttribute("src");
      atual.load();
    } else if (atual) window.speechSynthesis?.cancel();
    setPlayingId("");
  }
  const ouvirAmostra = voice => {
    setFalha("");
    pararAmostra();
    if (playingId === voice.id) return;
    if (voice.real) {
      const previa = new Audio(amostraElevenLabs(voice.id));
      const terminar = erro => {
        if (fala.current !== previa) return;
        fala.current = null;
        setPlayingId("");
        if (erro) setFalha(tr("Couldn’t play the ElevenLabs sample. Refresh your account and try again."));
      };
      previa.onended = () => terminar(false);
      previa.onerror = () => terminar(true);
      fala.current = previa;
      setPlayingId(voice.id);
      previa.play().catch(() => terminar(true));
      return;
    }
    try {
      const utter = new SpeechSynthesisUtterance(
        voice.sampleText || tr("I stopped paying double at the garage after joining the deals group.")
      );
      utter.lang = voice.lang || regional();
      utter.rate = Math.min(1.4, Math.max(0.85, (voice.cadenciaWpm || 160) / 150));
      utter.onend = utter.onerror = e => {
        if (fala.current !== utter) return;
        fala.current = null;
        setPlayingId("");
        if (e.type === "error") setFalha(tr("Browser voices are unavailable on this device."));
      };
      fala.current = utter;
      setPlayingId(voice.id);
      window.speechSynthesis.speak(utter);
    } catch {
      fala.current = null;
      setPlayingId("");
      setFalha(tr("Browser voices are unavailable on this device."));
    }
  };

  const alvo = variations.find(v => v.id === targetId);
  function abrirNarracao(item) {
    pararAmostra();
    const texto = [alvo?.hookPhrase1, alvo?.hookPhrase2, alvo?.midLabel1, alvo?.midLabel2, alvo?.barraTexto].filter(Boolean).join("\n");
    setNarracao({ texto, voz: alvo?.voice?.voiceId, ...item });
  }
  const aplicarVoz = async voice => {
    if (!alvo || enviando) return;
    setEnviando(true);
    setFalha("");
    setFeedback("");
    const isEleven = (voice.motor || "").toLowerCase().includes("eleven");
    const perfil = {
      mode: voice.id === "minha-voz-mic" ? "minha_voz" : isEleven ? "elevenlabs" : "tts_local",
      voiceId: voice.id,
      name: voice.name,
      wpm: voice.cadenciaWpm || ritmo.palavras_min || 160,
    };
    try {
      const { variation } = await patchVariation(targetId, { voice: perfil, ...(isEleven && { selfAiDisclosure: true }) });
      setState(dados => ({ ...dados, variations: dados.variations.map(v => v.id === targetId ? variation : v) }));
      setFeedback(tr("Linked {0} to cut {1}.", voice.name, alvo.code));
    } catch (e) { setFalha(e.message || tr("Couldn’t apply this voice.")); }
    finally { setEnviando(false); }
  };

  if (erro || loadError) {
    return (
      <div className="st-page">
        <div className="st-panel-box" role="alert">
          <strong>{tr("Couldn’t load Voices")}</strong> {erro || loadError}
          <button className="st-btn" type="button" onClick={() => { if (loadError) loadState(); if (erro) setTentativa(t => t + 1); }}>{tr("Try again")}</button>
        </div>
      </div>
    );
  }

  if (loading || !state) {
    return (
      <div className="st-page">
        <div className="st-panel-box">{tr("Loading the voice library and pacing tools…")}</div>
      </div>
    );
  }

  return (
    <div className="st-page st-recursos st-vozes">
      <header className="st-header">
        <div className="st-header-copy">
          <h1 className="st-title">{tr("Voices")}</h1>
          <p className="st-subtitle">{tr("Listen to a sample and choose a voice for the cut. Linking a voice doesn’t generate audio.")}</p>
        </div>
        <div className="st-actions st-voz-alvo">
          {alvo ? <>
            <label htmlFor="voz-destino">{tr("Cut")}</label>
            <select className="st-select" id="voz-destino" aria-label={tr("Cut to link this voice to")}
              disabled={enviando} value={targetId} title={alvo.nome} onChange={e => { setTargetId(e.target.value); setFeedback(""); }}>
              <ValorDoSeletor />
              {variations.map(v => <option key={v.id} value={v.id}>
                {v.code} · {v.id === targetId ? v.nome.split(" · ")[0] : v.nome}
              </option>)}
            </select>
            <button type="button" className="st-btn" onClick={() => navigateTransition(ir, `/ads/editor/${targetId}`)}>
              Editor <ArrowUpRight size={16} />
            </button>
          </> : <button type="button" className="st-btn" onClick={() => navigateTransition(ir, caminhoDe("campanhas"))}>{tr("Open campaigns")}</button>}
        </div>
      </header>

      <ContaMidia fonte={fonte}>
        {!!fonte.catalogo?.vozes.length && <button type="button" className="st-btn st-btn-primary"
          onClick={() => abrirNarracao({})}>{tr("Create voice-over")}</button>}
      </ContaMidia>
      {sugestao && <section className="st-panel-box st-midia-sugestao" aria-label={tr("Suggested voice-over")}>
        <h2 className="st-midia-titulo">{tr("Chat suggestion")}</h2>
        <p className="st-bloco-leitura">{sugestao.texto}</p>
        <div className="st-midia-botoes">
          <button type="button" className="st-btn" onClick={() => setSugestao(null)}>{tr("Dismiss")}</button>
          <button type="button" className="st-btn" disabled={!fonte.catalogo?.vozes.length}
            onClick={() => abrirNarracao(sugestao)}>{tr("Review suggestion")}</button>
        </div>
      </section>}
      {audio && <section className="st-panel-box st-midia-audio" aria-label={tr("Latest voice-over")}>
        <div className="st-midia-linha">
          <div><h2 className="st-midia-titulo">{audio.nome}</h2>
            <p className="st-midia-nota">{tr("Download the MP3 before leaving Voices or generating another recording.")}</p></div>
          <a className="st-btn" href={audio.url} download="narracao.mp3">{tr("Download MP3")}</a>
        </div>
        <audio controls src={audio.url} aria-label={tr("Play latest voice-over")} onPlay={pararAmostra} />
      </section>}
      {narracao && <NarracaoElevenLabs dados={narracao} vozes={fonte.catalogo.vozes}
        aoFechar={() => setNarracao(null)} aoGerar={setAudio} anterior={audio} />}

      <div className="st-toolbar">
        <div className="st-segmented" role="group" aria-label={tr("Filter voice catalog")}>
          {[["todas", tr("All categories"), voices.length], ["favoritas", tr("Favorite voices"), favoritos.length],
            ["local", tr("Local profiles")], ["eleven", "ElevenLabs", fonte.catalogo?.vozes.length]].map(([id, nome, total]) =>
              <button key={id} type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)}>
                {nome}{total != null && <small className="st-mono">{total}</small>}
              </button>)}
        </div>
        <label className="st-voz-busca"><Search size={16} />
          <input type="search" value={busca} placeholder={tr("Search voices")} aria-label={tr("Search voices")}
            maxLength={100} onChange={e => setBusca(e.target.value)} />
        </label>
      </div>

      {falha && <div className="st-alert st-alert-block" role="alert">{falha}</div>}
      {feedback && <div className="st-alert" role="status" data-testid="voice-feedback-banner">
        <span>{feedback}</span>
        <button type="button" className="st-btn st-btn-sm st-btn-ghost" onClick={() => setFeedback("")}>{tr("Close")}</button>
      </div>}

      <section aria-label={tr("Voice catalog")} className="st-lista-vozes">
        {filtradas.map(v => {
          const isFav = favSet.has(v.id);
          const isPlaying = playingId === v.id;
          const emUso = alvo?.voice?.voiceId === v.id || (!v.real && alvo?.voice?.name === v.name);
          return <article className="st-voz-linha" key={v.id} data-ativa={emUso} data-real={!!v.real}>
            <button type="button" className="st-voz-ouvir" aria-pressed={isPlaying}
              disabled={v.real && !v.amostra}
              aria-label={(isPlaying ? tr("Stop ") : tr("Listen to ")) + v.name} onClick={() => ouvirAmostra(v)}
              title={isPlaying ? tr("Stop") : v.real ? v.amostra ? tr("Play ElevenLabs sample") : tr("No sample") : tr("Check the pace with your browser voice")}>
              {isPlaying ? <Square size={15} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
            </button>
            <div className="st-voz-nome"><h2>{v.name}</h2><p>{studioLabel(v.perfil) || v.lang}</p></div>
            <div className="st-voz-motor"><strong>{v.motor || "Local"}</strong>
              <p>{v.real ? v.amostra ? tr("Sample from your account") : tr("No sample") : tr("Browser example")}</p></div>
            {v.real ? <button className="st-btn st-voz-ritmo" type="button" aria-label={tr("Narrate with ") + v.name}
              onClick={() => abrirNarracao({ voz: v.id })}>{tr("Narrate")}</button> : <div className="st-voz-ritmo" title={tr("Words per minute")}>
              <span className="st-mono">{v.cadenciaWpm || 160}</span> {tr("wpm")}
            </div>}
            <button type="button" className="st-btn st-voz-favorita st-btn-ghost"
              aria-label={isFav ? tr("Remove {0} from favorites", v.name) : tr("Favorite {0}", v.name)}
              aria-pressed={isFav} onClick={() => toggleFavorito(v.id)}>
              <Star size={17} fill={isFav ? "currentColor" : "none"} />
            </button>
            <button type="button" className="st-btn st-voz-aplicar" onClick={() => aplicarVoz(v)}
              disabled={!alvo || enviando} aria-pressed={emUso} title={emUso ? tr("Apply again") : tr("Use voice for this cut")}>
              {emUso && <Check size={15} />}{emUso ? tr("In use") : tr("Use voice")}
            </button>
          </article>;
        })}
        {!filtradas.length && <div className="st-vozes-vazio">{tr("No voices match these filters.")}
          <button className="st-btn" type="button" onClick={() => { setBusca(""); setFiltro("todas"); }}>{tr("Show all voices")}</button>
        </div>}
      </section>
      <details className="st-calibracao">
        <summary><SlidersHorizontal size={16} />{tr("Narration defaults")}
          <span className="st-mono">{ritmo.palavras_min} {tr("wpm ·")} {ajustes.pausa_ms} ms · −14 LUFS</span>
        </summary>
        <div>
          <p>{tr("Pace of")} {ritmo.palavras_min} {tr("words per minute, about")} {ritmo.cps} {tr("characters per second.")}</p>
          <p>{tr("Trim silence at")} {ajustes.pausa_ms} {tr("ms. Speed of")} {ajustes.velocidade}×.</p>
          <p>{tr("Reference level of −14 LUFS with peaks below −1 dBFS.")}</p>
          <p>{tr("Local profiles use the browser voice to demonstrate pacing. Account voices play ElevenLabs samples without generating new speech.")}</p>
        </div>
      </details>
    </div>
  );
}
