import { evaluateAllGates } from "../../shared/adsEngine.js";
import { ensaiarPlano } from "../../interface/src/studio/ensaioCinetic.js";
import { exemploCinetic, ID_EXEMPLO } from "../../interface/src/studio/exemploCinetic.js";
import { faltaMidia, FORMATOS, montagemValida } from "../../interface/src/studio/montagem.js";
import { versaoDoVideo } from "../quadrosConversa.js";
import { numeroVisivel, opcoesValidas } from "./privacidade.js";

export class Falha extends Error {
  constructor(status, mensagem) { super(mensagem); this.status = status; }
}
export const uuid = v => typeof v === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
export const formatosValidos = fs => Array.isArray(fs) && fs.length > 0 && fs.length <= 3 &&
  new Set(fs).size === fs.length && fs.every(f => typeof f === "string" && Object.hasOwn(FORMATOS, f));
const exemplo = {
  id: ID_EXEMPLO, nome: exemploCinetic.nome, code:"Cinetic", montagem: exemploCinetic,
  hookPhrase1:"", hookPhrase2:"", midLabel1:"", midLabel2:"", barraTexto:"", ctaText:"",
  destination:"organico", layout:{ topoLegendaY:440, barraTopY:1370 },
  typography:{ fontFamily:"Baloo 2", fontSize:74, strokeWidth:0, color:"#fffaf3", highlightColor:"#ffac60" },
};
const atual = (ads, id) => id === ID_EXEMPLO ? exemplo : ads.variations.get(id);
export const versaoAtual = (ads, id) => versaoDoVideo(atual(ads, id));

export function arquivosDoGrupo(ads) {
  const grupo = new Set();
  for (const v of ads.variations.values()) {
    if (montagemValida(v.montagem)) for (const c of v.montagem.cenas) {
      if (c.fonte === "grupo" && c.arquivo) grupo.add(c.arquivo.id);
      if (c.fonte === "dupla" && c.segundo) grupo.add(c.segundo.id);
    }
  }
  return grupo;
}

// Revalidar os IDs que realmente entraram no compositor. O usuário pode ter
// mudado de vídeo ou trocado o arquivo de uma cena enquanto a placa trabalhava.
export function contemMidiaPrivada(ads, arquivos) {
  const privados = arquivosDoGrupo(ads);
  return arquivos.some(a => !a.protegido && privados.has(a.id));
}

// A ficha já omite o nome numérico do projeto. Uma data isolada e válida
// nesse metadado não é motivo para barrar o vídeo. Nada muda para o texto em tela.
function apenasData(nome) {
  if (nome.match(/\p{Nd}/gu)?.length !== 8) return false;
  const valida = (ano, mes, dia) => {
    const data = new Date(Date.UTC(ano, mes - 1, dia));
    return data.getUTCFullYear() === ano && data.getUTCMonth() + 1 === mes && data.getUTCDate() === dia;
  };
  const iso = nome.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return valida(+iso[1], +iso[2], +iso[3]);
  const local = nome.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return local && (valida(+local[3], +local[2], +local[1]) || valida(+local[3], +local[1], +local[2]));
}

