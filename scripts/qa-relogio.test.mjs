import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { visualPadrao } from "../interface/src/studio/montagem.js";
import { novaCena } from "../interface/src/studio/revisao.js";
import { traduzirCodex } from "../server/ia/codex.js";
import { acompanharTurno, ensaiar, interpretarArte, lerOpcoes, observarCodex, revisarUmaVez, testarCancelamento } from "./qa-relogio.mjs";

// Dublês sem rede, credenciais, captura, gravação ou diretórios temporários.
const dirs = ["--motores=teste", "--saida=" + process.cwd()];
const visual = "--revisar-na-conta-de-origem";
const formato = "--somente-arte";
const repeticao = "--repetir=plano.json";
const bytesDe = dado => Buffer.from(JSON.stringify(dado, null, 2) + "\n");
const liberar = bytes => "--sha256-autorizado=" + createHash("sha256").update(bytes).digest("hex").toUpperCase();
const versao = "0.10.58";

function exemplo(ia = "codex", revisar = false) {
  const origem = { ia, modelo: ia === "codex" ? "gpt-6.3-astra" : "gemini-4-neon", esforco: "high" };
  const forma = { tipo: "retangulo", largura: 15, altura: 151, cor: "#33ABFA",
    chaves: [0, 1000].map(t => ({ t, x: 0, y: 0, graus: t * .36, escala: 1, alpha: 1 })) };
  const cena = novaCena({ id: "c1", nome: "Relógio", segundos: 5, fonte: "arte", composicao: {
    v: 1, formas: [forma], escolha: { motor: "hyperframes", versao, motivo: "Movimento vetorial." },
  } });
  const plano = { instancia: "00000000-0000-4000-8000-000000000000", versao: 1, receitaId: "livre",
    nome: "Montagem livre", direcao: "", revisao: "", skills: [], fps: 30, formato: "9:16",
    visual: { ...visualPadrao }, cenas: [cena] };
  const dado = { tipo: "frameanything-relogio/1", origem, plano };
  if (revisar) {
    dado.edicao = { indice: 1, de: forma.cor, para: "#FF553E" };
    dado.depois = structuredClone(plano);
    dado.depois.cenas[0].composicao.formas[0].cor = dado.edicao.para;
  }
  return dado;
}

function autorizar(dado) {
  const bytes = bytesDe(dado);
  const op = lerOpcoes([...dirs, dado.edicao ? "--repetir=revisao.json" : repeticao, formato, visual, liberar(bytes)]);
  return { op, arte: interpretarArte(op, bytes), relatorio: {} };
}

test("o envio exige repetição local aprovada, sem exportação nem seletor de conta", () => {
  const bytes = bytesDe(exemplo());
  const digest = liberar(bytes);
  assert.equal(lerOpcoes([]), null);
  for (const args of [
    [repeticao, formato, visual], [repeticao, formato, digest], [repeticao, visual, digest],
    ["--real", "--ia=codex", "--modelo=gpt-6.3-astra", formato, visual, digest],
    ["--repetir=ponto.json", formato, visual, digest], [repeticao, formato, visual, digest.slice(0, -1)],
    ...["--ia=gemini", "--modelo=opus", "--esforco=high", "--indice=1", visual, digest]
      .map(extra => [repeticao, formato, visual, digest, extra]),
  ]) assert.throws(() => lerOpcoes([...dirs, ...args]));
  const { op } = autorizar(exemplo());
  assert.throws(() => interpretarArte(op, Buffer.concat([bytes, Buffer.from(" ")])), /NAO_AUTORIZADO/);
});

test("mesmo com o digest correto, recusa perfis, campos, mídia, texto e revisão divergentes", () => {
  for (const adulterar of [
    d => d.origem = { ia: "claude", modelo: "opus", esforco: "medium" },
    d => d.origem.ia = "codex~perfil",
    d => d.origem.esforco = "medium",
    d => d.origem.modelo = "gemini-4-neon",
    d => d.origem.permissao = "leitura",
    d => d.interrompido = true,
    d => d.extra = "conteúdo estranho",
    d => d.plano.cenas[0].texto = " ",
    d => d.plano.cenas[0].arquivo = { id: d.plano.instancia, nome: "privado.jpg", tipo: "imagem" },
    d => d.plano.cenas[0].composicao.formas[0].texto = "oculto",
    d => d.plano.cenas[0].composicao.escolha.motivo = "prompt privado",
    d => d.edicao.indice = "1",
    d => d.depois.cenas[0].zoom = 2,
  ]) {
    const dado = exemplo("codex", true);
    adulterar(dado);
    assert.throws(() => autorizar(dado));
  }
});

