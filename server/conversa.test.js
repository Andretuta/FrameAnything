import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as esperar } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { dadosValidos } from "./persistencia.js";
import { criarConversa, ErroConversa } from "./conversa.js";
import { criarAdsStore } from "./adsStore.js";
import { criarAcoes } from "./acoes.js";
import { pedidoOrbital } from "./exemploProducaoTeste.js";
import { apiTeste, pastaTemporaria } from "./apoioTeste.js";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { criarIa, padroesAnteriores } from "./ia/index.js";

const roteiro = { nome: "Teste", hookPhrase1: "Capacete", hookPhrase2: "novo", midLabel1: "Olha", midLabel2: "a oferta", barraTexto: "Veja o grupo" };
const pronto = { ia: "claude", sessaoId: "s1", texto: "Pronto." };
const pedido = { texto: "Faça", tela: "/estilos" };
const pendente = () => new Promise(() => {});
const status = codigo => e => e instanceof ErroConversa && e.status === codigo;
const criarDois = ({ agir }) => agir("criar_roteiros", { roteiros: [roteiro, roteiro] });
const excluir = ({ agir }) => agir("excluir_variacao", { id: "ad-03" });
function montar(fn, salvar, recursosProducao) {
  const ads = criarAdsStore();
  const eventos = [];
  const chamadas = [];
  const acoes = criarAcoes({ ads, recursosProducao, emitir: e => c.emitir(e) });
  const c = criarConversa({ ads, acoes, salvar, recursosProducao, rodarIa: async a => {
    chamadas.push(a);
    await fn?.({ ...a, agir: (nome, args) => c.executarAcao(a.token, nome, args) });
    return pronto;
  } });
  c.assinar(e => eventos.push(e));
  const turno = async (dados = pedido) => {
    const fim = new Promise(r => {
      const sair = c.assinar(e => { if (e.tipo === "turno" && e.fase === "fim") { sair(); r(); } });
    });
    c.enviar(dados);
    await fim;
    return c.estado();
  };
  return { c, turno, eventos, chamadas, ads };
}
test("the chat uses the selected language per turn without translating the brief", async () => {
  const { c, turno, chamadas } = montar();
  assert.throws(() => c.enviar({ ...pedido, idioma: "unrecognized" }), status(400));
  assert.equal(chamadas.length, 0);
  const texto = "Quero um vídeo com legenda em italiano.";
  await turno({ ...pedido, texto });
  await turno({ ...pedido, texto, idioma: "pt-BR" });
  assert.equal(chamadas[0].partes.idioma, "en");
  assert.match(chamadas[0].partes.contexto, /English.*requested language/);
  assert.equal(chamadas[1].partes.idioma, "pt-BR");
  assert.match(chamadas[1].partes.contexto, /português do Brasil/);
  for (const call of chamadas) assert.equal(call.partes.mensagem, texto);
});

test("turno completo em ordem, mensagens e atividade", async () => {
  const { turno, eventos, chamadas } = montar(async a => {
    await criarDois(a);
    a.aoEvento({ tipo: "texto", delta: "Pronto." });
  });
  const estado = await turno();
  assert.deepEqual(eventos.map(e => e.tipo + (e.fase ? "/" + e.fase : "")),
    ["turno/inicio", "atividade/inicio", "mudou", "atividade/fim", "texto", "mensagem", "turno/fim"]);
  assert.deepEqual(estado.mensagens.map(m => m.quem), ["voce", "ia"]);
  const atividade = estado.mensagens[1].atividades[0];
  assert.equal(atividade.rotulo, "Escrevendo 2 roteiros");
  assert.ok(atividade.ok);
  assert.match(chamadas[0].partes.contexto, /5 variações.*\n.*estilos/);
  assert.equal(chamadas[0].partes.mensagem, "Faça");
});
test("a folha mostra só resultados da IA, acompanha a edição e some ao desfazer", async () => {
  const { c, turno, chamadas, eventos, ads } = montar(async a => {
    if (a.partes.mensagem === "Faça") {
      await a.agir("ver_estado", {});
      await a.agir("ver_variacao", { id:"ad-02" });
      await criarDois(a);
      await a.agir("editar_variacao", { id:"ad-06", mudancas:{hookPhrase1:"Nova abertura"} });
    } else {
      await a.agir("editar_variacao", { id:"ad-07", mudancas:{hookPhrase1:"Curto"} });
    }
  });
  const r = await turno();
  assert.deepEqual(Object.keys(r.quadros), ["ad-06","ad-07"]);
  assert.equal(r.quadros["ad-06"].gancho, "Nova abertura");
  assert.equal(r.quadros["ad-07"].gancho, "Capacete");
  assert.deepEqual(eventos.find(e => e.tipo === "mensagem").quadros, r.quadros);
  assert.equal(c.exportar().quadros, undefined);
  const copia = montar();
  copia.ads.importar(ads.exportar());
  copia.c.importar(c.exportar());
  assert.deepEqual(copia.c.estado().quadros, r.quadros);
  assert.equal(c.desfazer(), true);
  assert.deepEqual(c.estado().quadros, {});
  const opcao = { id:"ad-07", versao:r.quadros["ad-07"].versao, mensagemId:r.mensagens.at(-1).id };
  assert.throws(() => c.enviar({texto:"Curto", opcao}), status(409));
  assert.equal(chamadas.length, 1);
});

