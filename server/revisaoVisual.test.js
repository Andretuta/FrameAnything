import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import express from "express";
import { apiTeste, pastaTemporaria, servir } from "./apoioTeste.js";
import { montarRevisaoVisual } from "./revisaoVisual.js";
import { criarAdsStore } from "./adsStore.js";
import { criarDirecao } from "./direcaoCriativa.js";
import { iniciarProducao, passo } from "./producao.js";
import { pedidoOrbital } from "./exemploProducaoTeste.js";
import { programaVinil } from "./exemploMotionTeste.js";
import { programarCena } from "./montagem.js";

const selecao = { ia:"claude", modelo:"opus", esforco:"medium" };
const capacidades = { direcao:true, motion:true };
function previa(pasta, programa=programaVinil(), adaptar=()=>{}) {
  const ads = criarAdsStore();
  const dados = criarDirecao(ads, pedidoOrbital());
  dados.entrada.plano = programarCena(dados.entrada.plano, "c1", programa);
  adaptar(dados.entrada.plano);
  const id=randomUUID();
  const producao=passo(iniciarProducao(id, randomUUID(), dados), { tipo:"prever", revisao:1 });
  const conversa={ id, titulo:"Orbital", fixada:false, pedidos:[], sessoes:{}, avisos:[], producao,
    mensagens:["voce","ia"].map(quem=>({id:randomUUID(),quem,texto:"NÃO COMPARTILHAR",turnoId:randomUUID(),quando:new Date().toISOString()})) };
  writeFileSync(join(pasta,"estudio.json"),JSON.stringify({formato:1,ads:ads.exportar(),conversa}));
}

const jpg = n => Buffer.from([255,216,255,224,0,1,n,255,217]).toString("base64");
async function montar(t, { pastaDados, programa, adaptar, capturar, conectar, revisar, ...opcoes }={}) {
  if (!pastaDados) { pastaDados=pastaTemporaria(t); previa(pastaDados,programa,adaptar); }
  const envios=[], capturas=[];
  const {api,url,router}=await apiTeste(t,{pastaDados,recursosProducao:capacidades,
    capturarQuadros: async dados=>{
      capturas.push(dados);
      return capturar ? capturar(dados) : dados.frames.map(jpg);
    },
    adaptadores:{claude:{
      estado:async()=>({instalada:true,versao:"1.2.3",logada:true,metodo:"assinatura"}),
      modelos:async()=>[{id:"opus",nome:"Opus 5.5",esforcos:["medium"],revisaoVisual:true}],
      revisar:async dados=>{await conectar?.(dados); dados.antesDeEnviar(); envios.push(dados); return revisar?.(dados)??'{"parecer":"Composição legível."}';}
    }},...opcoes});
  const {conversaId}=await (await api("chat")).json();
  const abrir=async()=> (await api("chat/producao?conversaId="+conversaId)).json();
  const atual=await abrir();
  const pedido={conversaId, producaoId:atual.producaoId,revisao:atual.revisao,cenaId:"c1",selecao};
  const headers={Origin:url,"Sec-Fetch-Site":"same-origin"};
  const post=(acao,corpo,cabecalhos=headers)=>api("chat/revisao-visual/"+acao,{conversaId,...corpo},"POST",cabecalhos);
  const preparar=async(extra={})=>ok(await post("preparar",{...pedido,...extra}));
  const analisar=async chave=>post("analisar",{chave,autorizar:true});
  return {pedido,post,preparar,analisar,envios,capturas,abrir,atual,api,router,pastaDados};
}
async function ok(r) {
  const dados=await r.json();
  assert.equal(r.status,200,JSON.stringify(dados).slice(0,180));
  return dados;
}
async function falha(r,status,code) {
  assert.equal(r.status,status);
  if (code) assert.equal((await r.json()).code,code);
}

