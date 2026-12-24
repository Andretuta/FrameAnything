import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { createInterface } from "node:readline";
import { setTimeout as esperar } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { criarRegistro, capacidade } from "../scripts/diagnostico/registro.mjs";
import { criarPainel } from "../scripts/diagnostico/servidor.mjs";
import { aoEncerrar, apiTeste, pastaTemporaria, servir } from "./apoioTeste.js";
import { pedidoOrbital } from "./exemploProducaoTeste.js";
import { programaVinil } from "./exemploMotionTeste.js";
import { exemploCena3d } from "../interface/src/studio/cena3d.js";

test("um sinal de progresso é diferente de uma conexão viva e de um pedido encerrado", () => {
  let t = 50000;
  const r = criarRegistro(()=>t);
  r.canal("chat",true);
  r.chat({tipo:"turno",fase:"inicio",id:"t",mensagem:{texto:"privado"}});
  r.chat({tipo:"modelo",turnoId:"t",ia:"claude~privado",nomeModelo:"Claude Opus 5.5",esforco:"max"});
  assert.equal(r.resumo().pedido.modelo,"Claude Opus 5.5 · Máximo");
  t += 30000;
  r.conferirSilencio();
  r.conferirSilencio();
  assert.equal(r.desde(0).filter(l=>l.tipo==="aviso").length,1);
  r.chat({tipo:"texto",turnoId:"velho",delta:"privado"});
  t += 60000;
  r.conferirSilencio();
  assert.equal(r.resumo().alerta,90);
  r.chat({tipo:"atividade", turnoId:"t",nome:"ler_skill",fase:"inicio",id:"a"});
  t += 75;
  r.chat({tipo:"atividade", turnoId:"t",nome:"ler_skill",fase:"fim",id:"a",ok:true,resumo:"cinetic-studio · references/effects.md"});
  assert.equal(r.desde(0).at(-1).ms,75);
  assert.equal(r.resumo().alerta,0);
  for (let i=0;i<200;i++) r.chat({tipo:"texto",turnoId:"t",delta:"privado"});
  assert.equal(r.desde(0).filter(l=>l.evento==="Recebendo resposta").length,1);
  r.chat({tipo:"mensagem",mensagem:{turnoId:"t",quem:"ia",erro:"cota privada",texto:"privado"}});
  r.chat({tipo:"turno",fase:"fim",id:"t"});
  assert.equal(r.desde(0).at(-1).tipo,"erro");
  assert.equal(r.desde(0).at(-1).ms,90075);
  assert.doesNotMatch(JSON.stringify(r.desde(0)),/privad/);
});

test("reconecta no pedido em andamento, esconde campos livres e não repete cada quadro", () => {
  const r=criarRegistro();
  const desde="2026-12-20T16:32:00Z";
  r.sincronizar({turno:{id:"privado",desde},rascunho:{ia:"codex",modelo:"privado",texto:"privado",
    progresso:{etapa:"preparando",quando:desde}}, mensagens:[{texto:"privado"}]});
  assert.equal(r.resumo().pedido.inicio, Date.parse(desde));
  r.chat({tipo:"atividade",turnoId:"privado",fase:"fim",nome:"ler_skill",ok:true,resumo:"privado · SKILL.md"});
  r.chat({tipo:"atividade",turnoId:"privado",fase:"fim",nome:"privado",erro:"privado",args:{token:"privado"}});
  r.chat({tipo:"aviso",turnoId:"privado",texto:"privado"});
  const j={trabalhoId:"privado",nome:"privado",etapa:"gravando",formato:"9:16"};
  r.video({trabalhos:[{...j,terminou:true}]});
  assert.equal(r.resumo().quantidade,0);
  for(let i=0;i<98;i++) r.video({trabalho:{...j,progresso:i}});
  assert.equal(r.resumo().video.progresso,97);
  assert.equal(r.desde(0).filter(l=>l.grupo==="Vídeo").length,1);
  r.video({trabalho:{...j,etapa:"falhou",terminou:true,erro:"privado"}});
  assert.equal(r.resumo().quantidade,0);
  assert.doesNotMatch(JSON.stringify([r.resumo(),r.desde(0)]),/privado/);
  for (let i=0;i<500;i++) r.chat({tipo:"disco"});
  assert.equal(r.desde(0).length,capacidade);
  assert.equal(r.desde(r.resumo().ultimo-2).length,2);
});

test("servidor de diagnóstico somente leitura com o fluxo real e uma IA simulada", async t=>{
  const {api,servidor}=await apiTeste(t,{pastaDados:pastaTemporaria(t),rodarIa:async ({aoEvento})=>{
    aoEvento({tipo:"modelo",ia:"claude",modelo:"opus",nomeModelo:"Claude Opus 5.5"});
    aoEvento({tipo:"texto",delta:"privado"});
    return {ia:"claude",texto:"privado"};
  }});
  const painel = criarPainel({portaEstudio:servidor.address().port});
  painel.servidor.listen(0,"127.0.0.1");
  await once(painel.servidor,"listening");
  aoEncerrar(t,painel.fechar);
  const base="http://127.0.0.1:"+painel.servidor.address().port;
  assert.equal((await fetch(base+"/eventos",{headers:{Origin:"https://example.com"}})).status,403);
  assert.equal((await fetch(base+"/eventos",{method:"POST"})).status,405);
  assert.equal((await fetch(base+"/api/studio/chat")).status,404);
  for (const caminho of ["/","/painel.js","/estilo.css","/marca.svg","/jakarta.ttf","/mono.ttf"]) {
    const r=await fetch(base+caminho,{method:"HEAD"});
    assert.equal(r.status,200);
    assert.match(r.headers.get("content-security-policy"),/frame-ancestors 'none'/);
  }
  const fluxo = await fetch(base+"/eventos",{signal:AbortSignal.timeout(6000)});
  const linhas=createInterface({input:Readable.fromWeb(fluxo.body)});
  let enviado=false,concluido=false;
  for await (const linha of linhas) {
    if (!linha.startsWith("data:")) continue;
    assert.doesNotMatch(linha,/privado|rascunho|turnoId|delta/);
    const {estado,linhas:eventos}=JSON.parse(linha.slice(5));
    if (!enviado && estado.canais.chat && estado.canais.video) {
      enviado=true;
      assert.equal((await api("chat",{texto:"privado"})).status,202);
    }
    if (eventos.some(l=>l.evento==="Resposta concluída")) {
      assert.equal(estado.pedido.modelo,"Claude Opus 5.5");
      concluido=true;
      break;
    }
  }
  assert.ok(concluido);
});

test("se o chat cair, o painel mantém a fila e recupera o mesmo pedido na reconexão", async t=>{
  let stream, conexoes=0;
  const turno={id:"interno",desde:new Date().toISOString()};
  const estudio=createServer((req,res)=>{
    if (req.url==="/api/studio/chat") {
      res.writeHead(200,{"Content-Type":"application/json"});
      res.end(JSON.stringify({turno,rascunho:{ia:"claude",texto:"privado"}}));
      return;
    }
    res.writeHead(200,{"Content-Type":"text/event-stream"});
    res.write(": conectado\n\n");
    if (req.url==="/api/studio/chat/eventos") {
      stream=res;
      conexoes++;
      if (conexoes>1) res.write("data: "+JSON.stringify({tipo:"progresso",turnoId:turno.id,etapa:"processando"})+"\n\n");
    }
  });
  const {porta}=await servir(t,estudio);
  const painel=criarPainel({portaEstudio:porta});
  painel.servidor.listen(0,"127.0.0.1");
  await once(painel.servidor,"listening");
  aoEncerrar(t,painel.fechar);
  const resposta=await fetch("http://127.0.0.1:"+painel.servidor.address().port+"/eventos",{signal:AbortSignal.timeout(8500)});
  const linhas=createInterface({input:Readable.fromWeb(resposta.body)});
  let derrubou=false, caiu=false, voltou=false;
  for await (const linha of linhas) {
    if (!linha.startsWith("data:")) continue;
    assert.doesNotMatch(linha,/privado|interno/);
    const {estado}=JSON.parse(linha.slice(5));
    if (!derrubou && estado.pedido && estado.canais.video && estado.canais.chat) {
      assert.equal(estado.pedido.numero,1);
      derrubou=true;
      stream.end();
      continue;
    }
    if (!derrubou) continue;
    assert.equal(estado.canais.video,true);
    assert.equal(estado.pedido.numero,1);
    if (!estado.canais.chat) caiu=true;
    if (caiu && estado.canais.chat) {
      assert.equal(conexoes,2);
      assert.equal(estado.pedido.fim,null);
      voltou=true;
      break;
    }
  }
  assert.ok(voltou);
});

