// O mesmo nome aparece no catálogo e na busca. O original continua pesquisável.
const titulos = {
  "edit-by-handoff": "Cut by Cut",
  "reel-3d-curiosidade": "Curiosidade em 3D",
  "reel-doc-editorial": "Documentário editorial",
  "reel-feed-nativo-br": "Ofertas no feed brasileiro",
  "reel-gameplay-hud": "Gameplay com indicadores",
  "reel-motion-3d-dados": "Dados em 3D",
  "reel-ps2-ecom-skit": "Esquete retrô de produto",
  "video-ads-criativos": "Anúncios e variações",
  "video-estilos": "Guia de estilos de vídeo",
  "video-vox-colagem": "Colagem editorial",
};

export const tituloSkill = d => d.integrado ? (d.id === "cinetic-studio" ? "Cinetic Studio" : "Cinetic 2 · Remotion")
  : d.status === "propria" && Object.hasOwn(titulos, d.nome) ? titulos[d.nome] : d.nome;