test("a abertura da montagem usa a legenda da primeira cena e só envia à tela os identificadores das capas", async () => {
  let resultado;
  const { ads, turno, eventos } = montar(async a => {
    resultado = await a.agir("comparar_variacoes", { ids: ["ad-02"] });
  });
  const montagem = structuredClone(ads.alterarEstilo("ad-02", "aplicar", { receitaId: "grupo-pov" }).montagem);
  const ids = [randomUUID(), randomUUID()];
  Object.assign(montagem.cenas[0], {
    campo: "livre", texto: "No grupo de hoje", fonte: "dupla", nota: "Nota particular",
    arquivo: { tipo: "video", id: ids[0], nome: "Nome pessoal.mp4" },
    segundo: { tipo: "imagem", id: ids[1], nome: "Outra pessoa.png" },
  });
  montagem.formato = "4:5";
  ads.updateVariation("ad-02", { montagem, hookPhrase1: "Roteiro antigo" });
  const estado = await turno({ texto: "Compare", modo: "Plan" });
  const quadro = estado.quadros["ad-02"];
  assert.equal(quadro.gancho, "No grupo de hoje");
  assert.equal(quadro.formato, "4:5");
  assert.deepEqual(quadro.capas, ids);
  assert.equal(resultado.dados.variacoes[0].gancho, quadro.gancho);
  assert.doesNotMatch(JSON.stringify([estado, eventos, resultado]), /Nota particular|Nome pessoal|Outra pessoa|Roteiro antigo/);
  assert.ok(ids.every(id => !JSON.stringify(resultado).includes(id)));
  montagem.cenas[0].campo = "nenhum";
  montagem.cenas[0].fonte = "produto";
  ads.updateVariation("ad-02", { montagem });
  ads.marcarMudanca();
  const novo = eventos.at(-1).quadros["ad-02"];
  assert.deepEqual(novo.capas, [ids[0]]);
  assert.equal(novo.gancho, "");
});

test("uma pergunta retoma a opção depois de reabrir e recusa resposta após uma edição manual", async () => {
  const { turno, c, ads } = montar(a => a.partes.mensagem === "Faça" ? criarDois(a) :
    a.agir("perguntar", { pergunta: "Qual formato?", opcoes: ["Reels", "Feed"] }));
  const r = await turno();
  const opcao = { id: "ad-06", mensagemId: r.mensagens.at(-1).id, versao: r.quadros["ad-06"].versao };
  const pergunta = (await turno({ texto: "Ajuste o formato", opcao })).mensagens.at(-1).atividades.at(-1);
  const salvo = JSON.parse(JSON.stringify({ formato: 1, ads: ads.exportar(), conversa: c.exportar() }));
  assert.ok(dadosValidos(salvo));
  assert.deepEqual(pergunta.opcao, opcao);
  const copia = montar();
  copia.ads.importar(salvo.ads);
  copia.c.importar(salvo.conversa);
  const resposta = { texto: "Feed", respostaA: pergunta.id };
  copia.ads.updateVariation("ad-06", { hookPhrase1: "De outra janela" });
  copia.ads.marcarMudanca();
  assert.throws(() => copia.c.enviar(resposta), status(409));
  assert.equal(copia.chamadas.length, 0);
  const outra = montar();
  outra.ads.importar(salvo.ads);
  outra.c.importar(salvo.conversa);
  assert.equal((await outra.turno(resposta)).mensagens.at(-2).alvo, "ad-06");
  salvo.conversa.mensagens.at(-1).atividades.at(-1).opcao.versao = "alterada";
  assert.equal(dadosValidos(salvo), false);
});

test("uma opção só permite mudanças no criativo marcado e acompanha perguntas vinculadas", async () => {
  const erros = [];
  const { turno, chamadas, ads, c } = montar(async a => {
    if (a.partes.mensagem === "Faça") return criarDois(a);
    if (a.partes.mensagem === "Encurte") {
      for (const [nome, args] of [["editar_variacao", {id:"ad-06",mudancas:{hookPhrase1:"Errado"}}],
        ["criar_roteiros",{roteiros:[roteiro]}], ["editar_campanha",{nome:"Errado"}], ["excluir_variacao",{id:"ad-07"}]]) {
        erros.push(await a.agir(nome, args));
      }
      await a.agir("editar_variacao", {id:"ad-07",mudancas:{hookPhrase1:"Curto"}});
      await a.agir("editar_variacao", {id:"ad-07",mudancas:{hookPhrase2:"para o grupo"}});
      await a.agir("perguntar", {pergunta:"Onde?", opcoes:["Reels","Feed"]});
    } else {
      await a.agir("editar_variacao", {id:"ad-07",mudancas:{midLabel1:"Para o feed"}});
    }
  });
  const primeira = await turno();
  const opcao = { id:"ad-07", versao:primeira.quadros["ad-07"].versao, mensagemId:primeira.mensagens.at(-1).id };
  const r = await turno({texto:"Encurte", opcao});
  assert.equal(r.mensagens.at(-1).erro, undefined);
  assert.equal(r.mensagens.at(-2).alvo, "ad-07");
  assert.equal(erros.length, 4);
  assert.ok(erros.every(r => r.ok === false));
  assert.equal(ads.variations.size, 7);
  assert.equal(ads.variations.get("ad-06").hookPhrase1, "Capacete");
  assert.equal(r.quadros["ad-07"].gancho,"Curto");
  assert.equal(ads.variations.get("ad-07").hookPhrase2,"para o grupo");
  assert.notEqual(r.quadros["ad-07"].versao, opcao.versao);
  assert.ok(!chamadas[1].ferramentas.includes("editar_campanha"));
  assert.match(chamadas[1].partes.contexto, /ad-07/);
  assert.equal(chamadas[1].partes.mensagem, "Encurte");
  const respostaA = r.mensagens.at(-1).atividades.at(-1).id;
  assert.throws(() => c.enviar({texto:"Feed", respostaA, opcao}), status(400));
  const final = await turno({texto:"Feed", respostaA});
  assert.equal(final.mensagens.at(-2).alvo, "ad-07");
  assert.match(chamadas[2].partes.contexto, /ad-07/);
  assert.match(chamadas[2].partes.historico, /AD-07/);
  assert.equal(ads.variations.get("ad-07").midLabel1,"Para o feed");
});

