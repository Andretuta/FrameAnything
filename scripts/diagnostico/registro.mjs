import { randomBytes } from "node:crypto";

// O monitor recebe os mesmos eventos que o chat. Só os campos reconstruídos
// aqui podem ir para a janela de diagnóstico ou para o arquivo baixado.
const acoes = new Map(Object.entries({
  buscar_skills: "Busca de skills", ler_skill: "Leitura de skill", selecionar_skills: "Seleção de skills",
  aplicar_skill: "Aplicação de efeito", planejar_producao: "Plano de produção", programar_cena: "Animação da cena",
  criar_montagem: "Criação da prévia", ajustar_montagem: "Ajuste da montagem", editar_cena: "Edição da cena",
  revisar_ritmo: "Revisão do ritmo", ver_estado: "Consulta ao projeto", ver_variacao: "Consulta ao vídeo",
  listar_opcoes: "Consulta ao catálogo", solicitar_briefing: "Perguntas do projeto", ver_gravacao: "Consulta à fila",
  preparar_gravacao: "Preparação da gravação", aplicar_receita: "Aplicação de estilo", criar_roteiros: "Criação de roteiros",
  editar_variacao: "Edição do vídeo", preparar_midia: "Preparação de mídia", consultar_integracao: "Consulta ao provedor",
}));
const etapas = new Map(Object.entries({
  esperando_midias:"Aguardando arquivos", na_fila:"Na fila", esperando_placa:"Aguardando a GPU",
  montando:"Montagem", mixando:"Mixagem", gravando:"Gravação", acabamento:"Acabamento",
  conferindo:"Conferência", revisando:"Revisão", publicando:"Finalização do arquivo", concluido:"Gravação concluída",
  cancelando:"Cancelando", cancelado:"Gravação cancelada", falhou:"Erro na gravação", interrompido:"Gravação interrompida",
}));
const fases = new Map(Object.entries({
  modelo:"Aguardando a IA", processando:"Processando", preparando:"Preparando ação", reconectando:"Reconectando à IA",
  retorno:"Aguardando a IA", texto:"Recebendo resposta", atividade:"Executando ação",
}));
const provedores = new Map(Object.entries({
  claude:"Claude", codex:"Codex", gemini:"Antigravity", opencode:"OpenCode", kiro:"Kiro", grok:"Grok", muse:"Muse", pi:"Pi",
}));
const esforcos = new Map(Object.entries({
  none:"Sem esforço", minimal:"Mínimo", low:"Baixo", medium:"Médio", high:"Alto", xhigh:"Muito alto",
  max:"Máximo", ultra:"Ultra", persistent:"Persistente",
}));
const idMedicaoValido = v => typeof v === "string" && /^m-[0-9a-f]{12,32}$/.test(v);
const novoIdMedicao = () => "m-" + randomBytes(6).toString("hex");
const formatosPrograma = new Set(["completo", "compacto", "edicao", "3d", "motor", "desconhecido"]);
const rotulosFormatoPrograma = { completo: "completo", compacto: "compacto", edicao: "edição", "3d": "3D", motor: "troca de motor", desconhecido: "desconhecido" };
const motivosRecusaPrograma = new Set([
  "formato_invalido", "cena_alvo", "ordem_chaves", "quantidade_formas_chaves",
  "tamanho_excedido", "motor_invalido", "permissao_turno", "desconhecido",
]);
const rotulosMotivoRecusa = {
  formato_invalido: "Formato inválido",
  cena_alvo: "Cena ou alvo",
  ordem_chaves: "Ordem de chaves",
  quantidade_formas_chaves: "Quantidade de formas/chaves",
  tamanho_excedido: "Tamanho excedido",
  motor_invalido: "Motor inválido",
  permissao_turno: "Turno indisponível",
  desconhecido: "Outro motivo",
};
const lerBytes = v => Number.isSafeInteger(v) && v >= 0 && v <= 10_000_000 ? v : null;
const lerFormatoPrograma = v => formatosPrograma.has(v) ? v : "desconhecido";
const lerMotivoRecusa = v => motivosRecusaPrograma.has(v) ? v : "desconhecido";
const notaProgramarCena = "Tamanhos de programar_cena medem apenas os bytes UTF-8 do JSON de argumentos da ação (não são tokens nem toda a resposta da IA).";
const faixaVazia = () => ({ chamadas: 0, aceitas: 0, recusadas: 0, bytesTotal: 0 });
// Perfis anteriores podem não ter as faixas novas: cada tipo conhecido começa zerado.
const faixasPrograma = (de = {}) => Object.fromEntries([...formatosPrograma].map(k => [k, { ...faixaVazia(), ...de[k] }]));
const motivosPrograma = (de = {}) => Object.fromEntries([...motivosRecusaPrograma].map(k => [k, Number.isSafeInteger(de[k]) && de[k] >= 0 ? de[k] : 0]));
function criarProgramarCena() {
  return {
    escopo: "bytes_utf8_json_argumentos_acao",
    chamadas: 0, aceitas: 0, recusadas: 0,
    bytesTotal: 0, bytesAceitas: 0, bytesRecusadas: 0,
    maiorChamadaBytes: 0, ultimaChamadaBytes: null, ultimoFormato: null,
    ultimoMotivoRecusa: null,
    porFormato: faixasPrograma(),
    porMotivoRecusa: motivosPrograma(),
  };
}
function copiarProgramarCena(pc) {
  return {
    ...pc,
    porFormato: faixasPrograma(pc.porFormato),
    porMotivoRecusa: motivosPrograma(pc.porMotivoRecusa),
  };
}
function registrarProgramarCena(alvo, bytes, formato, ok, motivoRecusa) {
  const pc = alvo.programarCena;
  const formatoArgumento = lerFormatoPrograma(formato);
  const argumentoBytes = lerBytes(bytes);
  pc.chamadas++;
  if (ok) pc.aceitas++;
  else pc.recusadas++;
  pc.ultimoFormato = formatoArgumento;
  pc.ultimaChamadaBytes = argumentoBytes;
  const faixa = pc.porFormato[formatoArgumento] ??= faixaVazia();
  faixa.chamadas++;
  if (ok) faixa.aceitas++;
  else faixa.recusadas++;
  if (argumentoBytes != null) {
    pc.bytesTotal += argumentoBytes;
    if (ok) pc.bytesAceitas += argumentoBytes;
    else pc.bytesRecusadas += argumentoBytes;
    pc.maiorChamadaBytes = Math.max(pc.maiorChamadaBytes, argumentoBytes);
    faixa.bytesTotal += argumentoBytes;
  }
  if (!ok) {
    const motivoCodigo = lerMotivoRecusa(motivoRecusa);
    pc.ultimoMotivoRecusa = motivoCodigo;
    pc.porMotivoRecusa[motivoCodigo] = (pc.porMotivoRecusa[motivoCodigo] ?? 0) + 1;
    return { argumentoBytes, formatoArgumento, motivoRecusa: motivoCodigo };
  }
  return { argumentoBytes, formatoArgumento };
}
function sufixoPrograma(medicao, comMotivo = true) {
  if (!medicao) return "";
  const partes = [rotulosFormatoPrograma[medicao.formatoArgumento] ?? "desconhecido"];
  if (medicao.argumentoBytes != null) partes.push(medicao.argumentoBytes + " B (JSON da ação)");
  if (comMotivo && medicao.motivoRecusa) partes.push(rotulosMotivoRecusa[medicao.motivoRecusa] ?? "Outro motivo");
  return partes.join(" · ");
}
function modelo(e) {
  const provedor = provedores.get(String(e.ia).split("~")[0]) ?? "IA";
  // Perfis podem ser renomeados. Nunca exibir apelidos, e-mails ou identificadores da conta.
  const nome = [e.nomeModelo, e.modelo].find(v => typeof v === "string" &&
    /^(?:(?:claude[- ])?(?:opus|fable|sonnet|haiku)|gpt|gemini)(?:[- ](?:\d(?:\.\d{1,2})?|astra|sol|terra|luna|neon|helium|flash|pro|mini|fast)){1,5}$/i.test(v));
  return [nome ? (nome.toLowerCase().startsWith("claude") || provedor !== "Claude" ? nome : "Claude " + nome) : provedor,
    esforcos.get(e.esforco)].filter(Boolean).join(" · ");
}
function motivo(erro) {
  const s = String(erro || "").slice(0, 500);
  for (const [re, razao] of [
    [/cota|quota|rate.limit/i,"Cota do provedor"], [/login|logada|autentica/i,"Verifique a conexão da conta"],
    [/disco|espaço|salvar/i,"Falha de armazenamento"], [/GPU|CUDA|NVENC|placa/i,"Placa de vídeo"],
    [/telefone|privacidade|proteção/i,"Proteção de dados"], [/esquema|schema|modelo recusou/i,"Modelo incompatível"],
    [/tempo|timeout|demorou/i,"Tempo de resposta"], [/permissão|permitid/i,"Permissão"],
  ]) if (re.test(s)) return razao;
  return "Confira os detalhes no estúdio";
}
function detalhe(a) {
  if (a.nome === "ler_skill") {
    const ficha = /^(cinetic(?:-studio)?|animation-principles|motion-design) · (SKILL\.md|references\/effects\.md|docs\/studio\.md)$/.exec(a.resumo);
    return ficha ? ficha[0] : "Referência consultada";
  }
  if (a.nome === "selecionar_skills" && Array.isArray(a.referencias)) return "Selecionadas · " + a.referencias.length;
  if (a.nome === "buscar_skills" && /^\d{1,6} skills? encontradas?$/.test(a.resumo)) return a.resumo;
  if (a.nome === "programar_cena" && /^Cena c\d{1,3} · \d{1,3} formas?$/.test(a.resumo)) return a.resumo;
  if (["planejar_producao","criar_montagem"].includes(a.nome) &&
      /^\d{1,3} cenas? · \d{1,3}(?:\.\d{1,2})? s(?: · (?:9:16|4:5|16:9)){1,3}$/.test(a.resumo)) return a.resumo;
  return acoes.has(a.nome) ? a.nome : "";
}
function atualizarTempos(p) {
  const { envio, primeiroSinal, primeiraAcao, primeiroRascunho, primeiraPrevia, fim } = p.marcos;
  const desde = valor => valor == null ? null : Math.max(0, valor - envio);
  p.tempos = {
    primeiroSinalMs: desde(primeiroSinal),
    primeiraAcaoMs: desde(primeiraAcao),
    primeiroRascunhoMs: desde(primeiroRascunho),
    primeiraPreviaMs: desde(primeiraPrevia),
    fimMs: desde(fim),
    previaAposFimMs: primeiraPrevia != null && fim != null ? Math.max(0, primeiraPrevia - fim) : null,
  };
}
function copiarPedido(p, comChamadas = false, meta = null) {
  return {
    numero: p.numero, medicao: p.medicao, inicio: p.inicio, sinal: p.sinal,
    fase: p.fase, modelo: p.modelo, fim: p.fim,
    marcos: { ...p.marcos }, tempos: { ...p.tempos }, ferramentas: { ...p.ferramentas },
    programarCena: copiarProgramarCena(p.programarCena),
    ...(comChamadas && meta ? { chamadas: meta.chamadas.map(c => ({ ...c })) } : {}),
  };
}

