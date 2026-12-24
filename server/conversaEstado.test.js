import test from "node:test";
import assert from "node:assert/strict";
import { agruparTexto, aplicarEvento, contaPronta, estadoInicial, primeiraIa, tempoDaResposta } from "../interface/src/studio/conversaEstado.js";

const rodar = (...evs) => evs.reduce(aplicarEvento, estadoInicial());
const inicio = { tipo: "turno", fase: "inicio", id: "t", mensagem: { id: "u", quem: "voce", texto: "Teste", turnoId: "t" } };
const atividade = { tipo: "atividade", turnoId: "t", id: "a", nome: "ver_estado", rotulo: "Lendo a campanha", fase: "inicio" };
const fim = { tipo: "turno", fase: "fim", id: "t", podeDesfazer: true };
const texto = delta => ({ tipo: "texto", turnoId: "t", delta });

test("agrupa rajadas de texto sem atrasar atividades nem o fim do turno", () => {
  const fila = new Map(), saida = [];
  let id = 0;
  const trechos = agruparTexto(e => saida.push(e), {
    setTimeout(fn, ms) { assert.equal(ms, 32); fila.set(++id, fn); return id; },
    clearTimeout(chave) { fila.delete(chave); },
  });
  trechos.receber(inicio);
  const fragmento = Object.freeze(texto("a"));
  for (let i = 0; i < 500; i++) trechos.receber(fragmento);
  assert.equal(fila.size, 1);
  fila.get(1)();
  assert.deepEqual(saida, [inicio, texto("a".repeat(500))]);
  for (const e of [texto("b"), atividade, texto("c"), fim]) trechos.receber(e);
  assert.deepEqual(saida.slice(2), [texto("b"), atividade, texto("c"), fim]);
  assert.equal(fila.size, 0);
  trechos.receber(texto("d"));
  trechos.receber({ ...texto("outra"), turnoId: "outro" });
  assert.deepEqual(saida.at(-1), texto("d"));
  trechos.limpar();
  trechos.enviar();
  assert.equal(fila.size, 0);
  assert.equal(saida.length, 7);
});

