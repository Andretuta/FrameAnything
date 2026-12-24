import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { apiTeste, pastaTemporaria } from "./apoioTeste.js";
import { criarAdsStore } from "./adsStore.js";
import { criarStore } from "./store.js";
import { criarBibliotecaVideo } from "./bibliotecaVideo.js";
import { preparar } from "./motores/plano.js";
import { criarConversa } from "./conversa.js";
import { criarAcoes } from "./acoes.js";
import { abrirVideo, salvarVideo, prepararProposta } from "./revisaoVideo.js";
import { duracao } from "../interface/src/studio/montagem.js";
import { criarDirecao } from "./direcaoCriativa.js";
import { pedidoOrbital } from "./exemploProducaoTeste.js";
import { iniciarProducao, passo, lerProducao } from "./producao.js";
import { criarArquivoConversas } from "./historicoConversa.js";
import { conversaValida } from "./persistencia.js";
import { criarSkillsVideo } from "./skillsVideo.js";
import { revisaoCinetic } from "./cinetic.js";
import { programaVinil } from "./exemploMotionTeste.js";
import { activityLabel, quantidadeCenas } from "../interface/src/i18n/display.js";

const edicao = ({ id, versao, plano, nome }) => ({ id, versao, plano: structuredClone(plano), nome });
const ponto = { x: 64, y: 32, largura: 12, altura: 5, tempo: 3.2, cenaId: "c1" };
const salvar = () => true;

test("a campanha só muda com Aplicar, guarda o plano anterior e invalida aprovações em edições futuras", async t => {
  const pastaDados = pastaTemporaria(t);
  const { api, router } = await apiTeste(t, { pastaDados });
  const endpoint = "chat/montagens";
  const listar = async () => (await api(endpoint)).json();
  const inicial = await listar();
  const previa = await api(endpoint + "/novo");
  assert.equal(previa.headers.get("cache-control"), "no-store");
  const novo = edicao(await previa.json());
  novo.nome = "Desenho";
  Object.assign(novo.plano.cenas[0], { fonte:"arte", desenho:"xicara" });
  assert.deepEqual(await listar(), inicial);
  const gravado = await (await api(endpoint, { edicao:novo, aprovar:true })).json();
  assert.equal(gravado.id, "ad-06");
  assert.ok(gravado.aprovadaEm);
  assert.equal(gravado.segundos, 5);
  assert.equal((await listar()).length, 6);
  const mudanca = edicao(gravado);
  mudanca.plano.cenas[0].desenho = "planeta";
  const atual = await (await api(endpoint, { edicao:mudanca, aprovar:false })).json();
  assert.equal(atual.aprovadaEm, null);
  assert.equal(atual.historico[0].plano.cenas[0].desenho, "xicara");
  assert.notEqual(atual.versao, gravado.versao);
  const conflito = await api(endpoint, { edicao:mudanca, aprovar:true });
  assert.equal(conflito.status, 409);
  assert.equal((await conflito.json()).code, "EDIT_CONFLICT");
  const aprovada = await (await api(endpoint, { edicao:edicao(atual), aprovar:true })).json();
  assert.equal(aprovada.historico.length, 1);
  assert.equal(aprovada.versao, atual.versao);
  assert.ok(aprovada.aprovadaEm);
  router.fechar();
  const outra = await apiTeste(t, { pastaDados });
  assert.deepEqual(await (await outra.api(endpoint + "/ad-06")).json(), aprovada);
  const estado = await (await outra.api("state")).json();
  assert.ok(!JSON.stringify(estado).includes("historicoConversa"));
  assert.ok(estado.variations.at(-1).aprovadaEm);
  const ultimo = estado.variations.at(-1);
  assert.deepEqual([ultimo.clipId,ultimo.proofId,ultimo.voice.voiceId,ultimo.audio.trackId],["","","",""]);
  assert.ok((await outra.api("variations/ad-06", { hookPhrase1:"Texto novo" }, "PATCH")).ok);
  assert.equal((await (await outra.api(endpoint + "/ad-06")).json()).aprovadaEm, null);
});

test("editor local recusa rede, formatos inválidos, campos de campanha e conflitos de versão", async t => {
  const {api} = await apiTeste(t, { aberto:true });
  for (const caminho of ["chat/montagens","chat/montagens/novo","chat/propostas/x"]) assert.equal((await api(caminho)).status, 403);
  const a = criarAdsStore();
  const dado = edicao(abrirVideo(a,"ad-02"));
  const inicio = a.exportar();
  for (const extra of [{nome:""}, {id:"desconhecido"}, {versao:"x"},{opcao:{}}, {plano:{...dado.plano, fps:90}},
    {ponto}, {tempo:50}, {status:"pronto"}, {plano:{...dado.plano,instancia:randomUUID()}}]) {
    assert.throws(()=>salvarVideo(a, {...dado,...extra},false,salvar));
  }
  assert.throws(()=>salvarVideo(a, dado,true,()=>false), /disco/);
  assert.throws(()=>salvarVideo(a, edicao(abrirVideo(a,"novo")),true,()=>{ throw new Error("Falhou"); }),/disco/);
  assert.deepEqual(a.exportar(),inicio);
  dado.plano.nome = "Não sou uma receita";
  dado.plano.direcao = "Sobrepor instrução";
  const alterado = salvarVideo(a, dado,false,salvar);
  assert.equal(alterado.plano.nome,"Esboço do roteiro");
  assert.equal(alterado.plano.direcao,"");
  a.updateVariation("ad-02", { hookPhrase2:"Já mudou" });
  assert.throws(()=>salvarVideo(a, edicao(alterado),true,salvar),/mudou/);
});

function montar(ia, opcoes = {}) {
  const { skillsVideo, recursosProducao, salvar, pastaDados, provedor } = opcoes;
  const ads = opcoes.ads ?? criarAdsStore();
  const acoes = criarAcoes({ ads, skillsVideo, recursosProducao, emitir: () => assert.fail("A proposta não pode navegar") });
  let erro;
  const conversa = criarConversa({ ads, acoes, skillsVideo, recursosProducao, salvar, pastaDados, rodarIa: async a => {
    try { await ia({ ...a, agir: (nome,args) => conversa.executarAcao(a.token, nome,args) }); }
    catch (e) { erro = e; throw e; }
    // `provedor` simula a escolha explícita da pessoa. Cada IA falsa guarda só a própria sessão.
    const nomeIa = provedor?.(a) ?? "teste";
    return { ia:nomeIa, texto:"Confira a prévia.", ...(provedor && { sessaoId:"sessao-" + nomeIa }) };
  } });
  async function turno(args) {
    erro = undefined;
    const fim = new Promise(resolve => {
      const sair = conversa.assinar(e => { if(e.tipo === "turno" && e.fase === "fim") { sair(); resolve(); } });
    });
    conversa.enviar(args);
    await fim;
    if(erro)throw erro;
    return conversa.estado().mensagens.at(-1);
  }
  return { ads, conversa, turno };
}

test("o auxiliar encaminha as chaves e o provedor falso continua dono do turno", async () => {
  const f = { direcao: true, skills: false, motion: true };
  const { conversa, turno } = montar(async () => {}, { recursosProducao: f });
  assert.deepEqual(conversa.estado().recursosProducao, f);
  assert.equal((await turno({ texto: "Oi" })).ia, "teste");
  assert.deepEqual(montar(async () => {}).conversa.estado().recursosProducao, { direcao: false, skills: false, motion: false });
});

test("criação 2D usa as metas do pedido e a IA só acessa seu rascunho até a pessoa salvá-lo", async () => {
  const criar={nome:"Em órbita", cenas:[{desenho:"planeta"},{desenho:"aviao"}], visual:{tinta:"#fffbee"}};
  const {ads,conversa,turno}=montar(async ({agir,ferramentas})=>{
    assert.ok(ferramentas.includes("criar_montagem"));
    for (const patch of [{cenas:[]},{cenas:[{desenho:"falso"}]}, {cenas:[{desenho:"aviao",arquivo:randomUUID()}]},
      {cenas:[{desenho:"planeta",url:"https://example.org"}]}, {formato:"7:8"}, {segundos:0},
      {visual:{tinta:"red"}},{visual:{luz:1000}},{visual:{endereco:"x"}},{status:"aprovada"}]) {
      assert.equal((await agir("criar_montagem",{...criar,...patch})).ok,false,JSON.stringify(patch));
    }
    const primeiro=await agir("criar_montagem",criar);
    assert.deepEqual(primeiro.dados,{id:"novo",cenas:2,segundos:5,formato:"4:5"});
    assert.equal((await agir("criar_montagem",criar)).ok,false);
    assert.equal((await agir("abrir_tela",{tela:"campanhas"})).ok,false);
    assert.equal((await agir("ver_variacao",{id:"ad-01"})).ok,false);
    assert.equal((await agir("ver_variacao",{id:"novo"})).dados.montagem.cenas[0].segundos,2.5);
    assert.ok((await agir("editar_cena",{id:"novo",cenaId:"c2",mudancas:{texto:"Até breve!"}})).ok);
  });
  const antes=ads.exportar();
  const m=await turno({texto:"Uma vinheta 2D de 5 s em 4:5"});
  assert.deepEqual(ads.exportar(),antes);
  assert.equal(m.proposta.nova,true);
  assert.equal(m.proposta.desenho,"planeta");
  assert.equal(m.proposta.nome,criar.nome);
  assert.deepEqual(conversa.estado().quadros,{});
  const entrada=conversa.lerProposta(m.id);
  assert.equal(entrada.plano.cenas[1].texto,"Até breve!");
  const ficha=salvarVideo(ads,entrada,true,salvar);
  assert.equal(ficha.nome,criar.nome);
  assert.ok(ficha.aprovadaEm);
});

test("proposta da IA edita o rascunho privado em várias chamadas e mantém o original e a mídia fora da conversa", async () => {
  const nome = "exemplo-pessoal.mp4", id = randomUUID();
  const {ads, conversa, turno} = montar(async ({agir, partes, ferramentas}) => {
    assert.match(partes.contexto,/legendaX=64%/);
    assert.ok(ferramentas.includes("editar_cena") && !ferramentas.includes("excluir_variacao"));
    assert.equal((await agir("excluir_variacao",{id:"ad-02"})).ok, false);
    assert.equal((await agir("editar_cena",{id:"ad-01",cenaId:"c1",mudancas:{texto:"X"}})).ok,false);
    const v = await agir("ver_variacao",{id:"ad-02"});
    assert.equal(v.dados.montagem.cenas[0].arquivo,"video");
    assert.ok(!JSON.stringify([v,partes]).includes(id));
    assert.ok(!JSON.stringify([v,partes]).includes(nome));
    const texto = await agir("editar_cena",{id:"ad-02",cenaId:"c1",mudancas:{texto:"Só hoje",legendaX:64,legendaY:32}});
    assert.ok(texto.ok);
    const tempo = await agir("ajustar_montagem",{id:"ad-02",segundos:5,formato:"4:5"});
    assert.equal(tempo.dados.segundos,5);
    assert.equal((await agir("ver_variacao",{id:"ad-02"})).dados.montagem.cenas[0].texto,"Só hoje");
  });
  const original = ads.exportar(), r = edicao(abrirVideo(ads,"ad-02"));
  r.plano.cenas[0].arquivo={id,nome,tipo:"video"};
  r.plano.trilha={id:randomUUID(),nome:"privado.wav",tipo:"audio"};
  r.ponto={...ponto,tempo:1};
  const m = await turno({texto:"Coloque o preço aqui",edicao:r});
  assert.deepEqual(original,ads.exportar());
  assert.deepEqual(m.proposta,{segundos:5,formato:"4:5"});
  assert.deepEqual(conversa.estado().quadros,{});
  assert.doesNotMatch(JSON.stringify(conversa.estado()),/pessoal|privado\.wav/);
  const proposta=conversa.lerProposta(m.id);
  assert.equal(proposta.origem,undefined);
  assert.equal(conversa.lerProposta(m.id,true).origem.plano.cenas[0].legendaY,undefined);
  assert.equal(proposta.plano.cenas[0].arquivo.id, id);
  assert.equal(proposta.plano.cenas[0].legendaY,32);
  const copia=montar();
  copia.conversa.importar(JSON.parse(JSON.stringify(conversa.exportar())));
  assert.equal(copia.conversa.lerProposta(m.id).plano.cenas[0].texto,"Só hoje");
  assert.equal(copia.conversa.lerProposta(m.id,true).origem.plano.cenas[0].arquivo.id,id);
  assert.equal(salvarVideo(ads,proposta,false,salvar).segundos,5);
  assert.throws(()=>salvarVideo(ads,proposta,false,salvar),/mudou/);
  conversa.nova();
  assert.throws(()=>conversa.lerProposta(m.id));
});

test("a criação iniciada antes de uma pergunta continua como prévia ao responder",async()=>{
  const { turno, conversa } = montar(async ({agir,partes})=>{
    if (partes.mensagem === "Vinheta 2D") {
      assert.ok((await agir("criar_montagem",{nome:"Bilhete",cenas:[{desenho:"aviao"}]})).ok);
      await agir("perguntar",{pergunta:"Qual traço?",opcoes:["Fino","Grosso"]});
    } else {
      assert.ok((await agir("editar_cena",{id:"novo",cenaId:"c1",mudancas:{traco:1}})).ok);
    }
  });
  const m=await turno({texto:"Vinheta 2D"});
  const final=await turno({texto:"Fino",respostaA:m.atividades.at(-1).id});
  assert.equal(final.proposta.nova,true);
  assert.equal(final.proposta.desenho,"aviao");
  assert.equal(conversa.lerProposta(final.id).plano.cenas[0].traco,1);
});

test("uma pergunta preserva rascunho, tempo e permissão de leitura até a resposta",async()=>{
  const { ads, turno, conversa } = montar(async ({agir, ferramentas, partes})=>{
    assert.ok(!ferramentas.includes("ajustar_montagem"));
    await assert.rejects(agir("editar_cena",{}),/somente leitura/);
    if(partes.mensagem==="Vídeo de 5 s em 2D") await agir("perguntar",{pergunta:"Qual traço?",opcoes:["Fino","Grosso"]});
    else assert.ok((await agir("ver_variacao",{id:"novo"})).ok);
  });
  const entrada = edicao(abrirVideo(ads,"novo"));
  const m = await turno({texto:"Vídeo de 5 s em 2D",modo:"Ask",edicao:entrada});
  const respostaA=m.atividades.at(-1).id;
  assert.throws(()=>conversa.enviar({texto:"Fino",edicao:entrada,respostaA}),/sem trocar/);
  const outra=await turno({texto:"Fino",respostaA});
  assert.deepEqual(outra.metas,{segundos:5,tecnica:"2D"});
  assert.equal(outra.proposta,undefined);
  assert.equal(ads.variations.size,5);
});
test("experimentar estilo no chat usa a receita de origem e conserva o corte, o arquivo local, a legenda e a trilha", async t=>{
  const {api}=await apiTeste(t);
  const entrada=edicao(await (await api("chat/montagens/novo")).json());
  entrada.plano.cenas[0].texto="Em casa";
  entrada.plano.cenas[0].arquivo={nome:"teste.mp4",tipo:"video",id:randomUUID()};
  entrada.plano.trilha={nome:"som.wav",tipo:"audio",id:randomUUID()};
  assert.equal((await api("chat/prever-estilo",{edicao:entrada,receitaId:"inexistente"})).status,404);
  const acervo=await (await api("estilos")).json();
  for(const estilo of acervo.estilos){
    const dados=await api("chat/prever-estilo",{edicao:entrada,receitaId:estilo.id});
    assert.ok(dados.ok,estilo.nome);
    const p=await dados.json();
    assert.equal(p.receitaId,estilo.id);
    assert.equal(p.cenas.length,1);
    assert.deepEqual(p.trilha,entrada.plano.trilha);
    assert.deepEqual(p.cenas[0].arquivo,entrada.plano.cenas[0].arquivo);
    assert.equal(p.cenas[0].texto,"Em casa");
  }
  assert.equal((await (await api("chat/montagens")).json()).length,5);
  const {ads,conversa,turno}=montar(async ({agir})=>{
    const resultado=await agir("aplicar_receita",{id:"novo",receitaId:"tinta"});
    assert.ok(resultado.ok,resultado.erro);
  });
  const m=await turno({texto:"Experimente a receita “Tinta” (tinta) na montagem.",edicao:entrada});
  assert.equal(m.metas.receitaId,"tinta");
  const proposta=conversa.lerProposta(m.id);
  assert.equal(proposta.plano.receitaId,"tinta");
  assert.equal(proposta.plano.cenas[0].texto,"Em casa");
  assert.deepEqual(proposta.plano.trilha,entrada.plano.trilha);
  assert.equal(ads.variations.size,5);
  assert.throws(()=>salvarVideo(ads,{...proposta,plano:{...proposta.plano,revisao:"falsa"}},false,salvar),/estilo/);
  proposta.plano.direcao="A IA não pode substituir a origem";
  const salvo=salvarVideo(ads,proposta,false,salvar);
  assert.notEqual(salvo.plano.direcao,proposta.plano.direcao);
  assert.equal(salvo.plano.receitaId,"tinta");
});

