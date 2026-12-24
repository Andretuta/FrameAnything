// Reviewed independently of the runtime catalogue. Both the MCP client and
// the packaged Codex executable must see exactly this set of studio tools.
export const consultas = Object.freeze([
  "ver_estado", "ver_variacao", "comparar_variacoes", "listar_opcoes",
  "buscar_skills", "ler_skill", "selecionar_skills", "ver_gravacao", "revisar_ritmo",
  "perguntar", "solicitar_briefing", "consultar_integracao",
]);

export const mudancas = Object.freeze([
  "preparar_gravacao", "criar_montagem", "editar_campanha", "criar_roteiros",
  "editar_variacao", "aplicar_receita", "editar_cena", "ajustar_montagem", "desfazer_receita",
  "corrigir_variacao", "abrir_tela", "excluir_variacao", "preparar_midia",
]);

export function catalogoEsperado(podeEditar) {
  return [...consultas, ...(podeEditar ? mudancas : [])].sort();
}