test("mede envio, primeiro sinal, primeira ação, rascunho, primeira prévia útil e fim com o mesmo identificador efêmero", () => {
  let t = 1_000_000;
  const r = criarRegistro(() => t);
  const medicaoId = "m-0123456789ab";
  r.canal("chat", true);
  r.chat({ tipo: "turno", fase: "inicio", id: "turno-privado", desde: new Date(t).toISOString(),
    medicao: { id: medicaoId, envioEm: t - 50 }, mensagem: { texto: "segredo do usuário" } });

  t += 200;
  r.chat({ tipo: "modelo", turnoId: "turno-privado", ia: "claude~privado", nomeModelo: "Claude Opus 5.5", esforco: "high" });
  assert.equal(r.resumo().pedido.medicao, medicaoId);
  assert.equal(r.resumo().pedido.tempos.primeiroSinalMs, 250);
  assert.equal(r.resumo().pedido.tempos.primeiraAcaoMs, null);

  t += 350;
  r.chat({ tipo: "atividade", turnoId: "turno-privado", id: "a1", nome: "planejar_producao", fase: "inicio" });
  assert.equal(r.resumo().pedido.tempos.primeiraAcaoMs, 600);
  assert.equal(r.resumo().pedido.ferramentas.intervalos, 0);

  t += 80;
  r.chat({ tipo: "producao", producao: { producaoId: "p1", revisao: 1, fase: "rascunho", medicao: medicaoId } });
  r.chat({ tipo: "atividade", turnoId: "turno-privado", id: "a1", nome: "planejar_producao", fase: "fim", ok: true, resumo: "2 cenas · 6 s · 9:16" });
  assert.equal(r.resumo().pedido.tempos.primeiroRascunhoMs, 680);
  assert.equal(r.resumo().pedido.tempos.primeiraPreviaMs, null);
  assert.equal(r.resumo().pedido.ferramentas.duracaoTotalMs, 80);

  t += 420;
  r.chat({ tipo: "atividade", turnoId: "turno-privado", id: "a2", nome: "programar_cena", fase: "inicio" });
  assert.equal(r.resumo().pedido.ferramentas.intervalos, 1);
  assert.equal(r.resumo().pedido.ferramentas.intervaloTotalMs, 420);
  assert.equal(r.resumo().pedido.ferramentas.maiorIntervaloMs, 420);

  t += 60;
  r.chat({ tipo: "atividade", turnoId: "turno-privado", id: "a2", nome: "programar_cena", fase: "fim", ok: false, erro: "excedeu limite privado" });
  assert.equal(r.resumo().pedido.ferramentas.rejeicoes, 1);
  assert.equal(r.resumo().pedido.ferramentas.correcoes, 0);

  t += 300;
  r.chat({ tipo: "atividade", turnoId: "turno-privado", id: "a3", nome: "programar_cena", fase: "inicio" });
  t += 90;
  r.chat({ tipo: "atividade", turnoId: "turno-privado", id: "a3", nome: "programar_cena", fase: "fim", ok: false, erro: "forma inválida privada" });
  assert.equal(r.resumo().pedido.ferramentas.rejeicoes, 2);
  assert.equal(r.resumo().pedido.ferramentas.correcoes, 0);

  t += 250;
  r.chat({ tipo: "atividade", turnoId: "turno-privado", id: "a4", nome: "programar_cena", fase: "inicio" });
  t += 70;
  r.chat({ tipo: "atividade", turnoId: "turno-privado", id: "a4", nome: "programar_cena", fase: "fim", ok: true, resumo: "Cena c1 · 3 formas" });
  assert.equal(r.resumo().pedido.ferramentas.rejeicoes, 2);
  assert.equal(r.resumo().pedido.ferramentas.correcoes, 1);
  assert.equal(r.resumo().pedido.ferramentas.chamadas, 4);
  assert.equal(r.resumo().pedido.ferramentas.duracaoTotalMs, 300);
  assert.equal(r.resumo().pedido.ferramentas.intervalos, 3);
  assert.equal(r.resumo().pedido.ferramentas.intervaloTotalMs, 970);

  t += 10;
  r.chat({ tipo: "diagnostico", evento: "mcp_ferramenta", medicao: medicaoId, nome: "programar_cena", idaVoltaMs: 85, ok: true, status: 200 });
  assert.equal(r.resumo().pedido.ferramentas.chamadas, 4);
  assert.equal(r.resumo().pedido.ferramentas.rejeicoes, 2);
  assert.equal(r.resumo().pedido.ferramentas.idaVoltaMedicoes, 1);
  assert.equal(r.resumo().pedido.ferramentas.idaVoltaTotalMs, 85);

  t += 100;
  r.chat({ tipo: "producao", producao: { producaoId: "p1", revisao: 2, fase: "previa", medicao: medicaoId } });
  r.chat({ tipo: "mensagem", mensagem: { turnoId: "turno-privado", quem: "ia", texto: "raciocínio secreto" } });
  r.chat({ tipo: "turno", fase: "fim", id: "turno-privado" });
  assert.equal(r.resumo().pedido.tempos.fimMs, 1980);
  // Sem evento explícito da tela, nem rascunho nem fim nem fase "previa" contam como prévia visível.
  assert.equal(r.resumo().pedido.marcos.primeiraPrevia, null);
  assert.equal(r.resumo().pedido.tempos.primeiraPreviaMs, null);

  t += 120;
  r.chat({ tipo: "diagnostico", evento: "previa_visivel", medicao: medicaoId, revisao: 2, em: t });
  assert.equal(r.resumo().pedido.marcos.primeiraPrevia, t);
  assert.equal(r.resumo().pedido.tempos.primeiraPreviaMs, 2100);
  assert.equal(r.resumo().pedido.tempos.previaAposFimMs, 120);

  // Evento repetido para a mesma medição não sobrescreve a primeira prévia.
  t += 500;
  r.chat({ tipo: "diagnostico", evento: "previa_visivel", medicao: medicaoId, revisao: 2, em: t });
  assert.equal(r.resumo().pedido.tempos.primeiraPreviaMs, 2100);

  const relatorio = JSON.stringify(r.relatorio());
  assert.doesNotMatch(relatorio, /turno-privado|segredo|raciocínio|privad|turnoId|rascunho|delta/);
});

test("não trata rascunho nem fim como prévia visível quando não houve evento e ignora medição desconhecida", () => {
  let t = 500_000;
  const r = criarRegistro(() => t);
  const medicaoId = "m-abcdef012345";
  r.chat({ tipo: "turno", fase: "inicio", id: "t1", desde: new Date(t).toISOString(), medicao: { id: medicaoId, envioEm: t } });
  t += 100;
  r.chat({ tipo: "progresso", turnoId: "t1", etapa: "processando" });
  t += 150;
  r.chat({ tipo: "producao", producao: { producaoId: "p1", revisao: 1, fase: "rascunho", medicao: medicaoId } });
  t += 200;
  r.chat({ tipo: "producao", producao: { producaoId: "p1", revisao: 1, fase: "previa", medicao: medicaoId } });
  r.chat({ tipo: "mensagem", mensagem: { turnoId: "t1", quem: "ia", texto: "privado" } });
  r.chat({ tipo: "turno", fase: "fim", id: "t1" });
  // Identificador desconhecido não pode marcar prévia do turno atual.
  t += 50;
  r.chat({ tipo: "diagnostico", evento: "previa_visivel", medicao: "m-999999999999", revisao: 1, em: t });
  const p = r.resumo().pedido;
  assert.equal(p.tempos.primeiroSinalMs, 100);
  assert.equal(p.tempos.primeiroRascunhoMs, 250);
  assert.equal(p.tempos.fimMs, 450);
  assert.equal(p.marcos.primeiraPrevia, null);
  assert.equal(p.tempos.primeiraPreviaMs, null);
  assert.equal(p.tempos.previaAposFimMs, null);
});

