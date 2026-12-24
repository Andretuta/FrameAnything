import { randomUUID } from "node:crypto";
import { generateAndromedaBatch } from "../shared/adsEngine.js";
import { montagemValida, duracao, textoCena, DESENHOS, MAX_CENAS, visualPadrao } from "../interface/src/studio/montagem.js";
import { ajustarDuracao, novaCena, pontoValido } from "../interface/src/studio/revisao.js";
import { percentualLegenda, linhaDoTempo, cenaEm } from "../interface/src/studio/montagem.js";
import { versaoDoVideo } from "./quadrosConversa.js";
import { criarAdsStore } from "./adsStore.js";
import { criarAcoes } from "./acoes.js";
import { editarPlano, experimentarEstilo, planoDaReceita, programarCena, validarEscritaMotion } from "./montagem.js";

export class ErroRevisao extends Error {
  constructor(status, texto, code) { super(texto); this.status = status; this.code = code; }
}
const rascunho = "novo";
const chaveInicial = "00000000-0000-4000-8000-000000000000";
const versao = v => v.id === rascunho ? rascunho : versaoDoVideo(v);
const mudou = "Este vídeo mudou desde que você abriu a prévia. Reabra a versão atual ou salve uma cópia.";

function video(ads, id) {
  if (id === rascunho) {
    const [modelo] = generateAndromedaBatch("", 0);
    return { ...modelo, id, code: "Novo", nome: "Meu vídeo", hookPhrase1: "", hookPhrase2: "", midLabel1: "",
      midLabel2: "", barraTexto: "", ctaText: "", destination: "organico", status: "rascunho",
      clipId:"", proofId:"", hookStartFrom:0, groupStartFrom:0, voice:{...modelo.voice, mode:"sem_voz", voiceId:""},
      audio:{...modelo.audio,trackId:"",musicOnlyOnDrop:false} };
  }
  const v = typeof id === "string" && ads.variations.get(id);
  if (!v) throw new ErroRevisao(404, "Essa montagem saiu da campanha. Você pode salvar uma cópia.", "EDIT_CONFLICT");
  if (v.montagem && !montagemValida(v.montagem)) throw new ErroRevisao(409, "Esta montagem usa outra versão do estúdio. O original foi preservado.");
  return v;
}

// Roteiros antigos entram como um esboço editável. A conversão só fica
// gravada quando a pessoa pedir para aplicar ou aprovar.
function base(v) {
  if (v.montagem) return v.montagem;
  const novo = v.id === rascunho;
  const corte = Math.min(10, Math.max(1, Math.round(v.cutSec * 100) / 100));
  const cena = (id, nome, segundos, campo, inicio, fonte) => novaCena({ id, nome, segundos, campo,
    inicio: Math.min(86400, Math.max(0, inicio)), fonte, efeito: campo === "ctaText" ? "convite" : "corte" });
  return {
    versao: 1, instancia: chaveInicial, nome: novo ? "Montagem livre" : "Esboço do roteiro",
    receitaId: novo ? "livre" : "grupo-roteiro", direcao: "", revisao: "", skills: [], formato: "9:16", fps: 30,
    cenas: novo ? [novaCena({ id: "c1", segundos: 5, nome: "Abertura" })] : [
      cena("c1", "Abertura", corte, "hookPhrase1", v.hookStartFrom, "video"),
      cena("c2", "Destaque", 11 - corte, "midLabel1", v.groupStartFrom, "grupo"),
      cena("c3", "Convite", 3, "ctaText", v.groupStartFrom + 11 - corte, "grupo"),
    ],
  };
}

function resumir(v) {
  return { id: v.id, code: v.code, nome: v.nome, versao: versao(v), formato: v.montagem?.formato || "9:16",
    segundos: montagemValida(v.montagem) ? duracao(v.montagem.cenas) : null,
    aprovadaEm: v.aprovacao && v.aprovacao.versao === versao(v) ? v.aprovacao.quando : null };
}
export const listarVideos = ads => [...ads.variations.values()].reverse().map(resumir);
export function abrirVideo(ads, id) {
  const v = video(ads, id);
  const { code, nome, hookPhrase1, hookPhrase2, midLabel1, midLabel2, barraTexto, ctaText, typography, layout } = v;
  const historico = (Array.isArray(v.historicoConversa) ? v.historicoConversa : [])
    .filter(h => h && montagemValida(h.plano) && typeof h.quando === "string").slice(0, 8);
  return { ...resumir(v), plano: base(v), historico,
    roteiro: { id, code, nome, hookPhrase1, hookPhrase2, midLabel1, midLabel2, barraTexto, ctaText, typography, layout },
    clip: ads.clipLibrary.find(c => c.id === v.clipId), prova: ads.proofRecordings.find(p => p.id === v.proofId) };
}

