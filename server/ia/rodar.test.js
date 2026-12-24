import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { apiTeste, pastaTemporaria } from "../apoioTeste.js";
import { estadoClaude, traduzirClaude } from "./claude.js";
import { estadoCodex, traduzirCodex } from "./codex.js";
import { adicionais } from "./outros.js";
import { consultar } from "./ambiente.js";
import { classificarErro, ErroIa, rodarCli } from "./rodar.js";
import { criarIa } from "./index.js";

const arquivo = nome => path.join(import.meta.dirname, "fixtures", nome + ".jsonl");
const linhas = nome => readFileSync(arquivo(nome), "utf8").trim().split("\n").map(l => JSON.parse(l));
const auxiliar = path.join(import.meta.dirname, "cli-de-mentira.js");
const cli = (modo, mais = {}) => rodarCli({
  cmd: process.execPath, args: [auxiliar, modo], entrada: "Oi", traduzir: traduzirCodex, aoEvento() {}, ...mais,
});
const falha = motivo => e => e instanceof ErroIa && e.motivo === motivo;
for (const [id, traduzir] of [["claude", traduzirClaude], ["codex", traduzirCodex]]) {
  for (const [nome, resposta] of [["turno", "pronto"], ["retomada", "ok"]]) {
    test(id + ": sessão, texto e fim da amostra " + nome, () => {
      const evs = linhas(id + "-" + nome).map(traduzir).filter(Boolean);
      assert.equal(evs[0].tipo, "sessao");
      assert.ok(evs[0].id);
      assert.equal(evs.filter(e => e.tipo === "texto").map(e => e.delta).join(""), resposta);
      assert.equal(evs.at(-1).tipo, "fim");
    });
  }
  test(id + ": ignora eventos desconhecidos", () => {
    for (const o of [null, {}, { type: "novidade" }]) assert.equal(traduzir(o), null);
  });
}
test("separa erros de autenticação, cota e execução", () => {
  for (const m of ["login", "NOT LOGGED IN", "authentication", "unauthorized", "401"]) assert.equal(classificarErro(m), "login");
  for (const m of ["Usage limit", "Rate limit", "quota", "429"]) assert.equal(classificarErro(m), "cota");
  assert.equal(classificarErro("erro"), "outro");
});
test("rodarCli junta uma linha partida dentro de um caractere e ignora lixo", async () => {
  const eventos = [];
  assert.equal((await cli("partida", { aoEvento: e => eventos.push(e) })).texto, "Ação");
  assert.deepEqual(eventos, [{ tipo: "texto", delta: "Ação" }]);
});
test("rodarCli devolve a sessão e o texto final sem duplicar deltas", async () => {
  const r = await cli("amostra", { args: [auxiliar, "amostra", arquivo("claude-turno")], traduzir: traduzirClaude });
  assert.equal(r.sessaoId, linhas("claude-turno")[0].session_id);
  assert.equal(r.texto, "pronto");
});
test("Codex mostra andamento ao vivo e guarda só a resposta final após a ferramenta", async () => {
  const eventos = [];
  const r = await cli("amostra", { args: [auxiliar, "amostra", arquivo("codex-andamento")],
    aoEvento: e => eventos.push(e.delta) });
  assert.equal(r.texto, "pronto.");
  assert.equal(eventos.join(""), "Vou consultar a campanha.\n\npronto.");
});
test("Codex não confirma um turno que só tem aviso de andamento", async () => {
  await assert.rejects(cli("so-andamento"), falha("outro"));
  assert.equal((await cli("so-andamento", { temCartao: () => true })).texto, "");
  await assert.rejects(cli("sem-fim", { temCartao: () => true }), falha("outro"));
});
test("rodarCli identifica programa ausente, cota e login", async () => {
  await assert.rejects(cli("x", { cmd: "nao-existe-cli-para-teste-2345" }), falha("ausente"));
  await assert.rejects(cli("falha-cota"), falha("cota"));
  await assert.rejects(cli("falha-login"), falha("login"));
});
test("erro de processo não expõe a saída privada nem aceita uma execução incompleta", async () => {
  await assert.rejects(cli("falha-privada"), e => falha("outro")(e) && !/privado|@/.test(e.message));
  await assert.rejects(cli("sem-fim"), falha("outro"));
});
test("chamada MCP recusada não aceita sucesso fictício no texto da IA", async () => {
  await assert.rejects(cli("falsa-vitoria"), /ferramenta|ação/);
});
test("Codex preserva a correção da ação recusada no mesmo turno, sem aceitar uma falsa vitória", async t => {
  const pasta = pastaTemporaria(t);
  const resposta = (tool, ok, extra = {}) => ({
    type: "item.completed",
    item: {
      type: "mcp_tool_call", server: "estudio", tool, status: ok ? "completed" : "failed", error: null,
      result: { content: [{ type: "text", text: JSON.stringify(ok ? {ok} :
        {ok, erro:"Valor inválido", proximo_passo:"Corrija o campo."}) }],
        structured_content: ok ? null : {recusaDoEstudio:true} },
      ...extra,
    },
  });
  const recusada = resposta("editar_cena", false);
  const corrigida = resposta("editar_cena", true);
  let n = 0;
  function simular(itens, eventos = [], mais = {}) {
    const p = path.join(pasta, "saida-" + ++n + ".jsonl");
    writeFileSync(p, [...itens, {type:"item.completed",item:{type:"agent_message",text:"Feito"}},
      {type:"turn.completed"}].map(x=>JSON.stringify(x)).join("\n"));
    return cli("amostra", {args:[auxiliar, "amostra", p], aoEvento:e=>eventos.push(e), ...mais});
  }
  const naCena = (ok, id, cenaId, cor) => resposta("programar_cena", ok, {
    arguments: { id, cenaId, formas: [{ cor }] },
  });
  const c1 = naCena(false,"novo","c1","#AA1100"), c2 = naCena(false,"novo","c2","#BB2200");
  const acerto1 = naCena(true,"novo","c1","#CC3300"), acerto2 = naCena(true,"novo","c2","#DD4400");
  const eventosAlvos = [];
  assert.equal((await simular([c1,c2,acerto2,acerto1], eventosAlvos)).texto, "Feito");
  assert.deepEqual(eventosAlvos, [{tipo:"texto", delta:"Feito"}]);
  const eventos = [];
  const r = await simular([recusada, resposta("ver_estado",true), recusada, corrigida],eventos);
  assert.equal(r.texto, "Feito");
  assert.deepEqual(eventos, [{tipo:"texto", delta:"Feito"}]);
  const consulta = resposta("ler_skill", false, {result:{structured_content:{recusaDoEstudio:true, leitura:true}}});
  assert.equal((await simular([consulta, resposta("ver_estado", true), corrigida])).texto, "Feito");
  const ajuste = (ok, campos) => resposta("ajustar_montagem", ok, {arguments:{id:"novo", ...campos}});
  const duracao = ajuste(false, {segundos:999}), formato = ajuste(true, {formato:"4:5"});
  assert.equal((await simular([duracao, formato, ajuste(true, {segundos:5})])).texto, "Feito");
  assert.equal((await simular([duracao, ajuste(true, {segundos:5, formato:"4:5"})])).texto, "Feito");
  const semCena = naCena(false,"novo",undefined,"#AA1100");
  const foraDoAlvo = resposta("programar_cena", false, {arguments:{id:"novo", cenaId:"c9"},
    result:{structured_content:{recusaDoEstudio:true, motivoRecusa:"cena_alvo"}}});
  for (const itens of [[semCena, acerto1], [ajuste(false, {duracao:5}), ajuste(true, {segundos:5})]])
    assert.equal((await simular(itens)).texto, "Feito");
  // Com cartão aberto a pessoa decide antes; o texto depois da recusa continua retido.
  assert.equal((await simular([recusada], [], {temCartao: () => true})).texto, "");
  await assert.rejects(simular([recusada], [], {temCartao: () => false}), /ferramenta|ação/);
  // O cartão não encobre falha da própria ponte.
  await assert.rejects(simular([resposta("editar_cena",false,{result:null})], [], {temCartao: () => true}), /ferramenta|ação/);
  for (const itens of [
    [semCena], [foraDoAlvo, acerto2],
    [duracao, formato], [recusada, consulta, formato], [ajuste(false, {removerCena:"c1"}), ajuste(true, {removerCena:"c2"})],
    [c1, acerto2], [c1, c2, acerto2], [c1, naCena(true,"outro","c1","#CC3300")],
    [recusada], [recusada, resposta("ver_estado",true)], [corrigida,recusada],
    [recusada,resposta("programar_cena",false),corrigida],
    [resposta("editar_cena",false,{error:{message:"sem transporte"}}),corrigida],
    [resposta("editar_cena",false,{result:null}),corrigida],
    [resposta("editar_cena",false,{server:"fora"}),corrigida],
  ]) {
    const recebidos = [];
    await assert.rejects(simular(itens, recebidos), /ferramenta|ação/);
    assert.deepEqual(recebidos, []);
  }
});
test("Codex conclui após reconexão sem reenviar o pedido ou divulgar o motivo privado", async t => {
  const arquivo = path.join(pastaTemporaria(t), "reconexao.jsonl");
  const aviso = { type: "error", message: "Reconnecting... 1/5 (429 privado)" };
  const texto = { type: "item.completed", item: { type: "agent_message", text: "Feito" } };
  const fim = { type: "turn.completed" };
  const linhas = (...itens) => writeFileSync(arquivo, itens.map(x => JSON.stringify(x)).join("\n"));
  const b = adaptador("codex");
  b.args = () => [auxiliar, "amostra", arquivo];
  const { ia, enviar, ev } = montar(t, adaptador("claude"), b);
  ia.salvarConfig({ ordem: ["codex", "claude"] });
  linhas(aviso, { type: "error", error: { message: "Reconnecting… 2/5 (429 privado)" } }, texto, fim);
  const r = await enviar();
  assert.equal(r.ia, "codex");
  assert.equal(r.texto, "Feito");
  assert.deepEqual(ev.filter(e => e.tipo === "modelo").map(e => e.ia), ["codex"]);
  assert.equal(ev.filter(e => e.etapa === "reconectando").length, 2);
  assert.doesNotMatch(JSON.stringify(ev), /privado|429|1\/5/);
  linhas(aviso, fim);
  assert.equal((await enviar({ temCartao: () => true })).ia, "codex");
});
test("reconexão não apaga falha da ponte, erro final, fim ausente, só andamento ou saída anormal", async t => {
  const arquivo = path.join(pastaTemporaria(t), "falha.jsonl");
  const aviso = { type: "error", message: "Reconnecting... 1/5 (429 privado)" };
  const texto = { type: "item.completed", item: { type: "agent_message", text: "Feito" } };
  const fim = { type: "turn.completed" };
  const ensaiar = (itens, codigo = 0, extras = {}) => {
    writeFileSync(arquivo, itens.map(x => JSON.stringify(x)).join("\n"));
    return cli("amostra", { args: ["-e",
      "process.exitCode = " + codigo + "; process.stdout.write(require('fs').readFileSync(process.argv[1]))", arquivo], ...extras });
  };
  const recusa = { type:"item.completed", item:{ type:"mcp_tool_call", tool:"editar_cena", server:"estudio",
    status:"failed", result:{structured_content:{recusaDoEstudio:true}} } };
  await assert.rejects(ensaiar([recusa, aviso, texto, fim]), /ferramenta/);
  await assert.rejects(ensaiar([aviso, {type:"turn.failed", error:{message:"401"}}, texto, fim]), falha("login"));
  await assert.rejects(ensaiar([{type:"error", message:"sem resposta"}, aviso, texto, fim]), falha("outro"));
  await assert.rejects(ensaiar([aviso, {type:"error", message:"Reconnecting failed"}, texto, fim]), falha("outro"));
  await assert.rejects(ensaiar([aviso, texto]), ErroIa);
  await assert.rejects(ensaiar([aviso, { ...texto, item: { ...texto.item, phase:"commentary" } }, fim]), ErroIa);
  await assert.rejects(ensaiar([aviso, texto, fim], 7), ErroIa);
  const saidas = [];
  await ensaiar([aviso, texto, fim], 0, { aoFechar: n => saidas.push(n) });
  await assert.rejects(ensaiar([texto, fim], 7, { aoFechar: n => saidas.push(n) }), ErroIa);
  assert.deepEqual(saidas, [0, 7]);
});
test("Codex interrompe ferramentas externas já no primeiro aviso e não repassa a saída", async () => {
  for (const type of ["item.started", "item.updated", "item.completed"]) {
    for (const item of [
      { type: "command_execution" }, { type: "file_change" }, { type: "web_search" },
      { type: "collab_tool_call" }, { type: "image_generation" }, { type: "view_image" },
      { type: "mcp_tool_call", server: "externo" }, { type: "mcp_tool_call" },
    ]) assert.deepEqual(traduzirCodex({ type, item }), { tipo: "erro", mensagem: "ponte", parar: true });
    assert.equal(traduzirCodex({ type, item: { type: "mcp_tool_call", server: "estudio", tool: "ver_estado" } }), null);
  }
  const eventos = [];
  await assert.rejects(cli("fora-da-ponte", { aoEvento: e => eventos.push(e) }), /ferramenta/);
  assert.deepEqual(eventos, []);
});
for (const id of ["opencode", "kiro"]) {
  test(id + " aceita só texto, recusa permissões e interrompe atividades de ferramentas", async () => {
    const simular = tipo => adicionais[id].rodar({
      cwd: ".", entrada: "Oi", instrucoes: "", modelo: "teste", aoEvento() {},
      transporte: async ({ notificar }, executar) => executar({ pedir: async metodo => {
        if (metodo === "initialize") return {};
        if (metodo === "session/new") return { sessionId: "atual", configOptions: [{ id: "model", currentValue: "teste" }] };
        assert.equal(metodo, "session/prompt");
        assert.deepEqual(notificar({ method: "session/request_permission", params: {} }), { outcome: { outcome: "cancelled" } });
        const enviar = (sessionUpdate, sessionId = "atual") => notificar({ method: "session/update",
          params: { sessionId, update: { sessionUpdate, content: { type: "text", text: "ok" } } } });
        enviar("tool_call", "outra");
        enviar(tipo);
        return { stopReason: "end_turn" };
      } }),
    });
    assert.deepEqual(await simular("agent_message_chunk"), { texto: "ok" });
    for (const tipo of ["tool_call", "tool_call_update"]) await assert.rejects(simular(tipo), /ferramenta/);
  });
}
test("rodarCli encerra um processo travado em menos de 2 segundos", async () => {
  const ac = new AbortController();
  const inicio = Date.now();
  const p = cli("travada", { sinal: ac.signal });
  setTimeout(() => ac.abort(), 100);
  await assert.rejects(p, e => falha("outro")(e) && e.message === "cancelado");
  assert.ok(Date.now() - inicio < 2000);
  await assert.rejects(cli("travada", { sinal: ac.signal }), falha("outro"));
});

