import Ajv from "ajv";
import { DESENHOS, FORMATOS, MAX_CENAS, montagemValida, visualPadrao } from "../interface/src/studio/montagem.js";
import { criarPrevia2D } from "./revisaoVideo.js";

// Contrato do pedido criativo. Objetos fechados: o modelo não escolhe ids,
// arquivos, endereços nem créditos; só descreve direção e cenas de arte nativa.
const texto = n => ({ type: "string", minLength: 1, maxLength: n, pattern: "\\S" });
const fechado = (properties, required = Object.keys(properties)) =>
  ({ type: "object", properties, required, additionalProperties: false });
const segundos = (min, max) => ({ type: "number", minimum: min, maximum: max, multipleOf: 0.01 });
const intencoes = ["arte", "texto", "mídia", "voz", "música"];

export const schemaDirecao = fechado({
  nome: texto(180),
  segundos: segundos(0.5, MAX_CENAS * 180),
  formatos: { type: "array", items: { enum: Object.keys(FORMATOS) }, minItems: 1, maxItems: 3, uniqueItems: true },
  fps: { enum: [24, 30, 60] },
  direcao: fechado({
    conceito: texto(240), publico: texto(240), arte: texto(240), tipografia: texto(240),
    camera: texto(240), ritmo: texto(240), audio: texto(240),
    paleta: { type: "array", items: { type: "string", pattern: "^#[0-9a-fA-F]{6}$" }, minItems: 1, maxItems: 5 },
    recursos: { type: "array", items: { enum: intencoes }, minItems: 1, maxItems: 8 },
    hipoteses: { type: "array", items: texto(160), maxItems: 5 },
    creditos: { const: 0 },
  }),
  cenas: { type: "array", minItems: 1, maxItems: MAX_CENAS, items: fechado({
    desenho: { enum: Object.keys(DESENHOS) },
    segundos: segundos(0.5, 180),
    texto: { type: "string", maxLength: 350 },
    nota: { type: "string", maxLength: 500 },
  }, ["desenho", "segundos", "texto"]) },
});

// Uma indicação monocromática ainda precisa distinguir figura e fundo.
function tintaDaPaleta(paleta) {
  const fundo = paleta[0], tinta = paleta.at(-1);
  if (fundo.toLowerCase() !== tinta.toLowerCase()) return tinta;
  const [r,g,b] = fundo.slice(1).match(/../g).map(hex => Number.parseInt(hex, 16));
  return (299 * r + 587 * g + 114 * b) / 1000 > 128 ? "#000000" : "#FFFFFF";
}

const conferir = new Ajv({ ownProperties: true, multipleOfPrecision: 8 }).compile(schemaDirecao);
const centesimos = lista => lista.reduce((s, c) => s + Math.round(c.segundos * 100), 0);

export const temEndereco = s => typeof s === "string" && /(?:\b(?:https?|file|ftp):\/\/|\b[A-Za-z]:[\\/]|\\\\[^\\\s]+\\|(?:^|\s)\/(?:home|Users|tmp)\/)/i.test(s);

// Compila o pedido em uma entrada de edição privada. Nada é gravado na
// campanha e nenhuma duração, formato ou fps é corrigido em silêncio.
export function criarDirecao(ads, pedido) {
  if (!conferir(pedido)) {
    const campo = conferir.errors[0].instancePath.slice(1).replaceAll("/", ".") || "pedido";
    throw new Error("Confira o campo " + campo + " e os limites do pedido.");
  }
  if (centesimos(pedido.cenas) !== Math.round(pedido.segundos * 100)) {
    throw new Error("A soma das cenas precisa ser igual à duração pedida.");
  }
  const { formatos, fps, direcao: { paleta } } = pedido;
  const textos = [pedido.nome, ...Object.values(pedido.direcao).flat(), ...pedido.cenas.flatMap(c => [c.texto, c.nota])];
  if (textos.some(temEndereco))
    throw new Error("Descreva a cena sem endereços ou caminhos de arquivos.");
  const previa = criarPrevia2D(ads, {
    nome: "Produção", formato: formatos[0],
    // criarPrevia2D só aceita os campos de desenho. As notas voltam depois.
    cenas: pedido.cenas.map(({ desenho, segundos, texto }) => ({ desenho, segundos, texto })),
  });
  const plano = { ...previa.plano, fps,
    visual: { ...visualPadrao, ...previa.plano.visual, tinta: tintaDaPaleta(paleta), fundo: paleta[0] },
    cenas: previa.plano.cenas.map((c, i) => ({ ...c, nota: pedido.cenas[i].nota ?? "" })) };
  if (!montagemValida(plano)) throw new Error("Confira as cenas, a duração e o formato do pedido.");
  return { entrada: { ...previa, nome: pedido.nome.trim(), plano },
    direcao: structuredClone(pedido.direcao), formatos: [...formatos] };
}