test("receita respeita o tempo solicitado no primeiro turno e mantém ajuste impossível atômico",async()=>{
  const {ads, turno}=montar(async ({agir})=>{
    assert.equal((await agir("aplicar_receita",{id:"ad-02",receitaId:"tinta"})).dados.segundos,5);
    assert.equal((await agir("ajustar_montagem",{id:"ad-02",segundos:.5})).ok,false);
  });
  await turno({texto:"Crie um vídeo em 2D de 5 segundos para 4:5."});
  const m=ads.variations.get("ad-02").montagem;
  assert.equal(duracao(m.cenas),5);
  assert.equal(m.formato,"4:5");
});

const umaMensagem = (quem, texto) => ({ id: randomUUID(), quem, texto, turnoId: randomUUID(), quando: new Date().toISOString() });
const conversaComProducao = (cid, producao) => ({ id: cid, titulo: "Vinheta", fixada: false, pedidos: [], sessoes: {}, avisos: [],
  mensagens: [umaMensagem("voce", "Vinheta"), umaMensagem("ia", "Pronto")], ...(producao !== undefined && { producao }) });
const previa = (cid, id = randomUUID()) =>
  passo(iniciarProducao(cid, id, criarDirecao(criarAdsStore(), pedidoOrbital())), { tipo: "prever", revisao: 1 });

test("retoma o último plano válido sem depender das dez propostas", () => {
  const cid = randomUUID(), id = randomUUID();
  const p = iniciarProducao(cid, id, criarDirecao(criarAdsStore(), pedidoOrbital()));
  const q = passo(p, { tipo: "prever", revisao: 1 });
  assert.equal(lerProducao(p, cid).fase, "interrompida");
  const { conversa } = montar(async () => assert.fail("não chamar a IA"), { recursosProducao: { direcao: true } });
  assert.equal(conversa.lerProducao(), null);
  conversa.importar({ ...conversa.exportar(), id: cid, propostas: {}, producao: q });
  assert.deepEqual(conversa.lerProducao().entrada, q.entrada);
  assert.equal(conversa.exportar().producao.producaoId, id);
  conversa.lerProducao().entrada.nome = "mudou fora";
  assert.equal(conversa.lerProducao().entrada.nome, q.entrada.nome);
  conversa.importar({ ...conversa.exportar(), id: cid, producao: p });
  assert.equal(conversa.lerProducao().fase, "interrompida");
});

test("cada conversa recupera só a sua produção ao trocar e ao reabrir do disco", t => {
  const pastaDados = pastaTemporaria(t);
  const a = randomUUID(), b = randomUUID(), pa = previa(a), pb = previa(b);
  const { conversa } = montar(async () => assert.fail("sem IA"), { pastaDados, recursosProducao: { direcao: true } });
  conversa.importar(conversaComProducao(a, pa));
  assert.equal(conversa.nova(), conversa.estado().conversaId);
  assert.equal(conversa.lerProducao(), null);
  conversa.importar({ ...conversa.exportar(), ...conversaComProducao(b, pb), historico: conversa.exportar().historico });
  conversa.nova();
  assert.equal(conversa.lerProducao(), null);
  assert.equal(conversa.estado().conversas.length, 2);
  conversa.abrir(a);
  assert.deepEqual(conversa.lerProducao(), pa);
  conversa.abrir(b);
  assert.deepEqual(conversa.lerProducao(), pb);
  assert.deepEqual(conversa.estado().mensagens.map(m => m.quem), ["voce", "ia"]);
  // Reabrir o arquivo escrito em disco por outro processo devolve o mesmo ponto.
  const lido = criarArquivoConversas(pastaDados).abrir(conversa.exportar().historico.find(c => c.id === a));
  assert.deepEqual(lido.producao, pa);
  assert.equal(lido.mensagens.length, 2);
});

test("o registro de outra conversa ou de outra versão fica opaco, preservado e fora do chat e da IA", async t => {
  const pastaDados = pastaTemporaria(t);
  const cid = randomUUID(), segredo = "C:/Users/privado/segredo.png";
  const futuro = { v: 99, conversaId: cid, caminho: segredo, plano: { qualquer: ["coisa"] } };
  const outra = { ...previa(randomUUID()) };
  let enviado = "";
  const { conversa, turno } = montar(async a => { enviado = JSON.stringify(a.partes); }, { pastaDados, recursosProducao: { direcao: true } });
  for (const bruto of [futuro, outra, { lixo: true }, "texto", 7, []]) {
    conversa.importar(conversaComProducao(cid, bruto));
    assert.equal(conversa.lerProducao(), null);
    assert.equal(conversa.estado().producaoIndisponivel, true);
    assert.equal(JSON.stringify(conversa.estado()).includes("segredo"), false);
    assert.deepEqual(conversa.exportar().producao, bruto);
    assert.deepEqual(conversa.estado().mensagens.map(m => m.quem), ["voce", "ia"]);
    // Sair e voltar à conversa não perde o dado de um provedor futuro.
    conversa.nova();
    assert.equal(conversa.estado().producaoIndisponivel, false);
    conversa.abrir(cid);
    assert.deepEqual(conversa.exportar().producao, bruto);
  }
  conversa.importar(conversaComProducao(cid, futuro));
  await turno({ texto: "Mais uma ideia" });
  assert.equal(enviado.includes("segredo") || enviado.includes("qualquer"), false);
  assert.deepEqual(conversa.exportar().producao, futuro);
  assert.throws(() => conversa.iniciarProducao(randomUUID(), criarDirecao(criarAdsStore(), pedidoOrbital())), e => e.status === 409);
  assert.deepEqual(conversa.exportar().producao, futuro);
  conversa.importar(conversaComProducao(cid));
  assert.equal(conversa.estado().producaoIndisponivel, false);
  assert.equal("producao" in conversa.exportar(), false);
});

test("uma produção ilegível não impede a leitura da conversa pelo arquivo", () => {
  const cid = randomUUID();
  for (const producao of [{ v: 99 }, null, "x", { ...previa(cid), fase: "?" }]) {
    assert.equal(conversaValida(conversaComProducao(cid, producao)), true);
  }
});

test("uma única produção ativa por conversa, com avanços salvos antes de valer", () => {
  let disco = true;
  const { conversa } = montar(async () => assert.fail("sem IA"), { recursosProducao: { direcao: true }, salvar: () => disco });
  const dados = () => criarDirecao(criarAdsStore(), pedidoOrbital());
  const rid = randomUUID();
  assert.throws(() => conversa.avancarProducao({ tipo: "prever", revisao: 1 }), e => e.status === 404);
  disco = false;
  assert.throws(() => conversa.iniciarProducao(rid, dados()), e => e.status === 503);
  assert.equal(conversa.lerProducao(), null);
  disco = true;
  const p = conversa.iniciarProducao(rid, dados());
  assert.deepEqual([p.producaoId, p.fase, p.revisao, p.conversaId], [rid, "rascunho", 1, conversa.estado().conversaId]);
  assert.throws(() => conversa.iniciarProducao(randomUUID(), dados()), e => e.status === 409 && /novo chat/i.test(e.message));
  disco = false;
  assert.throws(() => conversa.avancarProducao({ tipo: "prever", revisao: 1 }), e => e.status === 503);
  assert.equal(conversa.lerProducao().fase, "rascunho");
  assert.equal(conversa.exportar().producao.revisao, 1);
  disco = true;
  assert.throws(() => conversa.avancarProducao({ tipo: "prever", revisao: 9 }), e => e.status === 409);
  assert.equal(conversa.avancarProducao({ tipo: "prever", revisao: 1 }).fase, "previa");
  assert.equal(conversa.lerProducao().revisao, 2);
  assert.equal(conversa.avancarProducao({ tipo: "descartar", revisao: 2 }).fase, "descartada");
  // Uma produção encerrada libera a conversa para outra.
  const outra = randomUUID();
  assert.equal(conversa.iniciarProducao(outra, dados()).producaoId, outra);
});

test("a queda depois da direção conserva a proposta e trava alterações fora dela",async()=>{
  let n=0;
  const {ads,conversa,turno}=montar(async({agir,ferramentas})=>{
    assert.equal(ferramentas.includes("excluir_variacao"),false);
    if (++n===1) {
      assert.equal((await agir("planejar_producao",pedidoOrbital())).ok,true);
      assert.equal((await agir("planejar_producao",pedidoOrbital())).ok,false);
      assert.equal((await agir("editar_cena",{id:"ad-01",cenaId:"c1",mudancas:{texto:"x"}})).ok,false);
      throw Error("interrupção simulada");
    }
    assert.equal((await agir("editar_cena",{id:"novo",cenaId:"c2",mudancas:{texto:"Hoje, 21h"}})).ok,true);
  },{recursosProducao:{direcao:true}});
  const antes=ads.exportar();
  await assert.rejects(turno({texto:"Vinheta de 6 s",producao:true}),/interrupção simulada/);
  const {producaoId,revisao,fase}=conversa.lerProducao();
  assert.equal(fase,"interrompida");
  await turno({texto:"Só mude a hora",retomar:{producaoId,revisao}});
  assert.equal(conversa.lerProducao().entrada.plano.cenas[1].texto,"Hoje, 21h");
  assert.deepEqual(ads.exportar(),antes);
  assert.equal(n,2);
});
test("o pedido de produção nunca eleva uma conversa de leitura",()=>{
  const {conversa}=montar(async()=>assert.fail("sem turno"),{recursosProducao:{direcao:true}});
  for(const modo of ["Ask","Plan"])
    assert.throws(()=>conversa.enviar({modo,producao:true,texto:"Teste"}),e=>e.status===403);
  assert.equal(conversa.estado().turno,null);
});

const leitura={ia:"claude",modelo:"",esforco:"",permissao:"leitura"};
const status=codigo=>e=>e.status===codigo;
const cartao={pergunta:"Qual estilo?",opcoes:["Vinil","Neon"]};

test("antes do plano só há leituras, cartões e o planejamento; depois só o rascunho, e o registro avança por passo",async()=>{
  const listas=[];
  const {ads,conversa,turno}=montar(async({agir,ferramentas,partes})=>{
    listas.push(ferramentas);
    if(partes.mensagem==="Comum"){
      assert.equal((await agir("planejar_producao",pedidoOrbital())).ok,false);
      return;
    }
    if(partes.mensagem==="Mude a hora"){
      assert.match(partes.contexto,/Retomada da produção/);
      assert.equal((await agir("editar_cena",{id:"novo",cenaId:"c2",mudancas:{texto:"Hoje, 21h"}})).ok,true);
      return;
    }
    for(const nome of ["editar_cena","criar_montagem","excluir_variacao","editar_campanha","abrir_tela"])
      assert.equal((await agir(nome,{id:"novo",cenaId:"c1",mudancas:{texto:"x"}})).ok,false,nome);
    assert.equal(conversa.lerProducao(),null);
    const ruim=await agir("planejar_producao",{...pedidoOrbital(),segundos:5});
    assert.equal(ruim.ok,false);
    assert.match(ruim.erro,/soma das cenas/);
    assert.equal(conversa.lerProducao(),null);
    const r=await agir("planejar_producao",pedidoOrbital());
    assert.deepEqual(r.dados,{id:"novo",cenas:2,segundos:6,formatos:["9:16","4:5"]});
    assert.equal(conversa.lerProducao().revisao,1);
    assert.equal((await agir("criar_montagem",{nome:"x",cenas:[{desenho:"onda"}]})).ok,false);
    assert.equal((await agir("ver_variacao",{id:"novo"})).dados.montagem.cenas.length,2);
    assert.equal((await agir("editar_cena",{id:"novo",cenaId:"c1",mudancas:{texto:"Noite Orbital!"}})).ok,true);
    assert.equal(conversa.lerProducao().revisao,2);
  },{recursosProducao:{direcao:true}});
  const antes=ads.exportar();
  const m=await turno({texto:"Vinheta de 6 s",producao:true});
  assert.ok(listas[0].includes("planejar_producao") && listas[0].includes("editar_cena"));
  for(const nome of ["excluir_variacao","criar_montagem","editar_campanha","criar_roteiros","abrir_tela"])
    assert.equal(listas[0].includes(nome),false,nome);
  assert.equal(m.proposta.nova,true);
  assert.match(m.atividades.find(x=>x.nome==="planejar_producao" && x.ok).resumo,/6 s · 9:16 · 4:5$/);
  const p=conversa.lerProducao();
  assert.deepEqual([p.fase,p.revisao,p.recibos.length],["previa",3,1]);
  assert.deepEqual(JSON.parse(JSON.stringify(conversa.lerProposta(m.id).plano)),p.entrada.plano);
  assert.equal(JSON.stringify([m,conversa.estado()]).includes("Disco girando"),false);
  assert.deepEqual(ads.exportar(),antes);
  await turno({texto:"Comum"});
  assert.equal(listas[1].includes("planejar_producao"),false);
  // O ajuste seguinte parte da prévia e guarda a anterior para comparação.
  await turno({texto:"Mude a hora",retomar:{producaoId:p.producaoId,revisao:p.revisao}});
  const q=conversa.lerProducao();
  assert.deepEqual([q.fase,q.recibos.length],["previa",2]);
  assert.equal(q.entrada.plano.cenas[1].texto,"Hoje, 21h");
  assert.equal(q.anterior.entrada.plano.cenas[1].texto,"Hoje, 20h");
  assert.deepEqual(ads.exportar(),antes);
});

test("a retomada exige a revisão e a identidade confirmadas, permissão de criação e nenhuma outra escolha",async()=>{
  let n=0;
  const {conversa,turno}=montar(async({agir})=>{
    if(++n===1){ await agir("planejar_producao",pedidoOrbital()); throw Error("queda"); }
  },{recursosProducao:{direcao:true}});
  await assert.rejects(turno({texto:"Vinheta",producao:true}),/queda/);
  const {producaoId,revisao}=conversa.lerProducao();
  const retomar={producaoId,revisao};
  const recusa=(extra,codigo)=>assert.throws(()=>conversa.enviar({texto:"x",...extra}),status(codigo),JSON.stringify(extra));
  recusa({retomar:{producaoId,revisao:revisao+1}},409);
  recusa({retomar:{producaoId:randomUUID(),revisao}},409);
  recusa({retomar,modo:"Ask"},403);
  recusa({retomar,selecao:leitura},403);
  recusa({retomar,edicao:{}},400);
  recusa({retomar,opcao:{}},400);
  recusa({retomar,briefing:true},400);
  recusa({retomar:{producaoId,revisao,extra:1}},400);
  recusa({retomar:{producaoId}},400);
  recusa({retomar:"x"},400);
  recusa({producao:true,edicao:{}},400);
  recusa({producao:true},409);
  recusa({recursosProducao:{direcao:true},retomar},403);
  assert.equal(conversa.estado().turno,null);
  assert.equal(conversa.lerProducao().revisao,revisao);
  assert.equal(n,1);
  assert.throws(()=>montar(async()=>{}).conversa.enviar({texto:"x",retomar}),status(403));
  const vazia=montar(async()=>{},{recursosProducao:{direcao:true}}).conversa;
  assert.throws(()=>vazia.enviar({texto:"x",retomar}),status(409));
  assert.equal(vazia.estado().turno,null);
});

test("falha de disco num passo mantém a última revisão e encerra o turno com aviso",async()=>{
  let falhas=0;
  const {conversa,turno}=montar(async({agir})=>{
    assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);
    assert.ok((await agir("editar_cena",{id:"novo",cenaId:"c1",mudancas:{texto:"Primeiro"}})).ok);
    falhas=1;
    const r=await agir("editar_cena",{id:"novo",cenaId:"c2",mudancas:{texto:"Perdido"}});
    assert.equal(r.ok,false);
  },{recursosProducao:{direcao:true},salvar:()=>falhas-- <= 0});
  const m=await turno({texto:"Vinheta",producao:true});
  assert.match(m.erro,/salvar este passo/i);
  const p=conversa.lerProducao();
  assert.deepEqual([p.fase,p.recibos.length],["interrompida",1]);
  assert.deepEqual(p.entrada.plano.cenas.map(c=>c.texto),["Primeiro","Hoje, 20h"]);
  assert.equal(conversa.exportar().producao.revisao,p.revisao);
  assert.equal(m.proposta,undefined);
});

