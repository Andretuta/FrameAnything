import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, rmdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { apiTeste, pastaTemporaria } from "../apoioTeste.js";
import { criarIa } from "./index.js";
import { criarPerfis } from "./perfis.js";
import { ambienteDaCli } from "./ambiente.js";
import { loginCodex } from "./login.js";
import { argsCodex } from "./codex.js";
import { selecaoValida } from "./contas.js";
import { catalogoOpenCode, catalogoPi, selecionarAcp } from "./outros.js";

const astra = { ia: "codex", modelo: "gpt-6.3-astra", esforco: "persistent" };
const novo = { acao: "criar", id: "codex", campos: { nome: "Conta extra", cor: "#3783ce" } };
const situacao = { instalada: true, versao: "1.2.3", logada: true, metodo: "assinatura" };
const turno = { partes: { contexto: "teste", mensagem: "pergunta" }, selecao: astra, aoEvento() {},
  houveAcao: () => false, sinal: new AbortController().signal };
function ambiente() {
  const consultas = [], turnos = [];
  const codex = {
    estado: async (_a, _s, { identificar }) => {
      consultas.push(ambienteDaCli().CODEX_HOME);
      identificar("anonimo@exemplo.com");
      return { ...situacao, token: "NÃO REPASSAR", email: "nome@exemplo.com" };
    },
    detalhes: async () => ({ email: "anonimo@exemplo.com", plano: "Pro 100" }),
    modelos: async () => [
      { id: "gpt-6.3-astra", nome: "GPT-6.3 Astra", rapido: true, cyber: true, esforcos: ["medium", "persistent"], esforcoPadrao: "medium" },
      { id: "modelo", nome: "Outro", esforcos: [] },
    ],
    rodar: async op => {
      turnos.push({ ...op, home: ambienteDaCli().CODEX_HOME });
      return { texto: "ok" };
    },
  };
  return { consultas, turnos, adaptadores: { codex, claude: { ...codex }, gemini: { ...codex } } };
}

test("identificação do painel contém versão e plano e oculta os dados da conta", async t => {
  const { api } = await apiTeste(t, ambiente());
  const dados = await (await api("ias")).json();
  const p = dados.ias[0];
  assert.equal(p.versao, "1.2.3");
  assert.equal(p.plano, "Pro 100");
  assert.match(p.conta, /^a•+@e•+\.com$/);
  assert.doesNotMatch(JSON.stringify(dados), /anonimo|exemplo\.com|NÃO REPASSAR/);
  assert.deepEqual(dados.catalogo.map(c => c.id), ["codex", "claude", "gemini"]);
});

test("estúdios sem persistência mantêm a pasta de perfis em raízes temporárias independentes", async t => {
  const criar = async () => {
    const op = ambiente();
    const ia = criarIa(op);
    t.after(ia.fechar);
    await ia.rodar(turno);
    const cwd = op.turnos[0].cwd;
    assert.equal(basename(cwd), "ia");
    return { raiz: dirname(cwd), fechar: ia.fechar };
  };
  const a = await criar(), b = await criar();
  assert.notEqual(a.raiz, b.raiz);
  a.fechar();
  assert.equal(existsSync(a.raiz), false);
  assert.equal(existsSync(b.raiz), true);
});

test("perfis paralelos mantêm as pastas dos três programas isoladas, sem alterar o ambiente global", async t => {
  const pasta = pastaTemporaria(t);
  const perfis = criarPerfis({ ...ambiente(), diretorio: () => pasta });
  const antes = ambienteDaCli();
  const variaveis = { codex: "CODEX_HOME", claude: "CLAUDE_CONFIG_DIR", gemini: "GEMINI_HOME" };
  await Promise.all(Object.entries(variaveis).flatMap(([tipo, variavel]) => Array.from({ length: 2 }, () => {
    const id = perfis.criar(tipo);
    return perfis.executar(id, async () => {
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(ambienteDaCli()[variavel], join(pasta, "perfis", id));
      if (tipo === "gemini") assert.equal(ambienteDaCli().AGY_ACP_FORCE_FILE_STORAGE, "1");
    });
  })));
  assert.deepEqual(ambienteDaCli(), antes);
  assert.equal(new Set(perfis.listar()).size, 9);
});

