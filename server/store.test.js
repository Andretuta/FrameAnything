import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { carregarEstilosMotion, criarStore, lerNovidades, lerVersao, slugProjeto } from "./store.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("lerVersao reads VERSAO.txt version number", () => {
  const v = lerVersao(ROOT);
  assert.match(v.numero, /^\d+\.\d+\.\d+$/);
  assert.equal(v.rotulo, `v${v.numero}`);
});

test("lerNovidades parses NOVIDADES.md into version entries", () => {
  const n = lerNovidades(ROOT);
  assert.ok(n.notas.length >= 3);
  assert.ok(n.notas[0].itens.length > 0);
});

test("carregarEstilosMotion loads all 18 motion packages and vitrine demos", () => {
  const { estilos, capas, guias } = carregarEstilosMotion(ROOT);
  assert.equal(estilos.length, 18);
  assert.ok(estilos.every(e => e.id && e.nome && e.familia_nome && e.cores.length >= 4));
  assert.ok(capas["pandora.arquivo"].demo.endsWith(".mp4"));
  assert.ok(guias["pandora.arquivo"].length > 20);
});

test("store CRUD manages projects, folders, and Oraculo revisions", () => {
  const store = criarStore(ROOT);
  const inicial = store.listarProjetos({ incluirArquivados: true }).length;

  const criado = store.criarProjeto({ titulo: "Mistérios do Ártico", caracteres: 12000 });
  assert.equal(criado.nome, "misterios-do-artico");
  assert.ok(Array.isArray(criado.etapas));
  assert.equal(typeof criado.roteiro.texto, "string");
  assert.equal(store.listarProjetos({ incluirArquivados: true }).length, inicial + 1);

  store.atualizarProjeto(criado.nome, { titulo: "Mistérios do Ártico 2", pasta: "Documentários" });
  assert.equal(store.projetos.get(criado.nome).titulo, "Mistérios do Ártico 2");

  const copia = store.duplicarProjeto(criado.nome);
  assert.ok(copia.nome.startsWith("misterios-do-artico"));
  assert.notEqual(copia.nome, criado.nome);

  assert.equal(store.excluirProjeto(copia.nome), true);

  const canal = store.gravarCanalOraculo({ id: "c1", name: "Teste", revision: null });
  assert.equal(canal.revision, 1);
  assert.throws(() => store.gravarCanalOraculo({ id: "c1", name: "Conflito", revision: 0 }));
});

test("slugProjeto normalizes accents and punctuation", () => {
  assert.equal(slugProjeto("Ação & Reação: 100%!"), "acao-reacao-100");
});
