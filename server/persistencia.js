import { escolhaValida } from "./briefing.js";
import fs from "node:fs";
import path from "node:path";
import { opcaoValida } from "../interface/src/studio/folhaContato.js";
import { lerVinculos, MAX_ANEXOS } from "./producao.js";
import { lerReferencias } from "./escolhaSkills.js";

export function lerJson(caminho, padrao, validar = () => true) {
  let texto;
  try {
    texto = fs.readFileSync(caminho, "utf8");
  } catch (erro) {
    if (erro.code === "ENOENT") return padrao;
    throw erro;
  }
  try {
    const dados = JSON.parse(texto);
    if (validar(dados)) return dados;
  } catch (erro) {
    if (!(erro instanceof SyntaxError)) throw erro;
  }
  const copia = caminho + ".corrompido-" + Date.now();
  fs.renameSync(caminho, copia);
  console.warn("Não consegui ler os dados. Guardei o original em " + path.basename(copia) + ".");
  return padrao;
}

export function criarSalvador(caminho, obterDados, esperaMs = 400) {
  let timer;
  function agora() {
    clearTimeout(timer);
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    const tmp = caminho + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(obterDados()), { encoding: "utf8", mode: 0o600, flush: true });
    fs.renameSync(tmp, caminho);
  }
  function agendar() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try { agora(); }
      catch { console.warn("Não consegui salvar os dados do estúdio. Confira a pasta e o espaço em disco."); }
    }, esperaMs);
  }
  return { agendar, agora };
}

const objeto = x => !!x && typeof x === "object" && !Array.isArray(x);
const texto = x => typeof x === "string";
const lista = (x, conferir) => Array.isArray(x) && x.every(conferir);
const textos = (x, campos) => objeto(x) && campos.split(" ").every(k => texto(x[k]));
const numeros = (x, campos) => objeto(x) && campos.split(" ").every(k => Number.isFinite(x[k]));
const escalares = x => objeto(x) && Object.values(x).every(v => texto(v) || Number.isFinite(v) || typeof v === "boolean");

