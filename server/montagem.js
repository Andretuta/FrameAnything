import { isDeepStrictEqual } from "node:util";
import { programaValido } from "../interface/src/studio/programaVisual.js";
import { randomUUID } from "node:crypto";
import { TEMPLATES } from "../shared/adsEngine.js";
import { FORMATOS, montagemValida, moverCena, visualPadrao } from "../interface/src/studio/montagem.js";
import { ajustarDuracao, novaCena } from "../interface/src/studio/revisao.js";

export class ErroMotion extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const temPrograma = plano => Array.isArray(plano?.cenas) && plano.cenas.some(c => c?.composicao != null);

export function validarEscritaMotion(anterior, candidato, habilitado, novo = false) {
  if (!anterior || anterior.instancia !== candidato?.instancia)
    throw new ErroMotion(409, "A montagem mudou. Abra o editor de novo.");
  if (!temPrograma(anterior) && !temPrograma(candidato)) return;
  if (!montagemValida(anterior) || !montagemValida(candidato))
    throw new ErroMotion(409, "Use a composição apenas em cenas de arte, sem arquivos.");
  const originais = new Map(anterior.cenas.filter(c => c.composicao).map(c => [c.id, c.composicao]));
  if (!originais.size && !novo)
    throw new ErroMotion(409, "Abra uma nova cópia para programar a arte. O original foi preservado.");
  for (const c of candidato.cenas) {
    if (!c.composicao) continue;
    const original = originais.get(c.id);
    if (habilitado !== true && !isDeepStrictEqual(c.composicao, original))
      throw new ErroMotion(403, "A criação de arte animada está desativada.");
    originais.delete(c.id);
  }
  if (originais.size) throw new ErroMotion(409, "Preserve a arte de cada cena ou comece uma nova cópia.");
}

export function programarCena(plano, cenaId, programa) {
  if (!montagemValida(plano) || !programaValido(programa))
    throw new ErroMotion(400, "Confira os parâmetros da arte.");
  const alvo = plano.cenas.find(c => c.id === cenaId);
  if (!alvo || alvo.fonte !== "arte" || alvo.arquivo || alvo.segundo)
    throw new ErroMotion(409, "Escolha uma cena de arte sem mídia.");
  const { desenho, traco, ...base } = alvo;
  const cenas = plano.cenas.map(c => c === alvo ? { ...base, composicao: structuredClone(programa) } : c);
  const candidato = { ...plano, cenas };
  if (!montagemValida(candidato)) throw new ErroMotion(409, "Use apenas arte e respeite o limite de 96 KiB por montagem.");
  return candidato;
}

export function cenasPacote(pacote) {
  const campos = ["hookPhrase1", "hookPhrase2", "midLabel1", "midLabel2", "barraTexto"];
  const movimentos = ["surgir", "expandir", "panorama", "aproximar", "recorte", "recuar"];
  return pacote.cenas.map((c, i, lista) => ({
    nome: c.nome.replaceAll("_", " ").slice(0, 80), segundos: i ? 3 : 2,
    fonte: c.cobre ? "arte" : "video", efeito: movimentos[i % movimentos.length],
    campo: i === lista.length - 1 ? "ctaText" : campos[i] || "nenhum",
    dica: (c.quando || "Enquadre o elemento principal.").slice(0, 500),
  }));
}

export function planoDaReceita(receita, formato = receita.formato || "9:16") {
  if (typeof formato !== "string" || !Object.hasOwn(FORMATOS, formato)) throw new Error("Formato de vídeo inválido.");
  const cenas = receita.cenas;
  const montagem = {
    versao: 1, instancia: randomUUID(), receitaId: receita.id, nome: receita.nome,
    direcao: receita.direcao || receita.resumo, skills: receita.skills || [], revisao: receita.revisao || "",
    formato, fps: receita.fps || 30,
    cenas: cenas.map((c, i) => ({ ...c, id: "c" + (i + 1), texto: "", inicio: 0, zoom: 1, x: 50, y: 50,
      volume: 100, som: "principal", nota: "",
      arquivo: null, segundo: null, ajuste: ["tela", "arquivo", "grafico", "arte"].includes(c.fonte) ? "conter" : "cobrir" })),
  };
  if (!montagemValida(montagem)) throw new Error("A receita não tem um plano de cenas válido.");
  return montagem;
}

