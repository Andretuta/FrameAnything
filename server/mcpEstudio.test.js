import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import express from "express";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { servir, apiTeste, pastaTemporaria } from "./apoioTeste.js";
import { criarSkillsVideo } from "./skillsVideo.js";
import { midiaDeTeste } from "../scripts/apoio-midia.mjs";
import { pedidoOrbital } from "./exemploProducaoTeste.js";
import { programaVinil } from "./exemploMotionTeste.js";
import { schemaPrograma } from "../interface/src/studio/programaVisual.js";
import { catalogoEsperado, consultas, mudancas } from "./contratoMcpTeste.js";

const ponte = fileURLToPath(new URL("./mcpEstudio.js", import.meta.url));
async function conectar(t, url, senha) {
  const cliente = new Client({ name: "teste", version: "1" });
  const canal = new StdioClientTransport({
    command: process.execPath, args: [ponte, url], env: { ESTUDIO_TURNO_TOKEN: senha }, stderr: "pipe",
  });
  t.after(() => cliente.close());
  await cliente.connect(canal);
  return cliente;
}

for (const [caso, campos, podeEditar] of [
  ["planejar", { modo: "Plan" }, false],
  ["perguntar", { modo: "Ask" }, false],
  ["criar com perfil de leitura", { modo: "Build", selecao: {
    ia: "claude", modelo: "", esforco: "", permissao: "leitura",
  } }, false],
  ["criar", { modo: "Build" }, true],
]) {
  test("catálogo MCP com vídeo e voz · " + caso, { timeout: 30000 }, async t => {
    const terminou = Promise.withResolvers();
    const { api, url } = await apiTeste(t, {
      pastasVideo: {}, midia: midiaDeTeste(), adaptadores: { claude: {} },
      skillsVideo: criarSkillsVideo({ pasta: pastaTemporaria(t), incluirCinetic: true }),
      rodarIa: async ({ token, ferramentas }) => {
        try {
          const cliente = await conectar(t, url, token);
          const { tools } = await cliente.listTools();
          const esperadas = catalogoEsperado(podeEditar);
          assert.deepEqual(tools.map(x => x.name).sort(), esperadas);
          assert.deepEqual([...ferramentas].sort(), esperadas);
          for (const { name, annotations, inputSchema } of tools) {
            assert.equal(annotations.readOnlyHint, consultas.includes(name), name);
            assert.equal(annotations.destructiveHint, name === "excluir_variacao", name);
            assert.equal(annotations.openWorldHint, name === "consultar_integracao", name);
            assert.equal(inputSchema.additionalProperties, false, name);
          }
          if (!podeEditar) {
            for (const nome of mudancas) {
              const r = await api("acoes/" + nome, {}, "POST", { "X-Estudio-Turno": token });
              assert.equal(r.status, 403, nome);
            }
          } else {
            for (const servico of ["elevenlabs", "higgsfield"]) {
              const r = await cliente.callTool({ name: "preparar_midia", arguments: { servico, texto: "Uma pausa" } });
              assert.ok(!r.isError);
              assert.match(JSON.parse(r.content[0].text).proximo_passo, /Nada foi gerado/);
            }
          }
          terminou.resolve();
        } catch (erro) { terminou.reject(erro); }
        return { ia: "claude", texto: "Pronto." };
      },
    });
    assert.equal((await api("chat", { texto: "Confira o catálogo", ...campos })).status, 202);
    await terminou.promise;
  });
}