test("mede dois pedidos simulados (curto e complexo), separa ferramentas de intervalos e exporta só indicadores públicos", async t => {
  let chamada = 0;
  let portaApi;
  const recursosProducao = { direcao: true, motion: true, skills: true };
  const { api, servidor } = await apiTeste(t, {
    pastaDados: pastaTemporaria(t),
    recursosProducao,
    rodarIa: async ({ token, aoEvento }) => {
      chamada++;
      const agir = (nome, args) => fetch("http://127.0.0.1:" + portaApi + "/api/studio/acoes/" + nome, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Estudio-Turno": token },
        body: JSON.stringify(args),
      }).then(r => r.json());
      if (chamada === 1) {
        // Pedido curto: sinal rápido, uma ação para planejar o rascunho, sem rejeições.
        await esperar(20);
        aoEvento({ tipo: "modelo", ia: "claude", modelo: "sonnet", nomeModelo: "Claude Sonnet 4.6", esforco: "low" });
        await esperar(25);
        const plano = await agir("planejar_producao", pedidoOrbital());
        assert.equal(plano.ok, true);
        return { ia: "claude", texto: "RESPOSTA-SECRETA-CURTA" };
      }
      // Pedido complexo: espera maior, múltiplas ações com intervalos, uma rejeição e uma correção.
      await esperar(80);
      aoEvento({ tipo: "modelo", ia: "claude", modelo: "opus", nomeModelo: "Claude Opus 5.5", esforco: "high" });
      await esperar(60);
      aoEvento({ tipo: "progresso", etapa: "processando" });
      await esperar(90);
      const plano = await agir("planejar_producao", pedidoOrbital());
      assert.equal(plano.ok, true);
      await esperar(120);
      const recusada = await agir("programar_cena", { id: "novo", cenaId: "c1", programa: { versao: 1, formas: [] } });
      assert.equal(recusada.ok, false);
      await esperar(140);
      const corrigida = await agir("programar_cena", { id: "novo", cenaId: "c1", programa: programaVinil() });
      assert.equal(corrigida.ok, true);
      await esperar(50);
      return { ia: "claude", texto: "RESPOSTA-SECRETA-COMPLEXA" };
    },
  });
  portaApi = servidor.address().port;
  const painel = criarPainel({ portaEstudio: portaApi });
  painel.servidor.listen(0, "127.0.0.1");
  await once(painel.servidor, "listening");
  aoEncerrar(t, painel.fechar);
  const base = "http://127.0.0.1:" + painel.servidor.address().port;

  // Confirma validação na rota de diagnóstico do estúdio.
  assert.equal((await api("chat/diagnostico", { evento: "desconhecido" })).status, 400);
  assert.equal((await api("chat/diagnostico", { evento: "previa_visivel", medicao: "privado" })).status, 400);
  assert.equal((await api("chat/diagnostico", { evento: "mcp_ferramenta", idaVoltaMs: 10, ok: true })).status, 403);

  const fluxo = await fetch(base + "/eventos", { signal: AbortSignal.timeout(10_000) });
  const linhas = createInterface({ input: Readable.fromWeb(fluxo.body) });
  const curtas = { medicao: "m-111111111111", turnoId: null, enviada: false, previaEnviada: false, concluida: false };
  const longas = { medicao: "m-222222222222", turnoId: null, enviada: false, previaEnviada: false, concluida: false };

  for await (const linha of linhas) {
    if (!linha.startsWith("data:")) continue;
    assert.doesNotMatch(linha, /SEGREDO-USUARIO|RESPOSTA-SECRETA|privado|rascunho|turnoId|delta/);
    const { estado, linhas: eventos } = JSON.parse(linha.slice(5));
    if (!curtas.enviada && estado.canais.chat && estado.canais.video) {
      curtas.enviada = true;
      const r = await api("chat", {
        texto: "SEGREDO-USUARIO-CURTO", producao: true,
        medicao: { id: curtas.medicao, envioEm: Date.now() - 25 },
      });
      assert.equal(r.status, 202);
      const corpo = await r.json();
      curtas.turnoId = corpo.turnoId;
      assert.equal(corpo.medicao, curtas.medicao);
    }
    if (curtas.enviada && !curtas.previaEnviada && estado.pedido?.medicao === curtas.medicao && estado.pedido.fim != null) {
      assert.equal(estado.pedido.tempos.primeiraPreviaMs, null);
      curtas.previaEnviada = true;
      await esperar(20);
      const conversa = await (await api("chat", undefined, "GET")).json();
      assert.equal(conversa.producao.revisao, 2);
      // Revisão errada não marca prévia.
      const errada = await api("chat/diagnostico", {
        evento: "previa_visivel", conversaId: conversa.conversaId, medicao: curtas.medicao, revisao: 1, em: Date.now(),
      });
      assert.equal(errada.status, 200);
      assert.equal((await errada.json()).registrada, false);
      const r = await api("chat/diagnostico", {
        evento: "previa_visivel", conversaId: conversa.conversaId, medicao: curtas.medicao, revisao: conversa.producao.revisao, em: Date.now(),
      });
      assert.equal(r.status, 200);
      assert.equal((await r.json()).registrada, true);
    }
    if (curtas.previaEnviada && !curtas.concluida && estado.pedido?.medicao === curtas.medicao && estado.pedido.tempos.primeiraPreviaMs != null) {
      curtas.concluida = true;
      // Inicia nova conversa para o segundo pedido complexo em produção.
      assert.equal((await api("chat/nova", {})).status, 200);
      longas.enviada = true;
      const r = await api("chat", {
        texto: "SEGREDO-USUARIO-COMPLEXO", producao: true,
        medicao: { id: longas.medicao, envioEm: Date.now() - 40 },
      });
      assert.equal(r.status, 202);
      const corpo = await r.json();
      longas.turnoId = corpo.turnoId;
      assert.equal(corpo.medicao, longas.medicao);
    }
    if (longas.enviada && !longas.previaEnviada && estado.pedido?.medicao === longas.medicao && estado.pedido.fim != null) {
      assert.equal(estado.pedido.tempos.primeiraPreviaMs, null);
      longas.previaEnviada = true;
      await esperar(25);
      const conversa = await (await api("chat", undefined, "GET")).json();
      assert.equal(conversa.producao.revisao, 3);
      const errada = await api("chat/diagnostico", {
        evento: "previa_visivel", conversaId: conversa.conversaId, medicao: longas.medicao, revisao: 2, em: Date.now(),
      });
      assert.equal(errada.status, 200);
      assert.equal((await errada.json()).registrada, false);
      const r = await api("chat/diagnostico", {
        evento: "previa_visivel", conversaId: conversa.conversaId, medicao: longas.medicao, revisao: conversa.producao.revisao, em: Date.now(),
      });
      assert.equal(r.status, 200);
      assert.equal((await r.json()).registrada, true);
    }
    if (longas.previaEnviada && estado.pedido?.medicao === longas.medicao && estado.pedido.tempos.primeiraPreviaMs != null &&
        eventos.some(e => e.evento === "Primeira prévia visível" && e.medicao === longas.medicao)) {
      longas.concluida = true;
      break;
    }
  }
  assert.ok(curtas.concluida && longas.concluida);

  const respostaRelatorio = await fetch(base + "/relatorio.json");
  assert.equal(respostaRelatorio.status, 200);
  const textoRelatorio = await respostaRelatorio.text();
  assert.doesNotMatch(textoRelatorio, /SEGREDO-USUARIO|RESPOSTA-SECRETA|privado|rascunho|turnoId|delta/);
  assert.equal(textoRelatorio.includes(curtas.turnoId), false);
  assert.equal(textoRelatorio.includes(longas.turnoId), false);

  const relatorio = JSON.parse(textoRelatorio);
  const curto = relatorio.pedidos.find(p => p.medicao === curtas.medicao);
  const complexo = relatorio.pedidos.find(p => p.medicao === longas.medicao);
  assert.ok(curto && complexo);
  assert.notEqual(curto.medicao, complexo.medicao);

  // Marcos presentes nos dois turnos e pedido complexo claramente mais longo.
  for (const p of [curto, complexo]) {
    assert.ok(p.tempos.primeiroSinalMs >= 0);
    assert.ok(p.tempos.primeiraAcaoMs >= p.tempos.primeiroSinalMs);
    assert.ok(p.tempos.primeiroRascunhoMs >= p.tempos.primeiraAcaoMs);
    assert.ok(p.tempos.fimMs >= p.tempos.primeiroRascunhoMs);
    assert.ok(p.tempos.primeiraPreviaMs >= p.tempos.fimMs);
  }
  // As esperas do complexo somam 540 ms. Compará-lo com o curto falha quando só o curto tropeça numa máquina ocupada.
  assert.ok(complexo.tempos.fimMs >= 500, JSON.stringify({ curto: curto.tempos, complexo: complexo.tempos }));

  // Pedido curto: sem rejeições/correções; complexo: rejeição + correção + intervalos separados das ferramentas.
  assert.equal(curto.ferramentas.rejeicoes, 0);
  assert.equal(curto.ferramentas.correcoes, 0);
  assert.equal(curto.ferramentas.chamadas, 1);

  assert.equal(complexo.ferramentas.chamadas, 3);
  assert.equal(complexo.ferramentas.rejeicoes, 1);
  assert.equal(complexo.ferramentas.correcoes, 1);
  assert.equal(complexo.ferramentas.intervalos, 2);
  assert.ok(complexo.ferramentas.intervaloTotalMs >= 200);
  assert.ok(complexo.ferramentas.intervaloTotalMs > complexo.ferramentas.duracaoTotalMs);

  // FA-03/05: bytes UTF-8 dos argumentos de programar_cena por turno (incluindo tentativas recusadas).
  const bytesRecusada = Buffer.byteLength(JSON.stringify({ id: "novo", cenaId: "c1", programa: { versao: 1, formas: [] } }), "utf8");
  const bytesCorrigida = Buffer.byteLength(JSON.stringify({ id: "novo", cenaId: "c1", programa: programaVinil() }), "utf8");
  assert.match(relatorio.notaProgramarCena, /bytes UTF-8.*não são tokens/i);
  assert.equal(curto.programarCena.chamadas, 0);
  assert.equal(curto.programarCena.bytesTotal, 0);
  assert.equal(complexo.programarCena.escopo, "bytes_utf8_json_argumentos_acao");
  assert.equal(complexo.programarCena.chamadas, 2);
  assert.equal(complexo.programarCena.aceitas, 1);
  assert.equal(complexo.programarCena.recusadas, 1);
  assert.equal(complexo.programarCena.bytesRecusadas, bytesRecusada);
  assert.equal(complexo.programarCena.bytesAceitas, bytesCorrigida);
  assert.equal(complexo.programarCena.bytesTotal, bytesRecusada + bytesCorrigida);
  assert.equal(complexo.programarCena.porFormato.completo.chamadas, 2);
  assert.equal(complexo.programarCena.porFormato.completo.bytesTotal, bytesRecusada + bytesCorrigida);
});

