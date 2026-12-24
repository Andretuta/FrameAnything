import test from "node:test";
import assert from "node:assert/strict";
import Ajv from "ajv";
import { quadro, instanteDePrevia } from "../interface/src/studio/ensaioCinetic.js";
import { programaValido, tamanhoPrograma, schemaPrograma, avaliarPrograma, tempoDoPrograma, formasComRecorte, MAX_FORMAS, MAX_ARTE_BYTES } from "../interface/src/studio/programaVisual.js";
import { entradaDeRevisaoValida, entradaVisual } from "./ia/revisaoVisual.js";
import { programaVinil } from "./exemploMotionTeste.js";

test("o aviso de recorte tolera o mesmo erro numérico no limite de discos e anéis", () => {
  for (const tipo of ["disco","anel"]) {
    const forma = { tipo, cor:"#101010", raio:tipo === "anel" ? 99 : 100, ...(tipo === "anel" && {espessura:2}) };
    const em = x => ({...forma,chaves:[{ t:0, x, y:0, graus:0, escala:1, alpha:1 }]});
    const p = {v:1,formas:[em(400.0000001), em(-400.001)]};
    assert.equal(programaValido(p),true);
    assert.deepEqual(formasComRecorte(p),[2]);
  }
});

test("só formas e chaves de tempo válidas entram no desenho",()=>{
  const p=programaVinil(), f=p.formas[0], k=f.chaves[0];
  assert.ok(programaValido(p));
  assert.ok(programaValido({...p,formas:Array(MAX_FORMAS).fill(f)}));
  for(const outra of [{cor:"url(https://example.org)"},{texto:"extra"},{tipo:"script"},
    {chaves:[k,k]},{chaves:Array(17).fill(k)},{raio:Infinity},{chaves:[{...k,alpha:1.1}]}])
    assert.equal(programaValido({v:1,formas:[{...f,...outra}]}),false);
  for(const x of [{...p,v:2},{...p,formas:[]},{...p,formas:Array(MAX_FORMAS+1).fill(f)},
    {...p,html:"<svg/>"},{...p,url:"local"}]) assert.equal(programaValido(x),false);
});

test("o contrato do servidor e o leitor da prévia concordam em cada forma", () => {
  const peloSchema = new Ajv({ strict: true, ownProperties: true }).compile(schemaPrograma);
  const p = programaVinil(), { chaves } = p.formas[0];
  const caixa = { tipo: "retangulo", largura: 1000, altura: 1, cor: "#ab123F", chaves };
  const poligono = { tipo: "poligono", pontos: [[-500, 500], [0, 1], [2, 3]], cor: "#001122", chaves };
  const verificar = (formas, esperado) => {
    const programa = { v: 1, formas };
    assert.equal(peloSchema(programa), esperado, JSON.stringify(peloSchema.errors));
    assert.equal(programaValido(programa), esperado);
  };
  verificar([caixa, poligono, ...p.formas], true);
  for (const alteracao of [{ largura: 0 }, { altura: 1001 }, { tipo: "rect" }, { raio: 1 },
    { chaves: [] }, { chaves: [{ t: 0 }] }, { cor: "#ab1" }, { cor: "url(http://example.org)" },
    { chaves: Array(17).fill(chaves[0]) }]) verificar([{ ...caixa, ...alteracao }], false);
  for (const pontos of [[], [[1, 2], [0, 0]], Array(17).fill([0, 1]), [[1, 2, 3], [1, 2], [3, 4]],
    [[1, 2], [0, 0], [501, -500]]]) verificar([{ ...poligono, pontos }], false);
  for (const [prop, valor] of [["x", -1001], ["y", 1001], ["alpha", null], ["graus", 3601],
    ["t", 0.1], ["t", 1001], ["escala", 0], ["escala", 4.01], ["src", "x"]])
    verificar([{ ...caixa, chaves: [{ ...chaves[0], [prop]: valor }] }], false);
  for (const f of [{ ...p.formas[0], raio: 501 }, { ...p.formas[1], espessura: 0 },
    { ...p.formas[1], espessura: 101 }, { ...p.formas[0], texto: "extra" }]) verificar([f], false);
});