function adaptador(id, modo = "eco", estado = {}) {
  return {
    cmd: process.execPath,
    estado: async () => ({ id, nome: id === "claude" ? "Claude Code" : "Codex", versao: "1.0.0",
      instalada: true, logada: true, metodo: "assinatura", plano: null, ...estado }),
    args: () => [auxiliar, modo], traduzir: traduzirCodex,
  };
}
function montar(t, a = adaptador("claude"), b = adaptador("codex")) {
  const pastaDados = pastaTemporaria(t);
  const ia = criarIa({ pastaDados, urlEstudio: "http://127.0.0.1:3000", adaptadores: { claude: a, codex: b } });
  const ev = [];
  const enviar = (mais = {}) => ia.rodar({ partes: { contexto: "DADOS", historico: "ANTES", mensagem: "AGORA" },
    sessoes: {}, token: "temporario", houveAcao: () => false, aoEvento: e => ev.push(e), sinal: new AbortController().signal, ...mais });
  return { ia, ev, enviar, pastaDados };
}
test("ordem, retomada e histórico só para nova sessão da IA", async t => {
  const { ia, enviar } = montar(t);
  const r = await enviar();
  assert.equal(r.ia, "claude");
  assert.equal(r.sessaoId, "sessao-teste");
  assert.match(r.texto, /DADOS.*ANTES.*AGORA/s);
  assert.doesNotMatch((await enviar({ sessoes: { claude: r.sessaoId } })).texto, /ANTES/);
  ia.salvarConfig({ ordem: ["codex", "claude"] });
  assert.equal((await enviar()).ia, "codex");
});
test("Parar cancela a consulta de login do turno e mantém a consulta da tela independente", async t => {
  const ac = new AbortController();
  const sinais = [];
  const a = adaptador("claude");
  const original = a.estado;
  a.estado = async (executar, sinal) => {
    sinais.push(sinal);
    return original();
  };
  const { ia, enviar } = montar(t, a);
  await ia.estado();
  const processamento = enviar({ sinal: ac.signal });
  ac.abort();
  await assert.rejects(processamento, falha("outro"));
  // O painel agora pode cancelar sua própria verificação ao atualizar um perfil.
  assert.notEqual(sinais[0], ac.signal);
  assert.equal(sinais[0].aborted, false);
  assert.equal(sinais[1], ac.signal);
});
for (const estado of [estadoClaude, estadoCodex]) {
  test(estado.name + " não consulta o login se a versão já foi cancelada", async () => {
    let chamadas = 0;
    const ac = new AbortController();
    const resposta = await estado(async () => {
      chamadas++;
      ac.abort();
      return { codigo: 0, saida: "1.2.3" };
    }, ac.signal);
    assert.equal(chamadas, 1);
    assert.equal(resposta.logada, false);
  });
}
test("a consulta da CLI encerra um processo em curso ao cancelar", async () => {
  const ac = new AbortController();
  const inicio = Date.now();
  const p = consultar(process.execPath, ["-e", "setTimeout(() => console.log('fim'), 2500)"], ac.signal);
  setTimeout(() => ac.abort(), 100);
  const consulta = await p;
  assert.notEqual(consulta.codigo, 0);
  assert.ok(Date.now() - inicio < 2000);
});
test("cota esgotada troca de IA com aviso antes da primeira ação", async t => {
  const { enviar, ev } = montar(t, adaptador("claude", "falha-cota"));
  assert.equal((await enviar()).ia, "codex");
  assert.ok(ev.some(e => e.tipo === "aviso" && /cota.*Codex/.test(e.texto)));
});
test("não troca depois de uma ação ou em erro genérico", async t => {
  await assert.rejects(montar(t, adaptador("claude", "falha-cota")).enviar({ houveAcao: () => true }), falha("cota"));
  await assert.rejects(montar(t, adaptador("claude", "falha-privada")).enviar(), falha("outro"));
});
test("pula login ausente com aviso e não usa chave da CLI sem consentimento", async t => {
  for (const estado of [{ logada: false }, { metodo: "chave" }, { instalada: false }]) {
    const { enviar, ev } = montar(t, adaptador("claude", "eco", estado));
    assert.equal((await enviar()).ia, "codex");
    assert.ok(ev.some(e => e.tipo === "aviso"));
  }
});
test("nenhuma IA disponível leva a erro de ausência", async t => {
  const off = { instalada: false, logada: false };
  await assert.rejects(montar(t, adaptador("claude", "eco", off), adaptador("codex", "eco", off)).enviar(), falha("ausente"));
});
test("não usa uma leitura de login antiga para iniciar nova cobrança", async t => {
  const a = adaptador("claude");
  const { ia, enviar } = montar(t, a);
  assert.equal((await ia.estado())[0].metodo, "assinatura");
  a.estado = adaptador("claude", "eco", { metodo: "chave" }).estado;
  assert.equal((await ia.estado())[0].metodo, "assinatura");
  assert.equal((await enviar()).ia, "codex");
  assert.equal((await ia.estado(true))[0].metodo, "chave");
});
test("configuração inválida é recusada por inteiro", t => {
  const { ia } = montar(t);
  const original = ia.config();
  for (const ruim of [{ ordem: ["claude", "claude"] }, { ordem: [] }, { codex: { esforco: "max" } },
    { claude: { modelo: "abc && x" } }, { claude: { modelo: "--help" } }, { claude: { modelo: "x".repeat(81) } },
    { claude: { esforco: "xxx" } }, { claude: { acesso: "api" } }, { codex: { acesso: "chave" } },
    { instrucoes: "a".repeat(8001) }, { claude: null }, { chave: "x" }]) {
    assert.throws(() => ia.salvarConfig(ruim));
    assert.deepEqual(ia.config(), original);
  }
});
test("instruções persistem e voltam ao padrão nos dois arquivos", t => {
  const { ia, pastaDados } = montar(t);
  const padrao = ia.config().instrucoes;
  const original = ia.exportar();
  assert.ok(original.restaurarInstrucoes && !("instrucoes" in original));
  assert.match(padrao, /solicitar_briefing/);
  ia.salvarConfig({ instrucoes: "Novas instruções" });
  for (const f of ["AGENTS.md", "instrucoes.md"]) assert.equal(readFileSync(path.join(pastaDados, "ia", f), "utf8"), "Novas instruções");
  const b = montar(t).ia;
  b.importar(ia.exportar());
  assert.equal(b.config().instrucoes, "Novas instruções");
  b.salvarConfig({ restaurarInstrucoes: true });
  assert.equal(b.config().instrucoes, padrao);
  ia.importar(original);
  assert.equal(ia.config().instrucoes, padrao);
});
test("rotas de IAs filtram campos privados, validam e persistem a ordem", async t => {
  const pastaDados = pastaTemporaria(t);
  const opcoes = { pastaDados, adaptadores: { claude: adaptador("claude", "eco", { email: "privado@exemplo.org", orgId: "X" }), codex: adaptador("codex") } };
  const a = await apiTeste(t, opcoes);
  const dados = await (await a.api("ias")).json();
  assert.equal(dados.ias.length, 2);
  assert.doesNotMatch(JSON.stringify(dados), /privado@|orgId/);
  assert.equal((await a.api("ias/config", { ordem: ["a"] })).status, 400);
  assert.equal((await a.api("ias/invalida/entrar", {})).status, 404);
  assert.ok((await a.api("ias/config", { ordem: ["codex", "claude"] })).ok);
  a.router.fechar();
  const b = await apiTeste(t, opcoes);
  assert.deepEqual((await (await b.api("ias")).json()).config.ordem, ["codex", "claude"]);
});

