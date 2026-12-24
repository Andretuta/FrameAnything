import pkg from "../../package.json" with { type: "json" };

// The inherited engine's VERSAO.txt and NOVIDADES.md describe a different product.
export const version = pkg.version;
export const notes = {
  en: [
    "Choose English or Brazilian Portuguese in the toolbar. Your draft stays open when you switch.",
    "Take a five-step tour on first launch or replay it in Settings.",
    "Check for signed updates, review changes and back up your project before restarting.",
  ],
  "pt-BR": [
    "Escolha inglês ou português do Brasil na barra superior. Seu rascunho continua aberto ao trocar de idioma.",
    "Conheça o estúdio em cinco etapas na primeira visita ou reveja o tutorial em Configurações.",
    "Confira atualizações assinadas, leia as novidades e guarde uma cópia do projeto antes de reiniciar.",
  ],
};
