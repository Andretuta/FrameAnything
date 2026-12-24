import { tr, studioLabel } from "../../i18n/locale.js";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Check, ChevronDown, Clapperboard, LoaderCircle, LogIn, MessageSquareText, Plus, RefreshCw, Trash2 } from "lucide-react";
import { contaPronta } from "../../studio/conversaEstado.js";
import { camposDoPerfil, editaCampanha, estadoPerfil, mudancasNoPerfil, origemPerfil } from "../../studio/provedores.js";
import { useProvedores } from "./useProvedores.js";
import { Aviso, CamposPerfil } from "./ControlesIA.jsx";
import { AguardarLogin, ConfirmarConta } from "./DialogosConta.jsx";
import AdicionarProvedor from "./AdicionarProvedor.jsx";
import MarcaIA from "./MarcaIA.jsx";
import UsoProvedores from "./UsoProvedores.jsx";

function Detalhes({ perfil, controle, abrir }) {
  const { dados, editar, salvar, atualizar, bloqueado } = controle;
  const [campos, mudar] = useState(() => camposDoPerfil(perfil));
  const { id, tipo, ativo, desconectada, instalada, isolado, conta, versao } = perfil;
  const programa = dados.catalogo.find(c => c.id === tipo);
  const mudancas = mudancasNoPerfil(campos, perfil);
  const pronta = contaPronta(dados, id);
  const podeAtualizar = programa.atualizavel && ativo && !desconectada && instalada && versao;
  return <div className="st-conta-detalhes">
    <div className="st-conta-acoes">
      <h3>{isolado ? tr("Separate profile") : tr("Account on this computer")}</h3>
      <p>{[conta, dados.ambiente, versao && "v" + versao].filter(Boolean).join(" · ")}</p>
      {perfil.uso && <p><span className="st-mono">{perfil.respostas ?? 0}</span> {perfil.respostas === 1 ? tr("reply") : tr("replies")} {tr("in this chat")}</p>}
      {perfil.pendencia && <p className="st-conta-cuidado">{perfil.pendencia}</p>}
      {perfil.metodo === "chave" && !pronta && <p className="st-conta-cuidado">{tr("Sign in with a subscription to use this account in chat.")}</p>}
      {id === "claude" && dados.chaveNoServidor.claude && <label className="st-field">
        <span className="st-field-label">{tr("Claude authentication")}</span>
        <select className="st-select" value={dados.config.claude.acesso} disabled={bloqueado}
          onChange={e => salvar({ claude: { acesso: e.target.value } })}>
          <option value="conta">{tr("Subscription")}</option><option value="chave">{tr("Server key · pay per use")}</option>
        </select>
      </label>}
      <div className="st-actions">
        {pronta && <button disabled={bloqueado} className="st-btn st-btn-sm" onClick={() => abrir("trocar", perfil)}>{tr("Switch account")}</button>}
        {programa.multiplo && <button disabled={bloqueado} className="st-btn st-btn-sm"
          onClick={() => abrir("nova", perfil)}><Plus size={13} />{tr("Another account")}</button>}
        {!desconectada && <button disabled={bloqueado} className="st-btn st-btn-sm"
          onClick={() => editar(id, { ativo: !ativo })}>{ativo ? tr("Pause in chat") : tr("Resume in chat")}</button>}
      </div>
      <div className="st-actions">
        <button className="st-btn st-btn-sm" disabled={bloqueado} onClick={() => atualizar(id)}>
          <RefreshCw size={13} />{tr("Verify account")}</button>
        <button className="st-btn st-btn-sm" disabled={bloqueado}
          onClick={() => abrir("programa", perfil)}>{podeAtualizar ? tr("Update app") : tr("View installation")}</button>
      </div>
      {(!programa.padrao || isolado) && <button disabled={bloqueado} className="st-btn st-btn-ghost st-btn-sm"
        onClick={() => abrir("remover", perfil)}><Trash2 size={13} />{tr("Remove profile")}</button>}
    </div>
    <form onSubmit={e => {
      e.preventDefault();
      if (campos.nome.trim() && Object.keys(mudancas).length && !bloqueado) editar(id, mudancas);
    }}>
      <CamposPerfil programa={programa} campos={campos} mudar={mudar} bloqueado={bloqueado} />
      <div className="st-actions">
        <button type="button" className="st-btn st-btn-sm st-btn-ghost" disabled={bloqueado}
          onClick={() => mudar(camposDoPerfil({ nome: programa.nome }))}>{tr("Restore defaults")}</button>
        <button className="st-btn st-btn-sm" disabled={bloqueado || !campos.nome.trim() || !Object.keys(mudancas).length}>
          <Check size={14} />{tr("Save profile")}</button>
      </div>
    </form>
  </div>;
}