test("perfil e preferências sobrevivem ao reinício, sem guardar código de acesso", async t => {
  const pastaDados = pastaTemporaria(t);
  const opcoes = { ...ambiente(), pastaDados };
  const a = await apiTeste(t, opcoes);
  const { id } = await (await a.api("ias/perfis", novo)).json();
  assert.match(id, /^codex~[a-f0-9]{16}$/);
  assert.ok((await a.api("ias/perfis", { acao: "editar", id, campos: { uso: false, ativo: false } })).ok);
  a.router.fechar();
  const b = await apiTeste(t, opcoes);
  const estado = async () => (await (await b.api("ias")).json()).ias.find(p => p.id === id);
  const p = await estado();
  assert.equal(p.isolado, true);
  assert.equal(p.cor, novo.campos.cor);
  assert.equal(p.nome, novo.campos.nome);
  assert.equal(p.ativo, false);
  assert.equal(p.respostas, null);
  assert.equal((await b.api("chat", { texto: "x", selecao: { ...astra, ia: id } })).status, 400);
  assert.ok((await b.api("ias/perfis", { acao: "editar", id, campos: { ativo: true } })).ok);
  assert.equal((await b.api("chat", { texto: "x", selecao: { ...astra, ia: id } })).status, 202);
  assert.equal(opcoes.turnos[0].home, join(pastaDados, "perfis", id));
  assert.equal((await b.api("ias/perfis", { acao: "remover", id })).status, 400);
  assert.ok((await b.api("ias/perfis", { acao: "remover", id, confirmar: true })).ok);
  assert.equal(await estado(), undefined);
  assert.equal((await b.api("ias/" + id + "/modelos")).status, 404);
});

test("atualizar uma conta não reinicia as consultas das demais", async t => {
  const p = ambiente();
  const { api } = await apiTeste(t, p);
  await api("ias");
  await api("ias");
  assert.equal(p.consultas.length, 3);
  await api("ias?conferir=codex");
  assert.equal(p.consultas.length, 4);
  await api("ias?conferir=1");
  assert.equal(p.consultas.length, 7);
});

test("valida perfil, cor e instalação e rejeita campos de autenticação enviados pela página", async t => {
  const { api } = await apiTeste(t, ambiente());
  for (const campos of [{ uso: null }, { nome: "a@b.com" }, { nome: "" }, { cor: "red" }, { token: "x" },
    { binario: "programa-nao-instalado" }, { args: ["x"] }, { ambiente: { a: "b" } }]) {
    assert.equal((await api("ias/perfis", { acao: "editar", id: "codex", campos })).status, 400);
  }
  for (const id of ["__proto__", "constructor", "codex~outro", "..", ""]) {
    assert.equal((await api("ias/perfis", { ...novo, id })).status, 400);
    assert.equal(selecaoValida({ ...astra, ia: id }), false);
  }
  assert.equal((await api("ias/perfis", { acao: "remover", id: "codex", confirmar: true })).status, 400);
  assert.equal((await api("ias/programas/outro")).status, 404);
});

test("uma falha de disco desfaz a edição de perfil", async t => {
  const pastaDados = pastaTemporaria(t);
  const { api } = await apiTeste(t, { ...ambiente(), pastaDados });
  const alvo = join(pastaDados, "estudio.json.tmp");
  mkdirSync(alvo);
  try {
    assert.equal((await api("ias/perfis", { acao: "editar", id: "codex", campos: { ativo: false } })).status, 503);
    assert.equal((await api("ias/perfis", novo)).status, 503);
    const dados = await (await api("ias")).json();
    assert.equal(dados.ias.length, 3);
    assert.equal(dados.ias[0].ativo, true);
  } finally { rmdirSync(alvo); }
});

