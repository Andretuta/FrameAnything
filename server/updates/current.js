import pkg from "../../package.json" with { type: "json" };

// The inherited engine's VERSAO.txt and NOVIDADES.md describe a different product.
export const version = pkg.version;
export const notes = {
  en: [
    "Auto-fix keeps your own call to action and only replaces wording the ad rules block.",
    "Campaign links keep the parameters and anchor they already had when tracking tags are added.",
    "The browser asks before closing a tab with an edit that could not be saved.",
  ],
  "pt-BR": [
    "A correção automática mantém a sua chamada e só troca o que as regras de anúncio barram.",
    "Os links da campanha mantêm os parâmetros e a âncora que já tinham ao receber o rastreio.",
    "O navegador pergunta antes de fechar uma aba com edição que não pôde ser salva.",
  ],
};
