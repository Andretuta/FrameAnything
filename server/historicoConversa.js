import { readFileSync } from "node:fs";
import { join } from "node:path";
import { conversaValida, criarSalvador, idDeConversa, mensagensValidas, tamanhoPagina } from "./persistencia.js";

export const totalAnterior = arquivo => arquivo.paginas * tamanhoPagina + arquivo.avulsas.length;

export function tituloDoPedido(texto) {
  const linha = texto?.split(/\r?\n/).find(s => s.trim())?.replace(/\s+/g, " ").trim();
  return Array.from(linha || "Conversa sem título").slice(0, 90).join("");
}

export function resumoPublico({ id, titulo, quando, fixada }) {
  return { id, titulo, quando, fixada: !!fixada };
}

// O índice viaja junto com a conversa ativa em estudio.json. O conteúdo das
// demais só é lido ao abrir, sem reescrever todo o acervo a cada alteração.
// As sessões ficam no índice para que sair de uma conta invalide todas de uma vez.
export function criarArquivoConversas(pasta) {
  function caminho(id) {
    if (!idDeConversa(id)) throw new Error("Identificador de conversa inválido.");
    return join(pasta, "conversas", id + ".json");
  }
  function guardar({ id, titulo, fixada, sessoes, ...conteudo }) {
    const indice = { id, titulo: titulo || "Rascunho", fixada,
      quando: conteudo.mensagens.at(-1)?.quando || new Date().toISOString(), sessoes };
    if (!pasta) return { ...indice, conteudo };
    const ficha = { formato: 1, id, ...conteudo };
    criarSalvador(caminho(id), () => ficha).agora();
    return indice;
  }
  function abrir({ id, titulo, fixada, sessoes, conteudo }) {
    if (!conteudo) {
      const ficha = JSON.parse(readFileSync(caminho(id), "utf8"));
      if (ficha.formato !== 1 || ficha.id !== id) throw new Error("Arquivo de conversa incorreto.");
      conteudo = ficha;
    }
    const conversa = { ...conteudo, id, titulo, fixada, sessoes };
    if (!conversaValida(conversa)) throw new Error("Conversa incompleta.");
    return conversa;
  }
  // O chat abre as 200 mensagens recentes. A cada 100 mensagens que deixam
  // essa janela, grave um bloco para consulta sem reenviá-lo à IA.
  function acrescentar(id, arquivo, excedente) {
    if (!excedente.length) return arquivo;
    const avulsas = arquivo.avulsas.concat(excedente);
    if (avulsas.length < tamanhoPagina) return { ...arquivo, avulsas };
    const bloco = avulsas.splice(0, tamanhoPagina);
    const proximo = { paginas: arquivo.paginas + 1, avulsas };
    if (pasta && !arquivo.blocos) {
      criarSalvador(caminho(id) + "." + arquivo.paginas, () => bloco).agora();
    } else proximo.blocos = [...(arquivo.blocos ?? []), bloco];
    return proximo;
  }
  function consultar(id, arquivo, antes) {
    const pagina = Math.floor((antes - 1) / tamanhoPagina);
    const inicio = pagina * tamanhoPagina;
    if (pagina === arquivo.paginas) return { antes: inicio, mensagens: arquivo.avulsas.slice(0, antes - inicio) };
    const bloco = arquivo.blocos?.[pagina] ?? JSON.parse(readFileSync(caminho(id) + "." + pagina, "utf8"));
    if (!mensagensValidas(bloco) || bloco.length !== tamanhoPagina) throw new Error("Página de mensagens inválida.");
    return { antes: inicio, mensagens: bloco.slice(0, antes - inicio) };
  }
  return { guardar, abrir, acrescentar, consultar };
}
