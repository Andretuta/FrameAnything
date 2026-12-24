// Uma prateleira principal por ficha. A busca continua cobrindo o nome original,
// a descrição e os arquivos, mesmo quando uma técnica aparece em várias áreas.
export const categoriasSkills = [
  ["direcao", "Direção e roteiro", "briefing história narrativa conceito storyboard cinema planejamento referência"],
  ["produto", "Anúncios e produto", "anúncio publicidade venda ofertas criativo comercial demonstração lançamento aplicativo software"],
  ["social", "Vídeos para redes", "vídeo curto vertical redes sociais reels tiktok shorts feed criador"],
  ["montagem", "Edição e ritmo", "montagem cortes edição ritmo transição cena câmera enquadramento velocidade"],
  ["animacao", "Motion e efeitos", "animação efeitos movimento composição transições vfx"],
  ["3d", "3D e Blender", "tridimensional 3d modelagem iluminação objetos blender cena"],
  ["texto", "Tipografia e legendas", "texto letras legenda legendagem subtítulos título tipografia cinética"],
  ["audio", "Som e voz", "áudio música som voz sonoro trilha sonora narração locução dublagem efeitos sonoros"],
  ["imagem", "Imagem e ilustração", "imagens foto ilustração fotografia desenho personagem arte"],
  ["dados", "Dados e apresentações", "gráficos mapa infográfico visualização apresentação slides dados documentos relatório"],
  ["design", "Design e interfaces", "interface estilo design marca layout site página ui ux cor identidade visual"],
  ["remotion", "Remotion e React", "remotion react componentes"],
  ["hyperframes", "HyperFrames", "hyperframes html vídeo"],
  ["entrega", "Revisão e exportação", "exportar exportação revisão qualidade renderização ffmpeg checagem verificação"],
  ["apoio", "Ferramentas e produção", "ferramenta automação desenvolvimento pesquisa organização produção integração utilitários"],
].map(([id, nome, termos]) => ({ id, nome, termos }));
const porId = new Map(categoriasSkills.map(c => [c.id, c]));
export const categoriaDe = id => porId.get(id);

const conhecidas = new Map(Object.entries({
  "cinetic-studio": "direcao", cinetic: "remotion", "reel-3d-curiosidade": "3d",
  "reel-doc-editorial": "direcao", "reel-feed-nativo-br": "social", "reel-gameplay-hud": "social",
  "reel-motion-3d-dados": "dados", "reel-ps2-ecom-skit": "produto", "video-ads-criativos": "produto",
  "edit-by-handoff": "montagem", "Eight Minutes": "imagem", "video-estilos": "direcao", "video-vox-colagem": "montagem", "launch-video": "produto",
  "motion-effects": "animacao", "motion-brief-writer": "direcao", "motion-prompt-writer": "direcao",
  "reference-to-motion": "direcao", "brand-intake": "direcao", "media-use": "montagem",
  "algorithmic-art": "imagem", "hand-drawn-diagrams": "dados", "discovery-question-form": "direcao",
  "loop-cover": "animacao", "video-toolkit": "apoio", "video-style-cloner": "direcao",
  "video-shortform": "social", "fal-generate": "imagem", "writing-guidelines": "texto",
  "gpt-taste": "design", "recreate-website": "design", "impeccable": "design",
}));
const regras = [
  ["audio", /\b(?:audio|voice\w*|acestep|dubb\w+|sound\w*|sfx|speech|foley|music\w*|narrat(?:ion|or)|podcast|tts|whisper|elevenlabs|trilha|sonor\w+|locucao|voz)\b/],
  ["texto", /\b(?:captions?|subtitl\w*|lettering|fonts?|glyphs?|typograph\w*|kinetic type|text animation|text effects?|text reveal|titles?|legendas?|tipograf\w*)\b/],
  ["entrega", /\b(?:ffmpeg|encoding|codecs?|mux|transcoding|export\w*|render\w*|compress\w*|video qa|quality check|mastering|revisao)\b/],
  ["produto", /\b(?:launch\w*|promo\w*|saas|product\w*|ads?|ecom\w*|anuncios?|ofertas?|produto\w*|marketing|advertis\w*|commercial|demo|lancamento)\b/],
  ["dados", /\b(?:d3|chart\w*|graphs?|data viz|data visualization|data report|dashboard\w*|maps?|globe|infographic\w*|slides?\w*|ppt\w*|deck\w*|presentation\w*|keynote|dados|flowchart\w*|docx|xlsx|spreadsheet\w*)\b/],
  ["3d", /\b(?:3d|blender|three\s?js|r3f|geometry nodes|modeling|rigging|cinema4d|tridimensional)\b/],
  ["social", /\b(?:social|reels?|shorts?|tiktok|youtube|instagram|gameplay|selfie|ugc|faceless|viral|thumbnail\w*|vertical video)\b/],
  ["direcao", /\b(?:brief\w*|story\w*|screenplay|scriptwriting|script writer|script writing|creative direct\w*|direction|directing|roteiro\w*|explainer|film grammar|shot list|documentary|cinematic|copywriting|referencia\w*)\b/],
  ["montagem", /\b(?:editing|edits?|cutter|cuts?|montage|pace|pacing|timelines?|camera|b roll|refram\w*|footage|scene detection|multi cam|scene transition|edicao|montagem|cortes?)\b/],
  ["imagem", /\b(?:image\w*|illustrat\w*|photo\w*|drawing|portrait|doodle|line art|pixel art|sketch|sticker\w*|poster\w*|painter|painting|desenho|imagem)\b/],
  ["hyperframes", /\bhyperframes?\b/],
  ["remotion", /\b(?:remotion|react)\b/],
  ["animacao", /\b(?:gsap|anime\w*|animat\w*|animacao|motion|vfx|fx|effects?|shader\w*|webgl|tween\w*|keyframes?|lottie|transitions?|particles?|easing|manim\w*|morph\w*|movimento)\b/],
  ["design", /\b(?:design\w*|ui|ux|impeccable|figma|brand\w*|landing|frontend|website\w*|interface\w*|color\w*|logo\w*|layouts?|wireframe\w*|css|palette\w*)\b/],
];
const simplificar = t => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const porTermos = t => regras.find(([, re]) => re.test(t))?.[0];

