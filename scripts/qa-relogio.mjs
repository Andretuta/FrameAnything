// Dois turnos reais só com --real. Repetir usa o chat local, mesmo ao autorizar
// separadamente uma única revisão visual na assinatura de origem.
import { createHash, randomUUID } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, isAbsolute, join, resolve } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { isDeepStrictEqual as igual } from "node:util";
import { pathToFileURL } from "node:url";
import { FORMATOS, montagemValida } from "../interface/src/studio/montagem.js";

const raiz = resolve(import.meta.dirname, "..");
const tipo = "frameanything-relogio/1";
const autorizacoesVisuais = new WeakMap();
const perfis = {
  codex: { modelo: "gpt-6.3-astra", esforco: "high" },
  gemini: { modelo: "gemini-4-neon", esforco: "high" },
  claude: { modelo: "opus", esforco: "medium" },
};
const ajuda = [
  "node scripts/qa-relogio.mjs --repetir=plano.json [--indice=1] --motores=DIR --saida=DIR_ABSOLUTO",
  "node scripts/qa-relogio.mjs --real --ia=codex --modelo=gpt-6.3-astra --motores=DIR --saida=DIR_ABSOLUTO",
  "Somente --real usa a assinatura conectada para dois turnos. Perfis permitidos",
  ...Object.entries(perfis).map(([ia, p]) => "  " + ia + " / " + p.modelo + " / " + p.esforco),
  "O esforço de cada modelo é fixo. --somente-arte omite as três exportações.",
  "Use uma pasta de saída nova ou vazia. HyperFrames deve estar instalado em DIR.",
  "A repetição local aceita plano.json, revisao.json e ponto.json de um turno interrompido.",
  "--indice escolhe uma forma a partir de 1 no plano inicial.",
  "--testar-cancelamento só vale na repetição local com exportação dos três formatos.",
  "Após as entregas, o ensaio inicia e cancela outra gravação e compara os três downloads.",
  "A repetição comum não usa conta. Para uma análise visual pela assinatura de origem,",
  "confira plano.json ou revisao.json de um teste concluído de Codex ou Gemini.",
  "O envio usa os quadros 0, 74 e 149 da arte inicial, após desfazer a troca de cor.",
  "Acrescente à repetição, sem --indice, os argumentos a seguir.",
  "--somente-arte --revisar-na-conta-de-origem --sha256-autorizado=64_HEX",
  "O SHA-256 confere o arquivo inteiro que você autorizou. Cabe a você verificar a origem.",
].join("\n");

const pedido = "Crie agora uma prévia autoral de um relógio analógico vetorial de alto padrão. " +
  "Uma cena só de arte em 9:16, 5 s, 30 fps, sem som, títulos ou legendas. " +
  "Desenhe você mesmo o mostrador com doze marcas e um ponteiro destacado em uma única forma, " +
  "em uma cor exclusiva que você escolherá para contrastar com o fundo. " +
  "Faça o ponteiro completar uma volta contínua de 360° no centro, a velocidade constante durante os 5 s. " +
  "Consulte e selecione sugestões da biblioteca. Use HyperFrames e registre na cena o motor e o motivo. " +
  "Entregue a prévia sem perguntas, arquivos externos ou serviços de mídia.";

class Falha extends Error {}
function conferir(condicao, codigo) {
  if (!condicao) throw new Falha(codigo);
}

export function lerOpcoes(args) {
  if (!args.length || igual(args, ["--help"])) return null;
  const op = Object.create(null);
  for (const arg of args) {
    const entrada = /^--(real|somente-arte|revisar-na-conta-de-origem|testar-cancelamento)$/.exec(arg) ||
      /^--(ia|modelo|esforco|motores|saida|repetir|indice|sha256-autorizado)=(.+)$/.exec(arg);
    conferir(entrada && !Object.hasOwn(op, entrada[1]) && !/[\0\r\n]/.test(arg), "ARGUMENTOS");
    op[entrada[1]] = entrada[2] ?? true;
  }
  const real = op.real === true;
  conferir(real !== !!op.repetir, "ESCOLHA_REAL_OU_REPETIR");
  const local = s => s?.trim() && !/^[\\/]{2}/.test(s);
  conferir(local(op.motores) && local(op.saida) && isAbsolute(op.saida), "DIRETORIOS");
  const base = { real, motores: resolve(op.motores), saida: resolve(op.saida), somenteArte: !!op["somente-arte"] };
  if (op["testar-cancelamento"]) {
    conferir(!real && op.repetir && !base.somenteArte && !op["revisar-na-conta-de-origem"] &&
      !op["sha256-autorizado"], "CANCELAMENTO_APENAS_NA_REPETICAO_LOCAL");
    base.testarCancelamento = true;
  }
  if (op["revisar-na-conta-de-origem"] || op["sha256-autorizado"]) {
    const hash = op["sha256-autorizado"];
    conferir(!real && base.somenteArte && op["revisar-na-conta-de-origem"] && !op.indice &&
      /^[a-f0-9]{64}$/i.test(hash) && ["plano.json", "revisao.json"].includes(basename(op.repetir)),
      "AUTORIZACAO_VISUAL");
    base.revisarNaOrigem = true;
    base.sha256Autorizado = hash.toLowerCase();
  }
  if (real) {
    const perfil = Object.hasOwn(perfis, op.ia) && perfis[op.ia];
    conferir(perfil && perfil.modelo === op.modelo && (!op.esforco || op.esforco === perfil.esforco)
      && !op.indice, "PERFIL_MODELO_OU_ESFORCO");
    return { ...base, selecao: { ia: op.ia, ...perfil } };
  }
  conferir(!op.ia && !op.modelo && !op.esforco && local(op.repetir) && /\.json$/i.test(op.repetir), "REPETICAO");
  conferir(!op.indice || /^(?:[1-9]|[12]\d|3[0-2])$/.test(op.indice), "INDICE");
  return { ...base, repetir: resolve(op.repetir), indice: op.indice && Number(op.indice) };
}

function perfilValido(perfil) {
  return typeof perfil?.ia === "string" && Object.hasOwn(perfis, perfil.ia) && igual(perfil, { ia: perfil.ia, ...perfis[perfil.ia] });
}

