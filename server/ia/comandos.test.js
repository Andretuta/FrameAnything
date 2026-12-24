import test from "node:test";
import assert from "node:assert/strict";
import { argsClaude, estadoClaude, traduzirClaude } from "./claude.js";
import { argsCodex, estadoCodex } from "./codex.js";
import { responderPermissao } from "./gemini.js";
import { ambienteDaCli, respostaDaSondagem } from "./ambiente.js";

const ponte = { script: "C:\\x\\mcpEstudio.js", url: "http://127.0.0.1:3000", token: "T" };
const entradas = { arquivoInstrucoes: "I.md", ponte };
const obter = (a, flag) => { assert.ok(a.includes(flag), flag); return a[a.indexOf(flag) + 1]; };
const fake = (versao, saida, codigo = 0) => async (_, args) =>
  args[0] === "--version" ? { codigo: versao ? 0 : null, saida: versao } : { codigo, saida };

test("sondagem aceita uma palavra com pontuação final, sem aprovar texto extra", () => {
  assert.ok(respostaDaSondagem("pronto.", "pronto"));
  assert.ok(respostaDaSondagem(" OK!\n", "ok"));
  assert.ok(respostaDaSondagem("Pronto", "pronto"));
  for (const t of [null, "", "Não está pronto.", "pronto?", "ok", "pronto. Falta uma ação."]) {
    assert.equal(respostaDaSondagem(t, "pronto"), false);
  }
});

test("Claude tem só a ponte local, lê entrada padrão, isola as ferramentas e recebe instruções", () => {
  const a = argsClaude(entradas);
  assert.deepEqual(a.slice(0, 5), ["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages"]);
  assert.equal(obter(a, "--setting-sources"), "");
  assert.equal(obter(a, "--tools"), "");
  assert.equal(obter(a, "--allowedTools"), "mcp__estudio");
  assert.equal(obter(a, "--permission-prompts"), "none");
  for (const f of ["--strict-mcp-config", "--disable-slash-commands", "--restricted"]) assert.ok(a.includes(f));
  assert.equal(obter(a, "--append-system-prompt-file"), "I.md");
  assert.deepEqual(JSON.parse(obter(a, "--mcp-config")), {
    mcpServers: { estudio: { command: process.execPath, args: [ponte.script, ponte.url],
      env: { ESTUDIO_TURNO_TOKEN: "${ESTUDIO_TURNO_TOKEN}" } } },
  });
  assert.ok(!a.includes("--resume"));
});
test("Claude acrescenta modelo, esforço e retomada", () => {
  const a = argsClaude({ ...entradas, modelo: "haiku", esforco: "low", sessaoId: "sessao" });
  assert.equal(obter(a, "--model"), "haiku");
  assert.equal(obter(a, "--effort"), "low");
  assert.equal(obter(a, "--resume"), "sessao");
});
test("Codex desliga ferramentas externas, isola configurações e termina com entrada padrão", () => {
  const a = argsCodex(entradas);
  assert.equal(a[0], "exec");
  assert.equal(a.at(-1), "-");
  for (const f of ["--json", "--skip-git-repo-check", "--ignore-user-config", 'sandbox_mode="read-only"',
    "features.shell_tool=false", "features.view_image=false", "features.plugins=false", "features.apps=false",
    "features.hooks=false", 'web_search="disabled"', "mcp_servers.estudio.required=true"]) assert.ok(a.includes(f), f);
  assert.ok(!a.includes("--trust"));
  assert.ok(a.includes('mcp_servers.estudio.default_tools_approval_mode="approve"'));
  assert.ok(a.includes("features.goals=false"));
  assert.ok(!a.includes('approval_policy="never"'));
  assert.ok(a.includes('project_root_markers=["instrucoes.md"]'));
  assert.ok(a.includes("skills.include_instructions=false"));
  assert.ok(a.includes("memories.use_memories=false"));
  assert.ok(!a.some(x => x.includes("dangerously")));
});
test("Codex retoma a sessão com modelo e esforço", () => {
  const a = argsCodex({ ...entradas, sessaoId: "sessao", modelo: "gpt-5", esforco: "medium" });
  assert.deepEqual(a.slice(0, 3), ["exec", "resume", "sessao"]);
  assert.equal(obter(a, "-m"), "gpt-5");
  assert.ok(a.includes('model_reasoning_effort="medium"'));
});
test("Codex escapa corretamente caminhos de Windows em TOML", () => {
  const a = argsCodex(entradas);
  assert.ok(a.includes('mcp_servers.estudio.args=["C:\\\\x\\\\mcpEstudio.js","http://127.0.0.1:3000"]'));
  assert.ok(a.includes('mcp_servers.estudio.env_vars=["ESTUDIO_TURNO_TOKEN"]'));
});
test("a autorização do turno não aparece nos argumentos dos programas nem vem do ambiente global", () => {
  for (const args of [argsCodex, argsClaude]) {
    const token = "teste-autorizacao-de-um-unico-turno";
    assert.ok(args({ ...entradas, ponte: { ...ponte, token } }).every(a => !a.includes(token)));
    assert.deepEqual(ambienteDaCli("conta", { ESTUDIO_TURNO_TOKEN: token }), {});
  }
});
test("modo conta remove variáveis pagas e redirecionamentos, inclusive grafia mista do Windows", () => {
  const env = { PATH: "ok", ANTHROPIC_API_KEY: "a", ANTHROPIC_AUTH_TOKEN: "b", OPENAI_API_KEY: "c",
    CODEX_API_KEY: "d", OpenAI_Api_Key: "e", ANTHROPIC_BASE_URL: "f", OPENAI_BASE_URL: "g", CLAUDE_CODE_USE_BEDROCK: "1" };
  assert.deepEqual(ambienteDaCli("conta", env), { PATH: "ok" });
  assert.equal(env.ANTHROPIC_API_KEY, "a");
});
test("modo chave é explícito e conserva a chave sem alterar o objeto original", () => {
  const env = { PATH: "ok", ANTHROPIC_API_KEY: "a" };
  assert.deepEqual(ambienteDaCli("chave", env), env);
  assert.notEqual(ambienteDaCli("chave", env), env);
});
test("os provedores não herdam credenciais de outros serviços nem opções de inicialização do Node", () => {
  const env = { PATH: "ok", GH_TOKEN: "x", npm_token: "y", SERVICE_API_KEY: "a", APP_SECRET: "b", DB_PASSWORD: "c",
    SSH_AUTH_SOCK: "d", NODE_OPTIONS: "e", NODE_PATH: "f", GITHUB_ACTIONS: "true", ANTHROPIC_API_KEY: "explícita" };
  const base = { PATH: "ok", GITHUB_ACTIONS: "true" };
  assert.deepEqual(ambienteDaCli("conta", env), base);
  assert.deepEqual(ambienteDaCli("chave", env), { ...base, ANTHROPIC_API_KEY: "explícita" });
});
test("Claude devolve apenas situação e plano, sem e-mail, identificador ou organização", async () => {
  const dados = JSON.stringify({ loggedIn: true, authMethod: "claude.ai", subscriptionType: "max", email: "x@y.z", orgName: "Org", accountId: "99" });
  const e = await estadoClaude(fake("2.1.346 (Claude Code)", dados));
  assert.deepEqual(e, { id: "claude", nome: "Claude Code", instalada: true, versao: "2.1.346", logada: true, metodo: "assinatura", plano: "max" });
});
test("Claude trata ausência, login por chave, sem login e JSON inválido", async () => {
  assert.equal((await estadoClaude(fake("", ""))).instalada, false);
  for (const v of ["null", '{"loggedIn":false}', "lixo"]) assert.equal((await estadoClaude(fake("2.1.0", v))).logada, false);
  assert.equal((await estadoClaude(fake("2.1.0", '{"loggedIn":true,"authMethod":"api_key"}'))).metodo, "chave");
});
test("Codex distingue assinatura, chave, ausência de conta e programa ausente", async () => {
  const v = "codex-cli 0.177.3";
  assert.deepEqual(await estadoCodex(fake(v, "Logged in using ChatGPT")), {
    id: "codex", nome: "Codex", instalada: true, versao: "0.177.3", logada: true, metodo: "assinatura", plano: null,
  });
  assert.equal((await estadoCodex(fake(v, "Logged in using API key - x"))).metodo, "chave");
  assert.equal((await estadoCodex(fake(v, "Not logged in", 1))).logada, false);
  assert.equal((await estadoCodex(fake(null, ""))).instalada, false);
});

