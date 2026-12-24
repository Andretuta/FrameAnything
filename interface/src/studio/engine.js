// Motor puro de regras, lint anti-slop, policy Meta/TikTok, QA técnico e Andromeda
// Compartilhado entre servidor Express e interface React (zero duplicação).
import { faltaMidia, montagemValida } from "./montagem.js";

export const NATIVE_FONTS = [
  { id: "Baloo 2", label: "Baloo 2", note: "Arredondada legível · padrão Feed BR / AdNarrado" },
  { id: "Titan One", label: "Titan One", note: "Impacto cartoon · gancho de alta retenção" },
  { id: "TikTok Sans", label: "TikTok Sans", note: "Caixa branca nativa do TikTok/Reels" },
  { id: "Arimo", label: "Arimo", note: "Sans neutra de legenda nativa (estilo CapCut)" },
];

export const STUDIO_FONTS = [
  { id: "Sora", label: "Sora", note: "Geométrica limpa · Demo UI / SaaS" },
  { id: "Anton", label: "Anton", note: "Condensada editorial · Colagem Jornal" },
  { id: "Bebas Neue", label: "Bebas Neue", note: "Manchete alta · Nível 3–5" },
  { id: "Oswald", label: "Oswald", note: "Jornalística compacta · Nível 3–4" },
  { id: "Montserrat", label: "Montserrat", note: "Geométrica versátil · Nível 3–5" },
  { id: "Poppins", label: "Poppins", note: "Moderna arredondada · Nível 3–4" },
  { id: "Archivo Black", label: "Archivo Black", note: "Bloco pesado · Brag Motion" },
  { id: "Bangers", label: "Bangers", note: "Quadrinhos / choque · Nível 4" },
  { id: "Rubik", label: "Rubik", note: "Compacta moderna · Nível 3–4" },
  { id: "Luckiest Guy", label: "Luckiest Guy", note: "Display orgânico · Meme / Promo" },
  { id: "Permanent Marker", label: "Permanent Marker", note: "Pincel manual · destaque editorial" },
];

export const ALL_FONTS = [...NATIVE_FONTS, ...STUDIO_FONTS];

export const NATIVE_TEMPLATES = new Set([
  "AdNarrado",
  "StyleA_CapCutRaiz",
  "StyleB_RespostaComentario",
  "StyleC_TelaDivididaCrua",
  "StyleD_MemeLegendaBranca",
]);

export const TEMPLATES = [
  {
    id: "StyleA_CapCutRaiz",
    nome: "Style A · CapCut Raiz",
    nivel: 1,
    nativo: true,
    semVozPadrao: true,
    resumo: "Clipe viral + legenda branca nativa + corte seco para o grupo de ofertas em tela cheia.",
  },
  {
    id: "AdNarrado",
    nome: "AdNarrado · Garagem / Notícia",
    nivel: 2,
    nativo: true,
    semVozPadrao: false,
    resumo: "Hook 2.8s com narração + legenda stroke 9px + ZoomBlur CapCut + rolagem do grupo + BarraBranca.",
  },
  {
    id: "StyleB_RespostaComentario",
    nome: "Style B · Resposta a Comentário",
    nivel: 1,
    nativo: true,
    semVozPadrao: true,
    resumo: "Balão nativo de pergunta no topo + prova imediata no grupo em tela cheia.",
  },
  {
    id: "StyleC_TelaDivididaCrua",
    nome: "Style C · Tela Dividida Crua",
    nivel: 1,
    nativo: true,
    semVozPadrao: true,
    resumo: "Metade superior com cena real (motoboy/carro), metade inferior rolando ofertas no WhatsApp.",
  },
  {
    id: "StyleD_MemeLegendaBranca",
    nome: "Style D · Meme Faixa Branca",
    nivel: 1,
    nativo: true,
    semVozPadrao: true,
    resumo: "Faixa superior estilo meme orgânico + corte rápido no drop para prova real.",
  },
  {
    id: "ColagemJornal",
    nome: "Colagem Jornal / Editorial",
    nivel: 3,
    nativo: false,
    semVozPadrao: false,
    resumo: "Manchete estilo recorte de jornal + marca-texto animado + prova na tela.",
  },
  {
    id: "DemoUI",
    nome: "Demo UI / Produto em Ação",
    nivel: 3,
    nativo: false,
    semVozPadrao: false,
    resumo: "Demonstração limpa de interface ou aplicativo com foco em benefício direto.",
  },
  {
    id: "Celular3D",
    nome: "Celular 3D (Three.js)",
    nivel: 4,
    nativo: false,
    semVozPadrao: false,
    resumo: "Apenas para SaaS/App onde o produto é a tela. Evitar em anúncios de grupos WhatsApp.",
  },
  {
    id: "HiggsfieldHybrid",
    nome: "Higgsfield Hook + Prova Real",
    nivel: 5,
    nativo: false,
    semVozPadrao: false,
    resumo: "3–5s de Pattern Interrupt hiper-realista via Higgsfield MCP cortando para gravação real.",
  },
];

