import assert from "node:assert/strict";
import test from "node:test";
import { criarSkillsVideo } from "./skillsVideo.js";
import { pastaTemporaria } from "./apoioTeste.js";
import { acoesSkills } from "./ia/skills.js";
import { aplicarOperacao, descreverOperacao, vincularSkills, operacoesDaSkill } from "./operacoesSkill.js";
import { criarAdsStore } from "./adsStore.js";
import { criarPrevia2D } from "./revisaoVideo.js";

test("sem catálogo importado, só Cinetic Studio ganha o efeito",t=>{
  const repo=criarSkillsVideo({pasta:pastaTemporaria(t),incluirCinetic:true});
  const lista=vincularSkills(repo,["cinetic-studio","cinetic"]);
  assert.deepEqual(lista.map(x=>x.operacoes),[["efeito"],[]]);
  assert.equal(lista[0].licenca,"MIT");
  assert.deepEqual(Object.keys(lista[0]).sort(),["id","licenca","nome","operacoes","revisao"]);
  for (const ids of [["ausente"],["cinetic","cinetic"],["a","b","c","d"],["../x"],[{}]])
    assert.throws(()=>vincularSkills(repo,ids));
  for (const status of ["bloqueada","restrita","desconhecida"])
    assert.throws(()=>vincularSkills({detalhes:()=>({status})},["x"]));
  const copia={...repo.detalhes("cinetic-studio"),integrado:false};
  assert.deepEqual(operacoesDaSkill(copia),[]);
  assert.deepEqual(operacoesDaSkill({...copia,integrado:true,revisao:"outra"}),[]);
});

test("valida o lote antes das leituras e recusa troca de identidade ou conteúdo indisponível", () => {
  let leituras = 0;
  const base = { id: "x", nome: "Corte <x>\n", texto: "Exemplo", status: "propria", licenca: "MIT", origem: "Kit" };
  const repo = (d = {}) => ({detalhes() { leituras++; return { ...base, ...d }; }});
  for (const ids of [["x","../arquivo"], ["x","x"], "x", null, new Array(2)])
    assert.throws(() => vincularSkills(repo(), ids));
  assert.equal(leituras,0);
  assert.deepEqual(vincularSkills(undefined, []), []);
  for (const d of [{id:"z"}, {texto:""}, {nome:null}, {licenca:null}, {origem:4}, {status:"restrita"}])
    assert.throws(() => vincularSkills(repo(d),["x"]));
  const [v] = vincularSkills(repo(),["x"]);
  assert.equal(v.nome,"Corte  x");
  assert.equal(vincularSkills(repo({licenca:"(MIT OR GPL-2.0+)"}), ["x"])[0].licenca, "(MIT OR GPL-2.0+)");
  assert.match(v.revisao,/^[a-f0-9]{64}$/);
  assert.deepEqual(v.operacoes,[]);
  for (const d of [{texto:"Outra"}, {origem:"Outro"}, {licenca:"BSD"}, {status:"livre"}])
    assert.notEqual(vincularSkills(repo(d),["x"])[0].revisao, v.revisao);
});

test("a leitura da ficha aponta a capacidade nativa e preserva referências paginadas", t => {
  const repo = criarSkillsVideo({pasta:pastaTemporaria(t),incluirCinetic:true});
  const ler = acoesSkills(repo).find(x => x.nome === "ler_skill");
  const item = repo.detalhes("cinetic-studio");
  const dados = ler.executar({id:item.id}).dados;
  assert.deepEqual(dados.operacoes, ["efeito"]);
  const outro = { ...item, origem:"Outro" };
  const [copia] = vincularSkills({ detalhes: () => outro },[item.id]);
  assert.notEqual(copia.revisao, item.revisao);
  const longo = acoesSkills({ detalhes: () => ({...item, texto: "a".repeat(14000) + "fim"}) }).find(x => x.nome === "ler_skill");
  const inicio = longo.executar({id:item.id}).dados.proximo;
  assert.equal(inicio,14000);
  assert.equal(longo.executar({id:item.id, inicio}).dados.referencia, "fim");
  assert.equal(dados.referencia, item.texto.slice(0,14000));
  for (const d of [{licenca:"MIT-0"},{origem:"Outro"},{status:"restrita"},{id:"cinetic"}])
    assert.deepEqual(operacoesDaSkill({...item,...d}),[]);
});

test("foco só em c2, sem trocar a receita, origem ou duração",t=>{
  const repo=criarSkillsVideo({pasta:pastaTemporaria(t),incluirCinetic:true});
  const [v,guia]=vincularSkills(repo,["cinetic-studio","cinetic"]);
  const {plano}=criarPrevia2D(criarAdsStore(),{nome:"Teste",cenas:[
    {desenho:"planeta"},{desenho:"circulo",texto:"Hoje, 20h"}]});
  const antes=structuredClone(plano);
  const p={skill:"cinetic-studio",operacao:"efeito",cenaId:"c2",efeito:"foco"};
  for (const efeito of ["foco","abertura","bandas","mascara","contato"]) {
    const novo=aplicarOperacao(plano,v,{...p,efeito});
    const esperado=structuredClone(antes);
    esperado.cenas[1].efeito=efeito;
    assert.deepEqual(novo,esperado);
    assert.deepEqual(aplicarOperacao(novo,v,{...p,efeito}),novo);
    novo.cenas[0].texto = "só na cópia";
  }
  for (const patch of [{operacao:"constructor"},{skill:"__proto__"},{efeito:"corte"},
    {efeito:"ink-transfer"},{cenaId:"c3"},{url:"https://example.org"}])
    assert.throws(()=>aplicarOperacao(plano,v,{...p,...patch}));
  assert.throws(()=>aplicarOperacao(plano,guia,p));
  assert.deepEqual(plano,antes);
});
test("o recibo é mínimo, fechado e independe de textos do usuário", t => {
  const repo = criarSkillsVideo({pasta:pastaTemporaria(t),incluirCinetic:true});
  const [v] = vincularSkills(repo,["cinetic-studio"]);
  const dados = { skill: v.id, operacao: "efeito", efeito: "mascara", cenaId: "c1" };
  assert.deepEqual(descreverOperacao(v,dados), {skillId:v.id,operacao:"efeito",efeito:"mascara",
    cenaId:"c1",revisao:v.revisao,licenca:"MIT"});
  for (const invalido of [Object.create(dados),{...dados, nome:"x"}, {...dados, cenaId:"x/y"}, null])
    assert.throws(()=>descreverOperacao(v,invalido));
  for (const outro of [{revisao:"outra"}, {licenca:"outra"}, {operacoes:[]}, {operacoes:["efeito","extra"]}, {id:"cinetic"}])
    assert.throws(()=>descreverOperacao({...v,...outro},dados));
  assert.throws(()=>descreverOperacao(null,dados));
  assert.throws(()=>aplicarOperacao({cenas:[]},v,dados));
});