function variacaoValida(v) {
  return textos(v, "id code nome template awareness framework destination status clipId proofId proofSlice transition") &&
    /^ad-\d+$/.test(v.id) && v.code === v.id.toUpperCase() &&
    textos(v, "hookPhrase1 hookPhrase2 midLabel1 midLabel2 barraTexto ctaStyle ctaText") &&
    numeros(v, "nivel renderProgress hookStartFrom cutSec groupStartFrom") &&
    typeof v.selfAiDisclosure === "boolean" &&
    ["typography", "layout", "voice", "audio"].every(k => escalares(v[k])) &&
    textos(v.typography, "fontFamily color glow animation") && numeros(v.typography, "fontSize strokeWidth") &&
    numeros(v.layout, "topoLegendaY barraTopY") && textos(v.voice, "mode voiceId") &&
    numeros(v.voice, "stability style") && texto(v.audio.trackId) &&
    numeros(v.audio, "dropSec duckingDb masterLufs truePeakDbfs") &&
    (v.motionStyleName === undefined || texto(v.motionStyleName)) &&
    (v.outputs === undefined || escalares(v.outputs));
}
function atividadeValida(a) {
  if (!textos(a, "id nome rotulo") || (a.erro !== undefined && !texto(a.erro)) ||
      (a.opcao !== undefined && (!a.escolha || !opcaoValida(a.opcao))) ||
      (a.resumo !== undefined && !texto(a.resumo)) ||
      (a.alvos !== undefined && !lista(a.alvos, id => texto(id) && /^ad-\d+$/.test(id)))) return false;
  if (a.modoDaResposta !== undefined && (!a.escolha || !["Ask", "Plan", "Build"].includes(a.modoDaResposta))) return false;
  return a.escolha === undefined || escolhaValida(a.nome, a.escolha);
}
export function idDeConversa(id) {
  return texto(id) && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
}
const sessoesValidas = s => objeto(s) && Object.values(s).every(id => texto(id) && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,149}$/.test(id));
function entradaValida(c) {
  return objeto(c) && idDeConversa(c.id) && texto(c.titulo) && !!c.titulo.trim() && c.titulo.length <= 180 &&
    typeof c.fixada === "boolean" && texto(c.quando) && Number.isFinite(Date.parse(c.quando)) && sessoesValidas(c.sessoes) &&
    (c.conteudo === undefined || (objeto(c.conteudo) && !("historico" in c.conteudo) &&
      conversaValida({ ...c.conteudo, sessoes: c.sessoes })));
}
function filtrarIndice(c) {
  const ids = new Set([c?.id]);
  return Array.isArray(c?.historico) ? c.historico.filter(item => {
    if (!entradaValida(item) || ids.has(item.id)) return false;
    ids.add(item.id);
    return true;
  }) : [];
}
export function mensagensValidas(mensagens) {
  return lista(mensagens, m => textos(m, "id quem texto turnoId quando") &&
    ["voce", "ia"].includes(m.quem) && (m.erro === undefined || texto(m.erro)) &&
    (m.alvo === undefined || (texto(m.alvo) && /^ad-\d+$/.test(m.alvo))) &&
    ["ia", "provedor", "modelo", "nomeModelo", "esforco"].every(k => m[k] === undefined || texto(m[k])) &&
    (m.avisos === undefined || lista(m.avisos, texto)) &&
    (m.atividades === undefined || lista(m.atividades, atividadeValida)));
}
// O anexo de skill é opcional: um descritor ilegível sai da mensagem e nunca reprova o arquivo da conversa.
// Devolve cópias; o original, com o texto do usuário, fica intacto.
export function limparAnexos(mensagens) {
  let ignorados = 0;
  function limpar(item, campo) {
    if (!objeto(item) || !(campo in item)) return item;
    const { [campo]: valor, ...resto } = item;
    if (valor === undefined) return resto;
    if (Array.isArray(valor) && valor.length <= MAX_ANEXOS) {
      // Num lote misto, uma ficha corrompida não apaga as demais. IDs
      // repetidos tornam ambígua a revisão e invalidam o conjunto.
      const validos = valor.filter(v => lerVinculos([v]));
      const lidos = lerVinculos(validos);
      if (lidos) {
        if (validos.length !== valor.length) ignorados++;
        return lidos.length ? { ...resto, [campo]: lidos } : resto;
      }
    }
    ignorados++;
    return resto;
  }
  const limpas = mensagens.map(original => {
    const antes = ignorados;
    let m = limpar(original, "skills");
    if (Array.isArray(m?.atividades) && m.atividades.some(a => objeto(a) && ["vinculos", "referencias", "automatica", "referenciasDesligadas"].some(k => k in a)))
      m = { ...m, atividades: m.atividades.map(a => limparReferencias(limpar(a, "vinculos"))) };
    return ignorados > antes ? { ...m, anexoIgnorado: true } : m;
  });
  return { mensagens: limpas, ignorados };
}
// O recibo de uma escolha de referências só é exibido. Se qualquer dado estiver ilegível, sai inteiro e o resto da mensagem fica.
function limparReferencias(a) {
  if (!objeto(a)) return a;
  const { referencias, automatica, referenciasDesligadas, ...resto } = a;
  const lidas = lerReferencias(referencias);
  return { ...resto, ...(lidas && typeof automatica === "boolean" && { referencias: lidas, automatica }),
    ...(referenciasDesligadas === true && a.escolha !== undefined && { referenciasDesligadas: true }) };
}
export const tamanhoPagina = 100;
function arquivoValido(a) {
  return objeto(a) && Number.isSafeInteger(a.paginas) && a.paginas >= 0 &&
    mensagensValidas(a.avulsas) && a.avulsas.length < tamanhoPagina &&
    (a.blocos === undefined || (lista(a.blocos, bloco => mensagensValidas(bloco) && bloco.length === tamanhoPagina)
      && a.blocos.length === a.paginas));
}
export function conversaValida(c) {
  return objeto(c) && mensagensValidas(c.mensagens) && (c.arquivo === undefined || arquivoValido(c.arquivo)) &&
    lista(c.pedidos, p => textos(p, "id turnoId rotulo") && p.nome === "excluir_variacao" &&
      ["pendente", "aprovado", "recusado", "desfeito"].includes(p.estado) && texto(p.args?.id) &&
      (p.resultado?.erro === undefined || texto(p.resultado.erro))) &&
    sessoesValidas(c.sessoes) &&
    (c.id === undefined || idDeConversa(c.id)) &&
    (c.titulo === undefined || (texto(c.titulo) && c.titulo.length <= 180)) &&
    (c.fixada === undefined || typeof c.fixada === "boolean") &&
    (c.historico === undefined || (Array.isArray(c.historico) && filtrarIndice(c).length === c.historico.length)) &&
    (c.avisos === undefined || lista(c.avisos, texto));
}
export function dadosValidos(dados) {
  if (dados?.formato !== 1 || !objeto(dados.ads)) return false;
  if (dados.conversa !== undefined && !conversaValida(dados.conversa)) return false;
  const a = dados.ads;
  return textos(a.campaign, "id nome nicho slug landingUrl objetivo") &&
    lista(a.variations, variacaoValida) && new Set(a.variations.map(v => v.id)).size === a.variations.length &&
    lista(a.clipLibrary, v => textos(v, "id nome categoria prefixo licenca cena cor") && Number.isFinite(v.duracaoSec)) &&
    lista(a.proofRecordings, v => textos(v, "id nome") && numeros(v, "duracaoSec telefonesMascarados") &&
      lista(v.ofertas, o => textos(o, "hora titulo precoDe precoPor loja desconto"))) &&
    lista(a.audioTracks, v => textos(v, "id nome origem licencaAds") && numeros(v, "dropSec bpm")) &&
    numeros(a.higgsfield, "credits") && typeof a.higgsfield.connected === "boolean" &&
    lista(a.higgsfield.takes, v => textos(v, "id mode model prompt") && numeros(v, "durationSec creditsCost"));
}

// O histórico tem ciclo de vida próprio. Falhas nele não podem zerar uma campanha válida.
export function lerDadosDoEstudio(arquivo) {
  const dados = lerJson(arquivo, {}, d => dadosValidos(d) ||
    (d?.conversa !== undefined && dadosValidos({ ...d, conversa: undefined })));
  if (dados.conversa === undefined || conversaValida(dados.conversa)) return dados;
  const copia = arquivo + ".historico-" + Date.now();
  fs.copyFileSync(arquivo, copia, fs.constants.COPYFILE_EXCL);
  const historico = filtrarIndice(dados.conversa);
  const ativa = { ...dados.conversa, historico };
  if (conversaValida(ativa)) {
    dados.conversa = ativa;
    console.warn("Preservei o índice legível das conversas e guardei uma cópia do original.");
    return dados;
  }
  dados.conversa = {
    mensagens: [{ id: "historico", quem: "ia", turnoId: "recuperacao", quando: new Date().toISOString(),
      texto: "Preservei sua campanha. O histórico não pôde ser lido. Uma cópia do original está em " + path.basename(copia) + "." }],
    pedidos: [], sessoes: {}, historico,
  };
  return dados;
}