test("comparação em leitura, alteração em outra janela e versão desatualizada não gastam um novo turno", async () => {
  const { turno, c, chamadas, ads, eventos } = montar(async a => {
    await a.agir("comparar_variacoes", {ids:["ad-04","ad-01"]});
  });
  const primeira = await turno({texto:"Compare", modo:"Ask"});
  assert.deepEqual(Object.keys(primeira.quadros), ["ad-04","ad-01"]);
  assert.equal(primeira.podeDesfazer, false);
  const opcao = { id:"ad-01", versao:primeira.quadros["ad-01"].versao, mensagemId:primeira.mensagens.at(-1).id };
  for (const invalida of [null, {}, {...opcao, id:".."}, {...opcao, versao:42}, {...opcao, texto:"Nunca vai para o contexto"}]) {
    assert.throws(() => c.enviar({texto:"Teste", opcao:invalida}), status(400));
  }
  assert.throws(() => c.enviar({texto:"Teste", opcao:{...opcao, mensagemId:primeira.mensagens[0].id}}), status(409));
  ads.updateVariation("ad-04", {hookPhrase2:"Mudança alheia"});
  ads.marcarMudanca();
  assert.deepEqual(Object.keys(eventos.at(-1).quadros), ["ad-04"]);
  assert.equal(c.estado().quadros["ad-01"].versao, opcao.versao);
  ads.updateVariation("ad-01", {hookPhrase1:"Gancho manual"});
  ads.marcarMudanca();
  assert.throws(() => c.enviar({texto:"Teste", opcao}), status(409));
  assert.equal(c.estado().mensagens.length, 2);
  ads.deleteVariation("ad-01");
  ads.marcarMudanca();
  assert.equal(eventos.at(-1).quadros["ad-01"], null);
  assert.throws(() => c.enviar({texto:"Teste", opcao}), status(409));
  assert.equal(chamadas.length, 1);
  c.nova();
  assert.deepEqual(c.estado().quadros, {});
});

test("alteração manual durante a resposta impede a IA de sobrescrever a escolha", async () => {
  let resultado;
  const { turno, ads } = montar(async a => {
    if (a.partes.mensagem === "Faça") return criarDois(a);
    ads.updateVariation("ad-07", { hookPhrase1: "Mantém este" });
    ads.marcarMudanca();
    resultado = await a.agir("editar_variacao", {id:"ad-07",mudancas:{hookPhrase1:"Tarde demais"}});
  });
  const r = await turno();
  const opcao = {id:"ad-07", versao:r.quadros["ad-07"].versao, mensagemId:r.mensagens.at(-1).id};
  const final = await turno({texto:"Ajustar", opcao});
  assert.equal(resultado.ok, false);
  assert.equal(final.quadros["ad-07"].gancho, "Mantém este");
});