test("revisão visual prepara início, meio, fim e o outro lado do corte sem enviar à IA", async t=>{
  const {post,pedido,capturas,envios,abrir,atual}=await montar(t);
  const r=await post("preparar",pedido);
  const {chave,quadros,modelo,tentativa}=await ok(r);
  assert.equal(r.headers.get("cache-control"),"no-store");
  assert.match(chave,/^[a-f0-9-]{36}$/);
  assert.match(modelo,/Opus 5\.5/);
  assert.equal(tentativa,1);
  assert.deepEqual(quadros,[0,44,89,90].map(quadro=>({quadro,imagem:"data:image/jpeg;base64,"+jpg(quadro)})));
  assert.equal(capturas.length,1);
  assert.equal(JSON.stringify(capturas).includes("Abertura"),false);
  assert.equal(envios.length,0);
  assert.deepEqual(await abrir(),atual);
});

test("só a autorização exata permite enviar as imagens exibidas, uma vez e sem o histórico",async t=>{
  const {preparar,post,analisar,envios,abrir,pastaDados}=await montar(t,{capturar:async()=>[jpg(1),jpg(1),jpg(1),jpg(2)]});
  const {chave}=await preparar();
  for (const corpo of [{chave},{chave,autorizar:false},{chave,autorizar:"true"},{chave,autorizar:true,imagem:"externa"}])
    await falha(await post("analisar",corpo),400,"PEDIDO");
  await falha(await post("analisar",{chave,autorizar:true},{}),403);
  await falha(await analisar(randomUUID()),409,"DESATUALIZADA");
  assert.equal(envios.length,0);
  const primeira=await ok(await analisar(chave));
  assert.deepEqual(primeira,{parecer:"Composição legível.",alterou:false,quadros:[]});
  assert.deepEqual(await ok(await analisar(chave)),primeira);
  assert.equal(envios.length,1);
  const blocos=JSON.parse(envios[0].entrada).message.content;
  assert.deepEqual(blocos.filter(b=>b.type==="image").map(b=>b.source.data),[jpg(1),jpg(2)]);
  assert.doesNotMatch(envios[0].entrada,/NÃO COMPARTILHAR|Abertura|Noite Orbital|\.json|cinetic/);
  assert.equal((await abrir()).revisoesVisuais[0].total,1);
  const salvo=readFileSync(join(pastaDados,"estudio.json"),"utf8");
  for (const valor of [chave,jpg(1),"Composição legível."]) assert.ok(!salvo.includes(valor));
});

import { exemploCena3d } from "../interface/src/studio/cena3d.js";
const tridimensional=()=>({v:2,cena3d:exemploCena3d(),escolha:{motor:"raea",versao:"0.2.0",motivo:"Luz no objeto"}});
test("revisão do enquadramento só muda a câmera depois do aceite e mantém descarte após reinício",async t=>{
  const dados=await montar(t,{programa:tridimensional(),revisar:()=>JSON.stringify({
    parecer:"O topo ficou cortado no quadro 44.",ajuste:{fov:48}})});
  const {chave}=await dados.preparar();
  await falha(await dados.post("aceitar",{chave}),409);
  const r=await ok(await dados.analisar(chave));
  assert.equal(r.alterou,true);
  assert.deepEqual(r.quadros.map(q=>q.quadro),[0,44,89,90]);
  assert.deepEqual((await dados.abrir()).entrada,dados.atual.entrada);
  const esperado=structuredClone(dados.atual.entrada);
  esperado.plano.cenas[0].composicao.cena3d.camera.fov=48;
  const recibo=await ok(await dados.post("aceitar",{chave}));
  assert.deepEqual(await ok(await dados.post("aceitar",{chave})),recibo);
  // O evento de revisão pode desmontar o cartão antes da resposta do aceite.
  assert.deepEqual(await ok(await dados.post("cancelar",{chave})),{ok:true});
  const aplicada=await dados.abrir();
  assert.equal(aplicada.fase,"previa");
  assert.deepEqual(aplicada.entrada,esperado);
  assert.deepEqual(aplicada.anterior.entrada,dados.atual.entrada);
  await dados.router.fechar();
  const reinicio=await montar(t,{pastaDados:dados.pastaDados});
  assert.deepEqual(await reinicio.abrir(),aplicada);
  const {conversaId,producaoId,revisao}=aplicada;
  await ok(await reinicio.api("chat/producao/descartar",{conversaId,producaoId,revisao}));
  const restaurada=await reinicio.abrir();
  assert.deepEqual(restaurada.entrada,dados.atual.entrada);
  assert.deepEqual(restaurada.revisoesVisuais,[{cenaId:"c1",total:1}]);
});

