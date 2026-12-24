import { formatarTempo, quantidadeCenas } from "../../i18n/display.js";
import { tr, studioLabel } from "../../i18n/locale.js";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown, ArrowUp, Download, Film, ImagePlus, Layers, Plus, Trash2, Undo2, X,
} from "lucide-react";
import {
  CAMPOS_CENA, EFEITOS_CENA, FONTES_CENA, FORMATOS, MAX_CENAS, linhaDoTempo,
  moverCena, preencherComMidia, SOM_CENA, somCena, textoCena, DESENHOS,
} from "../../studio/montagem.js";
import { novaCena } from "../../studio/revisao.js";
import { guardarMidia } from "../../studio/midiaCenas.js";
import { edicoes, lerEstilos, navigateTransition } from "./studioApi.js";
import { DialogoReceita } from "./ReceitaEstilo.jsx";
import InspectorPanel from "./InspectorPanel.jsx";
import Separador from "./Separador.jsx";
import PalcoMontagem from "./PalcoMontagem.jsx";
import EnsaioCinetic from "./EnsaioCinetic.jsx";
import "../../estilo/estilos-video.css";
import "../../estilo/montagem.css";

function baixarPlano(v) {
  const { instancia, ...plano } = v.montagem;
  const cenas = linhaDoTempo(plano.cenas).map(c => ({
    ...c, legenda: textoCena(c, v), som: somCena(c), volume: c.volume ?? 100, arquivo: c.arquivo?.nome || null,
    segundo: c.fonte === "dupla" ? c.segundo?.nome || null : undefined,
  }));
  const dados = { ...plano, criativo: v.code, tipografia: v.typography, layout: v.layout, voz: v.voice, audio: v.audio, cenas };
  const link = document.createElement("a");
  link.download = v.code + "-" + plano.receitaId + ".json";
  link.href = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

function Escolha({ nome, valor, opcoes, mudar }) {
  return <label className="st-field"><span className="st-field-label">{nome}</span>
    <select className="st-select" value={valor} onChange={e => mudar(e.target.value)}>
      {Object.entries(opcoes).map(([id, texto]) => <option key={id} value={id}>{studioLabel(texto)}</option>)}
    </select>
  </label>;
}

function Numero({ nome, valor, min, max, mudar }) {
  const [texto, setTexto] = useState(null);
  return <label className="st-field"><span className="st-field-label">{nome}</span>
    <input className="st-input st-mono" type="number" step="0.01" min={min} max={max}
      value={texto ?? valor} onChange={e => {
        setTexto(e.target.value);
        const n = e.target.valueAsNumber;
        if (n >= min && n <= max) mudar(Math.round(n * 100) / 100);
      }} onBlur={() => setTexto(null)} />
  </label>;
}

function CampoArquivo({ nome, arquivo, enviar, desativado, anteriores, escolher }) {
  const input = useRef(null);
  const [arrastando, setArrastando] = useState(false);
  return <div className="st-arquivo" data-arrastando={arrastando}
    onDragOver={e => {
      e.preventDefault();
      if (!desativado && e.dataTransfer.types.includes("Files")) setArrastando(true);
    }}
    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setArrastando(false); }}
    onDrop={e => {
      e.preventDefault();
      setArrastando(false);
      const file = e.dataTransfer.files[0];
      if (!desativado && file) enviar(file);
    }}>
    <span className="st-field-label">{nome}</span>
    <div className="st-arquivo-linha">
      <input ref={input} hidden type="file" accept="video/mp4,video/webm,image/jpeg,image/png,image/webp"
        aria-label={tr("Choose ") + nome.toLowerCase()} disabled={desativado} onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) enviar(file);
        }} />
      <button type="button" className="st-btn st-arquivo-botao" disabled={desativado} onClick={() => input.current.click()}
        title={arquivo?.nome || tr("Choose or drag a file here")}><ImagePlus size={16} /><span>
          {arrastando ? tr("Drop here") : arquivo?.nome || tr("Choose file")}</span></button>
      {arquivo && <button type="button" className="st-btn" aria-label={tr("Detach ") + nome.toLowerCase()}
        disabled={desativado} onClick={() => escolher(null)}><X size={15} /></button>}
      {!!anteriores.length && <select className="st-select" aria-label={tr("Reuse ") + nome.toLowerCase()} disabled={desativado}
        value="" onChange={e => escolher(anteriores.find(a => a.id === e.target.value))}>
        <option value="" disabled>{tr("Reuse")}</option>
        {anteriores.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
      </select>}
    </div>
  </div>;
}