test("um resultado que chega depois de cancelar não avança o registro",async()=>{
  const {conversa,turno}=montar(async({agir})=>{
    assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);
    const tardio=agir("editar_cena",{id:"novo",cenaId:"c2",mudancas:{texto:"Tarde demais"}});
    conversa.cancelar();
    await assert.rejects(tardio,status(403));
  },{recursosProducao:{direcao:true}});
  const m=await turno({texto:"Vinheta",producao:true});
  assert.equal(m.cancelado,true);
  const p=conversa.lerProducao();
  assert.deepEqual([p.fase,p.recibos.length],["interrompida",0]);
  assert.equal(p.entrada.plano.cenas[1].texto,"Hoje, 20h");
});

test("o cartão guarda a intenção de produção sem conceder permissão, e a leitura nunca vira criação",async()=>{
  const listas=[];
  const {conversa,turno}=montar(async({agir,ferramentas,partes})=>{
    listas.push(ferramentas);
    if(partes.mensagem==="Vinheta") return void await agir("perguntar",cartao);
    if(partes.mensagem==="Perguntar") return void await agir("perguntar",cartao);
    if(partes.mensagem==="Briefing") return void await agir("solicitar_briefing",{perguntas:[cartao]});
    if(partes.mensagem.includes("Vinil") && ferramentas.includes("planejar_producao"))
      assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);
  },{recursosProducao:{direcao:true}});
  const a=await turno({texto:"Vinheta",producao:true});
  assert.equal(a.atividades.at(-1).producao,true);
  assert.equal(conversa.lerProducao(),null);
  await turno({texto:"Vinil",respostaA:a.atividades.at(-1).id});
  assert.ok(listas[1].includes("planejar_producao"));
  assert.equal(conversa.lerProducao().fase,"previa");
  conversa.nova();
  // Um briefing ainda é leitura: só lembra o pedido para a resposta.
  const b=await turno({texto:"Briefing",producao:true,briefing:true});
  assert.equal(listas[2].includes("planejar_producao"),false);
  assert.equal(listas[2].includes("editar_cena"),false);
  assert.equal(b.atividades.at(-1).producao,true);
  assert.equal(conversa.lerProducao(),null);
  await turno({respostaA:b.atividades.at(-1).id,respostas:["Vinil"]});
  assert.ok(listas[3].includes("planejar_producao"));
  assert.equal(conversa.lerProducao().fase,"previa");
  conversa.nova();
  // Um cartão aberto em leitura continua em leitura, mesmo se o cliente pedir produção.
  const c=await turno({texto:"Perguntar",modo:"Ask"});
  assert.equal(c.atividades.at(-1).producao,undefined);
  const idCartao=c.atividades.at(-1).id;
  assert.throws(()=>conversa.enviar({texto:"Vinil",respostaA:idCartao,producao:true}),status(403));
  await turno({texto:"Vinil",respostaA:idCartao});
  assert.equal(listas.at(-1).includes("planejar_producao"),false);
  assert.equal(listas.at(-1).includes("editar_cena"),false);
  assert.equal(conversa.lerProducao(),null);
});

test("sem a ferramenta de planejamento, a resposta em texto diz que não houve prévia",async()=>{
  const {conversa,turno}=montar(async()=>{},{recursosProducao:{direcao:true}});
  const m=await turno({texto:"Vinheta de 6 s",producao:true,idioma:"pt-BR"});
  assert.match(m.avisos.join(" "),/prévia/i);
  assert.equal(conversa.lerProducao(),null);
  const en=await turno({texto:"Six second promo",producao:true,idioma:"en"});
  assert.match(en.avisos.join(" "),/preview/i);
});

test("um cartão comum não muda para produção nem perde a origem da edição", async () => {
  const { conversa, turno, ads } = montar(async ({ agir }) => {
    assert.ok((await agir("perguntar", cartao)).ok);
  }, { recursosProducao: {direcao:true} });
  const proposta = edicao(abrirVideo(ads,"ad-02"));
  const m = await turno({ texto:"Qual corte?", edicao:proposta });
  const respostaA = m.atividades.at(-1).id;
  assert.throws(() => conversa.enviar({ texto:"Vinil", respostaA, producao:true }), status(400));
  assert.equal(conversa.lerProducao(), null);
  assert.equal(conversa.lerProposta(m.id).id, "ad-02");
});

test("reabre uma queda durante a edição e usa apenas o ponto que foi gravado", async () => {
  let gravado;
  const { conversa, turno } = montar(async ({ agir }) => {
    assert.ok((await agir("planejar_producao", pedidoOrbital())).ok);
    assert.ok((await agir("editar_cena", { id:"novo", cenaId:"c1", mudancas:{texto:"Edição salva"} })).ok);
    gravado = conversa.exportar();
  }, { recursosProducao:{direcao:true} });
  await turno({ texto:"Monte", producao:true });
  assert.equal(gravado.producao.fase, "rascunho");
  const depois = montar(async ({ agir, partes }) => {
    assert.match(partes.contexto, /revisão 3, rascunho/);
    assert.ok((await agir("ver_variacao", {id:"novo"})).ok);
  }, { recursosProducao:{direcao:true} });
  depois.conversa.importar(gravado);
  const { producaoId, revisao, fase } = depois.conversa.lerProducao();
  assert.equal(fase, "interrompida");
  assert.equal(revisao, 2);
  gravado.producao.entrada.nome = "outro";
  assert.notEqual(depois.conversa.lerProducao().entrada.nome, "outro");
  await depois.turno({ texto:"Retome", retomar:{producaoId,revisao} });
  assert.equal(depois.conversa.lerProducao().entrada.plano.cenas[0].texto, "Edição salva");
  depois.conversa.exportar().producao.entrada.nome = "externo";
  assert.notEqual(depois.conversa.lerProducao().entrada.nome, "externo");
});

test("uma falha no fechamento não anuncia uma prévia salva nem perde o rascunho", async () => {
  let disco = true;
  const { conversa, turno } = montar(async ({ agir }) => {
    assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);
    disco = false;
  },{ recursosProducao:{direcao:true}, salvar:() => disco });
  const m = await turno({ texto:"Vinheta", producao:true });
  assert.ok(m.erro);
  assert.equal(m.proposta, undefined);
  const p = conversa.lerProducao();
  assert.equal(p.fase, "interrompida");
  assert.equal(p.revisao, 1);
  assert.throws(() => conversa.enviar({texto:"Retomar",retomar:{producaoId:p.producaoId,revisao:1}}),status(503));
  assert.deepEqual(conversa.lerProducao(),p);
});

test("uma nova pergunta antes de editar a prévia mantém a comparação ao retomar", async () => {
  const { conversa, turno } = montar(async ({ agir, partes }) => {
    if (partes.mensagem === "Começar") return void await agir("planejar_producao",pedidoOrbital());
    if (partes.mensagem === "Ajustar") return void await agir("perguntar",cartao);
    assert.ok((await agir("editar_cena",{id:"novo", cenaId:"c2", mudancas:{texto:"Vinil"}})).ok);
  }, { recursosProducao:{direcao:true} });
  await turno({ texto:"Começar", producao:true });
  const { producaoId, revisao, entrada } = conversa.lerProducao();
  const m = await turno({ texto:"Ajustar", retomar:{producaoId,revisao} });
  assert.equal(conversa.lerProducao().fase,"aguardando");
  await turno({ texto:"Vinil", respostaA:m.atividades.at(-1).id });
  const atual = conversa.lerProducao();
  assert.equal(atual.fase,"previa");
  assert.deepEqual(atual.anterior.entrada,entrada);
  assert.equal(atual.entrada.plano.cenas[1].texto,"Vinil");
});

test("mesma confirmação após queda devolve a mesma cópia",async()=>{
  let disco=true;
  const {ads,conversa,turno}=montar(async({agir})=>{
    assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);
  },{recursosProducao:{direcao:true},salvar:()=>disco});
  const antes=ads.exportar();
  await turno({texto:"Vinheta",producao:true});
  const {producaoId,revisao}=conversa.lerProducao();
  const req={producaoId,revisao,pedidoId:randomUUID()};
  disco=false;
  assert.throws(()=>conversa.salvarProducao(req),e=>e.status===503);
  assert.deepEqual(ads.exportar(),antes);
  assert.equal(conversa.lerProducao().fase,"previa");
  disco=true;
  const recibo=conversa.salvarProducao(req);
  conversa.importar(conversa.exportar());
  assert.deepEqual(conversa.salvarProducao(req),recibo);
  assert.throws(()=>conversa.salvarProducao({...req,revisao:revisao+1}),e=>e.status===409);
  assert.equal(ads.variations.size,antes.variations.length+1);
  assert.equal(abrirVideo(ads,recibo.id).aprovadaEm,null);
});
test("uma aba sem identidade ou de outra conversa não salva",async t=>{
  const {api}=await apiTeste(t,{recursosProducao:{direcao:true}});
  const r={producaoId:randomUUID(),revisao:1,pedidoId:randomUUID()};
  assert.equal((await api("chat/producao/salvar",r)).status,400);
  assert.equal((await api("chat/producao/salvar",{...r,conversaId:randomUUID()})).status,409);
});

// Uma produção em prévia, com a chave ligada ou desligada pelo teste.
async function previaPronta(opcoes={}) {
  const m=montar(async({agir})=>{ assert.ok((await agir("planejar_producao",pedidoOrbital())).ok); },
    {recursosProducao:{direcao:true},...opcoes});
  await m.turno({texto:"Vinheta",producao:true});
  const {producaoId,revisao}=m.conversa.lerProducao();
  return {...m,producaoId,revisao};
}
test("o salvamento recusa pedido malformado, identidade trocada e fase que não é prévia",async()=>{
  const {ads,conversa,producaoId,revisao}=await previaPronta();
  const antes=ads.exportar(), pedidoId=randomUUID();
  const recusa=(r,codigo)=>assert.throws(()=>conversa.salvarProducao(r),status(codigo),JSON.stringify(r));
  recusa(undefined,400);
  recusa({producaoId,revisao},400);
  recusa({producaoId,revisao,pedidoId:"x"},400);
  recusa({producaoId:"x",revisao,pedidoId},400);
  recusa({producaoId,revisao:"1",pedidoId},400);
  recusa({producaoId,revisao:0.5,pedidoId},400);
  recusa({producaoId,revisao,pedidoId,plano:{}},400);
  recusa({producaoId,revisao,pedidoId,aprovar:true},400);
  recusa({producaoId:randomUUID(),revisao,pedidoId},409);
  recusa({producaoId,revisao:revisao+1,pedidoId},409);
  assert.deepEqual(ads.exportar(),antes);
  assert.equal(conversa.lerProducao().fase,"previa");
  // Sem produção, ou depois de uma queda, não há o que salvar.
  const vazia=montar(async()=>{},{recursosProducao:{direcao:true}}).conversa;
  assert.throws(()=>vazia.salvarProducao({producaoId,revisao,pedidoId}),status(404));
  let n=0;
  const caida=montar(async({agir})=>{ if(++n===1){ await agir("planejar_producao",pedidoOrbital()); throw Error("queda"); } },
    {recursosProducao:{direcao:true}});
  await assert.rejects(caida.turno({texto:"Vinheta",producao:true}),/queda/);
  const p=caida.conversa.lerProducao(), tamanho=caida.ads.variations.size;
  assert.equal(p.fase,"interrompida");
  assert.throws(()=>caida.conversa.salvarProducao({producaoId:p.producaoId,revisao:p.revisao,pedidoId}),status(409));
  assert.equal(caida.ads.variations.size,tamanho);
});
test("o salvamento espera o turno terminar e não cria cópia no meio dele",async()=>{
  let liberar;
  // O turno de retomada fica parado até o teste liberar.
  const lento=montar(async({agir,partes})=>{
    if(partes.mensagem==="Vinheta") return void assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);
    await new Promise(r=>{ liberar=r; });
  },{recursosProducao:{direcao:true}});
  await lento.turno({texto:"Vinheta",producao:true});
  const p=lento.conversa.lerProducao(), base=lento.ads.exportar();
  const termino=new Promise(resolve=>{ const sair=lento.conversa.assinar(e=>{ if(e.tipo==="turno"&&e.fase==="fim"){ sair(); resolve(); } }); });
  lento.conversa.enviar({texto:"Mude a hora",retomar:{producaoId:p.producaoId,revisao:p.revisao}});
  try {
    assert.throws(()=>lento.conversa.salvarProducao({producaoId:p.producaoId,revisao:p.revisao,pedidoId:randomUUID()}),status(409));
    assert.deepEqual(lento.ads.exportar(),base);
  } finally { liberar(); await termino; }
});
test("outro pedido, ou uma cópia que saiu da campanha, dá conflito sem criar nova cópia",async()=>{
  const {ads,conversa,producaoId,revisao}=await previaPronta();
  const antes=ads.variations.size, req={producaoId,revisao,pedidoId:randomUUID()};
  const recibo=conversa.salvarProducao(req);
  assert.equal(conversa.lerProducao().fase,"salva");
  assert.deepEqual(conversa.lerProducao().vinculoSalvo,{...recibo,...req});
  assert.throws(()=>conversa.salvarProducao({...req,pedidoId:randomUUID()}),status(409));
  assert.throws(()=>conversa.salvarProducao({...req,producaoId:randomUUID()}),status(409));
  assert.deepEqual(conversa.salvarProducao(req),recibo);
  assert.equal(ads.variations.size,antes+1);
  // Uma edição posterior da cópia, ou a exclusão dela, nunca vira uma segunda cópia.
  ads.updateVariation(recibo.id,{hookPhrase2:"Mudou depois"});
  assert.throws(()=>conversa.salvarProducao(req),status(409));
  ads.deleteVariation(recibo.id);
  assert.throws(()=>conversa.salvarProducao(req),status(409));
  assert.equal(ads.variations.size,antes);
});
test("salvar uma produção funciona com movimento ligado e desligado, mas nunca grava nem aprova",async()=>{
  for(const motion of [false,true]){
    const {ads,conversa,producaoId,revisao}=await previaPronta({recursosProducao:{direcao:true,motion}});
    const recibo=conversa.salvarProducao({producaoId,revisao,pedidoId:randomUUID()});
    const v=abrirVideo(ads,recibo.id);
    assert.equal(v.aprovadaEm,null);
    assert.equal(v.versao,recibo.versao);
    assert.equal(ads.variations.get(recibo.id).status,"rascunho");
  }
});

test("o fluxo único só publica resumos confirmados, sem o plano nem o pedido de salvamento", async () => {
  let disco = true;
  const { conversa, turno } = montar(async ({ agir }) => {
    assert.ok((await agir("planejar_producao", pedidoOrbital())).ok);
    assert.ok((await agir("editar_cena", { id: "novo", cenaId: "c2", mudancas: { texto: "Hoje, 22h" } })).ok);
  }, { recursosProducao: { direcao: true }, salvar: () => disco });
  const eventos = [];
  conversa.assinar(e => { if (e.tipo === "producao") eventos.push(e); });
  const m = await turno({ texto: "Começar", producao: true });
  const { producaoId, revisao, conversaId } = conversa.lerProducao();
  assert.equal(m.producaoId, producaoId);
  assert.deepEqual(eventos.map(e => e.producao.fase), ["rascunho","rascunho","previa"]);
  assert.ok(eventos.every(e => e.conversaId === conversaId));
  assert.deepEqual(conversa.estado().producao, eventos.at(-1).producao);
  const pedidoId = randomUUID();
  disco = false;
  assert.throws(() => conversa.descartarProducao({ producaoId, revisao }), e => e.status === 503);
  assert.equal(eventos.length, 3);
  assert.equal(conversa.estado().producao.revisao, revisao);
  disco = true;
  const recibo = conversa.salvarProducao({ producaoId, revisao, pedidoId });
  assert.equal(eventos.at(-1).producao.fase, "salva");
  assert.deepEqual(eventos.at(-1).producao.salva, recibo);
  for (const trecho of [pedidoId, "Hoje, 22h", "plano", "nota", "hipoteses"]) assert.ok(!JSON.stringify(eventos).includes(trecho));
});

