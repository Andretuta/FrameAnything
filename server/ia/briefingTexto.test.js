import test from "node:test";
import assert from "node:assert/strict";
import { canalBriefing } from "./briefingTexto.js";
import { criarAcoes } from "../acoes.js";
import { criarAdsStore } from "../adsStore.js";

const prefixo = "[[ESTUDIO_BRIEFING]]";
const exemplo = { perguntas: [{ pergunta: "Que som deve aparecer?", opcoes: ["Voz", "Música"], multipla: true }] };

test("as respostas de texto continuam chegando aos poucos mesmo se o início lembrar o marcador", async () => {
  for (const pedacos of [["Texto", " " + prefixo, " sem cartão"], ["[", "[", "ESTUDO]]", " de cores"]]) {
    const mostrar = [];
    const canal = canalBriefing(e => mostrar.push(e), () => assert.fail("Não deve abrir um cartão."));
    for (const delta of pedacos) canal.receber({ tipo: "texto", delta });
    assert.ok(mostrar.length > 1);
    assert.equal(mostrar.map(e => e.delta).join(""), pedacos.join(""));
    const resultado = { texto: pedacos.join("") };
    assert.deepEqual(await canal.concluir(resultado), resultado);
  }
});

test("o marcador pode vir fragmentado, inclusive junto de espaços, sem vazar JSON no chat", async () => {
  const avisos = [], chamadas = [];
  const canal = canalBriefing(e => avisos.push(e), async dados => { chamadas.push(dados); return { ok: true }; });
  const texto = " \n" + prefixo + " " + JSON.stringify(exemplo);
  canal.receber({ tipo: "aviso", texto: "Teste" });
  for (const delta of texto) canal.receber({ tipo: "texto", delta });
  assert.deepEqual(avisos, [{ tipo: "aviso", texto: "Teste" }]);
  assert.deepEqual(await canal.concluir({ texto, ia: "pi" }), { texto: "", ia: "pi" });
  assert.deepEqual(chamadas, [exemplo]);
});

test("texto fora do contrato jamais executa outra ação nem ecoa dados recebidos", async () => {
  const ads = criarAdsStore();
  const acoes = criarAcoes({ ads });
  const antes = ads.exportar();
  for (const conteudo of ["{", "null", "x".repeat(16001), JSON.stringify(exemplo) + " texto",
    JSON.stringify({ ...exemplo, nome: "editar_campanha", args: { nome: "Privado" } }),
    JSON.stringify({ perguntas: [{ pergunta: "Privado", ferramenta: "excluir_variacao" }] })]) {
    const canal = canalBriefing(() => assert.fail("Não deve ecoar."), dados => acoes.executar("solicitar_briefing", dados));
    const texto = prefixo + conteudo;
    canal.receber({ tipo: "texto", delta: texto });
    await assert.rejects(canal.concluir({ texto }), e => e.motivo === "outro" && !e.message.includes("Privado"));
  }
  assert.deepEqual(ads.exportar(), antes);
});
