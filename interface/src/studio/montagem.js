// Contrato compartilhado pelo editor, pela API e pelas ferramentas da conversa.
import { MAX_ARTE_BYTES, programaValido, tamanhoPrograma } from "./programaVisual.js";
import { efeitosCinetic } from "./movimentosCinetic.js";
export const FONTES_CENA = {
  video: "Vídeo", grupo: "Gravação do grupo", dupla: "Vídeo + grupo", tela: "Tela do sistema",
  produto: "Produto", modelo: "Cena 3D", grafico: "Gráfico", arquivo: "Documento", arte: "Ilustração",
};
export const EFEITOS_CENA = {
  corte: "Corte seco", aproximar: "Aproximar", recuar: "Afastar", panorama: "Panorâmica",
  cursor: "Clique do cursor", digitar: "Digitação", expandir: "Expandir", surgir: "Entrada suave",
  convite: "Convite branco", faixa: "Faixa de meme", palavras: "Palavra a palavra",
  recorte: "Recorte de papel", painel: "Indicador de progresso", elastico: "Entrada elástica pela direita",
  ...efeitosCinetic,
};
export const CAMPOS_CENA = {
  hookPhrase1: "Gancho", hookPhrase2: "Complemento", midLabel1: "Primeira legenda",
  midLabel2: "Segunda legenda", barraTexto: "Destaque", ctaText: "Chamada",
  livre: "Texto próprio", nenhum: "Sem legenda",
};
export const FORMATOS = { "9:16": [1080, 1920], "4:5": [1080, 1350], "16:9": [1920, 1080] };
export const SOM_CENA = { principal: "Vídeo principal", segundo: "Vídeo de baixo", mudo: "Sem som" };
export const somCena = c => c.som === "mudo" ? "mudo" :
  c.som === "segundo" && c.fonte === "dupla" ? "segundo" : "principal";
export const MAX_CENAS = 30;
export const DESENHOS = { xicara: "Xícara", aviao: "Avião de papel", planeta: "Planeta", onda: "Onda", circulo: "Círculo", coracao: "Coração" };
export const TIPOS_LEGENDA = { original:"Do criativo", simples:"Sem caixa", caixa:"Fundo branco", faixa:"Fundo escuro" };
export const FONTES_LEGENDA = { original:"Do criativo", estúdio:"Plus Jakarta Sans", editorial:"Georgia", mono:"JetBrains Mono" };
export const visualPadrao = { contraste: 100, saturacao: 100, movimento: 100, vinheta: 0, tinta: "#ffb76e", fundo: "#131a2b",
  luz:100, legenda:"original", fonte:"original", escala:100, alturaLegenda:0,
  cinema:0, naturalidade:0, efeitosSonoros:0, transicao:"corte" };
export const TRANSICOES = { corte:"Corte direto", escurecer:"Passagem pelo preto", clarear:"Passagem pelo branco" };
export const atrasoLegenda = c => Math.round(c.segundos*(c.legendaInicio || 0))/100;
export const percentualLegenda = (c, segundo) => Math.max(0,Math.min(99,Math.round(10000*segundo/c.segundos)/100));
export const temDesenho = c => c.fonte === "arte" && !c.arquivo && Object.hasOwn(DESENHOS, c.desenho);
export const temComposicao = c => c.fonte === "arte" && !c.arquivo && !c.segundo
  && c.desenho === undefined && c.traco === undefined && programaValido(c.composicao);
export const faltaMidia = c => (!c.arquivo && !temDesenho(c) && !temComposicao(c)) || (c.fonte === "dupla" && !c.segundo);
export const textoCena = (c, v) => c.campo === "livre" ? c.texto : c.campo === "nenhum" ? "" : v[c.campo] || "";
export const duracao = cenas => Math.round(cenas.reduce((s, c) => s + c.segundos, 0) * 100) / 100;
export const quantidadeCenas = n => n === 1 ? "1 cena" : n + " cenas";
export function linhaDoTempo(cenas) {
  let t = 0;
  return cenas.map((c, indice) => {
    const de = t;
    t = Math.round((t + c.segundos) * 100) / 100;
    return { ...c, indice, de, ate: t };
  });
}
export function cenaEm(linha, instante) {
  return linha.find(c => instante < c.ate) ?? linha.at(-1);
}
export function formatarTempo(t) {
  const s = Math.max(0, Math.round(t * 10));
  return String(Math.floor(s / 600)).padStart(2, "0") + ":" +
    String(Math.floor(s / 10) % 60).padStart(2, "0") + "," + (s % 10);
}

const string = (v, n) => typeof v === "string" && v.length <= n;
const dentro = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const exato = (obj, campos) => !!obj && typeof obj === "object" && !Array.isArray(obj) &&
  Object.keys(obj).every(k => campos.includes(k));
const uuid = v => typeof v === "string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(v);
export const arquivoValido = f => f === null || (exato(f, ["id", "tipo", "nome"]) && uuid(f.id) &&
  ["video", "imagem"].includes(f.tipo) && string(f.nome, 240) && !/[\\/\x00-\x1f]/.test(f.nome));

