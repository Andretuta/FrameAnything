import test from "node:test";
import { salvarVideo } from "./revisaoVideo.js";
import assert from "node:assert/strict";
import { criarAdsStore } from "./adsStore.js";
import { criarDirecao } from "./direcaoCriativa.js";
import { pedidoOrbital } from "./exemploProducaoTeste.js";
import { ensaiarPlano } from "../interface/src/studio/ensaioCinetic.js";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { criarIa, padroesAnteriores } from "./ia/index.js";
import { criarAcoes } from "./acoes.js";
import { MAX_ARTE_BYTES, MAX_CENA3D_BYTES, MAX_FORMAS, programaValido } from "../interface/src/studio/programaVisual.js";

test("duas cenas, três segundos cada, sem escrever na campanha", () => {
  const ads=criarAdsStore(), antes=ads.exportar(), p=pedidoOrbital();
  const {entrada,formatos}=criarDirecao(ads,p);
  assert.equal(entrada.id,"novo");
  assert.deepEqual(formatos,["9:16","4:5"]);
  assert.deepEqual(entrada.plano.cenas.map(c=>[c.id,c.segundos,c.nota]),
    [["c1",3,"Abertura"],["c2",3,"Hora"]]);
  assert.equal(ensaiarPlano(entrada.plano).quadros,180);
  for (const muda of [{segundos:5},{fps:25},{formatos:["4K"]},{formatos:["9:16","9:16"]},
    {direcao:{...p.direcao,creditos:1}}, {cenas:Array(31).fill(p.cenas[0])},
    {cenas:[{...p.cenas[0],arquivo:"x",segundos:6}]}])
    assert.throws(()=>criarDirecao(ads,{...p,...muda}));
  assert.deepEqual(ads.exportar(),antes);
});

test("recusa pelo motivo certo e aceita cena sem nota, com nome e cores do pedido", () => {
  const ads=criarAdsStore(), p=pedidoOrbital();
  const falha=(muda,rx)=>assert.throws(()=>criarDirecao(ads,{...p,...muda}),rx);
  falha({segundos:5},/soma das cenas/);
  falha({fps:25},/fps/);
  falha({formatos:["9:16","9:16"]},/formatos/);
  falha({cenas:[{...p.cenas[0],arquivo:"x",segundos:6}]},/cenas/);
  falha({cenas:[{...p.cenas[0],segundos:2.999},p.cenas[1]]},/cenas\.0\.segundos/);
  falha({cenas:[{...p.cenas[0],segundos:0.4},{...p.cenas[1],segundos:5.6}]},/cenas\.0\.segundos/);
  falha({nome:"  "},/nome/);
  falha({direcao:{...p.direcao,paleta:["#12"]}},/paleta/);
  falha({direcao:{...p.direcao,hipoteses:Array(6).fill("x")}},/hipoteses/);
  falha({direcao:{...p.direcao,url:"https://x"}},/direcao/);
  const {cenas:[a,b]}=p, {nota,...semNota}=a;
  const {entrada,direcao}=criarDirecao(ads,{...p,nome:"N".repeat(150),cenas:[semNota,b]});
  assert.equal(entrada.nome.length,150);
  assert.deepEqual(Object.keys(entrada).sort(),["id","nome","plano","tempo","versao"]);
  assert.equal(entrada.plano.cenas[0].nota,"");
  assert.equal(entrada.plano.fps,30);
  assert.deepEqual([entrada.plano.visual.fundo,entrada.plano.visual.tinta],["#121212","#FF8428"]);
  assert.deepEqual(direcao,p.direcao);
});


test("nome completo sobrevive à gravação e a arte mantém contraste com uma cor", () => {
  const ads = criarAdsStore(), p = pedidoOrbital();
  for (const paleta of [["#000000"],["#FFFFFF","#ffFFfF"]]) {
    const { entrada } = criarDirecao(ads, {...p,nome:"C".repeat(180),direcao:{...p.direcao,paleta}});
    assert.notEqual(entrada.plano.visual.tinta.toLowerCase(), entrada.plano.visual.fundo.toLowerCase());
    assert.equal(entrada.plano.visual.fundo, paleta[0]);
    assert.equal(salvarVideo(ads, entrada, false, () => true).nome, "C".repeat(180));
  }
});

test("recusa cada causa separadamente sem reproduzir endereços recebidos", () => {
  const ads = criarAdsStore(), p = pedidoOrbital();
  for (const [mudanca, campo] of [
    [{ formatos: ["4K"] }, /formatos/],
    [{ segundos: 93, cenas: Array(31).fill(p.cenas[0]) }, /campo cenas /],
    [{ direcao: {...p.direcao, creditos:1} }, /creditos/],
    [{ direcao: {...p.direcao, recursos:["código"]} }, /recursos/],
    [{ extra: 123 }, /campo pedido/],
    [{ direcao: {...p.direcao, arte:"ler https://example.org/x"} }, /endereços/],
    [{ cenas: p.cenas.map(c => ({...c,nota:"file:///local"})) }, /endereços/],
  ]) assert.throws(() => criarDirecao(ads, {...p, ...mudanca}), campo);
});

