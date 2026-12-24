import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { criarAdsStore } from "./adsStore.js";
import { criarDirecao } from "./direcaoCriativa.js";
import { pedidoOrbital } from "./exemploProducaoTeste.js";
import { iniciarProducao, passo, lerProducao } from "./producao.js";

const dados = () => criarDirecao(criarAdsStore(), pedidoOrbital());
const inicio = (cid = randomUUID()) => iniciarProducao(cid, randomUUID(), dados());
const recibo = (resumo = "Hora alterada") => ({ tipo: "edicao", resumo });
const comTexto = (p, texto) => {
  const entrada = structuredClone(p.entrada);
  entrada.plano.cenas[1].texto = texto;
  return entrada;
};
const status = n => e => e.status === n;

test("retoma o último plano válido sem depender das dez propostas", () => {
  const cid = randomUUID(), id = randomUUID();
  const p = iniciarProducao(cid, id, dados());
  const q = passo(p, { tipo: "prever", revisao: 1 });
  assert.deepEqual([p.fase, p.revisao, q.fase, q.revisao], ["rascunho", 1, "previa", 2]);
  assert.throws(() => passo(q, { tipo: "prever", revisao: 1 }), status(409));
  assert.equal(lerProducao(p, cid).fase, "interrompida");
  assert.equal(lerProducao(q, cid).fase, "previa");
  assert.equal(lerProducao(q, randomUUID()), null);
  assert.equal(lerProducao({ ...q, v: 99 }, cid), null);
  assert.equal(lerProducao({ ...q, entrada: { ...q.entrada, plano: {} } }, cid), null);
  assert.equal(q.producaoId, id);
});

test("o registro nasce completo e fechado, sem créditos nem arquivos", () => {
  const cid = randomUUID(), rid = randomUUID(), d = dados();
  const p = iniciarProducao(cid, rid, { ...d, arquivo: "C:/privado.png" });
  assert.deepEqual(Object.keys(p).sort(),
    ["conversaId", "direcao", "entrada", "fase", "formatos", "producaoId", "recibos", "revisao", "v", "vinculos"]);
  assert.deepEqual([p.v, p.conversaId, p.producaoId, p.revisao, p.fase], [1, cid, rid, 1, "rascunho"]);
  assert.deepEqual([p.vinculos, p.recibos, p.formatos], [[], [], ["9:16", "4:5"]]);
  assert.equal(p.direcao.creditos, 0);
  assert.throws(() => iniciarProducao("x", rid, d), status(400));
  assert.throws(() => iniciarProducao(cid, "x", d), status(400));
  assert.throws(() => iniciarProducao(cid, rid, { ...d, formatos: ["9:16", "9:16"] }), status(400));
  assert.throws(() => iniciarProducao(cid, rid, { ...d, direcao: { ...d.direcao, creditos: 1 } }), status(400));
  assert.throws(() => iniciarProducao(cid, rid, { ...d, entrada: { ...d.entrada, plano: {} } }), status(400));
});

test("cada passo devolve uma cópia nova, aumenta a revisão e nunca muda o anterior", () => {
  const p = inicio(), antes = structuredClone(p);
  const q = passo(p, { tipo: "perguntar", revisao: 1 });
  assert.deepEqual(p, antes);
  assert.deepEqual([q.fase, q.revisao], ["aguardando", 2]);
  q.entrada.plano.cenas.length = 0;
  q.direcao.conceito = "alterado fora";
  assert.deepEqual(p, antes);
  const r = passo(passo(p, { tipo: "perguntar", revisao: 1 }), { tipo: "interromper", revisao: 2 });
  assert.deepEqual(r.entrada, p.entrada);
  r.formatos.push("16:9");
  assert.deepEqual(p, antes);
  const lido = lerProducao(r, p.conversaId);
  lido.entrada.nome = "x";
  assert.notEqual(r.entrada.nome, "x");
});