export function visualValido(v) {
  return exato(v, Object.keys(visualPadrao)) && dentro(v.contraste, 50, 150) && dentro(v.saturacao, 0, 200) &&
    [v.cinema,v.naturalidade,v.efeitosSonoros,v.alturaLegenda].every(n=>n===undefined || dentro(n,0,100)) &&
    (v.transicao===undefined || typeof v.transicao==="string" && Object.hasOwn(TRANSICOES,v.transicao)) &&
    (v.luz===undefined || dentro(v.luz,50,150)) && (v.escala===undefined || dentro(v.escala,60,160)) &&
    (v.legenda===undefined || typeof v.legenda==="string" && Object.hasOwn(TIPOS_LEGENDA,v.legenda)) &&
    (v.fonte===undefined || typeof v.fonte==="string" && Object.hasOwn(FONTES_LEGENDA,v.fonte)) &&
    dentro(v.movimento, 0, 150) && dentro(v.vinheta, 0, 100) &&
    [v.tinta, v.fundo].every(cor => typeof cor === "string" && /^#[a-fA-F0-9]{6}$/.test(cor));
}
const chavesCena = ["id", "nome", "segundos", "fonte", "efeito", "campo", "texto", "dica",
  "legendaX", "legendaY", "legendaInicio", "desenho", "traco", "composicao",
  "inicio", "zoom", "x", "y", "arquivo", "segundo", "ajuste", "som", "volume", "nota"];
export function cenaValida(c) {
  return exato(c, chavesCena) && (c.composicao === undefined || temComposicao(c)) && string(c.id, 40) && /^[\w-]+$/.test(c.id) &&
    (c.desenho === undefined || (typeof c.desenho === "string" && Object.hasOwn(DESENHOS, c.desenho))) &&
    (c.traco === undefined || dentro(c.traco, 1, 8)) &&
    (c.legendaInicio === undefined || dentro(c.legendaInicio,0,99)) &&
    [c.legendaX, c.legendaY].every(n => n === undefined || dentro(n, 0, 100)) &&
    string(c.nome, 80) && string(c.texto, 350) && string(c.dica, 500) &&
    (c.nota === undefined || string(c.nota, 500)) &&
    (c.som === undefined || (typeof c.som === "string" && Object.hasOwn(SOM_CENA, c.som))) &&
    (c.volume === undefined || dentro(c.volume, 0, 100)) &&
    dentro(c.segundos, 0.5, 180) && dentro(c.inicio, 0, 86400) && dentro(c.zoom, 1, 3) &&
    dentro(c.x, 0, 100) && dentro(c.y, 0, 100) &&
    ["fonte", "efeito", "campo"].every(k => typeof c[k] === "string") &&
    Object.hasOwn(FONTES_CENA, c.fonte) && Object.hasOwn(EFEITOS_CENA, c.efeito) &&
    Object.hasOwn(CAMPOS_CENA, c.campo) && ["cobrir", "conter"].includes(c.ajuste) &&
    arquivoValido(c.arquivo) && arquivoValido(c.segundo);
}
// A primeira versão de programas visuais só aceita planos inteiros de arte.
// Os caminhos de mídia e de proteção do grupo permanecem separados.
function arteCompativel(m) {
  if (!m.cenas.some(c => c.composicao)) return true;
  let total = 0;
  for (const c of m.cenas) {
    if (c.fonte !== "arte" || c.arquivo || c.segundo) return false;
    if (c.composicao) total += tamanhoPrograma(c.composicao);
    if (total > MAX_ARTE_BYTES) return false;
  }
  return !m.trilha;
}
export function montagemValida(m) {
  return exato(m, ["versao", "instancia", "receitaId", "nome", "direcao", "skills", "revisao",
    "formato", "fps", "cenas", "trilha", "volumeTrilha", "visual"]) && m.versao === 1 && uuid(m.instancia) &&
    (m.visual === undefined || visualValido(m.visual)) &&
    (m.trilha == null || (m.trilha.tipo === "audio" && arquivoValido({ ...m.trilha, tipo: "video" }))) &&
    (m.volumeTrilha === undefined || dentro(m.volumeTrilha, 0, 100)) &&
    string(m.receitaId, 100) && /^[\w.-]+$/.test(m.receitaId) && string(m.nome, 180) &&
    string(m.direcao, 1600) && string(m.revisao, 100) &&
    Array.isArray(m.skills) && m.skills.length <= 10 && m.skills.every(s => string(s, 100)) &&
    typeof m.formato === "string" && Object.hasOwn(FORMATOS, m.formato) &&
    [24, 30, 60].includes(m.fps) && Array.isArray(m.cenas) && m.cenas.length >= 1 &&
    m.cenas.length <= MAX_CENAS && m.cenas.every(cenaValida) && arteCompativel(m) &&
    new Set(m.cenas.map(c => c.id)).size === m.cenas.length;
}

export function moverCena(cenas, de, para) {
  const lista = [...cenas];
  lista.splice(para, 0, ...lista.splice(de, 1));
  return lista;
}

// Mantém o ponto de corte da cena escolhida, mesmo se houver lacunas antes dela.
export function preencherComMidia(cenas, indice) {
  const base = cenas[indice];
  if (!base?.arquivo) return cenas;
  const mesma = c => c.fonte === base.fonte && (!c.arquivo || c.id === base.id);
  let inicio = base.inicio - duracao(cenas.slice(0, indice).filter(mesma));
  return cenas.map(c => {
    if (!mesma(c)) return c;
    const ponto = Math.min(86400, Math.max(0, Math.round(inicio * 100) / 100));
    inicio += c.segundos;
    if (c.id === base.id) return c;
    return { ...c, arquivo: base.arquivo, segundo: c.segundo || (c.fonte === "dupla" ? base.segundo : null),
      inicio: base.arquivo.tipo === "video" ? ponto : 0 };
  });
}