export function preparar(ads, id) {
  const v = atual(ads, id);
  if (!v) throw new Falha(404, "O vídeo não está mais na campanha.");
  const bloqueios = [], avisos = [];
  const ficha = { id, code:v.code, nome:numeroVisivel(v.nome)?"Montagem "+v.code:v.nome, revisaoEdicao:versaoDoVideo(v), bloqueios, avisos };
  if (!montagemValida(v.montagem)) {
    bloqueios.push("Salve uma montagem com cenas no chat ou no editor antes de gravar.");
    return { ficha };
  }
  const { montagem:m, typography, layout } = v;
  if (numeroVisivel(v.nome) && !apenasData(v.nome))
    bloqueios.push("Remova o possível telefone do título antes de gravar.");
  const qa = evaluateAllGates(v, ads.clipLibrary, ads.proofRecordings);
  for (const g of qa.gates) for (const item of g.issues) {
    if (item.code === "MISSING_MEDIA") continue;
    (item.severity === "BLOCK" || item.severity === "HIGH" ? bloqueios : avisos).push(item.message);
  }
  const faltam = [], fontes = new Map();
  const privados = arquivosDoGrupo(ads);
  let tela = false;
  function incluir(arq, cena) {
    if (!arq) return;
    if (fontes.has(arq.id) && fontes.get(arq.id).tipo !== arq.tipo) bloqueios.push("Há dois tipos de mídia com o mesmo identificador.");
    else if (!fontes.has(arq.id)) fontes.set(arq.id, { id:arq.id, tipo:arq.tipo, cena,
      ...(privados.has(arq.id) && {grupo:true}) });
  }
  for (const [i, c] of m.cenas.entries()) {
    if (faltaMidia(c)) faltam.push(i + 1);
    if (c.fonte === "tela" && !privados.has(c.arquivo?.id)) tela = true;
    incluir(c.arquivo, i + 1);
    if (c.fonte === "dupla") incluir(c.segundo, i + 1);
  }
  if (m.volumeTrilha !== 0) incluir(m.trilha, 0);
  if (faltam.length) bloqueios.push("Adicione os arquivos ou escolha um desenho nas cenas " + faltam.join(", ") + ".");
  const arquivos = [...fontes.values()];
  const grupo=arquivos.some(a=>a.grupo);
  if (arquivos.some(a=>a.grupo && a.tipo==="audio")) bloqueios.push("Substitua a trilha de grupo por um áudio separado.");
  const ensaio = ensaiarPlano(m, v);
  const plano = { quadros:ensaio.quadros, mapa:ensaio.cenas.map(c => c.mapa) };
  const artes = [];
  for (const [i, item] of plano.mapa.entries()) {
    const quadros = (plano.mapa[i+1]?.frame ?? plano.quadros) - item.frame;
    const arte = m.cenas[i].composicao;
    if (arte && quadros > 0) artes.push({ cena:i+1, inicio:item.frame, quadros,
      ...(arte.escolha && { escolha:structuredClone(arte.escolha) }),
      ...(arte.v===2 && { tridimensional:true }) });
    if (numeroVisivel(item.label) || numeroVisivel(item.line)) bloqueios.push("Cena "+(i+1)+" · remova o possível telefone do título ou da legenda antes de gravar.");
  }
  if (ensaio.alertas) avisos.push("O ensaio encontrou " + (ensaio.alertas === 1 ? "um ponto" : ensaio.alertas + " pontos") + " de atenção no ritmo.");
  if (!Number.isFinite(typography?.fontSize) || !layout || !Number.isFinite(layout.topoLegendaY) || !Number.isFinite(layout.barraTopY)) {
    bloqueios.push("Confira o tamanho e a posição da legenda no editor.");
  }
  if (artes.length) ficha.artes = artes;
  Object.assign(ficha, { formato:m.formato, fps:m.fps, quadros:plano.quadros, segundos:plano.quadros/m.fps,
    cenas:m.cenas.length, grupo, tela, arquivos, trilha:!!m.trilha && m.volumeTrilha !== 0, efeitos:!!m.visual?.efeitosSonoros,
    audioClipes:m.cenas.some(c => {
      const a=c.som==="segundo" && c.fonte==="dupla"?c.segundo:c.arquivo;
      return a?.tipo==="video" && !privados.has(a.id) && c.som!=="mudo" && c.volume!==0;
    }) });
  // Projeção fechada. Histórico, notas de direção, nomes de arquivos e cadastro
  // da conta nunca entram no compositor. Os dados do roteiro são texto, não HTML.
  const video = { typography:structuredClone(typography), layout:structuredClone(layout),
    montagem:structuredClone({ formato:m.formato, fps:m.fps, cenas:m.cenas, visual:m.visual,
      trilha:m.trilha, volumeTrilha:m.volumeTrilha }) };
  for (const c of video.montagem.cenas) {
    if (c.campo !== "livre" && c.campo !== "nenhum") video[c.campo] = v[c.campo] || "";
    if (c.composicao) {
      // O motivo da escolha só aparece no estúdio. Nunca copiar a explicação
      // da IA no programa entregue ao adaptador de renderização.
      if (c.composicao.v===2) c.composicao.escolha.motivo = "3D";
      else c.composicao = { v:1, formas:c.composicao.formas };
    }
    delete c.nota;
    delete c.dica;
    if (c.arquivo) delete c.arquivo.nome;
    if (c.fonte!=="dupla") c.segundo=null;
    else if (c.segundo) delete c.segundo.nome;
  }
  if (video.montagem.trilha) delete video.montagem.trilha.nome;
  return { ficha, video, plano };
}