test("início abre o rascunho e registra a pergunta uma só vez", () => {
  const e = rodar(inicio, inicio);
  assert.equal(e.mensagens.length, 1);
  assert.equal(e.turno.id, "t");
  assert.equal(e.rascunho.turnoId, "t");
});
test("deltas de texto só se acumulam no turno correto", () => {
  const e = rodar(inicio, texto("Pron"), { ...texto("não"), turnoId: "outro" }, texto("to."));
  assert.equal(e.rascunho.texto, "Pronto.");
});
test("os quadros compartilhados recebem só as mudanças sem alterar a mensagem antiga", () => {
  const a = {id:"ad-01", gancho:"Primeira"}, b = {id:"ad-02", gancho:"Segunda"};
  const antes = rodar(inicio, {tipo:"mensagem", mensagem:{id:"r", quem:"ia"}, quadros:{"ad-01":a,"ad-02":b}}, fim);
  const edicao = aplicarEvento(antes, {tipo:"mudou", quadros:{"ad-02":{...b,gancho:"Nova"}}});
  assert.equal(edicao.quadros["ad-01"], a);
  assert.equal(edicao.quadros["ad-02"].gancho, "Nova");
  assert.equal(antes.quadros["ad-02"].gancho, "Segunda");
  const exclusao = aplicarEvento(edicao, {tipo:"mudou", quadros:{"ad-02":null}});
  assert.deepEqual(Object.keys(exclusao.quadros), ["ad-01"]);
  assert.deepEqual(aplicarEvento(exclusao, {tipo:"sincronizar",estado:antes}).quadros, antes.quadros);
});
test("a resposta mostra o modelo do próprio turno mesmo quando outro provedor responde em seguida", () => {
  const modelo = { tipo: "modelo", turnoId: "t", ia: "codex", modelo: "gpt-6.3-astra", nomeModelo: "GPT-6.3 Astra", esforco: "low" };
  const e = rodar(inicio, modelo, texto("Pronto."), { ...modelo, turnoId: "antigo", ia: "claude" });
  assert.equal(e.rascunho.ia, "codex");
  assert.equal(e.rascunho.nomeModelo, "GPT-6.3 Astra");
  assert.equal(e.rascunho.texto, "Pronto.");
});
test("uma conta desconectada fica indisponível mesmo com um login antigo ou chave no servidor", () => {
  const dados = { ias: [{ id: "claude", instalada: true, logada: true, desconectada: true, metodo: "assinatura" },
    { id: "gemini", instalada: true, logada: true, metodo: "assinatura" }],
    config: { ordem: ["claude", "codex"], claude: { acesso: "chave" } }, chaveNoServidor: { claude: true } };
  assert.equal(primeiraIa(dados), null);
  assert.equal(contaPronta(dados, "claude"), null);
  assert.equal(contaPronta(dados, "gemini").id, "gemini");
});
test("atividade inicia em andamento e termina na mesma linha, com sucesso ou erro", () => {
  assert.equal(rodar(inicio, atividade).rascunho.atividades[0].ok, undefined);
  for (const ok of [true, false]) {
    const e = rodar(inicio, atividade, { ...atividade, fase: "fim", ok, erro: ok ? undefined : "Falha" });
    assert.equal(e.rascunho.atividades.length, 1);
    assert.equal(e.rascunho.atividades[0].ok, ok);
    if (!ok) assert.equal(e.rascunho.atividades[0].erro, "Falha");
  }
});
test("mensagem fecha rascunho e entra uma vez no histórico", () => {
  const msg = { tipo: "mensagem", mensagem: { quem: "ia", id: "r", turnoId: "t", texto: "Ok" } };
  const e = rodar(inicio, texto("O"), msg, msg, fim);
  assert.equal(e.rascunho, null);
  assert.equal(e.mensagens.length, 2);
  assert.equal(e.mensagens.at(-1).texto, "Ok");
  assert.equal(e.podeDesfazer, true);
  assert.equal(aplicarEvento(e, { tipo: "mudou", origem: "manual" }).podeDesfazer, false);
});
test("fim sem mensagem também libera o turno e descarta eventos atrasados", () => {
  const e = rodar(inicio, fim, texto("tarde"));
  assert.equal(e.rascunho, null);
  assert.equal(e.turno, null);
});
test("pedido respondido atualiza no lugar", () => {
  const pedido = estado => ({ tipo: "pedido", pedido: { id: "p1", estado } });
  const e = rodar(inicio, pedido("pendente"), pedido("aprovado"));
  assert.deepEqual(e.pedidos, [{ id: "p1", estado: "aprovado" }]);
});
test("desfazer aprovação tardia identifica a exclusão e não acompanha o turno seguinte", () => {
  const e = rodar({ tipo: "pedido", pedido: { id: "p1", estado: "aprovado" },
    podeDesfazer: true, exclusaoDesfazivel: "AD-03" });
  assert.equal(e.exclusaoDesfazivel, "AD-03");
  assert.ok(!aplicarEvento(e, inicio).exclusaoDesfazivel);
  assert.ok(!aplicarEvento(e, { tipo: "mudou", origem: "manual" }).exclusaoDesfazivel);
});
test("evento desconhecido não altera o estado", () => {
  assert.deepEqual(rodar({ tipo: "x" }), estadoInicial());
});
test("não altera as entradas congeladas", () => {
  function congelar(obj) {
    if (!obj || typeof obj !== "object") return obj;
    Object.values(obj).forEach(congelar);
    return Object.freeze(obj);
  }
  const e = congelar(rodar(inicio, atividade));
  const novo = aplicarEvento(e, { ...atividade, fase: "fim", ok: true });
  assert.notEqual(e.rascunho, novo.rascunho);
  assert.equal(e.rascunho.atividades[0].ok, undefined);
});
test("primeira IA pronta respeita a ordem e a cobrança selecionada", () => {
  const dados = { ias: [{ id: "claude", instalada: true, logada: true, metodo: "chave" },
    { id: "codex", instalada: true, logada: true, metodo: "assinatura" }],
    config: { ordem: ["claude", "codex"], claude: { acesso: "conta" } }, chaveNoServidor: { claude: true } };
  assert.equal(primeiraIa(dados).id, "codex");
  dados.ias[1].logada = false;
  assert.equal(primeiraIa(dados), null);
  dados.config.claude.acesso = "chave";
  assert.equal(primeiraIa(dados).metodo, "chave");
});
test("preserva metadados de selecionar_skills na atividade, na mensagem e após recarga", () => {
  const congelar = obj => {
    if (!obj || typeof obj !== "object") return obj;
    Object.values(obj).forEach(congelar);
    return Object.freeze(obj);
  };
  const refsAuto = [
    { id: "cinetic-studio", nome: "Cinetic Studio", revisao: "rev-1", licenca: "MIT", uso: "Usar ritmo e foco tipográfico na abertura." },
    { id: "video-vox-colagem", nome: "Colagem editorial", revisao: "rev-2", licenca: "Própria", uso: "Guiar cortes em camadas de papel." },
  ];
  const inicioSel = { tipo: "atividade", turnoId: "t", id: "sel-1", nome: "selecionar_skills", rotulo: "Selecionando skills", fase: "inicio" };
  const emAndamento = congelar(rodar(inicio, inicioSel));
  const concluida = aplicarEvento(emAndamento, { ...inicioSel, fase: "fim", ok: true, automatica: true, referencias: refsAuto });
  assert.equal(concluida.rascunho.atividades.length, 1);
  assert.deepEqual(concluida.rascunho.atividades[0].referencias, refsAuto);
  assert.equal(concluida.rascunho.atividades[0].automatica, true);
  assert.equal(emAndamento.rascunho.atividades[0].referencias, undefined);

  const falhaSel = { tipo: "atividade", turnoId: "t", id: "sel-2", nome: "selecionar_skills", rotulo: "Selecionando skills", fase: "inicio" };
  const comFalha = aplicarEvento(aplicarEvento(concluida, falhaSel), { ...falhaSel, fase: "fim", ok: false, erro: "Escolha skills diferentes." });
  assert.equal(comFalha.rascunho.atividades[1].ok, false);
  assert.equal(comFalha.rascunho.atividades[1].referencias, undefined);

  const refsAnexo = [{ id: "cinetic-studio", nome: "Cinetic Studio", revisao: "rev-1", licenca: "MIT", uso: "Seguir o guia anexado pela pessoa." }];
  const atividadeSalva = { id: "sel-3", nome: "selecionar_skills", rotulo: "Selecionando skills", ok: true, automatica: false, referencias: refsAnexo };
  const salvo = aplicarEvento(comFalha, { tipo: "mensagem", mensagem: { id: "r1", quem: "ia", turnoId: "t", texto: "Pronto.", atividades: [atividadeSalva] } });
  assert.equal(salvo.rascunho, null);
  assert.deepEqual(salvo.mensagens.at(-1).atividades[0], atividadeSalva);

  const recarregado = aplicarEvento(estadoInicial(), { tipo: "sincronizar", estado: structuredClone(salvo) });
  assert.deepEqual(recarregado.mensagens.at(-1).atividades[0].referencias, refsAnexo);
  assert.equal(recarregado.mensagens.at(-1).atividades[0].automatica, false);
});

