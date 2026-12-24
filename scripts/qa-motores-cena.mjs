// Ensaio de integração opcional. Sem downloads, contas, dados ou projetos externos.
// Use após npm run build com o caminho de uma instalação preparada para testes.
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { apiTeste, pastaTemporaria } from "../server/apoioTeste.js";
import { novaCena } from "../interface/src/studio/revisao.js";
import { visualPadrao } from "../interface/src/studio/montagem.js";
import { programarCena } from "../server/montagem.js";

// Amostra fixa do teste. Não faz parte do aplicativo nem do catálogo.
function mostrador() {
  const zero = { t:0,x:0,y:0,graus:0,escala:1,alpha:1 };
  return {v:1,formas:[
    {tipo:"anel",raio:416,espessura:9,cor:"#A1ACCE",chaves:[zero]},
    ...Array.from({length:12},(_,i)=>({
      tipo:"retangulo",largura:i%3 ? 9 : 17,altura:i%3 ? 34 : 51,cor:"#FAF0DE",
      chaves:[{...zero,x:360*Math.sin(Math.PI*i/6),y:-360*Math.cos(Math.PI*i/6),graus:30*i}]
    })),
    {tipo:"poligono",pontos:[[-16,21],[0,-320],[16,21]],cor:"#FF7735",
      chaves:[zero,{...zero,t:1000,graus:360}]},
    {tipo:"disco",raio:28,cor:"#FAF0DE",chaves:[zero]}
  ]};
}

const [dir, arquivo] = process.argv.slice(2);
const comSom = process.argv.includes("--som");
assert(dir && existsSync(join(dir,"hyperframes","ativa.json")) && existsSync(join(dir,"raea","ativa.json")),
  "Informe o diretório de teste dos dois motores já preparados.");
