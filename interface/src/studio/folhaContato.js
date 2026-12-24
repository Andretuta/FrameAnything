// A relação entre a resposta e os criativos vem das ferramentas, nunca de
// códigos encontrados no texto livre da IA. Mantém a ordem de criação.
export const ajustesDeVideo = ["editar_variacao", "aplicar_receita", "editar_cena", "ajustar_montagem", "desfazer_receita", "corrigir_variacao"];
export const mostraOpcoes = nome => nome === "criar_roteiros" || nome === "comparar_variacoes";
export function idsDaFolha(mensagem) {
  if (mensagem?.quem !== "ia" || mensagem.desfeito || mensagem.emRevisao) return [];
  const principais = new Set(), ajustes = new Set();
  for (const a of mensagem.atividades ?? []) {
    if (!a.ok || a.erro || a.pendente || !a.alvos?.length) continue;
    const grupo = mostraOpcoes(a.nome) ? principais : ajustesDeVideo.includes(a.nome) ? ajustes : null;
    if (grupo) for (const id of a.alvos) if (/^ad-\d+$/.test(id)) grupo.add(id);
  }
  return [...(principais.size ? principais : ajustes)];
}

export function opcaoValida(opcao) {
  return !!opcao && typeof opcao === "object" && Object.keys(opcao).length === 3 &&
    typeof opcao.id === "string" && /^ad-\d+$/.test(opcao.id) &&
    typeof opcao.versao === "string" && /^[a-f0-9]{24}$/.test(opcao.versao) &&
    typeof opcao.mensagemId === "string" && opcao.mensagemId.length > 0 && opcao.mensagemId.length <= 100;
}