// Nunca copiar a variação inteira. Desfazer não deve restaurar vozes, roteiros,
// o estado de exportação ou edições manuais posteriores à escolha do estilo.
function campos(v) {
  return { template: v.template, nivel: v.nivel, fonte: v.typography.fontFamily,
    cor: v.typography.highlightColor, texto: v.typography.color, id: v.motionStyleId, nome: v.motionStyleName };
}
function camposValidos(c) {
  return !!c && typeof c === "object" && TEMPLATES.some(t => t.id === c.template) &&
    Number.isFinite(c.nivel) && typeof c.fonte === "string" &&
    [c.cor, c.texto, c.id, c.nome].every(s => s === undefined || typeof s === "string");
}
export function historicoValido(h) {
  return !!h && [h.antes, h.depois, h.original].every(camposValidos) &&
    (h.anterior === null || montagemValida(h.anterior));
}
function definir(v, dados) {
  const novo = { ...v, typography: { ...v.typography } };
  novo.template = dados.template;
  novo.nivel = dados.nivel;
  novo.typography.fontFamily = dados.fonte;
  if (dados.texto !== undefined) novo.typography.color = dados.texto;
  if (dados.cor === undefined) delete novo.typography.highlightColor;
  else novo.typography.highlightColor = dados.cor;
  if (dados.id === undefined) delete novo.motionStyleId;
  else novo.motionStyleId = dados.id;
  if (dados.nome === undefined) delete novo.motionStyleName;
  else novo.motionStyleName = dados.nome;
  return novo;
}
// O pacote visual pode acompanhar qualquer roteiro, mesmo sem uma montagem.
function visualDoPacote(receita) {
  if (!receita?.pacote) throw new Error("Escolha um pacote de motion para usar só o visual.");
  return { id: receita.id, nome: receita.nome, cor: receita.cores?.[2] || receita.cores?.[0] || "#ff952e" };
}

export function aplicarVisual(v, receita) {
  const { id, nome, cor } = visualDoPacote(receita);
  return { ...v, motionStyleId: id, motionStyleName: nome, typography: { ...v.typography, highlightColor: cor } };
}

export function aplicarReceita(v, receita, formato) {
  if (!receita) throw new Error("Esta receita não existe na biblioteca.");
  if (v.montagem && !montagemValida(v.montagem)) throw new Error("A montagem existente usa outra versão do estúdio.");
  if (v.montagem?.receitaId === receita.id) throw new Error("Este estilo já está aplicado. Abra o editor para ajustar as cenas.");
  const base = campos(v);
  const destino = { ...base };
  const anterior = historicoValido(v.historicoEstilo) ? v.historicoEstilo : null;
  if (anterior && base.cor === anterior.depois.cor) destino.cor = anterior.original.cor;
  if (anterior && base.texto === anterior.depois.texto) destino.texto = anterior.original.texto;
  if (receita.pacote) {
    Object.assign(destino, visualDoPacote(receita));
  } else {
    destino.template = receita.template;
    destino.nivel = TEMPLATES.find(t => t.id === receita.template).nivel;
    destino.fonte = receita.fonte;
    if (receita.id === "tinta") destino.texto = "#FFE14D";
    destino.id = destino.nome = undefined;
  }
  const novo = definir(v, destino);
  novo.montagem = planoDaReceita(receita, formato);
  novo.historicoEstilo = {
    original: anterior?.original || base,
    antes: base, depois: destino, anterior: v.montagem || null,
  };
  return novo;
}

export function desfazerReceita(v) {
  const h = v.historicoEstilo;
  if (!historicoValido(h) || !montagemValida(v.montagem)) throw new Error("Não há um estilo para desfazer.");
  const atual = campos(v);
  const restaurar = {};
  for (const k of Object.keys(atual)) {
    restaurar[k] = atual[k] === h.depois[k] ? h.antes[k] : atual[k];
  }
  const novo = definir(v, restaurar);
  if (h.anterior) {
    novo.montagem = { ...h.anterior, instancia: randomUUID() };
    novo.historicoEstilo = { original: h.original, antes: h.original, depois: h.antes, anterior: null };
  } else {
    delete novo.montagem;
    delete novo.historicoEstilo;
  }
  return novo;
}

