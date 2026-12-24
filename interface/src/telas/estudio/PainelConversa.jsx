import { activityLabel } from "../../i18n/display.js";
import { tr, regional, locale, studioLabel } from "../../i18n/locale.js";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, FilePenLine, ListChecks, Layers, MessageSquarePlus, SlidersHorizontal, Undo2, X, Expand, BookOpen } from "lucide-react";
import AIComposer from "@/components/ui/ai-prompt-composer-with-model-selector";
import { DecisionInbox } from "@/components/ui/decision-inbox";
import AndamentoResposta from "./AndamentoResposta.jsx";
import { MessageActions } from "@/components/ui/message-actions";
import { TrilhaConversa } from "./TrilhaConversa.jsx";
import { useConversa } from "./useConversa.js";
import { comAnexos, decisaoPendente } from "../../studio/briefing.js";
import { idsDaFolha } from "../../studio/folhaContato.js";
import { metasDoTurno } from "../../studio/revisao.js";
import { caminhoDe } from "../rotas.js";
import SeletorModelo from "./SeletorModelo.jsx";
import { desfazerResposta, lerAnteriores, pararConversa, responderPedido } from "./studioApi.js";
import { Clapperboard, Crosshair, Film, MessageCircle, PanelLeftOpen } from "lucide-react";
import HistoricoConversas from "./HistoricoConversas.jsx";
import { useRevisao } from "./edicao/useRevisao.js";
import Proposta from "./edicao/Proposta.jsx";
import { editaCampanha } from "../../studio/provedores.js";
import ProducaoChat, { useRegistroProducao } from "./ProducaoChat.jsx";
import { abrirGravacao } from "../../studio/gravacao.js";
import { descartarProducao, salvarProducao } from "./studioApi.js";
import { formatarTempo } from "../../i18n/display.js";
import { ehMidia } from "../../studio/midiaCenas.js";
import TextoResposta from "./edicao/TextoResposta.jsx";
import ParametrosPedido from "./edicao/ParametrosPedido.jsx";
import Desenho from "./edicao/Desenho.jsx";
import Amostra from "./edicao/Amostra.jsx";
const MesaVideo = lazy(()=>import("./edicao/MesaVideo.jsx"));
const EscolherVideo = lazy(()=>import("./edicao/EscolherVideo.jsx"));

const exemplos = () => ([
  [FilePenLine, tr("Write five scripts"), tr("Write five scripts with different hooks for the current campaign.")],
  [Layers, tr("Compare styles"), tr("Compare a video style with a motion pack for this campaign. Show the differences before applying anything.")],
  [ListChecks, tr("Review campaign"), tr("Check this campaign for issues and tell me what’s missing.")],
]);
const abrirContas = "/configuracoes";

// Um erro ao baixar as ilustrações não pode derrubar a conversa.
const FolhaContato = lazy(() => import("./FolhaContato.jsx").catch(() => ({
  default: ({ ids, quadros, navegar }) => <div className="st-actions">
    <p role="alert">{tr("Couldn’t display thumbnails. You can open each option in the editor.")}</p>
    {ids.filter(id => quadros[id]).map(id => <button className="st-btn" key={id}
      onClick={() => navegar(caminhoDe("editor", id))}>{tr("Open")} {id.toUpperCase()}</button>)}
  </div>,
})));