test("recusa ordem, protótipos herdados e orçamentos excessivos antes de animar", () => {
  const p = programaVinil(), f = p.formas[0], k = f.chaves[0];
  assert.equal(tamanhoPrograma(p), Buffer.byteLength(JSON.stringify(p)));
  assert.equal(tamanhoPrograma({ texto: "ação" }), Buffer.byteLength('{"texto":"ação"}'));
  for (const chaves of [[{ ...k, t: 1 }], [k, { ...k, t: 900 }, { ...k, t: 899 }]])
    assert.equal(programaValido({v: 1, formas: [{ ...f, chaves }]}), false);
  const grande = {v:1, formas:Array(MAX_FORMAS).fill({ tipo:"poligono", cor:f.cor,
    pontos:Array.from({length:16}, () => [-499.125,-499.125]), chaves:Array.from({length:16}, (_,t) => ({ ...k,t })) })};
  assert.ok(tamanhoPrograma(grande) > MAX_ARTE_BYTES);
  // Metade cabe: a recusa do inteiro é pelos bytes, não pela forma.
  assert.equal(programaValido({v:1, formas:grande.formas.slice(0, MAX_FORMAS/2)}), true);
  for (const invalido of [grande, Object.create(p), null, undefined, true, { v:1, formas:[Object.create(f)] },
    {v:1, formas:[{ ...f, lixo: undefined }]}, { v:1, formas: new Array(3) }])
    assert.equal(programaValido(invalido), false);
});

test("a ficha com o máximo de formas cabe no pedido da revisão visual", () => {
  const n = -123.45678901234;
  const formas = Array(MAX_FORMAS).fill({ tipo: "retangulo", cor: "#FF8428", largura: -n, altura: -n,
    chaves: [{ t: 0, x: n, y: n, graus: 0, escala: 1, alpha: 1 }] });
  const imagem = "data:image/jpeg;base64," + Buffer.from([255,216,255,224,0,1,1,255,217]).toString("base64");
  assert.equal(entradaDeRevisaoValida(entradaVisual({ quadros: [{ quadro: 0, imagem }], inicio: 0, fim: 89,
    programa: { v: 1, formas }, idioma: "pt-BR" })), true);
});

test("cortes são intervalos semiabertos e a busca aleatória não muda pixels-fonte",()=>{
  assert.deepEqual([quadro(.75,30),quadro(1.25,30)],[22,38]);
  assert.deepEqual([tempoDoPrograma(0,0,90),tempoDoPrograma(89,0,90),
    tempoDoPrograma(90,90,180),tempoDoPrograma(179,90,180)],[0,1000,0,1000]);
  const p=programaVinil(), copia=structuredClone(p);
  const a=avaliarPrograma(p,500);
  assert.equal(a[4].transformacao.graus,180);
  for (const t of [1000,0,1,999]) avaliarPrograma(p,t);
  assert.deepEqual(avaliarPrograma(p,500),a);
  assert.deepEqual(p,copia);
  assert.throws(()=>tempoDoPrograma(90,0,90));
  for (const fps of [24,30,60]) assert.equal(quadro(6,fps),6*fps);
});