function simular(ia, { desviar = false, falhar = false, alterar = false } = {}) {
  const ctx = autorizar(exemplo(ia, ia === "gemini"));
  const previa = { conversaId: "conversa", producaoId: "producao", revisao: 4, fase: "previa",
    entrada: { plano: structuredClone(ctx.arte.plano) } };
  const chamadas = [];
  const sessao = { conversaId: previa.conversaId, chave: "sigilosa" };
  const modelo = (ia === "codex" ? "Codex" : "Antigravity") + " · Exemplo";
  let envios = 0;
  ctx.json = async (rota, corpo) => {
    chamadas.push(rota);
    switch (rota) {
      case "ias/" + ia + "/modelos":
        return { modelos: [{ id: ctx.arte.origem.modelo, nome: "Exemplo", esforcos: ["high"], revisaoVisual: true }] };
      case "chat/revisao-visual/preparar":
        assert.deepEqual(corpo, { conversaId: "conversa", producaoId: "producao", revisao: 4,
          cenaId: "c1", selecao: ctx.arte.origem });
        return { chave: sessao.chave, modelo: desviar ? "Outro" : modelo, tentativa: 1,
          quadros: [0, 74, 149].map(quadro => ({ quadro, imagem: "conteúdo privado" })) };
      case "chat/revisao-visual/analisar":
        assert.deepEqual(corpo, { ...sessao, autorizar: true });
        envios++;
        if (falhar) throw Error("CONECTOR");
        return alterar ? { alterou: true, parecer: "exemplo@example.org", tentativa: 1, ajuste: { forma: 1, escalar: .9 } }
          : { alterou: false, parecer: "Tudo legível." };
      case "chat/revisao-visual/cancelar":
        assert.deepEqual(corpo, sessao);
        return { ok: true };
      default: assert.fail("Rota fora do ensaio");
    }
  };
  const consultar = async () => ({ ...previa, revisoesVisuais: [{ cenaId: "c1", total: envios }] });
  return { ctx, previa, chamadas, rodar: () => revisarUmaVez(ctx, previa, consultar) };
}

for (const ia of ["codex", "gemini"]) test(ia + " autoriza uma análise, cancela e preserva a prévia", async () => {
  const alterar = ia === "gemini";
  const { ctx, chamadas, rodar } = simular(ia, { alterar });
  await rodar();
  await assert.rejects(rodar(), /AUTORIZACAO_VISUAL/);
  assert.deepEqual(chamadas, ["ias/" + ia + "/modelos", "chat/revisao-visual/preparar",
    "chat/revisao-visual/analisar", "chat/revisao-visual/cancelar"]);
  const r = ctx.relatorio.revisaoVisual;
  assert.equal(r.tentativa, 1);
  assert.ok(r.cancelada && r.previaIdentica);
  assert.equal(r.alterou, alterar);
  assert.deepEqual(r.quadros, [0, 74, 149]);
  if (alterar) assert.deepEqual(r.ajuste, { forma: 1, escalar: .9 });
  else assert.equal(r.parecer, "Tudo legível.");
  assert.doesNotMatch(JSON.stringify(ctx.relatorio), /sigilosa|imagem|privado|@|prompt/);
});

test("recusa destino ou arte divergente e cancela mesmo quando a análise falha", async () => {
  const divergente = simular("codex", { desviar: true });
  await assert.rejects(divergente.rodar(), /PREPARACAO_VISUAL_DIVERGENTE/);
  assert.equal(divergente.chamadas.length, 3);
  assert.equal(divergente.chamadas.at(-1), "chat/revisao-visual/cancelar");
  const nova = simular("codex");
  nova.previa.entrada.plano.cenas[0].texto = " ";
  await assert.rejects(nova.rodar(), /PREVIA_NAO_AUTORIZADA/);
  assert.deepEqual(nova.chamadas, []);
  const falha = simular("gemini", { falhar: true });
  await assert.rejects(falha.rodar(), /CONECTOR/);
  assert.equal(falha.chamadas.at(-1), "chat/revisao-visual/cancelar");
  assert.equal(falha.ctx.relatorio.revisaoVisual.tentativa, 1);
  assert.ok(falha.ctx.relatorio.revisaoVisual.previaIdentica);
});