function Mensagem({ m, anterior, pedidos, abrirIas, escrevendo, citar, quadros, opcao, marcar, navegar, ocupado, caixa, desfazer, edicao, arquivada, abrirSkills, andamento, revisar }) {
  const dono = m.quem === "voce";
  const ids = useMemo(() => idsDaFolha(m), [m]);
  const metas = useMemo(() => ids.length ? metasDoTurno(m, anterior) : undefined, [m, anterior, ids]);
  const nomes = { codex: "Codex", claude: "Claude", gemini: "Antigravity", opencode: "OpenCode",
    kiro: "Kiro", grok: "Grok Build", muse: "Muse Code", pi: "Pi" };
  const autor = dono ? tr("You") : m.provedor || nomes[m.ia?.split("~")[0]] || tr("Studio AI");
  return (
    <article className="st-conv-msg" data-dono={dono} data-desfeito={!!m.desfeito}>
      <header><strong>{autor}</strong>
        {m.modelo && <span className="st-conv-modelo" title={m.modelo}>{m.nomeModelo || m.modelo}</span>}
        {m.quando && <time dateTime={m.quando} className="st-mono">
          {new Date(m.quando).toLocaleTimeString(regional(), { hour: "2-digit", minute: "2-digit" })}
        </time>}
      </header>
      {m.avisos?.map((aviso, i) => <p className="st-conv-aviso" key={i}>{aviso}</p>)}
      {m.anexoIgnorado === true && <p className="st-conv-aviso">{tr("An unreadable skill was skipped. Your message is unchanged.")}</p>}
      {dono && !!m.skills?.length && <div className="st-skills-enviadas" role="group" aria-label={tr("Selected skills")}>
        {m.skills.map(v => <button key={v.id} type="button" className="st-btn st-btn-sm" title={v.nome + " · " + studioLabel(v.licenca)}
          onClick={() => abrirSkills({ id:v.id, nome:v.nome })}><BookOpen size={14} aria-hidden="true"/><span>{v.nome}</span></button>)}
      </div>}
      {dono && m.alvo && <span className="st-mensagem-alvo">{tr("About")} {m.alvo.toUpperCase()}</span>}
      {!!m.atividades?.length && <TrilhaConversa atividades={m.atividades} pedidos={pedidos} escrevendo={escrevendo}
        folha={ids} desfeito={m.desfeito} abrirSkills={abrirSkills} />}
      {m.texto && (dono || escrevendo ? <p className="st-conv-texto">{m.texto}</p> :
        <TextoResposta texto={m.cancelado && m.texto === "Parei a pedido seu." ? tr("Stopped at your request.") : m.texto}/>)}
      {escrevendo && <AndamentoResposta mensagem={m} autor={autor} {...andamento}/>}
      {m.erro && <p className="st-conv-erro">{studioLabel(m.erro)}</p>}
      {revisar && !m.desfeito && (m.cancelado || m.erro) && !m.producaoId && anterior?.quem === "voce" &&
        anterior.turnoId === m.turnoId && !anterior.respostaA && !anterior.alvo &&
        <button type="button" className="st-btn st-btn-sm" onClick={() => citar(anterior.texto)}>
          <FilePenLine size={14} aria-hidden="true"/>{tr("Review request")}
        </button>}
      {m.erro && /logada|conta|instalada|modelo|configurações/i.test(m.erro) &&
        <button className="st-btn st-btn-sm" onClick={abrirIas}>{tr("Open Settings")}</button>}
      {m.desfeito && <span className="st-conv-aviso">{tr("Changes undone")}</span>}
      {m.cancelado && m.texto !== "Parei a pedido seu." && <span className="st-conv-aviso">{tr("Reply interrupted")}</span>}
      {!arquivada && !escrevendo && ids.length > 0 && <Suspense fallback={<p role="status">{tr("Loading openings…")}</p>}>
        <FolhaContato mensagemId={m.id} ids={ids} quadros={quadros} opcao={opcao} marcar={marcar}
          navegar={navegar} ocupado={ocupado} caixa={caixa} edicao={edicao} metas={metas} />
      </Suspense>}
      {!arquivada && !escrevendo && m.proposta && !m.producaoId && !m.desfeito && <Proposta mensagem={m} edicao={edicao} ocupado={ocupado}/>}
      {!dono && !escrevendo && ((m.texto && !m.cancelado) || desfazer) &&
        <MessageActions text={m.cancelado ? "" : m.texto} onQuote={texto => citar("> " + texto.split("\n").join("\n> ") + "\n")}>
          {desfazer}
        </MessageActions>}
    </article>
  );
}

function MensagensAnteriores({ id, total, lista, citar, abrirIas, abrirSkills }) {
  const [pagina, definir] = useState({ antes: total, mensagens: [] });
  const [carregando, carregar] = useState(false);
  const [erro, avisar] = useState("");
  const altura = useRef(null);
  useLayoutEffect(() => {
    const el = lista.current;
    if (el && altura.current !== null) {
      el.scrollTop = el.scrollHeight - altura.current;
      altura.current = null;
    }
  }, [pagina, lista]);
  async function mostrar() {
    carregar(true);
    avisar("");
    try {
      const parte = await lerAnteriores(id, pagina.antes);
      if (lista.current) altura.current = lista.current.scrollHeight - lista.current.scrollTop;
      definir({ antes: parte.antes, mensagens: [...parte.mensagens, ...pagina.mensagens] });
    } catch { avisar(tr("Couldn’t open the messages. Try again.")); }
    finally { carregar(false); }
  }
  return <>
    {pagina.antes > 0 && <button type="button" className="st-btn st-btn-sm st-hist-antes"
      disabled={carregando} onClick={mostrar}>{carregando ? tr("Loading…") : tr("Show earlier messages")}</button>}
    {erro && <p role="alert" className="st-conv-erro">{erro}</p>}
    {pagina.mensagens.map(m => <Mensagem abrirSkills={abrirSkills} key={m.id} m={m} arquivada pedidos={[]} citar={citar} abrirIas={abrirIas}/>)}
  </>;
}