const limpar = [];
const t = { after:f=>limpar.push(f) };
const pastaDados = pastaTemporaria(t);
const opcoes = { pastaDados, recursosProducao:{motion:true}, motoresOpcionais:{pasta:resolve(dir)} };
try {
  const { api, url, router } = await apiTeste(t,opcoes);
  async function pedir(rota, corpo) {
    const r = await api(rota,corpo,corpo===undefined?"GET":"POST",{Origin:url,"Sec-Fetch-Site":"same-origin"});
    assert.ok(r.ok,rota+" "+r.status+" "+(r.ok?"":await r.text()));
    return r.json();
  }
  for (const id of ["hyperframes","raea"]) {
    const iniciou = Date.now();
    let estado = await pedir("motores/opcionais",{id,acao:"verificar",confirmar:true});
    while (estado.ocupado) {
      assert.ok(Date.now()-iniciou < 360000,"Verificação sem resposta");
      await esperar(300);
      estado = await pedir("motores/opcionais");
    }
    const motor=estado.motores.find(m=>m.id===id);
    assert.ok(motor.pronto,id+" "+motor.falha);
    console.log(id,motor.instalada,"verificado");
  }
  const { id,versao,plano } = await pedir("chat/montagens/novo");
  const cenas = ["HyperFrames","RAEA","Cinetic"].map((nome,i)=>novaCena({
    id:"c"+(i+1),nome,fonte:"arte",desenho:"onda",segundos:5, texto:nome
  }));
  let edicao = {...plano,formato:"9:16",fps:30,cenas,visual:{...visualPadrao,fundo:"#101829",efeitosSonoros:comSom?50:0}};
  for (const c of cenas) edicao=programarCena(edicao,c.id,mostrador());
  const salva = await pedir("chat/montagens",{aprovar:false,edicao:{id,versao,nome:"Teste vetorial",plano:edicao}});
  const ficha = await pedir("gravacoes/ficha/"+salva.id);
  assert.deepEqual(ficha.artes.map(x=>x.quadros),[150,150,150]);
  const motoresCena = [{cena:1,motor:"hyperframes"},{cena:2,motor:"raea"}];
  const pedido = {id:salva.id,pedidoId:randomUUID(),revisaoEdicao:ficha.revisaoEdicao,
    motoresCena,formatos:["9:16"],semSom:!comSom};
  if (process.argv.includes("--cancelar")) {
    const abortada = await pedir("gravacoes",{...pedido,pedidoId:randomUUID(),
      motoresCena:[{cena:1,motor:"raea"}]});
    const rota = "gravacoes/"+abortada.trabalhoId;
    async function aguardar(fase, limite) {
      const inicio = Date.now();
      while (Date.now()-inicio < limite) {
        const atual = await pedir(rota);
        if (atual.etapa===fase) return;
        assert.equal(atual.terminou,false,atual.erro||atual.etapa);
        await esperar(250);
      }
      assert.fail("O trabalho não chegou à fase "+fase);
    }
    await aguardar("montando",90000);
    await esperar(3500);
    await pedir(rota+"/cancelar",{});
    await aguardar("cancelado",35000);
    const atual = await pedir("gravacoes/ficha/"+salva.id);
    assert.equal(atual.revisaoEdicao,ficha.revisaoEdicao);
    assert.equal((await api("saida/"+abortada.trabalhoId+"/edit.json")).ok,false);
    console.log("Cancelamento OK, sem entrega e sem modificar a montagem");
  }
  // O quadro avulso sai do mesmo motor e, no fim, é comparado com o do MP4.
  const quadroReal = (quadro,motores,signal) => fetch(url+"/api/studio/gravacoes/quadro",{ method:"POST",signal,
    headers:{"Content-Type":"application/json",Origin:url,"Sec-Fetch-Site":"same-origin"},
    body:JSON.stringify({id:salva.id,revisaoEdicao:ficha.revisaoEdicao,formato:"9:16",quadro,...(motores.length && {motoresCena:motores})}) });
  const instantes = [40,190,340], avulsos = [];
  for (const [i,n] of instantes.entries()) {
    const comecou=Date.now(), r=await quadroReal(n,motoresCena.filter(m=>m.cena===i+1));
    assert.equal(r.status,200,await (r.ok ? "" : r.text()));
    avulsos.push(join(pastaDados,"avulso-"+n+".jpg"));
    writeFileSync(avulsos[i],Buffer.from(await r.arrayBuffer()));
    console.log("Quadro avulso",cenas[i].nome,Date.now()-comecou,"ms");
  }
  if (process.argv.includes("--cancelar")) {
    // Uma falha controlada do motor atinge só esta tarefa. Só o RAEA desta instalação é derrubado.
    const falhou = quadroReal(190,[motoresCena[1]]);
    // Sem bloquear: o servidor do ensaio roda neste mesmo processo.
    await promisify(execFile)("python",["-I","-B","-X","utf8","scripts/qa_motores_cena.py","--derrubar",resolve(dir)],{timeout:60000});
    const r=await falhou;
    assert.equal(r.status,503);
    console.log("Motor derrubado:",(await r.json()).erro);
    const controle=new AbortController();
    const desistido=assert.rejects(quadroReal(190,[motoresCena[1]],controle.signal),{name:"AbortError"});
    await esperar(6000);
    controle.abort();
    await desistido;
    assert.equal((await pedir("gravacoes/ficha/"+salva.id)).revisaoEdicao,ficha.revisaoEdicao);
  }
  let j=await pedir("gravacoes",pedido);
  const inicio = Date.now();
  while (!j.terminou && Date.now()-inicio < 600000) {
    await esperar(500);
    const novo=await pedir("gravacoes/"+j.trabalhoId);
    if (j.etapa!==novo.etapa) console.log(novo.etapa, Date.now()-inicio);
    j=novo;
  }
  assert.equal(j.etapa,"concluido",j.erro);
  assert.deepEqual(j.motoresCena.map(({cena,motor})=>({cena,motor})),motoresCena);
  const [r] = j.resultados;
  assert.equal(r.quadros,450);
  assert.equal(r.som,comSom);
  const mapa=await pedir("saida/"+j.trabalhoId+"/edit.json");
  assert.deepEqual(mapa.map(c=>c.frame),[0,150,300]);
  assert.deepEqual(mapa.map(c=>c.line),["HyperFrames","RAEA","Cinetic"]);
  const video = Buffer.from(await (await api("saida/"+j.trabalhoId+"/"+r.arquivo)).arrayBuffer());
  assert.equal(createHash("sha256").update(video).digest("hex"),r.sha256);
  const caminho = arquivo || join(pastaDados,"entrega.mp4");
  writeFileSync(caminho,video,{flag:"wx"});
  const streams=JSON.parse(execFileSync("ffprobe",["-v","error","-show_streams","-of","json",caminho])).streams;
  assert.equal(streams.filter(s=>s.codec_type==="audio").length,1);
  assert.equal(streams.filter(s=>s.codec_type==="video").length,1);
  assert.equal(streams.find(s=>s.codec_type==="video").nb_frames,"450");
  execFileSync("python",["-I","-B","-X","utf8","scripts/qa_motores_cena.py",caminho,...(comSom ? ["--som"] : [])],{stdio:"inherit",timeout:60000});
  execFileSync("python",["-I","-B","-X","utf8","scripts/qa_motores_cena.py",caminho,"--quadros",...instantes.map(String),...avulsos],
    {stdio:"inherit",timeout:60000});
  assert.deepEqual(readdirSync(join(pastaDados,"gravacoes")).filter(n=>n.startsWith("teste-")),[]);
  console.log("MP4",r.quadros,r.fps,r.bytes,r.erroMaximo,j.motoresCena);
  await router.fechar();
  const segunda = await apiTeste(t,opcoes);
  const salvo = await (await segunda.api("gravacoes/"+j.trabalhoId)).json();
  assert.equal(salvo.etapa,"concluido");
  assert.deepEqual(salvo.motoresCena,j.motoresCena);
  console.log("Reabertura OK");
} finally { for(const f of limpar.reverse()) await f(); }
