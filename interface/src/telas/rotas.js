// Os nomes de destino são compartilhados com a ferramenta abrir_tela.
export const destinos = {
  conversa: ["/", "/chat"],
  campanhas: ["/campanhas"],
  editor: ["/ads/editor", "/ads/editor/:id", "/editor", "/editor/:id"],
  estilos: ["/estilos"], vozes: ["/vozes"], oraculo: ["/oraculo"],
  aprendeu: ["/aprendeu"], higgsfield: ["/ads/higgsfield", "/higgsfield"],
  ias: ["/configuracoes", "/ads/conexoes", "/conexoes", "/configuracoes/instrucoes", "/configuracoes/aplicativo", "/configuracoes/motores"],
  ajustes: ["/ajustes", "/fila"],
};
export const PADROES = Object.values(destinos).flat();
export const caminhoDe = (destino, id) => {
  if (!Object.hasOwn(destinos, destino)) throw new Error("Destino desconhecido");
  return destino === "editor" && id ? destinos.editor[1].replace(":id", encodeURIComponent(id)) : destinos[destino][0];
};