test("ponte MCP relata ida e volta de catálogo e ferramentas sem expor token nem argumentos", async t => {
  const scriptMcp = fileURLToPath(new URL("./mcpEstudio.js", import.meta.url));
  let portaApi;
  let tokenUsado = "";
  const { api, servidor } = await apiTeste(t, {
    pastaDados: pastaTemporaria(t),
    rodarIa: async ({ token }) => {
      tokenUsado = token;
      const filho = spawn(process.execPath, [scriptMcp, "http://127.0.0.1:" + portaApi], {
        env: { ...process.env, ESTUDIO_TURNO_TOKEN: token },
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
      });
      const respostas = new Map();
      const leitor = createInterface({ input: filho.stdout });
      leitor.on("line", l => {
        try {
          const msg = JSON.parse(l);
          if (msg.id != null) respostas.get(msg.id)?.(msg);
        } catch { /* ignora linhas não JSON */ }
      });
      const pedir = (id, method, params = {}) => new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("timeout " + method)), 5000);
        respostas.set(id, msg => { clearTimeout(timer); resolve(msg); });
        filho.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
      });
      try {
        await pedir(1, "initialize", {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "teste", version: "1.0.0" },
        });
        filho.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
        const lista = await pedir(2, "tools/list", {});
        assert.ok(lista.result?.tools?.length > 0);
        const recusada = await pedir(3, "tools/call", { name: "ver_estado", arguments: { segredo: "TOKEN-SECRETO-ARG" } });
        assert.equal(recusada.result?.isError, true);
        await esperar(40);
        const chamada = await pedir(4, "tools/call", { name: "ver_estado", arguments: {} });
        assert.equal(chamada.result?.isError, false);
        filho.stdin.end();
        await once(filho, "close");
      } finally {
        if (filho.exitCode === null) filho.kill();
      }
      return { ia: "claude", texto: "ok" };
    },
  });
  portaApi = servidor.address().port;
  const painel = criarPainel({ portaEstudio: portaApi });
  painel.servidor.listen(0, "127.0.0.1");
  await once(painel.servidor, "listening");
  aoEncerrar(t, painel.fechar);
  const base = "http://127.0.0.1:" + painel.servidor.address().port;

  const fluxo = await fetch(base + "/eventos", { signal: AbortSignal.timeout(8000) });
  const linhas = createInterface({ input: Readable.fromWeb(fluxo.body) });
  let enviado = false, ok = false;
  for await (const linha of linhas) {
    if (!linha.startsWith("data:")) continue;
    const { estado } = JSON.parse(linha.slice(5));
    if (!enviado && estado.canais.chat && estado.canais.video) {
      enviado = true;
      assert.equal((await api("chat", { texto: "Consultar", medicao: { id: "m-333333333333", envioEm: Date.now() } })).status, 202);
    }
    if (enviado && estado.pedido?.medicao === "m-333333333333" && estado.pedido.fim != null &&
        estado.pedido.ferramentas.idaVoltaMedicoes >= 2) {
      ok = true;
      break;
    }
  }
  assert.ok(ok);
  const texto = await (await fetch(base + "/relatorio.json")).text();
  assert.equal(texto.includes(tokenUsado), false);
  assert.doesNotMatch(texto, /TOKEN-SECRETO-ARG|rascunho|turnoId|delta/);
  const relatorio = JSON.parse(texto);
  assert.equal(relatorio.pedidoAtual.ferramentas.idaVoltaMedicoes, 2);
  assert.equal(relatorio.pedidoAtual.ferramentas.rejeicoes, 1);
  assert.equal(relatorio.pedidoAtual.ferramentas.correcoes, 1);
  assert.ok(relatorio.pedidoAtual.ferramentas.intervaloTotalMs >= 20);
  assert.ok(relatorio.eventos.some(e => e.evento === "Catálogo MCP"));
  assert.ok(relatorio.eventos.some(e => e.evento === "Ida e volta MCP"));
});

