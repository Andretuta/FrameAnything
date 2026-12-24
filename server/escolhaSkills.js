import { ID } from "./skillsVideo.js";

// Escolha de referências feita pela IA conectada. Só dados públicos circulam: nome, versão e licença
// vêm da biblioteca; a IA informa apenas o uso previsto, que precisa ser uma frase curta e simples.
export const MAX_ESCOLHAS = 3;
const proibido = [
  /[<>\\]|&[#\w]+;/, // HTML e caminhos do Windows
  // Admitir pares como 2D/3D e e/ou, sem caminhos absolutos, subpastas ou extensões.
  /(?:^|[^\p{L}\p{N}])\/|\/(?![\p{L}\p{N}])|[./][^\s/]+\/|\/[^\s/]+\.[\p{L}\p{N}]/u,
  /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u, // quebras de linha e controles
  /\bwww\.|\b(?:https?|ftp|file|data|javascript|mailto):/i, // links
  /\b(?:sk|pk|ghp|gho|xox[abp])[-_][\w-]{8,}|[\w+=-]{24,}/i, // chaves e sequências sem espaço
  /\b(?:api[ _-]?key|senha|password|secret|segredo|token|bearer|authorization)\s*[:=]/i,
];
const normalizar = s => s.normalize("NFKC").replace(/\s+/g, " ").toLowerCase();

// Uma frase de 40 caracteres igual à ficha é cópia do conteúdo, não um uso.
function copiaDaFicha(uso, ficha) {
  const u = normalizar(uso), f = normalizar(ficha);
  for (let i = 0; i + 40 <= u.length; i++) if (f.includes(u.slice(i, i + 40))) return true;
  return false;
}
export function usoValido(uso, ficha = "") {
  return typeof uso === "string" && uso === uso.trim() && uso.length >= 1 && uso.length <= 160 &&
    !proibido.some(p => p.test(uso)) && !copiaDaFicha(uso, ficha);
}

const nomeOk = /^[\p{L}\p{N}._ -]{1,100}$/u, licencaOk = /^[\p{L}\p{N}._+()/ -]{1,100}$/u, revisaoOk = /^[\w.-]{1,100}$/;
// Lê os recibos guardados. Qualquer desvio descarta a lista inteira: ela só é exibida, nunca reaproveitada.
export function lerReferencias(lista) {
  if (!Array.isArray(lista) || !lista.length || lista.length > MAX_ESCOLHAS) return null;
  const ids = new Set();
  for (const r of lista) {
    if (!r || typeof r !== "object" || Object.keys(r).sort().join() !== "id,licenca,nome,revisao,uso" ||
        ![r.id, r.nome, r.licenca, r.revisao].every(s => typeof s === "string") || !ID.test(r.id) || ids.has(r.id) ||
        !nomeOk.test(r.nome) || !licencaOk.test(r.licenca) || !revisaoOk.test(r.revisao) || !usoValido(r.uso)) return null;
    ids.add(r.id);
  }
  return lista.map(({ id, nome, revisao, licenca, uso }) => ({ id, nome, revisao, licenca, uso }));
}