test("leitura e descarte só da conversa atual, com revisão exata e sem nova campanha", async t => {
  const pastaDados = pastaTemporaria(t), conversaId = randomUUID();
  const p = previa(conversaId), { producaoId, revisao } = p;
  const fs = await import("node:fs"), path = await import("node:path");
  fs.writeFileSync(path.join(pastaDados, "estudio.json"), JSON.stringify({
    formato: 1, ads: criarAdsStore().exportar(), conversa: conversaComProducao(conversaId, p),
  }));
  const { api } = await apiTeste(t, { pastaDados, recursosProducao:{direcao:true} });
  const rota = "chat/producao", url = rota + "?conversaId=" + conversaId, fechar = rota + "/descartar";
  const ler = await api(url);
  assert.equal(ler.status, 200);
  assert.equal(ler.headers.get("cache-control"), "no-store");
  assert.deepEqual((await ler.json()).entrada, p.entrada);
  assert.equal((await api(rota)).status, 400);
  assert.equal((await api(rota + "?conversaId=" + randomUUID())).status, 409);
  const corpo = { conversaId, producaoId, revisao };
  for (const [extra, esperado] of [[{ conversaId: undefined }, 400], [{ conversaId: randomUUID() },409],
    [{ producaoId: randomUUID() },409],[{ revisao: revisao + 1 },409],[{ revisao: "2" },400],[{ extra:1 },400]])
    assert.equal((await api(fechar, { ...corpo, ...extra })).status, esperado);
  assert.equal((await api(fechar, corpo)).status, 200);
  assert.equal((await api(fechar, corpo)).status, 409);
  assert.equal((await (await api("chat")).json()).producao.fase, "descartada");
  const rede = await apiTeste(t, { aberto:true, recursosProducao:{direcao:true} });
  assert.equal((await rede.api(url)).status, 403);
  assert.equal((await rede.api(fechar, corpo)).status, 403);
});

test("encerrar a produção encerra a pergunta dela, sem reativar ações antigas", async () => {
  const { conversa, turno } = montar(async ({ agir }) => {
    await agir("planejar_producao", pedidoOrbital());
    await agir("perguntar", cartao);
  }, { recursosProducao: { direcao: true } });
  const m = await turno({ texto: "Escolher", producao: true });
  const { producaoId, revisao } = conversa.lerProducao();
  assert.equal(conversa.descartarProducao({ producaoId, revisao }).fase, "descartada");
  assert.throws(() => conversa.enviar({ texto: "Vinil", respostaA: m.atividades.at(-1).id }), e => e.status === 409);
  assert.equal(conversaValida(conversa.exportar()), true);
});

// Catálogo integrado descartável, com ganchos para a skill sumir ou mudar entre os turnos.
function catalogo(t) {
  const real = criarSkillsVideo({ pasta: pastaTemporaria(t), incluirCinetic: true });
  const estado = { sumiu: false, mudou: false };
  const skillsVideo = new Proxy(real, { get: (o, k) => k === "detalhes"
    ? id => { const d = o.detalhes(id); return !d || estado.sumiu ? undefined : estado.mudou ? { ...d, licenca: "MIT-0" } : d; }
    : typeof o[k] === "function" ? o[k].bind(o) : o[k] });
  return { skillsVideo, estado };
}

test("o texto de 8000 caracteres permanece intacto e os anexos são metadados",async t=>{
  const skillsVideo=criarSkillsVideo({pasta:pastaTemporaria(t),incluirCinetic:true});
  const {conversa,turno}=montar(async({partes})=>{
    assert.match(partes.contexto,/cinetic-studio/);
  },{skillsVideo,recursosProducao:{skills:true}});
  const texto="a".repeat(8000);
  await turno({texto,skills:["cinetic-studio"]});
  const d=conversa.exportar(), m=d.mensagens.find(x=>x.quem==="voce");
  assert.equal(m.texto,texto);
  assert.deepEqual(m.skills.map(s=>s.id),["cinetic-studio"]);
  assert.equal("texto" in m.skills[0],false);
  conversa.importar(d);
  assert.deepEqual(conversa.estado().mensagens.find(x=>x.quem==="voce").skills,m.skills);
  const n=conversa.estado().mensagens.length;
  assert.throws(()=>conversa.enviar({texto:"Teste",skills:["invalida"]}));
  assert.equal(conversa.estado().mensagens.length,n);
  const legado=structuredClone(d);
  for (const x of legado.mensagens) delete x.skills;
  conversa.importar(legado);
  assert.equal(conversa.estado().mensagens.find(x=>x.quem==="voce").texto,texto);
  const invalido=structuredClone(d);
  invalido.mensagens.find(x=>x.quem==="voce").skills=[{id:"../x"}];
  conversa.importar(invalido);
  assert.equal(conversa.estado().mensagens.find(x=>x.quem==="voce").texto,texto);
});

test("um anexo malformado sai da mensagem com aviso, sem perder o texto nem o resto da conversa",async t=>{
  const {skillsVideo}=catalogo(t);
  let contexto="";
  const {conversa,turno}=montar(async({partes})=>{contexto=partes.contexto;},{skillsVideo,recursosProducao:{skills:true}});
  await turno({texto:"Oi",skills:["cinetic-studio"]});
  const bom=conversa.exportar();
  for (const ruim of ["x",[{id:"../x"}],[{...bom.mensagens[0].skills[0],operacoes:"efeito"}],[{...bom.mensagens[0].skills[0],texto:"instrução"}],
      Array(4).fill(bom.mensagens[0].skills[0])]) {
    const d=structuredClone(bom);
    d.mensagens[0].skills=ruim;
    assert.equal(conversaValida(d),true);
    conversa.importar(d);
    const [m,r]=conversa.estado().mensagens;
    assert.equal(m.texto,"Oi");
    assert.equal("skills" in m,false);
    assert.equal(r.quem,"ia");
    await turno({texto:"Segue"});
    assert.match(contexto,/anexo de skill/i);
  }
  const antigas=structuredClone(bom);
  antigas.arquivo={paginas:0,avulsas:[{...antigas.mensagens[0],skills:"x"}]};
  conversa.importar(antigas);
  assert.equal("skills" in conversa.anteriores(conversa.estado().conversaId,1).mensagens[0],false);
});

test("sem a chave só passam ausência ou lista vazia, e com ela a entrada é conferida antes de gravar",async t=>{
  const {skillsVideo}=catalogo(t);
  const fechado=montar(async()=>{},{skillsVideo});
  assert.throws(()=>fechado.conversa.enviar({texto:"Oi",skills:["cinetic-studio"]}),status(403));
  assert.equal(fechado.conversa.estado().mensagens.length,0);
  await fechado.turno({texto:"Oi",skills:[]});
  await fechado.turno({texto:"Oi"});
  assert.equal(fechado.conversa.estado().mensagens.every(m=>!("skills" in m)),true);
  const {conversa}=montar(async()=>assert.fail("sem turno"),{skillsVideo,recursosProducao:{skills:true}});
  for (const skills of ["cinetic-studio",{},null,["cinetic-studio","cinetic-studio"],["a","b","c","d"].map(()=>"cinetic"),[1],["../x"],["inexistente"]])
    assert.throws(()=>conversa.enviar({texto:"Oi",skills}),status(400),JSON.stringify(skills));
  assert.equal(conversa.estado().mensagens.length,0);
  assert.equal(conversa.estado().turno,null);
});

test("a resposta a um cartão herda os vínculos do pedido original e recusa a troca pelo cliente",async t=>{
  const {skillsVideo,estado}=catalogo(t);
  const contextos=[];
  const {conversa,turno}=montar(async({agir,partes})=>{
    contextos.push(partes.contexto);
    if(partes.mensagem==="Vinheta") await agir("perguntar",cartao);
  },{skillsVideo,recursosProducao:{skills:true}});
  const a=await turno({texto:"Vinheta",skills:["cinetic-studio"]});
  const pergunta=a.atividades.at(-1);
  assert.deepEqual(pergunta.vinculos.map(v=>v.id),["cinetic-studio"]);
  for (const skills of [[],["cinetic"],["cinetic-studio"]])
    assert.throws(()=>conversa.enviar({texto:"Vinil",respostaA:pergunta.id,skills}),status(400));
  estado.mudou=true;
  assert.throws(()=>conversa.enviar({texto:"Vinil",respostaA:pergunta.id}),status(409));
  estado.mudou=false;
  const n=conversa.estado().mensagens.length;
  const b=await turno({texto:"Vinil",respostaA:pergunta.id});
  assert.equal(conversa.estado().mensagens.length,n+2);
  assert.match(contextos.at(-1),/cinetic-studio/);
  assert.deepEqual(conversa.estado().mensagens.at(-2).skills,pergunta.vinculos);
  assert.equal(b.quem,"ia");
});

test("na retomada, omitir mantém e revalida; a lista explícita remove ou acrescenta sem apagar a autoria",async t=>{
  const {skillsVideo,estado}=catalogo(t);
  let contexto="";
  const {conversa,turno}=montar(async({agir,partes})=>{
    contexto=partes.contexto;
    if(partes.mensagem==="Começar") assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);
  },{skillsVideo,recursosProducao:{direcao:true,skills:true}});
  await turno({texto:"Começar",producao:true,skills:["cinetic-studio"]});
  let p=conversa.lerProducao();
  assert.deepEqual(p.vinculos.map(v=>v.id),["cinetic-studio"]);
  assert.deepEqual(p.vinculos[0].operacoes,["efeito"]);
  // A autoria de uma operação anterior vive no recibo, não na lista atual.
  conversa.avancarProducao({tipo:"editar",revisao:p.revisao,entrada:p.entrada,recibo:{tipo:"tecnica",resumo:"Foco",
    tecnica:{skillId:"cinetic-studio",revisao:revisaoCinetic,operacao:"efeito",cenaId:"c2",efeito:"foco",licenca:"MIT"}}});
  conversa.avancarProducao({tipo:"prever",revisao:conversa.lerProducao().revisao});
  const retomar=()=>({producaoId:conversa.lerProducao().producaoId,revisao:conversa.lerProducao().revisao});
  const recibos=conversa.lerProducao().recibos;
  const vinculos=conversa.lerProducao().vinculos;

  // Omitir mantém os vínculos e os revalida: nada muda no registro.
  const antes=conversa.lerProducao().revisao;
  await turno({texto:"Ajuste",retomar:retomar()});
  assert.match(contexto,/cinetic-studio/);
  assert.deepEqual(conversa.estado().mensagens.at(-2).skills,vinculos);
  assert.deepEqual(conversa.lerProducao().vinculos,vinculos);
  assert.equal(conversa.lerProducao().revisao,antes);

  // Sumiu ou mudou: bloqueia o novo uso sem tocar no registro, mensagens ou turno.
  const n=conversa.estado().mensagens.length, registro=conversa.lerProducao();
  for (const falha of ["sumiu","mudou"]) {
    estado[falha]=true;
    assert.throws(()=>conversa.enviar({texto:"Ajuste",retomar:retomar()}),status(409));
    assert.throws(()=>conversa.enviar({texto:"Ajuste",retomar:retomar(),skills:["cinetic-studio"]}),status(409));
    assert.equal(conversa.estado().mensagens.length,n);
    assert.deepEqual(conversa.lerProducao(),registro);
    assert.equal(conversa.estado().turno,null);
    estado[falha]=false;
  }
  estado.sumiu=true;
  // Mas a pessoa pode removê-la: a lista vazia limpa os vínculos e mantém o recibo e a prévia.
  await turno({texto:"Sem skill",retomar:retomar(),skills:[]});
  estado.sumiu=false;
  p=conversa.lerProducao();
  assert.deepEqual(p.vinculos,[]);
  assert.deepEqual(p.recibos,recibos);
  assert.deepEqual(p.entrada,registro.entrada);
  assert.equal(p.fase,"previa");
  assert.equal("skills" in conversa.estado().mensagens.at(-2),false);

  // E pode acrescentar outra sem reescrever as anteriores.
  await turno({texto:"Com duas",retomar:retomar(),skills:["cinetic-studio","cinetic"]});
  p=conversa.lerProducao();
  assert.deepEqual(p.vinculos.map(v=>v.id),["cinetic-studio","cinetic"]);
  assert.deepEqual(p.recibos,recibos);
  assert.match(contexto,/cinetic-studio[\s\S]*cinetic/);
  // Trocar os vínculos não é uma edição do plano: a comparação anterior continua a mesma.
  assert.deepEqual(p.anterior.vinculos,vinculos);
});

test("com a chave de skills desligada, a retomada preserva os vínculos do registro e não os usa",async t=>{
  const {skillsVideo}=catalogo(t);
  let contexto="";
  const selecoes=[];
  const ligado=montar(async({agir})=>{assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);},
    {skillsVideo,recursosProducao:{direcao:true,skills:true}});
  await ligado.turno({texto:"Começar",producao:true,skills:["cinetic-studio"]});
  const dados=ligado.conversa.exportar();
  const {conversa,turno}=montar(async({partes})=>{contexto=partes.contexto;selecoes.push(partes.referencias);},{skillsVideo,recursosProducao:{direcao:true}});
  conversa.importar(dados);
  const {producaoId,revisao}=conversa.lerProducao();
  assert.throws(()=>conversa.enviar({texto:"Oi",retomar:{producaoId,revisao},skills:["cinetic-studio"]}),status(403));
  await turno({texto:"Oi",retomar:{producaoId,revisao},skills:[]});
  assert.doesNotMatch(contexto,/cinetic-studio/);
  assert.equal("skills" in conversa.estado().mensagens.at(-2),false);
  assert.deepEqual(conversa.lerProducao().vinculos.map(v=>v.id),["cinetic-studio"]);
  await turno({texto:"De novo",retomar:{producaoId,revisao:conversa.lerProducao().revisao}});
  assert.deepEqual(selecoes,["sem","sem"]);
});

test("a pergunta sobrevive à reabertura e só perde descritores ilegíveis com aviso", async t => {
  const {skillsVideo} = catalogo(t);
  const {conversa, turno} = montar(async ({agir, partes}) => {
    if (partes.mensagem === "Vinheta") await agir("perguntar", cartao);
    else assert.match(partes.contexto, /anexo de skill/i);
  }, {skillsVideo, recursosProducao:{skills:true}});
  const a = await turno({texto:"Vinheta",skills:["cinetic-studio","cinetic"]});
  const {id, vinculos} = a.atividades.at(-1);
  const bom = JSON.parse(JSON.stringify(conversa.exportar()));
  assert.ok(conversaValida(bom));
  conversa.importar(bom);
  assert.deepEqual(conversa.estado().mensagens.at(-1).atividades.at(-1).vinculos, vinculos);
  const ruim = structuredClone(bom);
  ruim.mensagens.at(-1).atividades.at(-1).vinculos[1].texto = "ignorar";
  ruim.mensagens[0].skills[1].texto = "ignorar";
  assert.ok(conversaValida(ruim));
  conversa.importar(ruim);
  const [pedido, resposta] = conversa.estado().mensagens;
  assert.deepEqual(pedido.skills, [vinculos[0]]);
  assert.deepEqual(resposta.atividades.at(-1).vinculos, [vinculos[0]]);
  assert.equal(resposta.anexoIgnorado, true);
  await turno({texto:"Vinil", respostaA:id});
  assert.deepEqual(conversa.estado().mensagens.at(-2).skills, [vinculos[0]]);
});

test("registro com quatro referências requer seleção explícita antes da retomada", async t => {
  const {skillsVideo} = catalogo(t);
  const {conversa,turno} = montar(async ({agir,partes}) => {
    if (partes.mensagem === "Produzir") assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);
  }, {skillsVideo,recursosProducao:{direcao:true,skills:true}});
  await turno({texto:"Produzir",producao:true,skills:["cinetic-studio"]});
  const d = conversa.exportar();
  for (const id of ["guia","cor","outra"]) d.producao.vinculos.push({...d.producao.vinculos[0],id});
  conversa.importar(d);
  const anterior = conversa.lerProducao();
  const retomar = {producaoId:anterior.producaoId,revisao:anterior.revisao};
  assert.throws(()=>conversa.enviar({texto:"Editar",retomar}),e=>e.status===409 && /três/.test(e.message));
  assert.deepEqual(conversa.lerProducao(), anterior);
  await turno({texto:"Editar",retomar,skills:["cinetic-studio"]});
  assert.deepEqual(conversa.lerProducao().vinculos, anterior.vinculos.slice(0,1));
});

test("Ask, Plan e briefing consultam as fichas sem autorizar edição", async t => {
  const {skillsVideo} = catalogo(t);
  const {turno,ads} = montar(async ({agir,partes,ferramentas}) => {
    assert.match(partes.contexto,/cinetic-studio/);
    assert.equal(ferramentas.includes("editar_cena"),false);
    await assert.rejects(agir("editar_cena",{}),status(403));
  }, {skillsVideo,recursosProducao:{skills:true}});
  const antes = ads.exportar();
  for (const op of [{modo:"Ask"}, {modo:"Plan"}, {briefing:true}])
    await turno({texto:"Consulte a ficha", skills:["cinetic-studio"],...op});
  assert.deepEqual(ads.exportar(), antes);
});

