import { ErroIa } from "./rodar.js";

// Conectores sem MCP só podem propor este cartão declarativo. Não há despacho por nome.
const prefixo = "[[ESTUDIO_BRIEFING]]";
export const protocoloBriefing = [
  "Nesta conta de texto, para exibir uma escolha ou solicitar_briefing responda exclusivamente com " + prefixo +
    ' seguido de um objeto JSON no formato {"titulo":"resumo do pedido","perguntas":[{"pergunta":"…","opcoes":["…","…"],"multipla":false}]}.',
  "Substitua os exemplos por 1 a 6 perguntas específicas (até 200 caracteres cada). Título opcional de até 80. " +
    "Omita opcoes para texto livre ou use 2 a 5 opções únicas de até 100 caracteres. Use multipla somente se puder combinar opções.",
  "Sem bloco de código nem ações. Em todas as outras respostas escreva texto normal, sem marcador.",
].join(" ");

export function canalBriefing(aoEvento, aoBriefing) {
  let inicio = "", normal = false, cartao = false;
  function receber(evento) {
    if (evento.tipo !== "texto" || normal) return aoEvento(evento);
    if (cartao) return;
    // Retém apenas o início necessário para reconhecer o marcador entre fragmentos.
    inicio += evento.delta;
    const teste = inicio.trimStart();
    if (teste.startsWith(prefixo)) { cartao = true; inicio = ""; return; }
    if (prefixo.startsWith(teste) && inicio.length <= 128) return;
    normal = true;
    aoEvento({ tipo: "texto", delta: inicio });
    inicio = "";
  }

  async function concluir(resultado) {
    const texto = resultado.texto?.trim() || "";
    if (!texto.startsWith(prefixo) || normal) return resultado;
    let dados;
    try {
      if (texto.length > 16000) throw new RangeError();
      dados = JSON.parse(texto.slice(prefixo.length));
    } catch {
      throw new ErroIa("outro", "A IA enviou um briefing em formato inválido. Peça que refaça as perguntas.");
    }
    const r = await aoBriefing(dados);
    if (!r.ok) throw new ErroIa("outro", "O estúdio não conseguiu abrir esse briefing. Peça uma nova lista de perguntas.");
    return { ...resultado, texto: "" };
  }
  return { receber, concluir };
}
