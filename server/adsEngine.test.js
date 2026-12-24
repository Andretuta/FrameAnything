import test from "node:test";
import assert from "node:assert/strict";
import {
  allowedFontsForTemplate,
  antiSlopLint,
  applyAutoFix,
  buildMetaCopyAndUtm,
  buildSeedancePrompt,
  detectAndromedaDuplicates,
  evaluateAllGates,
  generateAndromedaBatch,
  policyLint,
  privacyRightsGate,
  technicalQaGate,
} from "../shared/adsEngine.js";

const SAMPLE_CLIPS = [
  { id: "P-01", nome: "Garagem Moto Pexels", prefixo: "P", autorizadoAds: true },
  { id: "X-01", nome: "Repost X Viral", prefixo: "X", autorizadoAds: false },
  { id: "H-01", nome: "Higgsfield Hook Capacete", prefixo: "H", autorizadoAds: true },
];

const SAMPLE_PROOFS = [
  { id: "proof-ok", nome: "Grupo Motos (Mascarado)", cobrirTelefones: true },
  { id: "proof-raw", nome: "Grupo Sem OCR", cobrirTelefones: false },
];

function validAd(overrides = {}) {
  return {
    id: "ad-1",
    code: "AD-01",
    nome: "AdNarrado Garagem",
    nivel: 2,
    template: "AdNarrado",
    awareness: "Dor",
    framework: "PAS",
    destination: "meta_ads",
    clipId: "P-01",
    proofId: "proof-ok",
    hookPhrase1: "Parei de pagar caro na oficina",
    hookPhrase2: "olha o preço que caiu hoje",
    midLabel1: "Oferta real verificada",
    midLabel2: "Direto da loja oficial",
    barraTexto: "Grupo de ofertas aberto hoje",
    ctaStyle: "barra_branca",
    ctaText: "toca aqui embaixo 👇",
    selfAiDisclosure: false,
    typography: { fontFamily: "Baloo 2", fontSize: 56, strokeWidth: 9 },
    layout: { topoLegendaY: 340, barraTopY: 1380, fadeFromBlack: false },
    voice: { mode: "minha_voz" },
    audio: { masterLufs: -14.0, truePeakDbfs: -1.2 },
    ...overrides,
  };
}

test("mode-lock restricts Native BR templates to 4 approved fonts and unlocks studio fonts for Level 3-5", () => {
  const nativeFonts = allowedFontsForTemplate("AdNarrado").map(f => f.id);
  assert.deepEqual(nativeFonts, ["Baloo 2", "Titan One", "TikTok Sans", "Arimo"]);

  const studioFonts = allowedFontsForTemplate("HiggsfieldHybrid").map(f => f.id);
  assert.ok(studioFonts.includes("Sora"));
  assert.ok(studioFonts.includes("Anton"));
});

test("antiSlopLint flags blacklisted terms, artificial separators, excessive ALL CAPS, long lines, and blocked native fonts", () => {
  const dirty = validAd({
    hookPhrase1: "Segredo revelado — destrave agora",
    hookPhrase2: "TUDO ISSO AQUI AGORA MESMO HOJE",
    midLabel1: "uma frase com mais de nove palavras para estourar o limite da tela",
    typography: { fontFamily: "Sora", fontSize: 56, strokeWidth: 9 },
  });

  const res = antiSlopLint(dirty);
  assert.equal(res.status, "BLOCK");
  const codes = new Set(res.issues.map(i => i.code));
  assert.ok(codes.has("SLOP_TERM"));
  assert.ok(codes.has("ARTIFICIAL_SEPARATOR"));
  assert.ok(codes.has("ALL_CAPS_STREAK"));
  assert.ok(codes.has("LINE_TOO_LONG"));
  assert.ok(codes.has("FONT_LOCK_VIOLATION"));
});

test("policyLint catches personal attributes, absolute promises, fake LINK pill in paid ads, and missing AI disclosure", () => {
  const risky = validAd({
    hookPhrase1: "Você está quebrado e cansado de pagar caro",
    hookPhrase2: "desconto garantido 100% hoje",
    ctaStyle: "link_pill",
    ctaText: "🔗 LINK NA BIO",
    clipId: "H-01",
    selfAiDisclosure: false,
  });

  const res = policyLint(risky);
  assert.equal(res.status, "BLOCK");
  const codes = new Set(res.issues.map(i => i.code));
  assert.ok(codes.has("PERSONAL_ATTRIBUTE"));
  assert.ok(codes.has("ABSOLUTE_PROMISE"));
  assert.ok(codes.has("FAKE_CLICKABLE_CTA"));
  assert.ok(codes.has("MISSING_AI_DISCLOSURE"));

  // Organic mode allows link pill when there are no policy violations
  const organic = validAd({
    destination: "organico",
    ctaStyle: "link_pill",
    ctaText: "🔗 LINK NA BIO",
  });
  assert.equal(policyLint(organic).status, "PASS");
});

