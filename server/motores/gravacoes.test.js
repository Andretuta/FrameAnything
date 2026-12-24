import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { join } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { apiTeste, pastaTemporaria } from "../apoioTeste.js";
import { criarAdsStore } from "../adsStore.js";
import { abrirVideo, criarPrevia2D, salvarVideo } from "../revisaoVideo.js";
import { programarCena } from "../montagem.js";
import { programaVinil } from "../exemploMotionTeste.js";
import { criarAcoes } from "../acoes.js";
import { criarFila } from "./fila.js";
import { preparar, validarFicha } from "./plano.js";
import { nomeVideo, extensao, exigirEspaco, apagarTemporarios } from "./arquivos.js";
import { novaCena } from "../../interface/src/studio/revisao.js";
import { FORMATOS } from "../../interface/src/studio/montagem.js";
import { ID_EXEMPLO } from "../../interface/src/studio/exemploCinetic.js";
import { reduzirFila } from "../../interface/src/studio/gravacao.js";

// O dublê testa o contrato do servidor. scripts/qa-interface.py em modo
// gravacao verifica o encoder e o arquivo verdadeiro em um PC com NVIDIA.
function dublê(antes=async()=>{}) {
  return {
    instalado:()=>true, diagnosticar:async()=>({ protecao:true, rustRGB:true, rustRegioes:false }),
    async executar(op) {
      const {pasta,formatos,plano,video,sinal,informar}=op;
      informar({etapa:"gravando",formato:formatos[0],quadro:1});
      await antes(op);
      sinal.throwIfAborted();
      const final=join(pasta,"final");
      fs.mkdirSync(final);
      fs.writeFileSync(join(final,"edit.json"),JSON.stringify(plano.mapa));
      return formatos.map(formato=>{
        const [largura,altura]=FORMATOS[formato], {fps}=video.montagem;
        const b=Buffer.from("teste de transmissão "+formato);
        fs.writeFileSync(join(final,nomeVideo(formato)),b);
        fs.writeFileSync(join(final,"capa-"+formato.replace(":","x")+".jpg"),jpg);
        return {formato,largura,altura,fps,quadros:plano.quadros,segundos:plano.quadros/fps,
          som:false,pico:null,lufs:null,amostras:3,erroMaximo:0,bytes:b.length};
      });
    },
  };
}
const montar = async (t,motorCinetic=dublê(),opcoes={})=>{
  const pastaDados=opcoes.pastaDados ?? pastaTemporaria(t);
  const {api,url,router}=await apiTeste(t,{pastaDados,motorCinetic,...opcoes});
  async function ler(caminho,...resto) {
    const r=await api(caminho,...resto);
    assert.ok(r.ok,caminho+" · "+r.status);
    return r.json();
  }
  async function ficha(id=ID_EXEMPLO) {return ler("gravacoes/ficha/"+id);}
  async function pedido(id=ID_EXEMPLO,extras={}) {
    const f=await ficha(id);
    return { id,revisaoEdicao:f.revisaoEdicao,pedidoId:randomUUID(),formatos:[f.formato],...extras };
  }
  async function salvar(cenas,extras={}) {
    const {id,versao,plano}=await ler("chat/montagens/novo");
    return ler("chat/montagens",{aprovar:false,edicao:{id,versao,nome:"Teste",plano:{...plano,cenas,...extras}}});
  }
  async function ate(j,etapa="concluido") {
    for (let i=0; i<250; i++) {
      const d=await ler("gravacoes/"+j.trabalhoId);
      if (d.etapa===etapa) return d;
      if (d.terminou) assert.fail(d.etapa+" · "+d.erro);
      await esperar(10);
    }
    assert.fail("Não chegou a "+etapa);
  }
  const enviar=(j,arq,body,token=j.token)=>fetch(url+"/api/studio/gravacoes/"+j.trabalhoId+"/midia/"+arq.id,{
    method:"PUT",headers:{"Content-Type":"application/octet-stream","X-Gravacao":token},body,
  });
  return {api,ler,ficha,pedido,salvar,ate,enviar,pastaDados,router};
};
const foto=()=>({id:randomUUID(),tipo:"imagem",nome:"nome particular.jpg"});
const desenho=()=>novaCena({fonte:"arte",desenho:"onda",texto:"Teste"});
const jpg=Buffer.from([255,216,255,0,0,0,0,0,0,0,0,0,255,217]);