test("editar mantém o rascunho, guarda a prévia anterior para comparar e registra um recibo público", () => {
  const p = inicio();
  const e1 = passo(p, { tipo: "editar", revisao: 1, entrada: comTexto(p, "Hoje, 21h"), recibo: recibo() });
  assert.deepEqual([e1.fase, e1.revisao, e1.anterior, e1.entrada.plano.cenas[1].texto], ["rascunho", 2, undefined, "Hoje, 21h"]);
  assert.equal(e1.recibos.length, 1);
  assert.deepEqual(Object.keys(e1.recibos[0]).sort(), ["id", "resumo", "revisao", "tipo"]);
  assert.equal(e1.recibos[0].revisao, 2);
  const v = passo(e1, { tipo: "prever", revisao: 2 });
  const e2 = passo(v, { tipo: "editar", revisao: 3, entrada: comTexto(v, "Hoje, 22h"), recibo: recibo("Outra hora") });
  assert.deepEqual([e2.fase, e2.revisao, e2.anterior.revisao, e2.anterior.entrada.plano.cenas[1].texto], ["rascunho", 4, 3, "Hoje, 21h"]);
  // Vários rascunhos seguidos não trocam a prévia que serve de comparação.
  const e3 = passo(e2, { tipo: "editar", revisao: 4, entrada: comTexto(e2, "Hoje, 23h"), recibo: recibo("Mais uma") });
  assert.equal(e3.anterior.revisao, 3);
  assert.equal(e3.recibos.length, 3);
  assert.equal(new Set(e3.recibos.map(r => r.id)).size, 3);
});

test("editar recusa entrada de outro vídeo, plano inválido, campos extras e recibo malformado", () => {
  const p = inicio();
  const ok = comTexto(p, "Hoje, 21h");
  const falha = (muda, codigo = 400) => assert.throws(() => passo(p, { tipo: "editar", revisao: 1, entrada: ok, recibo: recibo(), ...muda }), status(codigo));
  falha({ entrada: { ...ok, id: "ad-01" } });
  falha({ entrada: { ...ok, plano: { ...ok.plano, instancia: randomUUID() } } });
  falha({ entrada: { ...ok, plano: {} } });
  falha({ entrada: { ...ok, caminho: "C:/x.mp4" } });
  falha({ entrada: { ...ok, tempo: 99 } });
  falha({ entrada: { ...ok, ponto: { x: 1 } } });
  falha({ entrada: undefined });
  falha({ recibo: undefined });
  falha({ recibo: { ...recibo(), caminho: "C:/x" } });
  falha({ recibo: { tipo: "edicao", resumo: "" } });
  falha({ recibo: { tipo: "tecnica", resumo: "Efeito" } });
  falha({ recibo: { tipo: "edicao", resumo: "x", tecnica: { skillId: "a" } } });
  falha({ revisao: 7 }, 409);
  falha({ vinculos: Array(11).fill(0).map((_, i) => ({ id: "s" + i, nome: "S", licenca: "MIT", revisao: "1", operacoes: [] })) });
  falha({ vinculos: [{ id: "a", nome: "S", licenca: "MIT", revisao: "1", operacoes: [], extra: 1 }] });
  const t = passo(p, { tipo: "editar", revisao: 1, entrada: ok,
    recibo: { tipo: "tecnica", resumo: "Efeito aplicado",
      tecnica: { skillId: "cinetic-studio", revisao: "1", operacao: "efeito", cenaId: "c2", efeito: "pulso", licenca: "MIT" } },
    vinculos: [{ id: "cinetic-studio", nome: "Cinetic", licenca: "MIT", revisao: "1", operacoes: ["efeito"] }] });
  assert.equal(t.recibos[0].tecnica.efeito, "pulso");
  assert.deepEqual(t.vinculos.map(v => v.id), ["cinetic-studio"]);
  falha({ vinculos: [t.vinculos[0], t.vinculos[0]] });
});

test("guarda só os 32 recibos mais recentes", () => {
  let p = inicio();
  for (let i = 0; i < 40; i++) {
    p = passo(p, { tipo: "editar", revisao: p.revisao, entrada: comTexto(p, "Hora " + i), recibo: recibo("Passo " + i) });
  }
  assert.equal(p.recibos.length, 32);
  assert.deepEqual([p.recibos[0].resumo, p.recibos.at(-1).resumo], ["Passo 8", "Passo 39"]);
  assert.ok(lerProducao(p, p.conversaId));
});