test("privacyRightsGate and technicalQaGate enforce OCR masking, ad clip license, safe zone, LUFS, and Frame 0", () => {
  const badPrivacy = validAd({ clipId: "X-01", proofId: "proof-raw" });
  const pRes = privacyRightsGate(badPrivacy, SAMPLE_CLIPS, SAMPLE_PROOFS);
  assert.equal(pRes.status, "BLOCK");
  assert.equal(pRes.issues.length, 2);

  const badTech = validAd({
    layout: { topoLegendaY: 120, barraTopY: 1700, fadeFromBlack: true },
    audio: { masterLufs: -11.0, truePeakDbfs: -0.3 },
  });
  const tRes = technicalQaGate(badTech);
  assert.equal(tRes.status, "BLOCK");
  assert.equal(tRes.issues.length, 5);
});

test("applyAutoFix repairs blocked creative so all 4 export gates pass", () => {
  const broken = validAd({
    hookPhrase1: "Segredo revelado — destrave agora",
    ctaStyle: "link_pill",
    ctaText: "🔗 LINK NA BIO",
    clipId: "H-01",
    selfAiDisclosure: false,
    typography: { fontFamily: "Anton" },
    layout: { topoLegendaY: 100, barraTopY: 1650, fadeFromBlack: true },
    audio: { masterLufs: -18.0, truePeakDbfs: -0.2 },
  });

  const before = evaluateAllGates(broken, SAMPLE_CLIPS, SAMPLE_PROOFS);
  assert.equal(before.status, "BLOCK");

  const fixed = applyAutoFix(broken);
  const after = evaluateAllGates(fixed, SAMPLE_CLIPS, SAMPLE_PROOFS);
  assert.equal(after.status, "PASS");
  assert.equal(after.canExport, true);
});

test("generateAndromedaBatch builds 5 distinct angles with zero Andromeda duplicate alerts", () => {
  const batch = generateAndromedaBatch("Acessórios de Moto", 0);
  assert.equal(batch.length, 5);
  const dupes = detectAndromedaDuplicates(batch);
  assert.equal(dupes.length, 0);

  // Duplicating one card with tiny cosmetic tweak triggers duplicate warning
  const clone = { ...batch[0], id: "clone-1", code: "AD-06", hookPhrase1: "Olha o preço que caiu hoje" };
  const dupesAfterClone = detectAndromedaDuplicates([...batch, clone]);
  assert.ok(dupesAfterClone.length >= 1);
});

test("buildSeedancePrompt and buildMetaCopyAndUtm generate complete structured outputs", () => {
  const prompt = buildSeedancePrompt({ sujeito: "Mecânico em oficina" });
  assert.ok(prompt.includes("Mecânico em oficina"));
  assert.ok(prompt.includes("9:16"));

  const meta = buildMetaCopyAndUtm(validAd(), { slug: "motos-maio" });
  assert.ok(meta.utmUrl.includes("utm_campaign=motos-maio"));
  assert.ok(meta.headline1.length > 0);
  assert.ok(meta.textoLongo.includes("Saiba Mais") || meta.textoCurto.includes("Saiba Mais"));
});

test("applyAutoFix keeps allowed CTA text and replaces only the violating field", () => {
  const ad = validAd({ ctaText: "chama a gente no direct", barraTexto: "Veja o link na descrição" });
  const fixed = applyAutoFix(ad);
  assert.equal(fixed.ctaStyle, ad.ctaStyle);
  assert.equal(fixed.ctaText, ad.ctaText);
  assert.equal(fixed.barraTexto, ad.barraTexto);

  const fake = applyAutoFix({ ...ad, barraTexto: "LINK NA BIO" });
  assert.equal(fake.barraTexto, "Toque em Saiba Mais para entrar");
  assert.equal(fake.ctaText, ad.ctaText);
});

test("applyAutoFix breaks every capital streak that the lint reports", () => {
  for (const [ctaText, corrigido] of [
    ["CHAMA NO ZAP AGORA", "CHAMA NO zap agora"],
    ["COMPRE A MOTO NOVA", "COMPRE A MOTO nova"],
    ["LEVE 3 MOTOS JÁ", "LEVE 3 MOTOS já"],
    ["Chama no ZAP", "Chama no ZAP"],
  ]) {
    const fixed = applyAutoFix(validAd({ ctaText }));
    assert.equal(fixed.ctaText, corrigido);
    assert.deepEqual(antiSlopLint(fixed).issues.filter(i => i.code === "ALL_CAPS_STREAK"), [], ctaText);
  }
});

test("buildMetaCopyAndUtm adds UTM respecting an existing query and anchor", () => {
  for (const [id, content] of [["camp-local", "ad-01"], ["outra", "ad-01_pas"]]) {
    for (const [landingUrl, antes, depois] of [
      ["loja.com/motos", "loja.com/motos?", ""],
      ["loja.com/motos?a=1", "loja.com/motos?a=1&", ""],
      ["loja.com/motos?a=1#oferta", "loja.com/motos?a=1&", "#oferta"],
    ]) {
      const { utmUrl } = buildMetaCopyAndUtm(validAd(), { id, slug: "maio", landingUrl });
      assert.equal(utmUrl,
        `${antes}utm_source=meta_ads&utm_medium=paid_social&utm_campaign=maio&utm_content=${content}${depois}`);
    }
  }
});