export function classificarSkill(item) {
  if (conhecidas.has(item.nome)) return conhecidas.get(item.nome);
  const nome = simplificar(item.nome);
  if (/^(?:remotion|hyperframes?)\b/.test(nome)) return nome.startsWith("remotion") ? "remotion" : "hyperframes";
  if (/blender-skills/.test(item.origem)) return "3d";
  if (/^pbakaus\/impeccable$/.test(item.origem)) return "design";
  if (/\b(?:image edit|image generation|image to image|generate image|image upscal\w*)\b/.test(nome)) return "imagem";
  if (/^(?:html ppt|doc |dcf valuation|digital eguide|meeting notes|invoice|financ(?:ial|e) report|ib pitch book|kanban board|resume |team okrs|clinical case)/.test(nome)) return "dados";
  if (/^(?:video template )?frame (?:logo|macos|light leak|liquid|flowchart)/.test(nome)) return "animacao";
  if (/^(?:card (?:twitter|xiaohongshu)|x research|short form|changelog video)\b/.test(nome)) return "social";
  if (/^(?:alpha skill|beta skill|agents|agent browser|changelog|orbit \w+|experts|issue|pm spec|eng runbook|sample plugin|video downloader)$/.test(nome)) return "apoio";
  if (/^(?:website|docs page|faq page|pricing page|waitlist page|mobile |fs |web (?:prototype|clone)|gamified app|wireframe|import screenshot|redesign |ve |hps |full page screenshot|aster atelier|login flow|contact widget|theme factory|wpds|dating web)/.test(nome)) return "design";
  const direta = porTermos(nome);
  if (direta) return direta;
  if (/^remotion-dev\/|remotion-ui/.test(item.origem)) return "remotion";
  if (/^heygen-com\/hyperframes/.test(item.origem)) return "hyperframes";
  if (/^fradser\/|ffmpeg-skill/.test(item.origem)) return "apoio";
  if (/video-templates|\/motion\//.test(item.arquivo) || /video template|openmotion/.test(nome)) return "animacao";
  if (/^nexu-io\/|design-system/.test(item.origem) && (/template|^od |^huashu /.test(nome) ||
      /\/(?:design-templates|templates)\//.test(item.arquivo))) return "design";
  return porTermos(simplificar((item.descricao || "").slice(0, 145))) || "apoio";
}