test("um quadro só, intervalos incorretos e última chave imóvel", () => {
  assert.equal(tempoDoPrograma(7,7,8),0);
  for (const args of [[0,0,0],[1,0,1],[-1,-1,2],[3,4,8],[.5,0,2],[2,1.5,4],[0,0,Infinity]])
    assert.throws(() => tempoDoPrograma(...args));
  const p = programaVinil(), f = p.formas[4];
  f.chaves[1] = { t:600, graus:-720, alpha:0, escala:3, x:-200, y:40 };
  assert.deepEqual(avaliarPrograma(p,300)[4].transformacao, {x:-100,y:20,graus:-360,alpha:.5,escala:2});
  assert.deepEqual(avaliarPrograma(p,1000)[4].transformacao, avaliarPrograma(p,600)[4].transformacao);
  for (const t of [-1, 1001, NaN, "0"]) assert.throws(()=>avaliarPrograma(p,t));
  assert.throws(() => avaliarPrograma({ ...p, v:2 },0));
  for (const fps of [24,30,60]) {
    const corte = quadro(3, fps);
    assert.equal(tempoDoPrograma(corte - 1, 0, corte),1000);
    assert.equal(tempoDoPrograma(corte, corte, quadro(6, fps)),0);
  }
});

import { randomUUID } from "node:crypto";
import { criarAdsStore } from "./adsStore.js";
import { faltaMidia, montagemValida, DESENHOS, temComposicao } from "../interface/src/studio/montagem.js";
import { novaCena, conferirPedido } from "../interface/src/studio/revisao.js";
import { programarCena, validarEscritaMotion } from "./montagem.js";
import { abrirVideo, criarPrevia2D, salvarVideo, prepararProposta } from "./revisaoVideo.js";
import { preparar } from "./motores/plano.js";
import { versaoDoVideo } from "./quadrosConversa.js";
import { apiTeste } from "./apoioTeste.js";

test("a composição viaja na projeção e as notas ficam no estúdio",()=>{
  const ads=criarAdsStore();
  const e=criarPrevia2D(ads,{nome:"Teste",cenas:[{desenho:"planeta",texto:"Hoje, 20h"}]});
  const p=programarCena(e.plano,"c1",programaVinil());
  assert.equal(montagemValida(p),true);
  assert.equal(faltaMidia(p.cenas[0]),false);
  assert.equal("desenho" in p.cenas[0],false);
  assert.throws(()=>validarEscritaMotion(e.plano,p,false));
  assert.doesNotThrow(()=>validarEscritaMotion(p,structuredClone(p),false));
  const v=ads.variations.get("ad-01");
  const original=structuredClone(v);
  assert.ok(abrirVideo(ads,"ad-01").plano.cenas.length>0);
  assert.throws(()=>validarEscritaMotion({...e.plano,instancia:randomUUID()},p,true));
  v.montagem=p;
  v.montagem.cenas[0].nota="privada";
  const {video}=preparar(ads,v.id);
  assert.deepEqual(video.montagem.cenas[0].composicao,programaVinil());
  assert.equal("nota" in video.montagem.cenas[0],false);
  const hash=versaoDoVideo(v);
  v.montagem.cenas[0].composicao.formas[0].raio=410;
  assert.notEqual(versaoDoVideo(v),hash);
  for(const fonte of ["dupla","grupo","tela","video"]) {
    const m=structuredClone(p);
    m.cenas.push({...novaCena({id:"c2",nome:"Teste",segundos:3}),fonte});
    assert.equal(montagemValida(m),false);
  }
  v.montagem.cenas[0].segundo={tipo:"video",nome:"teste.mp4",id:randomUUID()};
  assert.equal(montagemValida(v.montagem),false);
  ads.variations.set(original.id,original);
  assert.ok(abrirVideo(ads,"ad-01").plano.cenas.length>0);
});

function arteTeste(ads) {
  const e = criarPrevia2D(ads, {nome:"Vinil", cenas:[{desenho:"planeta",texto:"20h"}, {desenho:"onda"}]});
  return { ...e, plano: programarCena(e.plano, "c1", programaVinil()) };
}
test("seis desenhos legados continuam editáveis, e o programa exige uma cópia nova", () => {
  const ads = criarAdsStore();
  assert.equal(Object.keys(DESENHOS).length, 6);
  for (const desenho of Object.keys(DESENHOS)) {
    const e = criarPrevia2D(ads,{nome:"V1",cenas:[{desenho}]});
    const salvo = salvarVideo(ads,e,false,()=>true);
    assert.equal(abrirVideo(ads,salvo.id).plano.cenas[0].desenho,desenho);
    const candidato = programarCena(salvo.plano,"c1",programaVinil());
    const antes = ads.exportar();
    assert.throws(() => salvarVideo(ads, {id:salvo.id,versao:salvo.versao,nome:"novo",plano:candidato},false,()=>true,{motion:true}), e=>e.status===409);
    assert.deepEqual(ads.exportar(),antes);
  }
});