test("um segundo disco recebe o MP4 apenas por escolha e o histórico o reencontra", async t=>{
  const extra=pastaTemporaria(t), discosLocais={Z:extra};
  const s=await montar(t,dublê(),{discosLocais});
  const opcoes=await s.ler("gravacoes/discos");
  assert.deepEqual(opcoes.map(o=>o.id),["local","Z"]);
  assert.ok(!JSON.stringify(opcoes).includes("estudio-teste-"));
  assert.deepEqual(fs.readdirSync(extra),[]);
  for (const disco of ["Z:","..","G","/etc",{},null]) {
    assert.equal((await s.api("gravacoes",await s.pedido(ID_EXEMPLO,{disco}))).status,400);
  }
  const j=await s.ate(await s.ler("gravacoes",await s.pedido(ID_EXEMPLO,{disco:"Z"})));
  assert.equal(j.disco,"Z");
  const [nome]=fs.readdirSync(extra);
  assert.match(nome,/^AdStudio-Gravacoes-/);
  assert.ok(fs.existsSync(join(extra,nome,j.trabalhoId,"entrega","video-9x16.mp4")));
  const r=await montar(t,dublê(),{pastaDados:s.pastaDados,discosLocais});
  assert.equal((await r.api("saida/"+j.trabalhoId+"/video-9x16.mp4")).status,200);
  const isolado=await montar(t,dublê(),{pastaDados:s.pastaDados,discosLocais:{}});
  const estado=await isolado.ler("gravacoes");
  assert.match(estado.aviso,/disco/);
  assert.deepEqual(estado.trabalhos,[]);
});

test("o motor recebe a pasta dos quadros guardados no disco de destino",async t=>{
  const extra=pastaTemporaria(t), recebidas=[];
  const s=await montar(t,dublê(op=>recebidas.push(op.pastaCenas)),{discosLocais:{Z:extra}});
  await s.ler("gravacoes/discos");
  await s.ate(await s.ler("gravacoes",await s.pedido(ID_EXEMPLO,{disco:"Z"})));
  const [nome]=fs.readdirSync(extra);
  assert.deepEqual(recebidas,[join(extra,nome,"cenas")]);
});

test("a falta de espaço apaga os quadros guardados antes de recusar",t=>{
  const pasta=fs.realpathSync(pastaTemporaria(t)), cenas=join(pasta,"cenas");
  fs.mkdirSync(cenas);
  fs.writeFileSync(join(cenas,"quadro.png"),jpg);
  exigirEspaco(pasta,0,cenas);
  assert.ok(fs.existsSync(cenas));
  assert.throws(()=>exigirEspaco(pasta,Number.MAX_SAFE_INTEGER,cenas),e=>e.status===507);
  assert.equal(fs.existsSync(cenas),false);
});

test("uma sobra presa conserva a marca e é apagada na tentativa seguinte",t=>{
  const pasta=fs.realpathSync(pastaTemporaria(t)), tmp=join(pasta,"trabalho"), id=randomUUID();
  fs.mkdirSync(join(tmp,"exec-1"),{recursive:true});
  fs.writeFileSync(join(tmp,"dono.json"),JSON.stringify({id}));
  const original=fs.rmSync;
  const preso=t.mock.method(fs,"rmSync",(caminho,opcoes)=>{
    if (caminho.includes("exec-1")) throw Object.assign(new Error("presa"),{code:"EBUSY"});
    return original(caminho,opcoes);
  });
  assert.throws(()=>apagarTemporarios(pasta,id),{code:"EBUSY"});
  assert.ok(fs.existsSync(join(tmp,"dono.json")));
  preso.mock.restore();
  apagarTemporarios(pasta,id);
  assert.equal(fs.existsSync(tmp),false);
});

test("uma cópia presa por um processo que caiu sai sozinha, sem esperar o estúdio reabrir",async t=>{
  const original=fs.rmSync;
  let presa=true;
  t.mock.method(fs,"rmSync",(caminho,opcoes)=>{
    if (presa && String(caminho).endsWith("presa.mp4")) throw Object.assign(new Error("presa"),{code:"EBUSY"});
    return original(caminho,opcoes);
  });
  const s=await montar(t,dublê(async({pasta})=>{
    fs.writeFileSync(join(pasta,"presa.mp4"),"grupo sem cobertura");
    throw new Error("queda");
  }));
  const j=await s.ate(await s.ler("gravacoes",await s.pedido()),"falhou");
  const tmp=join(s.pastaDados,"gravacoes",j.trabalhoId,"trabalho");
  assert.ok(fs.existsSync(join(tmp,"presa.mp4")));
  presa=false;
  for (let i=0; i<300 && fs.existsSync(tmp); i++) await esperar(10);
  assert.equal(fs.existsSync(tmp),false);
  assert.equal((await s.ler("gravacoes")).aviso,"");
});

