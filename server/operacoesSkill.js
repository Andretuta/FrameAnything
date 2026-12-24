import { montagemValida } from "../interface/src/studio/montagem.js";
import { movimentosCinetic } from "../interface/src/studio/movimentosCinetic.js";
import { createHash } from "node:crypto";
import { revisaoCinetic } from "./cinetic.js";
import { ID } from "./skillsVideo.js";

export const nomeSeguro = s => String(s).normalize("NFKC").replace(/[^\p{L}\p{N}._ -]+/gu, " ").trim().slice(0, 100);
export const licencaSegura = s => String(s).normalize("NFKC").replace(/[^\p{L}\p{N}._+()/ -]+/gu, " ").trim().slice(0, 100);
export const liberada = item => item?.status === "livre" || item?.status === "propria";

export function operacoesDaSkill(item) {
  return item?.integrado === true && item.id === "cinetic-studio" && item.status === "livre"
    && item.origem === "Leonxlnx/cinetic" && item.licenca === "MIT" && item.revisao === revisaoCinetic
    ? ["efeito"] : [];
}

// A biblioteca já verifica integridade e devolve texto saneado. Nunca transportar
// esse texto, arquivos ou scripts com os vínculos da conversa.
export function vincularSkills(repo, ids) {
  if (!Array.isArray(ids) || ids.length > 3 || new Set(ids).size !== ids.length
      || [...ids].some(id => typeof id !== "string" || !ID.test(id)))
    throw new Error("Escolha até três skills diferentes da biblioteca.");
  return ids.map(id => vinculoDaFicha(repo?.detalhes(id), id));
}

// A revisão é da ficha que o modelo recebeu, mesmo se a biblioteca mudar
// logo após essa leitura. A seleção confere a ficha atual separadamente.
export function vinculoDaFicha(item, id) {
  if (!liberada(item) || item.id !== id ||
      [item.texto, item.nome, item.licenca, item.origem].some(s => typeof s !== "string" || !s.trim()))
    throw new Error("Skill indisponível para o chat. Confira a biblioteca.");
  const nome = nomeSeguro(item.nome);
  const licenca = licencaSegura(item.licenca);
  if (!nome || !licenca) throw new Error("Nome ou licença da skill inválidos.");
  const operacoes = operacoesDaSkill(item);
  const revisao = operacoes.length
    ? revisaoCinetic
    : createHash("sha256").update(JSON.stringify([item.texto, item.origem, item.licenca, item.status])).digest("hex");
  return { id, nome, licenca, revisao, operacoes };
}

// Os movimentos novos do catálogo não recebem permissão por acidente.
export const efeitosPermitidos = Object.freeze(["foco","abertura","bandas","mascara","contato"]);
const efeitoNativo = new Set(movimentosCinetic.map(m => m.id).filter(id => efeitosPermitidos.includes(id)));
const campos = ["skill", "operacao", "cenaId", "efeito"];

export function descreverOperacao(vinculo, pedido) {
  if (!pedido || Object.getPrototypeOf(pedido) !== Object.prototype
      || Object.keys(pedido).length !== campos.length
      || !campos.every(k => Object.hasOwn(pedido, k) && typeof pedido[k] === "string")
      || !/^[\w-]{1,40}$/.test(pedido.cenaId)
      || pedido.skill !== "cinetic-studio" || pedido.operacao !== "efeito"
      || !efeitoNativo.has(pedido.efeito)
      || vinculo?.id !== pedido.skill || vinculo.revisao !== revisaoCinetic
      || vinculo.licenca !== "MIT" || !Array.isArray(vinculo.operacoes)
      || vinculo.operacoes.length !== 1 || vinculo.operacoes[0] !== pedido.operacao)
    throw new Error("Confira a skill, a cena e o efeito permitido.");
  const { operacao, cenaId, efeito } = pedido;
  return { skillId: vinculo.id, revisao: vinculo.revisao, operacao, cenaId, efeito, licenca: vinculo.licenca };
}

export function aplicarOperacao(plano, vinculo, pedido) {
  const { cenaId, efeito } = descreverOperacao(vinculo, pedido);
  if (!montagemValida(plano)) throw new Error("Montagem indisponível.");
  const candidato = structuredClone(plano);
  const alvo = candidato.cenas.find(c => c.id === cenaId);
  if (!alvo) throw new Error("Cena não encontrada.");
  alvo.efeito = efeito;
  if (!montagemValida(candidato)) throw new Error("Não foi possível aplicar o efeito nesta cena.");
  return candidato;
}