export const PRODUCTION_LEVELS = [
  {
    nivel: 5,
    nome: "Cinema IA + 3D",
    motores: "Higgsfield MCP (Seedance 2.5 / Soul) + Three.js",
    custo: "Créditos Higgsfield",
    quandoUsar: "Hooks impossíveis de filmar (Pattern Interrupt de 3–5s) e produtos físicos/mascotes consistentes.",
  },
  {
    nivel: 4,
    nome: "Motion Editorial + Narrado",
    motores: "Remotion + Minha Voz / ElevenLabs v4 + Whisper",
    custo: "Local (ou créditos voz)",
    quandoUsar: "Colagem jornalística, SaaS, comparativos e anúncios com autoridade visual.",
  },
  {
    nivel: 3,
    nome: "Demo UI & Brag Motion",
    motores: "Remotion + Captura real + Tipografia Studio",
    custo: "R$ 0 local",
    quandoUsar: "Infoproduto, software ou oferta com tela demonstrável e contraste limpo.",
  },
  {
    nivel: 2,
    nome: "AdNarrado Nativo BR",
    motores: "Clipe real + Voz + Baloo 2 / Titan One + ZoomBlur + Grupo Full-Screen",
    custo: "R$ 0 local",
    quandoUsar: "Campeão de conversão para ofertas locais, grupos de descontos e e-commerce direto.",
  },
  {
    nivel: 1,
    nome: "Nativo 0 Fricção (Sem Voz)",
    motores: "Style A–D (CapCut Raiz / Tela Dividida / Meme) + Drop de Música",
    custo: "R$ 0 local",
    quandoUsar: "Escala rápida de volume Andromeda (30–50 criativos/semana) sem gravação de áudio.",
  },
];

export const REFERENCE_AUTOPSY = [
  {
    id: "noticia-garagem",
    nome: "Vídeo 1 · Notícia na garagem (0:15)",
    formato: "AdNarrado · Nível 2",
    padrao: "Hook 2.8s em garagem real → ZoomBlur radial estilo CapCut → 100% tela cheia no grupo escuro do WhatsApp (sem moldura de celular) → BarraBranca inferior.",
    regraChave: "Abertura já com texto grande no Frame 0 e corte seco na batida em 2.8s.",
  },
  {
    id: "loja-tela-dividida",
    nome: "Vídeo 2 · Loja em tela dividida (0:14)",
    formato: "Style C · Tela Dividida",
    padrao: "Metade superior com cena real de moto/oficina rodando em loop + metade inferior rolando ofertas com preços reais visíveis.",
    regraChave: "Mantém movimento constante nas duas metades; zera abandono nos primeiros 3s.",
  },
  {
    id: "grupo-corte-seco",
    nome: "Vídeo 3 · Corte seco no grupo (0:18)",
    formato: "Style A · CapCut Raiz",
    padrao: "Sem locução, música entra limpa no drop em 2.4s, legenda branca nativa com contorno grosso e preço cortado na prova.",
    regraChave: "Funciona com o celular no mudo; ritmo comandado pelo drop e cortes de 1.5s.",
  },
  {
    id: "resposta-comentario",
    nome: "Vídeo 4 · Resposta a comentário (0:20)",
    formato: "Style B · Resposta Comentário",
    padrao: "Balão nativo respondendo dúvida real ('Onde acham peça nesse preço?') seguido de rolagem acelerada da lista de ofertas.",
    regraChave: "Sensação de conversa real no feed; quebra cegueira de banner imediatamente.",
  },
];

export const SAFE_ZONE = {
  width: 1080,
  height: 1920,
  crop4x5Top: 285,
  crop4x5Bottom: 1635,
  safeXMin: 64,
  safeXMax: 930,
  safeYMin: 285,
  safeYMax: 1490,
};

export const AI_SLOP_BLACKLIST = [
  "destravar",
  "destrave",
  "revolucionário",
  "revolucionaria",
  "segredo revelado",
  "método infalível",
  "metodo infalivel",
  "mude sua vida hoje",
  "o mercado não quer que você saiba",
  "transforme sua realidade",
  "descubra o segredo",
  "escale seus resultados",
  "alavanque agora",
  "hack secreto",
  "imperdível oportunidade",
];

export const PERSONAL_ATTRIBUTE_PATTERNS = [
  /voc[eê]\s+(est[aá]|anda|vive)\s+(gordo|gorda|acima do peso|quebrado|quebrada|endividado|endividada|falido|falida|depressivo|ansioso|calvo)/i,
  /cansado\s+de\s+(ser\s+pobre|estar\s+gordo|estar\s+quebrado|dever)/i,
  /sofre\s+com\s+(calv[ií]cie|ansiedade|obesidade|d[ií]vidas)/i,
];

