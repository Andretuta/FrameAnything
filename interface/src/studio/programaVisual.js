// Vocabulário fechado compartilhado pelo servidor, pelo editor e pelo Cinetic.
// O leitor pequeno usa os mesmos limites do schema sem importar Ajv na prévia.
import { cena3dValida, escolhaValida } from "./cena3d.js";

const intervalo = (minimum, maximum, type = "number") => ({ type, minimum, maximum });
const lista = (items, minItems, maxItems) => ({ type: "array", items, minItems, maxItems });
const objeto = properties => ({
  type: "object", properties, required: Object.keys(properties), additionalProperties: false,
});
const chave = objeto({
  t: intervalo(0, 1000, "integer"), x: intervalo(-1000, 1000), y: intervalo(-1000, 1000),
  graus: intervalo(-3600, 3600), escala: intervalo(.01, 4), alpha: intervalo(0, 1),
});
const ponto = lista(intervalo(-500, 500), 2, 2);
const raio = intervalo(1, 500);
const dimensoes = {
  disco: { raio },
  anel: { raio, espessura: intervalo(1, 100) },
  retangulo: { largura: intervalo(1, 1000), altura: intervalo(1, 1000) },
  poligono: { pontos: lista(ponto, 3, 16) },
};
const hexadecimal = /^#[a-fA-F0-9]{6}$/;
const formas = new Map(Object.entries(dimensoes).map(([nome, campos]) => [nome, objeto({
  tipo: { const: nome }, cor: { type: "string", pattern: hexadecimal.source },
  chaves: lista(chave, 1, 16), ...campos,
})]));

// Formas: tempo de desenho por quadro (medido). Bytes da arte: memória do editor e a
// leitura da montagem pela IA. 3D: o mesmo teto do leitor em cena3d.py.
export const MAX_FORMAS = 96;
export const MAX_ARTE_BYTES = 98_304;
export const MAX_CENA3D_BYTES = 16_384;

export const schemaPrograma = objeto({
  v: { const: 1 }, formas: lista({ oneOf: [...formas.values()] }, 1, MAX_FORMAS),
});

const bytes = new TextEncoder();
export const tamanhoPrograma = p => bytes.encode(JSON.stringify(p)).length;

function proprio(valor, esquema) {
  if (!valor || typeof valor !== "object") return false;
  const base = Object.getPrototypeOf(valor);
  return (base === Object.prototype || base === null)
    && Object.keys(valor).length === esquema.required.length
    && esquema.required.every(k => Object.hasOwn(valor, k));
}

function sequencia(valores, { minItems, maxItems }, valido) {
  if (!Array.isArray(valores) || valores.length < minItems || valores.length > maxItems) return false;
  for (let i = 0; i < valores.length; i++)
    if (!Object.hasOwn(valores, i) || !valido(valores[i], i)) return false;
  return true;
}

const dentro = (valor, { minimum, maximum }) => Number.isFinite(valor) && valor >= minimum && valor <= maximum;
function formaValida(f) {
  const esquema = formas.get(f?.tipo);
  if (!esquema || !proprio(f, esquema) || typeof f.cor !== "string" || !hexadecimal.test(f.cor)) return false;
  const campos = esquema.properties;
  if (!sequencia(f.chaves, campos.chaves, (k, i) =>
    proprio(k, chave) && Number.isInteger(k.t) && (i === 0 ? k.t === 0 : k.t > f.chaves[i - 1].t)
      && chave.required.every(nome => dentro(k[nome], chave.properties[nome])))) return false;
  if (f.tipo === "poligono")
    return sequencia(f.pontos, campos.pontos, par => sequencia(par, ponto, n => dentro(n, ponto.items)));
  return Object.keys(dimensoes[f.tipo]).every(nome => dentro(f[nome], campos[nome]));
}

export function programaValido(p) {
  // Rejeitar estrutura e quantidades antes de serializar o pequeno programa limitado.
  if (p?.v === 2) {
    return proprio(p, { required:["v","cena3d","escolha"] }) && escolhaValida(p.escolha) &&
      p.escolha.motor === "raea" && cena3dValida(p.cena3d) && tamanhoPrograma(p) <= MAX_CENA3D_BYTES;
  }
  if (p?.v !== 1) return false;
  const comEscolha = Object.hasOwn(p,"escolha");
  return proprio(p, comEscolha ? { required:["v","formas","escolha"] } : schemaPrograma)
    && (!comEscolha || escolhaValida(p.escolha))
    && sequencia(p.formas, schemaPrograma.properties.formas, formaValida)
    && tamanhoPrograma(p) <= MAX_ARTE_BYTES;
}

export function tempoDoPrograma(frame, inicio, fimExclusivo) {
  if (![frame, inicio, fimExclusivo].every(Number.isSafeInteger)
      || inicio < 0 || frame < inicio || frame >= fimExclusivo)
    throw new RangeError("Quadro fora da cena.");
  const ultimo = fimExclusivo - inicio - 1;
  return ultimo === 0 ? 0 : 1000 * (frame - inicio) / ultimo;
}

function interpolar(chaves, t) {
  const i = chaves.findIndex(k => k.t > t);
  const a = i < 0 ? chaves.at(-1) : chaves[i - 1];
  const b = i < 0 ? a : chaves[i];
  const u = a === b ? 0 : (t - a.t) / (b.t - a.t);
  const valor = campo => a[campo] + (b[campo] - a[campo]) * u;
  return { x: valor("x"), y: valor("y"), graus: valor("graus"), escala: valor("escala"), alpha: valor("alpha") };
}

export function avaliarPrograma(p, t) {
  if (!Number.isFinite(t) || t < 0 || t > 1000) throw new RangeError("Tempo fora da cena.");
  if (!programaValido(p) || p.v !== 1) throw new TypeError("Programa visual inválido.");
  return p.formas.map(({ chaves, ...forma }) => ({ ...forma, transformacao: interpolar(chaves, t) }));
}

// Diagnóstico para a IA após validar um programa. Entradas e saídas do
// quadro podem ser intencionais. Nunca ajuste a arte por conta própria.
const BORDA = 500 + 1e-6; // A mesma tolerância para todas as formas.
function naBorda(f, { x, y, graus, escala, alpha }) {
  if (!alpha) return false;
  if (f.tipo === "anel" || f.tipo === "disco") {
    const raio = (f.raio + (f.espessura ?? 0) / 2) * escala;
    return Math.max(Math.abs(x), Math.abs(y)) + raio > BORDA;
  }
  const angulo = graus * Math.PI / 180;
  const c = Math.cos(angulo) * escala, s = Math.sin(angulo) * escala;
  if (f.tipo === "retangulo") {
    const w = f.largura / 2, h = f.altura / 2;
    return Math.abs(x) + Math.abs(w*c) + Math.abs(h*s) > BORDA ||
      Math.abs(y) + Math.abs(w*s) + Math.abs(h*c) > BORDA;
  }
  return f.pontos.some(([u,v]) => Math.abs(x + u*c - v*s) > BORDA || Math.abs(y + u*s + v*c) > BORDA);
}

export function formasComRecorte(programa) {
  // Conferir as chaves e também o meio de movimentos, onde uma rotação
  // pode cortar um canto que cabe nas duas pontas. É um aviso por amostragem.
  if (programa.v === 2) return [];
  const indices = [];
  programa.formas.forEach((f, i) => {
    if (f.chaves.some(k => naBorda(f,k))) { indices.push(i+1); return; }
    for (let t=0; t<=1000; t+=25) {
      if (naBorda(f,interpolar(f.chaves,t))) { indices.push(i+1); break; }
    }
  });
  return indices;
}
