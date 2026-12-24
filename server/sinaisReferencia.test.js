import test from "node:test";
import assert from "node:assert/strict";
import { medirFaixa, pulsacao, transicoes } from "../interface/src/studio/sinaisReferencia.js";
import { medirQuadro, sintetizarReferencia, combinarReferencias } from "../interface/src/studio/perfilReferencia.js";
import { atrasoLegenda, percentualLegenda, visualPadrao, visualValido } from "../interface/src/studio/montagem.js";

function imagem(fn,w=180,h=320) {
  const data=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) data.set([...fn(x,y),255],4*(w*y+x));
  return {data,width:w,height:h};
}
const quadro=cor=>medirQuadro(imagem(()=>cor,36,64));

test("a leitura de pulso mede batidas periódicas e evita afirmar um ritmo para silêncio, fala espaçada e arquivos muito curtos",()=>{
  function cliques(bpm,tempo=8) {
    const a=new Float32Array(12000*tempo);
    for(let i=.12;i<tempo;i+=60/bpm) a.fill(.25, Math.floor(i*12000),Math.floor(i*12000)+80);
    return a;
  }
  for(const bpm of [70,90,120,140,160])assert.ok(Math.abs(pulsacao(cliques(bpm),12000)-bpm)<=1,bpm+" BPM");
  assert.equal(pulsacao(cliques(130,2.9),12000),null);
  const amostra=new Float32Array(12000*6);
  assert.equal(pulsacao(amostra,12000),null);
  for(const i of [0,34,103,130,210,390,415,485,520])amostra.fill(.2,i*120,i*120+75);
  assert.equal(pulsacao(amostra,12000),null);
});

test("faixas de alto contraste dão posição e tamanho aproximados, sem sugerir uma legenda em fundo liso ou textura contínua",()=>{
  const preto=[9,9,9], branco=[245,245,245];
  const letras=(x,y)=>y>=224 && y<235 && x>22 && x<155 && x%9<3;
  const medida=medirFaixa(imagem((x,y)=>letras(x,y) ? branco : preto));
  assert.equal(medida.alturaLegenda,70);
  assert.equal(medida.legenda,"faixa");
  assert.equal(medida.fonte,"mono");
  assert.equal(medirFaixa(imagem((x,y)=>letras(x,y) ? preto : branco)).legenda,"caixa");
  assert.equal(medirFaixa(imagem(()=>preto)),null);
  assert.equal(medirFaixa(imagem(x=>x%2 ? preto : branco)),null);
  assert.ok(visualValido({...visualPadrao,...medida}));
  const f=sintetizarReferencia([quadro(preto)]);
  assert.equal(combinarReferencias([{...f,faixas:[null,null,medida]}]).texto,null);
  assert.deepEqual(combinarReferencias([{...f,faixas:[medida,null,medida]}]).texto,medida);
});

test("a leitura distingue cortes e passagens pelo preto, e combina até três referências sem alterar a fonte",()=>{
  const a=quadro([220,180,164]), b=quadro([10,110,190]), c=quadro([0,0,0]),d=quadro([255,255,255]);
  assert.deepEqual(transicoes([a,c,b,d,a]),{escurecer:1,clarear:1});
  const video={...sintetizarReferencia([a,c,b,b,a,a],6),bpm:110};
  assert.equal(video.cortes,2);
  const referencia=combinarReferencias([video]);
  assert.equal(referencia.transicao,"escurecer");
  assert.equal(referencia.duracaoMedia,2);
  assert.equal(referencia.bpm,110);
  assert.equal(referencia.visual.fundo,"#dcb4a4");
  assert.ok(visualValido({...visualPadrao,...referencia.visual}));
  const antes=structuredClone(video);
  assert.equal(combinarReferencias([video,{...video,bpm:120},video]).bpm,null);
  assert.deepEqual(antes,video);
  for(const lista of [[],[a,b,c,d]])assert.throws(()=>combinarReferencias(lista));
});

test("tempo da legenda acompanha o redimensionamento da cena e os controles aceitam apenas intensidades válidas",()=>{
  const c={segundos:5};
  c.legendaInicio=percentualLegenda(c,3.2);
  assert.equal(c.legendaInicio,64);
  assert.equal(atrasoLegenda(c),3.2);
  assert.equal(atrasoLegenda({...c,segundos:2.5}),1.6);
  for(const campo of ["naturalidade","cinema","efeitosSonoros","alturaLegenda"]){
    assert.ok(visualValido({...visualPadrao,[campo]:100}));
    assert.equal(visualValido({...visualPadrao,[campo]:101}),false);
  }
  assert.equal(visualValido({...visualPadrao,transicao:"aleatoria"}),false);
});