export const ABSOLUTE_PROMISE_PATTERNS = [
  /garantido\s*100%/i,
  /100%\s*garantido/i,
  /dinheiro\s+f[aá]cil/i,
  /ganhe\s+r\$\s*\d+\s*por\s+dia\s+sem\s+fazer\s+nada/i,
  /resultado\s+garantido\s+em\s+\d+\s*(horas|dias)/i,
  /cura\s+definitiva/i,
];

export function isNativeTemplate(templateId) {
  return NATIVE_TEMPLATES.has(templateId);
}

export function allowedFontsForTemplate(templateId) {
  return isNativeTemplate(templateId) ? NATIVE_FONTS : ALL_FONTS;
}

export function countWords(text) {
  const clean = String(text || "").trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

export function hasExcessiveAllCaps(text) {
  const words = String(text || "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(w => w.length >= 2 && /[A-ZÁÀÂÃÉÈÊÍÏÓÔÕÖÚÇ]/.test(w));

  let streak = 0;
  for (const w of words) {
    const isAllCaps = w === w.toUpperCase() && w !== w.toLowerCase();
    if (isAllCaps) {
      streak += 1;
      if (streak > 2) return true;
    } else {
      streak = 0;
    }
  }
  return false;
}

export function sanitizeAntiSlopText(text) {
  let out = String(text || "");
  out = out.replace(/\s*[—•]\s*/g, ", ").replace(/\s*\/\/\s*/g, " ");
  for (const term of AI_SLOP_BLACKLIST) {
    const re = new RegExp(term, "gi");
    out = out.replace(re, "");
  }
  // Só a palavra que faria a frase passar do limite de MAIÚSCULAS da checagem vira minúscula
  const fixed = [];
  for (const w of out.trim().split(/\s+/).filter(Boolean))
    fixed.push(hasExcessiveAllCaps([...fixed, w].join(" ")) ? w.toLowerCase() : w);
  return fixed.slice(0, 9).join(" ").replace(/\s{2,}/g, " ").trim();
}

function legendasProprias(ad) {
  if (!montagemValida(ad.montagem)) return [];
  return ad.montagem.cenas.flatMap((c, i) => c.campo === "livre" && c.texto.trim()
    ? [{ key: "montagem.cenas." + i + ".texto", label: "Cena " + (i + 1), value: c.texto }] : []);
}

export function antiSlopLint(ad) {
  const issues = [];
  const fields = [
    { key: "hookPhrase1", label: "Gancho linha 1", value: ad.hookPhrase1 },
    { key: "hookPhrase2", label: "Gancho linha 2", value: ad.hookPhrase2 },
    { key: "midLabel1", label: "Rótulo meio 1", value: ad.midLabel1 },
    { key: "midLabel2", label: "Rótulo meio 2", value: ad.midLabel2 },
    { key: "barraTexto", label: "Barra inferior", value: ad.barraTexto },
    { key: "ctaText", label: "CTA final", value: ad.ctaText },
    ...legendasProprias(ad),
  ];

  for (const f of fields) {
    const raw = String(f.value || "").trim();
    if (!raw) continue;
    const lower = raw.toLowerCase();

    for (const bad of AI_SLOP_BLACKLIST) {
      if (lower.includes(bad)) {
        issues.push({
          severity: "BLOCK",
          code: "SLOP_TERM",
          field: f.key,
          message: `${f.label} contém clichê de IA bloqueado ("${bad}").`,
        });
      }
    }

    if (/[—•]|\/\//.test(raw)) {
      issues.push({
        severity: "BLOCK",
        code: "ARTIFICIAL_SEPARATOR",
        field: f.key,
        message: `${f.label} usa separador artificial ("—", "•" ou "//"). Use fala humana direta.`,
      });
    }

    if (hasExcessiveAllCaps(raw)) {
      issues.push({
        severity: "BLOCK",
        code: "ALL_CAPS_STREAK",
        field: f.key,
        message: `${f.label} tem mais de 2 palavras seguidas em MAIÚSCULAS.`,
      });
    }

    const wc = countWords(raw);
    if (wc > 9) {
      issues.push({
        severity: "BLOCK",
        code: "LINE_TOO_LONG",
        field: f.key,
        message: `${f.label} tem ${wc} palavras (limite de 9 palavras por frase na tela).`,
      });
    }
  }

  // Modo-travado de fontes em templates nativos BR
  const allowed = allowedFontsForTemplate(ad.template);
  const fontId = ad.typography?.fontFamily || "Baloo 2";
  if (!allowed.some(f => f.id === fontId)) {
    issues.push({
      severity: "BLOCK",
      code: "FONT_LOCK_VIOLATION",
      field: "typography.fontFamily",
      message: `Fonte "${fontId}" é bloqueada no modo Nativo BR (${ad.template}). Use Baloo 2, Titan One, TikTok Sans ou Arimo.`,
    });
  }

  const hasBlock = issues.some(i => i.severity === "BLOCK");
  return {
    gate: "anti_slop_lint",
    title: "Gate 1 · Anti-Slop & Tipografia",
    status: hasBlock ? "BLOCK" : issues.length ? "WARN" : "PASS",
    issues,
  };
}

const FALSE_LINK_CTA = /🔗|\bLINK\s+NA\s+BIO\b|\bCLIQUE\s+NO\s+LINK\s+ACIMA\b/i;

export function policyLint(ad) {
  const issues = [];
  const legendas = legendasProprias(ad).map(f => f.value);
  const allCopy = [
    ad.hookPhrase1,
    ad.hookPhrase2,
    ad.midLabel1,
    ad.midLabel2,
    ad.barraTexto,
    ad.ctaText,
    ad.voiceScript,
    ...legendas,
  ]
    .filter(Boolean)
    .join(" ");

  for (const re of PERSONAL_ATTRIBUTE_PATTERNS) {
    if (re.test(allCopy)) {
      issues.push({
        severity: "HIGH",
        code: "PERSONAL_ATTRIBUTE",
        message: "Atributo pessoal direto detectado (risco de rejeição na Meta Ads). Reformule sem apontar condição pessoal.",
      });
      break;
    }
  }

  for (const re of ABSOLUTE_PROMISE_PATTERNS) {
    if (re.test(allCopy)) {
      issues.push({
        severity: "HIGH",
        code: "ABSOLUTE_PROMISE",
        message: "Promessa absoluta ou financeira exagerada detectada (risco de bloqueio de conta).",
      });
      break;
    }
  }

  const isPaid = ad.destination === "meta_ads";
  const ctaCombined = [ad.barraTexto, ad.ctaText, ...legendas].join(" ");
  if (isPaid && (FALSE_LINK_CTA.test(ctaCombined) || ad.ctaStyle === "link_pill")) {
    issues.push({
      severity: "HIGH",
      code: "FAKE_CLICKABLE_CTA",
      message: "Pílula falsa '🔗 LINK' é proibida em Meta/TikTok Ads. Use BarraBranca nativa apontando para o botão do anúncio.",
    });
  }

  const usesAiMedia =
    ad.voice?.mode === "elevenlabs" ||
    ad.template === "HiggsfieldHybrid" ||
    String(ad.clipId || "").startsWith("H-");

  if (usesAiMedia && !ad.selfAiDisclosure) {
    issues.push({
      severity: "HIGH",
      code: "MISSING_AI_DISCLOSURE",
      message: "Criativo usa mídia ou voz sintética (Higgsfield/ElevenLabs). Marque self_ai_disclosure obrigatório.",
    });
  }

  const hasHigh = issues.some(i => i.severity === "HIGH");
  return {
    gate: "policy_lint",
    title: "Gate 2 · Policy Meta/TikTok",
    status: hasHigh ? "BLOCK" : issues.length ? "WARN" : "PASS",
    issues,
  };
}

export function privacyRightsGate(ad, clipLibrary = [], proofRecordings = []) {
  const issues = [];
  const proof = proofRecordings.find(p => p.id === ad.proofId);
  if (proof && !proof.cobrirTelefones) {
    issues.push({
      severity: "BLOCK",
      code: "UNMASKED_PHONES",
      message: "Máscara desligada na prova de exemplo. Ative a simulação ou remova essa prova. A gravação real verifica as mídias de grupo separadamente.",
    });
  }

  const clip = clipLibrary.find(c => c.id === ad.clipId);
  if (ad.destination === "meta_ads" && clip && !clip.autorizadoAds) {
    issues.push({
      severity: "BLOCK",
      code: "UNLICENSED_CLIP_FOR_ADS",
      message: `Clipe "${clip.nome}" (${clip.prefixo}) requer autorização comercial antes de subir em tráfego pago.`,
    });
  }

  const hasBlock = issues.some(i => i.severity === "BLOCK");
  return {
    gate: "privacy_rights",
    title: "Gate 3 · Privacidade & Direitos",
    status: hasBlock ? "BLOCK" : issues.length ? "WARN" : "PASS",
    issues,
  };
}

export function technicalQaGate(ad) {
  const issues = [];
  if (ad.montagem) {
    if (!montagemValida(ad.montagem)) {
      issues.push({ severity: "BLOCK", code: "INVALID_ASSEMBLY",
        message: "A versão desta montagem não é compatível com o estúdio." });
    } else {
      const faltam = ad.montagem.cenas.flatMap((c, i) => faltaMidia(c) ? [i + 1] : []);
      if (faltam.length) issues.push({ severity: "WARN", code: "MISSING_MEDIA",
        message: "Cenas com mídia pendente na montagem: " + faltam.join(", ") + "." });
    }
  }
  const topY = Number(ad.layout?.topoLegendaY ?? 340);
  const barraY = Number(ad.layout?.barraTopY ?? 1380);

  if (topY < SAFE_ZONE.safeYMin || topY > SAFE_ZONE.safeYMax) {
    issues.push({
      severity: "BLOCK",
      code: "SAFE_ZONE_TOP",
      message: `Legenda superior (Y=${topY}px) fora da Safe Zone 4:5 (${SAFE_ZONE.safeYMin}..${SAFE_ZONE.safeYMax}px).`,
    });
  }
  if (barraY < SAFE_ZONE.safeYMin || barraY > SAFE_ZONE.safeYMax) {
    issues.push({
      severity: "BLOCK",
      code: "SAFE_ZONE_BAR",
      message: `Barra inferior (Y=${barraY}px) fora da Safe Zone 4:5 (${SAFE_ZONE.safeYMin}..${SAFE_ZONE.safeYMax}px).`,
    });
  }

  const lufs = Number(ad.audio?.masterLufs ?? -14.0);
  const tp = Number(ad.audio?.truePeakDbfs ?? -1.2);
  if (Math.abs(lufs - -14.0) > 0.5) {
    issues.push({
      severity: "BLOCK",
      code: "LUFS_OUT_OF_RANGE",
      message: `Masterização em ${lufs.toFixed(1)} LUFS (exigido -14.0 LUFS ±0.5).`,
    });
  }
  if (tp >= -1.0) {
    issues.push({
      severity: "BLOCK",
      code: "TRUE_PEAK_CLIP",
      message: `True Peak em ${tp.toFixed(1)} dBFS (precisa ficar abaixo de -1.0 dBFS).`,
    });
  }

  if (ad.layout?.fadeFromBlack) {
    issues.push({
      severity: "BLOCK",
      code: "FRAME_ZERO_BLACK",
      message: "Frame 0 inicia com fade preto. Anúncios de feed exigem ação e texto visíveis no frame 0.",
    });
  }

  const hasBlock = issues.some(i => i.severity === "BLOCK");
  return {
    gate: "technical_qa",
    title: "Gate 4 · QA Técnico" + (montagemValida(ad.montagem) ? " (" + ad.montagem.formato + ")" : " (9:16 + 4:5)"),
    status: hasBlock ? "BLOCK" : issues.length ? "WARN" : "PASS",
    issues,
  };
}

export function evaluateAllGates(ad, clipLibrary = [], proofRecordings = []) {
  const gates = [
    antiSlopLint(ad),
    policyLint(ad),
    privacyRightsGate(ad, clipLibrary, proofRecordings),
    technicalQaGate(ad),
  ];
  const blocked = gates.some(g => g.status === "BLOCK");
  const warned = gates.some(g => g.status === "WARN");
  const allIssues = gates.flatMap(g => g.issues.map(i => ({ ...i, gate: g.gate })));
  return {
    status: blocked ? "BLOCK" : warned ? "WARN" : "PASS",
    canExport: !blocked,
    blockedCount: allIssues.filter(i => i.severity === "BLOCK" || i.severity === "HIGH").length,
    gates,
    issues: allIssues,
  };
}

function normalizeTokens(str) {
  return new Set(
    String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(w => w.length > 2)
  );
}

function jaccard(setA, setB) {
  if (!setA.size && !setB.size) return 1;
  let inter = 0;
  for (const item of setA) if (setB.has(item)) inter += 1;
  return inter / (setA.size + setB.size - inter || 1);
}

export function detectAndromedaDuplicates(ads = []) {
  const warnings = [];
  for (let i = 0; i < ads.length; i += 1) {
    for (let j = i + 1; j < ads.length; j += 1) {
      const a = ads[i];
      const b = ads[j];
      const sameTemplate = a.template === b.template;
      const sameAngle = a.awareness === b.awareness && a.framework === b.framework;
      const hookSim = jaccard(
        normalizeTokens(`${a.hookPhrase1} ${a.hookPhrase2}`),
        normalizeTokens(`${b.hookPhrase1} ${b.hookPhrase2}`)
      );

      if ((sameTemplate && sameAngle) || (sameTemplate && hookSim >= 0.55)) {
        warnings.push({
          pair: [a.id, b.id],
          codes: [a.code, b.code],
          similarity: Math.round(hookSim * 100),
          message: `${a.code} e ${b.code} repetem o mesmo formato (${a.template}) e ângulo (${a.awareness}/${a.framework}). No algoritmo Andromeda, crie ângulo ou nível visual diferente.`,
        });
      }
    }
  }
  return warnings;
}

export function applyAutoFix(ad) {
  const next = structuredClone(ad);
  next.hookPhrase1 = sanitizeAntiSlopText(next.hookPhrase1 || "Olha o preço que saiu hoje no grupo");
  next.hookPhrase2 = sanitizeAntiSlopText(next.hookPhrase2 || "direto da distribuidora sem atravessador");
  next.midLabel1 = sanitizeAntiSlopText(next.midLabel1 || "Oferta real de hoje");
  next.midLabel2 = sanitizeAntiSlopText(next.midLabel2 || "Estoque limitado na loja");
  next.barraTexto = sanitizeAntiSlopText(next.barraTexto || "Grupo de ofertas aberto hoje");
  next.ctaText = sanitizeAntiSlopText(next.ctaText || "toca aqui embaixo 👇");

  // Corrige fonte travada
  const allowed = allowedFontsForTemplate(next.template);
  if (!allowed.some(f => f.id === next.typography?.fontFamily)) {
    next.typography = { ...next.typography, fontFamily: "Baloo 2" };
  }

  // Corrige CTA proibido em tráfego pago
  if (next.destination === "meta_ads") {
    if (next.ctaStyle === "link_pill") next.ctaStyle = "barra_branca";
    if (FALSE_LINK_CTA.test(next.ctaText)) next.ctaText = "toca aqui embaixo 👇";
    if (FALSE_LINK_CTA.test(next.barraTexto)) next.barraTexto = "Toque em Saiba Mais para entrar";
  }

  // Corrige AI disclosure
  const usesAi =
    next.voice?.mode === "elevenlabs" ||
    next.template === "HiggsfieldHybrid" ||
    String(next.clipId || "").startsWith("H-");
  if (usesAi) next.selfAiDisclosure = true;

  // Corrige Safe Zone e LUFS
  next.layout = {
    ...next.layout,
    topoLegendaY: Math.min(SAFE_ZONE.safeYMax, Math.max(SAFE_ZONE.safeYMin, Number(next.layout?.topoLegendaY ?? 340))),
    barraTopY: Math.min(SAFE_ZONE.safeYMax, Math.max(SAFE_ZONE.safeYMin, Number(next.layout?.barraTopY ?? 1380))),
    fadeFromBlack: false,
  };
  next.audio = {
    ...next.audio,
    masterLufs: -14.0,
    truePeakDbfs: -1.2,
  };
  return next;
}

export function buildSeedancePrompt({
  sujeito = "Motociclista brasileiro parando numa oficina de bairro",
  acao = "segurando um capacete esportivo novo e mostrando a nota fiscal com surpresa",
  camera = "câmera na mão estilo celular, lente 24mm, leve tremor natural",
  iluminacao = "luz natural de fim de tarde entrando pela porta da garagem",
  movimento = "push-in rápido nos primeiros 2 segundos sem corte",
  proporcao = "9:16",
} = {}) {
  const parts = [
    sujeito.trim(),
    acao.trim(),
    `Câmera: ${camera.trim()}`,
    `Iluminação: ${iluminacao.trim()}`,
    `Movimento: ${movimento.trim()}`,
    `Proporção vertical ${proporcao}, realismo fotográfico cru de câmera de celular, sem aparência de comercial sintético, zero texto na imagem.`,
  ].filter(Boolean);
  return parts.join(". ");
}

function comUtm(url, utm) {
  const base = url.split("#", 1)[0];
  return base + (base.includes("?") ? "&" : "?") + utm + url.slice(base.length);
}

export function buildMetaCopyAndUtm(ad, campaign = {}) {
  const slug = String(campaign.slug || "ofertas-moto-2026")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-");
  const adSlug = String(ad.code || ad.id || "ad-01")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-");
  if (campaign.id === "camp-local") {
    const linhas = [ad.hookPhrase1, ad.hookPhrase2, ad.midLabel1, ad.midLabel2, ad.ctaText].filter(Boolean);
    return {
      textoCurto: linhas.slice(0, 2).join(" ") || ad.nome,
      textoLongo: linhas.join("\n") || ad.nome,
      headline1: ad.barraTexto || ad.nome, headline2: ad.hookPhrase1 || ad.nome,
      descricao: campaign.objetivo || "",
      utmUrl: campaign.landingUrl ? comUtm(campaign.landingUrl, "utm_source=meta_ads&utm_medium=paid_social&utm_campaign=" +
        slug + "&utm_content=" + adSlug) : "",
    };
  }
  const baseUrl = campaign.landingUrl || "https://example.com/motos";
  const utmUrl = comUtm(baseUrl, `utm_source=meta_ads&utm_medium=paid_social&utm_campaign=${slug}&utm_content=${adSlug}_${ad.framework?.toLowerCase() || "direto"}`);

  const hook = ad.hookPhrase1 || "Olha o preço que caiu hoje";
  const sub = ad.hookPhrase2 || "direto no grupo de ofertas";
  return {
    textoCurto: `${hook}. ${sub}. Toque em Saiba Mais e veja as peças liberadas hoje.`,
    textoLongo: `${hook}, ${sub}.\n\nTodo dia nossa equipe filtra promoções reais de capacetes, pneus, jaquetas e kits de manutenção com link direto da loja oficial.\n\nSem enrolação e sem pagar preço cheio na oficina. Toque no botão abaixo para entrar no grupo gratuito agora.`,
    headline1: `${ad.barraTexto || "Grupo de Ofertas de Moto"} (Hoje)`,
    headline2: "Peças e acessórios com desconto real",
    descricao: "Entrada gratuita · Atualizado todos os dias",
    utmUrl,
  };
}

export function generateAndromedaBatch(topic = "Peças e Acessórios de Moto", existingCount = 0) {
  const baseNum = existingCount + 1;
  const pad = n => String(n).padStart(2, "0");
  const assunto = String(topic || "Peças de Moto").trim();

  return [
    {
      id: `ad-andromeda-${Date.now()}-1`,
      code: `AD-${pad(baseNum)}`,
      nome: `CapCut Raiz · ${assunto}`,
      nivel: 1,
      template: "StyleA_CapCutRaiz",
      awareness: "Frio",
      framework: "AIDA",
      destination: "meta_ads",
      status: "rascunho",
      renderProgress: 0,
      clipId: "B-01",
      proofId: "proof-whats-motos",
      proofSlice: "a",
      hookStartFrom: 0.4,
      cutSec: 2.6,
      groupStartFrom: 1.2,
      transition: "corte_seco",
      hookPhrase1: "Olha o preço que caiu hoje no grupo",
      hookPhrase2: "antes de pagar caro na loja física",
      midLabel1: "Capacete e pneu com queda real",
      midLabel2: "Links direto da loja oficial",
      barraTexto: "Grupo de ofertas aberto hoje",
      ctaStyle: "barra_branca",
      ctaText: "toca aqui embaixo 👇",
      selfAiDisclosure: false,
      typography: {
        fontFamily: "Arimo",
        fontSize: 54,
        color: "#FFFFFF",
        strokeWidth: 8,
        glow: "none",
        tiktokBox: false,
        animation: "static_phrase",
      },
      layout: { topoLegendaY: 340, barraTopY: 1380, fadeFromBlack: false },
      voice: {
        mode: "sem_voz",
        voiceId: "jonas",
        deepFilterNet: true,
        ultimaTomada: true,
        whisperAlign: false,
        stability: 0.55,
        style: 0.35,
      },
      audio: {
        trackId: "shooting-stars",
        dropSec: 2.6,
        musicOnlyOnDrop: true,
        duckingDb: -9,
        masterLufs: -14.0,
        truePeakDbfs: -1.2,
      },
    },
    {
      id: `ad-andromeda-${Date.now()}-2`,
      code: `AD-${pad(baseNum + 1)}`,
      nome: `AdNarrado Garagem · ${assunto}`,
      nivel: 2,
      template: "AdNarrado",
      awareness: "Dor",
      framework: "PAS",
      destination: "meta_ads",
      status: "rascunho",
      renderProgress: 0,
      clipId: "P-01",
      proofId: "proof-whats-motos",
      proofSlice: "b",
      hookStartFrom: 0.0,
      cutSec: 2.8,
      groupStartFrom: 4.5,
      transition: "zoom_blur",
      hookPhrase1: "Parei de pagar o dobro na oficina",
      hookPhrase2: "depois que entrei nesse grupo fechado",
      midLabel1: "Todo dia cai oferta verificada",
      midLabel2: "Frete rápido na loja oficial",
      barraTexto: "Acesso grátis liberado hoje",
      ctaStyle: "barra_branca",
      ctaText: "toca aqui embaixo 👇",
      selfAiDisclosure: false,
      typography: {
        fontFamily: "Baloo 2",
        fontSize: 58,
        color: "#FFFFFF",
        strokeWidth: 9,
        glow: "cyan",
        tiktokBox: false,
        animation: "pop_letter",
      },
      layout: { topoLegendaY: 330, barraTopY: 1370, fadeFromBlack: false },
      voice: {
        mode: "minha_voz",
        voiceId: "mic-local",
        deepFilterNet: true,
        ultimaTomada: true,
        whisperAlign: true,
        stability: 0.6,
        style: 0.4,
      },
      audio: {
        trackId: "sunroof",
        dropSec: 2.8,
        musicOnlyOnDrop: true,
        duckingDb: -9,
        masterLufs: -14.0,
        truePeakDbfs: -1.3,
      },
    },
    {
      id: `ad-andromeda-${Date.now()}-3`,
      code: `AD-${pad(baseNum + 2)}`,
      nome: `Tela Dividida Prova · ${assunto}`,
      nivel: 1,
      template: "StyleC_TelaDivididaCrua",
      awareness: "Prova Direta",
      framework: "Prova",
      destination: "meta_ads",
      status: "rascunho",
      renderProgress: 0,
      clipId: "B-02",
      proofId: "proof-whats-motos",
      proofSlice: "c",
      hookStartFrom: 0.2,
      cutSec: 2.2,
      groupStartFrom: 8.0,
      transition: "empurrao_5f",
      hookPhrase1: "Preço real rolando agora no WhatsApp",
      hookPhrase2: "compara com o valor da sua cidade",
      midLabel1: "Kit relação, óleo e capacete",
      midLabel2: "Postado faz menos de uma hora",
      barraTexto: "Veja a lista de hoje no grupo",
      ctaStyle: "barra_branca",
      ctaText: "toca aqui embaixo 👇",
      selfAiDisclosure: false,
      typography: {
        fontFamily: "TikTok Sans",
        fontSize: 48,
        color: "#111111",
        strokeWidth: 0,
        glow: "none",
        tiktokBox: true,
        animation: "bounce_word",
      },
      layout: { topoLegendaY: 320, barraTopY: 1400, fadeFromBlack: false },
      voice: {
        mode: "sem_voz",
        voiceId: "diego",
        deepFilterNet: true,
        ultimaTomada: true,
        whisperAlign: false,
        stability: 0.5,
        style: 0.3,
      },
      audio: {
        trackId: "mixkit-trap",
        dropSec: 2.2,
        musicOnlyOnDrop: false,
        duckingDb: -9,
        masterLufs: -14.0,
        truePeakDbfs: -1.4,
      },
    },
    {
      id: `ad-andromeda-${Date.now()}-4`,
      code: `AD-${pad(baseNum + 3)}`,
      nome: `Meme Faixa Branca · ${assunto}`,
      nivel: 1,
      template: "StyleD_MemeLegendaBranca",
      awareness: "Meme",
      framework: "Humor",
      destination: "meta_ads",
      status: "rascunho",
      renderProgress: 0,
      clipId: "R-01",
      proofId: "proof-whats-motos",
      proofSlice: "a",
      hookStartFrom: 0.0,
      cutSec: 2.4,
      groupStartFrom: 2.5,
      transition: "corte_seco",
      hookPhrase1: "Eu vendo meu amigo pagar preço cheio",
      hookPhrase2: "sendo que no grupo saiu pela metade",
      midLabel1: "Manda pra quem precisa trocar pneu",
      midLabel2: "Grupo aberto sem mensalidade",
      barraTexto: "Entra antes da oferta acabar",
      ctaStyle: "barra_branca",
      ctaText: "toca aqui embaixo 👇",
      selfAiDisclosure: false,
      typography: {
        fontFamily: "Titan One",
        fontSize: 52,
        color: "#FFFFFF",
        strokeWidth: 9,
        glow: "lime",
        tiktokBox: false,
        animation: "bounce_word",
      },
      layout: { topoLegendaY: 310, barraTopY: 1385, fadeFromBlack: false },
      voice: {
        mode: "sem_voz",
        voiceId: "lucas",
        deepFilterNet: true,
        ultimaTomada: true,
        whisperAlign: false,
        stability: 0.55,
        style: 0.4,
      },
      audio: {
        trackId: "meta-pulse",
        dropSec: 2.4,
        musicOnlyOnDrop: true,
        duckingDb: -9,
        masterLufs: -14.0,
        truePeakDbfs: -1.2,
      },
    },
    {
      id: `ad-andromeda-${Date.now()}-5`,
      code: `AD-${pad(baseNum + 4)}`,
      nome: `Higgsfield Hook · ${assunto}`,
      nivel: 5,
      template: "HiggsfieldHybrid",
      awareness: "Remarketing",
      framework: "BAB",
      destination: "meta_ads",
      status: "rascunho",
      renderProgress: 0,
      clipId: "H-01",
      proofId: "proof-whats-motos",
      proofSlice: "b",
      hookStartFrom: 0.0,
      cutSec: 3.4,
      groupStartFrom: 6.0,
      transition: "zoom_blur",
      hookPhrase1: "Ainda comprando peça sem olhar o grupo",
      hookPhrase2: "olha o que acabou de cair hoje",
      midLabel1: "Mesmo produto, preço de distribuidor",
      midLabel2: "Seleção diária verificada",
      barraTexto: "Vagas de hoje abertas no botão",
      ctaStyle: "barra_branca",
      ctaText: "toca aqui embaixo 👇",
      selfAiDisclosure: true,
      typography: {
        fontFamily: "Sora",
        fontSize: 52,
        color: "#FFFFFF",
        strokeWidth: 7,
        glow: "cyan",
        tiktokBox: false,
        animation: "pop_letter",
      },
      layout: { topoLegendaY: 350, barraTopY: 1390, fadeFromBlack: false },
      voice: {
        mode: "elevenlabs",
        voiceId: "jonas",
        deepFilterNet: false,
        ultimaTomada: false,
        whisperAlign: true,
        stability: 0.48,
        style: 0.52,
      },
      audio: {
        trackId: "shooting-stars",
        dropSec: 3.4,
        musicOnlyOnDrop: true,
        duckingDb: -9,
        masterLufs: -14.0,
        truePeakDbfs: -1.1,
      },
    },
  ];
}