test("o replay local não consulta contas e o turno interrompido só preserva arte reaberta", async () => {
  const op = lerOpcoes([...dirs, repeticao, formato]);
  const arte = interpretarArte(op, bytesDe(exemplo()));
  for (const duravel of [false, true]) {
    const gravados = {}, relatorio = { turnos: [] };
    let reaberto = false;
    const json = async (rota, corpo) => {
      if (rota === "motores/opcionais")
        return { compativel: true, ocupado: false, motores: [{ id: "hyperframes", instalada: versao, pronto: true }] };
      if (rota === "chat") {
        if (corpo) {
          assert.equal(corpo.selecao, undefined);
          return { turnoId: "turno" };
        }
        const erro = "A cota desta IA acabou por agora." + (duravel ? "" : " privado");
        return { conversaId: "conversa", mensagens: [{ turnoId: "turno", quem: "ia", erro }] };
      }
      if (rota === "chat/producao?conversaId=conversa")
        return { fase: "interrompida", producaoId: "producao", revisao: reaberto && !duravel ? 8 : 7,
          entrada: { plano: arte.plano } };
      assert.fail("Rota fora da repetição local");
    };
    await assert.rejects(ensaiar({ op, arte, relatorio, json, biblioteca: [],
      reabrir: async () => { reaberto = true; }, salvar: (nome, valor) => gravados[nome] = valor,
    }), /TURNO_INTERROMPIDO/);
    assert.ok(reaberto);
    assert.ok(relatorio.verificacaoMotorMs >= 0);
    assert.equal(relatorio.catalogoMs, 0);
    assert.equal(relatorio.turnos[0].erro, duravel ? "COTA" : "DESCONHECIDO");
    assert.equal(relatorio.turnos[0].faseProducao, "interrompida");
    assert.doesNotMatch(JSON.stringify({ gravados, relatorio }), /privado/);
    assert.deepEqual(Object.keys(gravados), duravel ? ["ponto.json"] : []);
    if (duravel) {
      assert.equal(interpretarArte(op, bytesDe(gravados["ponto.json"])).interrompido, true);
      assert.throws(() => autorizar(gravados["ponto.json"]));
    }
  }
});

test("a supervisão isola o turno, conta ações repetidas e só publica mudanças ou espera de 30 s", () => {
  const avisos = [], etapa = {}, inicio = 100_000;
  const observar = acompanharTurno({ turnoId: "secreto", ajuste: true, inicio, etapa,
    progresso: (rotulo, ms) => avisos.push([rotulo, ms]) });
  const antiga = { quem: "ia", turnoId: "anterior", atividades: [{ nome: "buscar_skills", ok: true }] };
  const resposta = { quem: "ia", turnoId: "secreto", texto: "privado", atividades: [
    { nome: "nome_privado", ok: true },
    { nome: "ler_skill", id: "privado", rotulo: "privado", args: { token: "privado" } },
  ] };
  const chat = { turno: { id: "secreto" }, mensagens: [antiga], rascunho: antiga };
  observar(chat, inicio + 100);
  assert.deepEqual(avisos, []);
  chat.rascunho = resposta;
  observar(chat, inicio + 200);
  observar(chat, inicio + 30_199);
  observar(chat, inicio + 30_200);
  observar(chat, inicio + 60_200);
  Object.assign(resposta.atividades[1], { ok: true, quando: new Date(inicio + 60_240).toISOString() });
  resposta.atividades.push({ nome: "ler_skill", ok: false, erro: "privado" });
  observar(chat, inicio + 60_300);
  observar(chat, inicio + 60_400);
  const fim = { turno: null, mensagens: [antiga, resposta] };
  assert.equal(observar(fim, inicio + 60_500), resposta);
  assert.deepEqual(avisos, [
    ["ajuste ler_skill em andamento", 200], ["ajuste aguardando", 30_200], ["ajuste aguardando", 60_200],
    ["ajuste ler_skill sucesso", 60_300], ["ajuste ler_skill recusa", 60_300],
  ]);
  assert.equal(etapa.atividades[0].observadaMs, 200);
  assert.equal(etapa.atividades[0].fimMs, 60_240);
  assert.equal(etapa.atividades[0].fimObservadoMs, 60_300);
  assert.equal(etapa.atividades[1].ok, false);
  assert.doesNotMatch(JSON.stringify({ avisos, etapa }), /privado|secreto|anterior|buscar_skills/);
  assert.throws(() => observar({ ...chat, turno: { id: "outro" } }), /TURNO_DIVERGENTE/);
  assert.equal(observar({ turno: null, mensagens: [antiga] }), undefined);
});