test("segundo envio e nova conversa durante um turno dão 409", async () => {
  const { c, turno } = montar(pendente);
  const fim = turno();
  assert.throws(() => c.enviar(pedido), status(409));
  assert.throws(() => c.nova(), status(409));
  c.cancelar();
  await fim;
});
test("pergunta vazia, inválida ou acima de 8000 dá 400", () => {
  const { c } = montar();
  for (const texto of ["", "  ", 2, "a".repeat(8001)]) assert.throws(() => c.enviar({ texto }), status(400));
});
test("senha errada e senha expirada não autorizam ações e não vão para o estado", async () => {
  const { c, turno, ads, chamadas } = montar(async a => {
    assert.equal(c.tokenValido(a.token), true);
    await assert.rejects(c.executarAcao("x", "ver_estado", {}), status(403));
    assert.ok(!JSON.stringify([c.estado(), c.exportar()]).includes(a.token));
  });
  await turno();
  const { token } = chamadas[0];
  assert.equal(c.tokenValido(token), false);
  await assert.rejects(c.executarAcao(token, "editar_campanha", { nome: "X" }), status(403));
  assert.equal(ads.versao(), 0);
  assert.ok(!JSON.stringify(c.exportar()).includes(token));
});
test("desfazer volta ao estado original uma vez e informa no contexto seguinte", async () => {
  const { c, turno, ads, chamadas } = montar(criarDois);
  const antes = structuredClone(ads.getState());
  assert.equal((await turno()).podeDesfazer, true);
  assert.equal(c.desfazer(), true);
  assert.deepEqual(ads.getState(), antes);
  assert.equal(c.estado().mensagens.at(-1).desfeito, true);
  assert.equal(c.desfazer(), false);
  await turno();
  assert.match(chamadas[1].partes.contexto, /desfez/);
});
test("edição manual depois da IA desativa o desfazer e informa no contexto", async () => {
  const { c, turno, ads, chamadas } = montar(criarDois);
  await turno();
  ads.updateVariation("ad-01", { hookPhrase1: "Meu" });
  ads.marcarMudanca();
  assert.equal(c.estado().podeDesfazer, false);
  assert.equal(c.desfazer(), false);
  assert.equal(ads.variations.get("ad-01").hookPhrase1, "Meu");
  await turno();
  assert.match(chamadas[1].partes.contexto, /editou à mão/);
});
test("edição à mão durante a resposta também impede desfazer destrutivo", async () => {
  const { c, turno, ads } = montar(async a => {
    await criarDois(a);
    ads.updateVariation("ad-01", { hookPhrase1: "Meu" });
    ads.marcarMudanca();
  });
  await turno();
  assert.equal(c.desfazer(), false);
});
test("turno de leitura não oferece desfazer, mas conta como ação na troca de IA", async () => {
  const { turno } = montar(async a => {
    assert.equal(a.houveAcao(), false);
    await a.agir("ver_estado", {});
    assert.equal(a.houveAcao(), true);
  });
  assert.equal((await turno()).podeDesfazer, false);
});
test("aprovação única exclui, informa a decisão e permite desfazer", async () => {
  const { c, turno, ads, chamadas } = montar(excluir);
  const { pedidos } = await turno();
  assert.equal(pedidos[0].estado, "pendente");
  assert.equal(ads.variations.size, 5);
  const p = c.responderPedido(pedidos[0].id, true);
  await assert.rejects(c.responderPedido(pedidos[0].id, true), status(409));
  assert.equal((await p).estado, "aprovado");
  assert.equal(ads.variations.size, 4);
  assert.ok(c.desfazer());
  assert.equal(ads.variations.size, 5);
  await turno();
  assert.match(chamadas[1].partes.contexto, /aprov/i);
});
test("recusar mantém a variação, e id de pedido inexistente dá 404", async () => {
  const { c, turno, ads } = montar(excluir);
  const { pedidos: [p] } = await turno();
  await assert.rejects(c.responderPedido("nao-existe", true), status(404));
  await assert.rejects(c.responderPedido(p.id, "false"), status(400));
  assert.equal((await c.responderPedido(p.id, false)).estado, "recusado");
  assert.equal(ads.variations.size, 5);
});
test("desfazer cancela exclusão pendente do mesmo turno", async () => {
  const { c, turno } = montar(async a => { await criarDois(a); await excluir(a); });
  const { pedidos: [p] } = await turno();
  assert.ok(c.desfazer());
  await assert.rejects(c.responderPedido(p.id, true), status(409));
});
test("aprovação antiga tem desfazer próprio mesmo após desfazer outra resposta", async () => {
  const { c, turno, ads, eventos } = montar(a => a.partes.mensagem === "Excluir" ? excluir(a) : criarDois(a));
  const { pedidos: [p] } = await turno({ texto: "Excluir" });
  await turno({ texto: "Criar" });
  assert.ok(c.desfazer());
  await c.responderPedido(p.id, true);
  assert.equal(ads.variations.size, 4);
  assert.ok(c.estado().podeDesfazer);
  assert.equal(eventos.at(-1).exclusaoDesfazivel, "AD-03");
  assert.ok(c.desfazer());
  assert.equal(ads.variations.size, 5);
  assert.equal(c.estado().pedidos[0].estado, "desfeito");
  assert.equal(c.desfazer(), false);
});
test("desfazer uma aprovação tardia mantém edições e outros pedidos pendentes", async () => {
  const { c, turno, ads } = montar(async a => {
    if (a.partes.mensagem === "Excluir") return excluir(a);
    await criarDois(a);
    await a.agir("excluir_variacao", { id: "ad-02" });
  });
  const { pedidos: [p] } = await turno({ texto: "Excluir" });
  await turno({ texto: "Criar" });
  await c.responderPedido(p.id, true);
  assert.ok(c.desfazer());
  assert.equal(ads.variations.size, 7);
  assert.equal(c.estado().mensagens.at(-1).desfeito, undefined);
  assert.equal(c.estado().pedidos[1].estado, "pendente");
  assert.equal((await c.responderPedido(c.estado().pedidos[1].id, true)).estado, "aprovado");
});
for (const modo of ["aprovar", "recusar", "desfazer", "nova"]) {
  test("falha no disco ao " + modo + " restaura o histórico e permite nova tentativa", async () => {
    let disco = true;
    const { c, turno, ads } = montar(async a => { await criarDois(a); await excluir(a); }, () => disco);
    const { pedidos: [p] } = await turno();
    const antes = structuredClone(c.estado());
    const variacoes = ads.exportar();
    const executar = async () => modo === "nova" ? c.nova() : modo === "desfazer" ? c.desfazer() :
      c.responderPedido(p.id, modo === "aprovar");
    disco = false;
    await assert.rejects(executar, status(503));
    assert.deepEqual(ads.exportar(), variacoes);
    assert.deepEqual(c.estado(), antes);
    disco = true;
    await executar();
    if (modo === "aprovar") assert.equal(ads.variations.size, 6);
    if (modo === "recusar") assert.equal(c.estado().pedidos[0].estado, "recusado");
    if (modo === "desfazer") assert.equal(ads.variations.size, 5);
    if (modo === "nova") assert.equal(c.estado().mensagens.length, 0);
  });
}
test("guarda apenas 200 mensagens e envia histórico das últimas oito", async () => {
  const { c, turno, chamadas } = montar();
  for (let i = 0; i < 105; i++) await turno({ texto: "Mensagem " + i });
  const hist = chamadas.at(-1).partes.historico;
  assert.equal(hist.split("\n").length, 8);
  assert.match(hist, /^Dono: Mensagem 100/);
  assert.equal(c.exportar().mensagens.length, 200);
});
test("login falhou mas não prende o turno", async () => {
  let primeira = true;
  const { turno } = montar(() => {
    if (primeira) { primeira = false; throw Object.assign(new Error("login"), { motivo: "login" }); }
  });
  assert.match((await turno()).mensagens.at(-1).erro, /não está logada/);
  assert.equal((await turno()).mensagens.at(-1).texto, "Pronto.");
});
test("cancelar aborta, invalida a senha e ignora eventos atrasados", async () => {
  const { c, turno, chamadas } = montar(pendente);
  const fim = turno();
  await esperar(5);
  assert.equal(c.cancelar(), true);
  assert.equal(c.tokenValido(chamadas[0].token), false);
  const msg = (await fim).mensagens.at(-1);
  chamadas[0].aoEvento({ tipo: "texto", delta: "tarde" });
  assert.ok(chamadas[0].sinal.aborted && msg.cancelado);
  assert.equal(msg.texto, "Parei a pedido seu.");
  assert.equal(c.cancelar(), false);
});
test("o chat continua depois de 10 minutos sem sinal e aceita trabalho e resposta mais tarde", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.UTC(2026, 11, 20) });
  const fim = Promise.withResolvers();
  const { c, turno, chamadas } = montar(() => fim.promise);
  const resposta = turno();
  const { token, sinal } = chamadas[0];
  t.mock.timers.tick(63 * 60_000);
  assert.equal(sinal.aborted, false);
  assert.equal(c.tokenValido(token), true);
  assert.equal((await c.executarAcao(token, "ver_estado", {})).ok, true);
  fim.resolve();
  const r = await resposta;
  assert.equal(r.mensagens.at(-1).texto, pronto.texto);
  assert.equal(r.mensagens.at(-1).erro, undefined);
  assert.equal(r.turno, null);
  assert.equal(c.tokenValido(token), false);
});