test("arte sem rastros nem mídia, limites do plano e autorização por instância", async () => {
  const ads = criarAdsStore(), e = arteTeste(ads);
  const cena = e.plano.cenas[0];
  assert.equal(temComposicao(cena),true);
  assert.throws(()=>programarCena(e.plano,"ausente",programaVinil()));
  assert.throws(()=>programarCena(e.plano,"c2",{v:1,formas:[]}));
  for(const patch of [{traco:2}, {desenho:"onda"}, {fonte:"grupo"}, {composicao:{v:2,formas:[]}}])
    assert.equal(montagemValida({...e.plano,cenas:[{...cena,...patch}]}),false);
  const forma = programaVinil().formas[0];
  const chaves=Array.from({length:16},(_,t)=>({...forma.chaves[0],t}));
  const composicao={v:1,formas:Array(12).fill({...forma,chaves})};
  assert.equal(programaValido(composicao),true);
  assert.equal(montagemValida({...e.plano,cenas:Array.from({length:14},(_,i)=>({...cena,id:"c"+i,composicao}))}),false);
  assert.throws(()=>salvarVideo(ads,e,false,()=>true),err=>err.status===403);
  const salvo = salvarVideo(ads,e,false,()=>true,{motion:true});
  const {id,versao,nome,plano}=salvo;
  const atual = {id,versao,nome,plano:structuredClone(plano)};
  atual.plano.cenas[0].nota="material interno";
  const pr = prepararProposta(ads,atual,undefined,{motion:false});
  const detalhe = await pr.acoes.executar("ver_variacao",{id});
  assert.equal(detalhe.ok,true);
  assert.doesNotMatch(JSON.stringify(detalhe), /material interno|chaves|poligono/);
  const antes=ads.exportar();
  atual.plano.cenas[0].composicao.formas[0].raio=15;
  assert.throws(()=>salvarVideo(ads,atual,false,()=>true),err=>err.status===403);
  assert.throws(()=>ads.updateVariation(id,{montagem:atual.plano}));
  assert.throws(()=>ads.alterarEstilo(id,"ajustar",{ removerCena:"c1" }));
  assert.deepEqual(ads.exportar(),antes);
  const sem = structuredClone(plano);
  delete sem.cenas[0].composicao;
  assert.throws(()=>validarEscritaMotion(plano,sem,true));
  assert.equal(abrirVideo(ads,id).plano.cenas[0].composicao.formas[0].raio,420);
});

test("salvamento HTTP só aceita programa habilitado e impede injeção sobre a versão original", async t => {
  for (const motion of [false,true]) {
    const { api } = await apiTeste(t,{recursosProducao:{motion}});
    const entrada=arteTeste(criarAdsStore());
    const res=await api("chat/montagens",{edicao:entrada,aprovar:false});
    assert.equal(res.status,motion?200:403);
    if (!motion) continue;
    const salvo = await res.json();
    const sem=structuredClone(salvo.plano);
    delete sem.cenas[0].composicao;
    const patch = await api("variations/"+salvo.id,{montagem:sem},"PATCH");
    assert.ok([403,409].includes(patch.status));
    const lido = await (await api("chat/montagens/"+salvo.id)).json();
    assert.deepEqual(lido.plano,salvo.plano);
  }
});


test("a conferência reconhece animação vetorial e desenho juntos como 2D", () => {
  const {plano} = arteTeste(criarAdsStore());
  assert.equal(conferirPedido({tecnica:"2D"},plano)[0].ok, true);
});