// Arquivo de arte sem histórico, texto de chat, nomes livres, caminhos ou sessão.
// O plano completo em memória continua sendo a base das comparações do ensaio.
function planoPublico(plano) {
  conferir(montagemValida(plano) && plano.formato === "9:16" && plano.fps === 30 &&
    plano.cenas.length === 1 && !plano.trilha && !plano.visual?.efeitosSonoros, "FORMATO_DO_PLANO");
  const c = plano.cenas[0];
  conferir(c.id === "c1" && c.fonte === "arte" && c.segundos === 5 && !c.arquivo && !c.segundo &&
    !c.texto.trim() && ["livre", "nenhum"].includes(c.campo) && c.composicao?.v === 1, "CENA_DE_ARTE");
  const e = c.composicao.escolha;
  conferir(e?.motor === "hyperframes" && e.motivo?.trim() &&
    !/[@\\\n\r]|(?:https?:|www\.|\/\w|token|secret|sk-|senha|api[_ -]?key)|\d{8}/i.test(e.motivo), "ESCOLHA_DO_MOTOR");
  return { ...plano, nome: "Montagem livre", receitaId: "livre", direcao: "", revisao: "", skills: [],
    cenas: [{ ...c, nome: "Relógio", nota: "", dica: "", texto: "" }] };
}

function formas(plano) {
  return plano.cenas[0].composicao.formas;
}

function volta(f) {
  const a = f.chaves[0], b = f.chaves.at(-1);
  return b.t === 1000 && Math.abs(Math.abs(b.graus - a.graus) - 360) < .01 &&
    f.chaves.every((k, i, chaves) => i === 0 || (k.graus - chaves[i - 1].graus) * (b.graus - a.graus) > 0);
}

function escolherCor(plano, indice) {
  const lista = formas(plano);
  const candidatas = lista.flatMap((f, i) => volta(f) && ["poligono", "retangulo"].includes(f.tipo) ? [i + 1] : []);
  if (!indice) {
    conferir(candidatas.length === 1, "PONTEIRO_AMBIGUO_REPETIR_COM_INDICE");
    indice = candidatas[0];
  }
  const alvo = lista[indice - 1];
  conferir(alvo && volta(alvo), "PONTEIRO_SEM_VOLTA_COMPLETA");
  const usadas = new Set([...lista.map(f => f.cor.toUpperCase()), plano.visual?.fundo?.toUpperCase()]);
  const para = ["#FF553E", "#00C6EA", "#F8C946", "#7F50FF"].find(c => !usadas.has(c)) ?? "#D829B3";
  conferir(para !== alvo.cor.toUpperCase(), "COR_INALTERADA");
  return { indice, de: alvo.cor, para };
}

export function conferirMudanca(antes, depois, edicao) {
  const esperado = structuredClone(antes);
  const f = formas(esperado)[edicao.indice - 1];
  conferir(f?.cor === edicao.de && edicao.de.toUpperCase() !== edicao.para.toUpperCase(), "COR_INICIAL");
  f.cor = edicao.para;
  conferir(igual(depois, esperado), "ALTERACAO_DIVERGENTE");
}

function lerArte(op) {
  const st = lstatSync(op.repetir);
  conferir(st.isFile() && st.size <= 128 * 1024, "ARQUIVO_DE_ARTE");
  return interpretarArte(op, readFileSync(op.repetir));
}

// Confira os mesmos bytes que serão interpretados. O digest não atesta autoria.
export function interpretarArte(op, bytes) {
  conferir(Buffer.isBuffer(bytes) && bytes.length <= 128 * 1024, "ARQUIVO_DE_ARTE");
  if (op.revisarNaOrigem) {
    conferir(!op.real && op.somenteArte && !op.indice && !op.selecao &&
      createHash("sha256").update(bytes).digest("hex") === op.sha256Autorizado, "ARQUIVO_NAO_AUTORIZADO");
  }
  const dado = JSON.parse(bytes.toString("utf8"));
  conferir(dado?.tipo === tipo && perfilValido(dado.origem) && igual(dado.plano, planoPublico(dado.plano)), "ORIGEM_DA_ARTE");
  if (op.revisarNaOrigem) {
    const revisao = basename(op.repetir) === "revisao.json";
    const campos = ["tipo", "origem", "plano", ...(revisao ? ["edicao", "depois"] : [])];
    const c = dado.plano.cenas[0];
    conferir(["codex", "gemini"].includes(dado.origem.ia) &&
      igual(Object.keys(dado).sort(), campos.sort()) && dado.plano.visual &&
      (!revisao || Number.isInteger(dado.edicao?.indice)) &&
      dado.plano.instancia === "00000000-0000-4000-8000-000000000000" &&
      c.texto === "" && c.arquivo === null && c.segundo === null && !dado.plano.trilha &&
      !/[\p{Cc}\p{Cf}]|(?:prompt|instruções do sistema|data:|bearer|https?:|www\.)/iu.test(c.composicao.escolha.motivo),
      "ARTE_FORA_DO_ENSAIO");
    // A escrita do próprio ensaio é determinística. Recuse chaves repetidas e dados anexados.
    conferir(bytes.equals(Buffer.from(JSON.stringify(dado, null, 2) + "\n")), "JSON_FORA_DO_ENSAIO");
  }
  const edicao = escolherCor(dado.plano, op.indice ?? dado.edicao?.indice);
  if ("depois" in dado || "edicao" in dado) {
    conferir(!op.indice && igual(dado.edicao, edicao), "REVISAO_SALVA");
    conferirMudanca(dado.plano, dado.depois, edicao);
  }
  const arte = { origem: dado.origem, plano: dado.plano, edicao, ...(dado.interrompido === true && { interrompido: true }) };
  // Uma única revisão para esta leitura. Não registre o digest nem a autorização no relatório.
  if (op.revisarNaOrigem) autorizacoesVisuais.set(arte, { digest: op.sha256Autorizado, copia: structuredClone(arte) });
  return arte;
}

function escopo(p) {
  return { producaoId: p.producaoId, revisao: p.revisao };
}