test("só eventos reais atualizam o último sinal e uma parada antiga não encerra outro pedido", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.UTC(2026, 11, 20) });
  const { c, turno, chamadas, eventos } = montar(pendente);
  const resposta = turno();
  const { token, aoEvento } = chamadas[0];
  const id = c.estado().turno.id;
  const sinal = etapa => {
    const progresso = { etapa, quando: new Date().toISOString() };
    assert.deepEqual(c.estado().rascunho.progresso, progresso);
    assert.deepEqual(eventos.at(-1).progresso, progresso);
  };
  aoEvento({ tipo:"modelo", ia:"claude" });
  sinal("modelo");
  t.mock.timers.tick(94_000);
  await c.executarAcao(token, "ver_estado", {});
  sinal("retorno");
  const antes = c.estado().rascunho.progresso;
  t.mock.timers.tick(506_000);
  assert.deepEqual(c.estado().rascunho.progresso, antes);
  assert.equal(c.cancelar("outro"), false);
  aoEvento({ tipo:"progresso", etapa:"processando", texto:"privado" });
  sinal("processando");
  assert.equal(JSON.stringify(eventos).includes("privado"), false);
  const quantidade = eventos.length;
  for (let i=0; i<100; i++) aoEvento({ tipo:"progresso", etapa:"processando" });
  assert.equal(eventos.length, quantidade);
  t.mock.timers.tick(3000);
  aoEvento({ tipo:"progresso", etapa:"processando" });
  sinal("processando");
  assert.equal(eventos.length, quantidade + 1);
  aoEvento({ tipo:"progresso", etapa:"reconectando", texto:"privado" });
  sinal("reconectando");
  aoEvento({ tipo:"progresso", etapa:"inexistente", texto:"privado" });
  assert.equal(JSON.stringify(eventos).includes("privado"), false);
  aoEvento({ tipo:"texto", delta:"Aqui" });
  sinal("texto");
  assert.equal(c.cancelar(id), true);
  const r = await resposta;
  assert.equal(r.mensagens.at(-1).cancelado, true);
  assert.equal(r.mensagens.at(-1).progresso, undefined);
  const proximo = turno();
  assert.equal(c.cancelar(id), false);
  assert.equal(c.cancelar(c.estado().turno.id), true);
  await proximo;
});
test("retomada mantém mensagens e sessões. Nova conversa limpa ambas", async () => {
  const { c, turno } = montar(criarDois);
  await turno();
  const b = montar();
  b.c.importar(c.exportar());
  assert.deepEqual(b.c.estado().mensagens, c.estado().mensagens);
  assert.equal(b.c.estado().podeDesfazer, false);
  await b.turno();
  assert.equal(b.chamadas[0].sessoes.claude, "s1");
  b.c.nova();
  assert.deepEqual(b.c.estado().mensagens, []);
  assert.deepEqual(b.c.exportar().sessoes, {});
});
test("reinício no meio do turno mantém ações em disco sem resposta presa", async t => {
  const pastaDados = pastaTemporaria(t);
  let liberar;
  const pronta = new Promise(resolve => { liberar = resolve; });
  const a = await apiTeste(t, { pastaDados, rodarIa: async ({ token }) => {
    const r = await a.api("acoes/editar_campanha", { nome: "Alterada" }, "POST", { "X-Estudio-Turno": token });
    liberar(r.status);
    return pendente();
  } });
  assert.equal((await a.api("chat", pedido)).status, 202);
  assert.equal(await pronta, 200);
  // Simula queda abrupta imediatamente depois da ação, sem chance de gravar ao fechar.
  const b = await apiTeste(t, { pastaDados });
  a.router.fechar();
  const estado = await (await b.api("chat")).json();
  assert.equal(estado.turno, null);
  assert.equal(estado.mensagens.at(-1).interrompida, true);
  assert.equal(estado.podeDesfazer, false);
  assert.equal((await (await b.api("state")).json()).campaign.nome, "Alterada");
});
test("API: ponte sem senha e IA em modo rede são recusadas nos dois prefixos", async t => {
  const { api } = await apiTeste(t);
  assert.equal((await api("acoes")).status, 403);
  assert.equal((await api("acoes/ver_estado", {})).status, 403);
  const b = await apiTeste(t, { aberto: true });
  for (const p of ["/api/ads/chat", "/api/studio/chat", "/api/ads/chat/eventos", "/api/ads/acoes", "/api/ads/ias"]) {
    assert.equal((await fetch(b.url + p)).status, 403);
  }
});
test("API: fluxo de eventos acompanha o turno e fecha sem prender o servidor", async t => {
  const { api } = await apiTeste(t, { rodarIa: async ({ aoEvento }) => {
    aoEvento({ tipo: "texto", delta: "Pronto." });
    return pronto;
  } });
  const evento = await api("chat/eventos");
  assert.match(evento.headers.get("content-type"), /event-stream/);
  assert.equal((await api("chat", pedido)).status, 202);
  const leitor = evento.body.pipeThrough(new TextDecoderStream()).getReader();
  let dados = "";
  while (!dados.includes('"fase":"fim"')) dados += (await leitor.read()).value;
  await leitor.cancel();
  assert.match(dados, /"delta":"Pronto\."/);
  assert.equal((await (await api("chat")).json()).mensagens.length, 2);
});

