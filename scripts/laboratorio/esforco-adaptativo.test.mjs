import test from "node:test";
import assert from "node:assert/strict";
import { proporEsforco, congelarEscolha, compararRodadas } from "./esforco-adaptativo.mjs";

const modelo = { ia: "conta-a", modelo: "modelo-x", esforcos: ["low", "medium", "high"], esforcoPadrao: "medium" };
const escolha = { ia: "conta-a", modelo: "modelo-x", esforco: "", permissao: "leitura" };
const simples = { ajusteConhecido: true, partes: 1 };
const complexo = { ajusteConhecido: false, partes: 4 };
const propor = o => proporEsforco({ optIn: true, escolha, modelo, trabalho: simples, ...o });

test("sem opt-in nada muda; com opt-in sugere por atributos estruturais", () => {
  assert.equal(propor({ optIn: undefined }).origem, "desativado");
  assert.equal(propor({ optIn: "sim" }).esforco, "");
  assert.deepEqual({ ...propor() }, { ia: "conta-a", modelo: "modelo-x", esforco: "low", origem: "adaptativo" });
  assert.equal(propor({ trabalho: complexo }).esforco, "high");
});

test("manual sempre vence, mesmo contra a sugestão", () => {
  const p = propor({ escolha: { ...escolha, esforco: "medium" }, trabalho: complexo });
  assert.deepEqual([p.esforco, p.origem], ["medium", "manual"]);
});

test("sem catálogo, sem nível válido ou sem indicação preserva o padrão", () => {
  for (const o of [{ modelo: undefined }, { modelo: { ...modelo, esforcos: [] } }, { modelo: { ...modelo, esforcos: ["medium"] } },
    { trabalho: undefined }, { trabalho: { ajusteConhecido: true, partes: 3 } }, { trabalho: { ajusteConhecido: false, partes: 1 } },
    { trabalho: { ajusteConhecido: "sim", partes: 1 } }, { trabalho: { ajusteConhecido: true, partes: 1.5 } }]) {
    const p = propor(o);
    assert.deepEqual([p.esforco, p.origem], ["", "padrao"]);
  }
});

test("só lê atributos estruturais: texto e histórico nunca são tocados", () => {
  const trabalho = { ...simples, get texto() { throw new Error("leu texto"); }, get historico() { throw new Error("leu histórico"); } };
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = () => { throw new Error("usou rede"); };
  try { assert.equal(propor({ trabalho }).esforco, "low"); } finally { globalThis.fetch = fetchOriginal; }
});

test("recusa IA/modelo ausentes ou catálogo de outro modelo", () => {
  assert.throws(() => propor({ escolha: { ia: "conta-a" } }), /recusado/);
  assert.throws(() => propor({ escolha: undefined }), /recusado/);
  assert.throws(() => propor({ modelo: { ...modelo, modelo: "outro" } }), /outro modelo/);
});

test("a escolha congelada só troca o esforço, sem novos campos nem outro modelo", () => {
  const nova = congelarEscolha(escolha, propor());
  assert.deepEqual({ ...nova }, { ...escolha, esforco: "low" });
  assert.deepEqual(Object.keys(nova), Object.keys(escolha));
  assert.ok(Object.isFrozen(nova));
  assert.equal(escolha.esforco, "");
  assert.equal(congelarEscolha(escolha, propor({ trabalho: undefined })), escolha);
  const manual = { ...escolha, esforco: "high" };
  assert.equal(congelarEscolha(manual, propor()), manual);
  assert.throws(() => congelarEscolha({ ...escolha, modelo: "outro" }, propor()), /outro modelo/);
  const semCampo = { ia: "conta-a", modelo: "modelo-x" };
  assert.throws(() => congelarEscolha(semCampo, proporEsforco({ optIn: true, escolha: semCampo, modelo, trabalho: simples })), /esforco/);
});

const braco = (ttfpMs, nota) => ({ ttfpMs, nota, verificadaPor: "testador-1" });
const rodada = (n, extra = {}) => ({ rodada: n, cenario: "cenario-01", conta: "ficticia-01", modelo: "modelo-x", origem: "real",
  padrao: braco(1000, 4), adaptativo: braco(800 - n, 4), ...extra });
const cinco = extra => [1, 2, 3, 4, 5].map(n => rodada(n, extra));

test("comparação pareada real declara ganho só com tempo menor e qualidade preservada", () => {
  const r = compararRodadas(cinco());
  assert.deepEqual({ ...r }, { conclusivo: true, rodadas: 5, medianaTempoMs: -203, medianaNota: 0, maisRapidas: 5, ganho: true });
  const pior = cinco().map(x => ({ ...x, adaptativo: braco(500, 2) }));
  assert.equal(compararRodadas(pior).ganho, false);
  const lento = cinco().map(x => ({ ...x, adaptativo: braco(1200, 4) }));
  assert.equal(compararRodadas(lento).ganho, false);
});

test("simulação nunca vira ganho", () => {
  const rs = cinco(); rs[2] = rodada(3, { origem: "simulada" });
  assert.deepEqual({ ...compararRodadas(rs) }, { conclusivo: false, motivo: "simulacao", ganho: false });
});

test("recusa dados incompletos ou incompatíveis", () => {
  const sem = (i, f) => { const rs = cinco(); rs[i] = f(rs[i]); return rs; };
  const casos = [
    cinco().slice(0, 4), undefined, [],
    sem(1, r => ({ ...r, conta: "ficticia-02" })), sem(1, r => ({ ...r, cenario: "cenario-02" })), sem(1, r => ({ ...r, modelo: "outro" })),
    sem(0, r => ({ ...r, conta: "joao@exemplo.com" })), sem(0, r => ({ ...r, cenario: "Pedido do João sobre vídeo" })),
    sem(0, r => ({ ...r, origem: "talvez" })), sem(1, r => ({ ...r, rodada: 1 })),
    sem(2, r => ({ ...r, adaptativo: undefined })), sem(2, r => ({ ...r, padrao: braco(0, 4) })),
    sem(2, r => ({ ...r, padrao: braco(NaN, 4) })), sem(2, r => ({ ...r, adaptativo: braco(500, 6) })),
    sem(2, r => ({ ...r, adaptativo: braco(500, 3.5) })), sem(2, r => ({ ...r, adaptativo: { ttfpMs: 500, nota: 4 } })),
    sem(2, r => ({ ...r, adaptativo: { ...braco(500, 4), verificadaPor: "" } })),
  ];
  for (const c of casos) assert.throws(() => compararRodadas(c), /recusado/);
});
