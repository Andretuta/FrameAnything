import { tr } from "../../i18n/locale.js";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, AudioLines, Clapperboard, KeyRound, Link2, LockKeyhole, RefreshCw, Settings2, Unplug, X } from "lucide-react";
import { caminhoDe } from "../rotas.js";
import { consultarConta, lerConta, requisitarMidia } from "./midiaApi.js";

const nomes = { higgsfield: "Higgsfield", elevenlabs: "ElevenLabs" };

export function useContaMidia(servico, carregarCatalogo = true) {
  const [estado, definir] = useState({ ocupado: true, conta: null, catalogo: null });
  const sequencia = useRef(0);
  const conferir = useCallback(async (atualizar = false, sondar = false) => {
    const ordem = ++sequencia.current;
    if (!sondar) definir(e => ({ ...e, ocupado: true, erro: "" }));
    let conta;
    try {
      conta = await lerConta(servico);
      if (ordem !== sequencia.current) return;
      if (conta.aguardando || !conta.configurado || (!carregarCatalogo && !atualizar && !sondar && !conta.verificado)) {
        definir(e => ({ conta, ocupado: false, catalogo: null, link: conta.aguardando ? e.link : null, erro: conta.aviso }));
        return;
      }
      definir(e => ({ ...e, conta, ocupado: true, link: null }));
      const catalogo = await consultarConta(servico, atualizar);
      if (ordem === sequencia.current) definir({ conta: { ...conta, verificado: true }, ocupado: false, catalogo });
    } catch (erro) {
      if (ordem === sequencia.current) definir({ conta, catalogo: null, ocupado: false, erro: erro.message });
    }
  }, [servico, carregarCatalogo]);

  useEffect(() => {
    conferir();
    return () => { sequencia.current++; };
  }, [conferir]);
  useEffect(() => {
    if (!estado.conta?.aguardando || estado.ocupado) return;
    const timer = setTimeout(() => conferir(false, true), 1800);
    return () => clearTimeout(timer);
  }, [estado, conferir]);

  async function executar(acao) {
    if (estado.ocupado) return;
    const ordem = ++sequencia.current;
    definir(e => ({ ...e, erro: "", ocupado: true }));
    // Abrir durante o clique evita o bloqueio de popup. O endereço de entrada
    // é local, efêmero e não contém tokens do provedor.
    const janela = acao === "conectar" ? window.open("about:blank", "_blank", "popup,width=600,height=760") : null;
    if (janela) janela.opener = null;
    try {
      const r = await requisitarMidia("/" + servico + "/" + acao, {});
      if (ordem !== sequencia.current) { janela?.close(); return; }
      if (acao === "conectar") {
        if (!/^http:\/\/127\.0\.0\.1:\d{1,5}\/entrar\/[\w-]+$/.test(r.url)) throw new Error(tr("Sign-in address unavailable."));
        if (janela && !janela.closed) {
          try { janela.location.replace(r.url); } catch { janela.close(); }
        }
        definir({ conta: { aguardando: true }, link: r.url, catalogo: null, ocupado: false });
      } else await conferir();
    } catch (erro) {
      janela?.close();
      if (ordem === sequencia.current) definir(e => ({ ...e, ocupado: false, erro: erro.message }));
    }
  }
  return { ...estado, servico, conferir, executar };
}

export function DialogoMidia({ titulo, aoFechar, ocupado, children }) {
  const id = useId();
  const ref = useRef(null);
  useLayoutEffect(() => {
    const caixa = ref.current;
    caixa.showModal();
    return () => caixa.close();
  }, []);
  return <dialog ref={ref} className="st-dialog st-dialog-midia" aria-labelledby={id}
    onCancel={e => { e.preventDefault(); if (!ocupado) aoFechar(); }}>
    <div className="st-dialog-head">
      <h2 className="st-dialog-title" id={id}>{titulo}</h2>
      <button type="button" className="st-btn st-btn-sm st-btn-ghost" aria-label={tr("Close dialog")} disabled={ocupado}
        onClick={aoFechar}><X size={17} /></button>
    </div>
    {children}
  </dialog>;
}