test("aplica só a camada 2D pedida e mantém motor, textos, tempos e demais cenas",async t=>{
  const programa={...programaVinil(),escolha:{motor:"hyperframes",versao:"0.10.58",motivo:"Linhas em movimento"}};
  const {preparar,analisar,post,atual,abrir}=await montar(t,{programa,revisar:()=>JSON.stringify({
    parecer:"O disco está muito escuro.",ajuste:{forma:1,cor:"#90ACDE",mover:[-10,0],escalar:0.9}})});
  const {chave}=await preparar();
  await ok(await analisar(chave));
  await ok(await post("aceitar",{chave}));
  const alvo=atual.entrada.plano.cenas[0].composicao.formas[0];
  alvo.cor="#90ACDE";
  alvo.chaves[0].x=-10;
  alvo.chaves[0].escala=0.9;
  assert.deepEqual((await abrir()).entrada,atual.entrada);
});

test("segunda análise usa só o ajuste já mostrado, sem enviar novamente o original nem mudar outra camada",async t=>{
  let n=0;
  const {preparar,analisar,post,envios,abrir,atual,capturas,pastaDados,router}=await montar(t,{
    programa:tridimensional(), capturar:async({video,frames})=>frames.map(()=>jpg(video.montagem.cenas[0].composicao.cena3d.camera.fov)),
    revisar:()=>JSON.stringify({parecer:"O topo está cortado.",ajuste:{fov:++n===1?48:49}})});
  const {chave}=await preparar();
  await falha(await post("refinar",{chave,autorizar:true}),409);
  const r=await ok(await analisar(chave));
  assert.equal(r.ajuste.fov,48);
  assert.equal(r.tentativa,1);
  await falha(await post("refinar",{chave}),400);
  const segundo=()=>post("refinar",{chave,autorizar:true});
  const revisada=await ok(await segundo());
  assert.deepEqual(await ok(await segundo()),revisada);
  assert.equal(revisada.tentativa,2);
  assert.equal(revisada.ajuste.fov,49);
  assert.equal(envios.length,2);
  assert.equal(capturas.length,3);
  const enviado=JSON.parse(envios[1].entrada).message.content.filter(b=>b.type==="image");
  assert.deepEqual(enviado.map(b=>b.source.data),[jpg(48),jpg(40)]);
  assert.deepEqual(capturas[1].frames,[0,44,89]);
  assert.deepEqual((await abrir()).entrada,atual.entrada);
  await ok(await post("aceitar",{chave}));
  const aplicada=await abrir();
  assert.equal(aplicada.entrada.plano.cenas[0].composicao.cena3d.camera.fov,49);
  assert.deepEqual(aplicada.anterior.entrada,atual.entrada);
  await router.fechar();
  const reinicio=await montar(t,{pastaDados});
  await falha(await reinicio.post("preparar",reinicio.pedido),409,"LIMITE");
  assert.deepEqual((await reinicio.abrir()).entrada,aplicada.entrada);
});

test("a IA pode consultar a margem estimada sem ser obrigada a mudar a câmera",async t=>{
  const programa=tridimensional();
  programa.cena3d.camera.fov=12;
  const {preparar,analisar,envios,abrir,atual}=await montar(t,{programa});
  const {chave}=await preparar();
  const r=await ok(await analisar(chave));
  const texto=JSON.parse(envios[0].entrada).message.content[0].text;
  assert.match(texto,/fov=\d+.*if the images/i);
  assert(!r.alterou);
  assert.deepEqual((await abrir()).entrada,atual.entrada);
});