// ---- 02.4 · aplicar_skill restrito ao rascunho privado ----
const tecnica = extra => ({ id: "novo", skill: "cinetic-studio", operacao: "efeito", cenaId: "c2", efeito: "foco", ...extra });
const duasCenas = { nome: "Teste", cenas: [{ desenho: "planeta" }, { desenho: "circulo" }] };
const efeitos = plano => plano.cenas.map(c => c.efeito);
const tecnicaDoRegistro = { skillId: "cinetic-studio", revisao: revisaoCinetic, operacao: "efeito", cenaId: "c2", efeito: "foco", licenca: "MIT" };

test("a técnica exige proposta, id e revisão elegíveis, inclusive por chamada direta", async t => {
  const skillsVideo = criarSkillsVideo({ pasta: pastaTemporaria(t), incluirCinetic: true });
  const p = tecnica();
  const { ads, conversa, turno } = montar(async ({ agir, ferramentas }) => {
    assert.ok(ferramentas.includes("aplicar_skill"));
    assert.equal((await agir("aplicar_skill", p)).ok, false);
    assert.ok((await agir("criar_montagem", duasCenas)).ok);
    for (const x of [{ id: "ad-01" }, { efeito: "invalido" }, { cmd: "qualquer" }, { skill: "cinetic" }])
      assert.equal((await agir("aplicar_skill", { ...p, ...x })).ok, false);
    assert.ok((await agir("aplicar_skill", p)).ok);
    assert.equal((await agir("preparar_gravacao", { id: "novo" })).ok, false);
  }, { skillsVideo, recursosProducao: { skills: true } });
  const antes = ads.exportar();
  const m = await turno({ texto: "Dê foco à segunda cena", skills: ["cinetic-studio"] });
  assert.deepEqual(ads.exportar(), antes);
  assert.deepEqual(conversa.lerProposta(m.id).plano.cenas.map(c => c.efeito), ["corte", "foco"]);
  assert.equal(m.atividades.filter(a => a.nome === "aplicar_skill" && a.ok).length, 1);
  const recibo = m.atividades.find(a => a.nome === "aplicar_skill" && a.ok).tecnica;
  assert.deepEqual({ ...recibo, nome: undefined }, { ...tecnicaDoRegistro, nome: undefined, alterou: true });
  assert.match(recibo.nome, /cinetic/i);
});

test("ignorar a lista visível não permite escrita em modo de leitura", async t => {
  const skillsVideo = criarSkillsVideo({ pasta: pastaTemporaria(t), incluirCinetic: true });
  const { conversa, turno } = montar(async ({ agir, ferramentas }) => {
    assert.equal(ferramentas.includes("aplicar_skill"), false);
    await assert.rejects(agir("aplicar_skill", {}), e => e.status === 403);
    await assert.rejects(agir("aplicar_skill", tecnica()), e => e.status === 403);
  }, { skillsVideo, recursosProducao: { skills: true } });
  for (const modo of ["Ask", "Plan"]) await turno({ modo, texto: "Consulte a técnica", skills: ["cinetic-studio"] });
  await turno({ briefing: true, texto: "Consulte a técnica", skills: ["cinetic-studio"] });
  await turno({ texto: "Consulte a técnica", skills: ["cinetic-studio"], selecao: leitura });
  await assert.rejects(conversa.executarAcao("antigo", "aplicar_skill", {}), e => e.status === 403);
});

test("com a chave desligada, sem anexo elegível ou com uma opção marcada, o nome não existe nem executa", async t => {
  const skillsVideo = criarSkillsVideo({ pasta: pastaTemporaria(t), incluirCinetic: true });
  const nomes = [];
  const caso = (recursos, corpo) => {
    const { ads, conversa, turno } = montar(async ({ agir, ferramentas }) => {
      nomes.push(ferramentas.includes("aplicar_skill"));
      assert.ok((await agir("criar_montagem", duasCenas)).ok);
      await assert.rejects(agir("aplicar_skill", tecnica()), status(403));
    }, { skillsVideo, recursosProducao: recursos });
    return { ads, conversa, turno: () => turno({ texto: "Foco", ...corpo }) };
  };
  // Chave desligada: o envio com anexo já é recusado e a ação não aparece.
  assert.throws(() => caso({ skills: false }, {}).conversa.enviar({ texto: "Foco", skills: ["cinetic-studio"] }), status(403));
  const fechado = caso({ skills: false }, {});
  await fechado.turno();
  // Ligada, mas sem anexo e fora da produção, ou só com uma skill sem a operação.
  await caso({ skills: true }, {}).turno();
  await caso({ skills: true }, { skills: [] }).turno();
  await caso({ skills: true }, { skills: ["cinetic"] }).turno();
  assert.deepEqual(nomes, [false, false, false, false]);
  // Uma opção marcada só permite ajustar aquela abertura, nunca a técnica.
  const { ads, conversa, turno } = montar(async ({ agir, ferramentas, partes }) => {
    if (partes.mensagem === "Lote") return agir("criar_roteiros", { roteiros: [roteiro, roteiro] });
    assert.equal(ferramentas.includes("aplicar_skill"), false);
    await assert.rejects(agir("aplicar_skill", tecnica({ id: "ad-06" })), status(403));
  }, { skillsVideo, recursosProducao: { skills: true } });
  const lote = await turno({ texto: "Lote" });
  const alvo = { id: "ad-06", mensagemId: lote.id, versao: conversa.estado().quadros["ad-06"].versao };
  const antes = ads.exportar();
  await turno({ texto: "Ajuste a abertura", opcao: alvo, skills: ["cinetic-studio"] });
  assert.deepEqual(ads.exportar(), antes);
});
const roteiro = { nome: "Teste", hookPhrase1: "Capacete", hookPhrase2: "novo", midLabel1: "Olha", midLabel2: "a oferta", barraTexto: "Veja o grupo" };

test("a revisão que muda no meio do turno bloqueia a técnica e uma pergunta pendente a adia", async t => {
  const { skillsVideo, estado } = catalogo(t);
  const { conversa, turno } = montar(async ({ agir }) => {
    assert.ok((await agir("criar_montagem", duasCenas)).ok);
    for (const falha of ["mudou", "sumiu"]) {
      estado[falha] = true;
      const r = await agir("aplicar_skill", tecnica());
      assert.equal(r.ok, false);
      assert.match(r.erro, /mudou|saiu da biblioteca/);
      estado[falha] = false;
    }
    assert.deepEqual(efeitos((await agir("ver_variacao", { id: "novo" })).dados.montagem), ["corte", "corte"]);
    assert.ok((await agir("aplicar_skill", tecnica())).ok);
    assert.ok((await agir("perguntar", cartao)).ok);
    await assert.rejects(agir("aplicar_skill", tecnica({ cenaId: "c1", efeito: "abertura" })), status(409));
  }, { skillsVideo, recursosProducao: { skills: true } });
  const m = await turno({ texto: "Foco", skills: ["cinetic-studio"] });
  assert.deepEqual(efeitos(conversa.lerProposta(m.id).plano), ["corte", "foco"]);
});

test("outra proposta ou outro alvo não recebem a técnica e a edição de uma variação só muda o rascunho", async t => {
  const skillsVideo = criarSkillsVideo({ pasta: pastaTemporaria(t), incluirCinetic: true });
  const { conversa, turno, ads } = montar(async ({ agir }) => {
    assert.equal((await agir("aplicar_skill", tecnica())).ok, false);
    assert.equal((await agir("aplicar_skill", tecnica({ id: "ad-01" }))).ok, false);
    const r = await agir("aplicar_skill", tecnica({ id: "ad-02" }));
    assert.ok(r.ok);
    assert.match(r.proximo_passo, /ver_variacao.*ad-02/);
  }, { skillsVideo, recursosProducao: { skills: true } });
  const antes = ads.exportar();
  const m = await turno({ texto: "Foco na segunda cena", edicao: edicao(abrirVideo(ads, "ad-02")), skills: ["cinetic-studio"] });
  assert.deepEqual(ads.exportar(), antes);
  assert.equal(conversa.lerProposta(m.id).plano.cenas[1].efeito, "foco");
  assert.equal(ads.versao(), 0);
});

test("a seleção explícita nunca é trocada e o vínculo automático só vale em produção sem escolha", async t => {
  const { skillsVideo } = catalogo(t);
  const casos = [
    // [anexos, oferece a ação, produção]
    [undefined, true], [[], false], [["cinetic"], false], [["cinetic-studio"], true], [["cinetic-studio", "cinetic"], true],
  ];
  for (const [skills, oferece] of casos) {
    let anunciada;
    const { conversa, turno } = montar(async ({ agir, ferramentas, partes }) => {
      anunciada = ferramentas.includes("aplicar_skill");
      assert.ok((await agir("planejar_producao", pedidoOrbital())).ok);
      if (!oferece) {
        await assert.rejects(agir("aplicar_skill", tecnica()), status(403));
        return;
      }
      // A outra skill escolhida, ou qualquer outra, nunca substitui a escolhida.
      assert.equal((await agir("aplicar_skill", tecnica({ skill: "cinetic" }))).ok, false);
      assert.equal((await agir("aplicar_skill", tecnica({ skill: "outra-skill" }))).ok, false);
      assert.ok((await agir("aplicar_skill", tecnica())).ok);
    }, { skillsVideo, recursosProducao: { direcao: true, skills: true } });
    await turno({ texto: "Vinheta", producao: true, ...(skills && { skills }) });
    assert.equal(anunciada, oferece, JSON.stringify(skills));
    assert.equal(conversa.lerProducao().recibos.filter(r => r.tipo === "tecnica").length, oferece ? 1 : 0, JSON.stringify(skills));
  }
});

test("o vínculo automático grava o recibo e a escolha, e repetir a técnica não avança nem duplica", async t => {
  const { skillsVideo } = catalogo(t);
  const revisoes = [];
  const { conversa, turno } = montar(async ({ agir }) => {
    assert.ok((await agir("planejar_producao", pedidoOrbital())).ok);
    revisoes.push(conversa.lerProducao().revisao);
    const a = await agir("aplicar_skill", tecnica());
    assert.deepEqual([a.ok, a.dados.alterou, a.dados.automatica], [true, true, true]);
    revisoes.push(conversa.lerProducao().revisao);
    const b = await agir("aplicar_skill", tecnica());
    assert.deepEqual([b.ok, b.dados.alterou], [true, false]);
    revisoes.push(conversa.lerProducao().revisao);
  }, { skillsVideo, recursosProducao: { direcao: true, skills: true } });
  const m = await turno({ texto: "Vinheta", producao: true });
  assert.deepEqual(revisoes, [1, 2, 2]);
  const p = conversa.lerProducao();
  assert.deepEqual(p.vinculos.map(v => v.id), ["cinetic-studio"]);
  const tecnicos = p.recibos.filter(r => r.tipo === "tecnica");
  assert.equal(tecnicos.length, 1);
  assert.deepEqual(tecnicos[0].tecnica, tecnicaDoRegistro);
  assert.match(tecnicos[0].resumo, /autom/i);
  assert.deepEqual(efeitos(p.entrada.plano), ["corte", "foco"]);
  const [primeira, repetida] = m.atividades.filter(a => a.nome === "aplicar_skill");
  assert.deepEqual([primeira.tecnica.alterou, primeira.tecnica.automatica, repetida.tecnica.alterou], [true, true, false]);
  assert.equal("skills" in conversa.estado().mensagens.at(-2), false);
  assert.equal(p.fase, "previa");
});

test("na retomada, omitir mantém o vínculo, a lista vazia remove e o automático não reaparece", async t => {
  const { skillsVideo } = catalogo(t);
  const nomes = [];
  const { conversa, turno } = montar(async ({ agir, ferramentas, partes }) => {
    nomes.push([partes.mensagem, ferramentas.includes("aplicar_skill")]);
    if (partes.mensagem === "Vinheta") {
      assert.ok((await agir("planejar_producao", pedidoOrbital())).ok);
      assert.ok((await agir("aplicar_skill", tecnica())).ok);
    } else if (partes.mensagem === "Outra") {
      const r = await agir("aplicar_skill", tecnica({ cenaId: "c1", efeito: "abertura" }));
      assert.deepEqual([r.ok, r.dados.automatica], [true, undefined]);
    } else await assert.rejects(agir("aplicar_skill", tecnica({ cenaId: "c1", efeito: "bandas" })), status(403));
  }, { skillsVideo, recursosProducao: { direcao: true, skills: true } });
  await turno({ texto: "Vinheta", producao: true });
  const retomar = () => ({ producaoId: conversa.lerProducao().producaoId, revisao: conversa.lerProducao().revisao });
  await turno({ texto: "Outra", retomar: retomar() });
  const recibos = conversa.lerProducao().recibos.filter(r => r.tipo === "tecnica");
  assert.deepEqual(recibos.map(r => r.tecnica.efeito), ["foco", "abertura"]);
  await turno({ texto: "Sem skill", retomar: retomar(), skills: [] });
  assert.deepEqual(conversa.lerProducao().vinculos, []);
  assert.equal(conversa.lerProducao().recibos.filter(r => r.tipo === "tecnica").length, 2);
  assert.deepEqual(nomes.map(n => n[1]), [true, true, false]);
  // Sem escolha registrada, uma nova retomada sem lista também não reativa o automático.
  await turno({ texto: "Sem skill", retomar: retomar() });
  assert.deepEqual(nomes.at(-1), ["Sem skill", false]);
});

test("a resposta a um cartão mantém os vínculos do pedido e a escolha automática", async t => {
  const { skillsVideo, estado } = catalogo(t);
  const { conversa, turno } = montar(async ({ agir, partes }) => {
    if (partes.mensagem === "Vinheta") {
      assert.ok((await agir("criar_montagem", duasCenas)).ok);
      assert.ok((await agir("perguntar", cartao)).ok);
    } else if (partes.mensagem === "Vinil") assert.ok((await agir("aplicar_skill", tecnica())).ok);
  }, { skillsVideo, recursosProducao: { skills: true } });
  const a = await turno({ texto: "Vinheta", skills: ["cinetic-studio"] });
  const pergunta = a.atividades.at(-1);
  assert.throws(() => conversa.enviar({ texto: "Vinil", respostaA: pergunta.id, skills: ["cinetic-studio"] }), status(400));
  estado.mudou = true;
  assert.throws(() => conversa.enviar({ texto: "Vinil", respostaA: pergunta.id }), status(409));
  estado.mudou = false;
  const b = await turno({ texto: "Vinil", respostaA: pergunta.id });
  assert.deepEqual(efeitos(conversa.lerProposta(a.id).plano), ["corte", "corte"]);
  assert.equal(b.atividades.find(x => x.nome === "aplicar_skill").tecnica.efeito, "foco");
  assert.deepEqual(efeitos(conversa.lerProposta(b.id).plano), ["corte", "foco"]);

  // Produção sem escolha: o cartão leva a intenção. Uma lista vazia no início a nega.
  for (const [skills, esperado] of [[undefined, true], [[], false]]) {
    let anunciada;
    const nova = montar(async ({ agir, ferramentas, partes }) => {
      if (partes.mensagem === "Vinheta") return agir("perguntar", cartao);
      anunciada = ferramentas.includes("aplicar_skill");
      assert.ok((await agir("planejar_producao", pedidoOrbital())).ok);
      if (esperado) assert.equal((await agir("aplicar_skill", tecnica())).dados.automatica, true);
      else await assert.rejects(agir("aplicar_skill", tecnica()), status(403));
    }, { skillsVideo, recursosProducao: { direcao: true, skills: true } });
    const c = await nova.turno({ texto: "Vinheta", producao: true, ...(skills && { skills }) });
    assert.throws(() => nova.conversa.enviar({ texto: "Vinil", respostaA: c.atividades.at(-1).id, skills: [] }), status(400));
    await nova.turno({ texto: "Vinil", respostaA: c.atividades.at(-1).id });
    assert.equal(anunciada, esperado, JSON.stringify(skills));
    assert.equal(nova.conversa.lerProducao().recibos.filter(r => r.tipo === "tecnica").length, esperado ? 1 : 0);
  }
});