test("cliente MCP e ponte local", async t => {
  let headers;
  const entrada = { type: "object", properties: {}, additionalProperties: false };
  const app = express().use(express.json()).use((req, _res, next) => { headers = req.headers; next(); });
  app.get("/api/studio/acoes", (_req, res) => res.json({ acoes: [{ nome: "ver_estado", descricao: "Ver", tipo: "leitura", entrada }] }));
  app.post("/api/studio/acoes/:nome", (req, res) => {
    if (req.params.nome === "expirada") return res.status(403).json({});
    if (req.params.nome === "desligada") return res.status(403).json({ code: "SKILLS_DESLIGADAS" });
    if (req.params.nome === "cartao") return res.status(409).json({});
    if (req.params.nome === "incompleta") return res.type("json").send('{"ok":');
    if (req.params.nome === "erro" || req.body?.recusar) return res.json({ ok: false, erro: "ID inválido", proximo_passo: "x" });
    res.json({ ok: true, dados: { eco: req.body }, proximo_passo: "x" });
  });
  const { url, servidor } = await servir(t, app);
  const cliente = await conectar(t, url, "senha-de-teste");
  await t.test("lista as ferramentas com os esquemas e a senha do turno", async () => {
    const { tools } = await cliente.listTools();
    assert.deepEqual(tools.map(t => t.name), ["ver_estado"]);
    assert.deepEqual(tools[0].inputSchema, entrada);
    assert.equal(headers["x-estudio-turno"], "senha-de-teste");
  });
  await t.test("chamar ferramenta repassa os argumentos e devolve texto", async () => {
    const r = await cliente.callTool({ name: "ver_estado", arguments: { a: 1 } });
    assert.deepEqual(JSON.parse(r.content[0].text), { ok: true, dados: { eco: { a: 1 } }, proximo_passo: "x" });
    assert.notEqual(r.isError, true);
    assert.equal(headers["x-estudio-turno"], "senha-de-teste");
  });
  await t.test("ok falso volta com erro e texto inteiro", async () => {
    const r = await cliente.callTool({ name: "erro", arguments: {} });
    assert.equal(r.isError, true);
    assert.deepEqual(r.structuredContent, { ...JSON.parse(r.content[0].text), recusaDoEstudio: true });
    assert.deepEqual(JSON.parse(r.content[0].text), { ok: false, erro: "ID inválido", proximo_passo: "x" });
  });
  await t.test("identifica consultas recusadas pelo catálogo do turno, nunca pelos argumentos", async () => {
    const r = await cliente.callTool({ name:"ver_estado", arguments:{recusar:true} });
    assert.equal(r.isError, true);
    assert.equal(r.structuredContent.leitura, true);
    assert.equal(r.structuredContent.recusaDoEstudio, true);
    const outra = await cliente.callTool({ name:"erro", arguments:{leitura:true} });
    assert.equal(outra.structuredContent.leitura, undefined);
  });
  await t.test("resposta incompleta com HTTP 200 não confirma recusa corrigível", async () => {
    const r = await cliente.callTool({ name: "incompleta" });
    assert.equal(r.isError, true);
    assert.equal(r.structuredContent, undefined);
    assert.match(r.content[0].text, /não foi possível confirmar/i);
  });
  await t.test("403 vira mensagem de turno expirado", async () => {
    const r = await cliente.callTool({ name: "expirada" });
    assert.ok(r.isError);
    assert.equal(r.structuredContent, undefined);
    assert.match(r.content[0].text, /turno/i);
  });
  await t.test("skills desligadas e cartão aberto são recusas do estúdio", async () => {
    const desligada = await cliente.callTool({ name: "desligada" });
    assert.equal(desligada.structuredContent.recusaDoEstudio, true);
    assert.equal(desligada.structuredContent.leitura, true);
    const cartao = await cliente.callTool({ name: "cartao" });
    assert.equal(cartao.structuredContent.recusaDoEstudio, true);
    assert.equal(cartao.structuredContent.leitura, undefined);
  });
  await t.test("fora do ar não derruba a ponte", async () => {
    const fim = once(servidor, "close");
    servidor.close();
    await fim;
    for (let i = 0; i < 2; i++) {
      const r = await cliente.callTool({ name: "ver_estado" });
      assert.ok(r.isError);
      const resultado = JSON.parse(r.content[0].text);
      assert.equal(r.structuredContent, undefined);
      assert.match(resultado.erro, /não respondeu.+não foi possível confirmar/i);
      assert.match(resultado.proximo_passo, /ver_estado.+antes de repetir/i);
      assert.doesNotMatch(resultado.erro, /ação não foi feita/);
    }
  });
});
test("ponte e API reais gravam uma mudança e a senha perde o acesso no fim", async t => {
  let cliente, falha;
  const skillsVideo = criarSkillsVideo({ pasta: pastaTemporaria(t), incluirCinetic: true });
  const { api, url } = await apiTeste(t, { pastasVideo: {}, skillsVideo, rodarIa: async ({ token }) => {
    try {
      cliente = await conectar(t, url, token);
      const { tools } = await cliente.listTools();
      assert.equal(tools.length, 23);
      assert.ok(tools.some(t=>t.name==="ver_gravacao" && t.annotations.readOnlyHint));
      assert.ok(tools.some(t=>t.name==="preparar_gravacao" && !t.annotations.readOnlyHint));
      for (const nome of ["buscar_skills", "ler_skill", "selecionar_skills", "revisar_ritmo"]) {
        assert.equal(tools.find(x => x.name === nome).annotations.readOnlyHint, true);
      }
      const ajuste = tools.find(x => x.name === "ajustar_montagem");
      assert.equal(ajuste.annotations.readOnlyHint, false);
      assert.equal(ajuste.inputSchema.properties.segundos.multipleOf, .01);
      const briefing = tools.find(x => x.name === "solicitar_briefing");
      assert.equal(briefing.annotations.readOnlyHint, true);
      assert.equal(briefing.inputSchema.properties.perguntas.items.properties.pergunta.type, "string");
      assert.ok(tools.some(x => x.name === "aplicar_receita" && !x.annotations.readOnlyHint));
      assert.equal(tools.find(x => x.name === "ver_estado").annotations.readOnlyHint, true);
      assert.equal(tools.find(x => x.name === "comparar_variacoes").annotations.readOnlyHint, true);
      assert.equal(tools.find(x => x.name === "editar_campanha").annotations.readOnlyHint, false);
      const r = await cliente.callTool({ name: "editar_campanha", arguments: { nome: "Da ponte" } });
      assert.ok(!r.isError);
      async function chamar(name, args) {
        const resposta = await cliente.callTool({ name, arguments: args });
        assert.ok(!resposta.isError, resposta.content[0].text);
        return JSON.parse(resposta.content[0].text).dados;
      }
      const id = "ad-02", receitaId = "demo-sistema";
      const busca = await chamar("buscar_skills", { categoria: "direcao" });
      assert.equal(busca.itens[0].id, "cinetic-studio");
      const guia = await chamar("ler_skill", { id: busca.itens[0].id, arquivo: "references/effects.md" });
      assert.match(guia.referencia, /Moving bands/);
      const receita = await chamar("listar_opcoes", { receitaId });
      assert.equal((await chamar("aplicar_receita", { id, receitaId })).cenas, receita.cenas.length);
      await chamar("editar_cena", { id, cenaId: "c2", mudancas: { texto: "Buscar por oferta", segundos: 2.5 } });
      const cena = (await chamar("ver_variacao", { id })).montagem.cenas[1];
      assert.equal(cena.texto, "Buscar por oferta");
      assert.equal(cena.segundos, 2.5);
      const leitura = await chamar("revisar_ritmo", { id });
      assert.equal(leitura.cenas[1].palavras, 3);
      assert.equal((await chamar("desfazer_receita", { id })).cenas, 0);
      const ids = ["ad-04", id, "ad-01"];
      const comparacao = await chamar("comparar_variacoes", { ids });
      assert.deepEqual(comparacao.variacoes.map(v => v.id), ids);
      return { ia: "codex", texto: "Feito." };
    } catch (e) { falha = e; throw e; }
  } });
  await api("chat", { texto: "Altere" });
  const limite = Date.now() + 8000;
  while ((await (await api("chat")).json()).turno && Date.now() < limite) {
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  if (falha) throw falha;
  assert.equal((await (await api("state")).json()).campaign.nome, "Da ponte");
  const conversa = await (await api("chat")).json();
  assert.deepEqual(Object.keys(conversa.quadros), ["ad-04", "ad-02", "ad-01"]);
  assert.equal(conversa.mensagens.at(-1).atividades.at(-1).nome, "comparar_variacoes");
  assert.ok((await cliente.callTool({ name: "ver_estado" })).isError);
});

test("a ponte entrega o briefing, a API recupera o cartão do disco e só aceita uma resposta", async t => {
  const pastaDados = pastaTemporaria(t);
  const dados = {
    titulo: "Vinheta de abertura",
    perguntas: [{ pergunta: "Qual palavra deve aparecer?" }, { pergunta: "Como entra?", opcoes: ["Corte", "Fusão"] }],
  };
  const atendimento = await apiTeste(t, { pastaDados, pastasVideo: {}, rodarIa: async ({ token, temCartao }) => {
    const cli = await conectar(t, atendimento.url, token);
    assert.ok((await cli.listTools()).tools.every(a => a.annotations.readOnlyHint));
    const r = await cli.callTool({ name: "solicitar_briefing", arguments: dados });
    assert.equal(JSON.parse(r.content[0].text).ok, true);
    assert.equal(temCartao(), true);
    const recusada = await cli.callTool({ name: "ver_estado", arguments: {} });
    assert.ok(recusada.isError);
    assert.equal(recusada.structuredContent.recusaDoEstudio, true);
    assert.match(JSON.parse(recusada.content[0].text).proximo_passo, /aguarde as escolhas/);
    return { ia: "codex", texto: "" };
  } });
  const ler = async api => (await (await api("chat")).json());
  async function esperarFim(api) {
    const limite = Date.now() + 10000;
    while ((await ler(api)).turno && Date.now() < limite) await new Promise(r => setTimeout(r, 25));
    const conversa = await ler(api);
    assert.equal(conversa.turno, null);
    assert.equal(conversa.mensagens.at(-1).erro, undefined);
    return conversa.mensagens.at(-1);
  }
  const pedido = { texto: "Uma vinheta com a identidade da marca", modo: "Plan", briefing: true };
  assert.equal((await atendimento.api("chat", pedido)).status, 202);
  const m = await esperarFim(atendimento.api);
  atendimento.router.fechar();
  let conversa;
  const { api } = await apiTeste(t, { pastaDados, pastasVideo: {}, rodarIa: async op => {
    conversa = op;
    return { ia: "codex", texto: "Plano preparado." };
  } });
  const a = (await ler(api)).mensagens.at(-1).atividades.at(-1);
  assert.deepEqual(a, m.atividades.at(-1));
  assert.equal(a.escolha.titulo, dados.titulo);
  const resposta = { respostaA: a.id, respostas: ["Estúdio", "Fusão"] };
  assert.equal((await api("chat", { ...resposta, respostas: [null] })).status, 400);
  assert.equal((await api("chat", resposta)).status, 202);
  await esperarFim(api);
  assert.equal((await api("chat", resposta)).status, 409);
  assert.ok(conversa.partes.historico.includes(pedido.texto));
  assert.equal(conversa.partes.mensagem, "Qual palavra deve aparecer? — Estúdio\nComo entra? — Fusão");
  assert.ok(!conversa.ferramentas.includes("editar_campanha"));
});

test("a ponte anuncia o planejamento só no modo Um pedido e valida cada chamada no servidor", { timeout: 30000 }, async t => {
  let falha;
  const { api, url } = await apiTeste(t, { pastasVideo: {}, recursosProducao: { direcao: true }, rodarIa: async ({ token, ferramentas }) => {
    try {
      const cliente = await conectar(t, url, token);
      const nomes = async () => (await cliente.listTools()).tools.map(x => x.name);
      const chamar = async (name, args) => JSON.parse((await cliente.callTool({ name, arguments: args })).content[0].text);
      const antes = await nomes();
      assert.deepEqual([...ferramentas].sort(), [...antes].sort());
      for (const nome of ["planejar_producao", "editar_cena", "ver_estado", "perguntar"]) assert.ok(antes.includes(nome), nome);
      for (const nome of ["excluir_variacao", "criar_montagem", "editar_campanha", "abrir_tela"]) assert.ok(!antes.includes(nome), nome);
      assert.equal((await chamar("editar_cena", { id: "novo", cenaId: "c1", mudancas: { texto: "x" } })).ok, false);
      const plano = await chamar("planejar_producao", pedidoOrbital());
      assert.equal(plano.ok, true, plano.erro);
      assert.deepEqual(plano.dados.formatos, ["9:16", "4:5"]);
      const depois = await nomes();
      assert.ok(!depois.includes("planejar_producao") && depois.includes("editar_cena"));
      assert.equal((await chamar("planejar_producao", pedidoOrbital())).ok, false);
      assert.equal((await chamar("editar_cena", { id: "ad-01", cenaId: "c1", mudancas: { texto: "x" } })).ok, false);
      assert.equal((await chamar("editar_cena", { id: "novo", cenaId: "c2", mudancas: { texto: "Hoje, 21h" } })).ok, true);
    } catch (e) { falha = e; throw e; }
    return { ia: "claude", texto: "Prévia pronta." };
  } });
  assert.equal((await api("chat", { texto: "Vinheta de 6 s", producao: true })).status, 202);
  const limite = Date.now() + 8000;
  while ((await (await api("chat")).json()).turno && Date.now() < limite) await new Promise(r => setTimeout(r, 25));
  if (falha) throw falha;
  const conversa = await (await api("chat")).json();
  assert.equal(conversa.mensagens.at(-1).proposta.nova, true);
  assert.equal((await api("chat", { texto: "Outra", producao: true })).status, 409);
  assert.equal((await api("chat", { texto: "x", recursosProducao: { direcao: false } })).status, 403);
});

test("a ponte anuncia aplicar_skill só na criação com a chave e um anexo elegível, e o servidor confere cada chamada", { timeout: 30000 }, async t => {
  let falha, cenario;
  const tokens = [];
  const { api, url } = await apiTeste(t, {
    pastasVideo: {}, recursosProducao: { skills: true },
    skillsVideo: criarSkillsVideo({ pasta: pastaTemporaria(t), incluirCinetic: true }),
    rodarIa: async ({ token, ferramentas }) => {
      tokens.push(token);
      try { await cenario({ token, ferramentas }); } catch (e) { falha = e; throw e; }
      return { ia: "claude", texto: "Pronto." };
    },
  });
  async function turno(corpo, fn) {
    cenario = fn;
    falha = undefined;
    assert.equal((await api("chat", corpo)).status, 202);
    const limite = Date.now() + 10000;
    while ((await (await api("chat")).json()).turno && Date.now() < limite) await new Promise(r => setTimeout(r, 25));
    if (falha) throw falha;
  }
  const p = { id: "novo", skill: "cinetic-studio", operacao: "efeito", cenaId: "c2", efeito: "foco" };
  await turno({ texto: "Foco na segunda cena", skills: ["cinetic-studio"] }, async ({ token, ferramentas }) => {
    const cliente = await conectar(t, url, token);
    const { tools } = await cliente.listTools();
    assert.deepEqual(tools.map(x => x.name).sort(), [...ferramentas].sort());
    const ferramenta = tools.find(x => x.name === "aplicar_skill");
    assert.ok(ferramenta);
    assert.equal(ferramenta.annotations.readOnlyHint, false);
    assert.equal(ferramenta.annotations.destructiveHint, false);
    assert.equal(ferramenta.inputSchema.additionalProperties, false);
    assert.deepEqual([...ferramenta.inputSchema.required].sort(), ["cenaId", "efeito", "id", "operacao", "skill"]);
    const chamar = async (name, args) => JSON.parse((await cliente.callTool({ name, arguments: args })).content[0].text);
    const respostaFora = await cliente.callTool({name:"ler_skill", arguments:{id:"cinetic"}});
    assert.equal(respostaFora.structuredContent?.leitura, true);
    const fora = JSON.parse(respostaFora.content[0].text);
    assert.equal(fora.ok, false);
    assert.match(fora.erro, /anexad/i);
    assert.doesNotMatch(fora.erro, /expir/i);
    assert.match(fora.proximo_passo, /ler_skill/);
    assert.equal((await chamar("ler_skill", {id:"cinetic-studio"})).ok, true);
    assert.equal((await chamar("aplicar_skill", p)).ok, false);
    assert.equal((await chamar("criar_montagem", { nome: "T", cenas: [{ desenho: "planeta" }, { desenho: "circulo" }] })).ok, true);
    for (const extra of [{ licenca: "MIT" }, { cmd: "x" }, { skill: "cinetic" }, { id: "ad-01" }])
      assert.equal((await chamar("aplicar_skill", { ...p, ...extra })).ok, false, JSON.stringify(extra));
    const feito = await chamar("aplicar_skill", p);
    assert.deepEqual([feito.ok, feito.dados.alterou], [true, true]);
    assert.equal((await chamar("aplicar_skill", p)).dados.alterou, false);
  });
  const primeira = await (await api("chat")).json();
  assert.equal(primeira.mensagens.at(-1).atividades.filter(a => a.nome === "aplicar_skill" && a.ok).length, 2);
  // Sem anexo, em Ask, ou só com leitura, a ação não é anunciada e o servidor a recusa com 403.
  for (const corpo of [{ texto: "Sem anexo" }, { texto: "Pergunta", modo: "Ask", skills: ["cinetic-studio"] },
      { texto: "Plano", modo: "Plan", skills: ["cinetic-studio"] }]) {
    await turno(corpo, async ({ token, ferramentas }) => {
      assert.equal(ferramentas.includes("aplicar_skill"), false);
      const lista = await (await api("acoes", undefined, "GET", { "X-Estudio-Turno": token })).json();
      assert.equal(lista.acoes.some(a => a.nome === "aplicar_skill"), false);
      const r = await api("acoes/aplicar_skill", p, "POST", { "X-Estudio-Turno": token });
      assert.equal(r.status, 403);
    });
  }
  // O token de um turno encerrado nunca escreve em outro.
  assert.equal((await api("acoes/aplicar_skill", p, "POST", { "X-Estudio-Turno": tokens[0] })).status, 403);
});

test("a ponte anuncia programar_cena só na criação com a chave motion e o servidor confere cada chamada", { timeout: 30000 }, async t => {
  let falha, cenario;
  const tokens = [];
  const { api, url } = await apiTeste(t, {
    pastasVideo: {}, recursosProducao: { motion: true },
    rodarIa: async ({ token, ferramentas }) => {
      tokens.push(token);
      try { await cenario({ token, ferramentas }); } catch (e) { falha = e; throw e; }
      return { ia: "claude", texto: "Pronto." };
    },
  });
  async function turno(corpo, fn) {
    cenario = fn;
    falha = undefined;
    assert.equal((await api("chat", corpo)).status, 202);
    const limite = Date.now() + 10000;
    while ((await (await api("chat")).json()).turno && Date.now() < limite) await new Promise(r => setTimeout(r, 25));
    if (falha) throw falha;
  }
  const p = { id: "novo", cenaId: "c1", programa: programaVinil() };
  await turno({ texto: "Desenhe um disco de vinil" }, async ({ token, ferramentas }) => {
    const cliente = await conectar(t, url, token);
    const { tools } = await cliente.listTools();
    assert.deepEqual(tools.map(x => x.name).sort(), [...ferramentas].sort());
    const ferramenta = tools.find(x => x.name === "programar_cena");
    assert.ok(ferramenta);
    assert.equal(ferramenta.annotations.readOnlyHint, false);
    assert.equal(ferramenta.annotations.destructiveHint, false);
    assert.equal(ferramenta.inputSchema.additionalProperties, false);
    assert.deepEqual([...ferramenta.inputSchema.required].sort(), ["cenaId", "id"]);
    assert.ok(ferramenta.inputSchema.properties.formas);
    assert.ok(ferramenta.inputSchema.properties.edicoes);
    assert.deepEqual(ferramenta.inputSchema.properties.programa, schemaPrograma);
    const chamar = async (name, args) => JSON.parse((await cliente.callTool({ name, arguments: args })).content[0].text);
    assert.equal((await chamar("programar_cena", p)).ok, false);
    assert.equal((await chamar("criar_montagem", { nome: "V", cenas: [{ desenho: "circulo" }, { desenho: "planeta" }] })).ok, true);
    for (const extra of [{ arquivo: "x" }, { id: "ad-01" }, { cenaId: "c3" }, { programa: { ...p.programa, script: "x" } }])
      assert.equal((await chamar("programar_cena", { ...p, ...extra })).ok, false, JSON.stringify(extra));
    assert.deepEqual((await chamar("programar_cena", p)).dados, { cenaId: "c1", formas: 6, versao: 1 });
  });
  const conversa = await (await api("chat")).json();
  assert.equal(conversa.mensagens.at(-1).atividades.filter(a => a.nome === "programar_cena" && a.ok).length, 1);
  assert.match(conversa.mensagens.at(-1).atividades.find(a => a.nome === "programar_cena" && a.ok).resumo, /^Cena c1 · 6 formas$/);
  // Em Ask ou Plan a ação não é anunciada e o servidor a recusa com 403. O token antigo nunca escreve.
  for (const modo of ["Ask", "Plan"]) {
    await turno({ texto: "Pergunta", modo }, async ({ token, ferramentas }) => {
      assert.equal(ferramentas.includes("programar_cena"), false);
      const lista = await (await api("acoes", undefined, "GET", { "X-Estudio-Turno": token })).json();
      assert.equal(lista.acoes.some(a => a.nome === "programar_cena"), false);
      assert.equal((await api("acoes/programar_cena", p, "POST", { "X-Estudio-Turno": token })).status, 403);
    });
  }
  assert.equal((await api("acoes/programar_cena", p, "POST", { "X-Estudio-Turno": tokens[0] })).status, 403);
});

test("com a chave motion desligada a ponte não anuncia programar_cena e a chamada direta é recusada", { timeout: 30000 }, async t => {
  let falha, cenario;
  const { api } = await apiTeste(t, {
    pastasVideo: {}, recursosProducao: { motion: false },
    rodarIa: async ({ token, ferramentas }) => {
      try { await cenario({ token, ferramentas }); } catch (e) { falha = e; throw e; }
      return { ia: "claude", texto: "Pronto." };
    },
  });
  cenario = async ({ token, ferramentas }) => {
    assert.equal(ferramentas.includes("programar_cena"), false);
    const lista = await (await api("acoes", undefined, "GET", { "X-Estudio-Turno": token })).json();
    assert.equal(lista.acoes.some(a => a.nome === "programar_cena"), false);
    assert.equal((await api("acoes/programar_cena", { id: "novo", cenaId: "c1", programa: programaVinil() }, "POST", { "X-Estudio-Turno": token })).status, 403);
  };
  assert.equal((await api("chat", { texto: "Desenhe" })).status, 202);
  const limite = Date.now() + 10000;
  while ((await (await api("chat")).json()).turno && Date.now() < limite) await new Promise(r => setTimeout(r, 25));
  if (falha) throw falha;
});

test("chat comum · o prompt e a ponte concordam sobre pesquisa automática, uso e exclusão", { timeout: 30000 }, async t => {
  const skillsVideo = criarSkillsVideo({ pasta: pastaTemporaria(t), incluirCinetic: true });
  const uso = "Hold the word until the wave changes direction.";
  const entradas = [];
  let falha;
  const claude = {
    estado: async () => ({instalada:true, logada:true, metodo:"assinatura"}),
    async rodar({ponte, instrucoes, ferramentas, entrada}) {
      try {
        const cliente = await conectar(t, url, ponte.token);
        const nomes = (await cliente.listTools()).tools.map(t => t.name).sort();
        const lista = instrucoes.match(/<ferramentas-do-turno>\n([^\n]*)\n<\/ferramentas-do-turno>/);
        assert.deepEqual(lista[1].split(", ").sort(), nomes);
        assert.deepEqual([...ferramentas].sort(), nomes);
        const livre = !entradas.length;
        entradas.push(entrada);
        assert.equal(instrucoes.includes("<catalogo-de-skills>"),livre);
        for (const nome of ["ler_skill","buscar_skills","selecionar_skills"]) assert.equal(nomes.includes(nome),livre);
        assert.ok(!nomes.includes("aplicar_skill"));
        if (livre) {
          const chamar = async (name,args) => {
            const r = await cliente.callTool({name,arguments:args});
            assert.ok(!r.isError, name);
            return JSON.parse(r.content[0].text).dados;
          };
          const lote = await chamar("buscar_skills",{busca:"kinetic typography"});
          const {id} = lote.itens.find(i => i.id === "cinetic-studio");
          const ficha = await chamar("ler_skill",{id});
          assert.equal(ficha.arquivo,"SKILL.md");
          const escolha = await chamar("selecionar_skills",{escolhas:[{id,uso}]});
          assert.equal(escolha.automatica,true);
          assert.equal(escolha.referencias[0].revisao,ficha.revisao);
          await chamar("criar_montagem",{nome:"Tides",cenas:[{desenho:"onda",texto:"Tides",segundos:3}]});
        }
        return {texto:"OK"};
      } catch(e) { falha=e; throw e; }
    },
  };
  const {api,url} = await apiTeste(t, {pastaDados:pastaTemporaria(t),pastasVideo:{},skillsVideo,adaptadores:{claude}});
  const antes = await (await api("chat/montagens")).json();
  for (const pedido of [{texto:"A title for Tides"}, {texto:"Keep it",skills:[]}]) {
    const resposta = await api("chat", { ...pedido, idioma:"en", selecao:{ia:"claude",modelo:"",esforco:""} });
    assert.equal(resposta.status,202);
    const limite = Date.now() + 10000;
    let estado;
    do {
      await new Promise(resolve=>setTimeout(resolve,20));
      estado = await (await api("chat")).json();
    } while (estado.turno && Date.now()<limite);
    if(falha) throw falha;
    assert.equal(estado.turno,null);
    const ultima = estado.mensagens.at(-1);
    assert.equal(ultima.texto,"OK");
    const refs = ultima.atividades.flatMap(a=>a.referencias ?? []);
    assert.deepEqual(refs.map(r=>r.uso),pedido.skills ? [] : [uso]);
    assert.doesNotMatch(JSON.stringify(estado),/"referencia":|<catalogo-de-skills>|"scripts":/);
  }
  assert.equal(entradas.length,2);
  assert.deepEqual(await (await api("chat/montagens")).json(),antes);
});