const camposPermitidos = new Set(["id","versao","plano","nome","ponto","tempo"]);
// `confianca` é o plano do ponto de recuperação salvo pelo servidor, nunca algo do cliente. Só vale no
// rascunho novo e na mesma instância: devolve a arte e a receita desse ponto sem abrir a criação.
function validar(ads, entrada, recursos = ads.recursosProducao, confianca) {
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada) ||
      Object.keys(entrada).some(k => !camposPermitidos.has(k)) ||
      !montagemValida(entrada.plano) || typeof entrada.nome !== "string" ||
      !entrada.nome.trim() || entrada.nome.length > 200 ||
      (entrada.ponto != null && !pontoValido(entrada.ponto, entrada.plano)) ||
      (entrada.tempo !== undefined && (!Number.isFinite(entrada.tempo) || entrada.tempo < 0 || entrada.tempo > duracao(entrada.plano.cenas)))) {
    throw new ErroRevisao(400, "Confira o nome, a marcação, a duração e os arquivos da montagem.");
  }
  const v = video(ads, entrada.id);
  const original = base(v);
  if (versao(v) !== entrada.versao || original.instancia !== entrada.plano.instancia) throw new ErroRevisao(409, mudou, "EDIT_CONFLICT");
  if (v.status === "renderizando") throw new ErroRevisao(409, "Aguarde o fim da simulação para editar.");
  const ponto = v.id === rascunho && montagemValida(confianca) && confianca.instancia === original.instancia ? confianca : null;
  // Com a criação ligada o ponto não muda nada. Desligada, a arte só pode repetir a do ponto.
  validarEscritaMotion(ponto && recursos?.motion !== true ? ponto : original, entrada.plano, recursos?.motion, v.id === rascunho);
  let modelo = original;
  if (original.receitaId!==entrada.plano.receitaId || original.revisao!==entrada.plano.revisao) {
    // Só o catálogo local e as versões já gravadas podem fornecer instruções
    // de montagem. Campos livres do cliente não alteram essa procedência.
    const id=entrada.plano.receitaId;
    const anterior=v.historicoConversa?.find(h=>h.plano?.receitaId===id && h.plano.revisao===entrada.plano.revisao);
    // A receita já gravada no ponto continua valendo se o catálogo mudou ou saiu depois.
    if(ponto && ponto.receitaId===id && ponto.revisao===entrada.plano.revisao) modelo={...ponto,instancia:original.instancia};
    else if(anterior && montagemValida(anterior.plano)) modelo={...anterior.plano,instancia:original.instancia};
    else if(id==="livre" || id==="grupo-roteiro") modelo={...base({...v,id:id==="livre" ? rascunho : "roteiro",montagem:null}),instancia:original.instancia};
    else {
      const receita=ads.biblioteca.detalhes(id);
      if(!receita || receita.revisao!==entrada.plano.revisao)throw new ErroRevisao(409,"O estilo mudou. Selecione a receita atual.", "EDIT_CONFLICT");
      modelo={...planoDaReceita(receita,entrada.plano.formato),instancia:original.instancia};
    }
  }
  return { v, original, plano: editarPlano(modelo, entrada.plano) };
}

export function preverEstilo(ads, entrada, receitaId) {
  const {plano}=validar(ads,entrada);
  const receita=typeof receitaId==="string" && ads.biblioteca.detalhes(receitaId);
  if(!receita)throw new ErroRevisao(404,"Estilo indisponível. Atualize a lista de estilos.");
  return experimentarEstilo(plano,receita);
}