test("recusa específica do esquema de motion não é confundida com falha comum de ferramenta", () => {
  for (const texto of ["Invalid schema for tool mcp__estudio__programar_cena: oneOf is not supported",
    "tools.estudio.programar_cena.inputSchema.properties: const is not permitted"]) {
    assert.equal(classificarErro(texto), "esquema_motion");
  }
  for (const texto of ["schema not supported", "tipos inválidos em programar_cena", "Invalid schema for programar_cena_extra",
    "mcp__estudio__programar_cena: invalid user request"]) assert.equal(classificarErro(texto), "outro");
});

test("um modelo que recusou a arte perde só essa ferramenta no próximo pedido explícito", async t => {
  const ferramentas = ["ver_estado", "planejar_producao", "programar_cena"];
  const vistos = [], permissao = [];
  const rodar = async ({modelo, ferramentas, entrada}) => {
    vistos.push({modelo, ferramentas, entrada});
    if (vistos.length === 1) throw new ErroIa("esquema_motion", "privado");
    return {texto:"ok"};
  };
  const { ia, enviar, ev } = montar(t, {...adaptador("claude"),rodar}, {...adaptador("codex"),rodar});
  const op = {ferramentas, permitirPrograma: v => permissao.push(v),
    partes: {idioma:"en", contexto:"Studio", mensagem:"A record"}};
  await assert.rejects(enviar(op), e=>falha("esquema_motion")(e) && /custom motion/i.test(e.message) && !e.message.includes("privado"));
  assert.equal(vistos.length, 1); // nunca repete a tentativa nem troca de IA
  await enviar(op);
  assert.deepEqual(vistos[1].ferramentas, ferramentas.slice(0,2));
  assert.match(vistos[1].entrada, /built-in drawings/i);
  assert.ok(ev.some(e=>e.tipo==="aviso" && /custom motion/i.test(e.texto)));
  ia.salvarConfig({claude:{modelo:"outro-modelo"}});
  await enviar(op);
  ia.salvarConfig({ordem:["codex","claude"]});
  await enviar(op);
  assert.deepEqual(vistos.map(x=>x.ferramentas.length),[3,2,3,3]);
  assert.deepEqual(permissao,[true,false,true,true]);
  assert.equal(ferramentas.length, 3);
});