// No chat a pessoa já tem um corte em andamento. Aplicar o estilo
// adapta os efeitos, sem substituir o vídeo ou descartar material local.
export function experimentarEstilo(original, receita) {
  if(!receita)throw new Error("Esta receita não está disponível.");
  const modelo=planoDaReceita(receita,original.formato);
  const cores=(receita.cores || []).filter(c=>/^#[\da-f]{6}$/i.test(c));
  const visual={...visualPadrao,...original.visual};
  if(cores.length>1){
    visual.fundo=cores[0];
    visual.tinta=cores.find(c=>c!==cores[0]) || visual.tinta;
  }
  if(receita.id==="tinta")visual.tinta="#ffe14d";
  const cenas=original.cenas.map((c,i)=>{
    const exemplo=modelo.cenas[Math.min(modelo.cenas.length-1,Math.floor(i*modelo.cenas.length/original.cenas.length))];
    return { ...c, efeito:exemplo.efeito, dica:exemplo.dica };
  });
  return {...modelo,instancia:original.instancia,cenas,visual,trilha:original.trilha,volumeTrilha:original.volumeTrilha};
}

export function editarPlano(atual, alterado) {
  if (!montagemValida(atual) || atual.instancia !== alterado?.instancia) throw new Error("A montagem mudou. Abra o editor de novo.");
  if (!montagemValida(alterado)) throw new Error("Confira as cenas, a duração e o formato da montagem.");
  // Identidade, revisão e instruções vêm sempre do catálogo.
  const { cenas, formato, fps, visual, trilha, volumeTrilha } = structuredClone(alterado);
  return { ...atual, cenas, formato, fps, visual, trilha, volumeTrilha };
}

export function editarCena(v, cenaId, mudancas) {
  const m = v.montagem;
  if (!montagemValida(m)) throw new Error("Aplique primeiro uma receita da biblioteca.");
  const i = m.cenas.findIndex(c => c.id === cenaId);
  if (i < 0) throw new Error("Cena não encontrada. Consulte ver_variacao.");
  const { ordem, ...patch } = mudancas;
  const lista = ["nome", "segundos", "fonte", "efeito", "texto", "campo", "inicio", "zoom", "x", "y", "ajuste",
    "nota", "som", "volume", "legendaX", "legendaY", "legendaInicio", "desenho", "traco"];
  if (!Object.keys(mudancas).length || Object.keys(patch).some(k => !lista.includes(k))) {
    throw new Error("Escolha um campo de cena permitido.");
  }
  if (patch.texto !== undefined) patch.campo = "livre";
  if (patch.desenho !== undefined) {
    if (m.cenas[i].arquivo) throw new Error("Escolha uma cena sem arquivo para desenhar.");
    patch.fonte = "arte";
  }
  if (patch.som === "segundo" && (patch.fonte ?? m.cenas[i].fonte) !== "dupla") {
    throw new Error("O áudio do segundo vídeo só existe na tela dividida.");
  }
  let cenas = m.cenas.map((c, n) => n === i ? { ...c, ...patch } : c);
  if (ordem !== undefined) {
    if (!Number.isInteger(ordem) || ordem < 1 || ordem > cenas.length) throw new Error("Posição de cena inválida.");
    cenas = moverCena(cenas, i, ordem - 1);
  }
  const montagem = editarPlano(m, { ...m, cenas });
  return { ...v, montagem: { ...montagem, instancia: randomUUID() } };
}

export function ajustarMontagem(v, { segundos, formato, adicionarApos, removerCena, visual }) {
  const m = v.montagem;
  if (!montagemValida(m)) throw new Error("Aplique uma receita antes de ajustar as cenas.");
  if (visual !== undefined && (!visual || typeof visual !== "object" || Array.isArray(visual) || !Object.keys(visual).length)) {
    throw new Error("Indique ao menos um controle visual.");
  }
  if ([segundos, formato, adicionarApos, removerCena, visual].every(valor => valor === undefined)) {
    throw new Error("Indique duração, formato ou uma cena para adicionar ou remover.");
  }
  if (adicionarApos !== undefined && removerCena !== undefined) throw new Error("Faça uma operação de cena por vez.");
  const cenas = [...m.cenas];
  if (adicionarApos !== undefined || removerCena !== undefined) {
    const i = cenas.findIndex(c => c.id === (adicionarApos ?? removerCena));
    if (i < 0) throw new Error("Cena não encontrada.");
    if (adicionarApos !== undefined) cenas.splice(i + 1, 0, novaCena());
    else {
      if (cenas.length < 2 || cenas[i].arquivo || cenas[i].segundo) throw new Error("Mantenha a última cena e cenas com arquivos do usuário.");
      cenas.splice(i, 1);
    }
  }
  let plano = { ...m, cenas, formato: formato === undefined ? m.formato : formato };
  if (visual) plano.visual = { ...visualPadrao, ...m.visual, ...visual };
  if (segundos !== undefined) plano = ajustarDuracao(plano, segundos);
  return { ...v, montagem: { ...editarPlano(m, plano), instancia: randomUUID() } };
}