test("arte programada e mídia de grupo nunca dividem o mesmo vídeo, nem dentro da mesma cena",async t=>{
  const s=await montar(t,dublê(()=>assert.fail("Não deveria gravar")),{recursosProducao:{direcao:true,skills:true,motion:true}});
  const composicao=programaVinil(), arte=()=>novaCena({fonte:"arte",composicao});
  const {id,versao,plano}=await s.ler("chat/montagens/novo");
  const salvar=cenas=>s.api("chat/montagens",{aprovar:false,edicao:{id,versao,nome:"Misto",plano:{...plano,cenas}}});
  // Controle: as mesmas cenas separadas são aceitas.
  for (const cenas of [[arte()],[novaCena({fonte:"grupo",arquivo:foto()})]]) assert.equal((await salvar(cenas)).status,200);
  for (const cenas of [
    [arte(),novaCena({fonte:"grupo",arquivo:foto()})],
    [arte(),novaCena({fonte:"dupla",arquivo:foto(),segundo:foto()})],
    [novaCena({fonte:"grupo",arquivo:foto(),composicao})],
    [novaCena({fonte:"arte",arquivo:foto(),composicao})],
  ]) assert.equal((await salvar(cenas)).status,400);
  // Um estado antigo ou alterado fora do editor também não chega ao gravador.
  const ads=criarAdsStore();
  const salvo=salvarVideo(ads,{id:"novo",versao:"novo",nome:"Grupo",plano:{...abrirVideo(ads,"novo").plano,
    cenas:[novaCena({fonte:"grupo",arquivo:foto()})]}},false,()=>true);
  assert.deepEqual(preparar(ads,salvo.id).ficha.bloqueios,[]);
  assert.throws(()=>programarCena(ads.variations.get(salvo.id).montagem,ads.variations.get(salvo.id).montagem.cenas[0].id,composicao));
  ads.variations.get(salvo.id).montagem.cenas[0].composicao=composicao;
  const {ficha,video,plano:quadros}=preparar(ads,salvo.id);
  assert.deepEqual([video,quadros],[undefined,undefined]);
  assert.throws(()=>validarFicha(ficha,{revisaoEdicao:ficha.revisaoEdicao}),e=>e.status===422);
});

test("a prova simulada, o checkbox de tela e um encoder sem conferência não liberam dados de grupo",async t=>{
  const s=await montar(t);
  const a=foto();
  const v=await s.salvar([novaCena({fonte:"grupo",arquivo:a})]);
  const j=await s.ler("gravacoes",await s.pedido(v.id,{telaConferida:true}));
  assert.equal((await s.enviar(j,a,jpg)).status,200);
  const fim=await s.ate(j,"falhou");
  assert.match(fim.erro,/proteção de telefones/);
  for (const nome of ["video-9x16.mp4","capa-9x16.jpg","edit.json"]) {
    assert.equal((await s.api("saida/"+j.trabalhoId+"/"+nome)).status,404);
  }
  assert.ok(!fs.existsSync(join(s.pastaDados,"gravacoes",j.trabalhoId,"trabalho")));
});

function motorComCobertura(aoGravar=()=>{}) {
  const basico=dublê();
  return {...basico,async executar(op) {
    const saidas=await basico.executar(op);
    for (const r of saidas) {
      if (!op.protecao) continue;
      const {modo,lacre,origens,analisados}=op.protecao;
      r.protecao={versao:1,modo,lacre,origens,analisados,cobertos:analisados,conferidos:r.quadros,integrais:0};
    }
    aoGravar(op,saidas);
    return saidas;
  }};
}

test("o segundo arquivo da dupla é protegido, assim como cópias idênticas em outro papel",async t=>{
  const vistos=[];
  const s=await montar(t,motorComCobertura(op=>vistos.push(op)));
  const a=foto(), b=foto();
  const v=await s.salvar([novaCena({fonte:"dupla",arquivo:a,segundo:b})]);
  const j=await s.ler("gravacoes",await s.pedido(v.id,{formatos:["9:16","16:9"]}));
  for (const f of [a,b]) assert.equal((await s.enviar(j,f,jpg)).status,200);
  const d=await s.ate(j);
  assert.equal(vistos[0].video.montagem.cenas[0].segundo.id,b.id);
  assert.ok(vistos[0].arquivos.every(a=>a.protegido));
  assert.doesNotMatch(JSON.stringify(vistos[0].video),/nome particular/);
  assert.equal(d.resultados[0].protecao.analisados,d.quadros*2);
  assert.equal(d.resultados[1].protecao.conferidos,d.quadros);
  assert.doesNotMatch(JSON.stringify(d),/lacre|marcas/);
  const outro=foto();
  const salvo=await s.salvar([novaCena({fonte:"produto",arquivo:outro})]);
  const k=await s.ler("gravacoes",await s.pedido(salvo.id));
  await s.enviar(k,outro,jpg);
  assert.equal((await s.ate(k)).resultados[0].protecao.origens,1);
});

test("proteger telas também elimina a exigência de atestado, sem aceitar faixa inválida ou contagens do cliente",async t=>{
  const s=await montar(t,motorComCobertura());
  const a=foto();
  const v=await s.salvar([novaCena({fonte:"tela",arquivo:a})]);
  const base={modo:"texto",todas:true};
  for (const p of [null,[],{...base,conferidos:12},{...base,modo:"ocr"}, {...base,todas:1},
    ...[[0,91],[100,90],[80,80],[-1,2],[.4,22],[0,4,8],[45,101]].map(faixa=>({...base,faixa}))]) {
    assert.equal((await s.api("gravacoes",await s.pedido(v.id,{protecao:p}))).status,400);
  }
  const j=await s.ler("gravacoes",await s.pedido(v.id,{protecao:{...base,faixa:[0,20]}}));
  await s.enviar(j,a,jpg);
  assert.equal((await s.ate(j)).resultados[0].protecao.modo,"texto");
});