function ChaveElevenLabs({ troca, fechar, aoConectar }) {
  const campo = useRef(null);
  const ajuda = useId();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  useEffect(() => { if (!ocupado) campo.current?.focus(); }, [ocupado]);

  async function salvar(e) {
    e.preventDefault();
    if (ocupado || !campo.current.value) return;
    setOcupado(true);
    setErro("");
    // Sem espelho em estado React, URL, conversa ou armazenamento do navegador.
    const envio = requisitarMidia("/elevenlabs/conectar", { chave: campo.current.value.trim() });
    campo.current.value = "";
    try { await envio; }
    catch (falha) {
      setErro(falha.message);
      setOcupado(false);
      return;
    }
    fechar();
    aoConectar();
  }
  return <DialogoMidia titulo={troca ? tr("Change ElevenLabs key") : tr("Connect ElevenLabs")}
    aoFechar={fechar} ocupado={ocupado}>
    <form className="st-midia-chave" autoComplete="off" onSubmit={salvar}>
      <div className="st-dialog-body">
        <label className="st-field">
          <span>{tr("ElevenLabs API key")}</span>
          <input ref={campo} type="password" className="st-input" placeholder={tr("Paste the key here")}
            autoComplete="new-password" autoCapitalize="off" autoCorrect="off" spellCheck={false}
            required readOnly={ocupado} aria-invalid={!!erro} aria-describedby={ajuda}
            onChange={() => { if (erro) setErro(""); }} />
        </label>
        <a href="https://elevenlabs.io/app/developers/api-keys" target="_blank" rel="noreferrer">
          {tr("Get a key from ElevenLabs")} <ArrowUpRight size={15} aria-hidden="true" /></a>
        <p id={ajuda}><LockKeyhole size={16} aria-hidden="true" />
          <span>{troca ? tr("Your current key stays in place until the new key works. ") : ""}
          {tr("FrameAnything checks access to your voices and uses this computer’s credential store.")}</span></p>
        {erro && <p role="alert" className="st-midia-erro">{erro}</p>}
      </div>
      <div className="st-dialog-foot">
        <button type="button" className="st-btn" onClick={fechar} disabled={ocupado}>{tr("Cancel")}</button>
        <button type="submit" className="st-btn st-btn-primary" disabled={ocupado} aria-live="polite">
          {ocupado ? tr("Verifying…") : troca ? tr("Save new key") : tr("Connect")}
        </button>
      </div>
    </form>
  </DialogoMidia>;
}