test("o último sinal acompanha a trilha, o texto em lote e a reconexão só do turno ativo", () => {
  const progresso = { etapa:"processando", quando:"2026-12-20T12:01:00.000Z" };
  const e = { tipo:"progresso", turnoId:"t", progresso };
  const estado = rodar(inicio, e);
  assert.deepEqual(estado.rascunho.progresso, progresso);
  assert.equal(aplicarEvento(estado, {...e, turnoId:"antigo"}), estado);
  const sincronizado = rodar({ tipo:"sincronizar", estado:structuredClone(estado) });
  assert.deepEqual(sincronizado.rascunho.progresso, progresso);
  const inicioAcao = { etapa:"atividade", quando:"2026-12-20T12:01:04.000Z" };
  const comAcao = aplicarEvento(estado, { ...atividade, progresso:inicioAcao });
  assert.deepEqual(comAcao.rascunho.progresso, inicioAcao);
  const ultimo = { etapa:"texto", quando:"2026-12-20T12:01:06.000Z" };
  let atual = comAcao;
  const lote = agruparTexto(e => { atual = aplicarEvento(atual, e); });
  lote.receber({ ...texto("a"), progresso:{ ...ultimo, quando:"2026-12-20T12:01:05.000Z" } });
  lote.receber({ ...texto("b"), progresso:ultimo });
  lote.enviar();
  assert.equal(atual.rascunho.texto, "ab");
  assert.deepEqual(atual.rascunho.progresso, ultimo);
  assert.equal(rodar(inicio, e, fim, e).rascunho, null);
});

test("o relógio distingue tempo total, espera por atualização e conexão perdida", () => {
  const inicio = "2026-12-20T18:12:10.000Z", sinal = "2026-12-20T18:13:44.000Z";
  const tempo = (s, pronto = true) => tempoDaResposta(inicio, sinal, Date.parse(sinal) + s*1000, pronto);
  assert.equal(tempo(29).estado, "ativo");
  assert.equal(tempo(30).estado, "espera");
  assert.equal(tempo(89).estado, "espera");
  assert.equal(tempo(90).estado, "demora");
  assert.deepEqual(tempo(506), { total: "10:00", semSinal: "08:26", estado: "demora" });
  assert.equal(tempo(506, false).estado, "offline");
  assert.equal(tempo(3600).total, "1:01:34");
  assert.equal(tempo(-2).semSinal, "00:00");
  assert.equal(tempoDaResposta(inicio, undefined, Date.parse(inicio) + 91_000, true).estado, "demora");
});