test("editor e exportação compartilham cortes fracionários sem arredondar filmes antigos", () => {
  const a = { de:0, ate:.75, composicao:programaVinil() }, b = { de:.75, ate:3.7 };
  for (const fps of [24,30,60]) {
    const n = quadro(b.ate,fps);
    for (let f = 0; f <= n; f++) {
      const esperado = Math.min(f,n-1);
      const cena = esperado < quadro(a.ate,fps) ? a : b;
      assert.deepEqual(instanteDePrevia([a,b],f/fps,fps), {
        cena, frame:esperado, t:Math.max(0,esperado/fps-cena.de),
      });
    }
  }
  const antiga = { de:0, ate:.75 };
  assert.deepEqual(instanteDePrevia([antiga,b],.749,30), {cena:antiga,t:.749});
});

// ---- FA-03 · escrita curta e edições em lote ----
import { montarPrograma, schemaEdicoes, schemaFormasCurtas } from "./programaCompacto.js";

const ORDEM = ["t", "x", "y", "graus", "escala", "alpha"];
// Corta só os campos finais que repetem a chave anterior: a forma mais curta que a IA pode escrever.
function compactar(p) {
  return p.formas.map(({ chaves, ...f }) => ({ ...f, chaves: chaves.map((k, i) => {
    const antes = i ? chaves[i - 1] : { x: 0, y: 0, graus: 0, escala: 1, alpha: 1 };
    const tupla = ORDEM.map(c => k[c]);
    while (tupla.length > 1 && tupla.at(-1) === antes[ORDEM[tupla.length - 1]]) tupla.pop();
    return tupla;
  }) }));
}
const amostras = () => {
  const k = (t, x, y, graus, escala, alpha) => ({ t, x, y, graus, escala, alpha });
  return [programaVinil(),
    { v: 1, formas: [{ tipo: "retangulo", largura: 12, altura: 300, cor: "#FFFFFF", chaves: [k(0, 0, -150, 0, 1, 1), k(1000, 0, -150, 720, 1, 1)] }] },
    { v: 1, formas: [{ tipo: "anel", raio: 80, espessura: 6, cor: "#00AAFF", chaves: [k(0, -300, 0, 0, .2, 0), k(250, -100, 40, 15, 1, 1), k(700, 120, -40, 30, 1.4, .8), k(1000, 300, 0, 45, .5, 0)] }] },
    { v: 1, formas: Array.from({ length: 12 }, (_, i) => ({ tipo: "poligono", pontos: [[-6, 0], [6, 0], [0, -40]], cor: "#FF8428",
      chaves: [k(0, 10 * i, 20 * i - 100, 30 * i, 1, 1), k(500 + i, 10 * i, 20 * i - 100, 30 * i + 90, 1.25, .5)] })) },
    { v: 1, formas: [{ tipo: "disco", raio: 30, cor: "#123456", chaves: Array.from({ length: 16 }, (_, i) => k(i * 60, (i % 4) * 100 - 150, Math.floor(i / 4) * 100 - 150, i * 22.5, 1 + i / 20, i % 2)) }] },
  ];
};

test("a escrita curta reconstrói exatamente cinco programas, inclusive nos 150 instantes", () => {
  for (const p of amostras()) {
    const curto = compactar(p);
    const expandido = montarPrograma({ formas: curto });
    assert.deepEqual(expandido, p);
    assert.ok(tamanhoPrograma({ v: 1, formas: curto }) < tamanhoPrograma(p));
    for (let q = 0; q < 150; q++)
      assert.deepEqual(avaliarPrograma(expandido, 1000 * q / 149), avaliarPrograma(p, 1000 * q / 149));
    // O formato antigo continua lido sem alteração, inclusive dentro da escrita curta.
    assert.deepEqual(montarPrograma({ programa: p }), p);
    assert.deepEqual(montarPrograma({ formas: p.formas }), p);
  }
});