test("um único formato com prova incompleta impede a publicação do conjunto inteiro",async t=>{
  for (const campo of ["analisados","conferidos","lacre","modo","origens","integrais"]) {
    const s=await montar(t,motorComCobertura((_,r)=>{r[1].protecao[campo]=-1;}));
    const a=foto(), v=await s.salvar([novaCena({fonte:"grupo",arquivo:a})]);
    const j=await s.ler("gravacoes",await s.pedido(v.id,{formatos:["9:16","4:5"]}));
    await s.enviar(j,a,jpg);
    assert.match((await s.ate(j,"falhou")).erro,/proteção/);
    assert.equal((await s.api("saida/"+j.trabalhoId+"/video-9x16.mp4")).status,404);
  }
});

test("um número na legenda ou no mapa de cortes não acompanha a entrega nem o erro",async t=>{
  const s=await montar(t);
  for (const props of [{texto:"Ligue +55 (11) 90000-0000"},{nome:"Contato 11 90000-0000"},
    {texto:"Ligue \u202a[１１]\u2060 ９００００‑００００\u202c"},{nome:"Contato ١١ ٩٠٠٠٠-٠٠٠٠"}]) {
    const v=await s.salvar([novaCena({fonte:"grupo",arquivo:foto(),...props})]);
    const f=await s.ficha(v.id);
    assert.match(f.bloqueios.join(),/telefone/);
    assert.doesNotMatch(JSON.stringify(f),/90000/);
  }
});

test("o gravador e as entregas só aceitam o estúdio local e a mesma origem",async t=>{
  const local=await montar(t), rede=await montar(t,dublê(),{aberto:true});
  for (const rota of ["gravacoes","gravacoes/eventos","saida/um/video.mp4","motores"]) {
    assert.equal((await rede.api(rota)).status,403);
    assert.equal((await local.api(rota,undefined,"GET",{Origin:"https://fora.invalid"})).status,403);
    assert.equal((await local.api(rota,undefined,"GET",{"Sec-Fetch-Site":"cross-site"})).status,403);
  }
  assert.equal((await local.api("gravacoes",{},"POST",{"Content-Type":"text/plain"})).status,415);
  const verificado = await local.ler("motores/conferir",{});
  assert.equal(verificado.testado,false);
  assert.deepEqual(verificado.aceleracao,{pixels:true,regioes:false});
});

test("o ensaio não altera a campanha, o pedido é idempotente e a leitura do fluxo não cria trabalhos",async t=>{
  let total=0;
  const {ler,api,pedido,ate}=await montar(t,dublê(()=>{total++;}));
  const antes=await ler("state");
  const p=await pedido(ID_EXEMPLO,{formatos:["9:16","4:5","16:9"]});
  for(const extra of [{formatos:[]},{formatos:["9:16","9:16"]},{formatos:["16:10"]},{arquivo:"out"},{semSom:1},{id:false},{pedidoId:".."}]) {
    assert.equal((await api("gravacoes",{...p,...extra})).status,400);
  }
  assert.equal((await api("gravacoes",{...p,revisaoEdicao:"a".repeat(24)})).status,409);
  const leitor=(await api("gravacoes/eventos")).body.pipeThrough(new TextDecoderStream()).getReader();
  const e=await leitor.read();
  assert.match(e.value,/"trabalhos":\[\]/);
  await leitor.cancel();
  const j=await ler("gravacoes",p);
  const repetido=await ler("gravacoes",p);
  assert.equal(j.trabalhoId,repetido.trabalhoId);
  assert.equal((await api("gravacoes",{...p,semSom:true})).status,409);
  const d=await ate(j);
  assert.equal(total,1);
  assert.equal(d.progresso,100);
  assert.equal(d.resultados.length,3);
  assert.ok(d.resultados.every(r=>r.quadros===180 && r.fps===30 && /^[a-f0-9]{64}$/.test(r.sha256)));
  assert.equal((await ler("motores")).testado,true);
  assert.deepEqual((await ler("state")).variations,antes.variations);
});

