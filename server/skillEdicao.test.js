import assert from "node:assert/strict";
import test from "node:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pastaTemporaria } from "./apoioTeste.js";
import { criarSkillsVideo, FORMATO } from "./skillsVideo.js";
import { acoesSkills } from "./ia/skills.js";

const id = "edit-by-handoff";
const abrir = pasta => criarSkillsVideo({ pasta, incluirCinetic: true, incluirEdicao: true });
test("a instalação limpa oferece os guias distribuídos e os dois cadernos à IA, sem ações", t => {
  const pasta = pastaTemporaria(t);
  const repo = abrir(pasta);
  assert.equal(repo.listar().total, 4);
  const acoes = acoesSkills(repo);
  const buscar = busca => acoes.find(a => a.nome === "buscar_skills").executar({ busca }).dados.itens;
  for (const termo of ["edit-by-handoff", "sound bridges", "ritmo", "launch", "cortes"]) {
    const item = buscar(termo).find(x => x.id === id);
    assert.equal(item?.categoria, "montagem", termo);
    assert.deepEqual(item.operacoes, []);
  }
  const curta = buscar("eight minutes").find(x => x.id === "eight-minutes");
  assert.equal(curta?.categoria, "imagem");
  assert.match(repo.detalhes("eight-minutes").texto, /# Style guide/);
  for (const [estilo, guia] of [["turner.eight-minutes", "eight-minutes"], ["frameanything.cut-by-cut", id]])
    assert.equal(repo.estilos().find(e => e.id === estilo).skillId, guia);
  const ler = args => acoes.find(a => a.nome === "ler_skill").executar({ id, ...args }).dados;
  const guia = ler({});
  assert.equal(guia.licenca, "Própria");
  assert.match(guia.referencia, /Cut by Cut/);
  assert.deepEqual(guia.arquivos.map(g => g.nome), ["references/brief.md", "references/decisoes.md"]);
  const brief = ler({ arquivo: guia.arquivos[0].id });
  assert.match(brief.referencia, /watch with sound on/);
  const parte = ler({ arquivo: "references/decisoes.md" });
  assert.ok(parte.proximo > 0);
  const fim = ler({ arquivo: "references/decisoes.md", inicio: parte.proximo });
  assert.ok(fim.referencia.length > 0 && !fim.proximo);
  assert.equal(repo.script(id, "../SKILL.md"), null);
  assert.deepEqual(repo.detalhes(id).scripts, []);
  assert.equal(criarSkillsVideo({ pasta, emPreparo: true }).listar().total, 0);
});

test("uma ficha local homônima mantém seus direitos, sem receber os guias da versão distribuída", t => {
  const pasta = pastaTemporaria(t);
  writeFileSync(join(pasta, "indice.json"), JSON.stringify({ formato: FORMATO, itens: [
    { id, nome: id, origem: "local", licenca: "Proprietária", status: "bloqueada", scripts: [] },
  ] }));
  const repo = abrir(pasta);
  const ficha = repo.detalhes(id);
  assert.equal(ficha.status, "bloqueada");
  assert.equal(ficha.texto, "");
  assert.equal(ficha.guias, undefined);
  assert.ok(!repo.listar({ uso: "chat" }).itens.some(item => item.id === id));
});