export function salvarVideo(ads, entrada, aprovar, salvar, recursos, confianca) {
  if (typeof aprovar !== "boolean") throw new ErroRevisao(400, "Indique se deseja aprovar esta versão.");
  const { v, original, plano } = validar(ads, entrada, recursos, confianca);
  const novo = v.id === rascunho;
  const nome = entrada.nome.trim();
  const diferente = novo || !v.montagem || nome !== v.nome || JSON.stringify(original) !== JSON.stringify(plano);
  const agora = new Date().toISOString();
  const proximo = { ...v, nome };
  if (diferente) {
    if (!novo) {
      const anteriores = Array.isArray(v.historicoConversa) ? v.historicoConversa : [];
      proximo.historicoConversa = [{ quando: agora, nome: v.nome, plano: original }, ...anteriores].slice(0, 8);
    }
    proximo.montagem = { ...plano, instancia: randomUUID() };
    proximo.status = "rascunho";
    proximo.renderProgress = 0;
    delete proximo.outputs;
    delete proximo.aprovacao;
  }
  let criada;
  if (novo) {
    const primeira = textoCena(plano.cenas[0], proximo);
    proximo.hookPhrase1 = primeira || nome;
    criada = ads.incluirMontagem(proximo);
    Object.assign(proximo, { id: criada.id, code: criada.code });
  }
  if (aprovar) proximo.aprovacao = { versao: versaoDoVideo(proximo), quando: agora };
  ads.variations.set(proximo.id, proximo);
  let gravado = false;
  // Quem salva em conjunto recebe a identidade da cópia antes do disco. Funções que ignoram o parâmetro continuam valendo.
  try { gravado = salvar({ id: proximo.id, versao: versaoDoVideo(proximo) }); } catch { /* O estado em uso deve permanecer o mesmo. */ }
  if (!gravado) {
    if (novo) criada.reverter();
    else ads.variations.set(v.id, v);
    throw new ErroRevisao(503, "Falha ao gravar no disco. Seu rascunho continua aberto.");
  }
  ads.marcarMudanca("revisao");
  return abrirVideo(ads, proximo.id);
}

// A entrada de uma IA só descreve o desenho. Instância, IDs de cena e vínculos
// locais nunca são escolhidos pelo modelo.
export function criarPrevia2D(ads, args) {
  if (typeof args.nome!=="string" || !args.nome.trim() || args.nome.length>120 || !Array.isArray(args.cenas) ||
      !args.cenas.length || args.cenas.length>MAX_CENAS ||
      (args.visual!==undefined && (!args.visual || typeof args.visual!=="object" || Array.isArray(args.visual)))) {
    throw new Error("Indique um título e entre 1 e 30 cenas.");
  }
  const {id,versao,plano:inicial}=abrirVideo(ads,rascunho);
  const cenas=args.cenas.map((c,i)=>{
    if (!c || typeof c.desenho!=="string" || !Object.hasOwn(DESENHOS,c.desenho) ||
      Object.keys(c).some(k=>!["nome","desenho","texto","efeito","segundos"].includes(k))) {
      throw new Error("Escolha um dos desenhos 2D e use apenas os campos da cena.");
    }
    return novaCena({id:"c"+(i+1), fonte:"arte", nome:DESENHOS[c.desenho], segundos:args.cenas.length===1 ? 5 : 3, ...c});
  });
  let plano={...inicial,cenas, formato:args.formato===undefined ? inicial.formato : args.formato,
    ...(args.visual && {visual:{ ...visualPadrao,...args.visual }})};
  if (!montagemValida(plano)) throw new Error("Confira as durações, o formato e os controles da prévia.");
  if (args.segundos!==undefined) plano=ajustarDuracao(plano,args.segundos);
  return {id,versao,nome:args.nome.trim(),plano,tempo:0};
}