test("cancelar enquanto a janela abre não interrompe o login iniciado logo em seguida", async t => {
  const fim = Promise.withResolvers();
  const ia = criarIa({ ...ambiente(), iniciarLogin: tipo => tipo === "codex" ? fim.promise : { fim: fim.promise } });
  t.after(ia.fechar);
  const anterior = ia.login.entrar("codex");
  ia.login.cancelar();
  const proximo = ia.login.entrar("claude");
  await assert.rejects(anterior, /expirou/);
  await proximo;
  assert.equal(ia.login.atual(), "claude");
  fim.resolve(true);
});

test("Codex abre OAuth no app-server e vincula somente a confirmação da tentativa atual", async () => {
  const metodos = [];
  const controle = new AbortController();
  let avisar;
  const transporte = async ({ notificar }, executar) => {
    avisar = notificar;
    return executar({
      enviar: msg => metodos.push(msg.method),
      pedir: async (metodo, op) => {
        metodos.push(metodo);
        if (metodo === "account/login/start") {
          assert.deepEqual(op, { type: "chatgpt" });
          return { loginId: "certo", authUrl: "https://auth.openai.com/authorize" };
        }
      },
    });
  };
  const r = await loginCodex({ sinal: controle.signal, transporte });
  assert.equal(r.url, "https://auth.openai.com/authorize");
  assert.deepEqual(metodos, ["initialize", "initialized", "account/login/start"]);
  avisar({ method: "account/login/completed", params: { loginId: "outro", success: false } });
  avisar({ method: "account/login/completed", params: { loginId: "certo", success: true } });
  assert.ok(await r.fim);
});

test("uma resposta do login com URL estranha não vira link no navegador", async () => {
  const transporte = async (_, executar) => executar({
    enviar() {}, pedir: async () => ({ loginId: "1", authUrl: "https://outro.invalid/" }),
  });
  await assert.rejects(loginCodex({ sinal: new AbortController().signal, transporte }), /login/);
});

test("o código de dispositivo fica restrito à tentativa de login do Codex e expira no cancelamento", async () => {
  const controle = new AbortController();
  const transporte = async (_, executar) => executar({
    enviar() {}, pedir: async (metodo, op) => {
      if (metodo === "account/login/start") {
        assert.equal(op.type, "chatgptDeviceCode");
        return { loginId: "2", verificationUrl: "https://auth.openai.com/codex/device", userCode: "TEST-1234" };
      }
    },
  });
  const r = await loginCodex({ dispositivo: true, sinal: controle.signal, transporte });
  assert.equal(r.codigo, "TEST-1234");
  assert.equal(r.url, "https://auth.openai.com/codex/device");
  controle.abort();
  assert.equal(await r.fim, false);
});

test("atualização só passa ao programa após confirmação e bloqueia turnos concorrentes", async t => {
  const inicio = Promise.withResolvers(), fim = Promise.withResolvers();
  let chamadas = 0;
  const { api } = await apiTeste(t, { ...ambiente(), atualizarPrograma: async (tipo, { versao }) => {
    chamadas++;
    inicio.resolve({ tipo, versao });
    return fim.promise;
  } });
  const url = "ias/codex/atualizar";
  assert.equal((await api(url, { versao: "1.2.3" })).status, 400);
  assert.equal((await api(url, { confirmar: true, versao: "programa" })).status, 400);
  assert.equal(chamadas, 0);
  const r = api(url, { confirmar: true, versao: "1.2.3" });
  assert.deepEqual(await inicio.promise, { tipo: "codex", versao: "1.2.3" });
  assert.equal((await api("chat", { texto: "teste" })).status, 409);
  fim.resolve({ antes: "1.2.3", depois: "1.2.4" });
  assert.deepEqual(await (await r).json(), { ok: true, antes: "1.2.3", depois: "1.2.4" });
  assert.equal(chamadas, 1);
});