// A repetição reenvia dados declarativos pelas mesmas ferramentas do piloto.
// O desenho temporário do planejamento é substituído integralmente pela arte salva.
export function repetirArte(arte, json) {
  let turno = 0;
  return async ({ token }) => {
    const agir = async (nome, dados) => {
      const r = await json("acoes/" + nome, dados, token);
      conferir(r.ok, "ACAO_DE_REPETICAO");
    };
    const { plano, edicao } = arte;
    const c = plano.cenas[0], { v, formas, escolha } = c.composicao;
    const alvo = { id: "novo", cenaId: c.id };
    if (++turno === 1) {
      await agir("planejar_producao", {
        nome: "Relógio", formatos: [plano.formato], segundos: c.segundos, fps: plano.fps,
        direcao: { conceito: "Repetição", publico: "Estúdio", arte: "Vetorial", tipografia: "Sem texto",
          camera: "Frontal", ritmo: "Contínuo", audio: "Mudo", recursos: ["arte"], hipoteses: [], creditos: 0,
          paleta: [plano.visual.fundo, plano.visual.tinta] },
        cenas: [{ desenho: "circulo", segundos: c.segundos, texto: "" }],
      });
      await agir("programar_cena", { ...alvo, programa: { v, formas }, motor: escolha.motor, motivo: escolha.motivo });
      await agir("ajustar_montagem", { id: "novo", visual: plano.visual });
      const { id, fonte, arquivo, segundo, composicao, dica, texto, ...mudancas } = c;
      await agir("editar_cena", { ...alvo, mudancas });
    } else {
      conferir(turno === 2, "TURNO_INESPERADO");
      await agir("programar_cena", { ...alvo, edicoes: [{ formas: [edicao.indice], cor: edicao.para }] });
    }
    return { ia: arte.origem.ia, texto: "Repetição local concluída." };
  };
}

async function aguardar(estado, pronto, reler, limiteMs) {
  const fim = Date.now() + limiteMs;
  while (!pronto(estado)) {
    conferir(Date.now() < fim, "TEMPO_ESGOTADO");
    await esperar(400);
    estado = await reler();
  }
  return estado;
}

async function verificarMotor(json) {
  const rota = "motores/opcionais";
  const instalado = e => e.motores.find(m => m.id === "hyperframes");
  const inicial = await json(rota);
  conferir(inicial.compativel && !inicial.ocupado && instalado(inicial)?.instalada, "HYPERFRAMES_AUSENTE");
  const estado = await aguardar(await json(rota, { id: "hyperframes", acao: "verificar", confirmar: true }),
    e => !e.ocupado, () => json(rota), 300_000);
  const m = instalado(estado);
  conferir(m.pronto && m.instalada === instalado(inicial).instalada, "HYPERFRAMES_NAO_VERIFICADO");
  return m.instalada;
}

function sinalCodex(o) {
  switch (o?.type) {
    case "thread.started": return "thread.started";
    case "turn.completed": return "turn.completed";
    case "turn.failed": return "turn.failed";
    case "item.completed": {
      const item = o.item;
      if (item?.type === "agent_message")
        return item.phase === "commentary" ? "item.completed.andamento" : "item.completed.texto_final";
      if (item?.type !== "mcp_tool_call") return;
      const campos = item.arguments;
      return campos && Object.hasOwn(campos, "id") && Object.hasOwn(campos, "cenaId")
        ? "item.completed.mcp_com_id_e_cena" : "item.completed.mcp";
    }
    case "error": {
      const mensagem = o.error?.message ?? o.message;
      return typeof mensagem === "string" && /^Reconnecting(?:\.{3}|…|\s|$)/i.test(mensagem)
        ? "error.reconexao" : "error.desconhecido";
    }
  }
}

// Somente o ensaio descartável do Codex. Não guardar o objeto recebido, a
// tradução ou a saída bruta. Cada sinal é observado antes do tradutor oficial.
export function observarCodex(traduzir, progresso, agora = Date.now) {
  let registrar, registrarSaida;
  return {
    aoFechar(codigo) {
      registrarSaida?.(Number.isInteger(codigo) ? codigo : null);
    },
    iniciar(etapa, inicio) {
      const sinais = etapa.sinaisCodex = { contagens: {}, eventos: [] };
      registrarSaida = codigo => { sinais.codigoSaida = codigo; };
      registrar = tipo => {
        const ms = Math.max(0, agora() - inicio);
        const total = sinais.contagens[tipo] = (sinais.contagens[tipo] ?? 0) + 1;
        sinais.eventos.push({ tipo, ms });
        progresso?.("codex " + tipo + " " + total, ms);
      };
    },
    traduzir(o) {
      try {
        const tipo = sinalCodex(o);
        if (tipo) registrar?.(tipo);
      } catch { /* Um problema de observação não muda o resultado da chamada. */ }
      return traduzir(o);
    },
  };
}

async function supervisionarCodex(config, progresso) {
  const { argsCodex, detalhesCodex, estadoCodex, modelosCodex, traduzirCodex } = await import("../server/ia/codex.js");
  const { versaoDe } = await import("../server/ia/ambiente.js");
  const { revisarCodex } = await import("../server/ia/revisaoVisualCodex.js");
  const observador = observarCodex(traduzirCodex, progresso);
  // Mesmas funções de executaveis.codex em server/ia/index.js, com o tradutor observado.
  config.adaptadores = { codex: {
    revisar: revisarCodex, versao: versaoDe, estado: estadoCodex, detalhes: detalhesCodex,
    modelos: modelosCodex, args: argsCodex, traduzir: observador.traduzir, aoFechar: observador.aoFechar, cmd: "codex",
  } };
  return observador.iniciar;
}

const ferramentasDoPiloto = new Set([
  "ver_estado", "ver_variacao", "listar_opcoes", "comparar_variacoes", "ver_gravacao", "revisar_ritmo",
  "perguntar", "solicitar_briefing", "buscar_skills", "ler_skill", "selecionar_skills", "aplicar_skill",
  "planejar_producao", "programar_cena", "editar_cena", "ajustar_montagem", "aplicar_receita",
]);

