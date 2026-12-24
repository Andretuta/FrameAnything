import { tr, locale } from "../../i18n/locale.js";
import { comAnexos } from "../../studio/briefing.js";
import { abrirGravacao } from "../../studio/gravacao.js";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { agruparTexto, aplicarEvento, estadoInicial, contaPronta } from "../../studio/conversaEstado.js";
import { useModelo } from "./SeletorModelo.jsx";
import { abrirConversa, editarConversa, enviarMensagem, lerConversa, lerIas, mensagemDeErro, novaConversa } from "./studioApi.js";

const abrirContas = "/configuracoes";
function idMedicao() {
  if (typeof crypto?.getRandomValues === "function") {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    return "m-" + Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  }
  return "m-" + Math.random().toString(16).slice(2, 14).padEnd(12, "0");
}
// Os anexos e o texto não enviados ficam nesta janela e nunca passam pelo índice.
// Uma resposta assíncrona só altera o rascunho da conversa que iniciou o envio.
const vazio = { modo: "Build", umPedido: null, skills: null, texto: "", opcao: null, anexos: [], pedirBriefing: false, ignorada: null };
function useRascunhos(id) {
  const [itens, guardar] = useState({});
  // Só uma troca de conversa deve recriar o campo. A primeira resposta apenas
  // dá um nome ao rascunho que já pode ter texto, seleção ou anexos em carga.
  const [primeira, identificar] = useState(null);
  useLayoutEffect(() => {
    if (id && !primeira) identificar(id);
  }, [id, primeira]);
  const chaveConversa = !primeira || id === primeira ? null : id;
  const acoes = useMemo(() => {
    const campo = nome => valor => guardar(todos => {
      const item = todos[chaveConversa] ?? vazio;
      const proximo = typeof valor === "function" ? valor(item[nome]) : valor;
      return item[nome] === proximo ? todos : { ...todos, [chaveConversa]: { ...item, [nome]: proximo } };
    });
    return { setTexto: campo("texto"), setModo: campo("modo"), setUmPedido: campo("umPedido"), setOpcao: campo("opcao"), setAnexos: campo("anexos"), setSkills: campo("skills"),
      setPedirBriefing: campo("pedirBriefing"), setIgnorada: campo("ignorada") };
  }, [chaveConversa]);
  const rascunhos = useMemo(() => {
    const { null: inicial, ...resto } = itens;
    if (primeira && inicial) resto[primeira] = inicial;
    return resto;
  }, [itens, primeira]);
  return { ...vazio, ...itens[chaveConversa], ...acoes, rascunhos, chaveConversa };
}

