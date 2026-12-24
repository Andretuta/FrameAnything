import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import ts from "typescript";
import pt from "../interface/src/i18n/pt-BR.json" with { type: "json" };
import { locale, normalizeLocale, setLocale, studioLabel, tr } from "../interface/src/i18n/locale.js";
import { activityLabel, emSegundos, formatarTempo, quantidadeCenas } from "../interface/src/i18n/display.js";
import { lerPedido } from "../interface/src/studio/revisao.js";
import { comAnexos } from "../interface/src/studio/briefing.js";
import { api } from "../interface/src/api.js";

test("every static studio translation has the same parameters in English and Portuguese", () => {
  const base = resolve(import.meta.dirname, "../interface/src");
  const strings = new Set();
  const visit = n => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "tr" &&
        n.arguments.length && ts.isStringLiteralLike(n.arguments[0])) strings.add(n.arguments[0].text);
    ts.forEachChild(n, visit);
  };
  for (const sub of ["telas/estudio", "components/ui", "i18n", "App.jsx", "api.js"]) {
    const files = sub.endsWith(".js") || sub.endsWith(".jsx") ? [sub] :
      readdirSync(join(base, sub), { recursive: true }).filter(p => /\.[jt]sx?$/.test(p)).map(p => join(sub, p));
    for (const f of files) visit(ts.createSourceFile(f, readFileSync(join(base, f), "utf8"), ts.ScriptTarget.Latest));
  }
  assert.ok(strings.size > 1000);
  assert.deepEqual([...strings].filter(k => !Object.hasOwn(pt, k)), []);
  const slots = msg => (msg.match(/\{\d+\}/g) || []).sort();
  for (const [en, br] of Object.entries(pt)) {
    assert.ok(typeof br === "string" && br.trim(), en);
    assert.deepEqual(slots(br), slots(en), en);
  }
});

test("locale changes only presentation and the project keeps its own language", t => {
  t.after(() => setLocale("en"));
  assert.equal(normalizeLocale("pt"), "en");
  assert.equal(normalizeLocale("pt-BR"), "pt-BR");
  assert.equal(locale(), "en");
  assert.equal(studioLabel("Dossiê de Mesa"), "Desk dossier");
  assert.equal(studioLabel("Meu cliente nº 01"), "Meu cliente nº 01");
  assert.equal(activityLabel("Escrevendo 2 roteiros"), "Writing 2 scripts");
  assert.equal(activityLabel("Editando AD-06"), "Editing AD-06");
  assert.equal(activityLabel("Lendo a campanha"), "Reading the campaign");
  assert.equal(activityLabel("1 cena · 1 ponto a rever"), "1 scene · 1 item to review");
  assert.equal(activityLabel("Forma 1: o intervalo t precisa crescer."), "Shape 1 · the end time must follow the start.");
  assert.equal(activityLabel("Edição 2, forma 3: disco não usa largura."), "Edit 2, shape 3 · disco does not support largura.");
  assert.equal(activityLabel("No programa expandido: Confira o campo formas.0.x e os limites do pedido."),
    "Expanded artwork · Check the formas.0.x field and request limits.");
  assert.equal(activityLabel("Lendo meu título"), "Lendo meu título");
  assert.equal(quantidadeCenas(3), "3 scenes");
  assert.equal(formatarTempo(63.41), "01:03.4");
  assert.equal(emSegundos(0.5), "0.5 s");
  setLocale("pt-BR");
  assert.equal(studioLabel("Dossiê de Mesa"), "Dossiê de Mesa");
  assert.equal(activityLabel("Editando AD-06"), "Editando AD-06");
  assert.equal(quantidadeCenas(1), "1 cena");
  assert.equal(formatarTempo(63.41), "01:03,4");
  assert.equal(emSegundos(0.5), "0,5 s");
  assert.equal(tr("{0} scenes", "X {0} $&"), "X {0} $& cenas");
});

test("changing language keeps edit conflict handling independent of the error copy", async t => {
  t.after(() => setLocale("en"));
  const erro = "Essa montagem saiu da campanha. Você pode salvar uma cópia.";
  t.mock.method(globalThis, "fetch", async () => Response.json({ erro, code: "EDIT_CONFLICT" }, {status: 404}));
  for (const [lang, message] of [["en", "This edit is no longer in the campaign. You can save a copy."], ["pt-BR", erro]]) {
    setLocale(lang);
    await assert.rejects(api("/api/studio/chat/montagens", {}), {message, code: "EDIT_CONFLICT"});
  }
});

test("a video brief in either language ignores quoted durations, attached text and time offsets", () => {
  for (const [lang, prompt] of [["en", "Make a 5-second 2D video in 9:16."],
    ["pt-BR", "Quero um vídeo 2D de 5 segundos em 9:16."]]) {
    const text = comAnexos(prompt + "\n> Example: 9 seconds in 4:5",
      [{nome:"source.txt", texto:"3D 15s 16:9"}], lang);
    assert.match(text, lang === "en" ? /Text reference/ : /Referência de texto/);
    assert.deepEqual(lerPedido(text).metas, { segundos: 5, formato: "9:16", tecnica: "2D" });
  }
  assert.equal(lerPedido("Cut to black at 4 seconds").metas.segundos, undefined);
  assert.equal(lerPedido("Give each scene 3 seconds").metas.segundos, undefined);
  assert.equal(lerPedido("Create a 5.5 sec clip").metas.segundos, 5.5);
});