// A consulta mostra o fim de cada ação, mas pode perder o início de ações rápidas.
// observadaMs é a primeira aparição na consulta, nunca a duração da ferramenta.
export function acompanharTurno({ turnoId, inicio, ajuste, etapa, progresso }) {
  conferir(typeof turnoId === "string" && turnoId.length > 0, "TURNO_SEM_CONFIRMACAO");
  const rotulo = ajuste ? "ajuste" : "criacao";
  const porPosicao = new Map();
  let ultimoAviso = 0;
  return (chat, agora = Date.now()) => {
    const ms = etapa.ms = Math.max(0, agora - inicio);
    const resposta = chat.turno ? chat.rascunho : chat.mensagens.at(-1);
    conferir(!chat.turno || chat.turno.id === turnoId, "TURNO_DIVERGENTE");
    const atual = resposta?.turnoId === turnoId && resposta.quem === "ia" ? resposta : undefined;
    for (const [i, a] of (atual?.atividades ?? []).entries()) {
      if (!ferramentasDoPiloto.has(a.nome)) continue;
      const estado = a.ok === true ? "sucesso" : a.ok === false ? "recusa" : chat.turno ? "em andamento" : "interrompida";
      const anterior = porPosicao.get(i);
      if (anterior?.estado === estado) continue;
      const item = { nome: a.nome, ok: a.ok === true, estado, observadaMs: anterior?.observadaMs ?? ms };
      if (typeof a.ok === "boolean") {
        const fim = Date.parse(a.quando) - inicio;
        if (fim >= 0 && fim <= ms) item.fimMs = fim;
        item.fimObservadoMs = ms;
      }
      porPosicao.set(i, item);
      progresso?.(rotulo + " " + item.nome + " " + estado, ms);
      ultimoAviso = ms;
    }
    etapa.atividades = [...porPosicao.values()];
    if (chat.turno && ms - ultimoAviso >= 30_000) {
      progresso?.(rotulo + " aguardando", ms);
      ultimoAviso = ms;
    }
    return atual;
  };
}

function registrarAtividades(resposta, biblioteca, atividades) {
  const referencias = new Set(), leituras = new Set();
  for (const a of resposta?.atividades ?? []) {
    if (!ferramentasDoPiloto.has(a.nome) || a.ok !== true) continue;
    for (const { id, nome } of biblioteca) {
      if (a.nome === "ler_skill" && a.resumo?.startsWith(nome + " · ")) leituras.add(id);
      if (a.referencias?.some(r => r.id === id) || a.tecnica?.nome === nome) referencias.add(id);
    }
  }
  const realizou = nome => atividades.some(a => a.nome === nome && a.ok);
  return { atividades, pesquisou: realizou("buscar_skills"), leu: realizou("ler_skill"),
    escolheu: realizou("selecionar_skills"), leituras: [...leituras], referencias: [...referencias] };
}

async function medir(ctx, alvo, campo, executar) {
  const inicio = Date.now();
  try {
    return await executar();
  } finally {
    alvo[campo] = Date.now() - inicio;
    ctx.progresso?.(campo, alvo[campo]);
  }
}

// O chat expõe mensagens públicas, sem o motivo interno do conector. Só
// reconheça textos fixos do estúdio e nunca reproduza o erro recebido.
const errosDoPiloto = new Map([
  ["A cota desta IA acabou por agora.", "COTA"],
  ["Esta IA não está logada neste PC. Abra Configurações e conecte sua conta.", "LOGIN"],
  ["Não encontrei o programa da IA neste PC. Confira a instalação em Configurações.", "AUSENTE"],
  ["Não consegui salvar este passo. Mantive a versão anterior. Confira o espaço em disco.", "DISCO"],
  ["A resposta só ficou na memória. Confira o espaço em disco antes de fechar o estúdio.", "DISCO"],
  ["A IA não conseguiu concluir a resposta. Confira o modelo no chat e a conta em Configurações.", "CONECTOR"],
  ["A IA não conseguiu usar a ferramenta do estúdio. Confira as ações antes de tentar de novo.", "PONTE"],
  ["Esta conversa não pode programar a arte agora.", "PERMISSAO"],
  ["O Gemini tentou usar uma ferramenta fora do estúdio. Confira as ações antes de repetir.", "PERMISSAO"],
  ["O Antigravity não confirmou o modo seguro da sessão.", "PERMISSAO"],
  ["O modelo recusou a ferramenta de animação. Tente de novo com os desenhos do estúdio ou escolha outro modelo.", "ESQUEMA_MOTION"],
  ["Modelo ou esforço indisponível. Atualize as contas e escolha de novo no chat.", "MODELO"],
  ["O Antigravity não confirmou a escolha do modelo.", "MODELO"],
  ["Seleção de modelo inválida.", "MODELO"],
]);

function motivoInterrupcao(r) {
  if (r?.cancelado) return "CANCELADO";
  if (r?.quem !== "ia") return "SEM_RESPOSTA";
  return errosDoPiloto.get(r.erro) ?? "DESCONHECIDO";
}

async function registrarInterrupcao(ctx, etapa, resposta, consultar) {
  const { op, arte, reabrir, relatorio, salvar } = ctx;
  etapa.erro = motivoInterrupcao(resposta);
  etapa.faseProducao = "indisponivel";
  try {
    const p = await consultar();
    if (["rascunho", "interrompida", "aguardando", "previa", "salva", "descartada"].includes(p?.fase))
      etapa.faseProducao = p.fase;
    if (!["rascunho", "interrompida", "previa"].includes(p?.fase)) return;
    // Reabrir só o armazenamento temporário comprova o que sobreviveu ao erro.
    await reabrir();
    const salvo = await consultar();
    conferir(["interrompida", "previa"].includes(salvo.fase) && igual(escopo(salvo), escopo(p)) &&
      igual(salvo.entrada, p.entrada), "PONTO_DIVERGENTE");
    const plano = planoPublico(salvo.entrada.plano);
    conferir(plano.cenas[0].composicao.escolha.versao === relatorio.hyperframes, "VERSAO_DO_MOTOR");
    salvar("ponto.json", { tipo, origem: op.selecao ?? arte.origem, plano, interrompido: true });
    etapa.ponto = "ponto.json";
  } catch (e) {
    etapa.falhaPonto = e instanceof Falha ? e.message : "PONTO_INDISPONIVEL";
  }
}