export const capacidade = 300;
const limiteHistorico = 10;
const limiteRecentes = 20;
export function criarRegistro(agora = Date.now) {
  const linhas = [], canais = {chat:null, video:null}, trabalhos = new Map(), inicios = new Map();
  const recentes = new Map(), metas = new WeakMap(), historico = [];
  const sessao = agora();
  let id = 0, numero = 0, turno = null, pedido = null, alerta = 0, ultimaProducao = "", avisoFila = false;
  function log(grupo, tipo, evento, detalhe = "", ms = null, medicao = "") {
    linhas.push({ id:++id, hora:agora(), grupo, tipo, evento, detalhe, ms, ...(medicao ? { medicao } : {}) });
    if (linhas.length > capacidade) linhas.shift();
  }
  function canal(nome, ativo) {
    if (canais[nome] === ativo) return;
    canais[nome] = ativo;
    log("Sistema", ativo ? "ok" : "aviso", nome === "chat" ? "Chat" : "Fila de gravação",
      ativo ? "Conectado ao estúdio" : "Sem conexão · tentando reconectar");
  }
  function marcarSinal(alvo, quando = agora()) {
    if (!alvo || alvo.marcos.primeiroSinal != null) return;
    alvo.marcos.primeiroSinal = quando;
    atualizarTempos(alvo);
  }
  function marcarAcao(alvo, quando = agora()) {
    if (!alvo) return;
    marcarSinal(alvo, quando);
    if (alvo.marcos.primeiraAcao == null) {
      alvo.marcos.primeiraAcao = quando;
      atualizarTempos(alvo);
    }
  }
  function marcarRascunho(alvo, quando = agora()) {
    if (!alvo || alvo.marcos.primeiroRascunho != null) return;
    alvo.marcos.primeiroRascunho = quando;
    atualizarTempos(alvo);
  }
  function resolverAlvo(medicao) {
    if (medicao !== undefined) return idMedicaoValido(medicao) ? (recentes.get(medicao) ?? null) : null;
    return turno ? pedido : null;
  }
  function consumirIdaVolta(meta, chave, ok, medicaoPrograma = null) {
    const fila = meta.idaVoltasPendentes.get(chave);
    if (!fila?.length) return null;
    const idx = fila.findIndex(item =>
      (item.ok === undefined || item.ok === ok) &&
      (!medicaoPrograma || item.argumentoBytes === undefined || item.argumentoBytes === medicaoPrograma.argumentoBytes) &&
      (!medicaoPrograma || item.formatoArgumento === undefined || item.formatoArgumento === medicaoPrograma.formatoArgumento));
    if (idx < 0) return null;
    const [item] = fila.splice(idx, 1);
    if (!fila.length) meta.idaVoltasPendentes.delete(chave);
    return item.idaVoltaMs;
  }
  function aplicarPreviaVisivel(turnoAlvo, meta, em, revisao, producaoId) {
    if (!turnoAlvo || turnoAlvo.marcos.primeiraPrevia != null) return false;
    if (producaoId && meta.producaoId && meta.producaoId !== producaoId) return false;
    turnoAlvo.marcos.primeiraPrevia = em;
    meta.previasPendentes.clear();
    atualizarTempos(turnoAlvo);
    log("Chat", "ok", "Primeira prévia visível", "Revisão " + revisao,
      turnoAlvo.tempos.primeiraPreviaMs, turnoAlvo.medicao);
    return true;
  }
  function registrarIntervalo(alvo, nomeFerramenta, quando = agora()) {
    const meta = metas.get(alvo);
    if (!meta || meta.ultimaAcaoFim == null || (alvo === pedido && inicios.size > 0)) return null;
    const intervalo = Math.max(0, quando - meta.ultimaAcaoFim);
    meta.ultimaAcaoFim = null;
    alvo.ferramentas.intervaloTotalMs += intervalo;
    alvo.ferramentas.intervalos++;
    alvo.ferramentas.maiorIntervaloMs = Math.max(alvo.ferramentas.maiorIntervaloMs, intervalo);
    alvo.ferramentas.ultimoIntervaloMs = intervalo;
    log("IA", "info", "Intervalo até próxima ação", acoes.get(nomeFerramenta) ?? "Ação do estúdio", intervalo, alvo.medicao);
    return intervalo;
  }
  function iniciar(t, retomado = false) {
    turno = t.id;
    inicios.clear();
    alerta = 0;
    ultimaProducao = "";
    const agoraMs = agora();
    const inicio = Date.parse(t.desde) || agoraMs;
    const envioBruto = t.medicao?.envioEm;
    const envio = Number.isSafeInteger(envioBruto) && envioBruto <= Math.max(inicio, agoraMs) &&
      envioBruto >= Math.min(inicio, agoraMs) - 60_000 ? envioBruto : inicio;
    const medicao = idMedicaoValido(t.medicao?.id) ? t.medicao.id : novoIdMedicao();
    pedido = {
      numero: ++numero, medicao, inicio, sinal: inicio,
      fase: "Aguardando o modelo", modelo: "", fim: null,
      marcos: { envio, primeiroSinal: null, primeiraAcao: null, primeiroRascunho: null, primeiraPrevia: null, fim: null },
      tempos: { primeiroSinalMs: null, primeiraAcaoMs: null, primeiroRascunhoMs: null, primeiraPreviaMs: null, fimMs: null, previaAposFimMs: null },
      ferramentas: {
        chamadas: 0, duracaoTotalMs: 0, idaVoltaTotalMs: 0, idaVoltaMedicoes: 0,
        intervaloTotalMs: 0, intervalos: 0, maiorFerramentaMs: 0, maiorIdaVoltaMs: 0, maiorIntervaloMs: 0,
        ultimoIntervaloMs: null, rejeicoes: 0, correcoes: 0,
      },
      programarCena: criarProgramarCena(),
    };
    metas.set(pedido, {
      ultimaAcaoFim: null, producaoId: null,
      previasDisponiveis: new Set(), previasPendentes: new Map(),
      atividadesFinalizadas: new Set(), eventosDiagnosticoVistos: new Set(),
      idaVoltasPendentes: new Map(), rejeicoesPendentes: new Map(), chamadas: [],
    });
    recentes.set(medicao, pedido);
    if (recentes.size > limiteRecentes) recentes.delete(recentes.keys().next().value);
    historico.unshift(pedido);
    if (historico.length > limiteHistorico) historico.pop();
    log("Chat", "info", retomado ? "Pedido já em andamento" : "Pedido recebido", "Pedido " + numero, null, medicao);
  }
  function fim(tipo, titulo, detalhe) {
    if (!turno) return;
    const agoraMs = agora();
    pedido.fim = agoraMs;
    pedido.fase = titulo;
    // O fim do turno não equivale a uma prévia visível na tela.
    pedido.marcos.fim = agoraMs;
    atualizarTempos(pedido);
    log("Chat", tipo, titulo, detalhe, Math.max(0, pedido.fim - pedido.inicio), pedido.medicao);
    turno = null;
    inicios.clear();
  }
  function sincronizar(estado) {
    const t = estado?.turno, r = estado?.rascunho;
    if (turno && turno !== t?.id) fim("aviso","Fim durante a desconexão","Confira o resultado no estúdio");
    if (!t?.id || !r) return;
    if (turno !== t.id) iniciar(t,true);
    if (r.ia) pedido.modelo = modelo(r);
    const sinalEm = Date.parse(r.progresso?.quando);
    if (Number.isFinite(sinalEm)) {
      pedido.sinal = sinalEm;
      marcarSinal(pedido, sinalEm);
    } else {
      pedido.sinal = pedido.inicio;
    }
    pedido.fase = fases.get(r.progresso?.etapa) || pedido.fase;
  }
  function tratarDiagnostico(e) {
    if (e.evento === "previa_visivel") {
      if (!idMedicaoValido(e.medicao)) return;
      const revisao = Number.isSafeInteger(e.revisao) && e.revisao >= 1 ? e.revisao : null;
      if (revisao === null) return;
      const turnoAlvo = recentes.get(e.medicao);
      if (!turnoAlvo || turnoAlvo.marcos.primeiraPrevia != null) return;
      const metaAlvo = metas.get(turnoAlvo);
      const prodId = typeof e.producaoId === "string" && e.producaoId ? e.producaoId : null;
      if (prodId && metaAlvo.producaoId && metaAlvo.producaoId !== prodId) return;
      const agoraMs = agora();
      const em = Number.isSafeInteger(e.em) && e.em >= turnoAlvo.marcos.envio && e.em <= agoraMs + 5000 ? e.em : agoraMs;
      if (metaAlvo.previasDisponiveis.has(revisao)) {
        aplicarPreviaVisivel(turnoAlvo, metaAlvo, em, revisao, prodId);
      } else if (!metaAlvo.previasPendentes.has(revisao) && metaAlvo.previasPendentes.size < 8) {
        metaAlvo.previasPendentes.set(revisao, { em, producaoId: prodId });
      }
      return;
    }
    const alvo = resolverAlvo(e.medicao);
    if (!alvo) return;
    const meta = metas.get(alvo);
    if (typeof e.id === "string" && e.id) {
      const chaveEvento = e.evento + ":" + e.id;
      if (meta.eventosDiagnosticoVistos.has(chaveEvento)) return;
      if (meta.eventosDiagnosticoVistos.size < 500) meta.eventosDiagnosticoVistos.add(chaveEvento);
    }
    if (e.evento === "rejeicao") {
      const agoraMs = agora();
      marcarAcao(alvo, agoraMs);
      const intervaloAntesMs = registrarIntervalo(alvo, e.nome, agoraMs);
      const chave = acoes.has(e.nome) ? e.nome : "acao_desconhecida";
      const rotulo = acoes.get(e.nome) ?? "Ação do estúdio";
      const medicaoPrograma = chave === "programar_cena"
        ? registrarProgramarCena(alvo, e.argumentoBytes, e.formatoArgumento, false, e.motivoRecusa) : null;
      const idaVoltaMs = consumirIdaVolta(meta, chave, false, medicaoPrograma);
      alvo.ferramentas.chamadas++;
      alvo.ferramentas.rejeicoes++;
      meta.rejeicoesPendentes.set(chave, (meta.rejeicoesPendentes.get(chave) ?? 0) + 1);
      if (alvo !== pedido || inicios.size === 0) meta.ultimaAcaoFim = agoraMs;
      if (meta.chamadas.length < 60) {
        meta.chamadas.push({
          nome: chave, rotulo, duracaoMs: 0, idaVoltaMs, intervaloAntesMs,
          ok: false, rejeitada: true, correcao: false,
          ...(medicaoPrograma && medicaoPrograma),
        });
      }
      const det = medicaoPrograma ? [rotulo, sufixoPrograma(medicaoPrograma)].filter(Boolean).join(" · ") : rotulo;
      log("Chat", "erro", "Ação recusada", det, null, alvo.medicao);
      return;
    }
    const idaVoltaMs = Number.isFinite(e.idaVoltaMs) && e.idaVoltaMs >= 0
      ? Math.min(3_600_000, Math.round(e.idaVoltaMs)) : null;
    if (e.evento === "mcp_catalogo") {
      log("Sistema", e.ok === false ? "aviso" : "info", "Catálogo MCP",
        e.ok === false ? "Falha ao listar ações" : "Ações consultadas", idaVoltaMs, alvo.medicao);
      return;
    }
    if (e.evento === "mcp_ferramenta") {
      const chave = acoes.has(e.nome) ? e.nome : "acao_desconhecida";
      const rotulo = acoes.get(e.nome) ?? "Ação do estúdio";
      if (idaVoltaMs != null) {
        alvo.ferramentas.idaVoltaTotalMs += idaVoltaMs;
        alvo.ferramentas.idaVoltaMedicoes++;
        alvo.ferramentas.maiorIdaVoltaMs = Math.max(alvo.ferramentas.maiorIdaVoltaMs, idaVoltaMs);
      }
      if (e.ok === false && e.status === 0) {
        const agoraMs = agora();
        marcarAcao(alvo, agoraMs);
        const intervaloAntesMs = registrarIntervalo(alvo, e.nome, agoraMs);
        const medicaoPrograma = chave === "programar_cena"
          ? registrarProgramarCena(alvo, e.argumentoBytes, e.formatoArgumento, false, e.motivoRecusa) : null;
        alvo.ferramentas.chamadas++;
        alvo.ferramentas.rejeicoes++;
        meta.rejeicoesPendentes.set(chave, (meta.rejeicoesPendentes.get(chave) ?? 0) + 1);
        if (alvo !== pedido || inicios.size === 0) meta.ultimaAcaoFim = agoraMs;
        if (meta.chamadas.length < 60) {
          meta.chamadas.push({
            nome: chave, rotulo, duracaoMs: 0, idaVoltaMs, intervaloAntesMs,
            ok: false, rejeitada: true, correcao: false,
            ...(medicaoPrograma && medicaoPrograma),
          });
        }
        const det = medicaoPrograma ? [rotulo, sufixoPrograma(medicaoPrograma)].filter(Boolean).join(" · ") : rotulo;
        log("Sistema", "erro", "Falha na ponte MCP", det, idaVoltaMs, alvo.medicao);
      } else if (idaVoltaMs != null) {
        const okMcp = typeof e.ok === "boolean" ? e.ok : undefined;
        const bytesMcp = chave === "programar_cena" && e.argumentoBytes !== undefined ? lerBytes(e.argumentoBytes) : undefined;
        const formatoMcp = chave === "programar_cena" && e.formatoArgumento !== undefined ? lerFormatoPrograma(e.formatoArgumento) : undefined;
        const ultima = [...meta.chamadas].reverse().find(c =>
          c.nome === chave && c.idaVoltaMs == null &&
          (okMcp === undefined || c.ok === okMcp) &&
          (bytesMcp === undefined || c.argumentoBytes === bytesMcp) &&
          (formatoMcp === undefined || c.formatoArgumento === formatoMcp));
        if (ultima) ultima.idaVoltaMs = idaVoltaMs;
        else {
          const fila = meta.idaVoltasPendentes.get(chave) ?? [];
          if (fila.length < 60) {
            fila.push({ idaVoltaMs, ok: okMcp, argumentoBytes: bytesMcp, formatoArgumento: formatoMcp });
            meta.idaVoltasPendentes.set(chave, fila);
          }
        }
        log("Sistema", "info", "Ida e volta MCP", rotulo, idaVoltaMs, alvo.medicao);
      }
    }
  }
  function chat(e) {
    if (e.tipo === "sincronizar") return sincronizar(e.estado);
    if (e.tipo === "diagnostico") return tratarDiagnostico(e);
    if (e.tipo === "turno" && e.fase === "inicio") {
      if (turno !== e.id) iniciar(e);
      return;
    }
    if (e.tipo === "disco") return log("Sistema","erro","Falha ao salvar","Verifique o disco", null, turno ? pedido.medicao : "");
    if (e.tipo === "producao") {
      const p = e.producao;
      if (!p || !Number.isSafeInteger(p.revisao) || p.revisao < 1) return;
      let alvo = idMedicaoValido(p.medicao) ? (recentes.get(p.medicao) ?? null) : null;
      const prodId = typeof p.producaoId === "string" && p.producaoId ? p.producaoId : null;
      if (alvo) {
        const meta = metas.get(alvo);
        if (prodId && meta.producaoId && meta.producaoId !== prodId) {
          alvo = null;
        } else {
          if (prodId && !meta.producaoId) meta.producaoId = prodId;
          if (p.fase === "rascunho") marcarRascunho(alvo);
          if (p.fase === "previa") {
            meta.previasDisponiveis.add(p.revisao);
            const pendente = meta.previasPendentes.get(p.revisao);
            if (pendente) {
              meta.previasPendentes.delete(p.revisao);
              aplicarPreviaVisivel(alvo, meta, pendente.em, p.revisao, pendente.producaoId);
            }
          }
        }
      }
      // Rascunho salvo ou fase "previa" do servidor não substituem o evento real de prévia visível na tela.
      const fase = new Map([["rascunho","Rascunho salvo"],["previa","Prévia disponível"],["interrompida","Produção interrompida"],
        ["salva","Vídeo salvo"],["descartada","Rascunho descartado"],["aguardando","Aguardando decisão"]]).get(p.fase);
      const chave = [p.producaoId,p.fase,p.revisao].join("/");
      if (fase && chave !== ultimaProducao) {
        const ms = p.fase === "rascunho" && alvo ? alvo.tempos.primeiroRascunhoMs : null;
        log("Chat", p.fase === "interrompida" ? "aviso" : "ok", fase, "Revisão " + p.revisao, ms, alvo?.medicao ?? "");
      }
      ultimaProducao = chave;
      return;
    }
    if (!turno) return;
    if (e.tipo === "mensagem" && e.mensagem?.turnoId === turno && e.mensagem.quem === "ia") {
      const m = e.mensagem;
      if (m.erro) return fim("erro","Falha na resposta",motivo(m.erro));
      if (m.cancelado) return fim("aviso","Pedido interrompido","Parada solicitada");
      return fim("ok","Resposta concluída","Pedido " + numero);
    }
    if (e.tipo === "turno" && e.id === turno && e.fase === "fim") return fim("info","Pedido encerrado","");
    if (e.turnoId !== turno) return;
    if (e.tipo === "aviso") return log("IA","aviso","Aviso do conector",motivo(e.texto), null, pedido.medicao);
    const etapa = e.progresso?.etapa ?? (e.tipo === "progresso" ? e.etapa : e.tipo);
    const fase = fases.get(etapa);
    if (!fase) return;
    const agoraMs = agora();
    if (alerta) log("IA","ok","Novo sinal recebido","Após a espera",Math.max(0,agoraMs-pedido.sinal), pedido.medicao);
    alerta = 0;
    pedido.sinal = agoraMs;
    marcarSinal(pedido, agoraMs);
    const anterior = pedido.fase;
    pedido.fase = fase;
    if (e.tipo === "modelo") {
      pedido.modelo = modelo(e);
      log("IA","info","Modelo selecionado",pedido.modelo, pedido.tempos.primeiroSinalMs, pedido.medicao);
    } else if (e.tipo === "atividade") {
      const nome = acoes.get(e.nome) ?? "Ação do estúdio";
      const meta = metas.get(pedido);
      const temId = typeof e.id === "string" && e.id.length > 0;
      if (e.fase === "inicio") {
        if (temId && (meta.atividadesFinalizadas.has(e.id) || inicios.has(e.id))) {
          pedido.fase = anterior;
          return;
        }
        marcarAcao(pedido, agoraMs);
        const intervaloAntesMs = registrarIntervalo(pedido, e.nome, agoraMs);
        if (temId) {
          inicios.set(e.id, {
            inicio: agoraMs, intervaloAntesMs,
            argumentoBytes: lerBytes(e.argumentoBytes),
            formatoArgumento: formatosPrograma.has(e.formatoArgumento) ? e.formatoArgumento : undefined,
          });
        }
        pedido.fase = nome;
        return;
      }
      if (temId && meta.atividadesFinalizadas.has(e.id)) {
        pedido.fase = anterior;
        return;
      }
      if (temId && meta.atividadesFinalizadas.size < 500) meta.atividadesFinalizadas.add(e.id);
      marcarAcao(pedido, agoraMs);
      const reg = temId ? inicios.get(e.id) : undefined;
      if (temId) inicios.delete(e.id);
      // O transporte pode entregar início e fim no mesmo milissegundo.
      // Prefira o cronômetro monotônico na origem. Eventos antigos usam o receptor.
      const ms = Number.isFinite(e.duracaoMs) && e.duracaoMs >= 0
        ? Math.round(Math.min(e.duracaoMs, 3_600_000) * 1000) / 1000
        : reg?.inicio != null ? Math.max(0, agoraMs - reg.inicio) : null;
      const ok = e.ok === true && !e.erro;
      const chave = acoes.has(e.nome) ? e.nome : "acao_desconhecida";
      const medicaoPrograma = chave === "programar_cena"
        ? registrarProgramarCena(
          pedido,
          e.argumentoBytes !== undefined ? e.argumentoBytes : reg?.argumentoBytes,
          e.formatoArgumento !== undefined ? e.formatoArgumento : reg?.formatoArgumento,
          ok,
          e.motivoRecusa,
        ) : null;
      const idaVoltaMs = consumirIdaVolta(meta, chave, ok, medicaoPrograma);
      pedido.ferramentas.chamadas++;
      if (ms != null) {
        pedido.ferramentas.duracaoTotalMs = Math.round((pedido.ferramentas.duracaoTotalMs + ms)*1000)/1000;
        pedido.ferramentas.maiorFerramentaMs = Math.max(pedido.ferramentas.maiorFerramentaMs, ms);
      }
      let correcao = false;
      if (!ok) {
        pedido.ferramentas.rejeicoes++;
        meta.rejeicoesPendentes.set(chave, (meta.rejeicoesPendentes.get(chave) ?? 0) + 1);
      } else {
        if ((meta.rejeicoesPendentes.get(chave) ?? 0) > 0) {
          pedido.ferramentas.correcoes++;
          meta.rejeicoesPendentes.set(chave, 0);
          correcao = true;
        }
        if (["planejar_producao", "criar_montagem"].includes(e.nome)) marcarRascunho(pedido, agoraMs);
      }
      if (inicios.size === 0) meta.ultimaAcaoFim = agoraMs;
      if (meta.chamadas.length < 60) {
        meta.chamadas.push({
          nome: chave, rotulo: nome, duracaoMs: ms, idaVoltaMs,
          intervaloAntesMs: reg?.intervaloAntesMs ?? null, ok, rejeitada: !ok, correcao,
          ...(medicaoPrograma && medicaoPrograma),
        });
      }
      const grupo = acoes.has(e.nome) && e.nome.includes("skill") ? "Skills" : "Chat";
      const detBase = !ok
        ? (medicaoPrograma?.motivoRecusa ? (rotulosMotivoRecusa[medicaoPrograma.motivoRecusa] ?? "Outro motivo") : motivo(e.erro))
        : e.pendente ? "Aguardando aprovação" : detalhe(e);
      const detProg = [detBase, sufixoPrograma(medicaoPrograma, false)].filter(Boolean).join(" · ");
      const det = correcao ? (detProg ? detProg + " · correção" : "Correção aplicada") : detProg;
      log(grupo, !ok ? "erro" : e.pendente ? "aviso" : "ok", nome, det, ms, pedido.medicao);
    } else if (anterior !== fase) log("IA","info",fase,"",null,pedido.medicao);
  }
  function conferirSilencio() {
    if (!turno || !canais.chat) return;
    const s = (agora()-pedido.sinal)/1000;
    const limite = s >= 90 ? 90 : s >= 30 ? 30 : 0;
    if (limite > alerta) {
      alerta = limite;
      log("IA","aviso","Sem novos sinais", "Há " + limite + " s ou mais · pedido aberto", null, pedido.medicao);
    }
  }
  function video(e) {
    if (e.aviso && !avisoFila) log("Vídeo","aviso","Aviso na fila",motivo(e.aviso));
    avisoFila = !!e.aviso;
    if (Array.isArray(e.trabalhos)) {
      const ids = new Set(e.trabalhos.map(j => j.trabalhoId));
      for (const id of trabalhos.keys()) if (!ids.has(id)) trabalhos.delete(id);
    }
    for (const j of e.trabalhos ?? [e.trabalho]) {
      if (!j?.trabalhoId) continue;
      const antes = trabalhos.get(j.trabalhoId);
      if (e.trabalhos && j.terminou && !antes) continue;
      const fase = etapas.get(j.etapa) ?? "Gravação";
      const progresso = Number.isFinite(j.progresso) ? Math.min(100,Math.max(0,Math.floor(j.progresso))) : 0;
      if (j.terminou) trabalhos.delete(j.trabalhoId);
      else trabalhos.set(j.trabalhoId,{fase,progresso});
      if (antes?.fase === fase && progresso < 100) continue;
      const falhou = j.etapa === "falhou" || j.etapa === "interrompido";
      const tipo = falhou ? "erro" : j.etapa === "cancelado" ? "aviso" : j.terminou ? "ok" : "info";
      const formato = ["9:16","16:9","4:5"].includes(j.formato) ? j.formato + " · " : "";
      const ms = j.terminou && Date.parse(j.criadoEm) ? Math.max(0,agora()-Date.parse(j.criadoEm)) : null;
      log("Vídeo",tipo,fase,falhou ? motivo(j.erro) : formato + progresso + "%",ms);
    }
  }
  function resumo() {
    const fila = [...trabalhos.values()].sort((a,b)=>b.progresso-a.progresso);
    return {
      sessao, canais:{...canais}, pedido:pedido && copiarPedido(pedido),
      pedidos:historico.map(p => copiarPedido(p)), alerta, quantidade:fila.length, video:fila[0], ultimo:id,
    };
  }
  function relatorio() {
    return {
      formato: 1,
      geradoEm: new Date(agora()).toISOString(),
      sessao,
      notaProgramarCena,
      canais: { ...canais },
      alerta,
      pedidoAtual: pedido && copiarPedido(pedido, true, metas.get(pedido)),
      pedidos: historico.map(p => copiarPedido(p, true, metas.get(p))),
      eventos: linhas.map(l => ({ ...l })),
    };
  }
  return { canal, chat, video, sincronizar, conferirSilencio, resumo, relatorio, desde:n => linhas.filter(l=>l.id>n) };
}