test("os esquemas curtos compilam em modo estrito", () => {
  const ajv = new Ajv({ strict: true, ownProperties: true });
  assert.ok(ajv.compile(schemaFormasCurtas)([{ tipo: "disco", cor: "#000000", raio: 4, chaves: [[0], { t: 10, x: 2 }] }]));
  assert.ok(ajv.compile(schemaEdicoes)([{ formas: [1, 2], mover: [1, 2] }]));
  assert.equal(ajv.compile(schemaFormasCurtas)([{ tipo: "disco", cor: "#000000", raio: 4, script: "x" }]), false);
});

test("chaves omitidas repetem a anterior; rotação e trajetória compõem as mesmas chaves", () => {
  const [f] = montarPrograma({ formas: [{ tipo: "disco", cor: "#000000", raio: 5, chaves: [[0, 10, 20], [500], { t: 1000, alpha: 0 }] }] }).formas;
  assert.deepEqual(f.chaves, [
    { t: 0, x: 10, y: 20, graus: 0, escala: 1, alpha: 1 }, { t: 500, x: 10, y: 20, graus: 0, escala: 1, alpha: 1 },
    { t: 1000, x: 10, y: 20, graus: 0, escala: 1, alpha: 0 }]);
  // Sem chaves a forma fica parada no centro.
  assert.deepEqual(montarPrograma({ formas: [{ tipo: "disco", cor: "#000000", raio: 5 }] }).formas[0].chaves, [{ t: 0, x: 0, y: 0, graus: 0, escala: 1, alpha: 1 }]);
  const [g] = montarPrograma({ formas: [{ tipo: "retangulo", cor: "#000000", largura: 10, altura: 10,
    chaves: [[0, 0, 0, 0, .5], [1000, 0, 0, 0, 1.5]], rotacao: { graus: [0, 180], t: [0, 500] },
    trajetoria: { pontos: [[-300, 0], [0, 0], [0, 100]] } }] }).formas;
  // Velocidade constante: 300 + 100 de caminho, o canto chega em t 750.
  assert.deepEqual(g.chaves.map(k => k.t), [0, 500, 750, 1000]);
  assert.deepEqual(g.chaves.map(k => [k.x, k.y, k.graus, k.escala]), [[-300, 0, 0, .5], [-100, 0, 180, 1], [0, 0, 180, 1.25], [0, 100, 180, 1.5]]);
  // Um arco de um quarto de volta, do alto para a direita, no sentido horário.
  const [h] = montarPrograma({ formas: [{ tipo: "disco", cor: "#000000", raio: 5, trajetoria: { raio: 200, graus: [0, 90], passos: 3 } }] }).formas;
  assert.deepEqual(h.chaves.map(k => [k.t, k.x, k.y]), [[0, 0, -200], [500, 141.421, -141.421], [1000, 200, 0]]);
});

test("a repetição radial gira posição e orientação em volta do centro", () => {
  const { formas } = montarPrograma({ formas: [{ tipo: "retangulo", cor: "#FFFFFF", largura: 6, altura: 30,
    chaves: [[0, 0, -400]], repetir: { n: 12 } }] });
  assert.equal(formas.length, 12);
  assert.deepEqual(formas[3].chaves[0], { t: 0, x: 400, y: 0, graus: 90, escala: 1, alpha: 1 });
  assert.deepEqual(formas[6].chaves[0], { t: 0, x: 0, y: 400, graus: 180, escala: 1, alpha: 1 });
  assert.ok(formas.every(f => f.largura === 6 && f.altura === 30 && f.cor === "#FFFFFF"));
  const fixo = montarPrograma({ formas: [{ tipo: "disco", cor: "#FFFFFF", raio: 5, chaves: [[0, 110, 0]], repetir: { n: 2, centro: [100, 0], passo: 180, orientar: false } }] });
  assert.deepEqual(fixo.formas.map(f => [f.chaves[0].x, f.chaves[0].y, f.chaves[0].graus]), [[110, 0, 0], [90, 0, 0]]);
  // Uma forma acima do teto passa da expansão e é barrada pelos limites de sempre.
  const demais = montarPrograma({ formas: [{ tipo: "disco", cor: "#000000", raio: 2 }, { tipo: "disco", cor: "#000000", raio: 2, repetir: { n: MAX_FORMAS } }] });
  assert.equal(demais.formas.length, MAX_FORMAS + 1);
  assert.equal(programaValido(demais), false);
});