test("FA-03/05: mede bytes UTF-8 e formatos (compacto, edição, completo, desconhecido) via MCP sem dupla contagem nem vazamento", async t => {
  const scriptMcp = fileURLToPath(new URL("./mcpEstudio.js", import.meta.url));
  let portaApi;
  let tokenUsado = "";
  const argCompacto = {
    id: "novo", cenaId: "c1",
    formas: [
      { tipo: "disco", cor: "#121212", raio: 380 },
      { tipo: "anel", cor: "#FF8428", raio: 240, espessura: 12, rotacao: { graus: [0, 360] } },
    ],
  };
  const argEdicao = { id: "novo", cenaId: "c1", edicoes: [{ formas: [2], mover: [12, -8], escalar: 1.1 }] };
  const argCompleto = { id: "novo", cenaId: "c1", programa: programaVinil() };
  const argDesconhecidoRecusado = { id: "novo", cenaId: "c1", segredo: "ação-🚀-C:\\Users\\privado\\chave.pem" };
  const argCompactoRecusadoCedo = {
    id: "ad-01", cenaId: "c1",
    formas: [{ tipo: "disco", cor: "#ABCDEF", raio: 120 }],
  };
  const bytesCompacto = Buffer.byteLength(JSON.stringify(argCompacto), "utf8");
  const bytesEdicao = Buffer.byteLength(JSON.stringify(argEdicao), "utf8");
  const bytesCompleto = Buffer.byteLength(JSON.stringify(argCompleto), "utf8");
  const bytesDesconhecido = Buffer.byteLength(JSON.stringify(argDesconhecidoRecusado), "utf8");
  const bytesCompactoRecusado = Buffer.byteLength(JSON.stringify(argCompactoRecusadoCedo), "utf8");
  assert.ok(bytesCompacto < bytesCompleto);
  assert.ok(bytesDesconhecido > JSON.stringify(argDesconhecidoRecusado).length);

  const { api, servidor } = await apiTeste(t, {
    pastaDados: pastaTemporaria(t),
    recursosProducao: { direcao: true, motion: true, skills: true },
    rodarIa: async ({ token }) => {
      tokenUsado = token;
      const filho = spawn(process.execPath, [scriptMcp, "http://127.0.0.1:" + portaApi], {
        env: { ...process.env, ESTUDIO_TURNO_TOKEN: token },
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
      });
      const respostas = new Map();
      const leitor = createInterface({ input: filho.stdout });
      leitor.on("line", l => {
        try {
          const msg = JSON.parse(l);
          if (msg.id != null) respostas.get(msg.id)?.(msg);
        } catch { /* ignora linhas não JSON */ }
      });
      const pedir = (id, method, params = {}) => new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("timeout " + method)), 5000);
        respostas.set(id, msg => { clearTimeout(timer); resolve(msg); });
        filho.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
      });
      try {
        await pedir(1, "initialize", {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "teste-fa03", version: "1.0.0" },
        });
        filho.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
        const plano = await pedir(2, "tools/call", { name: "planejar_producao", arguments: pedidoOrbital() });
        assert.equal(plano.result?.isError, false);
        const rCompacto = await pedir(3, "tools/call", { name: "programar_cena", arguments: argCompacto });
        assert.equal(rCompacto.result?.isError, false);
        const rEdicao = await pedir(4, "tools/call", { name: "programar_cena", arguments: argEdicao });
        assert.equal(rEdicao.result?.isError, false);
        const rCompleto = await pedir(5, "tools/call", { name: "programar_cena", arguments: argCompleto });
        assert.equal(rCompleto.result?.isError, false);
        const rDesc = await pedir(6, "tools/call", { name: "programar_cena", arguments: argDesconhecidoRecusado });
        assert.equal(rDesc.result?.isError, true);
        const rCedo = await pedir(7, "tools/call", { name: "programar_cena", arguments: argCompactoRecusadoCedo });
        assert.equal(rCedo.result?.isError, true);
        filho.stdin.end();
        await once(filho, "close");
      } finally {
        if (filho.exitCode === null) filho.kill();
      }
      return { ia: "claude~apelido-privado", modelo: "opus-privado", texto: "RESPOSTA-PRIVADA" };
    },
  });
  portaApi = servidor.address().port;
  const painel = criarPainel({ portaEstudio: portaApi });
  painel.servidor.listen(0, "127.0.0.1");
  await once(painel.servidor, "listening");
  aoEncerrar(t, painel.fechar);
  const base = "http://127.0.0.1:" + painel.servidor.address().port;

  // Confirma que a página do painel deixa claro que são bytes UTF-8 da ação e não tokens nem toda a resposta.
  const htmlPainel = await (await fetch(base + "/")).text();
  const jsPainel = await (await fetch(base + "/painel.js")).text();
  assert.match(htmlPainel, /JSON de programar_cena/);
  assert.match(htmlPainel, /Bytes UTF-8 dos argumentos da ação \(não são tokens nem toda a resposta da IA\)/);
  assert.match(jsPainel, /programar_cena_bytes_acao=/);
  assert.match(jsPainel, /não são tokens nem toda a resposta da IA/);

  const fluxo = await fetch(base + "/eventos", { signal: AbortSignal.timeout(10_000) });
  const linhas = createInterface({ input: Readable.fromWeb(fluxo.body) });
  let enviado = false, ok = false;
  const medicao = "m-444444444444";
  for await (const linha of linhas) {
    if (!linha.startsWith("data:")) continue;
    assert.doesNotMatch(linha, /ação-🚀|chave\.pem|C:\\Users|apelido-privado|RESPOSTA-PRIVADA|#121212|#ABCDEF|poligono/);
    const { estado } = JSON.parse(linha.slice(5));
    if (!enviado && estado.canais.chat && estado.canais.video) {
      enviado = true;
      assert.equal((await api("chat", { texto: "PROMPT-SECRETO", producao: true, medicao: { id: medicao, envioEm: Date.now() } })).status, 202);
    }
    if (enviado && estado.pedido?.medicao === medicao && estado.pedido.fim != null &&
        estado.pedido.ferramentas.idaVoltaMedicoes >= 6) {
      ok = true;
      break;
    }
  }
  assert.ok(ok);

  const texto = await (await fetch(base + "/relatorio.json")).text();
  assert.equal(texto.includes(tokenUsado), false);
  assert.doesNotMatch(texto, /PROMPT-SECRETO|RESPOSTA-PRIVADA|ação-🚀|chave\.pem|C:\\Users|apelido-privado|opus-privado|#121212|#ABCDEF|poligono|rotacao|turnoId|producaoId|conversaId/);

  const relatorio = JSON.parse(texto);
  const p = relatorio.pedidoAtual;
  assert.equal(p.ferramentas.chamadas, 6);
  assert.equal(p.ferramentas.idaVoltaMedicoes, 6);
  assert.equal(p.ferramentas.rejeicoes, 2);

  const pc = p.programarCena;
  assert.equal(pc.escopo, "bytes_utf8_json_argumentos_acao");
  assert.equal(pc.chamadas, 5);
  assert.equal(pc.aceitas, 3);
  assert.equal(pc.recusadas, 2);
  assert.equal(pc.bytesAceitas, bytesCompacto + bytesEdicao + bytesCompleto);
  assert.equal(pc.bytesRecusadas, bytesDesconhecido + bytesCompactoRecusado);
  assert.equal(pc.bytesTotal, pc.bytesAceitas + pc.bytesRecusadas);
  assert.equal(pc.maiorChamadaBytes, Math.max(bytesCompacto, bytesEdicao, bytesCompleto, bytesDesconhecido, bytesCompactoRecusado));
  assert.equal(pc.ultimaChamadaBytes, bytesCompactoRecusado);
  assert.equal(pc.ultimoFormato, "compacto");

  assert.deepEqual(pc.porFormato.compacto, {
    chamadas: 2, aceitas: 1, recusadas: 1, bytesTotal: bytesCompacto + bytesCompactoRecusado,
  });
  assert.deepEqual(pc.porFormato.edicao, {
    chamadas: 1, aceitas: 1, recusadas: 0, bytesTotal: bytesEdicao,
  });
  assert.deepEqual(pc.porFormato.completo, {
    chamadas: 1, aceitas: 1, recusadas: 0, bytesTotal: bytesCompleto,
  });
  assert.deepEqual(pc.porFormato.desconhecido, {
    chamadas: 1, aceitas: 0, recusadas: 1, bytesTotal: bytesDesconhecido,
  });

  const chamadasProg = p.chamadas.filter(c => c.nome === "programar_cena");
  assert.equal(chamadasProg.length, 5);
  assert.deepEqual(chamadasProg.map(c => [c.formatoArgumento, c.argumentoBytes, c.ok, c.rejeitada]), [
    ["compacto", bytesCompacto, true, false],
    ["edicao", bytesEdicao, true, false],
    ["completo", bytesCompleto, true, false],
    ["desconhecido", bytesDesconhecido, false, true],
    ["compacto", bytesCompactoRecusado, false, true],
  ]);
  assert.ok(chamadasProg.every(c => typeof c.idaVoltaMs === "number"));
});