function Abertura({ principal, anexar, abrirSkills, navegar }) {
  return <div className="st-conv-vazia">
    {principal && <button type="button" className="st-amostras" onClick={() => navegar("/estilos")}
      title={tr("Explore video styles")} aria-label={tr("Explore video styles")}>
      {["planeta","xicara","aviao"].map(tipo=><span key={tipo} className="st-cartao-desenho" aria-hidden="true">
        <Desenho tipo={tipo} traco={2.5}/></span>)}
    </button>}
    {principal ? <h1>{tr("What video will you make?")}</h1> : <h3>{tr("What will you make?")}</h3>}
    {principal && <p>{tr("Describe your idea. We can work out the details together.")}</p>}
    <div className="st-atalhos-conversa">
      {exemplos().map(([Icone, titulo, exemplo]) => (
        <button type="button" className="st-conv-exemplo" key={titulo} title={exemplo}
          onClick={() => anexar(exemplo)}>
          <Icone size={16} /><span>{titulo}</span>{!principal && <ArrowUpRight size={15} />}
        </button>
      ))}
      {!principal && <button className="st-conv-exemplo" onClick={abrirSkills}><BookOpen size={16}/><span>{tr("Video skills")}</span><ArrowUpRight size={15}/></button>}
    </div>
  </div>;
}

export default function PainelConversa(props) {
  const chat = useConversa(props);
  // O fluxo, o provedor e os rascunhos vivem acima desta chave. A mesa,
  // os diálogos e os formulários de decisão pertencem à conversa ativa.
  return <ConversaAtiva key={chat.chaveConversa} {...props} chat={chat}/>;
}

