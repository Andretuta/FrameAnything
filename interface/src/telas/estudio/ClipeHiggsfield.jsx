import { tr, studioLabel, regional } from "../../i18n/locale.js";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Clapperboard, Coins, RefreshCw, Video } from "lucide-react";
import { DialogoMidia } from "./ContaMidia.jsx";
import { requisitarMidia } from "./midiaApi.js";
import ValorDoSeletor from "./ValorDoSeletor.jsx";

const estados = () => ({
  pending: tr("In production"), completed: tr("Complete"), failed: tr("Generation failed"),
  canceled: tr("Canceled"), nsfw: tr("Blocked by the provider"), ip_detected: tr("Content restriction"),
});
const campos = () => ({ model: tr("Model"), duration: tr("Duration"), aspect_ratio: tr("Format"), resolution: tr("Resolution"),
  generate_audio: tr("Audio"), count: tr("Quantity") });
const valor = n => n.toLocaleString(regional(), { maximumFractionDigits: 4 });
const chamar = (acao, dados) => requisitarMidia("/higgsfield/" + acao, dados);

function Pedidos({ registros, aoMudar }) {
  const [consultando, setConsultando] = useState("");
  const [erro, setErro] = useState("");
  async function atualizar(id) {
    setConsultando(id); setErro("");
    try { aoMudar(await chamar("consultar", { id })); }
    catch (e) { setErro(e.message); }
    finally { setConsultando(""); }
  }
  return <section className="st-midia-pedidos" aria-label={tr("Higgsfield requests")}>
    <h2 className="st-midia-titulo">{tr("Requests on this computer")}</h2>
    {erro && <p role="alert" className="st-midia-erro">{erro}</p>}
    {!registros.length && <p className="st-midia-nota">{tr("Clips you request from the studio will appear here.")}</p>}
    {registros.map(i => <article className="st-panel-box st-midia-pedido" key={i.id}>
      <div className="st-midia-linha">
        <div className="st-midia-cabecalho">
          <Clapperboard size={20} aria-hidden="true" />
          <div><strong>{i.modelo} · {i.duracao} s · {i.formato}</strong>
            <p>{new Date(i.criado).toLocaleString(regional())} · {valor(i.creditos)} {tr("credits quoted")}</p></div>
        </div>
        <div className="st-midia-botoes">
          <span role="status">{estados()[i.estado] || tr("Check progress")}</span>
          {i.url && <a className="st-btn" href={i.url} target="_blank" rel="noreferrer">
            {tr("Play")} <ArrowUpRight size={15} /></a>}
          <button type="button" className="st-btn" disabled={!!consultando} onClick={() => atualizar(i.id)}>
            <RefreshCw size={15} />{consultando === i.id ? tr("Checking…") : tr("Check request")}</button>
        </div>
      </div>
      {i.estado === "completed" && !i.url && <p className="st-midia-nota">{tr("Video ready on Higgsfield. Request")} {i.id}.</p>}
      {i.salvo === false && <p className="st-midia-erro" role="alert">{tr("Couldn’t save this request. Copy the code")} {i.id}.</p>}
    </article>)}
  </section>;
}