function Perfil({ perfil, controle, abrir, aberto, alternar }) {
  const { dados, bloqueado, editar, conectar, atualizar } = controle;
  const ref = useRef(null);
  const detalhes = useId();
  const { id, nome, versao, desconectada, ativo } = perfil;
  const pronta = contaPronta(dados, id);
  const estado = estadoPerfil(dados, perfil);
  const origem = pronta?.metodo === "chave" ? tr("Server key") : origemPerfil(perfil);
  const conta = [origem !== nome && origem, perfil.conta].filter(Boolean).join(" · ");
  useEffect(() => {
    if (aberto) ref.current.scrollIntoView({ block: "nearest" });
  }, [aberto]);
  const [acao, executar] = pronta ? [tr("Disconnect"), () => abrir("sair", perfil)]
    : !ativo && !desconectada ? [tr("Resume"), () => editar(id, { ativo: true })]
    : perfil.instalada === false ? [tr("How to install"), () => abrir("programa", perfil)]
    : perfil.pendencia && !perfil.instalada ? [tr("Verify"), () => atualizar(id)]
    : [tr("Connect"), () => conectar(id)];
  return <article className="st-conta" aria-label={nome} data-aberto={aberto} ref={ref}>
    <div className="st-conta-linha">
      <button className="st-conta-nome" title={tr("Profile for ") + nome} onClick={alternar}
        aria-expanded={aberto} aria-controls={detalhes}>
        <MarcaIA conta={perfil} size={23} />
        <span><strong>{nome}</strong>{conta && <small>{conta}</small>}</span>
      </button>
      <span className="st-conta-versao st-mono">{versao && "v" + versao}</span>
      <span className={"st-status st-status-" + estado.tom}><span className="st-dot" />{studioLabel(estado.texto)}</span>
      <button disabled={bloqueado} aria-label={acao + " " + nome}
        className={"st-btn st-btn-sm st-conta-vinculo" + (pronta ? " st-btn-ghost" : "")} onClick={executar}>
        {acao === "Conectar" && <LogIn size={14} />}{acao}
      </button>
      <button className="st-btn st-btn-ghost st-btn-sm st-conta-seta" onClick={alternar}
        aria-label={tr("Details for ") + nome} title={tr("Details for ") + nome} aria-expanded={aberto} aria-controls={detalhes}>
        <ChevronDown size={16} />
      </button>
    </div>
    <div id={detalhes} hidden={!aberto}>{aberto && <Detalhes perfil={perfil} controle={controle} abrir={abrir} />}</div>
  </article>;
}

const grupos = () => ([
  { edicao: true, titulo: tr("Campaign editing"), Icone: Clapperboard,
    descricao: tr("Write scripts and make changes in the studio.") },
  { edicao: false, titulo: tr("Chat only"), Icone: MessageSquareText,
    descricao: tr("Suggest ideas and review copy without editing the campaign.") },
]);

export default function PainelProvedores({ criar, abrirChat, limparPedido }) {
  const controle = useProvedores();
  const { dados, aviso, erro, setErro, espera, ocupado, bloqueado, atualizar } = controle;
  const [modal, definir] = useState(criar ? { tipo: "nova" } : null);
  const [expandido, expandir] = useState(null);
  const [verificando, verificar] = useState(false);
  const abrir = (tipo, perfil) => { setErro(""); definir({ tipo, perfil }); };
  const fechar = () => { definir(null); setErro(""); if (criar) limparPedido(); };
  const verPerfil = id => { fechar(); expandir(id); };
  async function conferir() {
    verificar(true);
    try { await atualizar(); } finally { verificar(false); }
  }
  if (!dados) return erro ? <Aviso erro={erro} repetir={conferir} /> :
    <p className="st-conta-leitura" role="status"><LoaderCircle size={16} className="st-girar" />{tr("Checking accounts on this computer…")}</p>;
  return <>
    <div className="st-contas-topo">
      <div><h2>{tr("AI accounts")}</h2>
        <p>{tr("Select the model in")} <button onClick={abrirChat}>{tr("chat")} <ArrowRight size={13} /></button></p>
      </div>
      <div className="st-actions">
        <button className="st-btn" disabled={bloqueado} onClick={conferir}><RefreshCw size={15} className={verificando ? "st-girar" : ""} />
          {verificando ? tr("Verifying…") : tr("Check connections")}</button>
        <button className="st-btn st-btn-primary" disabled={bloqueado} onClick={() => abrir("nova")}>
          <Plus size={16} />{tr("Add account")}</button>
      </div>
    </div>
    {!modal && !espera && <Aviso erro={erro} aviso={aviso} dispensar={() => setErro("")} />}
    {!dados.ias.length && <p className="st-subtitle">{tr("Add an account to use AI in chat.")}</p>}
    {grupos().map(({ edicao, titulo, descricao, Icone }) => {
      const contas = dados.ias.filter(p => editaCampanha(p.tipo) === edicao);
      if (!contas.length) return null;
      const prontas = contas.filter(p => contaPronta(dados, p.id)).length;
      return <section className="st-contas-grupo" key={titulo} aria-label={titulo}>
        <header>
          <h3><Icone size={16} />{titulo}</h3>
          <p>{descricao}</p>
          <span className="st-conta-total"><span className="st-mono">{prontas}/{contas.length}</span> {prontas === 1 ? tr("ready to use") : tr("available")}</span>
        </header>
        {contas.map(p => <Perfil key={p.id} perfil={p} controle={controle} aberto={expandido === p.id}
          alternar={() => expandir(expandido === p.id ? null : p.id)} abrir={abrir} />)}
      </section>;
    })}
    <UsoProvedores />
    {espera ? <AguardarLogin controle={controle} /> :
      modal?.tipo === "nova" ? <AdicionarProvedor tipoInicial={modal.perfil?.tipo} controle={controle} fechar={fechar} verPerfil={verPerfil} /> :
      modal && <ConfirmarConta tipo={modal.tipo} perfil={modal.perfil} controle={controle} fechar={fechar} />}
  </>;
}