test("instrução própria permanece intacta",()=>{
  const ia=criarIa({adaptadores:{}});
  try {
    ia.importar({instrucoes:"Minha direção particular. Preserve o roteiro que eu enviar."});
    assert.equal(ia.exportar().instrucoes,"Minha direção particular. Preserve o roteiro que eu enviar.");
  } finally {ia.fechar()}
});

const lerTexto=nome=>fs.readFileSync(new URL(nome,import.meta.url),"utf8");
const sha=texto=>createHash("sha256").update(texto.replace(/\r/g,"").trim()).digest("hex");
const anterior="3330af248038be8429470698c10de71370a6980f743d2027cb9c5fde341a031c";
// O padrão da tarefa 02.3, antes da regra 22 (aplicar_skill). Seu teste de migração fica em conversa.test.js.
const anteriorSkills="e9a2ef7716995e2de463e89fd56c08db9bd529cb06598588369fadfe2b338dbc";
// O padrão de d3a0c48, antes da regra 23 (programar_cena).
const anteriorMotion="46503ed584ddaa6cf6e8a9313a817babc546bc0d401b849da0b69ff5579270b5";
const anteriorEscolha="995fb039aed126958f515cae5bf2d62885753f8cfe20d30bda93ccda6a85f09f";
const antigos=["0e8ea59c133bf6031eec48b29d242baf8ae24aa16faee58ade1d8999b8cbca08","56ec2946388cf89a1e14317ed07812f4a87c30f06b72da8e51a9b6d43b305b86",
  "fba84571e8c8d283d2f6075e344a50557550727fc8b269a4a44d461cb1c32d8b","149238e8ec8b7b4c0c6763f860b2b0e476d2a6df64b5706c2c9c3f52e64c5383",
  "2b04356c14b5eb68c1b9904bced3370a08f5eefc05a2c2c0d8a648f31b6941b0"];

test("o texto padrão anterior migra com LF ou CRLF e a lista só ganhou esse registro",()=>{
  const copia=lerTexto("./ia/fixtures/instrucoes-padrao-anterior.md");
  assert.equal(sha(copia),anterior);
  assert.deepEqual([...padroesAnteriores],[...antigos,anterior,anteriorSkills,"8aa3583ea2319f0ddbc177fe0f9849de297a06fb3650e9dde65e28a47705709d",anteriorMotion,anteriorEscolha,"12b4f71c7d44e5464cd0189767f720d3ad587d03e75d8e24865d0b2c78242967"]);
  assert.notEqual(sha(lerTexto("./ia/instrucoes.md")),anterior);
  for (const texto of [copia.replace(/\r/g,""),copia.replace(/\r?\n/g,"\r\n")]) {
    const ia=criarIa({adaptadores:{}});
    try {
      ia.importar({instrucoes:texto});
      assert.equal(ia.exportar().restaurarInstrucoes,true);
      assert.equal(ia.exportar().instrucoes,undefined);
    } finally {ia.fechar()}
  }
  const ia=criarIa({adaptadores:{}});
  try {
    ia.importar({instrucoes:copia+"\nMinha regra extra."});
    assert.equal(ia.exportar().instrucoes,copia+"\nMinha regra extra.");
  } finally {ia.fechar()}
});

test("os dois prompts usam as ações de produção só se anunciadas e perguntam só pelo que faltar",()=>{
  assert.match(lerTexto("./ia/instrucoes.md"),/^21\. .*planejar_producao só se ela estiver na lista.*Pergunte só o que faltar/m);
  assert.match(lerTexto("./ia/instrucoes.en.md"),/^21\. .*planejar_producao only if it is listed.*Ask only what is missing/m);
});