// Os números de cena são relativos à revisão exibida no diálogo. O cliente
// nunca define a versão do motor, o local de execução ou o código a executar.
export function motoresValidos(lista, registro=false) {
  if (!Array.isArray(lista) || !lista.length || lista.length>30) return false;
  const vistos = new Set();
  for (const item of lista) {
    if (!item || typeof item!=="object" || Object.keys(item).length!==(registro?3:2)
        || !Object.hasOwn(item,"cena") || !Object.hasOwn(item,"motor")
        || !Number.isInteger(item.cena) || item.cena<1 || item.cena>30 || vistos.has(item.cena)
        || !(registro ? ["raea","hyperframes"] : ["raea","hyperframes","cinetic"]).includes(item.motor)
        || (registro && (!Object.hasOwn(item,"versao") || typeof item.versao!=="string"
        || !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(item.versao)))) return false;
    vistos.add(item.cena);
  }
  return true;
}

export function validarPedido(p) {
  const chaves = ["id", "revisaoEdicao", "pedidoId", "formatos", "semSom", "telaConferida", "protecao", "disco"];
  if (p && Object.hasOwn(p,"motoresCena")) {
    if (!motoresValidos(p.motoresCena)) throw new Falha(400,"Confira a seleção de motores por cena.");
    chaves.push("motoresCena");
  }
  if (!p || !uuid(p.pedidoId) || Object.keys(p).some(k => !chaves.includes(k)) ||
      typeof p.id !== "string" || !p.id || p.id.length > 100 ||
      typeof p.revisaoEdicao !== "string" || !/^[a-f0-9]{24}$/.test(p.revisaoEdicao) ||
      !formatosValidos(p.formatos) || !opcoesValidas(p.protecao) ||
      (p.disco!==undefined && (typeof p.disco!=="string" || !/^(?:local|[A-Z])$/.test(p.disco))) ||
      [p.semSom,p.telaConferida].some(b => b !== undefined && typeof b !== "boolean")) {
    throw new Falha(400,"Confira o vídeo, a versão salva e os formatos.");
  }
  // Manter a chave dos pedidos antigos e ignorar a ordem dos seletores.
  return JSON.stringify(chaves.map(k => k==="motoresCena"
    ? p[k].map(({cena,motor})=>[cena,motor]).sort((a,b)=>a[0]-b[0]) : p[k]));
}
// A intenção de exportar pela interface é soberana para arte vetorial.
// Uma cena com profundidade não tem tradução automática para um vetor.
export function decidirMotores(ficha, p) {
  const manuais = new Map(p.motoresCena?.map(m=>[m.cena,m.motor]));
  const saida = [];
  for (const {cena,escolha,tridimensional} of ficha.artes || []) {
    const manual = manuais.get(cena);
    const motor = manual ?? escolha?.motor;
    if (tridimensional && motor!=="raea")
      throw new Falha(422,"Uma cena 3D exige o RAEA. Confira os motores da gravação.");
    if (manual==="cinetic" && (!escolha || escolha.motor==="cinetic"))
      throw new Falha(400,"Confira a seleção de motores por cena.");
    if (motor && motor!=="cinetic") {
      saida.push({cena,motor,...(escolha?.motor===motor && {versao:escolha.versao})});
    }
  }
  return saida.length ? saida : undefined;
}

export function validarFicha(ficha, p) {
  if (p.revisaoEdicao !== ficha.revisaoEdicao) throw new Falha(409, "O vídeo mudou. Reabra a gravação para conferir a versão atual.");
  if (ficha.bloqueios.length) throw new Falha(422, ficha.bloqueios[0]);
  if (p.motoresCena?.some(m => !ficha.artes?.some(a => a.cena===m.cena)))
    throw new Falha(422,"Escolha um motor somente para cenas com arte programada.");
  if (ficha.tela && !p.telaConferida && !p.protecao?.todas) throw new Falha(422, "Confira a captura de tela ou proteja também os outros arquivos.");
}