function ConfigurarCenas({ v, linha, atual, selecionar, atualizar, desfazer, ir, ocupado, carregando, setCarregando }) {
  const m = v.montagem;
  const [erro, setErro] = useState("");
  const [exemplo, setExemplo] = useState(null);
  const [remover, setRemover] = useState(null);
  const importacao = useRef(null);
  useEffect(() => () => importacao.current?.abort(), []);
  const indice = Math.max(0, linha.findIndex(c => c.id === atual));
  const c = m.cenas[indice];
  const arquivos = [...new Map(m.cenas.flatMap(cena => [cena.arquivo, cena.segundo]).filter(Boolean).map(a => [a.id, a])).values()];
  const bloqueado = carregando || ocupado;
  const animada = m.cenas.some(cena => cena.composicao);
  function trocar(cenas, i = indice) {
    atualizar({ ...m, cenas });
    selecionar(linhaDoTempo(cenas)[i]);
  }
  function editar(patch) {
    const cenas = m.cenas.map((antes, i) => indice === i ? { ...antes, ...patch } : antes);
    if (patch.segundos !== undefined) return trocar(cenas);
    atualizar({ ...m, cenas });
  }
  function adicionar() {
    const nova = animada ? novaCena({ fonte:"arte", desenho:"planeta", nome:tr("Drawing") })
      : { ...c, id: crypto.randomUUID(), nome: tr("New scene"), campo: "livre", texto: "",
      arquivo: null, segundo: null, nota: "", dica: tr("Choose media and a caption for this scene."), inicio: 0 };
    const cenas = [...m.cenas];
    cenas.splice(indice + 1, 0, nova);
    trocar(cenas, indice + 1);
  }
  function mudarPosicao(delta) {
    trocar(moverCena(m.cenas, indice, indice + delta), indice + delta);
  }
  async function importar(file, campo) {
    if (bloqueado || importacao.current) return;
    const controle = new AbortController();
    importacao.current = controle;
    selecionar(linha[indice]);
    setErro("");
    setCarregando(true);
    try {
      const arquivo = await guardarMidia(file, controle.signal);
      if (controle.signal.aborted) return;
      editar({ [campo]: arquivo, ...(campo === "arquivo" && { inicio: 0 }) });
    } catch (e) { if (!controle.signal.aborted) setErro(e.message); }
    finally { importacao.current = null; setCarregando(false); }
  }
  async function abrirExemplo() {
    setErro("");
    selecionar(linha[indice]);
    try {
      const item = (await lerEstilos()).estilos.find(e => e.id === m.receitaId);
      if (!item) throw new Error(tr("This style isn’t in the library."));
      setExemplo(item);
    } catch (e) { setErro(e.message); }
  }
  async function trocarEstilo() {
    if (await edicoes.enviar(v.id)) navigateTransition(ir, "/estilos?criativo=" + v.id);
    else setErro(tr("Resolve pending edits before changing styles."));
  }
  const mesmaFonte = m.cenas.filter(outro => outro.fonte === c.fonte && outro.id !== c.id && !outro.arquivo);

  return <div className="st-cenas">
    <div className="st-cenas-cabecalho">
      <div><h2>{m.nome}</h2><p>{quantidadeCenas(linha.length)} · {formatarTempo(linha.at(-1).ate)} · {m.fps} fps</p></div>
      <div className="st-actions">
        <EnsaioCinetic plano={m} roteiro={v} aoAbrir={()=>selecionar(linha[indice])} irParaCena={(i,de)=>selecionar({...linha[i],de})}/>
        {m.revisao && <button type="button" className="st-btn st-btn-sm" onClick={abrirExemplo}><Film size={15} />{tr("Example")}</button>}
        <button type="button" className="st-btn st-btn-sm" disabled={bloqueado || animada} onClick={trocarEstilo}><Layers size={15} />{tr("Change")}</button>
        {v.podeDesfazerEstilo && <button type="button" className="st-btn st-btn-sm st-btn-ghost" disabled={bloqueado}
          onClick={desfazer} title={tr("Restore previous edit")}><Undo2 size={15} />{tr("Undo style")}</button>}
      </div>
    </div>
    {erro && <p className="st-alert st-alert-block" role="alert">{erro}</p>}
    <div className="st-cena-selecionada">
      <strong>{tr("Scene")} {indice + 1} {tr("of")} {linha.length}</strong>
      <button type="button" className="st-btn st-btn-sm" onClick={adicionar} disabled={bloqueado || linha.length >= MAX_CENAS}>
        <Plus size={16} />{tr("Scene")}</button>
    </div>
    <fieldset className="st-panel-box st-cena-config" disabled={bloqueado} key={c.id}>
      <div className="st-cena-topo">
        <label className="st-field"><span className="st-field-label">{tr("Scene name")}</span>
          <input className="st-input" value={c.nome} maxLength={80} onChange={e => editar({ nome: e.target.value })} />
        </label>
        <Numero nome={tr("Duration (s)")} valor={c.segundos} min={.5} max={180} mudar={segundos => editar({ segundos })} />
        <div className="st-cena-ordem">
          <button type="button" className="st-btn" aria-label={tr("Move scene earlier")} title={tr("Move earlier")} disabled={!indice}
            onClick={() => mudarPosicao(-1)}><ArrowUp size={15} /></button>
          <button type="button" className="st-btn" aria-label={tr("Move scene later")} title={tr("Move later")} disabled={indice === linha.length - 1}
            onClick={() => mudarPosicao(1)}><ArrowDown size={15} /></button>
          <button type="button" className="st-btn" aria-label={tr("Remove scene")} title={tr("Remove scene")} disabled={linha.length < 2 || !!c.composicao}
            onClick={() => setRemover(c.id)}><Trash2 size={15} /></button>
        </div>
      </div>
      {remover === c.id && <div className="st-alert">{tr("Remove this scene from the edit?")}
        <button type="button" className="st-btn st-btn-sm" onClick={() => setRemover(null)}>{tr("Cancel")}</button>
        <button type="button" className="st-btn st-btn-sm" onClick={() => {
          trocar(m.cenas.filter(s => s.id !== c.id), Math.min(indice, linha.length - 2)); setRemover(null);
        }}>{tr("Confirm removal")}</button>
      </div>}
      <p>{animada ? tr("This animation uses drawings only. You can edit captions, timing and effects.") : studioLabel(c.dica)}</p>
      <div className="st-cena-campos">
        {!animada && <Escolha nome={tr("Media")} opcoes={FONTES_CENA} valor={c.fonte} mudar={fonte => editar({ fonte,
          ...(fonte === "arte" && !c.desenho && { desenho: "xicara" }),
          ...(fonte !== "dupla" && c.som === "segundo" && { som: "principal" }) })} />}
        <Escolha nome={tr("Motion")} opcoes={EFEITOS_CENA} valor={c.efeito} mudar={efeito => editar({ efeito })} />
        <Escolha nome={tr("Video format")} opcoes={Object.fromEntries(Object.keys(FORMATOS).map(k => [k, k]))}
          valor={m.formato} mudar={formato => atualizar({ ...m, formato })} />
        <Escolha nome={tr("Frames per second")} opcoes={{24:"24 fps",30:"30 fps",60:"60 fps"}}
          valor={String(m.fps)} mudar={fps => atualizar({ ...m, fps:Number(fps) })} />
      </div>
      {c.fonte === "arte" && !c.arquivo && !c.composicao && <div className="st-cena-campos">
        <Escolha nome={tr("2D drawing")} opcoes={c.desenho ? DESENHOS : { "": "Selecione um desenho", ...DESENHOS }}
          valor={c.desenho || ""} mudar={desenho => editar({ desenho })} />
        {c.desenho && <Numero nome={tr("Line width")} valor={c.traco ?? 2.6} min={1} max={8} mudar={traco => editar({ traco })} />}
      </div>}
      {!animada && <>
      <div className="st-cena-arquivos">
        <CampoArquivo nome={c.fonte === "dupla" ? tr("Top video") : tr("Image or video")} arquivo={c.arquivo}
          desativado={bloqueado} anteriores={arquivos.filter(a => a.id !== c.arquivo?.id)}
          enviar={file => importar(file, "arquivo")} escolher={arquivo => editar({ arquivo, inicio: 0 })} />
        {c.fonte === "dupla" && <CampoArquivo nome={tr("Group recording")} arquivo={c.segundo}
          desativado={bloqueado} anteriores={arquivos.filter(a => a.id !== c.segundo?.id)}
          enviar={file => importar(file, "segundo")} escolher={segundo => editar({ segundo })} />}
      </div>
      {c.arquivo && !!mesmaFonte.length && <button className="st-btn st-btn-sm" type="button"
        onClick={() => trocar(preencherComMidia(m.cenas, indice))}>
        {tr("Use in scenes missing a file for")} {studioLabel(FONTES_CENA[c.fonte]).toLowerCase()}
      </button>}
      <small>{carregando ? tr("Opening file…") : ["grupo","dupla"].includes(c.fonte)
        ? tr("Local previews show the original. During MP4 export the studio covers phone numbers and mutes group audio. Check names and photos before sharing.")
        : tr("Only use authorized media. You can also cover phone numbers in this file during MP4 export.")}</small>
      </>}
      <div className="st-cena-legendas">
        <Escolha nome={tr("Caption")} valor={c.campo} opcoes={CAMPOS_CENA} mudar={campo =>
          editar(campo === "livre" ? { campo, texto: c.texto || textoCena(c, v).slice(0, 350) } : { campo })} />
        {c.campo !== "nenhum" && <label className="st-field"><span className="st-field-label">{tr("On-screen text")}</span>
          <textarea className="st-textarea" maxLength={350} rows={2} value={textoCena(c, v)}
            onChange={e => editar({ campo: "livre", texto: e.target.value })} />
        </label>}
      </div>
      {c.efeito === "convite" && c.fonte !== "tela" && c.campo !== "livre" &&
        <button type="button" className="st-btn st-btn-sm" onClick={() => editar({
          texto: tr("Tap Learn More,\\njoin the group for free"), campo: "livre",
        })}>{tr("Use sample invitation")}</button>}
      {v.qa?.issues?.filter(i => i.field === "montagem.cenas." + indice + ".texto")
        .map(i => <small key={i.message} className="st-cena-aviso" role="alert">{i.message}</small>)}
      <details className="st-cena-detalhe">
        <summary>{tr("Framing and clip start")}</summary>
        <div className="st-cena-campos">
          {!animada && <><Escolha nome={tr("Fit")} valor={c.ajuste} opcoes={{ cobrir: "Preencher", conter: "Mostrar inteiro" }} mudar={ajuste => editar({ ajuste })} />
          <Numero nome={tr("Start (s)")} valor={c.inicio} min={0} max={86400} mudar={inicio => editar({ inicio })} /></>}
          <Numero nome="Zoom (×)" valor={c.zoom} min={1} max={3} mudar={zoom => editar({ zoom })} />
          <Numero nome={tr("Focus X (%)")} valor={c.x} min={0} max={100} mudar={x => editar({ x })} />
          <Numero nome={tr("Focus Y (%)")} valor={c.y} min={0} max={100} mudar={y => editar({ y })} />
        </div>
        {!animada && <small>{tr("Short clips loop until the scene ends.")}</small>}
      </details>
      <details className="st-cena-detalhe">
        <summary>{tr("Scene audio and direction")}</summary>
        <div className="st-cena-campos">
          <Escolha nome={tr("Scene sound")} valor={somCena(c)} opcoes={c.fonte === "dupla" ? SOM_CENA :
            { principal: SOM_CENA.principal, mudo: SOM_CENA.mudo }} mudar={som => editar({ som })} />
          {c.som !== "mudo" && <Numero nome="Volume (%)" valor={c.volume ?? 100} min={0} max={100} mudar={volume => editar({ volume })} />}
        </div>
        <label className="st-field"><span className="st-field-label">{tr("Direction note")}</span>
          <textarea className="st-textarea" rows={2} value={c.nota || ""} maxLength={500}
            placeholder={tr("Describe the action, camera, narration or media source.")}
            onChange={e => editar({ nota: e.target.value })} />
        </label>
      </details>
    </fieldset>
    <details className="st-panel-box st-cena-detalhe">
      <summary>{tr("Direction and edit plan")}</summary>
      <p>{studioLabel(m.direcao)}</p>
      {!!m.skills.length && <p className="st-mono">{m.skills.join(" · ")}</p>}
      <button type="button" className="st-btn" onClick={() => baixarPlano(v)}><Download size={15} />{tr("Download plan as JSON")}</button>
    </details>
    {exemplo && <DialogoReceita item={exemplo} tocar fechar={() => setExemplo(null)} />}
  </div>;
}