test("negativos: nunca marca prévia em turno sem prévia, revisão errada, conversa ou produção diferente", async t => {
  let chamada = 0;
  let portaApi;
  let tokenAtivo = "";
  const { api, servidor } = await apiTeste(t, {
    pastaDados: pastaTemporaria(t),
    recursosProducao: { direcao: true, motion: true, skills: true },
    rodarIa: async ({ token }) => {
      chamada++;
      tokenAtivo = token;
      const agir = (nome, args) => fetch("http://127.0.0.1:" + portaApi + "/api/studio/acoes/" + nome, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Estudio-Turno": token },
        body: JSON.stringify(args),
      }).then(r => r.json());
      if (chamada === 1) {
        // Valida rejeição de payloads inválidos de mcp_ferramenta durante turno ativo.
        const badBytes = await api("chat/diagnostico", {
          evento: "mcp_ferramenta", nome: "programar_cena", idaVoltaMs: 10, ok: true, status: 200, argumentoBytes: -5,
        }, "POST", { "X-Estudio-Turno": token });
        assert.equal(badBytes.status, 400);
        const badFormato = await api("chat/diagnostico", {
          evento: "mcp_ferramenta", nome: "programar_cena", idaVoltaMs: 10, ok: true, status: 200, formatoArgumento: "bruto",
        }, "POST", { "X-Estudio-Turno": token });
        assert.equal(badFormato.status, 400);
        return { ia: "claude", texto: "Só texto, sem prévia." };
      }
      if (chamada === 2) {
        assert.equal((await agir("planejar_producao", pedidoOrbital())).ok, true);
        throw new Error("falha simulada antes da prévia");
      }
      assert.equal((await agir("planejar_producao", pedidoOrbital())).ok, true);
      return { ia: "claude", texto: "Prévia concluída." };
    },
  });
  portaApi = servidor.address().port;
  const painel = criarPainel({ portaEstudio: portaApi });
  painel.servidor.listen(0, "127.0.0.1");
  await once(painel.servidor, "listening");
  aoEncerrar(t, painel.fechar);
  const base = "http://127.0.0.1:" + painel.servidor.address().port;

  // Valida rejeições 400/409 na rota de diagnóstico.
  assert.equal((await api("chat/diagnostico", { evento: "previa_visivel", medicao: "m-555555555555" })).status, 400);
  assert.equal((await api("chat/diagnostico", { evento: "previa_visivel", medicao: "m-555555555555", revisao: 0 })).status, 400);
  assert.equal((await api("chat/diagnostico", { evento: "previa_visivel", medicao: "m-555555555555", revisao: -2 })).status, 400);
  assert.equal((await api("chat/diagnostico", { evento: "previa_visivel", medicao: "m-555555555555", revisao: 1, conversaId: 123 })).status, 409);

  const esperarTurno = async (medicaoId, body) => {
    assert.equal((await api("chat", { ...body, medicao: { id: medicaoId, envioEm: Date.now() } })).status, 202);
    for (let i = 0; i < 80; i++) {
      const estado = await (await api("chat", undefined, "GET")).json();
      if (!estado.turno) return estado;
      await esperar(25);
    }
    throw new Error("turno não terminou: " + medicaoId);
  };

  // Mantém o painel conectado durante os três turnos.
  const fluxo = await fetch(base + "/eventos", { signal: AbortSignal.timeout(10_000) });
  const leitor = createInterface({ input: Readable.fromWeb(fluxo.body) });
  const consumir = (async () => {
    for await (const linha of leitor) {
      if (!linha.startsWith("data:")) continue;
      const { estado } = JSON.parse(linha.slice(5));
      if (estado.canais.chat && estado.canais.video) return;
    }
  })();
  await consumir;

  // 1) Turno sem produção / sem prévia.
  const mTexto = "m-555555555551";
  const estado1 = await esperarTurno(mTexto, { texto: "Pergunta simples" });
  const rTexto = await api("chat/diagnostico", {
    evento: "previa_visivel", conversaId: estado1.conversaId, medicao: mTexto, revisao: 1, em: Date.now(),
  });
  assert.equal(rTexto.status, 200);
  assert.equal((await rTexto.json()).registrada, false);

  // 2) Turno em produção interrompida por erro (fase = interrompida, nunca chegou em previa).
  const mInterrompida = "m-555555555552";
  const estado2 = await esperarTurno(mInterrompida, { texto: "Produção interrompida", producao: true });
  assert.equal(estado2.producao.fase, "interrompida");
  for (const rev of [1, 2]) {
    const r = await api("chat/diagnostico", {
      evento: "previa_visivel", conversaId: estado2.conversaId, medicao: mInterrompida, revisao: rev, em: Date.now(),
    });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).registrada, false);
  }

  // 3) Nova conversa com produção válida (fase = previa, revisao = 2).
  assert.equal((await api("chat/nova", {})).status, 200);
  const mValida = "m-555555555553";
  const estado3 = await esperarTurno(mValida, { texto: "Produção válida", producao: true });
  assert.equal(estado3.producao.fase, "previa");
  assert.equal(estado3.producao.revisao, 2);

  // Recusa conversa errada (409 na fronteira), medição de outra conversa, produção errada e revisão errada.
  assert.equal((await api("chat/diagnostico", {
    evento: "previa_visivel", conversaId: estado2.conversaId, medicao: mValida, revisao: 2, em: Date.now(),
  })).status, 409);
  for (const tentativa of [
    { evento: "previa_visivel", conversaId: estado3.conversaId, medicao: mInterrompida, revisao: 2, em: Date.now() },
    { evento: "previa_visivel", conversaId: estado3.conversaId, producaoId: "producao-outra", medicao: mValida, revisao: 2, em: Date.now() },
    { evento: "previa_visivel", conversaId: estado3.conversaId, medicao: mValida, revisao: 1, em: Date.now() },
    { evento: "previa_visivel", conversaId: estado3.conversaId, medicao: mValida, revisao: 3, em: Date.now() },
  ]) {
    const r = await api("chat/diagnostico", tentativa);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).registrada, false);
  }

  // Aceita exatamente o formato enviado por ProducaoChat.jsx e validado por scripts/qa_producao.py.
  const ok = await api("chat/diagnostico", {
    evento: "previa_visivel", conversaId: estado3.conversaId, medicao: mValida, revisao: estado3.producao.revisao, em: Date.now(),
  });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).registrada, true);

  // Duplicata da mesma prévia não registra duas vezes.
  const dup = await api("chat/diagnostico", {
    evento: "previa_visivel", conversaId: estado3.conversaId, medicao: mValida, revisao: estado3.producao.revisao, em: Date.now(),
  });
  assert.equal(dup.status, 200);
  assert.equal((await dup.json()).registrada, false);

  await esperar(350);
  const relatorio = await (await fetch(base + "/relatorio.json")).json();
  const pTexto = relatorio.pedidos.find(p => p.medicao === mTexto);
  const pInt = relatorio.pedidos.find(p => p.medicao === mInterrompida);
  const pVal = relatorio.pedidos.find(p => p.medicao === mValida);
  assert.ok(pTexto && pInt && pVal);
  assert.equal(pTexto.tempos.primeiraPreviaMs, null);
  assert.equal(pInt.tempos.primeiraPreviaMs, null);
  assert.ok(pVal.tempos.primeiraPreviaMs != null);
  assert.ok(tokenAtivo.length > 0);
  leitor.close();
});