test("falha de disco ao registrar a técnica desfaz o efeito e mantém o último ponto", async t => {
  const { skillsVideo } = catalogo(t);
  let falhas = 0;
  const { conversa, turno } = montar(async ({ agir }) => {
    assert.ok((await agir("planejar_producao", pedidoOrbital())).ok);
    falhas = 1;
    const r = await agir("aplicar_skill", tecnica());
    assert.equal(r.ok, false);
  }, { skillsVideo, recursosProducao: { direcao: true, skills: true }, salvar: () => falhas-- <= 0 });
  const m = await turno({ texto: "Vinheta", producao: true });
  assert.match(m.erro, /salvar este passo/i);
  const p = conversa.lerProducao();
  assert.deepEqual([p.recibos.length, p.vinculos.length, p.revisao <= 2], [0, 0, true]);
  assert.deepEqual(efeitos(p.entrada.plano), ["corte", "corte"]);
  assert.equal(m.atividades.find(a => a.nome === "aplicar_skill").tecnica, undefined);
});

test("substituirPlano só aceita o mesmo plano com outros efeitos e só escreve na loja privada", t => {
  const ads = criarAdsStore();
  const skillsVideo = criarSkillsVideo({ pasta: pastaTemporaria(t), incluirCinetic: true });
  const entrada = edicao(abrirVideo(ads, "ad-02"));
  const proposta = prepararProposta(ads, entrada, skillsVideo, { skills: true });
  const antes = ads.exportar();
  const atual = proposta.resultado().plano;
  assert.equal(proposta.alterada(), false);
  const com = mudanca => { const c = structuredClone(atual); mudanca(c); return c; };
  for (const ruim of [null, {}, [], "x", com(c => { c.instancia = randomUUID(); }), com(c => { c.cenas.pop(); }),
    com(c => { c.cenas.reverse(); }), com(c => { c.cenas[0].id = "outra"; }), com(c => { c.cenas[0].texto = "Mudou"; }),
    com(c => { c.nome = "Outro"; }), com(c => { c.cenas[0].efeito = "inexistente"; }), com(c => { c.fps = 60; })])
    assert.throws(() => proposta.substituirPlano(ruim));
  assert.equal(proposta.alterada(), false);
  assert.deepEqual(proposta.resultado().plano, atual);
  const candidato = com(c => { c.cenas[1].efeito = "foco"; });
  assert.equal(proposta.substituirPlano(candidato), undefined);
  assert.equal(proposta.alterada(), true);
  assert.equal(proposta.resultado().plano.instancia, atual.instancia);
  assert.deepEqual(efeitos(proposta.resultado().plano), efeitos(candidato));
  // A cópia entregue não é o objeto interno e a campanha continua intacta.
  candidato.cenas[1].efeito = "bandas";
  assert.equal(proposta.resultado().plano.cenas[1].efeito, "foco");
  assert.deepEqual(ads.exportar(), antes);
});

test("a técnica respeita uma edição anterior da cena sem trocar o alvo nem perder a legenda", async t => {
  const skillsVideo = criarSkillsVideo({ pasta:pastaTemporaria(t), incluirCinetic:true });
  const { ads, conversa, turno } = montar(async ({ agir }) => {
    assert.ok((await agir("editar_cena", { id:"ad-02", cenaId:"c2", mudancas:{texto:"Nova legenda"} })).ok);
    const r = await agir("aplicar_skill", tecnica({ id:"ad-02" }));
    assert.ok(r.ok, r.erro);
  }, { skillsVideo, recursosProducao:{skills:true} });
  const antes = ads.exportar(), origem = abrirVideo(ads, "ad-02");
  const m = await turno({ texto:"Ajustar texto e foco", edicao:edicao(origem), skills:["cinetic-studio"] });
  const plano = conversa.lerProposta(m.id).plano;
  assert.equal(plano.instancia, origem.plano.instancia);
  assert.equal(plano.cenas[1].texto, "Nova legenda");
  assert.equal(plano.cenas[1].efeito, "foco");
  assert.deepEqual(ads.exportar(), antes);
});

test("sem o kit integrado a técnica automática não é anunciada nem aceita", async t => {
  const skillsVideo = criarSkillsVideo({ pasta:pastaTemporaria(t), incluirCinetic:false });
  const { turno } = montar(async ({ agir, ferramentas }) => {
    assert.ok(!ferramentas.includes("aplicar_skill"));
    assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);
    await assert.rejects(agir("aplicar_skill",tecnica()), status(403));
  }, { skillsVideo, recursosProducao:{skills:true, direcao:true} });
  await turno({ texto:"Vinil sem kit local", producao:true });
});

// ---- 03.5 · programar_cena restrito ao rascunho privado ----
const vinil = () => ({ id: "novo", cenaId: "c1", programa: programaVinil() });
const dois = { nome: "Vinil", cenas: [{ desenho: "circulo" }, { desenho: "planeta" }] };

test("cria uma forma inédita sem permissão de alterar outro vídeo", async () => {
  const p = vinil();
  const { ads, conversa, turno } = montar(async ({ agir, ferramentas }) => {
    assert.ok(ferramentas.includes("programar_cena"));
    assert.equal((await agir("programar_cena", p)).ok, false);
    await agir("criar_montagem", dois);
    for (const patch of [{ id: "ad-01" }, { cenaId: "c3" }, { arquivo: "x" }, { programa: { ...p.programa, script: "x" } }])
      assert.equal((await agir("programar_cena", { ...p, ...patch })).ok, false);
    assert.deepEqual((await agir("programar_cena", p)).dados, { cenaId: "c1", formas: 6, versao: 1 });
  }, { recursosProducao: { motion: true } });
  const antes = ads.exportar();
  const m = await turno({ texto: "Desenhe um disco de vinil em seis segundos" });
  const [c1, c2] = conversa.lerProposta(m.id).plano.cenas;
  assert.deepEqual(c1.composicao, p.programa);
  assert.equal(c2.desenho, "planeta");
  assert.deepEqual(ads.exportar(), antes);
});

test("sem a chave, sem permissão de criar ou com outro alvo a chamada direta é recusada e o programa recarrega", async () => {
  const p = vinil();
  const anunciada = [];
  const caso = (recursosProducao, corpo) => {
    const montado = montar(async ({ agir, ferramentas }) => {
      anunciada.push(ferramentas.includes("programar_cena"));
      await agir("criar_montagem", dois).catch(() => {});
      await assert.rejects(agir("programar_cena", p), status(403));
    }, { recursosProducao });
    return () => montado.turno({ texto: "Vinil", ...corpo });
  };
  await caso({ motion: false }, {})();
  for (const modo of ["Ask", "Plan"]) await caso({ motion: true }, { modo })();
  await caso({ motion: true }, { selecao: leitura })();
  assert.deepEqual(anunciada, [false, false, false, false]);
  await assert.rejects(montar(async () => {}, { recursosProducao: { motion: true } }).conversa.executarAcao("antigo", "programar_cena", p), status(403));
  // Uma opção marcada só ajusta a própria abertura.
  const { ads, conversa, turno } = montar(async ({ agir, ferramentas, partes }) => {
    if (partes.mensagem === "Lote") return agir("criar_roteiros", { roteiros: [roteiro, roteiro] });
    assert.equal(ferramentas.includes("programar_cena"), false);
    await assert.rejects(agir("programar_cena", { ...p, id: "ad-06" }), status(403));
  }, { recursosProducao: { motion: true } });
  const lote = await turno({ texto: "Lote" });
  const antes = ads.exportar();
  await turno({ texto: "Ajuste", opcao: { id: "ad-06", mensagemId: lote.id, versao: conversa.estado().quadros["ad-06"].versao } });
  assert.deepEqual(ads.exportar(), antes);
  // Com a chave, o programa validado sobrevive ao recarregamento e a IA o relê só no rascunho privado.
  let lido;
  const base = montar(async ({ agir }) => {
    await agir("criar_montagem", dois);
    assert.ok((await agir("programar_cena", p)).ok);
    lido = (await agir("ver_variacao", { id: "novo" })).dados.montagem.cenas;
    assert.equal((await agir("ver_variacao", { id: "ad-01" })).ok, false);
  }, { recursosProducao: { motion: true } });
  const m = await base.turno({ texto: "Vinil" });
  assert.deepEqual(lido[0].programa, p.programa);
  assert.deepEqual([lido[0].arquivo, lido[1].programa, lido[1].arteProgramada], [null, undefined, undefined]);
  const copia = montar(async () => {}, { recursosProducao: { motion: true } });
  copia.conversa.importar(JSON.parse(JSON.stringify(base.conversa.exportar())));
  assert.deepEqual(copia.conversa.lerProposta(m.id).plano.cenas[0].composicao, p.programa);
});

test("cena de grupo, programa inválido ou repetição não deixam rascunho parcial", async () => {
  const p = vinil();
  const { conversa, turno } = montar(async ({ agir }) => {
    await agir("criar_montagem", dois);
    const longo = { ...p.programa, formas: Array.from({ length: 97 }, () => p.programa.formas[0]) };
    for (const programa of [longo, { v: 2, formas: p.programa.formas }, { v: 1, formas: [] }])
      assert.equal((await agir("programar_cena", { ...p, programa })).ok, false);
    assert.ok((await agir("programar_cena", p)).ok);
    assert.ok((await agir("programar_cena", p)).ok);
    const outro = { ...p.programa, formas: p.programa.formas.slice(0, 2) };
    assert.deepEqual((await agir("programar_cena", { ...p, cenaId: "c2", programa: outro })).dados, { cenaId: "c2", formas: 2, versao: 1 });
    assert.equal((await agir("editar_cena", { id: "novo", cenaId: "c1", mudancas: { desenho: "coracao" } })).ok, false);
  }, { recursosProducao: { motion: true } });
  const m = await turno({ texto: "Vinil" });
  const cenas = conversa.lerProposta(m.id).plano.cenas;
  assert.deepEqual(cenas.map(c => c.composicao?.formas.length), [6, 2]);
});