test("recusa modelo automático, conta sem visão, origem alheia, revisão antiga e alteração dos quadros",async t=>{
  const {post,pedido,capturas,envios}=await montar(t);
  for (const escolha of [null,{}, {...selecao,modelo:"sonnet"}, {...selecao,permissao:"leitura"},
    {...selecao,ia:"codex"}, {...selecao,esforco:"max"}]) {
    await falha(await post("preparar",{...pedido,selecao:escolha}),403,"SEM_VISAO");
  }
  await falha(await post("preparar",pedido,{Origin:"https://exemplo.invalid","Sec-Fetch-Site":"cross-site"}),403);
  await falha(await post("preparar",{...pedido,producaoId:randomUUID()}),409,"DESATUALIZADA");
  await falha(await post("preparar",{...pedido,revisao:pedido.revisao+1}),409,"DESATUALIZADA");
  for (const extras of [{quadros:[]},{formato:"4K"},{imagem:jpg(0)},{cenaId:"c99"},{cenaId:"c2"}])
    await falha(await post("preparar",{...pedido,...extras}),400,"PEDIDO");
  assert.equal(envios.length+capturas.length,0);
  for (const recursosProducao of [{direcao:true},{motion:true}]) {
    const desativada=await montar(t,{recursosProducao});
    await falha(await desativada.post("preparar",desativada.pedido),403);
    assert.equal(desativada.capturas.length,0);
  }
});

test("mesmo um corte vizinho com mídia ou contato bloqueia a revisão antes da captura",async t=>{
  for (const adaptar of [
    m=>m.cenas[1].texto="Contato (11) 90000-0000",
    m=>m.cenas[1].texto="nome@example.invalid",
    m=>m.cenas[1].nome="Destino １２３４５６７８",
  ]) {
    const {pedido,post,capturas,envios,abrir,atual}=await montar(t,{adaptar});
    await falha(await post("preparar",pedido),422,"MIDIA_PRIVADA");
    assert.equal(envios.length+capturas.length,0);
    assert.deepEqual(await abrir(),atual);
  }
});

test("grupo, tela, vídeo, dupla e trilha não chegam a formar um rascunho elegível",async t=>{
  for (const adaptar of [
    ...["grupo","tela","dupla","video"].map(fonte=>m=>{
      const c=m.cenas[1];
      delete c.desenho;
      delete c.traco;
      c.fonte=fonte;
      c.arquivo={id:randomUUID(),tipo:"video",nome:"privado.mp4"};
    }),
    m=>m.trilha={id:randomUUID(),tipo:"audio",nome:"privado.mp3"},
  ]) {
    await assert.rejects(montar(t,{adaptar}), {status:400, message:/plano da produção/});
  }
});

test("duas recusas do conector antes das imagens não consomem nenhuma tentativa", async t=>{
  let n=0;
  const {preparar,analisar,atual,abrir,envios}=await montar(t,{
    conectar:()=>{if (++n<=2) throw Error("sem sessão");}
  });
  for (let i=0;i<2;i++) {
    const {chave,tentativa}=await preparar();
    assert.equal(tentativa,1);
    await falha(await analisar(chave),503,"CONECTOR");
    assert.deepEqual(await abrir(),atual);
  }
  const {chave,tentativa}=await preparar();
  assert.equal(tentativa,1);
  await ok(await analisar(chave));
  assert.equal(envios.length,1);
  assert.deepEqual((await abrir()).revisoesVisuais,[{cenaId:"c1",total:1}]);
});

test("cancelar na abertura do conector não entrega quadros nem reduz o limite",async t=>{
  const abertura=Promise.withResolvers(),liberar=Promise.withResolvers();
  const {preparar,analisar,post,atual,abrir,envios}=await montar(t,{
    conectar:()=>{abertura.resolve(); return liberar.promise;}
  });
  const {chave}=await preparar();
  const processo=analisar(chave);
  await abertura.promise;
  try { await ok(await post("cancelar",{chave})); } finally { liberar.resolve(); }
  await falha(await processo,409,"CANCELADO");
  assert.equal(envios.length,0);
  assert.deepEqual(await abrir(),atual);
  assert.equal((await preparar()).tentativa,1);
});

