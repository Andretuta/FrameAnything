// Prova de visão real, independente das dicas de geometria da revisão visual.
// Uma palavra sorteada vira legenda de uma cena sintética e existe SOMENTE nos
// pixels: nunca entra em instrução, argumento, arquivo ou saída deste teste.
//
//   node scripts/qa-visao-cega.mjs
//     Sem GPU e sem envio: valida o material e ensaia o caminho com um adaptador simulado.
//   node scripts/qa-visao-cega.mjs --real --ia=ID --modelo=ID [--esforco=NIVEL] [--limite=SEGUNDOS]
//     Captura 2 quadros na GPU e gasta cota da assinatura ativa dessa IA.
//
// Não aceita caminho, projeto ou imagem de fora: a cena é fixa e montada aqui.
// Saída: uma linha JSON curta (id, latência, êxito, código). Nunca a resposta,
// a imagem, a palavra ou o comando.
import { randomInt, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { criarIa } from "../server/ia/index.js";
import { entradaVisual, tarefa } from "../server/ia/revisaoVisual.js";
import { programas } from "../server/ia/perfis.js";
import { capturarQuadros, jpegValido, validarCaptura } from "../server/motores/capturaVisual.js";
import { preparar } from "../server/motores/plano.js";
import { abrirVideo } from "../server/revisaoVideo.js";
import { novaCena } from "../interface/src/studio/revisao.js";

class Parada extends Error {
  constructor(codigo) { super(codigo); this.codigo = codigo; }
}
const parar = codigo => { throw new Parada(codigo); };

function lerOpcoes(argv) {
  const o = { real: false, ia: "", modelo: "", esforco: "", limite: "300" };
  const vistas = new Set();
  for (const arg of argv) {
    const [, chave, valor] = /^--(real|ia|modelo|esforco|limite)(?:=(.*))?$/s.exec(arg) ?? [];
    if (!chave || vistas.has(chave) || (chave === "real") !== (valor === undefined)) parar("ARGS");
    vistas.add(chave);
    o[chave] = chave === "real" ? true : valor;
  }
  // Conta real só com escolha explícita; nada de modelo automático ou perfil alternativo.
  if (o.real ? !(vistas.has("ia") && vistas.has("modelo")) : vistas.size > (vistas.has("limite") ? 1 : 0)) parar("ARGS");
  if (o.real && (!Object.hasOwn(programas, o.ia) || !/^[a-z0-9][a-z0-9._:/-]{0,79}$/i.test(o.modelo) ||
      !/^[a-z]{0,12}$/.test(o.esforco))) parar("ARGS");
  if (!/^\d{2,3}$/.test(o.limite) || o.limite < 30 || o.limite > 900) parar("ARGS");
  return o;
}

// Pseudopalavra pronunciável (59.319 combinações), sem letras que se confundem
// com algarismos. Não é dado de ninguém e não dá para deduzir dos controles.
function sortear() {
  const c = "BDFGKLMNPRTVZ", v = "AEU";
  let p = "";
  for (let i = 0; i < 3; i++) p += c[randomInt(c.length)] + v[randomInt(v.length)];
  return p;
}

// A montagem do projeto de teste, com uma única cena controlada: um disco e a legenda.
function material(palavra) {
  const base = JSON.parse(readFileSync(new URL("./amostra-iris-50.json", import.meta.url), "utf8"));
  const programa = { v: 1, formas: [{ tipo: "disco", cor: "#3b82f6", raio: 80,
    chaves: [{ t: 0, x: 0, y: -300, graus: 0, escala: 1, alpha: 1 }] }] };
  const cena = novaCena({ id: "qa", nome: "QA", fonte: "arte", segundos: 2, texto: palavra,
    composicao: programa, legendaInicio: 0, legendaX: 50, legendaY: 50 });
  const montagem = { ...base, nome: "QA", cenas: [cena], visual: { ...base.visual, legenda: "caixa", escala: 120 } };
  // Mesmo caminho do estúdio (projetar): rascunho isolado, sem campanha nem biblioteca.
  const isolado = { clipLibrary: [], proofRecordings: [] };
  const { roteiro } = abrirVideo(isolado, "novo");
  const { ficha, video, plano } = preparar({ ...isolado,
    variations: new Map([["novo", { ...roteiro, montagem, nome: "QA" }]]) }, "novo");
  if (ficha.bloqueios.length || ficha.arquivos.length || !video) parar("MATERIAL");
  const frames = [Math.floor(plano.quadros * .5), Math.floor(plano.quadros * .85)];
  validarCaptura(video, frames);
  return { video, frames, programa, inicio: 0, fim: plano.quadros - 1 };
}

// Mantenha o papel de revisão e a referência ao quadro exigidos por tarefa.
const pedido = "Check caption readability. In parecer, cite the frame number and transcribe the short " +
  "caption exactly as visible, letter by letter, as evidence for your assessment. " +
  "Keep the caption as a single word. Omit ajuste if there is no visible defect.";
const letras = s => s.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase();

// A entrada real do estúdio, mais o pedido de transcrição. Falha se a palavra
// aparecer em qualquer texto que acompanha as imagens.
function montarEntrada(m, fotos, palavra, selecao) {
  const quadros = m.frames.map((quadro, i) => ({ quadro, imagem: "data:image/jpeg;base64," + fotos[i] }));
  const dados = JSON.parse(entradaVisual({ quadros, inicio: m.inicio, fim: m.fim, programa: m.programa, idioma: "en" }));
  const { content } = dados.message;
  content.splice(1, 0, { type: "text", text: pedido });
  const textos = content.filter(c => c.type === "text").map(c => c.text).join("\n") + JSON.stringify(selecao) + tarefa;
  if (letras(textos).includes(palavra) || content.filter(c => c.type === "image").length !== new Set(fotos).size) parar("VAZAMENTO"); // quadros iguais viram uma imagem
  return JSON.stringify(dados) + "\n";
}

function conferir(texto, palavra) {
  let r;
  try { r = JSON.parse(String(texto).trim().replace(/^`{3}(?:json)?\s*([\s\S]*?)\s*`{3}$/i, "$1")); }
  catch { parar("RESPOSTA"); }
  if (!r || typeof r.parecer !== "string") parar("RESPOSTA");
  return { viu: letras(r.parecer).split(/[^A-Z]+/).includes(palavra), semAjuste: !Object.hasOwn(r, "ajuste") };
}

// Menor JPEG que passa em jpegValido: só para o ensaio sem GPU.
const jpegDeEnsaio = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0xff, 0xd9]).toString("base64");
const simulado = responder => ({ claude: {
  versao: async () => "0.0.0",
  estado: async () => ({ instalada: true, versao: "0.0.0", logada: true, metodo: "assinatura" }),
  modelos: async () => [{ id: "opus", nome: "Opus 5.5", esforcos: ["medium"], revisaoVisual: true }],
  revisar: async ({ entrada }) => responder(entrada),
} });