test("perguntar, interromper, retomar e descartar seguem a tabela de estados", () => {
  const p = inicio();
  const a = passo(p, { tipo: "perguntar", revisao: 1 });
  assert.equal(a.fase, "aguardando");
  assert.throws(() => passo(a, { tipo: "perguntar", revisao: 2 }), status(409));
  assert.equal(lerProducao(a, p.conversaId).fase, "aguardando");
  const i = passo(a, { tipo: "interromper", revisao: 2 });
  assert.equal(i.fase, "interrompida");
  assert.throws(() => passo(i, { tipo: "prever", revisao: 3 }), status(409));
  assert.throws(() => passo(i, { tipo: "editar", revisao: 3, entrada: i.entrada, recibo: recibo() }), status(409));
  assert.equal(lerProducao(i, p.conversaId).fase, "interrompida");
  const r = passo(i, { tipo: "retomar", revisao: 3 });
  assert.deepEqual([r.fase, r.revisao], ["rascunho", 4]);
  assert.throws(() => passo(r, { tipo: "retomar", revisao: 4 }), status(409));
  // Sem comparação anterior, descartar encerra a produção.
  const d = passo(r, { tipo: "descartar", revisao: 4 });
  assert.equal(d.fase, "descartada");
  for (const tipo of ["prever", "perguntar", "interromper", "retomar", "descartar", "salvar"]) {
    assert.throws(() => passo(d, { tipo, revisao: 5 }), status(409), tipo);
  }
});

test("descartar volta à prévia anterior quando há comparação", () => {
  const p = inicio();
  const v = passo(p, { tipo: "prever", revisao: 1 });
  const e = passo(v, { tipo: "editar", revisao: 2, entrada: comTexto(v, "Hoje, 21h"), recibo: recibo() });
  const d = passo(e, { tipo: "descartar", revisao: 3 });
  assert.deepEqual([d.fase, d.revisao, d.anterior], ["previa", 4, undefined]);
  assert.deepEqual(d.entrada, p.entrada);
  assert.deepEqual(d.recibos, p.recibos);
});

test("descartar após reabrir recupera só as técnicas e os vínculos da revisão correta", () => {
  const p = inicio();
  const ficha = id => ({ id, nome: id, revisao: "1", licenca: "MIT", operacoes: [] });
  const primeira = passo(p, { tipo: "editar", revisao: 1, entrada: p.entrada, recibo: recibo("A"), vinculos: [ficha("A")] });
  const v = passo(primeira, { tipo: "prever", revisao: 2 });
  const e = passo(v, { tipo: "editar", revisao: 3, entrada: comTexto(v, "Hoje, 21h"), recibo: recibo("B"), vinculos: [ficha("B")] });
  const r = lerProducao(e, p.conversaId);
  assert.equal(r.fase, "interrompida");
  const d = passo(r, { tipo: "descartar", revisao: 4 });
  assert.deepEqual(d.vinculos, v.vinculos);
  assert.deepEqual(d.recibos, v.recibos);
  assert.deepEqual(d.entrada, v.entrada);
  for (const editar of [
    a => { a.entrada.id = "ad-13"; }, a => { a.entrada.plano.instancia = randomUUID(); },
    a => { a.recibos[0].revisao = 4; }, a => { a.vinculos.push(a.vinculos[0]); },
  ]) {
    const outro = structuredClone(e);
    editar(outro.anterior);
    assert.equal(lerProducao(outro, p.conversaId), null);
  }
});

test("recusa tipos de evento ambíguos e endereços em edições", () => {
  const p = inicio();
  for (const tipo of [["editar"], ["descartar"], new String("editar")])
    assert.throws(() => passo(p, { tipo, revisao: 1 }), status(400));
  const entrada = comTexto(p, "Veja C:/privado/teste.mp4");
  assert.throws(() => passo(p, { tipo: "editar", revisao: 1, entrada, recibo: recibo() }), status(400));
  assert.equal(lerProducao({ ...p, entrada }, p.conversaId), null);
});

test("salvar só sai de uma prévia e guarda o vínculo com a cópia criada", () => {
  const p = inicio(), pedidoId = randomUUID();
  const salvar = revisao => ({ tipo: "salvar", revisao, vinculo: { pedidoId, id: "ad-07", versao: "abc123" } });
  assert.throws(() => passo(p, salvar(1)), status(409));
  const v = passo(p, { tipo: "prever", revisao: 1 });
  for (const vinculo of [undefined, { pedidoId, id: "ad-07" }, { pedidoId: "x", id: "ad-07", versao: "a" },
    { pedidoId, id: "../x", versao: "a" }, { pedidoId, id: "ad-07", versao: "a", extra: 1 }]) {
    assert.throws(() => passo(v, { ...salvar(2), vinculo }), status(400));
  }
  const s = passo(v, salvar(2));
  assert.deepEqual([s.fase, s.revisao], ["salva", 3]);
  assert.deepEqual(s.vinculoSalvo, { pedidoId, producaoId: p.producaoId, revisao: 2, id: "ad-07", versao: "abc123" });
  assert.deepEqual(lerProducao(s, p.conversaId), s);
  assert.equal(lerProducao({ ...s, vinculoSalvo: undefined }, p.conversaId), null);
  assert.equal(lerProducao({ ...v, vinculoSalvo: s.vinculoSalvo }, p.conversaId), null);
  assert.throws(() => passo(s, { tipo: "editar", revisao: 3, entrada: s.entrada, recibo: recibo() }), status(409));
});

