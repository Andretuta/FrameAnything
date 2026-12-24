// Piloto manual. Use --usar-cota-claude exclusivamente com autorização.
// Com --cenas use um roteiro de prova local e a mesma ponte, sem conta.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import express from "express";
import { setTimeout as esperar } from "node:timers/promises";
import { criarApiRouter } from "../server/api.js";
import { soDestePc } from "../server/rede.js";
import { servir, pastaTemporaria, aoEncerrar } from "../server/apoioTeste.js";
import { criarSkillsVideo } from "../server/skillsVideo.js";
import { pedidoOrbital } from "../server/exemploProducaoTeste.js";
import { montarInterface } from "../server/interfaceEstatica.js";

const [dir,saida,modo,arquivo] = process.argv.slice(2);
const real = modo === "--usar-cota-claude";
const lente = real && arquivo === "lente";
assert(!real || !arquivo || lente, "Ensaio desconhecido");
assert(dir && saida && (real || (modo==="--cenas" && arquivo)));
assert(!existsSync(saida) && !existsSync(saida+".json"),"Escolha um destino novo");
const fim=[], t={after:fn=>fim.push(fn)};
const rota = "/api/studio/";
const iniciar = Date.now();
const log=(...args)=>console.log(((Date.now()-iniciar)/1000).toFixed(2),...args);
try {
  const app=express(), {porta,url}=await servir(t,app), pastaDados=pastaTemporaria(t);
  app.use(soDestePc({porta,aberto:false}));
  const api=(c,dados,token)=>fetch(url+rota+c,{method:dados===undefined?"GET":"POST",
    headers:{Origin:url,"Sec-Fetch-Site":"same-origin","Content-Type":"application/json",
      ...(token && {"X-Estudio-Turno":token})},body:JSON.stringify(dados)});
  async function pedir(c,dados,token) {
    const ret=await api(c,dados,token);
    assert(ret.ok,c+" HTTP "+ret.status);
    return ret.json();
  }
  const teste=real?null:JSON.parse(readFileSync(arquivo,"utf8"));
  let erro;
  const rodarIa=async ({token,partes})=>{
    try {
      const agir=async(nome,args)=>{
        const r=await pedir("acoes/"+nome,args,token);
        assert.equal(r.ok,true,nome+": "+r.erro);
        return r.dados;
      };
      log("Motores oferecidos",partes.motores);
      const p=pedidoOrbital();
      p.nome="Prisma";p.direcao.paleta=[teste.fundo,"#FFF4DF","#FF8632"];
      p.formatos=[teste.formato];p.cenas=teste.cenas.map(c=>({desenho:"circulo",segundos:c.segundos,texto:c.titulo,nota:c.motivo}));
      p.segundos=p.cenas.reduce((n,c)=>n+c.segundos,0);
      await agir("planejar_producao",p);
      for (const [i,c] of teste.cenas.entries()) {
        const {titulo,segundos,mudancas,...arte}=c;
        const cenaId="c"+(i+1);
        await agir("programar_cena",{id:"novo",cenaId,...arte});
        if(mudancas)await agir("editar_cena",{id:"novo",cenaId,mudancas});
      }
      if(teste.ajusteCamera) {
        const {cenaId,camera3d}=teste.ajusteCamera;
        const r=await agir("programar_cena",{id:"novo",cenaId,camera3d});
        log("Inspeção geométrica da câmera",r.enquadramento);
      }
      if(teste.visual)await agir("ajustar_montagem",{id:"novo",visual:teste.visual});
    } catch(e){erro=e;throw e;}
    return {ia:"claude",texto:"Ensaio local."};
  };
  const dist=resolve("dist");
  const vetar=()=>{throw Error("Login desativado no ensaio.");};
  const router=criarApiRouter({},{
    pastaDados,dist,urlEstudio:url,iniciarLogin:vetar,sairDoPrograma:vetar,
    recursosProducao:{direcao:true,skills:true,motion:true},
    motoresOpcionais:{pasta:resolve(dir)},
    pastasVideo:{motion:resolve("motion_pacotes","_vitrine")},
    skillsVideo:criarSkillsVideo({pasta:join(pastaDados,"biblioteca"),incluirCinetic:true}),
    ...(!real && {rodarIa})
  });
  aoEncerrar(t,()=>router.fechar());
  app.use("/api",router);
  montarInterface(app,dist);
  const selecao={ia:"claude",modelo:"opus",esforco:"medium"};
  if(real) {
    const {modelos}=await pedir("ias/claude/modelos");
    assert(modelos?.some(m=>m.id==="opus" && m.nome==="Opus 5.5" && m.esforcos?.includes("medium")),"Opus 5.5 indisponível");
  }
  const limite=Date.now()+750_000;
  for(const id of ["hyperframes","raea"]){
    let estado=await pedir("motores/opcionais",{id,acao:"verificar",confirmar:true});
    while(estado.ocupado && Date.now()<limite){
      await esperar(400);estado=await pedir("motores/opcionais");
    }
    const m=estado.motores.find(m=>m.id===id);
    log("Verificação",id,m.pronto,m.falha||m.instalada);
    assert(m.pronto);
  }
  const {conversaId}=await pedir("chat");
  const texto=lente
    ? "Crie agora uma peça autoral de design industrial para a lente fictícia IRIS 50, em 4:5 a 30 fps. Exatos 8 s, duas cenas. Primeiros 2,5 s: um desenho técnico vetorial em 2D de um diafragma visto de frente, com linhas de precisão, abre em rotação. Corte por forma para 5,5 s de uma lente 3D real em vista explodida, com conjuntos de metal separados no espaço, ranhuras finas, vidro translúcido azulado com opacidade parcial e uma peça de cobre. Anime os grupos reunindo-se no mesmo eixo óptico e a câmera orbitando suavemente. A lente deve ocupar o quadro sem cortar, com reflexos e luz de recorte. Cuidado com sobreposição. Fundo grafite, acabamento de fotografia premium. Únicos textos, IRIS e IRIS 50. Use som local discreto para os cortes. Você escolhe o motor para cada cena conforme o trabalho, registre a escolha e o motivo de cada uma. Sem arquivos externos ou contas de mídia. Entregue a prévia sem perguntas."
    : real
    ? "Crie de verdade uma prévia vertical 4:5 de cinco segundos, 30 fps, uma cena de escultura cinética 3D original com núcleo luminoso âmbar, anéis metálicos concêntricos girando em eixos diferentes e uma órbita elegante de câmera. O único texto em tela deve ser PRISMA. Separe fisicamente as peças, sem colisão entre elas. Nenhum arquivo externo ou conta de mídia. Você decide a técnica e o motor disponível que melhor atende ao pedido e registra sua escolha. Entregue a prévia agora, sem perguntas."
    : "Prisma · prova local das composições.";
  const enviada=await api("chat",{conversaId,producao:true,idioma:"pt-BR",texto,...(real && {selecao})});
  assert.equal(enviada.status,202);
  let chat,atividades;
  let contadas=0;
  do {
    await esperar(400);
    chat=await pedir("chat");
    atividades=chat.mensagens.at(-1)?.atividades||[];
    for(const a of atividades.slice(contadas))log("Ação",a.nome,a.ok,a.motorArte??"");
    contadas=atividades.length;
    if(erro)throw erro;
    assert(Date.now()<limite);
  } while(chat.turno);
  const resposta=chat.mensagens.at(-1);
  log("Resposta",resposta.ia,resposta.modelo, resposta.estado, resposta.erro||"");
  let p=await pedir("chat/producao?conversaId="+conversaId);
  assert.equal(p.fase,"previa");
  const cenas=p.entrada.plano.cenas;
  log("Cenas",cenas.map(c=>[c.segundos,c.composicao?.v,c.composicao?.escolha]));
  assert(cenas.some(c=>c.composicao?.v===2 && c.composicao.escolha?.motor==="raea"));
  assert(atividades.some(a=>a.ok && a.motorArte?.motor==="raea"));
  if(lente){
    writeFileSync(saida+".antes.json",JSON.stringify({real,plano:p.entrada.plano},null,2),{flag:"wx"});
    assert.equal(cenas.length,2);
    assert.equal(cenas[0].composicao.v,1);
    assert.equal(cenas[1].composicao.v,2);
    assert.equal(cenas.reduce((n,c)=>n+c.segundos,0),8);
    assert(cenas.every(c=>c.composicao.escolha));
    log("Vidro",cenas[1].composicao.cena3d.objetos.some(o=>o.opacidade<1));
    const inicial=cenas[1].composicao.cena3d.camera;
    const fov=(inicial.fov??40)+((inicial.fov??40)<95 ? 2 : -2);
    const ajuste=await api("chat",{conversaId,selecao,idioma:"pt-BR",retomar:{producaoId:p.producaoId,revisao:p.revisao},
      texto:"Na cena 2, mude apenas o campo de visão da câmera para "+fov+" graus. Use o ajuste curto de câmera. Preserve todos os outros parâmetros, motores e a cena 1."});
    assert.equal(ajuste.status,202);
    do {
      await esperar(400);
      chat=await pedir("chat");
      assert(Date.now()<limite);
    } while(chat.turno);
    const ret=await pedir("chat/producao?conversaId="+conversaId);
    const esperado=structuredClone(cenas);
    esperado[1].composicao.cena3d.camera.fov=fov;
    if(ret.fase==="previa" && JSON.stringify(ret.entrada.plano.cenas)===JSON.stringify(esperado)){
      log("Só o enquadramento mudou",inicial.fov??40,fov);
      p=ret;
    } else {
      log("Ajuste divergente",ret.fase,chat.mensagens.at(-1).erro);
      throw Error("A revisão precisa ser conferida antes de exportar.");
    }
  }
  writeFileSync(saida+".json",JSON.stringify({real,plano:p.entrada.plano},null,2),{flag:"wx"});
  const corpo={conversaId,producaoId:p.producaoId,revisao:p.revisao,pedidoId:randomUUID()};
  const salva=await pedir("chat/producao/salvar",corpo);
  assert.deepEqual(await pedir("chat/producao/salvar",corpo),salva);
  const ficha=await pedir("gravacoes/ficha/"+salva.id);
  assert.deepEqual(ficha.artes.map(a=>a.escolha),cenas.map(c=>c.composicao.escolha));
  const pedido={id:salva.id,revisaoEdicao:ficha.revisaoEdicao,formatos:[ficha.formato],pedidoId:randomUUID()};
  // Sem override na exportação. A fila deve resolver as escolhas da criação.
  let j=await pedir("gravacoes",pedido);
  log("Fila",j.motoresCena);
  assert(j.motoresCena.some(m=>m.motor==="raea"));
  const gravando=Date.now();
  while(!j.terminou && Date.now()-gravando<600_000) {
    await esperar(500);
    const novo=await pedir("gravacoes/"+j.trabalhoId);
    if(novo.etapa!==j.etapa)log(novo.etapa);
    j=novo;
  }
  assert.equal(j.etapa,"concluido",j.erro);
  const [r]=j.resultados;
  const video=Buffer.from(await (await api("saida/"+j.trabalhoId+"/"+r.arquivo)).arrayBuffer());
  assert.equal(createHash("sha256").update(video).digest("hex"),r.sha256);
  writeFileSync(saida,video,{flag:"wx"});
  log("MP4",r.quadros,r.fps,r.bytes,r.erroMaximo,r.som,r.sha256);
} finally {
  for(const fechar of fim.reverse())await fechar();
}