test("edições em lote mudam só as formas citadas e o resto fica idêntico", () => {
  const p = programaVinil();
  const r = montarPrograma({ edicoes: [
    { formas: [1, 4], cor: "#AA0000" }, { formas: [5], mover: [10, -5], girar: 90, escalar: 2 },
    { formas: [4], raio: 150 }, { formas: [2, 3], remover: true }] }, p);
  assert.equal(r.formas.length, 4);
  assert.deepEqual(r.formas[0], { ...p.formas[0], cor: "#AA0000" });
  assert.deepEqual(r.formas[1], { ...p.formas[3], cor: "#AA0000", raio: 150 });
  assert.deepEqual(r.formas[2].pontos, p.formas[4].pontos);
  assert.deepEqual(r.formas[2].chaves, p.formas[4].chaves.map(k => ({ ...k, x: k.x + 10, y: k.y - 5, graus: k.graus + 90, escala: 2 })));
  assert.equal(r.formas[3], p.formas[5]);
  // Uma rotação nova reconstrói as chaves e preserva posição, escala e opacidade.
  const girando = montarPrograma({ edicoes: [{ formas: [1], rotacao: { graus: [0, 360] } }] }, p).formas[0];
  assert.deepEqual(girando.chaves, [{ ...p.formas[0].chaves[0] }, { ...p.formas[0].chaves[0], t: 1000, graus: 360 }]);
  assert.deepEqual(programaVinil(), p);
});

test("a escrita curta recusa tudo de uma vez, sem arte parcial", () => {
  const p = programaVinil();
  const casos = [
    [{ programa: p, formas: p.formas }, /não os dois/],
    [{}, /Envie programa/],
    [{ edicoes: [{ formas: [1], cor: "#000000" }] }, /ainda não tem arte/],
    [{ edicoes: [{ formas: [7], cor: "#000000" }] }, /não existe a forma 7/, p],
    [{ edicoes: [{ formas: [1], remover: true, cor: "#000000" }] }, /remover sozinho/, p],
    [{ edicoes: [{ formas: [1], largura: 10 }] }, /disco não usa largura/, p],
    [{ formas: [{ tipo: "disco", cor: "#000000", raio: 2, chaves: [[0], [0]] }] }, /crescente/],
    [{ formas: [{ tipo: "disco", cor: "#000000", raio: 2, chaves: Array.from({ length: 9 }, (_, i) => [i * 100]),
      trajetoria: { pontos: Array.from({ length: 9 }, (_, i) => [i, 0]), t: [50, 850] } }] }, /pede 1[78] chaves/],
    [{ formas: [{ tipo: "disco", cor: "#000000", raio: 2, trajetoria: { pontos: [[0, 0], [1, 1]], raio: 3, graus: [0, 9] } }] }, /pontos ou um arco/],
    [{ formas: [{ tipo: "disco", cor: "#000000", raio: 2, rotacao: { graus: [0, 9], t: [500, 500] } }] }, /intervalo t/],
    [{ formas: [{ tipo: "disco", cor: "#000000", raio: 2, trajetoria: { pontos: [[0, 0], [1, 1]], passos: 8 } }] }, /pontos ou um arco/],
    [{ formas: [{ tipo: "disco", cor: "#000000", raio: 2, trajetoria: { raio: -5, graus: [0, 90] } }] }, /pontos ou um arco/],
  ];
  for (const [args, erro, atual] of casos) assert.throws(() => montarPrograma(args, atual), erro, JSON.stringify(args));
  assert.deepEqual(programaVinil(), p);
});