test("o adaptador pode declarar o limite antes do primeiro pedido e o aviso respeita o idioma", async t => {
  const vistos = [], permissao = [];
  const { enviar, ev } = montar(t, {...adaptador("claude"), programaVisual:false, rodar: async ({ferramentas})=>{
    vistos.push(ferramentas);
    return {texto:"ok"};
  }});
  for (const ferramentas of [["ver_estado","programar_cena"],["ver_estado"]])
    await enviar({ferramentas, permitirPrograma: v => permissao.push(v)});
  assert.deepEqual(vistos,[["ver_estado"],["ver_estado"]]);
  assert.ok(permissao.every(v=>v===false));
  assert.equal(ev.filter(e=>e.tipo==="aviso" && /desenhos do estúdio/i.test(e.texto)).length,1);
});

test("o diretor orienta desenho original só no novo pedido de produção com suporte a arte", async t=>{
  const entradas = [];
  const { enviar } = montar(t, {...adaptador("claude"), rodar: async ({entrada})=>{
    entradas.push(entrada);
    return {texto:"ok"};
  }});
  for (const idioma of ["pt-BR","en"]) {
    for (const ferramentas of [["planejar_producao","programar_cena"], ["planejar_producao"], ["programar_cena"]])
      await enviar({partes:{idioma, contexto:"", mensagem:"Orbital"},ferramentas});
  }
  assert.match(entradas[0],/desenhe.*programar_cena/i);
  assert.match(entradas[3],/draw.*programar_cena/i);
  for(const i of [1,2,4,5]) assert.doesNotMatch(entradas[i],/programar_cena/);
  assert.ok(entradas.every(s=>!s.includes("vinil") && !s.includes("Noite Orbital")));
});