test("a entrega aceita intervalos, valida a integridade e sobrevive à reinicialização",async t=>{
  const s=await montar(t);
  const p=await s.pedido(), j=await s.ate(await s.ler("gravacoes",p));
  const id=j.trabalhoId, pasta=join(s.pastaDados,"gravacoes",id);
  assert.ok(!fs.existsSync(join(pasta,"trabalho")));
  await s.router.fechar();
  const r=await montar(t,dublê(),{pastaDados:s.pastaDados});
  assert.equal((await r.ler("motores")).testado,true);
  assert.equal((await r.ler("gravacoes",p)).trabalhoId,id);
  assert.equal((await r.ler("gravacoes")).trabalhos[0].etapa,"concluido");
  const url="saida/"+id+"/";
  assert.equal((await r.ler(url+"edit.json")).length,4);
  assert.equal((await r.api(url+"capa-9x16.jpg")).headers.get("content-type"),"image/jpeg");
  const parcial=await r.api(url+"video-9x16.mp4",undefined,"GET",{Range:"bytes=0-3"});
  assert.equal(parcial.status,206);
  assert.equal(await parcial.text(),"test");
  assert.equal((await r.api(url+"manifesto.json")).status,404);
  assert.equal((await r.api(url+"video-4x5.mp4")).status,404);
  assert.equal((await r.api(url+"..%2Festudio.json")).status,404);
  fs.writeFileSync(join(pasta,"entrega","video-9x16.mp4"),"conteúdo adulterado");
  assert.equal((await r.api(url+"video-9x16.mp4")).status,409);
});

test("a seleção respeita correções, revisão, privacidade, telas e o fps salvo",async t=>{
  const {api,ler,pedido,salvar,ficha,ate}=await montar(t);
  assert.equal((await api("gravacoes",await pedido("ad-02",{formatos:["9:16"]}))).status,422);
  const faltou=await salvar([novaCena()]);
  assert.match((await ficha(faltou.id)).bloqueios.join(","),/desenho/);
  const privada=foto();
  for (const c of [novaCena({fonte:"grupo",arquivo:privada}),novaCena({fonte:"dupla",arquivo:foto(),segundo:privada}),
    novaCena({fonte:"produto",arquivo:privada})]) {
    const v=await salvar([c]);
    const f=await ficha(v.id);
    assert.equal(f.grupo,true);
    assert.deepEqual(f.bloqueios,[]);
    assert.equal(f.arquivos.find(a=>a.id===privada.id).grupo,true);
    assert.equal((await api("gravacoes",await pedido(v.id,{protecao:{modo:"desligado",todas:false}}))).status,400);
  }
  const tela=await salvar([novaCena({fonte:"tela",arquivo:foto()})]);
  assert.equal((await api("gravacoes",await pedido(tela.id))).status,422);
  const v=await salvar([desenho()],{fps:60});
  assert.equal(v.plano.fps,60);
  const j=await ate(await ler("gravacoes",await pedido(v.id)));
  assert.equal(j.resultados[0].fps,60);
  const velho=await pedido(v.id);
  await ler("variations/"+v.id,{layout:{fadeFromBlack:true}},"PATCH");
  assert.equal((await api("gravacoes",velho)).status,409);
  assert.equal((await api("gravacoes",await pedido(v.id))).status,422);
  assert.equal((await ler("gravacoes/"+j.trabalhoId)).anterior,true);
});

test("envios privados são limitados aos arquivos pedidos, conferem o conteúdo, aceitam retomada e são removidos",async t=>{
  const a=foto(),b=foto(),trilha={...foto(),tipo:"audio"};
  let arquivos;
  const {ler,api,salvar,enviar,pedido,ate,pastaDados}=await montar(t,dublê(op=>{
    arquivos=op.arquivos;
    assert.doesNotMatch(JSON.stringify(op.video),/nome particular/);
  }));
  const v=await salvar([a,b,a].map(arquivo=>novaCena({arquivo})),{trilha,fps:24});
  const j=await ler("gravacoes",await pedido(v.id,{semSom:true})), id=j.trabalhoId;
  assert.equal(j.pendentes.length,2);
  assert.ok(j.token);
  assert.ok(!JSON.stringify(await ler("gravacoes")).includes(j.token));
  assert.equal((await enviar(j,trilha,jpg)).status,404);
  assert.equal((await enviar(j,a,jpg,"errado")).status,403);
  assert.equal((await enviar(j,a,Buffer.alloc(44))).status,415);
  assert.equal((await enviar(j,a,jpg)).status,200);
  assert.equal((await enviar(j,a,jpg)).status,200);
  assert.equal((await enviar(j,a,Buffer.concat([jpg,Buffer.alloc(4)]))).status,409);
  const proximo=await ler("gravacoes/"+id+"/retomar",{});
  assert.equal((await enviar(j,b,jpg)).status,403);
  assert.equal((await enviar(proximo,b,jpg)).status,200);
  const resultado=await ate(j);
  assert.equal(resultado.resultados[0].fps,24);
  assert.equal(arquivos.length,2);
  assert.ok(!fs.existsSync(join(pastaDados,"gravacoes",id,"trabalho")));
  assert.equal((await api("gravacoes/"+id+"/retomar",{})).status,409);
});