test("Planejar e Consultar preservam a campanha mesmo com seleção automática", async () => {
  for (const modo of ["Plan", "Ask"]) {
    const { turno, chamadas, ads } = montar(async ({ agir }) => {
      await assert.rejects(agir("editar_campanha", { nome: "Indevido" }), status(403));
    });
    const antes = ads.versao();
    const final = await turno({ ...pedido, modo });
    assert.equal(final.mensagens.at(-1).erro, undefined);
    assert.equal(ads.versao(), antes);
    assert.deepEqual(chamadas[0].ferramentas, ["ver_estado", "ver_variacao", "comparar_variacoes", "listar_opcoes", "perguntar", "solicitar_briefing"]);
    assert.match(chamadas[0].partes.contexto, /sem alterar o projeto/);
  }
});

test("uma pergunta aguarda o próximo turno, aceita texto livre e recusa respostas antigas", async () => {
  const opcoes = ["Visitas", "Vendas"];
  const { c, turno, chamadas } = montar(async ({ agir, partes }) => {
    if (partes.mensagem !== "Faça") return;
    const r = await agir("perguntar", { pergunta: "Qual é o objetivo?", opcoes });
    assert.ok(r.ok);
    await assert.rejects(agir("editar_campanha", { nome: "Pendente" }), status(409));
  });
  assert.throws(() => c.enviar({ ...pedido, modo: "invalido" }), status(400));
  const estado = await turno(pedido);
  assert.equal(estado.mensagens.at(-1).erro, undefined);
  const a = estado.mensagens.at(-1).atividades[0];
  assert.deepEqual(a.escolha.opcoes, opcoes);
  assert.equal(c.exportar().mensagens.at(-1).atividades[0].escolha.pergunta, "Qual é o objetivo?");
  const resposta = { texto: "Inscrições no grupo", respostaA: a.id };
  await turno(resposta);
  assert.match(chamadas[1].partes.contexto, /Qual é o objetivo/);
  assert.throws(() => c.enviar(resposta), status(409));
});

test("pergunta incompleta não bloqueia o turno", async () => {
  const { turno } = montar(async ({ agir }) => {
    for (const opcoes of [undefined, ["A"], ["A", " a "], ["A", " "], ["A", {}], Array(6).fill("A")]) {
      assert.equal((await agir("perguntar", { pergunta: "Destino?", opcoes })).ok, false);
    }
    assert.ok((await agir("ver_estado", {})).ok);
  });
  const { mensagens } = await turno(pedido);
  assert.equal(mensagens.at(-1).erro, undefined);
  assert.match(mensagens.at(-1).atividades.at(-1).resumo, /consultadas/);
});

test("responder sim no chat não concede autorização para excluir", async () => {
  const { c, turno, ads } = montar(async ({ agir, partes }) => {
    if (partes.mensagem !== pedido.texto) return;
    await excluir({ agir });
    await agir("perguntar", { pergunta: "Comparar também as aberturas?", opcoes: ["Sim", "Não"] });
  });
  const { pedidos: [exclusao], mensagens } = await turno();
  const pergunta = mensagens.at(-1).atividades.at(-1);
  assert.throws(() => c.enviar({ respostaA: exclusao.id, texto: "Sim" }), status(409));
  await assert.rejects(c.responderPedido(pergunta.id, true), status(404));
  const resposta = { texto: "Sim", respostaA: pergunta.id };
  await turno(resposta);
  assert.throws(() => c.enviar(resposta), status(409));
  await turno({ texto: "sim" });
  assert.equal(c.estado().pedidos[0].estado, "pendente");
  assert.ok(ads.variations.has("ad-03"));
  await c.responderPedido(exclusao.id, false);
  assert.ok(ads.variations.has("ad-03"));
});