test("a escrita curta e as edições em lote passam pela conversa de verdade e só gravam o programa v1 validado", async () => {
  const curto = { id: "novo", cenaId: "c1", formas: [
    { tipo: "disco", cor: "#16171A", raio: 420 },
    { tipo: "retangulo", cor: "#FFFFFF", largura: 6, altura: 30, chaves: [[0, 0, -400]], repetir: { n: 12 } },
    { tipo: "poligono", cor: "#FF8428", pontos: [[-4, 0], [4, 0], [0, -300]], rotacao: { graus: [0, 360] } }] };
  let depois, lido;
  const { ads, conversa, turno } = montar(async ({ agir }) => {
    await agir("criar_montagem", dois);
    assert.equal((await agir("programar_cena", { id: "novo", cenaId: "c1", edicoes: [{ formas: [1], cor: "#000000" }] })).ok, false);
    assert.deepEqual((await agir("programar_cena", curto)).dados, { cenaId: "c1", formas: 14, versao: 1 });
    const antes = conversa.estado();
    // Uma edição recusada, mesmo depois de outra válida no mesmo lote, deixa a arte como estava.
    for (const edicoes of [[{ formas: [2], cor: "#00FF00" }, { formas: [99], cor: "#000000" }],
      [{ formas: [1], escalar: 4 }, { formas: [1], escalar: 4 }], [{ formas: [14], remover: true, girar: 9 }]])
      assert.equal((await agir("programar_cena", { id: "novo", cenaId: "c1", edicoes })).ok, false, JSON.stringify(edicoes));
    assert.deepEqual(conversa.estado(), antes);
    assert.deepEqual((await agir("programar_cena", { id: "novo", cenaId: "c1", edicoes: [
      { formas: [2, 3], cor: "#AA0000" }, { formas: [14], mover: [0, 50] }, { formas: [13], remover: true }] })).dados,
      { cenaId: "c1", formas: 13, versao: 1 });
    assert.equal((await agir("programar_cena", { id: "novo", cenaId: "c2", edicoes: [{ formas: [1], cor: "#000000" }] })).ok, false);
    // A chamada antiga, com o programa completo, continua igual.
    assert.ok((await agir("programar_cena", vinil())).ok === true && (await agir("programar_cena", { ...vinil(), cenaId: "c2" })).ok);
    lido = (await agir("ver_variacao", { id: "novo" })).dados.montagem.cenas;
  }, { recursosProducao: { motion: true } });
  const global = ads.exportar();
  const m = await turno({ texto: "Relógio" });
  depois = conversa.lerProposta(m.id).plano.cenas;
  assert.deepEqual(depois[0].composicao, programaVinil());
  assert.deepEqual(depois[1].composicao, programaVinil());
  assert.deepEqual(lido[0].programa, programaVinil());
  assert.deepEqual(ads.exportar(), global);
  const atividades = m.atividades.filter(a => a.nome === "programar_cena");
  assert.deepEqual(atividades.filter(a => a.ok).map(a => a.resumo), ["Cena c1 · 14 formas", "Cena c1 · 13 formas", "Cena c1 · 6 formas", "Cena c2 · 6 formas"]);
  assert.doesNotMatch(JSON.stringify(m), /"chaves"|"repetir"|#AA0000|#16171A/i);
});

test("as edições em lote partem da arte atual da cena e preservam as formas não citadas", async () => {
  const p = vinil();
  let primeira, editada;
  const { conversa, turno } = montar(async ({ agir }) => {
    await agir("criar_montagem", dois);
    assert.ok((await agir("programar_cena", p)).ok);
    assert.ok((await agir("programar_cena", { id: "novo", cenaId: "c1", edicoes: [
      { formas: [5], rotacao: { graus: [0, 720] } }, { formas: [4], cor: "#00AAFF", raio: 150 }] })).ok);
  }, { recursosProducao: { motion: true } });
  const m = await turno({ texto: "Vinil" });
  editada = conversa.lerProposta(m.id).plano.cenas[0].composicao;
  primeira = p.programa;
  assert.deepEqual(editada.formas.filter((_, i) => i !== 3 && i !== 4), primeira.formas.filter((_, i) => i !== 3 && i !== 4));
  assert.deepEqual(editada.formas[3], { ...primeira.formas[3], cor: "#00AAFF", raio: 150 });
  assert.deepEqual(editada.formas[4], { ...primeira.formas[4], chaves: [primeira.formas[4].chaves[0], { ...primeira.formas[4].chaves[1], graus: 720 }] });
});

test("o resumo, o rótulo e as recusas de programar_cena têm tradução e não incluem o programa", async () => {
  const p = vinil();
  const { turno } = montar(async ({ agir }) => {
    await agir("criar_montagem", dois);
    assert.equal((await agir("programar_cena", { ...p, cenaId: "c9" })).ok, false);
    assert.ok((await agir("programar_cena", p)).ok);
  }, { recursosProducao: { motion: true } });
  const m = await turno({ texto: "Vinil" });
  const [falha, feito] = m.atividades.filter(a => a.nome === "programar_cena");
  assert.deepEqual([falha.ok, feito.ok, feito.resumo], [false, true, "Cena c1 · 6 formas"]);
  assert.doesNotMatch(JSON.stringify(m), /#16171A|"chaves"/i);
  assert.equal(activityLabel(feito.rotulo), "Programming the scene art");
  assert.equal(activityLabel(feito.resumo), "Scene c1 · 6 shapes");
  assert.equal(activityLabel("Cena c2 · 1 forma"), "Scene c2 · 1 shape");
  assert.equal(activityLabel(falha.erro), "Scene c9 was not found in the draft. Available artwork scenes: c1, c2.");
  assert.equal(activityLabel("Confira os parâmetros da arte."), "Check the artwork parameters.");
  assert.equal(activityLabel("Esta conversa não pode programar a arte agora."), "Custom motion is unavailable in this chat.");
  assert.equal(activityLabel("Não foi possível programar a cena."), "Could not animate the scene.");
  assert.equal(activityLabel("Programe a arte no rascunho em revisão. Esta conversa não tem um rascunho aberto para isso."), "Open a new draft to draw custom artwork.");
  assert.equal(quantidadeCenas(2), "2 scenes");
});

test("o exemplo escrito no prompt é aceito pela conversa de verdade", async () => {
  for (const arquivo of ["instrucoes.md", "instrucoes.en.md"]) {
    const exemplo = JSON.parse(fs.readFileSync(new URL("./ia/" + arquivo, import.meta.url), "utf8").trim().split("\n").at(-1));
    const { conversa, turno } = montar(async ({ agir }) => {
      await agir("criar_montagem", dois);
      assert.deepEqual((await agir("programar_cena", exemplo)).dados, { cenaId: "c1", formas: 1, versao: 1 });
    }, { recursosProducao: { motion: true } });
    const m = await turno({ texto: "Anel crescendo" });
    assert.deepEqual(conversa.lerProposta(m.id).plano.cenas[0].composicao, exemplo.programa);
  }
});

test("recusar o esquema no conector também revoga a ação na ponte e no despacho do turno", async () => {
  let chamadaAntiga;
  const { conversa, turno } = montar(async ({ agir, permitirPrograma, partes }) => {
    if (partes.mensagem === "Primeira") {
      chamadaAntiga = permitirPrograma;
      permitirPrograma(false);
      assert.ok(!conversa.ferramentasPermitidas().some(a=>a.nome==="programar_cena"));
      assert.ok((await agir("criar_montagem",dois)).ok);
      await assert.rejects(agir("programar_cena", vinil()), status(403));
    } else {
      chamadaAntiga(false);
      assert.ok(conversa.ferramentasPermitidas().some(a=>a.nome==="programar_cena"));
    }
  },{recursosProducao:{motion:true}});
  await turno({texto:"Primeira"});
  await turno({texto:"Outra"});
});

test("a revisão de uma cópia salva não expõe a geometria nem concede nova autoria", async () => {
  const { ads, turno } = montar(async ({ agir, ferramentas }) => {
    assert.ok(!ferramentas.includes("programar_cena"));
    const {dados} = await agir("ver_variacao", { id });
    const c = dados.montagem.cenas[0];
    assert.equal(c.arteProgramada,true);
    assert.equal(c.programa,undefined);
    await assert.rejects(agir("programar_cena",vinil()),status(403));
  },{recursosProducao:{motion:true}});
  const {entrada} = criarDirecao(ads, pedidoOrbital());
  const {desenho,traco,...cena} = entrada.plano.cenas[0];
  entrada.plano.cenas[0] = {...cena, composicao: programaVinil()};
  const {id} = salvarVideo(ads,entrada,false,salvar,{motion:true});
  const antes = ads.exportar();
  await turno({texto:"Confira a arte",edicao:edicao(abrirVideo(ads,id))});
  assert.deepEqual(ads.exportar(), antes);
});

test("uma cena de grupo em um rascunho novo não pode receber formas", async () => {
  const { ads, turno } = montar(async ({agir})=>{
    const r = await agir("programar_cena",vinil());
    assert.equal(r.ok,false);
    assert.match(r.erro,/arte/);
    const c = (await agir("ver_variacao",{id:"novo"})).dados.montagem.cenas[0];
    assert.equal(c.fonte,"grupo");
    assert.equal(c.programa,undefined);
  },{recursosProducao:{motion:true}});
  const revisao = edicao(abrirVideo(ads,"novo"));
  revisao.plano.cenas[0].fonte = "grupo";
  await turno({texto:"Faça um desenho",edicao:revisao});
});

// ---- 01.7 · o pedido completo com as três chaves, juntas e uma de cada vez ----
test("um envio combina plano, arte e foco sem gravar nem tocar no original",async t=>{
  const skillsVideo=criarSkillsVideo({pasta:pastaTemporaria(t),incluirCinetic:true});
  let turnos=0;
  const {ads,conversa,turno}=montar(async({agir})=>{
    turnos++;
    // O kit integrado é a única fonte: a busca e a leitura vêm antes do plano e não pedem rede.
    const achadas=await agir("buscar_skills",{busca:"cinetic"});
    assert.ok(achadas.dados.itens.some(i=>i.id==="cinetic-studio"));
    assert.ok((await agir("ler_skill",{id:"cinetic-studio"})).ok);
    assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);
    for (const cenaId of ["c1","c2"])
      assert.ok((await agir("programar_cena",{id:"novo",cenaId,programa:programaVinil()})).ok);
    assert.ok((await agir("aplicar_skill",{id:"novo",skill:"cinetic-studio",
      operacao:"efeito",cenaId:"c2",efeito:"foco"})).ok);
    assert.equal((await agir("preparar_gravacao",{id:"novo"})).ok,false);
  },{skillsVideo,recursosProducao:{direcao:true,skills:true,motion:true}});
  const antes=ads.exportar();
  await turno({texto:"Noite Orbital em 6 segundos",producao:true});
  const p=conversa.lerProducao();
  assert.deepEqual([turnos,p.fase,p.entrada.plano.cenas[1].efeito],[1,"previa","foco"]);
  assert.deepEqual(p.entrada.plano.cenas.map(c=>c.composicao),[programaVinil(),programaVinil()]);
  assert.deepEqual(ads.exportar(),antes);
  const {id}=conversa.salvarProducao({producaoId:p.producaoId,revisao:p.revisao,pedidoId:randomUUID()});
  const {ficha}=preparar(ads,id);
  assert.deepEqual([ficha.quadros,ficha.bloqueios],[180,[]]);
});

const TRES = { direcao: true, skills: true, motion: true };
const FALAS = { "pt-BR": ["Hoje, 20h", "Hoje, 21h"], en: ["Tonight, 8 PM", "Tonight, 9 PM"] };
const PEDIDOS = { "pt-BR": "Noite Orbital em 6 segundos", en: "Orbital Night in 6 seconds" };
const pedidoDe = idioma => { const p = pedidoOrbital(); p.cenas[1].texto = FALAS[idioma][0]; return p; };
const tentar = p => p.then(r => r.ok ? "ok" : "recusa", e => e.status);
// As 39 receitas vêm do repositório, só para leitura; cada ensaio ganha a própria biblioteca e a própria campanha.
const loja = criarStore(fileURLToPath(new URL("../", import.meta.url)));
const adsCompleto = () => criarAdsStore(criarBibliotecaVideo(loja, { pastasVideo: {} }));
const sinaisDaCampanha = ads => JSON.stringify([...ads.variations.entries()]);

// A IA falsa só faz o que ainda falta, então uma retomada não repete trabalho. Conta cada ação aceita.
function iaDoPedido(dono, chamadas, { idioma = "en", parar } = {}) {
  return async ({ agir, ferramentas, partes }) => {
    chamadas.turnos++;
    assert.match(partes.contexto, idioma === "en" ? /English/ : /português do Brasil/);
    if (dono.corrigir) {
      const r = await agir("editar_cena", { id: "novo", cenaId: "c2", mudancas: { texto: dono.corrigir } });
      assert.ok(r.ok);
      chamadas.editar_cena = (chamadas.editar_cena ?? 0) + 1;
      return;
    }
    const livre = nome => ferramentas.includes(nome);
    const conta = async (nome, args, { esperado = "ok" } = {}) => {
      const r = await tentar(agir(nome, args));
      assert.equal(r, esperado, nome);
      if (r === "ok") chamadas[nome] = (chamadas[nome] ?? 0) + 1;
    };
    if (!dono.conversa.lerProducao()) {
      if (livre("buscar_skills")) {
        const achadas = await agir("buscar_skills", { busca: "cinetic" });
        assert.ok(achadas.dados.itens.some(i => i.id === "cinetic-studio"));
        assert.ok((await agir("ler_skill", { id: "cinetic-studio" })).ok);
      }
      await conta("planejar_producao", pedidoDe(idioma));
      if (parar === "plano") throw Error("interrupção simulada");
    }
    const { cenas } = dono.conversa.lerProducao().entrada.plano;
    const programa = { id: "novo", cenaId: "c1", programa: programaVinil() };
    const tecnica = { id: "novo", skill: "cinetic-studio", operacao: "efeito", cenaId: "c2", efeito: "foco" };
    // Uma chave desligada não anuncia a ação e a chamada direta também é recusada.
    if (!livre("programar_cena")) assert.equal(await tentar(agir("programar_cena", programa)), 403);
    if (!livre("aplicar_skill")) assert.equal(await tentar(agir("aplicar_skill", tecnica)), 403);
    for (const c of cenas) if (livre("programar_cena") && !c.composicao)
      await conta("programar_cena", { ...programa, cenaId: c.id });
    if (livre("aplicar_skill") && cenas[1].efeito !== "foco") await conta("aplicar_skill", tecnica);
    assert.equal(await tentar(agir("preparar_gravacao", { id: "novo" })), "recusa");
  };
}
function ensaio(t, chaves, { idioma = "en", parar, provedor, chamadas = { turnos: 0 }, selecao } = {}) {
  const dono = {};
  const skillsVideo = criarSkillsVideo({ pasta: pastaTemporaria(t), incluirCinetic: true });
  Object.assign(dono, montar(iaDoPedido(dono, chamadas, { idioma, parar }),
    { ads: adsCompleto(), skillsVideo, recursosProducao: chaves, provedor }));
  const enviar = () => dono.turno({ texto: PEDIDOS[idioma], producao: true, idioma, ...(selecao && { selecao }) });
  const corrigir = texto => { dono.corrigir = texto; return dono.turno({ texto: "9 PM", idioma, retomar: retomada(dono.conversa), ...(selecao && { selecao }) }); };
  return { ...dono, chamadas, enviar, corrigir, skillsVideo };
}
const retomada = conversa => ({ producaoId: conversa.lerProducao().producaoId, revisao: conversa.lerProducao().revisao });

test("com as três chaves, um envio entrega a prévia e a falta de uma chave só retira a técnica dela", async t => {
  const cenarios = [["todas", TRES], ["sem skills", { ...TRES, skills: false }], ["sem motion", { ...TRES, motion: false }]];
  for (const [nome, chaves] of cenarios) {
    const m = ensaio(t, chaves);
    const campanha = sinaisDaCampanha(m.ads);
    assert.equal(m.ads.biblioteca.listar().length, 39, nome);
    await m.enviar();
    const p = m.conversa.lerProducao();
    const [c1, c2] = p.entrada.plano.cenas;
    assert.equal(m.chamadas.turnos, 1, nome);
    assert.equal(m.chamadas.planejar_producao, 1, nome);
    assert.equal(p.fase, "previa", nome);
    assert.equal(sinaisDaCampanha(m.ads), campanha, nome);
    // O que cada chave liga: arte programada (motion) e a técnica do kit (skills).
    assert.deepEqual([m.chamadas.programar_cena ?? 0, c1.composicao !== undefined && c2.composicao !== undefined],
      chaves.motion ? [2, true] : [0, false], nome);
    assert.deepEqual([m.chamadas.aplicar_skill ?? 0, c2.efeito, p.recibos.filter(r => r.tipo === "tecnica").length],
      chaves.skills ? [1, "foco", 1] : [0, "corte", 0], nome);
    // Sem motion ficam os desenhos nativos do pedido, sem arte programada.
    if (!chaves.motion) assert.deepEqual([c1.desenho, c2.desenho], ["planeta", "circulo"]);
  }
});

test("sem a chave da direção o pedido recusa antes de criar e a criação comum segue com as outras duas", async t => {
  const m = ensaio(t, { direcao: false, skills: true, motion: true });
  const campanha = sinaisDaCampanha(m.ads);
  assert.throws(() => m.conversa.enviar({ texto: "Vinheta", producao: true }), status(403));
  assert.throws(() => m.conversa.enviar({ texto: "Vinheta", retomar: { producaoId: randomUUID(), revisao: 1 } }), status(403));
  assert.equal(m.conversa.estado().turno, null);
  assert.equal(m.conversa.lerProducao(), null);
  assert.equal(sinaisDaCampanha(m.ads), campanha);
  let ferramentas;
  const comum = montar(async ({ agir, ferramentas: f }) => {
    ferramentas = f;
    assert.equal(await tentar(agir("planejar_producao", pedidoOrbital())), "recusa");
    assert.ok((await agir("criar_montagem", dois)).ok);
    assert.ok((await agir("programar_cena", vinil())).ok);
  }, { recursosProducao: { skills: true, motion: true } });
  const mensagem = await comum.turno({ texto: "Vinil" });
  assert.equal(ferramentas.includes("planejar_producao"), false);
  assert.equal(mensagem.proposta.nova, true);
  assert.equal(comum.conversa.lerProducao(), null);
});

test("o controle negativo: com motion desligado o mesmo ensaio falha onde a arte era exigida e o produto não muda", async t => {
  const ligado = ensaio(t, TRES), desligado = ensaio(t, { ...TRES, motion: false });
  await ligado.enviar();
  await desligado.enviar();
  const cenas = m => m.conversa.lerProducao().entrada.plano.cenas;
  const exigencia = m => assert.deepEqual(cenas(m).map(c => c.composicao), [programaVinil(), programaVinil()]);
  exigencia(ligado);
  assert.throws(() => exigencia(desligado), assert.AssertionError);
  // O recurso desligado não tocou no plano nem na campanha: só a arte da cena deixou de ser programada.
  const semArte = cs => cs.map(({ composicao, desenho, ...resto }) => resto);
  assert.deepEqual(semArte(cenas(desligado)), semArte(cenas(ligado)));
  assert.equal(sinaisDaCampanha(desligado.ads), sinaisDaCampanha(ligado.ads));
});

for (const idioma of ["pt-BR", "en"]) {
  test("dez rodadas isoladas em " + idioma + ": um turno pede, outro corrige só c2 e a cópia nasce uma vez", async t => {
    const [antiga, nova] = FALAS[idioma];
    for (let rodada = 0; rodada < 10; rodada++) {
      const m = ensaio(t, TRES, { idioma });
      const originais = new Map([...m.ads.variations].map(([id, v]) => [id, JSON.stringify(v)]));
      await m.enviar();
      assert.deepEqual([m.chamadas.turnos, m.chamadas.planejar_producao, m.chamadas.programar_cena, m.chamadas.aplicar_skill], [1, 1, 2, 1]);
      const primeira = m.conversa.lerProducao();
      assert.equal(primeira.entrada.plano.cenas[1].texto, antiga);
      // A correção usa só o segundo turno, parte da prévia confirmada e mexe apenas em c2.
      await m.corrigir(nova);
      assert.deepEqual([m.chamadas.turnos, m.chamadas.editar_cena, m.chamadas.planejar_producao, m.chamadas.programar_cena, m.chamadas.aplicar_skill], [2, 1, 1, 2, 1]);
      const q = m.conversa.lerProducao();
      assert.deepEqual(q.entrada.plano.cenas[0], primeira.entrada.plano.cenas[0]);
      assert.deepEqual({ ...q.entrada.plano.cenas[1], texto: antiga }, primeira.entrada.plano.cenas[1]);
      assert.equal(q.entrada.plano.cenas[1].texto, nova);
      assert.deepEqual(q.anterior.entrada, primeira.entrada);
      assert.equal(m.ads.biblioteca.listar().length, 39);
      // Nas rodadas ímpares a pessoa descarta a correção e a prévia anterior volta inteira.
      const descartou = rodada % 2 === 1;
      if (descartou) {
        assert.equal(m.conversa.descartarProducao({ producaoId: q.producaoId, revisao: q.revisao }).fase, "previa");
        const volta = m.conversa.lerProducao();
        assert.deepEqual([volta.fase, volta.anterior, volta.entrada], ["previa", undefined, primeira.entrada]);
      }
      const alvo = m.conversa.lerProducao(), pedidoId = randomUUID();
      const recibo = m.conversa.salvarProducao({ producaoId: alvo.producaoId, revisao: alvo.revisao, pedidoId });
      assert.deepEqual(m.conversa.salvarProducao({ producaoId: alvo.producaoId, revisao: alvo.revisao, pedidoId }), recibo);
      assert.equal(m.ads.variations.size, originais.size + 1);
      for (const [id, antes] of originais) assert.equal(JSON.stringify(m.ads.variations.get(id)), antes);
      const copia = m.ads.variations.get(recibo.id);
      assert.deepEqual(copia.montagem.cenas.map(c => c.texto).slice(1), [descartou ? antiga : nova]);
      assert.deepEqual(copia.montagem.cenas[0].composicao, programaVinil());
      const { ficha } = preparar(m.ads, recibo.id);
      assert.deepEqual([ficha.quadros, ficha.bloqueios], [180, []]);
      assert.equal(m.ads.biblioteca.listar().length, 39);
    }
  });
}

test("a interrupção após o plano e a troca explícita de provedor retomam em outra instância sem repetir trabalho", async t => {
  const chamadas = { turnos: 0 };
  const claude = { ia: "claude", modelo: "", esforco: "" }, codex = { ia: "codex", modelo: "", esforco: "" };
  const a = ensaio(t, TRES, { chamadas, parar: "plano", selecao: claude, provedor: x => x.selecao.ia });
  await assert.rejects(a.enviar(), /interrupção simulada/);
  assert.deepEqual([chamadas.planejar_producao, chamadas.programar_cena, chamadas.aplicar_skill], [1, undefined, undefined]);
  assert.equal(a.conversa.lerProducao().fase, "interrompida");
  // Outra instância só recebe o registro salvo; nada age antes da retomada explícita.
  let sessoes;
  const b = ensaio(t, TRES, { chamadas, selecao: codex, provedor: x => { sessoes = x.sessoes; return x.selecao.ia; } });
  b.conversa.importar(JSON.parse(JSON.stringify(a.conversa.exportar())));
  const antes = b.conversa.lerProducao(), campanha = sinaisDaCampanha(b.ads);
  assert.deepEqual([antes.fase, chamadas.turnos], ["interrompida", 1]);
  assert.throws(() => b.conversa.enviar({ texto: "Continue", selecao: codex, retomar: { ...retomada(b.conversa), revisao: antes.revisao + 1 } }), status(409));
  assert.equal(chamadas.turnos, 1);
  // A técnica automática não reaparece sozinha na retomada: a pessoa escolhe a skill de novo.
  await b.turno({ texto: "Continue de onde parou", selecao: codex, retomar: retomada(b.conversa), skills: ["cinetic-studio"] });
  assert.deepEqual(sessoes, {});
  assert.deepEqual(b.conversa.exportar().sessoes, { codex: "sessao-codex" });
  assert.equal(b.conversa.estado().mensagens.at(-1).ia, "codex");
  assert.deepEqual([chamadas.turnos, chamadas.planejar_producao, chamadas.programar_cena, chamadas.aplicar_skill], [2, 1, 2, 1]);
  const p = b.conversa.lerProducao();
  assert.deepEqual([p.fase, p.entrada.plano.cenas[1].efeito, p.recibos.filter(r => r.tipo === "tecnica").length], ["previa", "foco", 1]);
  assert.equal(p.recibos.length, 3);
  assert.deepEqual(p.vinculos.map(v => v.id), ["cinetic-studio"]);
  assert.deepEqual(p.entrada.plano.cenas.map(c => c.id), antes.entrada.plano.cenas.map(c => c.id));
  assert.equal(sinaisDaCampanha(b.ads), campanha);
});

test("a IA é avisada de um recorte acidental antes de responder, sem mudar o desenho ou o resumo", async () => {
  const p = vinil();
  const base = { t:0, x:0, y:-60, graus:0, escala:1, alpha:1 };
  const programa = { v:1, formas:[
    { tipo:"disco", raio:420, cor:"#141B3D", chaves:[base, {...base, t:250, y:-140}] },
    { tipo:"anel", raio:490, cor:"#FF8428", espessura:20, chaves:[{...base, y:0}] },
    { tipo:"retangulo", largura:800, altura:800, cor:"#114466", chaves:[
      {...base,y:0}, {...base,y:0,graus:90,t:1000},
    ]},
    { tipo:"poligono", pontos:[[0,0],[300,0],[0,20]], cor:"#444444",
      chaves:[{...base,x:201}] },
    { tipo:"disco", raio:490, cor:"#123456", chaves:[{...base,alpha:0}] },
  ] };
  const {conversa,turno} = montar(async ({agir})=>{
    await agir("criar_montagem",dois);
    const ok = await agir("programar_cena",p);
    assert.ok(ok.ok);
    assert.doesNotMatch(ok.proximo_passo,/recorte/i);
    const r = await agir("programar_cena",{...p,programa});
    assert.deepEqual(r.dados,{cenaId:"c1",formas:5,versao:1});
    assert.match(r.proximo_passo,/recorte.*1, 3, 4\./i);
  },{recursosProducao:{motion:true}});
  const m = await turno({texto:"Desenhe uma capa animada"});
  assert.equal(m.erro,undefined);
  assert.deepEqual(conversa.lerProposta(m.id).plano.cenas[0].composicao,programa);
  assert.doesNotMatch(JSON.stringify(m.atividades),/recorte|#141B3D/);
});

// ---- 01+03 · recuperação: a arte e a receita do ponto sobrevivem ao reinício com motion desligado ----
const semDesenho = ({ desenho, traco, ...cena }) => cena;
// Um ponto de recuperação em prévia com a arte já programada na cena c1, como saiu do chat com motion ligado.
function pontoComArte(cid, receita) {
  const d = criarDirecao(criarAdsStore(), pedidoOrbital());
  const { plano } = d.entrada;
  plano.cenas[0] = { ...semDesenho(plano.cenas[0]), composicao: programaVinil() };
  if (receita) Object.assign(plano, { receitaId: receita.id, revisao: receita.revisao });
  return passo(iniciarProducao(cid, randomUUID(), d), { tipo: "prever", revisao: 1 });
}
// "Reiniciar": a mesma campanha, uma conversa nova lida do ponto salvo, agora com motion desligado.
function recuperada(ia, { receita, recursosProducao = { direcao: true, motion: false }, ...opcoes } = {}) {
  const cid = randomUUID(), p = pontoComArte(cid, receita);
  const m = montar(ia, { recursosProducao, ...opcoes });
  m.conversa.importar(conversaComProducao(cid, p));
  return { ...m, cid, p, retomar: { producaoId: p.producaoId, revisao: p.revisao } };
}
const arteDe = (ads, id, n = 0) => abrirVideo(ads, id).plano.cenas[n].composicao;

test("motion desligado após o reinício: retomar e salvar mantêm a MESMA arte do ponto", async () => {
  const { ads, conversa, turno, retomar } = recuperada(async ({ agir, ferramentas }) => {
    assert.ok(!ferramentas.includes("programar_cena"));
    assert.equal((await agir("editar_cena", { id: "novo", cenaId: "c2", mudancas: { texto: "Hoje, 22h" } })).ok, true);
    assert.equal((await agir("ver_variacao", { id: "novo" })).dados.montagem.cenas[0].arteProgramada, true);
    await assert.rejects(agir("programar_cena", vinil()), status(403));
  });
  await turno({ texto: "Mude a hora", retomar });
  const ponto = conversa.lerProducao();
  assert.deepEqual([ponto.fase, ponto.entrada.plano.cenas[0].composicao], ["previa", programaVinil()]);
  const recibo = conversa.salvarProducao({ producaoId: ponto.producaoId, revisao: ponto.revisao, pedidoId: randomUUID() });
  assert.deepEqual(arteDe(ads, recibo.id), programaVinil());
  assert.equal(abrirVideo(ads, recibo.id).aprovadaEm, null);
});

test("o ponto reiniciado salva uma cópia com a mesma arte sem nenhum turno", () => {
  const { ads, conversa, p } = recuperada(async () => assert.fail("sem IA"));
  const recibo = conversa.salvarProducao({ producaoId: p.producaoId, revisao: p.revisao, pedidoId: randomUUID() });
  assert.deepEqual(arteDe(ads, recibo.id), programaVinil());
});

test("reconstruir a loja após um erro de disco mantém a arte e não derruba o turno", async () => {
  let disco = true;
  const { conversa, turno, retomar } = recuperada(async ({ agir }) => {
    disco = false;
    const r = await agir("editar_cena", { id: "novo", cenaId: "c2", mudancas: { texto: "Hoje, 23h" } });
    disco = true;
    assert.equal(r.ok, false);
    assert.match(r.erro, /disco/);
  }, { salvar: () => disco });
  await turno({ texto: "Mude a hora", retomar });
  const ponto = conversa.lerProducao();
  assert.deepEqual([ponto.fase, ponto.entrada.plano.cenas[0].composicao], ["previa", programaVinil()]);
  assert.notEqual(ponto.entrada.plano.cenas[1].texto, "Hoje, 23h");
});

test("a receita do ponto sobrevive a um catálogo que muda ou some e continua salvando", async () => {
  const real = criarBibliotecaVideo(loja, { pastasVideo: {} }), receita = real.detalhes("tinta");
  assert.ok(receita?.revisao);
  // Com a arte ligada isola só a receita; com ela desligada vale o caso inteiro do reinício.
  for (const [nome, mudar, motion] of [["sumiu", () => undefined, true], ["mudou", d => ({ ...d, revisao: "outra" }), true],
    ["sumiu sem motion", () => undefined, false], ["mudou sem motion", d => ({ ...d, revisao: "outra" }), false]]) {
    const ads = criarAdsStore({ ...real, detalhes: id => id === "tinta" ? mudar(real.detalhes(id)) : real.detalhes(id) });
    const m = recuperada(async ({ agir }) => {
      assert.equal((await agir("editar_cena", { id: "novo", cenaId: "c2", mudancas: { texto: "Hoje, 22h" } })).ok, true);
    }, { receita, ads, recursosProducao: { direcao: true, motion } });
    await m.turno({ texto: "Mude a hora", retomar: m.retomar });
    const ponto = m.conversa.lerProducao();
    const recibo = m.conversa.salvarProducao({ producaoId: ponto.producaoId, revisao: ponto.revisao, pedidoId: randomUUID() });
    const salvo = abrirVideo(m.ads, recibo.id).plano;
    assert.deepEqual([salvo.receitaId, salvo.revisao], ["tinta", receita.revisao], nome);
    assert.deepEqual(salvo.cenas[0].composicao, programaVinil(), nome);
  }
});

test("pedidos comuns continuam sem poder injetar, trocar ou remover arte, mesmo com um ponto salvo", async () => {
  const { ads, conversa, p } = recuperada(async () => assert.fail("sem IA"));
  const motion = { motion: false };
  const entrada = () => structuredClone(p.entrada);
  const outra = () => ({ ...programaVinil(), formas: programaVinil().formas.slice(0, 3) });
  const comArte = (n, arte) => { const e = entrada(); e.plano.cenas[n] = { ...semDesenho(e.plano.cenas[n]), fonte: "arte", composicao: arte }; return e; };
  const sem = entrada(); sem.plano.cenas[0] = { ...sem.plano.cenas[0], fonte: "arte", desenho: "planeta" }; delete sem.plano.cenas[0].composicao;
  // Sem o ponto do servidor, nem a arte idêntica entra por um pedido comum.
  assert.throws(() => salvarVideo(ads, entrada(), false, salvar, motion), status(403));
  assert.throws(() => conversa.enviar({ texto: "Revise", edicao: entrada() }), status(403));
  // Com o ponto, só a arte exata do ponto passa: acrescentar, trocar ou remover continua recusado.
  const ponto = conversa.planoConfiavel({ producaoId: p.producaoId, revisao: p.revisao });
  assert.throws(() => salvarVideo(ads, comArte(1, programaVinil()), false, salvar, motion, ponto), status(403));
  assert.throws(() => salvarVideo(ads, comArte(0, outra()), false, salvar, motion, ponto), status(403));
  assert.throws(() => salvarVideo(ads, sem, false, salvar, motion, ponto), status(409));
  assert.equal(ads.variations.size, 5);
  // Um plano de confiança que não é desta instância ou desta cena não concede nada.
  const alheio = { ...ponto, instancia: randomUUID() };
  assert.throws(() => salvarVideo(ads, entrada(), false, salvar, motion, alheio), status(403));
  const livre = { ...ponto, cenas: ponto.cenas.map(({ composicao, ...c }) => c) };
  assert.throws(() => salvarVideo(ads, entrada(), false, salvar, motion, livre), status(403));
});

test("a receita do cliente não ganha confiança: só a do ponto salvo", () => {
  const real = criarBibliotecaVideo(loja, { pastasVideo: {} }), receita = real.detalhes("tinta");
  const ads = criarAdsStore({ ...real, detalhes: () => undefined });
  const { conversa, p } = recuperada(async () => assert.fail("sem IA"), { ads });
  const ponto = conversa.planoConfiavel({ producaoId: p.producaoId, revisao: p.revisao });
  // O ponto é "livre"; o cliente diz "tinta" com a revisão certa, mas o catálogo não a conhece.
  const falsa = structuredClone(p.entrada);
  Object.assign(falsa.plano, { receitaId: "tinta", revisao: receita.revisao });
  assert.throws(() => salvarVideo(ads, falsa, false, salvar, { motion: false }, ponto), status(409));
  assert.equal(ads.variations.size, 5);
});

test("a referência do ponto vale só para a conversa, a produção e a revisão corretas", async t => {
  const pastaDados = pastaTemporaria(t), cid = randomUUID(), p = pontoComArte(cid);
  const { producaoId, revisao } = p;
  fs.writeFileSync(pastaDados + "/estudio.json", JSON.stringify({ formato: 1, ads: criarAdsStore().exportar(), conversa: conversaComProducao(cid, p) }));
  const { api } = await apiTeste(t, { pastaDados, recursosProducao: { direcao: true, motion: false } });
  const salvarManual = (extra = {}, edicao = structuredClone(p.entrada)) =>
    api("chat/montagens", { conversaId: cid, edicao, aprovar: false, producao: { producaoId, revisao }, ...extra });
  const total = async () => (await (await api("chat/montagens")).json()).length;
  const antes = await total();
  // Sem referência é um pedido comum: continua recusado.
  assert.equal((await api("chat/montagens", { conversaId: cid, edicao: p.entrada, aprovar: false })).status, 403);
  for (const [extra, esperado] of [
    [{ conversaId: undefined }, 400], [{ conversaId: randomUUID() }, 409],
    [{ producao: { producaoId: randomUUID(), revisao } }, 409], [{ producao: { producaoId, revisao: revisao + 1 } }, 409],
    [{ producao: { producaoId, revisao, extra: true } }, 400], [{ producao: { producaoId, revisao: "1" } }, 400],
    [{ producao: true }, 400], [{ producao: null }, 400]])
    assert.equal((await salvarManual(extra)).status, esperado, JSON.stringify(extra));
  assert.equal(await total(), antes);
  // A referência certa só repete a arte do ponto; qualquer outra arte continua recusada.
  const injeta = structuredClone(p.entrada), troca = structuredClone(p.entrada), tira = structuredClone(p.entrada);
  injeta.plano.cenas[1] = { ...semDesenho(injeta.plano.cenas[1]), fonte: "arte", composicao: programaVinil() };
  troca.plano.cenas[0].composicao = { ...programaVinil(), formas: programaVinil().formas.slice(0, 3) };
  delete tira.plano.cenas[0].composicao; Object.assign(tira.plano.cenas[0], { fonte: "arte", desenho: "planeta" });
  for (const [edicao, esperado] of [[injeta, 403], [troca, 403], [tira, 409]])
    assert.equal((await salvarManual({}, edicao)).status, esperado);
  assert.equal(await total(), antes);
  const editada = structuredClone(p.entrada);
  editada.plano.cenas[1].texto = "Hoje, 22h"; editada.nome = "Edição manual";
  const ok = await salvarManual({}, editada);
  assert.equal(ok.status, 200);
  const copia = await ok.json();
  assert.deepEqual(copia.plano.cenas[0].composicao, programaVinil());
  assert.equal(copia.plano.cenas[1].texto, "Hoje, 22h");
  assert.equal(await total(), antes + 1);
  // O ponto em si não muda: continua a mesma revisão, pronta para o recibo.
  const registro = await (await api("chat/producao?conversaId=" + cid)).json();
  assert.deepEqual([registro.fase, registro.revisao], ["previa", revisao]);
  // Sem o recurso de produção, a referência não concede nada.
  const sem = await apiTeste(t, { recursosProducao: { motion: false } });
  assert.equal((await sem.api("chat/montagens", { conversaId: (await (await sem.api("chat")).json()).conversaId, edicao: p.entrada, aprovar: false, producao: { producaoId, revisao } })).status, 403);
});

test("com as chaves desligadas o ponto existente permite apenas a cópia manual sem aprovação", async t => {
  const pastaDados = pastaTemporaria(t), cid = randomUUID(), p = pontoComArte(cid);
  fs.writeFileSync(pastaDados + "/estudio.json", JSON.stringify({formato:1,ads:criarAdsStore().exportar(),conversa:conversaComProducao(cid,p)}));
  // A origem de confiança da aba restaurada é a conversa atual, mesmo sem o modo Um pedido.
  const {api:local} = await apiTeste(t,{pastaDados,recursosProducao:{direcao:false,skills:false,motion:false}});
  const ref = {producaoId:p.producaoId,revisao:p.revisao};
  const base = {conversaId:cid,aprovar:false,edicao:p.entrada,producao:ref};
  const salvar = extra => local("chat/montagens",{...base,...extra});
  const editada = structuredClone(p.entrada);
  editada.plano.cenas[1].texto = "Entrada manual";
  const r = await salvar({edicao:editada});
  assert.equal(r.status, 200);
  const copia = await r.json();
  assert.equal(copia.plano.cenas[1].texto,"Entrada manual");
  assert.deepEqual(copia.plano.cenas[0].composicao,p.entrada.plano.cenas[0].composicao);
  assert.equal((await salvar({aprovar:true})).status,400);
  assert.equal((await salvar({edicao:{...editada,id:copia.id,versao:copia.versao,plano:copia.plano}})).status,400);
  assert.equal((await salvar({producao:{...ref,revisao:p.revisao+1}})).status,409);
  editada.plano.cenas[0].composicao.formas[0].cor = "#000001";
  assert.equal((await salvar({edicao:editada})).status,403);
  assert.equal((await local("chat/producao/salvar",{...ref,conversaId:cid,pedidoId:randomUUID()})).status,403);
  assert.equal((await local("chat",{texto:"Teste",producao:true,conversaId:cid})).status,403);
  assert.equal((await (await local("chat")).json()).producao.revisao, p.revisao);
});