test("a fila serializa a placa, cancela sem repetição e preserva o último vídeo em caso de falha",async t=>{
  const pares=[];
  const inicio=Promise.withResolvers(), fim=Promise.withResolvers();
  const s=await montar(t,dublê(async op=>{
    pares.push(op.formatos[0]);
    if (op.formatos[0]==="4:5") {
      inicio.resolve();
      await new Promise(ok=>op.sinal.addEventListener("abort",ok,{once:true}));
      fim.resolve();
    }
    if(op.formatos[0]==="16:9") throw new Error("Caminho ou conteúdo privado");
  }));
  const primeiro=await s.ate(await s.ler("gravacoes",await s.pedido()));
  const a=await s.ler("gravacoes",await s.pedido(ID_EXEMPLO,{formatos:["4:5"]}));
  await inicio.promise;
  const b=await s.ler("gravacoes",await s.pedido(ID_EXEMPLO,{formatos:["16:9"]}));
  assert.equal(b.etapa,"na_fila");
  assert.deepEqual(pares,["9:16","4:5"]);
  assert.equal((await s.api("gravacoes",await s.pedido(ID_EXEMPLO,{formatos:["4:5"]}))).status,409);
  const rota="gravacoes/"+a.trabalhoId+"/cancelar";
  await s.ler(rota,{});await fim.promise;
  await s.ate(a,"cancelado");
  assert.equal((await s.ler(rota,{})).etapa,"cancelado");
  assert.doesNotMatch((await s.ate(b,"falhou")).erro,/privado/);
  assert.equal((await s.api("saida/"+b.trabalhoId+"/video-16x9.mp4")).status,404);
  assert.ok((await s.api("saida/"+primeiro.trabalhoId+"/video-9x16.mp4")).ok);
});

test("um envio abandonado expira, limpa as fontes e libera a mesma edição para nova tentativa",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const pastaDados=pastaTemporaria(t), ads=criarAdsStore();
  const plano={...abrirVideo(ads,"novo").plano,cenas:[novaCena({arquivo:foto()})]};
  const v=salvarVideo(ads,{id:"novo",versao:"novo",plano,nome:"Envio"},false,()=>true);
  const fila=criarFila(ads,{pastaDados,motorCinetic:dublê()});
  const p={id:v.id,revisaoEdicao:v.versao,pedidoId:randomUUID(),formatos:["9:16"]};
  const {trabalhoId}=fila.solicitar(p);
  const tmp=join(pastaDados,"gravacoes",trabalhoId,"trabalho");
  fs.writeFileSync(join(tmp,"parcial.parte"),jpg);
  t.mock.timers.tick(29*60*1000);
  fila.retomar(trabalhoId);
  t.mock.timers.tick(2*60*1000);
  assert.equal(fila.ver(trabalhoId).etapa,"esperando_midias");
  t.mock.timers.tick(29*60*1000);
  assert.equal(fila.ver(trabalhoId).etapa,"interrompido");
  assert.equal(fs.existsSync(tmp),false);
  assert.equal(fila.solicitar({...p,pedidoId:randomUUID()}).etapa,"esperando_midias");
  fila.fechar();
});

test("uma queda antes da entrega invalida só o trabalho incompleto e não reexecuta o pedido",async t=>{
  const s=await montar(t), sucesso=await s.ate(await s.ler("gravacoes",await s.pedido()));
  const original=join(s.pastaDados,"gravacoes",sucesso.trabalhoId,"estado.json");
  const e=JSON.parse(fs.readFileSync(original,"utf8"));
  // Simula queda após publicar a pasta e antes de atualizar o índice.
  Object.assign(e.dados,{etapa:"publicando",progresso:99,resultados:[]});
  fs.writeFileSync(original,JSON.stringify(e));
  const id=randomUUID(), dir=join(s.pastaDados,"gravacoes",id), tmp=join(dir,"trabalho");
  fs.mkdirSync(tmp,{recursive:true});
  fs.writeFileSync(join(tmp,"dono.json"),JSON.stringify({id,pid:0}));
  fs.writeFileSync(join(tmp,"incompleto.mp4"),"parcial");
  e.pedidoId=randomUUID();
  Object.assign(e.dados,{trabalhoId:id,etapa:"gravando"});
  fs.writeFileSync(join(dir,"estado.json"),JSON.stringify(e));
  await s.router.fechar();
  const r=await montar(t,dublê(()=>assert.fail("Não deveria reexecutar")),{pastaDados:s.pastaDados});
  assert.equal((await r.ler("gravacoes/"+id)).etapa,"interrompido");
  assert.equal(fs.existsSync(tmp),false);
  const d=await r.ler("gravacoes/"+sucesso.trabalhoId);
  assert.equal(d.etapa,"concluido");
  assert.equal(d.resultados.length,1);
  assert.equal((await r.api("saida/"+sucesso.trabalhoId+"/video-9x16.mp4")).status,200);
});