const teste2D = "quero um video em 2D algo de 5 segundos de teste";
const lista2D = {
  titulo: "Teste em 2D de cinco segundos",
  perguntas: [
    { pergunta: "O que deve se mover?", opcoes: ["Um círculo", "Uma palavra"] },
    { pergunta: "Quais movimentos combinar?", opcoes: ["Giro", "Salto", "Deslize"], multipla: true },
    { pergunta: "Qual texto aparece no fim?" },
  ],
};
test("o pedido chega antes do cartão e o briefing da IA volta em uma única resposta", async () => {
  const { c, turno, chamadas, eventos } = montar(async ({ partes, agir }) => {
    if (partes.mensagem !== teste2D) return;
    const chamada = agir("solicitar_briefing", lista2D);
    await assert.rejects(agir("editar_campanha", { nome: "Tarde" }), status(409));
    assert.ok((await chamada).ok);
    await assert.rejects(agir("perguntar", { pergunta: "Mais?", opcoes: ["A", "B"] }), status(409));
  });
  const estado = await turno({ texto: teste2D });
  assert.equal(chamadas[0].partes.mensagem, teste2D);
  assert.match(chamadas[0].partes.contexto, /solicitar_briefing/);
  const m = estado.mensagens.at(-1);
  assert.equal(m.erro, undefined);
  const a = m.atividades[0];
  assert.equal(a.escolha.titulo, lista2D.titulo);
  assert.deepEqual(a.escolha.perguntas.at(-1).opcoes, []);
  assert.deepEqual(eventos.find(e => e.tipo === "atividade" && e.fase === "fim").escolha, a.escolha);
  const resposta = { respostaA: a.id, respostas: ["Uma palavra", ["Giro", "Salto"], "  fim  "] };
  for (const respostas of [[], ["A"], ["A", ["Giro", "Giro"], null], [null, ["Voar"], null],
    [["Um círculo"], null, null], [null, null, { texto: "sim" }], ["x".repeat(281), null, null]]) {
    assert.throws(() => c.enviar({ ...resposta, respostas }), status(400));
  }
  for (const extras of [{ texto: "ignorar" }, { briefing: true }, { opcao: {} }, { respostaA: undefined }]) {
    assert.throws(() => c.enviar({ ...resposta, ...extras }), status(400));
  }
  assert.equal(chamadas.length, 1);
  const fim = await turno(resposta);
  assert.equal(chamadas.length, 2);
  assert.match(chamadas[1].partes.historico, /5 segundos de teste/);
  assert.match(chamadas[1].partes.mensagem, /O que deve se mover\? — Uma palavra\nQuais movimentos combinar\? — Giro, Salto\nQual texto aparece no fim\? — fim/);
  assert.equal(fim.mensagens.at(-2).respostaA, a.id);
  assert.throws(() => c.enviar(resposta), status(409));
});

test("briefing explícito protege a coleta e preserva o modo original após recarregar", async () => {
  for (const modo of ["Ask", "Plan", "Build"]) {
    const { c, turno } = montar(async ({ agir, ferramentas, partes }) => {
      assert.ok(ferramentas.includes("solicitar_briefing"));
      assert.match(partes.contexto, /pediu um briefing/);
      await assert.rejects(agir("editar_campanha", { nome: "Antes" }), status(403));
      await agir("solicitar_briefing", { perguntas: [{ pergunta: "Qual é o nome da faixa?" }] });
    });
    const { mensagens } = await turno({ modo, texto: "Música", briefing: true });
    assert.equal(mensagens.at(-1).erro, undefined);
    const id = mensagens.at(-1).atividades[0].id;
    const outro = montar(async ({ ferramentas }) => assert.equal(ferramentas.includes("editar_campanha"), modo === "Build"));
    outro.c.importar(JSON.parse(JSON.stringify(c.exportar())));
    const fim = await outro.turno({ respostaA: id, respostas: [null] });
    assert.equal(fim.mensagens.at(-1).erro, undefined);
    assert.match(outro.chamadas[0].partes.mensagem, /critério da IA/);
  }
});

test("a IA pode responder direto ou corrigir um cartão inválido no mesmo turno", async () => {
  const { turno, c } = montar(async ({ agir }) => {
    for (const perguntas of [[], null, [null], Array(7).fill({ pergunta: "X" }), [{ pergunta: " " }],
      [{ pergunta: "X", opcoes: ["A"] }], [{ pergunta: "X", opcoes: ["a", " A "] }],
      [{ pergunta: "X", multipla: true }], [{ pergunta: "X", acao: "editar" }],
      [{ pergunta: "X" }, { pergunta: " x " }]]) {
      assert.equal((await agir("solicitar_briefing", { perguntas })).ok, false);
    }
    assert.ok((await agir("ver_estado", {})).ok);
  });
  assert.throws(() => c.enviar({ texto: "teste", briefing: "sim" }), status(400));
  const m = (await turno({ texto: teste2D })).mensagens.at(-1);
  assert.equal(m.erro, undefined);
  assert.ok(!m.atividades.some(a => a.escolha));
});

test("o briefing acompanha o vídeo marcado e não vale para uma versão que mudou", async () => {
  const { c, turno, ads } = montar(async a => {
    if (a.partes.mensagem === pedido.texto) return criarDois(a);
    return a.agir("solicitar_briefing", lista2D);
  });
  const lote = await turno();
  const alvo = { id: "ad-06", mensagemId: lote.mensagens.at(-1).id, versao: lote.quadros["ad-06"].versao };
  const m = (await turno({ texto: teste2D, opcao: alvo })).mensagens.at(-1);
  const a = m.atividades.at(-1);
  assert.deepEqual(a.opcao, alvo);
  const resposta = { respostaA: a.id, respostas: ["Um círculo", ["Salto"], null] };
  const outra = montar();
  outra.ads.importar(ads.exportar());
  outra.c.importar(c.exportar());
  assert.equal((await outra.turno(resposta)).mensagens.at(-2).alvo, alvo.id);
  ads.updateVariation(alvo.id, { hookPhrase1: "Outro gancho" });
  ads.marcarMudanca();
  assert.throws(() => c.enviar(resposta), status(409));
});