test("cancelar descarta resposta tardia e impede um segundo envio em paralelo",async t=>{
  const inicio=Promise.withResolvers(),fim=Promise.withResolvers();
  const {post,preparar,analisar,envios,abrir,atual,api}=await montar(t,{
    revisar:({sinal})=>{inicio.resolve(sinal); return fim.promise;}
  });
  const {chave}=await preparar();
  const analise=analisar(chave);
  const sinal=await inicio.promise;
  try {
    await falha(await analisar(chave),409,"OCUPADO");
    await falha(await api("chat/nova",{}),409,"OCUPADO");
    for (const rota of ["gravacoes","gravacoes/qualquer/retomar","motores/conferir","motores/opcionais"])
      await falha(await api(rota,{}),409,"OCUPADO");
    assert.equal((await api("gravacoes")).status,200);
    await ok(await post("cancelar",{chave:randomUUID()}));
    assert.equal(sinal.aborted,false);
    await ok(await post("cancelar",{chave}));
    await ok(await post("cancelar",{chave}));
    assert.equal(sinal.aborted,true);
  } finally {
    fim.resolve(JSON.stringify({parecer:"Mudar a cor.",ajuste:{forma:1,cor:"#CC1122"}}));
  }
  await falha(await analise,409,"CANCELADO");
  await falha(await post("aceitar",{chave}),409,"DESATUALIZADA");
  assert.equal(envios.length,1);
  assert.deepEqual((await abrir()).entrada,atual.entrada);
});

test("falha de captura, falta de cota ou resposta fora do contrato preserva a prévia",async t=>{
  const erro=()=>{throw Error("detalhe privado");};
  for (const [opcoes,code] of [
    [{capturar:erro},"CAPTURA"],
    [{revisar:erro},"CONECTOR"],
    [{revisar:()=>JSON.stringify({parecer:"Teste",ajuste:{forma:1,codigo:"invalido"}})},"RESPOSTA"],
    [{revisar:()=>JSON.stringify({parecer:"Teste",ajuste:{forma:1,mover:[500,500],escalar:2.1}})},"RESPOSTA"]
  ]) {
    const {post,preparar,analisar,atual,abrir,pedido,envios}=await montar(t,opcoes);
    if (code==="CAPTURA") {
      await falha(await post("preparar",pedido),503,code);
      assert.equal(envios.length,0);
    } else {
      const {chave}=await preparar();
      await falha(await analisar(chave),code==="RESPOSTA"?422:503,code);
      await falha(await post("aceitar",{chave}),409);
    }
    assert.deepEqual((await abrir()).entrada,atual.entrada);
  }
});

test("falha local antes do segundo envio preserva a comparação e permite autorizar novamente",async t=>{
  let ligacoes=0;
  const {preparar,analisar,post,abrir,envios}=await montar(t,{
    conectar:()=>{if (++ligacoes===2) throw Error("o processo não iniciou");},
    revisar:()=>JSON.stringify({parecer:"Ajuste pontual.",ajuste:{forma:1,cor:"#BADA55"}}),
  });
  const {chave}=await preparar();
  const primeira=await ok(await analisar(chave));
  const segunda=()=>post("refinar",{chave,autorizar:true});
  assert.deepEqual(await ok(await segunda()),{...primeira,falhou:true});
  assert.equal(envios.length,1);
  assert.equal((await abrir()).revisoesVisuais[0].total,1);
  await falha(await post("refinar",{chave}),400,"PEDIDO");
  const repetida=await ok(await segunda());
  assert.equal(repetida.tentativa,2);
  assert.equal(repetida.falhou,undefined);
  assert.equal(envios.length,2);
  await ok(await post("aceitar",{chave}));
  assert.equal((await abrir()).entrada.plano.cenas[0].composicao.formas[0].cor,"#BADA55");
});

// A rota sozinha, com peças de mentira, para controlar estúdio ocupado, disco e registro.
async function montarDireto(t) {
  const {atual,pedido}=await montar(t);
  const estado={producao:structuredClone({...atual,conversaId:pedido.conversaId}),ocupado:false,ocupaNoEnvio:false,semDisco:false};
  const envios=[], capturas=[];
  const app=express();
  app.use(express.json());
  montarRevisaoVisual(app,{
    conversa:{ lerProducao:()=>estado.producao, revisaoVisual:()=>{
      if (estado.semDisco) throw Object.assign(Error("disco"),{status:503});
      return {ok:true};
    }},
    ia:{ modeloVisual:async()=>"Opus 5.5", revisarVisual:async(_selecao,dados,_sinal,antesDeEnviar)=>{
      if (estado.ocupaNoEnvio) estado.ocupado=true;
      antesDeEnviar("Opus 5.5");
      envios.push(dados);
      return JSON.stringify({parecer:"Ajuste pontual.",ajuste:{forma:1,cor:envios.length===1?"#BADA55":"#CC1122"}});
    }},
    recursos:capacidades,
    indisponivel:()=>estado.ocupado,
    capturar:async({frames})=>{capturas.push(frames); return frames.map(jpg);},
  });
  const {url}=await servir(t,app);
  const post=(acao,corpo)=>fetch(url+"/ads/chat/revisao-visual/"+acao,{method:"POST",
    headers:{"Content-Type":"application/json",Origin:url,"Sec-Fetch-Site":"same-origin"},
    body:JSON.stringify({conversaId:pedido.conversaId,...corpo})});
  const primeira=async()=>{
    const {chave}=await ok(await post("preparar",pedido));
    const resultado=await ok(await post("analisar",{chave,autorizar:true}));
    return {chave,resultado,segunda:()=>post("refinar",{chave,autorizar:true})};
  };
  return {estado,post,primeira,pedido,envios,capturas};
}

