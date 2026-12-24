import test from "node:test";
import assert from "node:assert/strict";
import Ajv from "ajv";
import { inspecionarCena3d, cena3dValida, exemploCena3d, schemaCena3d } from "../interface/src/studio/cena3d.js";
import { programaValido } from "../interface/src/studio/programaVisual.js";

const aceita = new Ajv({strict:true,ownProperties:true}).compile(schemaCena3d);
const escolha = {motor:"raea",versao:"0.2.0",motivo:"Uma câmera orbita a peça."};

test("as cinco geometrias 3D têm os mesmos campos fechados na prévia e no chat", () => {
  for(const tipo of ["caixa","esfera","cilindro","cone","anel"]) {
    const cena=exemploCena3d();
    Object.assign(cena.objetos[0],{tipo,opacidade:.5,metal:.7,orbita:[-360,0,0],repetir:32});
    assert.ok(aceita(cena));
    assert.ok(cena3dValida(cena));
    assert.ok(programaValido({v:2,cena3d:cena,escolha}));
  }
  for(const quebrar of [
    c=>c.camera.fov=101, c=>c.camera.posicao=[2,3,4], c=>c.luzes=[],
    c=>c.objetos[0].tipo="modelo.glb", c=>c.objetos[0].tamanho[1]=-1,
    c=>c.objetos[0].arquivo="caminho", c=>c.objetos[0].cor="url(externa)",
    c=>c.objetos[0].repetir=1.5, c=>c.objetos[0].giro=[0,NaN,0], c=>c.luzes[0].intensidade=Infinity
  ]) {
    const cena=exemploCena3d();
    quebrar(cena);
    assert.equal(aceita(cena),false);
    assert.equal(cena3dValida(cena),false);
  }
});

test("limites globais, câmera singular e versão do programa 3D são conferidos ao reabrir", () => {
  const c=exemploCena3d();
  const p={v:2,cena3d:c,escolha};
  const caixa=c.objetos[0];
  c.objetos=[64,64,32].map(repetir=>({...caixa,repetir}));
  assert.ok(programaValido(p));
  c.objetos[2].repetir++;
  assert.equal(programaValido(p),false);
  c.objetos=[caixa];
  for (const motor of ["cinetic","hyperframes"]) assert.equal(programaValido({...p,escolha:{...escolha,motor}}),false);
  assert.equal(programaValido({...p,formas:[]}),false);
  assert.equal(programaValido({...p,escolha:{...escolha,versao:"file:///raea"}}),false);
  for (const alterar of [o=>o.camera.ate=[0,2,-2],o=>o.luzes[0].posicao=[0,4,0],
      o=>o.objetos[0].espessura=.2,o=>o.luzes[0].intensidade=80001]) {
    const cena=structuredClone(c);
    alterar(cena);
    assert.equal(cena3dValida(cena),false);
  }
});

test("diagnóstico geométrico localiza o objeto cortado e a correção altera apenas a lente", () => {
  const c=exemploCena3d();
  c.camera={de:[0,0,6],fov:36};
  c.objetos.push({tipo:"esfera",tamanho:[.5,.5,.5],posicao:[0,0,0],ate:[2.4,0,0],cor:"#ABCDEF"});
  const antes=structuredClone(c);
  assert.deepEqual(inspecionarCena3d(c),{inicio:[],meio:[],fim:[2]});
  assert.deepEqual(c,antes);
  c.camera.fov=60;
  assert.deepEqual(inspecionarCena3d(c),{inicio:[],meio:[],fim:[]});
  assert.deepEqual(c.objetos,antes.objetos);
  c.camera.orbita=360;
  c.objetos[1].ate=[0,0,7];
  assert.deepEqual(inspecionarCena3d(c).fim,[2]);
});

test("a avaliação de corte leva em conta rotação, órbita da câmera e cópias radiais", () => {
  const c=exemploCena3d();
  c.camera={de:[0,0,6],fov:40,orbita:180};
  c.objetos=[{tipo:"caixa",tamanho:[.5,.5,5],posicao:[0,0,0],cor:"#ABCDEF"}];
  assert.deepEqual(inspecionarCena3d(c),{inicio:[],meio:[1],fim:[]});
  c.camera.orbita=0;
  c.objetos[0].giro=[0,180,0];
  assert.deepEqual(inspecionarCena3d(c),{inicio:[],meio:[1],fim:[]});
  c.objetos=[{tipo:"esfera",tamanho:[.1,.1,.1],posicao:[1.6,1.6,0],cor:"#abcdef"}];
  assert.deepEqual(inspecionarCena3d(c).inicio,[]);
  c.objetos[0].repetir=8;
  assert.deepEqual(inspecionarCena3d(c).inicio,[1]);
});