const chaveHistorico = "estudio.conversa.historico.recolhido";
function ConversaAtiva(props) {
  const { principal, aberto, aoFechar, abrirSkills, aoPedirDecisao } = props;
  const { contas, controle, selecionada, contaAtual, disponivel, modo, setModo, texto, setTexto, anexar, anexos, setAnexos,
    rede, erroIA, erro, pronto, ocupado, caixa, lista, estado, abrirIas, navegar, executar, montagemRecebida,
    umPedido, setUmPedido, pedirBriefing, setPedirBriefing, ignorada, setIgnorada, enviar, chegarAoFim, reconectar, opcao, setOpcao } = props.chat;
  const { conversaId, mensagens, pedidos, turno, rascunho, podeDesfazer, quadros = {} } = estado;
  const ultima = mensagens.at(-1);
  const parar = () => turno && executar(() => pararConversa(conversaId, turno.id));
  const rotuloDesfazer = estado.exclusaoDesfazivel ? tr("Undo deletion of ") + estado.exclusaoDesfazivel : tr("Undo this reply");
  const desfazer = podeDesfazer && !turno && <button type="button" aria-label={rotuloDesfazer} title={rotuloDesfazer}
    disabled={ocupado || !pronto} onClick={() => executar(() => desfazerResposta(conversaId))}>
    <Undo2 size={15}/>{estado.exclusaoDesfazivel ? rotuloDesfazer : tr("Undo")}
  </button>;
  const questao = !turno && decisaoPendente(ultima);
  const respondendo = questao && questao.id !== ignorada;
  const marcar = useCallback(alvo => {
    if (questao) setIgnorada(questao.id);
    setOpcao(alvo);
  }, [questao, setOpcao]);
  const alvo = respondendo ? questao.opcao : opcao;
  const quadro = alvo && quadros[alvo.id];
  const codigo = alvo?.id.toUpperCase();
  const mudou = alvo && (quadro?.versao !== alvo.versao || !mensagens.some(m => m.id === alvo.mensagemId && !m.desfeito));
  useEffect(() => { if (!mensagens.length) setOpcao(null); }, [mensagens.length, setOpcao]);
  const decisao = respondendo ? questao.id : !turno && pedidos.find(p => p.estado === "pendente")?.id;
  useEffect(() => { if (decisao) aoPedirDecisao(); }, [decisao, aoPedirDecisao]);
  const [previa, exibir] = useState(null);
  const r = useRevisao({ caixa, conversaId, bloqueado:ocupado || !!turno, motion:estado.recursosProducao?.motion === true,
    aoAbrir:()=>{ setOpcao(null); setIgnorada(questao?.id); exibir(null); } });
  const [estreito, estreitar] = useState(()=>matchMedia("(max-width:1099px)").matches);
  const compacto = !!r.s && (!principal || estreito);
  const ativo = aberto && (!compacto || r.compacta==="mesa");
  const conversaVisivel = aberto && (!compacto || r.compacta==="chat");
  const inicio = !mensagens.length && !turno && !r.s;
  const bloqueado = r.bloqueio || !pronto || !disponivel || !!erroIA || (!r.s && !!mudou);
  const edicao = { previa, exibir, abrir:r.abrir, editando:!!r.s, proposta:r.proposta };
  const painel = useRef(null);
  const [recolhido, recolher] = useState(() => {
    try { return localStorage.getItem(chaveHistorico) === "1"; } catch { return false; }
  });
  const [gaveta, mostrarGaveta] = useState(false);
  const flutuante = estreito || !!r.s;
  const mostrarHistorico = principal && (flutuante ? gaveta : !recolhido);
  const impedimento = r.temporario ? tr("Save the edit before switching chats.") :
    turno ? tr("Wait for the reply or stop the assistant before switching chats.") : "";
  const travado = !!impedimento || r.bloqueio || !pronto;
  const trocar = id => !travado && props.chat.trocar(id, r.sujo);
  function historico(exibir) {
    if (flutuante) mostrarGaveta(exibir);
    else {
      recolher(!exibir);
      try { localStorage.setItem(chaveHistorico, exibir ? "0" : "1"); } catch { /* Preferência só nesta janela. */ }
    }
    requestAnimationFrame(() => document.querySelector(exibir ? "#st-historico .st-hist-icone" : ".st-hist-gatilho")?.focus({ preventScroll: true }));
  }
  useEffect(() => { if (!principal || !flutuante) mostrarGaveta(false); }, [principal, flutuante]);
  useEffect(() => {
    const pedido = props.pedidoMontagem;
    if (!conversaId || !principal || !pedido || montagemRecebida.current === pedido || r.bloqueio) return;
    montagemRecebida.current = pedido;
    r.abrir(pedido.id);
  }, [principal, props.pedidoMontagem, r.bloqueio, conversaId]);
  useEffect(()=>{
    const media=matchMedia("(max-width:1099px)");
    const atualizar=()=>estreitar(media.matches);
    media.addEventListener("change",atualizar);
    return ()=>media.removeEventListener("change",atualizar);
  },[]);
  useEffect(()=>{if(decisao || props.pedidoEstilo)r.alternar("chat");},[decisao,props.pedidoEstilo]);
  useEffect(()=>{
    function atalhos(e) {
      if(e.defaultPrevented || e.isComposing || e.altKey || !(e.ctrlKey || e.metaKey) ||
         document.querySelector("dialog[open],:popover-open")) return;
      if(e.key.toLowerCase()==="k") {
        e.preventDefault();
        if(!aberto)props.aoAbrir();
        r.listar(true);
      }
      if(!aberto || !r.s || !painel.current?.contains(e.target) || e.target.closest("input,textarea,select,[contenteditable]"))return;
      if(e.key.toLowerCase()==="z"){e.preventDefault();r.voltar(e.shiftKey);}
      if(e.key.toLowerCase()==="y"){e.preventDefault();r.voltar(true);}
    }
    window.addEventListener("keydown",atalhos);
    return ()=>window.removeEventListener("keydown",atalhos);
  });
  const producao = estado.producao;
  const registro = useRegistroProducao(producao, conversaId, pronto);
  const direcao = estado.recursosProducao?.direcao && !estado.producaoIndisponivel;
  const somenteTexto = selecionada && !editaCampanha(selecionada.tipo);
  const podeProduzir = direcao && !somenteTexto && modo === "Build" && controle.escolha?.permissao !== "leitura" && !r.s && !opcao;
  const emProducao = producao && !["descartada", "salva"].includes(producao.fase);
  // A escolha vale para este pedido. Uma produção encerrada não converte a
  // próxima mensagem comum em outro pedido por engano.
  useEffect(() => {
    if (producao?.fase === "salva" || producao?.fase === "descartada") setUmPedido(null);
  }, [producao?.fase, setUmPedido]);
  const produzir = podeProduzir && (umPedido ?? !!emProducao);
  const retomada = emProducao && { producaoId: producao.producaoId, revisao: producao.revisao };
  const editandoPedido = !!r.s?.ficha.producaoId && r.s.ficha.producaoId === producao?.producaoId;
  const manual = r.sujo && editandoPedido;
  const edicaoDoPedido = !!(r.s?.ficha.producaoId && producao?.producaoId === r.s.ficha.producaoId &&
    producao.revisao === r.s.ficha.revisao && !manual && !r.s.ponto && !pedirBriefing && modo === "Build" &&
    direcao && !somenteTexto && controle.escolha?.permissao !== "leitura");
  const { skills, setSkills, reenviadas } = props.chat;
  const permiteSkills = estado.recursosProducao?.skills;
  const retomarSelecao = (produzir || edicaoDoPedido) && emProducao;
  const ponto = retomarSelecao ? registro.atual : null;
  // A operação aplicada automaticamente pertence ao plano. Só uma escolha
  // explícita da pessoa limita as próximas consultas do modelo.
  const herdadas = ponto?.referenciasDesligadas ? [] :
    ponto?.vinculos.length && !ponto.tecnicaAutomatica ? ponto.vinculos : null;
  const escolhaSkills = skills ?? (retomarSelecao ? reenviadas ?? herdadas : null);
  const selecionadas = permiteSkills && Array.isArray(escolhaSkills) ? escolhaSkills : [];
  const semSkills = Array.isArray(escolhaSkills) && !escolhaSkills.length;
  const indisponiveis = !permiteSkills && !ponto?.tecnicaAutomatica && !!ponto?.vinculos.length;
  const restaurarSkills = () => setSkills(retomarSelecao ? "auto" : null);
  const pesquisa = somenteTexto || rede || indisponiveis ? null : {
    ativa: !semSkills, bloqueada: ocupado || !!turno || !!(retomarSelecao && !ponto),
    mudar: () => semSkills ? restaurarSkills() : setSkills([]),
  };
  const anexarSkill = item => {
    if (selecionadas.length >= 3 || selecionadas.some(v => v.id === item.id)) return;
    setSkills([...selecionadas, item]);
    if (respondendo) setIgnorada(questao.id);
    if (compacto) r.conversa();
    requestAnimationFrame(() => caixa.current?.focus());
  };
  const pedidoDigitado = texto.trim() || (anexos.length ? tr("Read the attached material.") : "");
  const total = comAnexos(pedidoDigitado, anexos, locale()).length;
  useEffect(() => {
    if (aberto && !principal && matchMedia("(max-width: 1099px)").matches) {
      (caixa.current ?? painel.current.querySelector(".st-pergunta:not([hidden]) h2"))?.focus();
    }
  }, [aberto, principal, caixa]);
  useEffect(() => {
    if (props.pedidoEstilo) { setPedirBriefing(false); setIgnorada(questao?.id); }
  }, [props.pedidoEstilo]);
  async function enviarPedido() {
    if (bloqueado || !pedidoDigitado || total > 8000) return;
    const pedido = produzir || edicaoDoPedido ? (retomada ? { retomar:retomada } : { producao:true }) : {};
    if (await enviar({ texto: pedidoDigitado, ...pedido, ...(pedirBriefing && !pedido.retomar && { briefing: true }), ...(r.s && !edicaoDoPedido && { edicao:r.dados() }) })) {
      setPedirBriefing(false);
      if (edicaoDoPedido) r.fechar();
      else if(r.s)r.alternar("chat");
    }
  }
  const voltarAoTexto = () => {
    if (respondendo) setIgnorada(questao.id);
    requestAnimationFrame(() => caixa.current?.focus());
  };
  function fechar() {
    aoFechar();
    document.querySelector(".st-conv-alternar")?.focus();
  }
  return (<>
    {props.children && props.children({ selecionadas, pesquisa, somenteTexto, aoAnexar:permiteSkills ? anexarSkill : undefined })}
    {mostrarHistorico && <HistoricoConversas chat={props.chat} fechar={() => historico(false)} flutuante={flutuante}
      bloqueado={travado} impedimento={impedimento} trocar={trocar}/>}
    <div className="st-conversa e-monitor-chat" id="st-conversa" ref={painel} role={principal ? "main" : "complementary"}
      data-unsaved={!!(r.sujo || r.ocupado || texto.trim() || anexos.length ||
        Object.values(props.chat.rascunhos).some(d => d.texto?.trim() || d.anexos?.length || (Array.isArray(d.skills) && d.skills.length)))}
      aria-label={tr("AI chat")} hidden={!aberto} data-principal={principal} data-inicio={inicio}
      data-editando={!!r.s} data-compacto={compacto} data-aba={r.compacta}
      onDragOver={e=>{if(e.dataTransfer.types.includes("Files"))e.preventDefault();}}
      onDrop={e=>{
        if(!e.dataTransfer.files.length)return;
        e.preventDefault();
        const arquivos=Array.from(e.dataTransfer.files);
        if(!r.bloqueio && arquivos.every(ehMidia))r.importar(arquivos);
        else if(!r.bloqueio)r.falhar(tr("Drop text files in the message box. To edit, choose images, videos or audio."));
      }}
      onKeyDown={e => {
        if (e.key !== "Escape" || painel.current?.querySelector("dialog[open],:popover-open")) return;
        e.stopPropagation();
        if (respondendo) voltarAoTexto();
        else if (pedirBriefing) setPedirBriefing(false);
        else if (!principal) fechar();
      }}>
      <header className="st-conv-topo">
        {principal && (!mostrarHistorico || flutuante) && <button type="button" className="st-btn st-btn-sm st-btn-ghost st-hist-gatilho"
          aria-label={tr("Open chat history")} title={tr("Open chat history")}
          aria-expanded={mostrarHistorico} aria-controls={mostrarHistorico ? "st-historico" : undefined}
          aria-haspopup={flutuante ? "dialog" : undefined} onClick={() => historico(true)}><PanelLeftOpen size={18}/></button>}
        <div>
          {!principal && <h2>{tr("Chat")}</h2>}
          <button type="button" className="st-conv-conta" onClick={abrirIas}
            title={selecionada ? tr("Set up accounts · ")+contaAtual : tr("Set up accounts")}>
            <span className="st-dot" data-pronta={disponivel && pronto && !erroIA} />
            <span className="st-conta-da-conversa">{selecionada ? contaAtual
              : contas ? tr("Select a connected provider") : rede ? tr("Unavailable") : tr("Checking accounts…")}</span>
            <span className="st-conta-resumo">{selecionada ? selecionada.nome + (selecionada.metodo==="chave" ? tr(" · paid") : "")
              : contas ? tr("Connect AI") : rede ? tr("Unavailable") : tr("Accounts…")}</span>
            <SlidersHorizontal size={13} aria-hidden="true" />
          </button>
        </div>
        <button className="st-atalho-mesa" type="button" onClick={()=>r.listar(true)}
          aria-label={tr("Edit video")} title={tr("Edit video or find tools (Ctrl + K)")} aria-keyshortcuts="Control+k">
          <Clapperboard size={16}/><span>{tr("Edit video")}</span><kbd aria-hidden="true"/></button>
        {principal && <button className="st-biblioteca-atalho" type="button" onClick={abrirSkills} title={tr("Video skills")} aria-label={tr("Video skills")}><BookOpen size={16}/><span>{tr("Video skills")}</span></button>}
        {!principal && <button className="st-btn st-btn-sm st-btn-ghost" type="button" aria-label={tr("Expand chat")}
          title={tr("Expand chat")} onClick={() => navegar("/")}><Expand size={16}/></button>}
        {!mostrarHistorico && <button type="button" className="st-btn st-btn-sm st-btn-ghost" onClick={() => trocar(null)}
          disabled={travado} title={impedimento || tr("New chat")} aria-label={tr("New chat")}>
          <MessageSquarePlus size={17} />
        </button>}
        {!principal && <button type="button" className="st-btn st-btn-sm st-btn-ghost" onClick={fechar} aria-label={tr("Close chat")} title={tr("Close chat")}><X size={17} /></button>}
      </header>
      {(r.lista || r.confirmacao) && aberto && <Suspense fallback={<span role="status">Abrindo…</span>}>
        <EscolherVideo {...{r,navegar,abrirSkills,pedido:texto}}/>
      </Suspense>}
      {compacto && <div className="st-modo-mesa" role="group" aria-label={tr("Workspace")}>
        <button type="button" aria-pressed={ativo} onClick={()=>r.alternar("mesa")}><Film size={15}/>{tr("Video edit")}</button>
        <button type="button" aria-pressed={conversaVisivel} onClick={r.conversa}><MessageCircle size={15}/>{tr("Chat")}{decisao ? " · 1" : ""}</button>
      </div>}
      {r.s && <Suspense fallback={<div className="st-mesa-chat" role="status">Abrindo a montagem…</div>}>
        <MesaVideo r={r} ativo={ativo} aoEditar={id => navegar(caminhoDe("editor", id))}/>
      </Suspense>}
      {inicio && <Abertura principal={principal} anexar={frase => !texto.endsWith(frase) && anexar(frase)} abrirSkills={abrirSkills} navegar={navegar} />}
      <div role="log" aria-live="polite" aria-label={tr("Conversation history")} tabIndex={0}
        className="st-conv-log" ref={lista} onScroll={chegarAoFim} hidden={inicio}>
        <div className="st-mensagens">
        {estado.totalAnterior > 0 && <MensagensAnteriores abrirSkills={abrirSkills} key={estado.totalAnterior} total={estado.totalAnterior}
          id={conversaId} lista={lista} citar={anexar} abrirIas={abrirIas}/>}
        {r.s && !mensagens.length && !turno && <div className="st-conv-edicao-vazia">
          <h2>{tr("What should we change?")}</h2>
          <p>{tr("Pause and mark an area or describe the change. Compare the proposal before applying it.")}</p>
          {[tr("Speed up the opening."),tr("Write a caption for this scene."),tr("Increase the video contrast.")].map(t=>
            <button key={t} type="button" className="st-conv-exemplo" onClick={()=>anexar(t)}>{t}<ArrowUpRight size={14}/></button>)}
        </div>}
        {mensagens.map((m,i) => <Mensagem abrirSkills={abrirSkills} key={m.id} m={m} anterior={mensagens[i-1]} pedidos={pedidos} abrirIas={abrirIas} citar={anexar}
          quadros={quadros} opcao={alvo?.mensagemId === m.id ? alvo : null} marcar={marcar} navegar={navegar}
          revisar={m === ultima && !turno && !ocupado && !emProducao && !r.s && !questao && !texto && !anexos.length}
          ocupado={r.bloqueio} caixa={caixa} edicao={edicao} desfazer={m === ultima && desfazer} />)}
        {estado.producaoIndisponivel && <p role="status" className="st-conv-aviso">{tr("This draft needs another version of the studio. Start a new chat to keep it intact.")}</p>}
        {producao && <ProducaoChat key={producao.producaoId} resumo={producao} conversaId={conversaId}
          habilitada={direcao} motion={estado.recursosProducao?.motion} ocupado={r.bloqueio || !pronto} emCurso={!!questao} manual={manual} editando={editandoPedido} registro={registro}
          selecao={controle.escolha} contaSelecionada={selecionada} modeloSelecionado={controle.modelo}
          modeloPronto={disponivel && pronto && !erroIA && !rede} modeloCarregando={controle.carregando} modeloInvalida={controle.invalida}
          modo={modo} emTurno={!!turno} chatOcupado={ocupado}
          aoComparar={p=>r.abrirProducao(p, !direcao || p.fase === "interrompida")} aoVoltar={r.fechar} aoSalvarEdicao={()=>r.aplicar(false)}
          aoDescartar={p=>executar(()=>descartarProducao(p))}
          aoSalvar={p=>executar(()=>salvarProducao(p))}
          aoGravar={abrirGravacao}
          enviaMensagem={!!pedidoDigitado || (Array.isArray(skills) && skills.length > 0)}
          aoRetomar={podeProduzir && !bloqueado && total <= 8000 ? ()=>{
            setUmPedido(true);
            enviar({ texto:pedidoDigitado || tr("Continue from the last saved step."), retomar:retomada });
          } : undefined}/>}
        {turno && rascunho && <Mensagem key={turno.id} abrirSkills={abrirSkills} m={rascunho} pedidos={pedidos}
          escrevendo abrirIas={abrirIas} andamento={{ desde:turno.desde, conectado:pronto && !rede, ocupado, parar,
            salvo:producao?.fase === "rascunho" }}/>}
        {pedidos.filter(p => p.estado === "pendente").map(p => (
          <div className="st-conv-pedido" key={p.id}>
            <strong>{activityLabel(p.rotulo)}?</strong>
            <p>{tr("This variation will only be deleted with your approval.")}</p>
            <div className="st-actions">
              <button className="st-btn st-btn-sm" disabled={ocupado || !pronto || !!turno}
                onClick={() => executar(() => responderPedido(p.id, true, conversaId))}>{tr("Approve")}</button>
              <button className="st-btn st-btn-sm st-btn-ghost" disabled={ocupado || !pronto || !!turno}
                onClick={() => executar(() => responderPedido(p.id, false, conversaId))}>{tr("Decline")}</button>
            </div>
          </div>
        ))}
        {questao && !respondendo && <button className="st-btn" type="button" onClick={() => setIgnorada(null)}>
          {questao.escolha.perguntas ? tr("Resume brief") : tr("Answer question")}</button>}
        </div>
      </div>
      <div className="st-conv-rodape">
        {(!r.s || !ativo) && (r.erro || r.ocupado) && <div className="st-conv-erro" role={r.erro?"alert":"status"}>
          <p>{studioLabel(r.erro) || tr("Opening edit…")}</p>
          {r.erro && <button type="button" className="st-btn st-btn-sm" onClick={()=>r.falhar("")}>{tr("Dismiss notice")}</button>}
        </div>}
        {(rede || erroIA || erro) && <div className="st-conv-erro" role="alert">
          <p>{studioLabel(rede || erroIA || erro)}</p>
          {(rede || erroIA) && <button className="st-btn st-btn-sm" onClick={reconectar}>{tr("Reconnect")}</button>}
        </div>}
        {contas && !selecionada && <button className="st-btn" onClick={abrirIas}>{tr("Manage accounts")}</button>}
        {selecionada && controle.invalida && <p className="st-conv-erro" role="alert">{tr("Select an available model.")}</p>}
        {controle.carregando && <p className="st-conv-aviso" role="status">{tr("Checking model…")}</p>}
        {codigo && respondendo && <p className="st-conv-aviso" role="status">
          {mudou ? codigo + tr(" has changed. Close this question and choose the current option.") : tr("About ") + codigo}
        </p>}
        {questao && <DecisionInbox key={questao.id} card={questao.escolha} visible={conversaVisivel && respondendo}
          sample={(id,ativa)=><Amostra key={id} tipo={id} ativa={ativa}/>}
          locked={bloqueado} onClose={voltarAoTexto} onDecide={resposta => enviar({ ...resposta, respostaA: questao.id })} />}
        {!respondendo && <AIComposer inputRef={caixa} prompt={texto} setPrompt={setTexto}
            parameters={<ParametrosPedido {...{texto,setTexto,caixa}}/>} onMedia={arquivos=>r.importar(arquivos)}
            target={r.s ? (r.s.ponto ? tr("this area") : tr("this edit")) : codigo}
            context={r.s ? <div className="st-opcao-marcada st-alvo-quadro">
              <span role="status">{r.s.ponto ? <Crosshair size={16}/> : <Film size={16}/>}
                <strong>{r.s.ficha.id === "novo" ? tr("New") : r.s.ficha.roteiro.code}</strong><span title={r.s.nome}>{r.s.ponto ?
                  tr("Area ") + r.s.ponto.x + "% × " + r.s.ponto.y + "%" : r.s.nome}</span>
                <b className="st-mono">{formatarTempo(r.s.tempo)}</b></span>
              <button type="button" disabled={r.bloqueio} aria-label={r.s.ponto?tr("Remove region from request"):tr("Close chat editor")}
                onClick={()=>r.s.ponto ? r.posicionar(r.s.tempo) : r.fechar()}><X size={16}/></button>
            </div> : codigo && <div className="st-opcao-marcada" data-mudou={!!mudou}>
              <span role="status"><strong className="st-mono">{codigo}</strong>
                {mudou ? (quadro ? "Mudou. Selecione de novo para ajustar." : "Indisponível. Escolha outra opção.")
                  : <span title={quadro.nome}>{quadro.nome}</span>}</span>
              <button type="button" aria-label={tr("Deselect ") + codigo} disabled={ocupado}
                onClick={() => { setOpcao(null); caixa.current?.focus(); }}><X size={16}/></button>
            </div>}
            onePrompt={!!produzir} onOnePrompt={podeProduzir ? ligado=>{
              setUmPedido(ligado);
              if (ligado && retomada) setPedirBriefing(false);
            } : undefined}
            mode={modo} onMode={setModo} busy={ocupado || r.ocupado} disabled={bloqueado || !pedidoDigitado || total > 8000}
            videoSkills={selecionadas.map(v=>({ id:v.id, name:v.nome }))}
            onRestoreSkills={pesquisa && semSkills ? restaurarSkills : undefined}
            onRemoveSkill={id => setSkills(selecionadas.filter(v=>v.id!==id))}
            files={anexos} setFiles={setAnexos} total={total} canBrief={!bloqueado && !(produzir && retomada)} briefRequested={pedirBriefing && !(produzir && retomada)}
            active={!!turno} visible={conversaVisivel} onSubmit={enviarPedido} onStop={parar}
            readOnly={controle.escolha?.permissao === "leitura"}
            onSkill={abrirSkills} onBrief={() => { setPedirBriefing(v => !v); caixa.current?.focus(); }}
            models={contas && <SeletorModelo contas={contas} controle={controle} bloqueado={!aberto || !!turno || ocupado}
              abrirIas={abrirIas} adicionar={() => navegar(abrirContas + "?adicionar=1")} />} />}
      </div>
    </div>
  </>);
}
