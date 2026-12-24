export function estadoInicial() {
  return { conversaId: null, conversas: [], mensagens: [], quadros: {}, turno: null, rascunho: null, pedidos: [], podeDesfazer: false };
}

export function contaPronta(dados, id) {
  const ia = dados?.ias.find(x => x.id === id);
  if (!ia?.instalada || ia.desconectada || ia.ativo === false || dados.login === id) return null;
  if (id === "claude" && dados.config.claude.acesso === "chave" && dados.chaveNoServidor.claude) {
    return { ...ia, metodo: "chave" };
  }
  return ia.logada && ia.metodo === "assinatura" ? ia : null;
}

export function primeiraIa(dados) {
  if (!dados) return null;
  for (const id of dados.config.ordem) {
    const ia = contaPronta(dados, id);
    if (ia) return ia;
  }
  return null;
}

function atualizar(lista, item) {
  if (!lista.some(x => x.id === item.id)) return [...lista, item];
  return lista.map(x => x.id === item.id ? { ...x, ...item } : x);
}

// Em fluxos rápidos até um monitor de alta frequência redesenharia quase a cada
// fragmento. Agrupe só o texto consecutivo por até 32 ms, sem atrasar decisões ou fim.
export function agruparTexto(publicar, janela = globalThis) {
  let pendente, temporizador;
  function limpar() {
    if (pendente) janela.clearTimeout(temporizador);
    pendente = undefined;
  }
  function enviar() {
    const evento = pendente;
    limpar();
    if (evento) publicar(evento);
  }
  function receber(e) {
    if (e.tipo !== "texto" || e.conversa) {
      enviar();
      publicar(e);
      return;
    }
    if (pendente && pendente.turnoId !== e.turnoId) enviar();
    if (pendente) {
      pendente.delta += e.delta;
      if (e.progresso) pendente.progresso = e.progresso;
    } else {
      pendente = { ...e };
      temporizador = janela.setTimeout(enviar, 32);
    }
  }
  return { receber, enviar, limpar };
}

export function aplicarEvento(estado, e) {
  if (e.conversa) {
    if (estado.conversaId && estado.conversaId !== e.conversa.id) return estado;
    estado = { ...estado, conversaId: e.conversa.id, conversas: atualizar(estado.conversas ?? [], e.conversa) };
  }
  if ((e.tipo === "mudou" || e.tipo === "mensagem") && e.quadros) {
    const quadros = { ...estado.quadros };
    for (const [id, atual] of Object.entries(e.quadros)) {
      if (atual) quadros[id] = atual;
      else delete quadros[id];
    }
    estado = { ...estado, quadros };
  }
  let r = estado.rascunho;
  if (r && r.turnoId === e.turnoId && e.progresso) r = { ...r, progresso: e.progresso };
  switch (e.tipo) {
    case "progresso":
      if (r !== estado.rascunho) return { ...estado, rascunho: r };
      break;
    case "producao":
      if (estado.conversaId !== e.conversaId || !e.producao) return estado;
      if (estado.producao?.producaoId === e.producao.producaoId &&
          estado.producao.revisao > e.producao.revisao) return estado;
      return { ...estado, producao: e.producao };
    case "modelo":
      if (r && r.turnoId === e.turnoId) return { ...estado,
        rascunho: { ...r, ia: e.ia, provedor: e.provedor, modelo: e.modelo, nomeModelo: e.nomeModelo, esforco: e.esforco } };
      break;
    case "turno":
      if (e.fase === "inicio" && estado.turno?.id !== e.id) return {
        ...estado, turno: { id: e.id, desde: e.desde }, podeDesfazer: false, exclusaoDesfazivel: null,
        totalAnterior: e.totalAnterior ?? estado.totalAnterior ?? 0,
        mensagens: e.mensagem ? atualizar(estado.mensagens, e.mensagem).slice(-199) : estado.mensagens,
        rascunho: { turnoId: e.id, texto: "", atividades: [], avisos: [] },
      };
      if (e.fase === "fim" && estado.turno?.id === e.id) return {
        ...estado, turno: null, rascunho: null, podeDesfazer: !!e.podeDesfazer,
      };
      break;
    case "texto":
      if (r && r.turnoId === e.turnoId) return { ...estado, rascunho: { ...r, texto: r.texto + e.delta } };
      break;
    case "atividade":
      if (r && r.turnoId === e.turnoId) return { ...estado, rascunho: { ...r, atividades: atualizar(r.atividades, e) } };
      break;
    case "aviso":
      if (r && (!e.turnoId || e.turnoId === r.turnoId)) return {
        ...estado, rascunho: { ...r, avisos: [...(r.avisos || []), e.texto] },
      };
      break;
    case "mensagem":
      return { ...estado, mensagens: atualizar(estado.mensagens, e.mensagem).slice(-200),
        rascunho: r && e.mensagem.turnoId !== r.turnoId ? r : null };
    case "pedido":
      return { ...estado, pedidos: atualizar(estado.pedidos, e.pedido), podeDesfazer: e.podeDesfazer ?? estado.podeDesfazer,
        exclusaoDesfazivel: e.exclusaoDesfazivel ?? null };
    case "mudou":
      return { ...estado, podeDesfazer: false, exclusaoDesfazivel: null };
    case "historico":
      return { ...estado, conversas: e.conversas };
    case "sincronizar":
      return e.estado ?? estado;
  }
  return estado;
}

function relogio(segundos) {
  const dois = n => String(n).padStart(2, "0");
  const horas = Math.floor(segundos / 3600);
  return (horas ? horas + ":" : "") + dois(Math.floor(segundos / 60) % 60) + ":" + dois(segundos % 60);
}

// Os avisos só mudam a apresentação do pedido. Depois de recarregar a página
// os dois relógios partem dos mesmos horários do servidor local.
export function tempoDaResposta(desde, quando, agora, conectado) {
  const inicio = Date.parse(desde);
  const ultimo = Date.parse(quando);
  const segundos = t => Number.isFinite(t) ? Math.max(0, Math.floor((agora - t) / 1000)) : 0;
  const espera = segundos(Number.isFinite(ultimo) ? ultimo : inicio);
  const estado = !conectado ? "offline" : espera >= 90 ? "demora" : espera >= 30 ? "espera" : "ativo";
  return { total: relogio(segundos(inicio)), semSinal: relogio(espera), estado };
}