test("o briefing não permite que a resposta altere uma permissão original de leitura", async () => {
  const { turno, chamadas } = montar(async a => {
    if (a.partes.mensagem === pedido.texto) return a.agir("solicitar_briefing", lista2D);
    await assert.rejects(a.agir("excluir_variacao", { id: "ad-03" }), status(403));
  });
  const selecao = { ia: "claude", modelo: "", esforco: "", permissao: "leitura" };
  const { mensagens } = await turno({ ...pedido, selecao });
  const respostaA = mensagens.at(-1).atividades.at(-1).id;
  const final = await turno({ respostaA, respostas: ["Sim", null, null], modo: "Build" });
  assert.equal(final.mensagens.at(-1).erro, undefined);
  assert.ok(!chamadas[1].ferramentas.includes("editar_variacao"));
});

test("o planejamento da produção não aparece nem executa em um turno comum", async () => {
  const { c, turno, chamadas } = montar(async ({ agir }) => {
    assert.equal((await agir("planejar_producao", {})).ok, false);
  });
  await turno();
  assert.equal(chamadas[0].ferramentas.includes("planejar_producao"), false);
  assert.equal(c.ferramentasPermitidas().some(a => a.nome === "planejar_producao"), false);
  assert.throws(() => c.enviar({ ...pedido, producao: true }), status(403));
  assert.throws(() => c.enviar({ ...pedido, retomar: { producaoId: randomUUID(), revisao: 1 } }), status(403));
  assert.equal(c.estado().turno, null);
  assert.equal(c.lerProducao(), null);
});

const lerPrompt = nome => fs.readFileSync(new URL(nome, import.meta.url), "utf8");
const sha = texto => createHash("sha256").update(texto.replace(/\r/g, "").trim()).digest("hex");

test("a regra de aplicar_skill cabe nos prompts e o padrão anterior continua migrando", () => {
  const pt = lerPrompt("./ia/instrucoes.md"), en = lerPrompt("./ia/instrucoes.en.md");
  assert.match(pt, /^22\. .*aplicar_skill só .*lista/m);
  assert.match(en, /^22\. .*aplicar_skill only .*listed/m);
  for (const texto of [pt, en]) {
    assert.ok(texto.length <= 8000, "o padrão precisa continuar editável no limite de 8.000 caracteres");
    assert.match(texto, /rascunho|draft/);
    assert.match(texto, /cinetic-studio/);
  }
  const antes = lerPrompt("./ia/fixtures/instrucoes-padrao-anterior-skills.md");
  assert.equal(sha(antes), "e9a2ef7716995e2de463e89fd56c08db9bd529cb06598588369fadfe2b338dbc");
  assert.ok(padroesAnteriores.has(sha(antes)));
  assert.notEqual(sha(pt), sha(antes));
  assert.equal(padroesAnteriores.has(sha(pt)), false);
  for (const texto of [antes, antes.replace(/\r/g, ""), antes.replace(/\r?\n/g, "\r\n")]) {
    const ia = criarIa({ adaptadores: {} });
    try {
      ia.importar({ instrucoes: texto });
      assert.equal(ia.exportar().restaurarInstrucoes, true);
      assert.equal(ia.exportar().instrucoes, undefined);
    } finally { ia.fechar(); }
  }
  const ia = criarIa({ adaptadores: {} });
  try {
    ia.importar({ instrucoes: antes + "\nMinha regra extra." });
    assert.equal(ia.exportar().instrucoes, antes + "\nMinha regra extra.");
  } finally { ia.fechar(); }
});

test("falha ao gravar o primeiro plano encerra o turno sem repetir o pedido ou criar prévia", async () => {
  let gravacoes = 0;
  const { turno, c, chamadas, eventos, ads } = montar(async ({agir, sinal}) => {
    await agir("planejar_producao", pedidoOrbital());
    if (!sinal.aborted) await agir("planejar_producao", pedidoOrbital());
  }, () => ++gravacoes !== 2, {direcao:true});
  const campanha = ads.exportar();
  const {mensagens} = await turno({...pedido, producao:true});
  const fim = mensagens.at(-1);
  assert.equal(chamadas[0].sinal.reason, "disco");
  assert.equal(fim.atividades.length, 1);
  assert.equal(fim.atividades[0].ok, false);
  assert.match(fim.atividades[0].erro, /disco/);
  assert.match(fim.erro, /disco/);
  assert.equal(fim.proposta, undefined);
  assert.equal(c.lerProducao(), null);
  assert.deepEqual(ads.exportar(), campanha);
  assert.equal(eventos.filter(e=>e.tipo === "atividade" && e.fase === "fim").length, 1);
  assert.equal(gravacoes, 3);
});

test("um endereço recusado na legenda orienta a correção sem expor o caminho nem alterar a arte", async () => {
  let tentativas;
  const { turno, c } = montar(async ({agir}) => {
    await agir("planejar_producao", pedidoOrbital());
    tentativas = [];
    for (const texto of ["Veja https://example.org/particular", "Veja C:/privado/exemplo.mp4"]) {
      tentativas.push(await agir("editar_cena", {id:"novo",cenaId:"c1",mudancas:{texto}}));
    }
    await agir("editar_cena", {id:"novo",cenaId:"c2",mudancas:{texto:"Hoje, 21h"}});
  }, undefined, {direcao:true});
  const {mensagens} = await turno({...pedido, producao:true});
  assert.equal(tentativas?.length, 2);
  for (const t of tentativas) {
    assert.equal(t.ok, false);
    assert.match(t.erro, /endereços ou caminhos/);
    assert.doesNotMatch(t.proximo_passo, /menor/);
  }
  assert.doesNotMatch(JSON.stringify(mensagens), /particular|privado\//);
  assert.deepEqual(c.lerProducao().entrada.plano.cenas.map(x=>x.texto), ["Noite Orbital","Hoje, 21h"]);
});