async function baixar(ctx, trabalhoId, resultado) {
  const resposta = await ctx.requisicao("saida/" + trabalhoId + "/" + resultado.arquivo);
  const bytes = Buffer.from(await resposta.arrayBuffer());
  conferir(bytes.length === resultado.bytes && createHash("sha256").update(bytes).digest("hex") === resultado.sha256,
    "DOWNLOAD_MP4");
  return bytes;
}

async function exportar(ctx, salva) {
  const { json, salvar, relatorio, progresso } = ctx;
  const inicio = Date.now();
  const ficha = await json("gravacoes/ficha/" + salva.id);
  conferir(ficha.revisaoEdicao === salva.versao && ficha.artes?.[0]?.escolha?.motor === "hyperframes", "FICHA");
  const formatos = ["9:16", "4:5", "16:9"];
  // Sem sobrescrever o motor. A fila deve herdar a escolha feita durante a criação.
  const pedidoFila = { id: salva.id, revisaoEdicao: ficha.revisaoEdicao, pedidoId: randomUUID(), formatos, semSom: true };
  const inicial = await json("gravacoes", pedidoFila);
  const j = await aguardar(inicial, t => t.terminou, () => json("gravacoes/" + inicial.trabalhoId), 1_800_000);
  conferir(j.etapa === "concluido" && j.resultados?.length === 3, "FILA_INCOMPLETA");
  conferir(j.motoresCena?.length === 1 && j.motoresCena[0].cena === 1 &&
    j.motoresCena[0].motor === "hyperframes", "MOTOR_DA_FILA");
  relatorio.videos = [];
  for (const formato of formatos) {
    const r = j.resultados.find(x => x.formato === formato);
    conferir(r?.quadros === 150 && r.fps === 30 && r.segundos === 5 && r.som === false &&
      igual([r.largura, r.altura], FORMATOS[formato]) && /^[\w.-]+\.mp4$/.test(r.arquivo), "METADADOS_MP4");
    const bytes = await baixar(ctx, j.trabalhoId, r);
    const sha256 = r.sha256;
    const arquivo = "relogio-" + formato.replace(":", "x") + ".mp4";
    salvar(arquivo, bytes);
    relatorio.videos.push({ formato, arquivo, sha256, bytes: bytes.length, quadros: r.quadros, fps: r.fps, som: r.som });
  }
  relatorio.exportacaoMs = Date.now() - inicio;
  progresso?.("exportacaoMs", relatorio.exportacaoMs);
  return { pedidoFila, original: j };
}

function confirmarCancelado(j, id) {
  conferir(j.trabalhoId === id && j.terminou === true && j.etapa === "cancelado" && igual(j.resultados, []),
    "CANCELAMENTO_INCOMPLETO");
}

// A fila só bloqueia formatos que ainda estão em curso. Uma entrega concluída
// permite pedir a mesma edição de novo, bastando uma nova identidade de pedido.
export async function testarCancelamento(ctx, { pedidoFila, original }) {
  const { op, json, relatorio } = ctx;
  conferir(op.testarCancelamento && op.repetir && !op.real && !op.somenteArte && !op.revisarNaOrigem,
    "CANCELAMENTO_APENAS_NA_REPETICAO_LOCAL");
  conferir(original.terminou && original.etapa === "concluido" && original.resultados.length === 3 &&
    relatorio.videos.length === 3, "ENTREGA_AINDA_NAO_CONCLUIDA");
  const prova = relatorio.cancelamento = {};
  const pedidoId = randomUUID();
  const novo = await json("gravacoes", { ...pedidoFila, pedidoId });
  const id = novo.trabalhoId;
  conferir(id && id !== original.trabalhoId && pedidoId !== pedidoFila.pedidoId, "PEDIDO_NAO_DISTINTO");
  conferir(novo.id === pedidoFila.id && novo.revisaoEdicao === pedidoFila.revisaoEdicao && novo.semSom === true &&
    igual(novo.formatos, pedidoFila.formatos) && igual(novo.motoresCena, original.motoresCena), "GRAVACAO_DIVERGENTE");
  prova.novoPedido = true;
  const consultar = () => json("gravacoes/" + id);
  const emAndamento = await medir(ctx, prova, "esperaMs", () =>
    aguardar(novo, j => j.terminou || ["montando", "gravando"].includes(j.etapa), consultar, 1_800_000));
  conferir(emAndamento.trabalhoId === id && !emAndamento.terminou, "SEM_CANCELAMENTO_EM_ANDAMENTO");
  prova.etapaAoCancelar = emAndamento.etapa;
  if (Number.isInteger(emAndamento.quadro)) prova.quadro = emAndamento.quadro;
  const final = await medir(ctx, prova, "cancelarMs", async () => {
    const resposta = await json("gravacoes/" + id + "/cancelar", {});
    return aguardar(resposta, j => j.terminou, consultar, 120_000);
  });
  confirmarCancelado(final, id);

  async function verificar(momento) {
    confirmarCancelado(await consultar(), id);
    const anterior = await json("gravacoes/" + original.trabalhoId);
    conferir(anterior.trabalhoId === original.trabalhoId && anterior.terminou && anterior.etapa === "concluido" &&
      igual(anterior.resultados, original.resultados), "ENTREGA_ANTERIOR_ALTERADA");
    const etapa = prova[momento] = { canceladoSemResultados: true, anteriorConcluido: true, downloadsIdenticos: [] };
    for (const video of relatorio.videos) {
      const r = original.resultados.find(x => x.formato === video.formato);
      const bytes = await baixar(ctx, original.trabalhoId, r);
      conferir(bytes.equals(ctx.lerDownload(video.arquivo)), "ARQUIVO_LOCAL_DIVERGENTE");
      etapa.downloadsIdenticos.push(video.formato);
    }
  }
  await verificar("aposCancelar");
  return () => verificar("aposReabrir");
}