// Um provedor nunca recebe o objeto da revisão nem os arquivos do navegador.
// Ele usa as ferramentas normais em uma loja privada com um único vídeo.
export function prepararProposta(ads, entrada, skillsVideo, recursosProducao, confianca) {
  const { v, plano } = validar(ads, entrada, recursosProducao, confianca);
  const privado = criarAdsStore(ads.biblioteca, { revisao:true });
  privado.importar({ variations: [{ ...v, nome: entrada.nome, montagem: plano }], campaign: ads.campaign,
    clipLibrary: ads.clipLibrary, proofRecordings: ads.proofRecordings, ultimoNumero: 0 });
  const acoes = criarAcoes({ ads: privado, skillsVideo, recursosProducao, privado: v.id === rascunho });
  const permitidas = new Set(["ver_estado", "ver_variacao", "listar_opcoes", "perguntar", "solicitar_briefing", "editar_cena", "ajustar_montagem","aplicar_receita"]);
  if (skillsVideo) for (const acao of ["buscar_skills", "ler_skill", "selecionar_skills", "revisar_ritmo"]) permitidas.add(acao);
  // Anunciar não autoriza: a conversa ainda confere o turno, o vínculo e o alvo em cada chamada.
  if (skillsVideo && recursosProducao?.skills === true) permitidas.add("aplicar_skill");
  // Só o rascunho novo pode ganhar uma arte programada; uma montagem salva pede antes uma cópia.
  const programavel = recursosProducao?.motion === true && v.id === rascunho;
  if (programavel) permitidas.add("programar_cena");
  const ponto = entrada.ponto;
  const instante = ponto && cenaEm(linhaDoTempo(plano.cenas),ponto.tempo);
  return {
    acoes, id: v.id, permitidas,
    // A comparação pode ser reaberta depois de fechar a mesa. O ponto de
    // partida inclui ajustes locais que ainda não estavam na campanha.
    origem: { nome: entrada.nome, plano, tempo: entrada.tempo ?? 0, ponto: ponto ?? null },
    instrucao: [
      "Você está na montagem em revisão. Use ver_variacao com id " + v.id + ". Os ajustes são propostas neste rascunho. A pessoa decide se aplica. Não anuncie gravação nem aprovação.",
      "Use editar_cena para texto, desenho, posição e efeito. Para o vídeo inteiro use ajustar_montagem.",
      "Em revisão, aplicar_receita adapta as indicações, os efeitos e a paleta ao corte atual, mantendo as cenas, as mídias e a trilha.",
      ...(ponto ? ["Marcação feita pela pessoa na cena " + ponto.cenaId + " aos " + ponto.tempo +
        " s. Centro em legendaX=" + ponto.x + "% e legendaY=" + ponto.y + "%, largura " + ponto.largura + "%, altura " +
        ponto.altura + "%. Use essas coordenadas se a pessoa disser aqui. Para a legenda começar exatamente na marcação, " +
        "use legendaInicio=" + percentualLegenda(instante,ponto.tempo-instante.de) + " em editar_cena. Esse valor é percentual da cena."] :
        entrada.tempo === undefined ? [] : ["Cursor da montagem em " + entrada.tempo + " s."]),
    ].join("\n"),
    alterada: () => privado.versao() > 0,
    // Só efeitos de cena podem mudar: mesmo plano, mesma instância, mesmas cenas e ordem. Escreve apenas nesta loja privada.
    substituirPlano(candidato) {
      const atual = privado.variations.get(v.id);
      const semEfeito = p => ({ ...p, cenas: p.cenas.map(({ efeito, ...c }) => c) });
      // As edições internas renovam a instância da loja. O candidato vem de
      // resultado(), que preserva a instância vista na abertura da revisão.
      const versaoVisivel = { ...atual.montagem, instancia: plano.instancia };
      if (!montagemValida(candidato) || candidato.instancia !== plano.instancia ||
          JSON.stringify(semEfeito(candidato)) !== JSON.stringify(semEfeito(versaoVisivel))) {
        throw new Error("A técnica não pode mudar mais do que o efeito das cenas deste rascunho.");
      }
      atual.montagem = { ...structuredClone(candidato), instancia: atual.montagem.instancia };
      privado.marcarMudanca("ia");
    },
    // Valida o programa inteiro e troca uma única cena. Qualquer falha deixa o rascunho como estava.
    programarCena(cenaId, programa) {
      if (!programavel) throw new Error("Este rascunho não aceita arte programada.");
      const atual = privado.variations.get(v.id);
      const visivel = { ...atual.montagem, instancia: plano.instancia };
      const candidato = programarCena(visivel, cenaId, programa);
      validarEscritaMotion(visivel, candidato, true, true);
      atual.montagem = { ...candidato, instancia: atual.montagem.instancia };
      privado.marcarMudanca("ia");
    },
    resultado() {
      const montagem = privado.variations.get(v.id).montagem;
      return { id: v.id, versao: entrada.versao, nome: entrada.nome,
        plano: { ...montagem, instancia: plano.instancia },
        ...(ponto && pontoValido(ponto, montagem) && { ponto }),
        tempo: Math.min(entrada.tempo || 0, duracao(montagem.cenas)) };
    },
  };
}
