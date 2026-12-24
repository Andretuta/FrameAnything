import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pastaTemporaria, aoEncerrar } from "../apoioTeste.js";
import { criarSkillsVideo, FORMATO } from "../skillsVideo.js";
import { acoesSkills, indiceDeSkills } from "./skills.js";
import { criarIa } from "./index.js";

const limpa = t => criarSkillsVideo({ pasta: pastaTemporaria(t), incluirCinetic: true });
function buscador(repo) {
  const acao = acoesSkills(repo).find(a => a.nome === "buscar_skills");
  return (busca, outros) => acao.executar({busca, ...outros}).dados.itens.map(x => x.id);
}

test("as duas skills distribuídas são encontráveis nos dois idiomas, sem presumir uma escolha", t => {
  const repo = limpa(t);
  const buscar = buscador(repo);
  const {itens} = acoesSkills(repo).find(a => a.nome === "buscar_skills").executar({}).dados;
  assert.deepEqual(itens.map(i => [i.id, i.integrado, i.operacoes]), [
    ["cinetic-studio", true, ["efeito"]], ["cinetic", true, []],
  ]);
  assert.deepEqual(buscar(), ["cinetic-studio","cinetic"]);
  for (const termo of ["tipografia cinética", "kinetic typography", "animação 2D", "vector motion",
    "efeito", "efeitos", "som", "áudio", "legendas", "lançamento", "launch", "vídeo", "focus", "foco", "open a seam"]) {
    assert.ok(buscar(termo).includes("cinetic-studio"), termo);
  }
  assert.ok(buscar("vector motion").includes("cinetic"));
  assert.deepEqual(buscar("Cinetic", {categoria:"remotion"}), ["cinetic"]);
  assert.deepEqual(buscar("referência inexistente zzzzz"), []);
});

test("busca relacionada usa termos da descrição, preserva títulos exatos e filtra restritas", t => {
  const pasta = pastaTemporaria(t);
  const item = (id, descricao, status="livre") => ({id, nome:id, descricao, status, licenca:"MIT",
    sha256:"a".repeat(64), bytes:10, scripts:[]});
  writeFileSync(join(pasta,"indice.json"), JSON.stringify({formato:FORMATO,itens:[
    item("coral","An edit with complementary color and a sound cue"),
    item("cor","Portraits"), item("somente","Wholesome family portrait"), item("bloqueada","Color","restrita")
  ]}));
  const repo = criarSkillsVideo({pasta});
  const buscar = buscador(repo);
  assert.deepEqual(buscar("cor"), ["cor","coral"]);
  assert.deepEqual(buscar("cores som"), ["coral"]);
  assert.equal(repo.listar({busca:"cores som"}).encontrados,0);
});

const consulta = ["ver_estado","buscar_skills","ler_skill","selecionar_skills"];
const criacao = [...consulta,"criar_montagem","editar_cena","ajustar_montagem","revisar_ritmo"];
function capturar(t, id, mudancas = {}) {
  const pastaDados = pastaTemporaria(t);
  const saidas = [];
  const espiao = {
    estado: async () => ({ instalada:true, logada:true, metodo:"assinatura" }),
    modelos: async () => [{ id:"gemini-teste", nome:"Teste", esforcos:[] }],
    rodar: async op => {
      assert.equal(readFileSync(op.arquivoInstrucoes,"utf8"), op.instrucoes);
      assert.equal(readFileSync(join(op.cwd,"AGENTS.md"),"utf8"), op.instrucoes);
      saidas.push(op);
      return {texto:"ok"};
    },
    ...mudancas,
  };
  const ia = criarIa({pastaDados, skillsVideo:limpa(t), adaptadores:{[id]:espiao}});
  aoEncerrar(t, () => ia.fechar());
  const turno = async (ferramentas, referencias, idioma = "en") => {
    await ia.rodar({partes:{idioma, referencias, mensagem:"BRIEF_PRIVADO"}, ferramentas,
      selecao:{ia:id,modelo:["codex","claude"].includes(id)?"":"gemini-teste",esforco:""}, token:"teste", sinal:new AbortController().signal,
      houveAcao:()=>false, aoEvento(){}});
    return saidas.at(-1);
  };
  return {ia, turno};
}
const listaAnunciada = sistema => sistema.match(/<ferramentas-do-turno>\n([^\n]*)\n<\/ferramentas-do-turno>/)?.[1]?.split(", ");