test("os sinais do Codex só guardam contagem e tempo por turno sem alterar a tradução", () => {
  const saida = [], etapa = {}, outra = {};
  let agora = 100;
  const observador = observarCodex(traduzirCodex, (...args) => saida.push(args), () => agora);
  observador.iniciar(etapa, agora);
  const eventos = [
    { type: "thread.started", thread_id: "privado" },
    { type: "item.completed", item: { type: "agent_message", text: "privado", phase: "commentary" } },
    { type: "item.completed", item: { type: "reasoning", text: "privado" } },
    { type: "item.completed", item: { type: "mcp_tool_call", server: "estudio", tool: "privado",
      arguments: { id: "privado", cenaId: "privado", programa: "privado" }, status: "failed",
      result: { structured_content: { recusaDoEstudio: true } } } },
    { type: "item.completed", item: { type: "mcp_tool_call", arguments: { id: "privado" } } },
    { type: "error", message: "Reconnecting... 1/5 privado" },
    { type: "error", error: { message: "Reconnecting… privado" } },
    { type: "item.completed", item: { type: "agent_message", text: "privado", phase: "final_answer" } },
    { type: "turn.completed", usage: { privado: true } },
  ];
  const copia = structuredClone(eventos);
  for (const e of eventos) {
    agora += 20;
    assert.deepEqual(observador.traduzir(e), traduzirCodex(e));
  }
  assert.deepEqual(eventos, copia);
  assert.equal(etapa.sinaisCodex.contagens["error.reconexao"], 2);
  assert.deepEqual(etapa.sinaisCodex.eventos.map(e => e.tipo), [
    "thread.started", "item.completed.andamento", "item.completed.mcp_com_id_e_cena", "item.completed.mcp",
    "error.reconexao", "error.reconexao", "item.completed.texto_final", "turn.completed",
  ]);
  assert.equal(etapa.sinaisCodex.eventos.at(-1).ms, 180);
  observador.aoFechar(0);
  assert.equal(etapa.sinaisCodex.codigoSaida, 0);
  observador.iniciar(outra, agora);
  observador.aoFechar("privado");
  assert.equal(outra.sinaisCodex.codigoSaida, null);
  observador.aoFechar(7);
  assert.equal(outra.sinaisCodex.codigoSaida, 7);
  assert.equal(etapa.sinaisCodex.codigoSaida, 0);
  observador.traduzir({ type: "error", message: "privado" });
  observador.traduzir({ type: "turn.failed", error: { message: "privado" } });
  assert.deepEqual(outra.sinaisCodex.contagens, { "error.desconhecido": 1, "turn.failed": 1 });
  assert.equal(outra.sinaisCodex.eventos[0].ms, 0);
  assert.doesNotMatch(JSON.stringify({ etapa, outra, saida }), /privado|Reconnecting|1\/5|programa|argument|thread_id/);
});

test("o observador não consulta texto nem valores do alvo e uma falha de saída não interfere no tradutor", () => {
  const resultado = {}, etapa = {};
  let leituras = 0, traducoes = 0;
  const observador = observarCodex(() => { traducoes++; return resultado; }, () => { throw Error("saída"); });
  observador.iniciar(etapa, Date.now());
  for (const item of [
    { type: "agent_message", get text() { leituras++; } },
    { type: "mcp_tool_call", arguments: { get id() { leituras++; }, get cenaId() { leituras++; } } },
  ]) assert.equal(observador.traduzir({ type: "item.completed", item }), resultado);
  assert.equal(leituras, 0);
  assert.equal(traducoes, 2);
  assert.equal(etapa.sinaisCodex.eventos.length, 2);
  const erro = observarCodex(() => { throw Error("tradutor"); });
  assert.throws(() => erro.traduzir({ type: "turn.completed" }), /tradutor/);
});

const cancelar = "--testar-cancelamento";
test("o cancelamento exige repetição local com exportação e sem análise por assinatura", () => {
  assert.equal(lerOpcoes([...dirs, repeticao, cancelar]).testarCancelamento, true);
  assert.equal(lerOpcoes([...dirs, repeticao]).testarCancelamento, undefined);
  for (const args of [
    ["--real", "--ia=codex", "--modelo=gpt-6.3-astra"], [repeticao, formato], [repeticao, cancelar],
    [repeticao, visual, formato, liberar(bytesDe(exemplo()))],
  ]) assert.throws(() => lerOpcoes([...dirs, ...args, cancelar]));
});

