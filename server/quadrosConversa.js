import { createHash } from "node:crypto";
import { idsDaFolha } from "../interface/src/studio/folhaContato.js";
import { montagemValida, textoCena, temDesenho, temComposicao } from "../interface/src/studio/montagem.js";

// A versão cobre o roteiro e a montagem atuais. Uma simulação de exportação
// ou a edição de outra variação não invalida a escolha.
export function versaoDoVideo(variacao) {
  if (!variacao) return null;
  const { historicoEstilo, historicoConversa, aprovacao, renderProgress, status, outputs, ...conteudo } = variacao;
  return createHash("sha256").update(JSON.stringify(conteudo)).digest("hex").slice(0, 24);
}

const planoDoVideo = v => montagemValida(v.montagem) ? v.montagem : null;
export function ganchoDoVideo(v, plano = planoDoVideo(v)) {
  return plano ? textoCena(plano.cenas[0], v) : v.hookPhrase1;
}

function quadro(v, clipes, versao) {
  const plano = planoDoVideo(v);
  const primeira = plano?.cenas[0];
  const midias = primeira ? [primeira.arquivo, primeira.fonte === "dupla" && primeira.segundo] : [];
  // Imagens e vídeos permanecem no navegador. Não mande nomes, notas,
  // histórico de montagem, dados da conta ou caminhos para a conversa.
  return {
    id: v.id, versao, nome: v.nome.slice(0, 120),
    gancho: ganchoDoVideo(v, plano).slice(0, 350),
    apoio: (plano ? plano.nome : v.hookPhrase2).slice(0, 180),
    formato: plano?.formato ?? "9:16",
    capas: midias.filter(Boolean).map(m => m.id),
    ...(primeira && temComposicao(primeira) && { arteProgramada: true }),
    ...(primeira && temDesenho(primeira) && { desenho: { tipo:primeira.desenho, traco:primeira.traco,
      fundo:plano.visual?.fundo, tinta:plano.visual?.tinta } }),
    ilustracao: !plano ? ilustracaoDoClipe(clipes, v.clipId) : "",
  };
}

function ilustracaoDoClipe(clipes, id) {
  const cena = clipes.find(c => c.id === id)?.cena;
  return typeof cena === "string" && /^[a-z_]{1,60}$/.test(cena) ? cena : "";
}

// Uma única projeção por ID, inclusive quando o mesmo vídeo aparece em
// várias respostas. O fluxo envia apenas o que mudou, sem outro pedido HTTP.
export function atualizarQuadros(ads, mensagens, anteriores) {
  const ids = new Set(mensagens.flatMap(idsDaFolha));
  const atuais = {}, diferenca = {};
  for (const id of ids) {
    const v = ads.variations.get(id);
    if (!v) continue;
    const versao = versaoDoVideo(v);
    atuais[id] = anteriores[id]?.versao === versao ? anteriores[id] : quadro(v, ads.clipLibrary, versao);
    if (atuais[id] !== anteriores[id]) diferenca[id] = atuais[id];
  }
  for (const id of Object.keys(anteriores)) if (!atuais[id]) diferenca[id] = null;
  return { atuais, diferenca };
}