test("estúdio ocupado antes do segundo envio mantém a primeira proposta",async t=>{
  for (const momento of ["ocupado","ocupaNoEnvio"]) {
    const {estado,post,primeira,envios}=await montarDireto(t);
    const {chave,resultado,segunda}=await primeira();
    estado[momento]=true;
    assert.deepEqual(await ok(await segunda()),{...resultado,falhou:true});
    assert.equal(envios.length,1);
    estado.ocupado=estado.ocupaNoEnvio=false;
    assert.equal((await ok(await segunda())).tentativa,2);
    assert.equal(envios.length,2);
    estado.ocupado=true;
    await falha(await segunda(),409,"OCUPADO");
    estado.ocupado=false;
    await ok(await post("aceitar",{chave}));
  }
});

test("disco falhando no registro do segundo envio mantém a primeira proposta",async t=>{
  const {estado,post,primeira,envios}=await montarDireto(t);
  const {chave,resultado,segunda}=await primeira();
  estado.semDisco=true;
  assert.deepEqual(await ok(await segunda()),{...resultado,falhou:true});
  assert.equal(envios.length,1);
  estado.semDisco=false;
  await ok(await post("aceitar",{chave}));
});

test("prévia alterada antes do segundo envio continua desatualizando a revisão",async t=>{
  const {estado,primeira,envios}=await montarDireto(t);
  const {segunda}=await primeira();
  estado.producao.revisao++;
  await falha(await segunda(),409,"DESATUALIZADA");
  assert.equal(envios.length,1);
});

test("registro adulterado com mídia é barrado antes da captura",async t=>{
  const {estado,post,pedido,capturas}=await montarDireto(t);
  const original=estado.producao.entrada;
  for (const adulterar of [
    ...["grupo","tela","dupla","video"].map(fonte=>m=>m.cenas[1].fonte=fonte),
    m=>m.cenas[0].arquivo={id:randomUUID()},
    m=>m.cenas[0].segundo={id:randomUUID()},
    m=>m.trilha={id:randomUUID()},
  ]) {
    estado.producao.entrada=structuredClone(original);
    adulterar(estado.producao.entrada.plano);
    await falha(await post("preparar",pedido),422,"MIDIA_PRIVADA");
  }
  assert.equal(capturas.length,0);
});

test("falha no refinamento ou pedido para outra camada conserva a primeira proposta",async t=>{
  for (const refinar of [()=>{throw Error("sem cota");}, ()=>({forma:2,cor:"#FFFFFF"})]) {
    let n=0;
    const {preparar,analisar,post,abrir,atual}=await montar(t,{revisar:()=>JSON.stringify({
      parecer:"Realce de contraste.",ajuste:++n===1 ? {forma:1,cor:"#BADA55"} : refinar()})});
    const {chave}=await preparar();
    const aceita=await ok(await analisar(chave));
    const segunda=await ok(await post("refinar",{chave,autorizar:true}));
    assert.deepEqual(segunda,{...aceita,tentativa:2,falhou:true});
    await ok(await post("aceitar",{chave}));
    atual.entrada.plano.cenas[0].composicao.formas[0].cor="#BADA55";
    assert.deepEqual((await abrir()).entrada,atual.entrada);
  }
});