export default function MontagemStudio({ ir, desfazer, ocupado, ...inspector }) {
  const { variation, clipLibrary, proofRecordings, onChange } = inspector;
  const linha = useMemo(() => linhaDoTempo(variation.montagem.cenas), [variation.montagem.cenas]);
  const [atual, selecionar] = useState(linha[0].id);
  const [pedido, posicionar] = useState(null);
  const [carregando, setCarregando] = useState(false);
  function irPara(c) {
    selecionar(c.id);
    posicionar({ tempo: c.de });
  }
  function mover(id, destino) {
    const origem = linha.findIndex(c => c.id === id);
    if (ocupado || carregando || origem < 0 || origem === destino || !linha[destino]) return;
    const cenas = moverCena(variation.montagem.cenas, origem, destino);
    onChange({ montagem: { ...variation.montagem, cenas } });
    irPara(linhaDoTempo(cenas)[destino]);
  }
  return <div className="st-editor-grid st-montagem e-estilos-video">
    <PalcoMontagem variation={variation} linha={linha} pedido={pedido} selecionar={selecionar}
      mover={mover} bloqueado={ocupado || carregando}
      clip={clipLibrary.find(c => c.id === variation.clipId)}
      prova={proofRecordings.find(p => p.id === variation.proofId)} />
    <Separador nome={tr("Preview width")} chave="estudio.editor.largura" variavel="--st-largura-palco"
      painel=".st-monitor-corpo" min={306} max={840} />
    <InspectorPanel {...inspector} painelCenas={
      <ConfigurarCenas v={variation} linha={linha} atual={atual} selecionar={irPara} atualizar={montagem => onChange({ montagem })}
        ir={ir} ocupado={ocupado} desfazer={desfazer} carregando={carregando} setCarregando={setCarregando} />
    } />
  </div>;
}