function filaSimulada(estadoInicial = "montando") {
  const op = lerOpcoes([...dirs, repeticao, cancelar]);
  const formatos = ["9:16", "4:5", "16:9"];
  const pedidoFila = { id: "projeto", revisaoEdicao: "versao", pedidoId: "primeiro", formatos, semSom: true };
  const videos = formatos.map((formato, i) => ({ formato, arquivo: "local-" + i + ".mp4" }));
  const resultados = formatos.map((formato, i) => ({
    formato, arquivo: "video-" + i + ".mp4", bytes: formato.length,
    sha256: createHash("sha256").update(formato).digest("hex"),
  }));
  const original = { ...pedidoFila, trabalhoId: "primeiro", etapa: "concluido", terminou: true, resultados,
    motoresCena: [{ cena: 1, motor: "hyperframes", versao }] };
  const atual = { ...original, trabalhoId: "segundo", etapa: estadoInicial, terminou: false, resultados: [] };
  const anterior = structuredClone(original);
  const relatorio = { videos }, downloads = [];
  const json = async (rota, dados) => {
    if (rota === "gravacoes") {
      assert.notEqual(dados.pedidoId, pedidoFila.pedidoId);
      assert.deepEqual(dados, { ...pedidoFila, pedidoId: dados.pedidoId });
      return structuredClone(atual);
    }
    if (rota === "gravacoes/segundo/cancelar") {
      assert.deepEqual(dados, {});
      assert.ok(["montando", "gravando"].includes(atual.etapa));
      Object.assign(atual, { etapa: "cancelado", terminou: true });
      return structuredClone(atual);
    }
    if (rota === "gravacoes/segundo") {
      if (atual.etapa === "esperando_placa") Object.assign(atual, { etapa: "gravando", quadro: 37 });
      return structuredClone(atual);
    }
    if (rota === "gravacoes/primeiro") return anterior;
    assert.fail("Rota imprevista na fila");
  };
  const ctx = { op, relatorio, json,
    lerDownload: nome => Buffer.from(videos.find(v => v.arquivo === nome).formato),
    requisicao: async rota => {
      const r = resultados.find(v => "saida/primeiro/" + v.arquivo === rota);
      downloads.push(r.formato);
      return { arrayBuffer: () => Buffer.from(r.formato) };
    },
  };
  return { ctx, atual, anterior, downloads, rodar: () => testarCancelamento(ctx, { pedidoFila, original }) };
}

test("cancela só em andamento e repete as três comparações após reabrir", async () => {
  const { ctx, downloads, rodar } = filaSimulada("esperando_placa");
  const verificarReaberta = await rodar();
  const prova = ctx.relatorio.cancelamento;
  assert.equal(prova.etapaAoCancelar, "gravando");
  assert.equal(prova.quadro, 37);
  assert.deepEqual(downloads, ["9:16", "4:5", "16:9"]);
  await verificarReaberta();
  assert.deepEqual(prova.aposCancelar, prova.aposReabrir);
  assert.deepEqual(downloads, ["9:16", "4:5", "16:9", "9:16", "4:5", "16:9"]);
});

test("não cancela o original, nem aceita trabalho já entregue, entrega parcial ou bytes divergentes", async () => {
  const repetido = filaSimulada();
  repetido.atual.trabalhoId = "primeiro";
  await assert.rejects(repetido.rodar(), /PEDIDO_NAO_DISTINTO/);
  const encerrado = filaSimulada("concluido");
  encerrado.atual.terminou = true;
  await assert.rejects(encerrado.rodar(), /SEM_CANCELAMENTO_EM_ANDAMENTO/);
  const parcial = filaSimulada();
  parcial.atual.resultados.push({ arquivo: "incompleto.mp4" });
  await assert.rejects(parcial.rodar(), /CANCELAMENTO_INCOMPLETO/);
  const falha = filaSimulada();
  const verificar = await falha.rodar();
  falha.anterior.etapa = "interrompido";
  await assert.rejects(verificar(), /ENTREGA_ANTERIOR_ALTERADA/);
  falha.anterior.etapa = "concluido";
  falha.ctx.lerDownload = () => Buffer.from("9:15");
  await assert.rejects(verificar(), /ARQUIVO_LOCAL_DIVERGENTE/);
  falha.ctx.requisicao = async () => ({ arrayBuffer: () => Buffer.from("9:15") });
  await assert.rejects(verificar(), /DOWNLOAD_MP4/);
});