export function ContaMidia({ fonte, ajustes = false, travada = false, children }) {
  const { conta, servico, catalogo, ocupado, conferir, erro, link, executar } = fonte;
  const [confirmar, setConfirmar] = useState(false);
  const [chaveAberta, setChaveAberta] = useState(false);
  const video = servico === "higgsfield";
  const Icone = video ? Clapperboard : AudioLines;
  const nome = nomes[servico];
  const status = ocupado ? tr("Verifying…") : conta?.aguardando ? tr("Waiting for browser authorization") :
    erro ? tr("Verification pending") : conta?.verificado ? tr("Connected") :
      conta?.configurado ? (video ? tr("Session saved") : tr("Key configured")) : tr("Disconnected");
  const detalhe = catalogo ? video ? catalogo.modelos.length + tr(" video models") :
    catalogo.vozes.length + (catalogo.mais ? tr("+ voices") : tr(" voices")) : conta?.configurado ? null :
      video ? tr("Sign in with your account") : tr("API key");
  const desativado = ocupado || travada;
  return <section className="st-panel-box st-conta-midia" aria-label={tr("Account ") + nome}
    data-servico={servico} tabIndex={ajustes ? -1 : undefined}>
    <div className="st-midia-linha">
      <div className="st-midia-cabecalho">
        <Icone size={21} aria-hidden="true" />
        <div>
          <strong>{nome}{video && ajustes ? " MCP" : ""}</strong>
          <p role="status">{!erro && conta?.verificado && !ocupado && <span className="st-midia-ok" />}
            {status}{detalhe && !erro && !conta?.aguardando && !ocupado && <> · {detalhe}</>}</p>
        </div>
        {!ajustes && !travada && <a className="st-btn st-btn-ghost st-gerir-midia" aria-label={tr("Manage ") + nome}
          title={tr("Manage ") + nome} href={"#" + caminhoDe("ias") + "?producao=" + servico}><Settings2 size={17} /></a>}
      </div>
      <div className="st-midia-botoes">
        {children}
        {conta?.aguardando ? <>
          {link ? <a className="st-btn" href={link} target="_blank" rel="noreferrer">{tr("Open sign-in page")} <ArrowUpRight size={15} /></a>
            : <button type="button" className="st-btn" onClick={() => executar("conectar")} disabled={desativado}>{tr("Open sign-in page")} <ArrowUpRight size={15} /></button>}
          <button type="button" className="st-btn" onClick={() => executar("cancelar")} disabled={desativado}>{tr("Cancel sign-in")}</button>
        </> : <>
          {video && conta && !conta.configurado && <button type="button" className="st-btn st-btn-primary"
            disabled={desativado} onClick={() => executar("conectar")}><Link2 size={15} />{tr("Connect Higgsfield")}</button>}
          {!video && conta && (ajustes || !conta.configurado || erro) && <button type="button"
            className={"st-btn" + (conta.configurado ? "" : " st-btn-primary")} onClick={() => setChaveAberta(true)}
            disabled={desativado} aria-haspopup="dialog"><KeyRound size={15} />
            {conta.configurado ? tr("Change key") : tr("Connect ElevenLabs")}</button>}
          {(conta?.configurado || !conta) && <button type="button" className="st-btn"
            aria-label={(conta?.verificado ? tr("Refresh ") : tr("Verify ")) + nome} onClick={() => conferir(true)} disabled={desativado}>
            <RefreshCw size={15} />{conta?.verificado ? tr("Refresh") : tr("Verify")}</button>}
          {ajustes && conta?.configurado &&
            <button type="button" className="st-btn" onClick={() => setConfirmar(true)} disabled={desativado}
              aria-label={tr("Disconnect ") + nome}><Unplug size={15} />{tr("Disconnect")}</button>}
        </>}
        {ajustes && <a className="st-btn" href={"#" + caminhoDe(video ? "higgsfield" : "vozes")}>
          {video ? tr("Open clips") : tr("Open voices")}<ArrowUpRight size={15} /></a>}
      </div>
    </div>
    {erro && <p role="alert" className="st-midia-erro">{erro}</p>}
    {chaveAberta && <ChaveElevenLabs troca={conta?.configurado} fechar={() => setChaveAberta(false)}
      aoConectar={() => conferir(true)} />}
    {confirmar && <DialogoMidia titulo={tr("Disconnect ") + nome + "?"} aoFechar={() => setConfirmar(false)}>
      <div className="st-dialog-body">
        <p>{video ? tr("This removes the session and local request list. Your videos stay in your Higgsfield account.") :
          tr("Enter the key again to use your voices. It will remain valid on ElevenLabs.")}</p>
        <p>{tr("This affects only FrameAnything on this computer.")}</p>
      </div>
      <div className="st-dialog-foot">
        <button type="button" className="st-btn" onClick={() => setConfirmar(false)}>{tr("Cancel")}</button>
        <button type="button" className="st-btn st-btn-danger" onClick={() => { setConfirmar(false); executar("desconectar"); }}>{tr("Disconnect on this computer")}</button>
      </div>
    </DialogoMidia>}
  </section>;
}

export function ProvedoresMidia({ destino }) {
  const video = useContaMidia("higgsfield", false);
  const voz = useContaMidia("elevenlabs", false);
  const grupo = useRef(null);
  useEffect(() => {
    if (!Object.hasOwn(nomes, destino)) return;
    const alvo = grupo.current.querySelector('[data-servico="' + destino + '"]');
    alvo.focus({ preventScroll: true });
    alvo.scrollIntoView({ block: "center" });
  }, [destino]);
  return <section className="st-provedores-midia" aria-label={tr("Video and voice accounts")} ref={grupo}>
    <h2>{tr("Video and voice")}</h2>
    <ContaMidia fonte={video} ajustes />
    <ContaMidia fonte={voz} ajustes />
  </section>;
}