function parecerPublico(texto) {
  // O servidor já filtra contatos e endereços. Omitir o parecer se ainda houver dados suspeitos.
  if (typeof texto !== "string" || !texto.trim() || texto.length > 400 ||
    !/^[\p{L}\p{M}0-9 ,.!?°%()#–—-]+$/u.test(texto) ||
    /senha|credencial|instruç|prompt|token|chave de api|api.?key|secret|bearer|sk-|https?|www\.|\w\.[a-z]|\d{7}|[\w-]{30}/i.test(texto))
    return undefined;
  return texto.trim().slice(0, 220);
}

function ajustePublico(a, quantidade) {
  const { forma, cor, mover, escalar } = a ?? {};
  const entre = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
  conferir(Number.isInteger(forma) && entre(forma, 1, quantidade) &&
    Object.keys(a).length > 1 && Object.keys(a).every(k => ["forma", "cor", "mover", "escalar"].includes(k)) &&
    (cor === undefined || (typeof cor === "string" && /^#[\da-f]{6}$/i.test(cor))) &&
    (mover === undefined || (Array.isArray(mover) && mover.length === 2 && mover.every(n => entre(n, -500, 500)))) &&
    (escalar === undefined || entre(escalar, .25, 2)), "AJUSTE_VISUAL_INVALIDO");
  return { forma, ...(cor && { cor }), ...(mover && { mover }), ...(escalar && { escalar }) };
}

export async function revisarUmaVez(ctx, previa, consultar) {
  const { arte, op, json, relatorio } = ctx;
  const autorizacao = autorizacoesVisuais.get(arte);
  autorizacoesVisuais.delete(arte);
  conferir(op.revisarNaOrigem === true && !op.real && op.somenteArte && !op.indice && !op.selecao &&
    autorizacao && autorizacao.digest === op.sha256Autorizado && igual(arte, autorizacao.copia) &&
    perfilValido(arte.origem) && ["codex", "gemini"].includes(arte.origem.ia), "AUTORIZACAO_VISUAL");
  const { conversaId } = previa;
  const c = previa.entrada.plano.cenas[0];
  conferir(conversaId && previa.fase === "previa" && !previa.revisoesVisuais?.length && c.texto === "" &&
    c.arquivo === null && c.segundo === null && igual(arte.plano, planoPublico(previa.entrada.plano)), "PREVIA_NAO_AUTORIZADA");

  const { ia, modelo, esforco } = arte.origem;
  const selecao = { ia, modelo, esforco };
  relatorio.etapa = "modelo";
  const catalogo = await medir(ctx, relatorio, "catalogoMs", () => json("ias/" + ia + "/modelos"));
  const disponivel = catalogo.modelos.find(m => m.id === modelo);
  conferir(disponivel?.revisaoVisual === true && disponivel.esforcos?.includes(esforco) &&
    typeof disponivel.nome === "string" && disponivel.nome.trim(), "ASSINATURA_SEM_REVISAO_VISUAL");
  const destino = (ia === "codex" ? "Codex" : "Antigravity") + " · " + disponivel.nome;
  relatorio.etapa = "preparar-revisao-visual";
  const visual = relatorio.revisaoVisual = {};
  const rota = "chat/revisao-visual/";
  const preparada = await medir(ctx, visual, "preparacaoMs", () => json(rota + "preparar", {
    conversaId, ...escopo(previa), cenaId: "c1", selecao,
  }));
  const sessao = { conversaId, chave: preparada.chave };
  conferir(typeof sessao.chave === "string" && sessao.chave.length > 0, "SESSAO_VISUAL_INVALIDA");
  try {
    const numeros = preparada.quadros?.map(q => q.quadro);
    conferir(preparada.modelo === destino && preparada.tentativa === 1 && igual(numeros, [0, 74, 149]),
      "PREPARACAO_VISUAL_DIVERGENTE");
    visual.quadros = numeros;
    relatorio.etapa = "analisar-revisao-visual";
    // Só esta chamada pode autorizar o envio. Sem refinar, aceitar ou tentar de novo.
    const resultado = await medir(ctx, visual, "analiseMs", () => json(rota + "analisar", { ...sessao, autorizar: true }));
    conferir(typeof resultado.alterou === "boolean" && typeof resultado.parecer === "string" && resultado.parecer.trim() &&
      (resultado.alterou ? resultado.tentativa === 1 : resultado.ajuste === undefined), "RESPOSTA_VISUAL_INVALIDA");
    visual.alterou = resultado.alterou;
    const parecer = parecerPublico(resultado.parecer);
    if (parecer) visual.parecer = parecer;
    if (resultado.alterou) visual.ajuste = ajustePublico(resultado.ajuste, formas(arte.plano).length);
  } finally {
    const cancelamento = await json(rota + "cancelar", sessao);
    conferir(cancelamento.ok === true, "CANCELAMENTO_VISUAL");
    visual.cancelada = true;
    const atual = await consultar();
    conferir(atual.conversaId === conversaId && atual.fase === "previa" && igual(escopo(atual), escopo(previa)) &&
      igual(atual.entrada, previa.entrada) && igual(atual.vinculos, previa.vinculos), "PREVIA_VISUAL_ALTERADA");
    visual.previaIdentica = true;
    visual.tentativa = atual.revisoesVisuais?.find(r => r.cenaId === "c1")?.total ?? 0;
  }
  conferir(visual.tentativa === 1, "TENTATIVA_VISUAL_DIVERGENTE");
}

export async function ensaiar(ctx) {
  const { op, arte, json, salvar, relatorio, biblioteca, reabrir } = ctx;
  relatorio.etapa = "motor";
  relatorio.hyperframes = await medir(ctx, relatorio, "verificacaoMotorMs", () => verificarMotor(json));
  relatorio.catalogoMs = 0;
  if (op.real) {
    relatorio.etapa = "modelo";
    // A rota específica só oferece modelos da assinatura ligada neste perfil.
    // Não consultar /ias, que inspeciona todas as contas do computador.
    const { ia, modelo, esforco } = op.selecao;
    const catalogo = await medir(ctx, relatorio, "catalogoMs", () => json("ias/" + ia + "/modelos"));
    conferir(catalogo.modelos.some(m => m.id === modelo && m.esforcos.includes(esforco)), "ASSINATURA_OU_MODELO");
  } else {
    conferir(arte.plano.cenas[0].composicao.escolha.versao === relatorio.hyperframes, "VERSAO_DO_MOTOR");
  }
  const { conversaId } = await json("chat");
  const consultar = () => json("chat/producao?conversaId=" + encodeURIComponent(conversaId));
  async function turno(texto, anterior) {
    const inicio = Date.now();
    const corpo = { texto, idioma: "pt-BR", conversaId, ...(op.real && { selecao: op.selecao }),
      ...(anterior ? { retomar: escopo(anterior) } : { producao: true }) };
    const etapa = { ms: 0, atividades: [] };
    relatorio.turnos.push(etapa);
    ctx.iniciarCodex?.(etapa, inicio);
    const rotulo = anterior ? "ajuste" : "criacao";
    ctx.progresso?.(rotulo + " inicio", 0);
    const { turnoId } = await json("chat", corpo);
    const observar = acompanharTurno({ turnoId, inicio, ajuste: !!anterior, etapa, progresso: ctx.progresso });
    let resposta;
    await aguardar(await json("chat"), chat => {
      resposta = observar(chat);
      return !chat.turno;
    }, () => json("chat"), 900_000);
    Object.assign(etapa, registrarAtividades(resposta, biblioteca, etapa.atividades));
    ctx.progresso?.(rotulo + "Ms", etapa.ms);
    if (resposta?.quem !== "ia" || resposta.erro || resposta.cancelado) {
      await registrarInterrupcao(ctx, etapa, resposta, consultar);
      ctx.progresso?.(rotulo + " " + etapa.erro, etapa.ms);
      throw new Falha("TURNO_INTERROMPIDO");
    }
    if (op.real) conferir(Object.entries(op.selecao).every(([k, v]) => resposta[k] === v), "MODELO_DIVERGENTE");
    conferir(resposta.atividades.some(a => a.nome === "programar_cena" && a.ok &&
      a.motorArte?.motor === "hyperframes"), "ARTE_NAO_PROGRAMADA");
    const p = await consultar();
    conferir(p.fase === "previa" && p.entrada.plano.cenas[0]?.composicao?.escolha?.versao === relatorio.hyperframes,
      "SEM_PREVIA");
    return p;
  }

  relatorio.etapa = "criacao";
  const inicial = await turno(pedido);
  const plano = planoPublico(inicial.entrada.plano);
  if (arte) conferir(igual(plano, arte.plano), "REPETICAO_DIVERGENTE");
  const arquivo = { tipo, origem: op.selecao ?? arte.origem, plano, ...(arte?.interrompido && { interrompido: true }) };
  salvar("plano.json", arquivo);
  relatorio.formas = formas(plano).length;
  relatorio.motor = plano.cenas[0].composicao.escolha.motor;
  relatorio.etapa = "revisao";
  const edicao = arte?.edicao ?? escolherCor(plano);
  const ponteiro = formas(plano)[edicao.indice - 1];
  const chaves = ponteiro.chaves;
  relatorio.ponteiro = {
    indice: edicao.indice, cor: ponteiro.cor,
    corExclusiva: formas(plano).filter(f => f.cor.toUpperCase() === ponteiro.cor.toUpperCase()).length === 1 &&
      plano.visual.fundo.toUpperCase() !== ponteiro.cor.toUpperCase(),
    velocidadeConstante: chaves.every(k => Math.abs(k.graus - chaves[0].graus -
      (chaves.at(-1).graus - chaves[0].graus) * k.t / 1000) < .01),
  };
  const revisada = await turno("Mude somente a cor do ponteiro, forma " + edicao.indice +
    " da cena c1, para " + edicao.para + ". Use uma edição por índice e preserve todo o restante, inclusive o motor.", inicial);
  conferirMudanca(inicial.entrada.plano, revisada.entrada.plano, edicao);
  conferir(igual(revisada.anterior?.entrada, inicial.entrada), "PONTO_DE_RESTAURACAO");
  salvar("revisao.json", { ...arquivo, edicao, depois: planoPublico(revisada.entrada.plano) });
  relatorio.edicao = edicao;

  relatorio.etapa = "desfazer";
  await json("chat/producao/descartar", { conversaId, ...escopo(revisada) });
  const restaurada = await consultar();
  conferir(restaurada.fase === "previa" && igual(restaurada.entrada, inicial.entrada) &&
    igual(restaurada.vinculos, inicial.vinculos), "RESTAURACAO_DIVERGENTE");
  relatorio.restauracaoIdentica = true;
  if (op.revisarNaOrigem) await revisarUmaVez(ctx, restaurada, consultar);

  relatorio.etapa = "salvar";
  const corpo = { conversaId, ...escopo(restaurada), pedidoId: randomUUID() };
  const salva = await json("chat/producao/salvar", corpo);
  conferir(igual(salva, await json("chat/producao/salvar", corpo)), "SALVAMENTO_NAO_IDEMPOTENTE");
  relatorio.salvaUmaVez = true;
  let conferirFilaReaberta;
  if (!op.somenteArte) {
    relatorio.etapa = "exportacao";
    const entrega = await exportar(ctx, salva);
    if (op.testarCancelamento) {
      relatorio.etapa = "cancelamento";
      conferirFilaReaberta = await testarCancelamento(ctx, entrega);
    }
  }
  relatorio.etapa = "reabrir";
  await reabrir();
  const projeto = await json("chat/montagens/" + salva.id);
  // Ao materializar uma montagem a API gera sua instância definitiva.
  const esperado = { ...restaurada.entrada.plano, instancia: projeto.plano.instancia };
  conferir(projeto.versao === salva.versao && igual(projeto.plano, esperado), "REABERTURA_DIVERGENTE");
  conferir(igual(salva, await json("chat/producao/salvar", corpo)), "RECIBO_APOS_REABERTURA");
  relatorio.reaberturaIdentica = true;
  if (conferirFilaReaberta) {
    relatorio.etapa = "conferir-fila-reaberta";
    await conferirFilaReaberta();
  }
  relatorio.etapa = "concluido";
}

async function executar(op) {
  const arte = op.real ? null : lerArte(op);
  conferir(lstatSync(op.motores).isDirectory(), "PASTA_DE_MOTORES");
  if (!existsSync(op.saida)) mkdirSync(op.saida, { recursive: true });
  conferir(lstatSync(op.saida).isDirectory() && !readdirSync(op.saida).length, "SAIDA_NAO_VAZIA");
  const salvar = (nome, dados) => writeFileSync(join(op.saida, nome),
    Buffer.isBuffer(dados) ? dados : JSON.stringify(dados, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  const inicio = Date.now(), fim = [], t = { after: fn => fim.push(fn) };
  const origem = op.selecao ?? arte.origem;
  const relatorio = { modo: op.real ? "real" : op.revisarNaOrigem ? "revisao-origem" : "repetir", somenteArte: op.somenteArte,
    contaTecnica: op.real || op.revisarNaOrigem ? origem.ia : "local", origem, etapa: "iniciar", turnos: [] };
  try {
    const { default: express } = await import("express");
    const { criarApiRouter } = await import("../server/api.js");
    const { soDestePc } = await import("../server/rede.js");
    const { servir, pastaTemporaria, aoEncerrar } = await import("../server/apoioTeste.js");
    const { criarSkillsVideo } = await import("../server/skillsVideo.js");
    const pastaDados = pastaTemporaria(t);
    const skillsVideo = criarSkillsVideo({ pasta: join(pastaDados, "biblioteca"), incluirCinetic: true, incluirEdicao: true });
    const biblioteca = skillsVideo.listar({ limite: 200 }).itens;
    conferir(biblioteca.length, "BIBLIOTECA_PUBLICA");
    const app = express(), chave = randomUUID();
    const { porta, url } = await servir(t, app);
    app.use(soDestePc({ porta, aberto: false }));
    // A ponte do modelo recebe apenas as rotas de ferramentas autenticadas por turno.
    app.use((req, res, next) => {
      if (req.headers["x-qa-relogio"] === chave || (req.headers["x-estudio-turno"] &&
        /^\/api\/studio\/(?:acoes(?:\/[a-z_]+)?|chat\/diagnostico)$/.test(req.path))) return next();
      res.sendStatus(403);
    });
    async function requisicao(rota, dados, token) {
      const r = await fetch(url + "/api/studio/" + rota, {
        method: dados === undefined ? "GET" : "POST", redirect: "error", signal: AbortSignal.timeout(rota.startsWith("ias/") || rota.startsWith("chat/revisao-visual/") ? 300_000 : 65_000),
        headers: { Origin: url, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json",
          "X-QA-Relogio": chave, ...(token && { "X-Estudio-Turno": token }) },
        body: JSON.stringify(dados),
      });
      if (!r.ok && rota.startsWith("chat/revisao-visual/")) {
        const falha = await r.json().catch(() => null);
        if (["PEDIDO", "SEM_VISAO", "MIDIA_PRIVADA", "OCUPADO", "DESATUALIZADA", "LIMITE",
          "CAPTURA", "CONECTOR", "RESPOSTA", "CANCELADO", "DISCO"].includes(falha?.code))
          throw new Falha("VISUAL_" + falha.code);
      }
      conferir(r.ok, "HTTP_" + r.status);
      return r;
    }
    const json = async (...args) => (await requisicao(...args)).json();
    const vetar = () => { throw new Falha("ACESSO_DESATIVADO"); };
    const progresso = (etapa, ms) => console.log(etapa, ms, "ms");
    const config = {
      pastaDados, dist: join(raiz, "dist"), urlEstudio: url, skillsVideo,
      iniciarLogin: vetar, sairDoPrograma: vetar, atualizarPrograma: null,
      recursosProducao: { direcao: true, skills: true, motion: true },
      motoresOpcionais: { pasta: op.motores },
      pastasVideo: { motion: join(raiz, "motion_pacotes", "_vitrine") },
      ...(!op.real && { rodarIa: repetirArte(arte, json) }),
      ...(!op.real && !op.revisarNaOrigem && { adaptadores: {} }),
    };
    if (op.revisarNaOrigem) {
      const { capturarQuadros } = await import("../server/motores/capturaVisual.js");
      config.capturarQuadros = dados => {
        const visual = relatorio.revisaoVisual;
        const campo = visual.capturaMs === undefined ? "capturaMs" : "capturaAjusteMs";
        return medir({ progresso }, visual, campo, () => capturarQuadros(dados));
      };
    }
    const iniciarCodex = op.real && op.selecao.ia === "codex" ? await supervisionarCodex(config, progresso) : undefined;
    let router = criarApiRouter({}, config);
    aoEncerrar(t, () => router.fechar());
    app.use("/api", (req, res, next) => router(req, res, next));
    app.use((_erro, _req, res, _next) => res.sendStatus(500));
    const reabrir = async () => {
      await router.fechar();
      router = criarApiRouter({}, { ...config, rodarIa: vetar });
    };
    const lerDownload = nome => readFileSync(join(op.saida, nome));
    await ensaiar({ op, arte, json, requisicao, salvar, relatorio, biblioteca, reabrir, progresso, lerDownload, iniciarCodex });
  } catch (e) {
    relatorio.falha = e instanceof Falha ? e.message : "FALHA_LOCAL";
    throw e;
  } finally {
    for (const fechar of fim.reverse()) await fechar();
    relatorio.tempoMs = Date.now() - inicio;
    salvar("relatorio.json", relatorio);
    console.log(relatorio.modo, relatorio.contaTecnica, relatorio.etapa, relatorio.tempoMs, "ms");
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const op = lerOpcoes(process.argv.slice(2));
    if (op) await executar(op);
    else console.log(ajuda);
  } catch (e) {
    console.error("Ensaio interrompido.", e instanceof Falha ? e.message : "FALHA_LOCAL", "Consulte --help.");
    process.exitCode = 1;
  }
}