test("a conferência final verifica os IDs da edição gravada mesmo depois da troca das cenas",async t=>{
  const arq=foto(), inicio=Promise.withResolvers(), liberar=Promise.withResolvers();
  const s=await montar(t,dublê(async()=>{inicio.resolve();await liberar.promise;}));
  const v=await s.salvar([novaCena({arquivo:arq})]);
  const j=await s.ler("gravacoes",await s.pedido(v.id));
  assert.equal((await s.enviar(j,arq,jpg)).status,200);
  await inicio.promise;
  try {
    const edicao=await s.ler("chat/montagens/"+v.id);
    await s.ler("chat/montagens",{aprovar:false,edicao:{id:v.id,versao:edicao.versao,nome:"Sem arquivo",plano:{...edicao.plano,cenas:[desenho()]}}});
    await s.salvar([novaCena({fonte:"grupo",arquivo:arq})]);
    assert.equal((await s.ficha(v.id)).bloqueios.length,0);
  } finally { liberar.resolve(); }
  assert.match((await s.ate(j,"falhou")).erro,/dados de grupo/);
  assert.equal((await s.api("saida/"+j.trabalhoId+"/video-9x16.mp4")).status,404);
});

test("uma cópia do grupo recebida sob outro ID antes da entrega também impede a publicação crua",async t=>{
  const a=foto(), b=foto(), inicio=Promise.withResolvers(), liberar=Promise.withResolvers();
  const s=await montar(t,dublê(async()=>{inicio.resolve();await liberar.promise;}));
  const v=await s.salvar([novaCena({arquivo:a})]);
  const j=await s.ler("gravacoes",await s.pedido(v.id));
  assert.equal((await s.enviar(j,a,jpg)).status,200);
  await inicio.promise;
  try {
    const privado=await s.salvar([novaCena({fonte:"grupo",arquivo:b})]);
    const outro=await s.ler("gravacoes",await s.pedido(privado.id));
    assert.equal((await s.enviar(outro,b,jpg)).status,200);
  } finally { liberar.resolve(); }
  assert.match((await s.ate(j,"falhou")).erro,/dados de grupo/);
  assert.equal((await s.api("saida/"+j.trabalhoId+"/video-9x16.mp4")).status,404);
});

test("uma entrega incompleta de dois formatos não publica nem o primeiro",async t=>{
  const motor=dublê(), executar=motor.executar;
  motor.executar=async op=>[ (await executar(op))[0] ];
  const s=await montar(t,motor);
  const j=await s.ler("gravacoes",await s.pedido(ID_EXEMPLO,{formatos:["9:16","4:5"]}));
  await s.ate(j,"falhou");
  assert.equal((await s.api("saida/"+j.trabalhoId+"/video-9x16.mp4")).status,404);
});

test("o chat pode preparar um MP4 e consultar o andamento sem confirmar a gravação nem expor as mídias",async t=>{
  const ads=criarAdsStore(), inicial=abrirVideo(ads,"novo");
  const plano={...inicial.plano,cenas:[novaCena({arquivo:foto()})]};
  const v=salvarVideo(ads,{id:"novo",versao:"novo",plano,nome:"Corte"},false,()=>true);
  const gravacoes=criarFila(ads,{pastaDados:pastaTemporaria(t),motorCinetic:dublê()});
  const eventos=[], acoes=criarAcoes({ads,gravacoes,emitir:e=>eventos.push(e)});
  const antes=ads.versao();
  assert.equal((await acoes.executar("preparar_gravacao",{id:v.id,formato:"4:5"})).ok,true);
  assert.deepEqual(eventos,[{tipo:"gravacao",id:v.id,revisaoEdicao:v.versao,formato:"4:5"}]);
  assert.equal(gravacoes.estado().trabalhos.length,0);
  assert.equal(ads.versao(),antes);
  assert.equal((await acoes.executar("preparar_gravacao",{id:v.id,formato:"mkv"})).ok,false);
  const resultado=await acoes.executar("ver_gravacao",{id:v.id});
  assert.equal(resultado.ok,true);
  assert.ok(!JSON.stringify(resultado).includes(plano.cenas[0].arquivo.id));
  assert.doesNotMatch(JSON.stringify(resultado),/nome particular/);
  assert.equal(preparar(ads,v.id).ficha.arquivos.length,1);
  gravacoes.fechar();
});

test("não confundir imagens com listas de reprodução ou programas",()=>{
  assert.throws(()=>extensao(Buffer.from("#EXTM3U\n..."),"video"));
  assert.throws(()=>extensao(Buffer.from("<svg>...</svg>"),"imagem"));
  assert.equal(extensao(Buffer.from("RIFF1234WAVE"),"audio"),"wav");
  assert.equal(extensao(Buffer.from("1234ftypisom"),"video"),"mp4");
});

test("os eventos da fila atualizam o item certo e ignoram regressões",()=>{
  const a=reduzirFila(null,{revisao:3,trabalhos:[{trabalhoId:"a",progresso:15}]});
  assert.equal(reduzirFila(a,{revisao:2,trabalho:{trabalhoId:"a",progresso:3}}),a);
  const b=reduzirFila(a,{revisao:4,trabalho:{trabalhoId:"a",progresso:43}});
  assert.equal(b.trabalhos.length,1);
  assert.equal(b.trabalhos[0].progresso,43);
  assert.equal(a.trabalhos[0].progresso,15);
});