test("os tetos escritos à mão acompanham as constantes da arte",()=>{
  const {descricao}=criarAcoes({ads:criarAdsStore()}).lista().find(a=>a.nome==="programar_cena");
  assert.ok(descricao.includes("1 a "+MAX_FORMAS+" formas") && descricao.includes("até "+MAX_ARTE_BYTES/1024+" KiB"));
  assert.ok(lerTexto("./ia/instrucoes.md").includes("com 1 a "+MAX_FORMAS+" formas"));
  assert.ok(lerTexto("./ia/instrucoes.en.md").includes("with 1 to "+MAX_FORMAS+" shapes"));
  assert.equal(Number(/^MAX_FORMAS = (\d+)/m.exec(lerTexto("./motores/cinetic/arte.py"))[1]),MAX_FORMAS);
  assert.equal(Number(/len\(json\.dumps\(cena[^\n]*<= (\d+)\)/.exec(lerTexto("./motores/cinetic/cena3d.py"))[1]),MAX_CENA3D_BYTES);
});

test("o padrão anterior à regra 23 migra com LF ou CRLF e uma cópia editada permanece",()=>{
  const copia=lerTexto("./ia/fixtures/instrucoes-padrao-anterior-motion.md");
  assert.equal(sha(copia),anteriorMotion);
  assert.ok(padroesAnteriores.has(anteriorMotion));
  assert.notEqual(sha(lerTexto("./ia/instrucoes.md")),anteriorMotion);
  assert.equal(padroesAnteriores.has(sha(lerTexto("./ia/instrucoes.md"))),false);
  for (const texto of [copia,copia.replace(/\r/g,""),copia.replace(/\r?\n/g,"\r\n")]) {
    const ia=criarIa({adaptadores:{}});
    try {
      ia.importar({instrucoes:texto});
      assert.equal(ia.exportar().restaurarInstrucoes,true);
      assert.equal(ia.exportar().instrucoes,undefined);
    } finally {ia.fechar()}
  }
  const ia=criarIa({adaptadores:{}});
  try {
    ia.importar({instrucoes:copia+"\nMinha regra extra."});
    assert.equal(ia.exportar().instrucoes,copia+"\nMinha regra extra.");
  } finally {ia.fechar()}
});

test("a migração preserva personalizações de até 8000 caracteres mesmo com quebras do Windows", () => {
  const ia = criarIa({adaptadores:{}});
  try {
    const original = lerTexto("./ia/fixtures/instrucoes-padrao-anterior-motion.md").replaceAll("\r\n","\n");
    const editada = (original + "\nMinha regra extra.").padEnd(8000, "!");
    assert.equal(editada.length, 8000);
    const windows = editada.replaceAll("\n","\r\n");
    assert.ok(windows.length > 8000);
    ia.importar({ instrucoes: windows });
    assert.equal(ia.exportar().instrucoes === editada, true);
    const curta = "Minha regra.\r\nOutra linha.";
    ia.importar({ instrucoes: curta });
    assert.equal(ia.exportar().instrucoes, curta);
    assert.throws(() => ia.salvarConfig({ instrucoes: editada + "!" }), /8000/);
  } finally { ia.fechar(); }
});

test("a regra 23 cabe nos dois prompts e o exemplo de programa passa pelo contrato real nos dois idiomas",async()=>{
  const pt=lerTexto("./ia/instrucoes.md"), en=lerTexto("./ia/instrucoes.en.md");
  assert.match(pt,/^23\. programar_cena só se estiver na lista.*rascunho aberto/m);
  assert.match(en,/^23\. programar_cena only if listed.*draft open/m);
  assert.match(pt,/^20\. .*programar_cena \(regra 23\)/m);
  assert.match(en,/^20\. .*programar_cena \(rule 23\)/m);
  assert.ok(pt.length<=8000&&en.length<=8000,"os padrões precisam continuar editáveis no limite de 8.000 caracteres");
  assert.ok(!pt.includes("\r")&&!en.includes("\r"));
  const exemplos=[pt,en].map(t=>{const ultima=t.trim().split("\n").at(-1);return JSON.parse(ultima)});
  assert.deepEqual(exemplos[0],exemplos[1]);
  const [ex]=exemplos;
  assert.deepEqual(Object.keys(ex),["id","cenaId","programa"]);
  assert.ok(programaValido(ex.programa));
  const chamadas=[];
  const acoes=criarAcoes({ads:criarAdsStore(),emitir(){},recursosProducao:{motion:true}});
  const r=await acoes.executar("programar_cena",ex,{aplicarPrivada:(nome,a)=>{chamadas.push([nome,a]);return {ok:true,dados:{cenaId:a.cenaId,formas:a.programa.formas.length,versao:1}}}});
  assert.deepEqual([r.ok,r.dados],[true,{cenaId:"c1",formas:1,versao:1}]);
  assert.deepEqual(chamadas,[["programar_cena",ex]]);
});

test("as instruções deixam a escolha da técnica com a IA e conservam a preferência pessoal",()=>{
  const copia=lerTexto("./ia/fixtures/instrucoes-padrao-anterior-escolha.md");
  assert.equal(sha(copia),anteriorEscolha);
  for(const idioma of ["","en."]){
    const texto=lerTexto("./ia/instrucoes."+idioma+"md");
    assert.match(texto,/buscar_skills.*ler_skill.*selecionar_skills/);
    assert.doesNotMatch(texto,/demo-sistema|grupo-pov/);
    assert.match(texto,/^19\. .*planejar_producao.*criar_montagem/m);
    assert.ok(texto.length<=8000);
  }
  for(const quebra of ["\n","\r\n"]){
    const anterior=copia.replace(/\r?\n/g,quebra);
    const ia=criarIa({adaptadores:{}});
    try{
      ia.importar({instrucoes:anterior});
      assert.equal(ia.exportar().restaurarInstrucoes,true);
      const minha="Minha regra.\n"+anterior;
      ia.importar({instrucoes:minha});
      assert.equal(ia.config().instrucoes,minha);
    }finally{ia.fechar()}
  }
});