async function ensaio(o, sinal, palavra) {
  const selecao = o.real ? { ia: o.ia, modelo: o.modelo, esforco: o.esforco } : { ia: "claude", modelo: "opus", esforco: "medium" };
  const m = material(palavra);
  let recebida;
  const ia = criarIa(o.real ? {} : { adaptadores: simulado(e => {
    recebida = e;
    return JSON.stringify({ parecer: palavra.toLowerCase() });
  }) });
  try {
    // Só assinatura ativa e modelo com visão; a própria IA do estúdio decide.
    if (!await ia.modeloVisual(selecao, sinal)) parar("SEM_VISAO");
    let fotos = m.frames.map(() => jpegDeEnsaio), capturaMs = 0;
    if (o.real) {
      const t = performance.now();
      fotos = await capturarQuadros({ video: m.video, frames: m.frames, sinal }).catch(() => parar("CAPTURA"));
      capturaMs = Math.round(performance.now() - t);
    }
    if (fotos.length !== m.frames.length || !fotos.every(jpegValido)) parar("CAPTURA");
    const entrada = montarEntrada(m, fotos, palavra, selecao);
    const t = performance.now();
    const texto = await ia.revisarVisual(selecao, entrada, sinal).catch(() => parar("CONECTOR"));
    const latenciaMs = Math.round(performance.now() - t);
    const r = conferir(texto, palavra);
    if (!o.real) {
      // Autoverificação do ensaio: o adaptador recebeu a mesma entrada e um palpite errado é recusado.
      const outra = (palavra[0] === "B" ? "D" : "B") + palavra.slice(1);
      if (recebida !== entrada || !r.viu || conferir(JSON.stringify({ parecer: outra + " x" + palavra + "x" }), palavra).viu)
        parar("ENSAIO");
    }
    return { quadros: m.frames.length, capturaMs, latenciaMs, semAjuste: r.semAjuste, codigo: r.viu ? "OK" : "NAO_RECONHECIDA" };
  } finally { ia.fechar(); }
}

const id = randomUUID().slice(0, 8);
const controle = new AbortController();
let motivo, relogio, o = {};
const interromper = codigo => { motivo ??= codigo; controle.abort(); };
process.once("SIGINT", () => interromper("PARADA"));
process.once("SIGTERM", () => interromper("PARADA"));
let saida;
try {
  o = lerOpcoes(process.argv.slice(2));
  relogio = setTimeout(() => interromper("TEMPO"), o.limite * 1000);
  // Uma etapa que ignore o sinal não segura o teste além do limite.
  const corte = new Promise((_, falhar) => controle.signal.addEventListener("abort", () => falhar(new Parada(motivo)), { once: true }));
  saida = await Promise.race([ensaio(o, controle.signal, sortear()), corte]);
} catch (e) {
  // Mensagens de erro podem trazer caminhos ou saída de programa: só o código sai daqui.
  saida = { codigo: motivo ?? (e instanceof Parada ? e.codigo : "FALHA") };
}
clearTimeout(relogio);
controle.abort();
console.log(JSON.stringify({ id, modo: o.real ? "real" : "simulado",
  ...(o.real && { ia: o.ia, modelo: o.modelo }), ...saida, exito: saida.codigo === "OK" }));
process.exit(saida.codigo === "OK" ? 0 : 1);