test("a ficha com arte programada também bloqueia telefone do título, cena e legenda", () => {
  const ads = criarAdsStore();
  const entrada = criarPrevia2D(ads,{nome:"Vinil",cenas:[{desenho:"onda",texto:"Abertura"}]});
  entrada.plano = programarCena(entrada.plano,"c1",programaVinil());
  const salvo = salvarVideo(ads,entrada,false,()=>true,{motion:true});
  const v = ads.variations.get(salvo.id), c = v.montagem.cenas[0];
  assert.deepEqual(preparar(ads,salvo.id).ficha.bloqueios,[]);
  for (const [obj,chave] of [[v,"nome"],[c,"nome"],[c,"texto"]]) {
    const antes = obj[chave];
    obj[chave] = "Mensagem fictícia (00) 90000-0000";
    const {ficha} = preparar(ads,salvo.id);
    assert.ok(ficha.bloqueios.some(s=>s.includes("telefone")),chave);
    assert.doesNotMatch(JSON.stringify(ficha),/90000/);
    obj[chave] = antes;
  }
});

test("desenhos nativos também verificam o título e uma legenda que usa campo do roteiro", () => {
  const ads = criarAdsStore();
  const e = criarPrevia2D(ads,{nome:"Legado",cenas:[{desenho:"onda", texto:"Abertura"}]});
  const {id} = salvarVideo(ads,e,false,()=>true);
  const v = ads.variations.get(id);
  v.nome = "(00) 90000-0000";
  assert.match(preparar(ads,id).ficha.bloqueios.join(" "),/telefone/);
  v.nome = "Legado";
  v.montagem.cenas[0].campo = "hookPhrase1";
  v.hookPhrase1 = "00 90000-0000";
  assert.match(preparar(ads,id).ficha.bloqueios.join(" "),/telefone/);
});

test("a ficha barra um telefone e uma prévia obsoleta com programa",()=>{
  const ads=criarAdsStore();
  const e=criarPrevia2D(ads,{nome:"Vinil",segundos:6,cenas:[{desenho:"circulo"}]});
  const salvo=salvarVideo(ads,e,false,()=>true);
  const v=ads.variations.get(salvo.id);
  v.montagem=programarCena(v.montagem,"c1",programaVinil());
  const {ficha}=preparar(ads,v.id);
  assert.deepEqual([ficha.quadros,ficha.bloqueios],[180,[]]);
  v.montagem.cenas[0].texto="(11) 99999-0000";
  const nova=preparar(ads,v.id).ficha;
  assert.ok(nova.bloqueios.some(x=>/telefone/i.test(x)));
  assert.throws(()=>validarFicha(nova,{revisaoEdicao:ficha.revisaoEdicao}),e=>e.status===409);
  assert.throws(()=>validarFicha(nova,{revisaoEdicao:nova.revisaoEdicao}),e=>e.status===422);
  v.montagem.cenas[0].texto="Sem telefone";
  v.montagem.cenas[0].composicao.formas[0].raio = -1;
  const invalida = preparar(ads,v.id);
  assert.equal(invalida.plano, undefined);
  assert.equal(invalida.video, undefined);
  assert.match(invalida.ficha.bloqueios.join(" "), /montagem/);
  assert.throws(()=>validarFicha(invalida.ficha, {revisaoEdicao:invalida.ficha.revisaoEdicao}), e=>e.status===422);
});

test("uma data de calendário no nome privado não impede a exportação de um projeto antigo", () => {
  const ads = criarAdsStore();
  const e = criarPrevia2D(ads, { nome:"Promo", cenas:[{desenho:"onda", texto:"Abertura"}] });
  const {id} = salvarVideo(ads, e, false, () => true);
  const v = ads.variations.get(id);
  for (const nome of ["Promo 19/12/2026", "Winter 12/19/2026", "Oferta 2028-02-29"]) {
    v.nome = nome;
    const {ficha, video} = preparar(ads, id);
    assert.deepEqual(ficha.bloqueios, [], nome);
    assert.equal(ficha.nome, "Montagem " + v.code);
    assert.ok(!JSON.stringify(video).includes(nome));
  }
  for (const nome of ["Promo 31/02/2026", "2026-02-29", "Promo 19/12/2026 · (00) 90000-0000", "0019/12/2026", "0000-0000", "００ ９００００-００００"]) {
    v.nome = nome;
    assert.match(preparar(ads, id).ficha.bloqueios.join(" "), /telefone/, nome);
  }
  v.nome = "Promo 19/12/2026";
  v.montagem.cenas[0].texto = "Contato 90000-0000";
  assert.match(preparar(ads, id).ficha.bloqueios.join(" "), /telefone/);
});