for (const id of ["claude","codex","gemini"]) {
  test("o prompt entrega ao adaptador "+id+" as ferramentas do turno, sem eleger um estilo", async t => {
    const {ia, turno} = capturar(t, id);
    const pessoal="A".repeat(8000);
    ia.salvarConfig({instrucoes:pessoal});
    const op = await turno(criacao,"automaticas");
    assert.ok(op.instrucoes.startsWith(pessoal+"\n\n"));
    assert.deepEqual(listaAnunciada(op.instrucoes), criacao);
    assert.match(op.instrucoes,/buscar_skills.*ler_skill.*selecionar_skills/i);
    assert.match(op.instrucoes,/ElevenLabs.*Higgsfield.*optional/);
    assert.match(op.instrucoes,/cinetic-studio/);
    assert.match(op.instrucoes,/Motion|Editing|Direction/);
    assert.match(op.entrada,/buscar_skills.*ler_skill/);
    assert.doesNotMatch(op.instrucoes,/prefira cinetic|prefer cinetic|BRIEF_PRIVADO|def edit_plan|coleção importada/i);
    const soLeitura=await turno(consulta,"anexadas","pt-BR");
    assert.deepEqual(listaAnunciada(soLeitura.instrucoes), consulta);
    assert.match(soLeitura.entrada,/ler_skill.*anexad/);
    assert.doesNotMatch(soLeitura.instrucoes,/catalogo-de-skills/);
    assert.doesNotMatch(soLeitura.entrada,/buscar_skills|programar_cena|planejar_producao/);
    const removidas=await turno(["ver_estado","editar_cena"],"sem");
    assert.doesNotMatch(removidas.instrucoes,/catalogo-de-skills|selecionar_skills|ler_skill/);
    assert.match(removidas.entrada, /without.*skill/i);
    const apenasPT = await turno(["ver_estado","planejar_producao"],"sem","pt-BR");
    assert.match(apenasPT.entrada, /sem.*skills/i);
    assert.doesNotMatch(apenasPT.entrada, /buscar_skills|ler_skill|selecionar_skills/);
    assert.equal(ia.exportar().instrucoes,pessoal);
    assert.doesNotMatch(JSON.stringify(ia.exportar()),/ferramentas-do-turno|catalogo-de-skills/);
  });
}

test("o adaptador de texto não recebe ferramentas nem promessa de ler uma skill", async t => {
  const {ia,turno} = capturar(t,"opencode");
  ia.salvarConfig({instrucoes:"Personal style."});
  const op=await turno(criacao,"automaticas");
  assert.deepEqual(op.ferramentas,[]);
  assert.match(op.instrucoes,/text.only/i);
  assert.doesNotMatch(op.instrucoes + op.entrada,/ferramentas-do-turno|selecionar_skills|ler_skill|buscar_skills|catalogo-de-skills/);
});

test("o prompt e a ponte omitem o que o adaptador não consegue usar", async t => {
  const {ia,turno}=capturar(t,"claude",{programaVisual:false});
  ia.salvarConfig({instrucoes:"Pessoal."});
  const op=await turno([...criacao,"programar_cena"],"automaticas","pt-BR");
  assert.deepEqual(listaAnunciada(op.instrucoes), criacao);
  assert.deepEqual(op.ferramentas, criacao);
  assert.doesNotMatch(op.instrucoes,/programar_cena/);
  assert.match(op.instrucoes,/ElevenLabs.*Higgsfield.*opcionais/);
});

test("o índice mantém nomes, versões e códigos de categoria nos dois idiomas", t => {
  const repo=limpa(t);
  const pt=indiceDeSkills(repo), en=indiceDeSkills(repo,"en");
  assert.equal(en,indiceDeSkills(repo,"en"));
  assert.equal(pt,indiceDeSkills(repo));
  assert.match(pt.texto,/Direção e roteiro/);
  assert.match(en.texto,/Direction and script/i);
  assert.doesNotMatch(en.texto,/Direção e roteiro|Biblioteca local|prefira/);
  assert.deepEqual(en.categorias.map(c=>[c.id,c.indice]),pt.categorias.map(c=>[c.id,c.indice]));
});

test("uma coleção grande continua pesquisável sem truncar as instruções do modelo", () => {
  const itens=Array.from({length:2400}, (_,i) => ({
    id:"kit-"+i,nome:"Técnica "+i+" "+"光".repeat(80),status:"livre",categoria:i<2399?"animacao":"social",
  }));
  const repo={listar:({offset,limite})=>({itens:itens.slice(offset,offset+limite),total:itens.length})};
  for (const idioma of ["en","pt-BR"]) {
    const indice=indiceDeSkills(repo,idioma);
    assert.equal(indice.total,2400);
    assert.ok(Buffer.byteLength(indice.texto)<=96*1024);
    assert.match(indice.texto,/buscar_skills/);
    assert.match(indice.texto,/animacao \(/);
    assert.ok(indice.texto.includes(itens.at(-1).nome));
    assert.ok(indice.texto.endsWith("</catalogo-de-skills>"));
    assert.ok(!indice.texto.includes("�"));
  }
});