test("troca de conta requer confirmação, bloqueia novos turnos e pode ser cancelada", async t => {
  const { promise: fim, resolve } = Promise.withResolvers();
  let cancelado = false;
  const { api } = await apiTeste(t, { ...ambiente(), iniciarLogin: async (tipo, { sinal }) => {
    assert.equal(tipo, "codex");
    sinal.addEventListener("abort", () => { cancelado = true; resolve(false); });
    return { fim, url: "https://auth.openai.com/authorize" };
  } });
  assert.equal((await api("ias/codex/entrar", { trocar: true })).status, 400);
  assert.ok((await api("ias/codex/entrar", { trocar: true, confirmar: true })).ok);
  const dados = await (await api("ias")).json();
  assert.equal(dados.login, "codex");
  assert.doesNotMatch(JSON.stringify(dados), /authorize/);
  assert.equal((await api("chat", { texto: "oi", selecao: astra })).status, 409);
  assert.equal((await api("ias/perfis", novo)).status, 409);
  assert.equal((await api("ias/claude/cancelar-login", {})).status, 409);
  assert.ok((await api("ias/codex/cancelar-login", {})).ok);
  assert.equal(cancelado, true);
  assert.equal((await (await api("ias")).json()).login, null);
});

test("Fast chega ao Codex apenas quando anunciado pelo modelo", async t => {
  const p = ambiente();
  const ia = criarIa({ ...p, pastaDados: pastaTemporaria(t) });
  t.after(ia.fechar);
  const selecao = { ...astra, velocidade: "fast" };
  await ia.rodar({ ...turno, selecao });
  assert.equal(p.turnos[0].velocidade, "fast");
  const args = argsCodex(p.turnos[0]);
  assert.ok(args.includes('service_tier="fast"'));
  assert.equal(selecaoValida({ ...selecao, ia: "claude" }), false);
  await assert.rejects(ia.rodar({ ...turno, selecao: { ...selecao, modelo: "modelo", esforco: "" } }), /indisponível/);
  assert.equal(p.turnos.length, 1);
});

test("somente leitura limita a lista e bloqueia uma alteração mesmo com a autorização do turno", async t => {
  const inicio = Promise.withResolvers(), fim = Promise.withResolvers();
  const { api } = await apiTeste(t, { ...ambiente(), rodarIa: op => { inicio.resolve(op); return fim.promise; } });
  assert.equal((await api("chat", { texto: "oi", selecao: { ...astra, permissao: "leitura" } })).status, 202);
  const op = await inicio.promise;
  const cabecalho = { "X-Estudio-Turno": op.token };
  const nomes = ["ver_estado", "ver_variacao", "comparar_variacoes", "listar_opcoes",
    "buscar_skills", "ler_skill", "selecionar_skills", "ver_gravacao", "revisar_ritmo", "perguntar", "solicitar_briefing"];
  assert.deepEqual(op.ferramentas, nomes);
  const opcoes = await (await api("acoes", undefined, "GET", cabecalho)).json();
  assert.deepEqual(opcoes.acoes.map(a => a.nome), nomes);
  assert.equal((await api("acoes/editar_campanha", { nome: "novo" }, "POST", cabecalho)).status, 403);
  assert.equal((await api("acoes/preparar_gravacao", { id:"ad-02" }, "POST", cabecalho)).status, 403);
  assert.ok((await api("acoes/ver_estado", {}, "POST", cabecalho)).ok);
  fim.resolve({ texto: "ok", ia: "codex" });
});

test("OpenCode e Pi não oferecem modelos pagos de uma chave detectada", () => {
  const contas = [{ id: "opencode", connections: [{ method: "oauth" }, { method: "key" }] },
    { id: "pago", connections: [{ method: "key" }] }, { id: "outro", connections: [{ method: "oauth" }] }];
  assert.deepEqual(catalogoOpenCode("opencode/novo-free\nopencode/outro\npago/ia\noutro/modelo", contas).map(m => m.id),
    ["opencode/novo-free", "outro/modelo"]);
  assert.deepEqual(catalogoPi("provider model\nopenai-codex astra\nopenai pago\nsem login").map(m => m.id),
    ["openai-codex/astra"]);
});