test("a leitura recusa qualquer registro fora do contrato sem lançar erro", () => {
  const v = passo(inicio(), { tipo: "prever", revisao: 1 }), cid = v.conversaId;
  assert.deepEqual(lerProducao(v, cid), v);
  const circular = { ...v };
  circular.eu = circular;
  const ruins = [null, undefined, 0, "texto", [], circular,
    { ...v, extra: 1 }, { ...v, conversaId: "x" }, { ...v, producaoId: "x" }, { ...v, revisao: 0 }, { ...v, revisao: 1.5 },
    { ...v, fase: "pronta" }, { ...v, formatos: [] }, { ...v, formatos: ["9:16", "9:16"] }, { ...v, formatos: ["4K"] },
    { ...v, direcao: { ...v.direcao, creditos: 1 } }, { ...v, direcao: { ...v.direcao, url: "https://x" } },
    { ...v, entrada: { ...v.entrada, versao: undefined } }, { ...v, entrada: { ...v.entrada, caminho: "C:/x" } },
    { ...v, entrada: { ...v.entrada, tempo: -1 } }, { ...v, anterior: { revisao: 1 } },
    { ...v, anterior: { revisao: 9, entrada: v.entrada } },
    { ...v, vinculos: [{ id: "a" }] }, { ...v, recibos: Array(33).fill({ id: randomUUID(), revisao: 1, tipo: "edicao", resumo: "x" }) },
    { ...v, recibos: [{ id: randomUUID(), revisao: 9, tipo: "edicao", resumo: "x" }] },
    JSON.parse('{"__proto__":{"admin":true}}')];
  for (const [i, x] of ruins.entries()) assert.equal(lerProducao(x, cid), null, "caso " + i);
});

test("o pior caso permitido pelos campos cabe com folga no limite de 512 KiB", () => {
  const v = passo(inicio(), { tipo: "prever", revisao: 1 });
  const cena = i => ({ ...v.entrada.plano.cenas[0], id: "c" + i, nota: "n".repeat(500), texto: "ç".repeat(350) });
  const cheia = () => {
    const e = structuredClone(v.entrada);
    e.plano.cenas = Array.from({ length: 30 }, (_, i) => cena(i + 1));
    e.nome = "ç".repeat(200);
    e.plano.direcao = "ç".repeat(1600);
    return e;
  };
  const pior = { ...v, revisao: 40, entrada: cheia(), anterior: { revisao: 39, entrada: cheia() },
    direcao: { ...v.direcao, conceito: "ç".repeat(240), hipoteses: Array(5).fill("ç".repeat(160)) },
    vinculos: Array.from({ length: 10 }, (_, i) => ({ id: "skill-" + i, nome: "ç".repeat(180), licenca: "L".repeat(100),
      revisao: "r".repeat(100), operacoes: Array.from({ length: 16 }, (_, j) => "op" + j) })),
    recibos: Array.from({ length: 32 }, () => ({ id: randomUUID(), revisao: 40, tipo: "tecnica", resumo: "ç".repeat(240),
      tecnica: { skillId: "s".repeat(100), revisao: "r".repeat(100), operacao: "o".repeat(100), cenaId: "c".repeat(100), efeito: "e".repeat(100), licenca: "l".repeat(100) } })) };
  const lido = lerProducao(pior, v.conversaId);
  assert.ok(lido);
  assert.ok(Buffer.byteLength(JSON.stringify(lido)) < 512 * 1024 / 2);
});

test("uma produção só pode criar cópia, nunca reabrir um alvo existente do disco", () => {
  const p = inicio();
  p.entrada.id = "ad-01";
  assert.equal(lerProducao(p, p.conversaId), null);
  assert.throws(() => iniciarProducao(p.conversaId, p.producaoId, p), e => e.status === 400);
});