export default function ClipeHiggsfield({ fonte, sugestao, aoTravar }) {
  const { conta, catalogo, ocupado, conferir } = fonte;
  const [descricao, setDescricao] = useState("");
  const [escolha, setEscolha] = useState({});
  const [custo, setCusto] = useState(null);
  const [pendente, setPendente] = useState(null);
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [pedidos, setPedidos] = useState([]);
  const trava = useRef(false);
  const modelos = catalogo?.modelos || [];
  const modelo = modelos.find(m => m.id === escolha.modelo) || modelos.find(m => m.id === "auto") || modelos[0];
  const formato = modelo?.formatos.includes(escolha.formato) ? escolha.formato : modelo?.formatos[0];
  const duracao = modelo?.duracoes.includes(escolha.duracao) ? escolha.duracao : modelo?.padrao;
  const disponivel = modelo && catalogo?.permiteGerar;
  const saldoBaixo = custo && catalogo?.creditos != null && catalogo.creditos < Math.max(custo.creditos, custo.creditosExatos ?? 0);

  useEffect(() => {
    if (ocupado) return;
    if (catalogo) setPedidos(anteriores => {
      const itens = new Map(anteriores.map(p => [p.id, p]));
      const salvos = catalogo.trabalhos.map(p => ({ ...p, ...itens.get(p.id) }));
      return [...anteriores.filter(p => p.salvo === false && !salvos.some(s => s.id === p.id)), ...salvos];
    });
    else if (!conta?.configurado) setPedidos([]);
  }, [catalogo, conta, ocupado]);

  function aplicar(item) {
    setDescricao(item.texto);
    setEscolha(item);
    setPendente(null);
    setAviso(tr("Description loaded. Check the model, format and duration."));
    setErro("");
  }
  useEffect(() => {
    if (!sugestao) return;
    if (descricao.trim() || trava.current || custo) setPendente(sugestao);
    else aplicar(sugestao);
  }, [sugestao]);
  function registrar(item) {
    setPedidos(lista => [item, ...lista.filter(i => i.id !== item.id)].sort((a,b) => b.criado - a.criado).slice(0, 60));
  }
  async function enviar(confirmar) {
    if (trava.current || !disponivel || (confirmar && !custo)) return;
    trava.current = true;
    setEnviando(true); aoTravar(true); setErro(""); setAviso("");
    try {
      if (confirmar) {
        const pedido = await chamar("gerar", { id: custo.id, confirmar: true });
        registrar(pedido);
        setAviso(tr("Higgsfield received your request. Check progress below."));
        conferir(true);
      } else {
        const r = await chamar("estimar", { modelo: modelo.id, descricao, formato, duracao });
        setCusto(r);
      }
    } catch (e) { setErro(e.message); }
    finally {
      if (confirmar) setCusto(null);
      trava.current = false;
      setEnviando(false); aoTravar(false);
    }
  }

  return <>
    <section className="st-panel-box st-midia-criar" aria-label={tr("New clip on your account")}>
      <div className="st-midia-linha">
        <h2 className="st-midia-titulo">{tr("Text to video")}</h2>
        <span className="st-midia-nota">{tr("One clip per request")}</span>
      </div>
      {pendente && <div className="st-alert st-midia-linha" role="status">
        <span>{tr("New suggestion available. Replace your current text?")}</span>
        <div className="st-midia-botoes">
          <button type="button" className="st-btn" onClick={() => setPendente(null)}>{tr("Keep my text")}</button>
          <button type="button" disabled={enviando} className="st-btn" onClick={() => aplicar(pendente)}>{tr("Use suggestion")}</button>
        </div>
      </div>}
      <label className="st-field">
        <span className="st-field-head"><span className="st-field-label">{tr("Scene description")}</span>
          <span className="st-field-counter" aria-hidden="true">{descricao.length} / 4.000</span></span>
        <textarea className="st-textarea" value={descricao} onChange={e => { setDescricao(e.target.value); setAviso(""); }}
          placeholder={tr("Describe what appears, how the camera moves and how the scene ends.")}
          rows={5} maxLength={4000} disabled={enviando} />
      </label>
      {modelo && <div className="st-midia-opcoes">
        <label className="st-field"><span className="st-field-label">{tr("Video model")}</span>
          <select className="st-select" disabled={enviando} value={modelo.id}
            onChange={e => setEscolha({ modelo: e.target.value, formato, duracao })}>
            <ValorDoSeletor />
            {modelos.map(m => <option key={m.id} value={m.id}>{studioLabel(m.nome)}</option>)}
          </select>
        </label>
        <label className="st-field"><span className="st-field-label">{tr("Format")}</span>
          <select className="st-select" disabled={enviando} value={formato}
            onChange={e => setEscolha({ ...escolha, formato: e.target.value })}>
            {modelo.formatos.map(f => <option key={f}>{f}</option>)}
          </select>
        </label>
        <label className="st-field"><span className="st-field-label">{tr("Duration")}</span>
          <select className="st-select" disabled={enviando} value={duracao}
            onChange={e => setEscolha({ ...escolha, duracao: Number(e.target.value) })}>
            {modelo.duracoes.map(d => <option key={d} value={d}>{d} s</option>)}
          </select>
        </label>
      </div>}
      {aviso && <p role="status" className="st-midia-nota">{aviso}</p>}
      {erro && <p role="alert" className="st-midia-erro">{erro}</p>}
      <div className="st-midia-linha st-midia-rodape">
        <p className="st-midia-nota">{!conta?.configurado && !ocupado ? tr("Connect Higgsfield to check the cost.") :
          catalogo && !disponivel ? tr("This account returned no compatible text-to-video models or tools.") :
          tr("Checking the cost sends your description to Higgsfield. You confirm the charge in the next step.")}</p>
        <button type="button" className="st-btn st-btn-primary" disabled={!disponivel || !descricao.trim() || enviando || ocupado}
          onClick={() => enviar(false)}><Coins size={16} />{enviando ? tr("Please wait…") : tr("Check cost")}</button>
      </div>
    </section>
    {conta?.configurado && <Pedidos registros={pedidos} aoMudar={registrar} />}
    {custo && <DialogoMidia titulo={tr("Confirm clip")} ocupado={enviando} aoFechar={() => setCusto(null)}>
      <div className="st-dialog-body">
        <strong className="st-midia-preco">{valor(custo.creditos)} {tr("credits")}</strong>
        {custo.creditosExatos != null && <p>{tr("Exact cost from the provider ·")} {valor(custo.creditosExatos)} {tr("credits")}</p>}
        <p>{custo.modelo} · {custo.formato} · {custo.duracao} s</p>
        <p className="st-bloco-leitura">{descricao}</p>
        {custo.alteracoes.length > 0 && <div className="st-midia-ajustes">
          <strong>{tr("Higgsfield settings in this quote")}</strong>
          {custo.alteracoes.map(({ campo, valor }) => <p key={campo}>{campos()[campo]} · {valor}</p>)}
        </div>}
        <p>{saldoBaixo ? tr("Insufficient balance. Refresh the account before generating.") :
          tr("Confirming orders a video using your account balance. This quote is valid for up to three minutes.")}</p>
      </div>
      <div className="st-dialog-foot">
        <button type="button" className="st-btn" disabled={enviando} onClick={() => setCusto(null)}>{tr("Back")}</button>
        <button type="button" className="st-btn st-btn-primary" disabled={enviando || saldoBaixo}
          onClick={() => enviar(true)}><Video size={16} />{enviando ? tr("Sending…") : tr("Generate for ") + valor(custo.creditos) + tr(" credits")}</button>
      </div>
    </DialogoMidia>}
  </>;
}