// Uma conexão por janela, independentemente da conversa e da posição do painel.
export function useConversa({ caminho, ir, aoMudar, aberto, aoFechar, pedidoEstilo, navegarPelaIA }) {
  const [estado, setEstado] = useState(estadoInicial);
  const [contas, setContas] = useState(null);
  const editor = useRascunhos(estado.conversaId);
  const { modo, texto, setTexto, opcao, setOpcao, anexos, setAnexos, skills, setSkills } = editor;
  const [rede, setRede] = useState("");
  const [erroIA, setErroIA] = useState("");
  const [erro, setErro] = useState("");
  const [pronto, setPronto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  // A resposta HTTP pode chegar antes do evento da nova revisão. Nesse
  // intervalo uma remoção explícita não deve ressuscitar os anexos antigos.
  const [ultimoEnvio, lembrarEnvio] = useState(null);
  const reenviadas = ultimoEnvio && ultimoEnvio.producaoId === estado.producao?.producaoId &&
    ultimoEnvio.revisao === estado.producao.revisao ? ultimoEnvio.skills : null;
  const [tentativa, setTentativa] = useState(0);
  const trava = useRef(false);
  const caixa = useRef(null);
  function anexar(frase) {
    const proximo = texto.trim() ? texto.trimEnd() + "\n" + frase : frase;
    if (comAnexos(proximo, anexos, locale()).length > 8000) { setErro(tr("Your draft is full. Shorten the text before attaching.")); return; }
    setTexto(proximo);
    caixa.current?.focus();
  }
  useEffect(() => {
    if (!pedidoEstilo) return;
    if (pedidoEstilo.codigo) setOpcao(null);
    if (pedidoEstilo.texto) { anexar(pedidoEstilo.texto); return; }
    const { nome, codigo, id, aplicado, formato } = pedidoEstilo;
    const frase = (aplicado ? tr("Please review") : tr("Please apply")) + tr(" the recipe “") + nome + "” (" + id + tr(") to ") + codigo +
      (formato && !aplicado ? tr(" in format ") + formato : "") +
      tr(". Adapt the scenes to the script, show the edit and list missing media.");
    anexar(frase);
  }, [pedidoEstilo]);
  const lista = useRef(null);
  const montagemRecebida = useRef(null);
  const noFim = useRef(true);
  const topoAnterior = useRef(0);
  const controle = useModelo(contas, aberto);
  const { escolha, conta: selecionada, disponivel } = controle;
  const automaticas = contas?.config.ordem.map(id => contaPronta(contas, id)).filter(Boolean);
  const origem = selecionada?.metodo === "chave" ? tr("paid key") :
    ({ gemini: "Google", grok: tr("uses credits"), opencode: "OpenCode", muse: "Meta", kiro: "Kiro" })[selecionada?.tipo] || tr("subscription");
  const contaAtual = escolha ? selecionada?.nome + (origem === selecionada?.nome ? "" : " · " + origem)
    : automaticas?.map(ia => ia.nome + (ia.metodo === "chave" ? tr(" (paid)") : "")).join(" → ");
  const { turno } = estado;
  const navegar = useCallback(destino => {
    ir(destino);
    if (!destino.startsWith("/configuracoes") && window.matchMedia("(max-width: 1099px)").matches) aoFechar();
  }, [ir, aoFechar]);
  const abrirIas = () => {
    if (window.matchMedia("(max-width: 1099px)").matches && aberto) aoFechar();
    navegar(abrirContas);
  };
  const navegarNoFluxo = useEffectEvent(navegarPelaIA);

  useEffect(() => {
    let ativa = true, fluxo, revisao = 0, contasId = 0;
    const trechos = agruparTexto(e => setEstado(atual => aplicarEvento(atual, e)));
    const atualizarIas = () => {
      const id = ++contasId;
      lerIas().then(r => {
        if (ativa && id === contasId) { setContas(r); setErroIA(""); }
      }).catch(e => { if (ativa && id === contasId) setErroIA(mensagemDeErro(e)); });
    };
    const falha = e => { if (ativa) { trechos.enviar(); setRede(mensagemDeErro(e)); setPronto(false); } };
    const sincronizar = async () => {
      const antes = revisao;
      const r = await lerConversa();
      if (ativa && antes === revisao) {
        trechos.limpar();
        setEstado(r);
      }
    };
    async function conectar() {
      try {
        await sincronizar();
        if (!ativa) return;
        atualizarIas();
        fluxo = new EventSource("/api/studio/chat/eventos");
        fluxo.onopen = () => {
          if (!ativa) return;
          setRede("");
          setPronto(true);
          sincronizar().catch(falha);
        };
        fluxo.onmessage = ({ data }) => {
          if (!ativa) return;
          let e;
          try { e = JSON.parse(data); }
          catch { falha(new Error(tr("Couldn’t read the chat update."))); return; }
          revisao++;
          if (e.tipo === "disco") setErro(e.erro);
          if (e.tipo === "ias") atualizarIas();
          if (e.tipo === "navegar") navegarNoFluxo(e.caminho, e.preparo);
          if (e.tipo === "gravacao") abrirGravacao(e.id,{ia:true,formato:e.formato,revisaoEdicao:e.revisaoEdicao});
          if (e.tipo === "mudou" && e.origem !== "manual") aoMudar();
          trechos.receber(e);
        };
        fluxo.onerror = () => falha(new Error(tr("Connection lost. Reconnecting…")));
      } catch (e) { falha(e); }
    }
    conectar();
    window.addEventListener("estudio-contas", atualizarIas);
    return () => {
      ativa = false;
      trechos.limpar();
      fluxo?.close();
      window.removeEventListener("estudio-contas", atualizarIas);
    };
  }, [aoMudar, tentativa]);

  useLayoutEffect(() => {
    noFim.current = true;
    topoAnterior.current = 0;
    setErro("");
  }, [estado.conversaId]);
  useLayoutEffect(() => {
    const el = lista.current;
    if (el && aberto && noFim.current) el.scrollTop = el.scrollHeight;
  }, [aberto, turno, estado.mensagens]);

  useEffect(() => {
    const el = lista.current;
    if (!el || !aberto) return;
    // Miniaturas e fontes chegam depois da mensagem. Só acompanhe a altura
    // enquanto a pessoa estiver no fim, sem puxar quem lê respostas antigas.
    const acompanhar = () => { if (noFim.current) el.scrollTop = el.scrollHeight; };
    const tamanho = new ResizeObserver(acompanhar);
    tamanho.observe(el);
    tamanho.observe(el.firstElementChild);
    acompanhar();
    return () => tamanho.disconnect();
  }, [aberto, estado.conversaId]);

  async function executar(acao) {
    if (trava.current) return;
    trava.current = true;
    setOcupado(true);
    setErro("");
    try {
      const resultado = await acao();
      if (resultado?.ok === false) {
        setEstado(await lerConversa());
        setErro(tr("This action is no longer available. The chat was refreshed."));
        return false;
      }
      return true;
    } catch (e) { setErro(mensagemDeErro(e)); return false; }
    finally { trava.current = false; setOcupado(false); }
  }
  async function enviar(mensagem) {
    if (!pronto || !disponivel || turno || erroIA || ocupado) return false;
    noFim.current = true;
    const medicao = { id: idMedicao(), envioEm: Date.now() };
    return executar(async () => {
      const dados = mensagem.respostaA ? mensagem : {
        // Ausência revalida a seleção anterior em uma retomada. [] é uma remoção explícita.
        ...(Array.isArray(skills) && (!skills.length || estado.recursosProducao?.skills) && { skills: skills.map(v => v.id) }),
        ...(skills === "auto" && mensagem.retomar && { restaurarReferencias: true }),
        ...mensagem, texto: comAnexos(mensagem.texto, anexos, locale()), opcao: mensagem.edicao || mensagem.producao || mensagem.retomar ? undefined : opcao ?? undefined,
      };
      await enviarMensagem({ ...dados, idioma: locale(), conversaId: estado.conversaId, tela: caminho, selecao: escolha ?? undefined, modo, medicao });
      if (mensagem.respostaA) return;
      setOpcao(atual => atual === opcao ? null : atual);
      setAnexos(atuais => atuais === anexos ? [] : atuais);
      if (dados.retomar && (dados.skills || dados.restaurarReferencias)) lembrarEnvio({ ...dados.retomar, skills });
      setSkills(atuais => atuais === skills ? null : atuais);
      setTexto(atual => atual === texto ? "" : atual);
    });
  }
  const chegarAoFim = () => {
    const el = lista.current;
    // O próprio ajuste de altura pode emitir um scroll antes de o próximo
    // quadro chegar. Só deixe de acompanhar se a pessoa subiu no histórico.
    if (el.scrollHeight - el.clientHeight - el.scrollTop < 48) noFim.current = true;
    else if (el.scrollTop < topoAnterior.current) noFim.current = false;
    topoAnterior.current = el.scrollTop;
  };
  async function trocar(id, montagem = false) {
    if (!pronto || turno || ocupado) return false;
    const manter = !!(texto.trim() || anexos.length || (Array.isArray(skills) && skills.length) || montagem);
    const ok = await executar(() => id ? abrirConversa(estado.conversaId, id, manter) : novaConversa(estado.conversaId, manter));
    if (ok) requestAnimationFrame(() => caixa.current?.focus({ preventScroll: true }));
    return ok;
  }
  const editar = (id, dados) => executar(() => editarConversa(estado.conversaId, id, dados));
  return { ...editor, reenviadas, contas, controle, selecionada, contaAtual, disponivel, anexar,
    rede, erroIA, erro, pronto, ocupado, caixa, lista, montagemRecebida, estado, abrirIas, navegar, executar, enviar,
    chegarAoFim, trocar, editar, reconectar: () => setTentativa(n => n + 1) };
}
