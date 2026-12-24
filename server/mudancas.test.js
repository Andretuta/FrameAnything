import test from "node:test";
import assert from "node:assert/strict";
import { juntarMudancas, criarFilaEdicao } from "../interface/src/studio/mudancas.js";
import { patchVariation } from "../interface/src/telas/estudio/studioApi.js";

test("junta campos diferentes", () => assert.deepEqual(juntarMudancas({ hookPhrase1: "a" }, { ctaText: "b" }), { hookPhrase1: "a", ctaText: "b" }));
test("mais novo ganha no mesmo campo", () => assert.deepEqual(juntarMudancas({ nome: "a" }, { nome: "b" }), { nome: "b" }));
test("mescla os quatro grupos por dentro", () => {
  for (const k of ["typography", "layout", "voice", "audio"]) {
    assert.deepEqual(juntarMudancas({ [k]: { fontSize: 54 } }, { [k]: { color: "#fff" } }),
      { [k]: { fontSize: 54, color: "#fff" } });
  }
});
test("aceita primeiro valor nulo", () => assert.deepEqual(juntarMudancas(null, { nome: "a" }), { nome: "a" }));
test("não altera as entradas", () => {
  const a = Object.freeze({ voice: Object.freeze({ a: 2 }) });
  const b = Object.freeze({ voice: Object.freeze({ b: 3 }) });
  assert.deepEqual(juntarMudancas(a, b), { voice: { a: 2, b: 3 } });
});
test("fila junta edições rápidas e mantém variações separadas ao sair", async () => {
  const chamadas = [];
  const fila = criarFilaEdicao(async (id, patch) => chamadas.push({ id, patch }));
  fila.editar("a", { hookPhrase1: "a" });
  fila.editar("a", { hookPhrase2: "b" });
  fila.editar("b", { hookPhrase1: "c" });
  await fila.enviarTudo();
  assert.deepEqual(chamadas, [{ id: "a", patch: { hookPhrase1: "a", hookPhrase2: "b" } }, { id: "b", patch: { hookPhrase1: "c" } }]);
  assert.equal(fila.pendente("a"), null);
});
test("uma resposta atrasada nunca substitui digitação posterior e não há envios concorrentes", async () => {
  const respostas = [], eventos = [];
  const fila = criarFilaEdicao(() => new Promise(resolve => respostas.push(resolve)));
  fila.assinar("a", e => eventos.push(e));
  fila.editar("a", { nome: "1" });
  const fim = fila.enviar("a");
  fila.editar("a", { nome: "2" });
  fila.enviar("a");
  assert.equal(respostas.length, 1);
  respostas[0]({ state: "antigo" });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(respostas.length, 2);
  respostas[1]({ state: "novo" });
  await fim;
  assert.deepEqual(eventos.filter(e => e.state).map(e => e.state), ["novo"]);
});
test("erro devolve o enviado por baixo da edição nova e permite tentar de novo", async () => {
  let falhar;
  const chamadas = [];
  const fila = criarFilaEdicao((id, patch) => {
    chamadas.push(patch);
    return chamadas.length === 1 ? new Promise((_, rejeitar) => { falhar = rejeitar; }) : Promise.resolve({});
  });
  fila.editar("a", { hookPhrase1: "a", voice: { style: 0.2, voiceId: "Jonas" } });
  const p = fila.enviar("a");
  fila.editar("a", { voice: { style: 0.5 } });
  falhar(new Error("offline"));
  assert.equal(await p, false);
  assert.deepEqual(fila.pendente("a"), { hookPhrase1: "a", voice: { style: 0.5, voiceId: "Jonas" } });
  assert.equal(await fila.enviar("a"), true);
  assert.equal(chamadas.length, 2);
  assert.equal(fila.pendente("a"), null);
});

test("montagem acima do limite do navegador salva sem keepalive", async t => {
  const envios = [];
  t.mock.method(globalThis, "fetch", async (_, opcoes) => {
    envios.push(opcoes);
    return { ok: true, json: async () => ({}) };
  });
  // 35 mil caracteres acentuados são 70 mil bytes: contar caracteres deixaria passar.
  const grande = { nome: "ã".repeat(35_000) };
  await patchVariation("a", { nome: "ação" });
  await patchVariation("a", grande);
  assert.deepEqual(envios.map(e => e.keepalive), [true, false]);
  assert.equal(envios[1].body, JSON.stringify(grande));
});

test("a fila acusa a edição que falhou até conseguir salvar", async () => {
  let offline = true;
  const fila = criarFilaEdicao(async () => { if (offline) throw new Error("offline"); return {}; });
  fila.editar("a", { nome: "a" });
  await fila.enviar("a");
  assert.equal(fila.temErro(), true);
  fila.editar("a", { nome: "b" });
  assert.equal(fila.temErro(), true);
  offline = false;
  await fila.enviar("a");
  assert.equal(fila.temErro(), false);
});