test("eventos fora de ordem, sobreposição de ações, duplicatas e prévia depois do fim", () => {
  let t = 2_000_000;
  const r = criarRegistro(() => t);
  const m1 = "m-aaaa11111111";
  const m2 = "m-bbbb22222222";
  r.canal("chat", true);
  r.chat({ tipo: "turno", fase: "inicio", id: "t1", desde: new Date(t).toISOString(), medicao: { id: m1, envioEm: t } });

  // Eventos de outra medição ou outra produção não contaminam o turno ativo.
  t += 20;
  r.chat({ tipo: "producao", producao: { producaoId: "p-outra", revisao: 1, fase: "rascunho", medicao: "m-999999999999" } });
  r.chat({ tipo: "producao", producao: { producaoId: "p-outra", revisao: 2, fase: "previa" } });
  r.chat({ tipo: "diagnostico", evento: "rejeicao", id: "d-000000000001", medicao: "m-999999999999", nome: "programar_cena", argumentoBytes: 999, formatoArgumento: "completo" });
  assert.equal(r.resumo().pedido.tempos.primeiroRascunhoMs, null);
  assert.equal(r.resumo().pedido.ferramentas.chamadas, 0);
  assert.equal(r.resumo().pedido.programarCena.chamadas, 0);

  // Ação 1 (planejar_producao): início duplicado e fim duplicado não geram dupla contagem.
  t += 80;
  r.chat({ tipo: "atividade", turnoId: "t1", id: "a1", nome: "planejar_producao", fase: "inicio" });
  t += 15;
  r.chat({ tipo: "atividade", turnoId: "t1", id: "a1", nome: "planejar_producao", fase: "inicio" });
  t += 85;
  r.chat({ tipo: "producao", producao: { producaoId: "p1", revisao: 1, fase: "rascunho", medicao: m1 } });
  // Conflito de producaoId para a mesma medição deve ser ignorado.
  r.chat({ tipo: "producao", producao: { producaoId: "p-conflito", revisao: 2, fase: "previa", medicao: m1 } });
  r.chat({ tipo: "atividade", turnoId: "t1", id: "a1", nome: "planejar_producao", fase: "fim", ok: true, resumo: "2 cenas · 6 s · 9:16" });
  r.chat({ tipo: "atividade", turnoId: "t1", id: "a1", nome: "planejar_producao", fase: "fim", ok: true, resumo: "2 cenas · 6 s · 9:16" });
  assert.equal(r.resumo().pedido.ferramentas.chamadas, 1);
  assert.equal(r.resumo().pedido.ferramentas.duracaoTotalMs, 100);

  // Sobreposição: a2 (compacto 220 B) começa após 300 ms; a3 (edição 110 B) começa durante a2 e termina antes de a2.
  t += 300;
  r.chat({ tipo: "atividade", turnoId: "t1", id: "a2", nome: "programar_cena", fase: "inicio", argumentoBytes: 220, formatoArgumento: "compacto" });
  t += 40;
  r.chat({ tipo: "atividade", turnoId: "t1", id: "a3", nome: "programar_cena", fase: "inicio", argumentoBytes: 110, formatoArgumento: "edicao" });
  t += 60;
  r.chat({ tipo: "atividade", turnoId: "t1", id: "a3", nome: "programar_cena", fase: "fim", ok: true, resumo: "Cena c1 · 2 formas", argumentoBytes: 110, formatoArgumento: "edicao" });
  // Repetição do fim de a3 não duplica bytes nem chamadas.
  r.chat({ tipo: "atividade", turnoId: "t1", id: "a3", nome: "programar_cena", fase: "fim", ok: true, resumo: "Cena c1 · 2 formas", argumentoBytes: 110, formatoArgumento: "edicao" });
  t += 100;
  r.chat({ tipo: "atividade", turnoId: "t1", id: "a2", nome: "programar_cena", fase: "fim", ok: true, resumo: "Cena c1 · 2 formas" });
  assert.equal(r.resumo().pedido.ferramentas.intervalos, 1);
  assert.equal(r.resumo().pedido.ferramentas.intervaloTotalMs, 300);
  assert.equal(r.resumo().pedido.ferramentas.duracaoTotalMs, 360);

  // Fora de ordem: mcp_ferramenta chega ANTES de atividade fim, e atividade fim chega ANTES de inicio (a4).
  t += 250;
  r.chat({ tipo: "diagnostico", evento: "mcp_ferramenta", id: "d-000000000002", medicao: m1, nome: "programar_cena", idaVoltaMs: 75, ok: false, status: 200, argumentoBytes: 180, formatoArgumento: "desconhecido" });
  // Duplicata de mcp_ferramenta com mesmo id é ignorada.
  r.chat({ tipo: "diagnostico", evento: "mcp_ferramenta", id: "d-000000000002", medicao: m1, nome: "programar_cena", idaVoltaMs: 75, ok: false, status: 200, argumentoBytes: 180, formatoArgumento: "desconhecido" });
  r.chat({ tipo: "atividade", turnoId: "t1", id: "a4", nome: "programar_cena", fase: "fim", ok: false, erro: "falha privada", duracaoMs: 50, argumentoBytes: 180, formatoArgumento: "desconhecido" });
  // Início atrasado de a4 (depois do fim) deve ser ignorado.
  t += 5;
  r.chat({ tipo: "atividade", turnoId: "t1", id: "a4", nome: "programar_cena", fase: "inicio", argumentoBytes: 180, formatoArgumento: "desconhecido" });

  // Falha na ponte MCP (status 0) conta uma única vez e rejeição duplicada é ignorada.
  t += 50;
  r.chat({ tipo: "diagnostico", evento: "mcp_ferramenta", id: "d-000000000003", medicao: m1, nome: "programar_cena", idaVoltaMs: 90, ok: false, status: 0, argumentoBytes: 310, formatoArgumento: "completo" });
  r.chat({ tipo: "diagnostico", evento: "mcp_ferramenta", id: "d-000000000003", medicao: m1, nome: "programar_cena", idaVoltaMs: 90, ok: false, status: 0, argumentoBytes: 310, formatoArgumento: "completo" });
  r.chat({ tipo: "diagnostico", evento: "rejeicao", id: "d-000000000004", medicao: m1, nome: "programar_cena", argumentoBytes: 95, formatoArgumento: "edicao" });
  r.chat({ tipo: "diagnostico", evento: "rejeicao", id: "d-000000000004", medicao: m1, nome: "programar_cena", argumentoBytes: 95, formatoArgumento: "edicao" });

  // Encerra turno 1 com prévia disponível na revisão 3 (p-conflito na rev 2 foi rejeitado).
  t += 40;
  r.chat({ tipo: "producao", producao: { producaoId: "p1", revisao: 3, fase: "previa", medicao: m1 } });
  r.chat({ tipo: "turno", fase: "fim", id: "t1" });
  const fimT1 = t;
  assert.equal(r.resumo().pedido.tempos.primeiraPreviaMs, null);

  // Inicia turno 2 ANTES de a prévia do turno 1 pintar na tela.
  t += 100;
  r.chat({ tipo: "turno", fase: "inicio", id: "t2", desde: new Date(t).toISOString(), medicao: { id: m2, envioEm: t } });
  // Prévia do turno 1 com revisão errada (2) ou producaoId errado não marca.
  t += 50;
  r.chat({ tipo: "diagnostico", evento: "previa_visivel", medicao: m1, producaoId: "p-conflito", revisao: 3, em: t });
  r.chat({ tipo: "diagnostico", evento: "previa_visivel", medicao: m1, producaoId: "p1", revisao: 2, em: t });
  assert.equal(r.relatorio().pedidos.find(p => p.medicao === m1).tempos.primeiraPreviaMs, null);

  // Prévia do turno 1 depois do fim (e com turno 2 aberto): marca só o turno 1.
  t += 30;
  r.chat({ tipo: "diagnostico", evento: "previa_visivel", medicao: m1, producaoId: "p1", revisao: 3, em: t });

  // Fora de ordem no turno 2: previa_visivel chega ANTES de producao(previa) e só aplica quando a revisão correspondente confirma.
  t += 40;
  const emPreviaT2 = t;
  r.chat({ tipo: "diagnostico", evento: "previa_visivel", medicao: m2, producaoId: "p2", revisao: 2, em: emPreviaT2 });
  assert.equal(r.resumo().pedido.tempos.primeiraPreviaMs, null);
  t += 20;
  r.chat({ tipo: "producao", producao: { producaoId: "p2", revisao: 2, fase: "previa", medicao: m2 } });
  assert.equal(r.resumo().pedido.marcos.primeiraPrevia, emPreviaT2);

  const rel = r.relatorio();
  const p1 = rel.pedidos.find(p => p.medicao === m1);
  const p2 = rel.pedidos.find(p => p.medicao === m2);
  assert.equal(p1.tempos.previaAposFimMs, (fimT1 + 180) - fimT1);
  assert.equal(p1.tempos.primeiraPreviaMs, p1.tempos.fimMs + 180);
  assert.equal(p2.tempos.primeiraPreviaMs, 120);

  // Confirma totais sem dupla contagem no turno 1.
  assert.equal(p1.ferramentas.chamadas, 6);
  assert.equal(p1.ferramentas.rejeicoes, 3);
  assert.equal(p1.ferramentas.idaVoltaMedicoes, 2);
  assert.equal(p1.ferramentas.idaVoltaTotalMs, 165);
  assert.equal(p1.programarCena.chamadas, 5);
  assert.equal(p1.programarCena.aceitas, 2);
  assert.equal(p1.programarCena.recusadas, 3);
  assert.equal(p1.programarCena.bytesAceitas, 220 + 110);
  assert.equal(p1.programarCena.bytesRecusadas, 180 + 310 + 95);
  assert.equal(p1.programarCena.bytesTotal, 220 + 110 + 180 + 310 + 95);
  const chamadaA4 = p1.chamadas.find(c => c.nome === "programar_cena" && c.formatoArgumento === "desconhecido");
  assert.equal(chamadaA4.idaVoltaMs, 75);
  assert.equal(chamadaA4.argumentoBytes, 180);
});

test("início e fim no mesmo pacote preservam a duração na origem e separam o transporte", () => {
  const t = Date.now();
  const medicao = "m-1234567890abcdef";
  const r = criarRegistro(() => t);
  r.chat({ tipo:"turno", id:"timing", fase:"inicio", desde:new Date(t).toISOString(), medicao:{ id:medicao, envioEm:t } });
  const evento = { tipo:"atividade", turnoId:"timing", id:"a", nome:"programar_cena" };
  r.chat({ ...evento, fase:"inicio" });
  r.chat({ ...evento, fase:"fim", ok:true, duracaoMs:0.735 });
  r.chat({ tipo:"diagnostico", evento:"mcp_ferramenta", nome:evento.nome, medicao, ok:true, status:200, idaVoltaMs:70 });
  const f = r.resumo().pedido.ferramentas;
  assert.equal(f.duracaoTotalMs,0.735);
  assert.equal(f.maiorFerramentaMs,0.735);
  assert.equal(f.maiorIdaVoltaMs,70);
});