test("ACP não envia consulta ao modelo padrão se a seleção falhar", async () => {
  const sessao = { sessionId: "sessao", configOptions: [{ category: "model", id: "model", currentValue: "outro" }] };
  await assert.rejects(selecionarAcp(sessao, "novo", async () => sessao), /não confirmou/);
  await selecionarAcp(sessao, "novo", async (metodo, p) => {
    assert.equal(metodo, "session/set_config_option");
    assert.equal(p.value, "novo");
    return { configOptions: [{ id: "model", currentValue: p.value }] };
  });
});

test("Kiro V3 aceita a seleção inicial antes da notificação tardia do catálogo", async () => {
  const comandos = [];
  const sessao = { sessionId: "local", configOptions: [] };
  const pedir = async (metodo, params) => {
    comandos.push([metodo, params.configId, params.value]);
    return { configOptions: [] };
  };
  await selecionarAcp(sessao, "auto", pedir, "kiro-cli");
  assert.deepEqual(comandos, [["session/set_config_option", "model", "auto"]]);
  await assert.rejects(selecionarAcp(sessao, "auto", pedir, "opencode"), /não confirmou/);
});

test("nenhum endpoint de perfil ou login é liberado para a rede", async t => {
  const { api } = await apiTeste(t, { ...ambiente(), aberto: true });
  assert.equal((await api("ias/perfis", novo)).status, 403);
  assert.equal((await api("ias/programas/codex")).status, 403);
  assert.equal((await api("ias/codex/atualizar", { confirmar: true, versao: "1.2.3" })).status, 403);
  assert.equal((await api("ias/codex/cancelar-login", {})).status, 403);
});

test("as contas de texto só devolvem o cartão permitido e a ponte nativa não interpreta prosa", async t => {
  const dados = { perguntas: [{ pergunta: "Qual trecho da música?" }] };
  const prefixo = "[[ESTUDIO_BRIEFING]]";
  const texto = prefixo + JSON.stringify(dados);
  const op = ambiente();
  for (const nome of ["opencode", "kiro", "pi", "grok", "muse"]) op.adaptadores[nome] = { ...op.adaptadores.codex };
  const mensagens = [];
  for (const [nome, adaptador] of Object.entries(op.adaptadores)) {
    adaptador.modelos = async () => [{ id: "gemini-exemplo", nome: "Perfil de teste", esforcos: [] }];
    adaptador.rodar = async ({ entrada, aoEvento }) => {
      mensagens.push({ nome, entrada });
      for (const delta of [texto.slice(0, 3), texto.slice(3, 25), texto.slice(25)]) aoEvento({ tipo: "texto", delta });
      return { texto };
    };
  }
  const ia = criarIa({ ...op, pastaDados: pastaTemporaria(t) });
  t.after(ia.fechar);
  for (const nome of Object.keys(op.adaptadores)) {
    const nativo = ["codex", "claude", "gemini"].includes(nome);
    const deltas = [], chamadas = [];
    const r = await ia.rodar({ ...turno, selecao: { ia: nome, modelo: "gemini-exemplo", esforco: "" },
      ferramentas: ["solicitar_briefing"], aoEvento: e => { if (e.tipo === "texto") deltas.push(e.delta); },
      aoBriefing: async cartao => { chamadas.push(cartao); return { ok: true }; } });
    assert.equal(mensagens.at(-1).entrada.includes(prefixo), !nativo, nome);
    assert.equal(r.texto, nativo ? texto : "", nome);
    assert.deepEqual(chamadas, nativo ? [] : [dados], nome);
    assert.equal(deltas.join(""), r.texto);
  }
});
