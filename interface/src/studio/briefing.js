// O cartão só existe depois de uma chamada válida da IA no último turno concluído.
export function decisaoPendente(mensagem) {
  if (mensagem?.quem !== "ia" || mensagem.cancelado || mensagem.desfeito || mensagem.erro) return;
  return mensagem.atividades?.find(a => a.ok && a.escolha && !a.encerrada);
}

// O estúdio envia texto ao provedor. O arquivo e seu caminho local nunca vão para o servidor.
export function comAnexos(pedido, anexos, idioma = "pt-BR") {
  return [pedido.trim(), ...anexos.map(({ nome, texto }) =>
    (idioma === "en" ? "Text reference (“" : "Referência de texto (“") + nome + "”)\n" + texto.trim())].filter(Boolean).join("\n\n");
}