// ---- 01.7 · as ações da produção por pedido continuam dentro da ponte e da permissão do turno ----
test("as três ações novas permanecem dentro da ponte e da permissão do turno", () => {
  const nomes = ["planejar_producao", "programar_cena", "aplicar_skill"];
  const options = ["allow_always", "allow_once", "reject_once"].map(kind => ({ kind, optionId: kind }));
  const decidir = (toolCall, anunciadas) => responderPermissao({ toolCall, options }, anunciadas).outcome.optionId;
  for (const nome of nomes) {
    const toolCall = { title: "Run mcp_estudio_" + nome + "?", rawInput: {} };
    assert.equal(decidir(toolCall, nomes), "allow_once");
    // Sem a ação anunciada neste turno, ou com outra permissão no lugar, nunca há aprovação permanente.
    assert.equal(decidir(toolCall, []), "reject_once");
    assert.equal(decidir(toolCall, nomes.filter(n => n !== nome)), "reject_once");
    assert.equal(decidir({ title: "MCP Tool " + nome + "?", rawInput: { ServerName: "estudio", ToolName: nome } }, nomes), "allow_once");
    assert.equal(decidir({ title: "MCP Tool " + nome + "?", rawInput: { ServerName: "outro", ToolName: nome } }, nomes), "reject_once");
    assert.equal(decidir({ ...toolCall, rawInput: { CommandLine: "calc" } }, nomes), "reject_once");
  }
  const init = { type: "system", subtype: "init", session_id: "qa", tools: nomes.map(n => "mcp__estudio__" + n),
    mcp_servers: [{ name: "estudio", status: "connected" }] };
  assert.equal(traduzirClaude(init).tipo, "sessao");
  assert.equal(traduzirClaude({ ...init, tools: ["externa"] }).parar, true);
  assert.equal(traduzirClaude({ ...init, tools: [...init.tools, "Bash"] }).parar, true);
  assert.equal(traduzirClaude({ ...init, mcp_servers: [{ name: "estudio", status: "failed" }] }).parar, true);
  const a = argsCodex({ ponte: { script: "mcpEstudio.js", url: "http://127.0.0.1:3000" } });
  assert.ok(a.includes("mcp_servers.estudio.required=true"));
});