test("a IA escolhe a técnica pelo pedido, respeita anexos e simplifica quando não recebe a ferramenta", async t=>{
  const {enviar} = montar(t);
  const todas = ["planejar_producao","buscar_skills","ler_skill","programar_cena","ajustar_montagem","revisar_ritmo"];
  const contexto = async (referencias, ferramentas=todas, idioma="pt-BR") => (await enviar({
    partes:{idioma, referencias, mensagem:"Criar"}, ferramentas
  })).texto;
  const auto = await contexto("automaticas");
  assert.match(auto,/buscar_skills.*técnica.*ler_skill/i);
  assert.match(auto,/primeiro rascunho com planejar_producao.*Evite repetir buscas/);
  assert.match(await contexto("automaticas",todas,"en"), /first draft with planejar_producao.*Avoid repeated searches/);
  assert.match(auto,/ajustar_montagem.*escala.*revisar_ritmo/);
  assert.match(await contexto("automaticas",todas,"en"),/buscar_skills.*technique.*ler_skill/i);
  const anexo = await contexto("anexadas");
  assert.match(anexo,/ler_skill.*anexad/i);
  assert.doesNotMatch(anexo,/buscar_skills/);
  assert.doesNotMatch(await contexto("sem"),/buscar_skills|ler_skill/);
  assert.doesNotMatch(await contexto("automaticas",["planejar_producao","programar_cena"]),/buscar_skills|ler_skill|revisar_ritmo|ajustar_montagem/);
  const limitado = await contexto("automaticas",["planejar_producao","ler_skill","buscar_skills"]);
  assert.match(limitado,/desenhos do catálogo/);
  assert.doesNotMatch(limitado,/programar_cena/);
  assert.equal(await contexto("automaticas",["ler_skill","buscar_skills"]),"Criar");
});

test("sinais de trabalho do conector não carregam o conteúdo privado nem viram resposta", async () => {
  const privado = "conteúdo reservado";
  const traduzir = delta => traduzirClaude({ type:"stream_event", event:{ type:"content_block_delta", delta } });
  const processando = { tipo:"progresso", etapa:"processando" };
  assert.deepEqual(traduzir({ type:"thinking_delta", thinking:privado }), processando);
  assert.deepEqual(traduzir({ type:"input_json_delta", partial_json:privado }), { tipo:"progresso", etapa:"preparando" });
  assert.deepEqual(traduzirCodex({ type:"item.updated", item:{ type:"reasoning", text:privado } }), processando);
  assert.equal(traduzir({ type:"signature_delta", signature:privado }), null);
  const eventos = [];
  const resultado = await cli("partida", {
    traduzir: o => o.type === "turn.completed" ? { tipo:"fim", texto:"Ok" } : processando,
    aoEvento: e => eventos.push(e),
  });
  assert.equal(resultado.texto, "Ok");
  assert.deepEqual(eventos, [processando]);
});