// FA-05/13: cena3d e troca só de motor têm tipo próprio, com bytes e falhas, sem guardar motivo nem geometria.
const privadoFa05 = /Motivo sigiloso|Profundidade sigilosa|#fff4e5|#ff9038|caixa|fov|"raea"|"cinetic"|PROMPT-SECRETO|RESPOSTA-PRIVADA|turnoId|producaoId|conversaId/;
const argsFa05 = () => {
  const compacto = { id: "novo", cenaId: "c1", formas: [{ tipo: "disco", cor: "#121212", raio: 380 }] };
  const motor = { id: "novo", cenaId: "c1", motor: "cinetic", motivo: "Motivo sigiloso da troca." };
  const cena3d = { id: "novo", cenaId: "c1", cena3d: exemploCena3d(), motor: "raea", motivo: "Profundidade sigilosa." };
  const motorCedo = { ...motor, id: "ad-01" };
  const cena3dCedo = { ...cena3d, id: "ad-01" };
  return { sequencia: [compacto, motor, cena3d, motorCedo, cena3dCedo], compacto, motor, cena3d, motorCedo, cena3dCedo };
};
const bytesDe = a => Buffer.byteLength(JSON.stringify(a), "utf8");
async function relatorioFa05(t, medicao, executar, minimoMedicoes, verificar3d=false) {
  let portaApi, falhou;
  const pasta=pastaTemporaria(t);
  const { api, servidor, url } = await apiTeste(t, {
    motoresOpcionais:{pasta,plataforma:"win32",arquitetura:"x64",rodar:async()=>null},
    pastaDados: pastaTemporaria(t), pastasVideo: {},
    recursosProducao: { direcao: true, motion: true, skills: true },
    rodarIa: async ({ token }) => {
      try { await executar(token, portaApi); } catch(e) { falhou=e; throw e; }
      return { ia: "claude~apelido-privado", modelo: "opus-privado", texto: "RESPOSTA-PRIVADA" };
    },
  });
  if (verificar3d) {
    const {mkdirSync,writeFileSync}=await import("node:fs");
    const {join}=await import("node:path");
    mkdirSync(join(pasta,"raea","0.2.0"),{recursive:true});
    writeFileSync(join(pasta,"raea","ativa.json"),JSON.stringify({versao:"0.2.0"}));
    const ret=await api("motores/opcionais",{id:"raea",acao:"verificar",confirmar:true},"POST",
      {Origin:url,"Sec-Fetch-Site":"same-origin"});
    assert.equal(ret.status,202);
    const estado=await (await api("motores/opcionais")).json();
    assert.ok(estado.motores.find(m=>m.id==="raea").pronto);
  }
  portaApi = servidor.address().port;
  const painel = criarPainel({ portaEstudio: portaApi });
  painel.servidor.listen(0, "127.0.0.1");
  await once(painel.servidor, "listening");
  aoEncerrar(t, painel.fechar);
  const base = "http://127.0.0.1:" + painel.servidor.address().port;
  const fluxo = await fetch(base + "/eventos", { signal: AbortSignal.timeout(15_000) });
  const linhas = createInterface({ input: Readable.fromWeb(fluxo.body) });
  let enviado = false, ok = false;
  for await (const linha of linhas) {
    if (!linha.startsWith("data:")) continue;
    assert.doesNotMatch(linha, privadoFa05);
    const { estado } = JSON.parse(linha.slice(5));
    if (!enviado && estado.canais.chat && estado.canais.video) {
      enviado = true;
      assert.equal((await api("chat", { texto: "PROMPT-SECRETO", producao: true, medicao: { id: medicao, envioEm: Date.now() } })).status, 202);
    }
    if (enviado && estado.pedido?.medicao === medicao && estado.pedido.fim != null &&
        estado.pedido.ferramentas.idaVoltaMedicoes >= minimoMedicoes) { ok = true; break; }
  }
  if(falhou)throw falhou;
  assert.ok(ok);
  const texto = await (await fetch(base + "/relatorio.json")).text();
  assert.doesNotMatch(texto, privadoFa05);
  const jsPainel = await (await fetch(base + "/painel.js")).text();
  assert.match(jsPainel, /\["3d", "3D"\], \["motor", "troca de motor"\]/);
  return JSON.parse(texto).pedidoAtual;
}
function conferirFa05(p, a) {
  const pc = p.programarCena;
  assert.equal(pc.chamadas, 5);
  assert.equal(pc.aceitas, 2);
  assert.equal(pc.recusadas, 3);
  assert.equal(pc.bytesAceitas, bytesDe(a.compacto) + bytesDe(a.motor));
  assert.equal(pc.bytesRecusadas, bytesDe(a.cena3d) + bytesDe(a.motorCedo) + bytesDe(a.cena3dCedo));
  assert.equal(pc.bytesTotal, pc.bytesAceitas + pc.bytesRecusadas);
  assert.equal(pc.ultimoFormato, "3d");
  assert.equal(pc.ultimaChamadaBytes, bytesDe(a.cena3dCedo));
  assert.deepEqual(pc.porFormato["3d"], { chamadas: 2, aceitas: 0, recusadas: 2, bytesTotal: bytesDe(a.cena3d) + bytesDe(a.cena3dCedo) });
  assert.deepEqual(pc.porFormato.motor, { chamadas: 2, aceitas: 1, recusadas: 1, bytesTotal: bytesDe(a.motor) + bytesDe(a.motorCedo) });
  assert.deepEqual(pc.porFormato.compacto, { chamadas: 1, aceitas: 1, recusadas: 0, bytesTotal: bytesDe(a.compacto) });
  // Os tipos anteriores continuam no perfil, zerados quando não houve chamada.
  for (const k of ["completo", "edicao", "desconhecido"])
    assert.deepEqual(pc.porFormato[k], { chamadas: 0, aceitas: 0, recusadas: 0, bytesTotal: 0 });
  const prog = p.chamadas.filter(c => c.nome === "programar_cena");
  assert.deepEqual(prog.map(c => [c.formatoArgumento, c.argumentoBytes, c.ok]), [
    ["compacto", bytesDe(a.compacto), true],
    ["motor", bytesDe(a.motor), true],
    ["3d", bytesDe(a.cena3d), false],
    ["motor", bytesDe(a.motorCedo), false],
    ["3d", bytesDe(a.cena3dCedo), false],
  ]);
}

test("FA-05/13: via MCP, cena3d e troca só de motor contam como 3d e motor, com bytes e falhas", { timeout: 30000 }, async t => {
  const scriptMcp = fileURLToPath(new URL("./mcpEstudio.js", import.meta.url));
  const a = argsFa05();
  const p = await relatorioFa05(t, "m-555555555555", async (token, porta) => {
    const filho = spawn(process.execPath, [scriptMcp, "http://127.0.0.1:" + porta], {
      env: { ...process.env, ESTUDIO_TURNO_TOKEN: token }, stdio: ["pipe", "pipe", "pipe"], windowsHide: true,
    });
    const respostas = new Map();
    createInterface({ input: filho.stdout }).on("line", l => {
      try { const msg = JSON.parse(l); if (msg.id != null) respostas.get(msg.id)?.(msg); } catch { /* não JSON */ }
    });
    const pedir = (id, method, params = {}) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout " + method)), 5000);
      respostas.set(id, msg => { clearTimeout(timer); resolve(msg); });
      filho.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
    try {
      await pedir(1, "initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "teste-fa05", version: "1.0.0" } });
      filho.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
      assert.equal((await pedir(2, "tools/call", { name: "planejar_producao", arguments: pedidoOrbital() })).result?.isError, false);
      const erros = [];
      for (const [i, args] of a.sequencia.entries())
        erros.push((await pedir(3 + i, "tools/call", { name: "programar_cena", arguments: args })).result?.isError);
      assert.deepEqual(erros, [false, false, true, true, true]);
      filho.stdin.end();
      await once(filho, "close");
    } finally {
      if (filho.exitCode === null) filho.kill();
    }
  }, 6);
  assert.equal(p.ferramentas.idaVoltaMedicoes, 6);
  conferirFa05(p, a);
  assert.ok(p.chamadas.filter(c => c.nome === "programar_cena").every(c => typeof c.idaVoltaMs === "number"));
});

test("FA-05/13: pelo caminho direto, cena3d e troca só de motor contam como 3d e motor, com bytes e falhas", { timeout: 30000 }, async t => {
  const a = argsFa05();
  const p = await relatorioFa05(t, "m-666666666666", async (token, porta) => {
    const agir = async (nome, args) => (await fetch("http://127.0.0.1:" + porta + "/api/studio/acoes/" + nome, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Estudio-Turno": token }, body: JSON.stringify(args),
    })).json();
    assert.equal((await agir("planejar_producao", pedidoOrbital())).ok, true);
    const oks = [];
    for (const args of a.sequencia) oks.push((await agir("programar_cena", args)).ok);
    assert.deepEqual(oks, [true, true, false, false, false]);
  }, 0);
  conferirFa05(p, a);
});

test("FA-05/13: cena 3D aceita e correção compacta passam pelo diagnóstico sem parâmetros privados",async t=>{
  const {cena3d}=argsFa05();
  const ajuste={id:"novo",cenaId:"c1",camera3d:{fov:42}};
  const p=await relatorioFa05(t,"m-888888888888",async(token,porta)=>{
    const agir=async(nome,args)=>(await fetch("http://127.0.0.1:"+porta+"/api/studio/acoes/"+nome,{
      method:"POST",headers:{"Content-Type":"application/json","X-Estudio-Turno":token},body:JSON.stringify(args)
    })).json();
    assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);
    for (const args of [cena3d,ajuste]){
      const r=await agir("programar_cena",args);
      assert.equal(r.ok,true,r.erro);
      assert.deepEqual(r.dados.enquadramento,{inicio:[],meio:[],fim:[]});
      assert.equal(r.dados.motorArte.motor,"raea");
    }
  },0,true);
  assert.deepEqual(p.programarCena.porFormato["3d"],{chamadas:2,aceitas:2,recusadas:0,bytesTotal:bytesDe(cena3d)+bytesDe(ajuste)});
  assert.equal(p.programarCena.ultimaChamadaBytes,bytesDe(ajuste));
});
