// O cliente e a ponte são reais. Só o modelo é simulado, em um endereço de loopback.
// A aplicação não lê configurações de provedor desse teste.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import express from "express";
import { apiTeste, pastaTemporaria, servir } from "../server/apoioTeste.js";
import { argsCodex, traduzirCodex } from "../server/ia/codex.js";
import { rodarCli } from "../server/ia/rodar.js";
import { midiaDeTeste } from "./apoio-midia.mjs";
import { catalogoEsperado } from "../server/contratoMcpTeste.js";

const script = fileURLToPath(new URL("../server/mcpEstudio.js", import.meta.url));
const bin = process.env.FRAMEANYTHING_QA_CODEX;
const modelo = "gpt-6.3-astra";

function ambiente(cwd) {
  const home = join(cwd, "perfil");
  mkdirSync(home);
  const temporaria = join(cwd, "temporarios");
  mkdirSync(temporaria);
  const local = { HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home, CODEX_HOME: home,
    TMP: temporaria, TEMP: temporaria, TMPDIR: temporaria, NO_PROXY: "127.0.0.1,localhost", HTTP_PROXY: "http://127.0.0.1:1",
    HTTPS_PROXY: "http://127.0.0.1:1", PATH: [dirname(bin), dirname(process.execPath)].join(delimiter) };
  if (process.platform === "win32") {
    local.SystemRoot = process.env.SystemRoot;
    local.PATH += delimiter + join(local.SystemRoot, "System32");
  }
  return local;
}

function responder(res, id, item) {
  const response = { id, object: "response", model: modelo };
  const eventos = [
    { type: "response.created", response: { ...response, status: "in_progress", output: [] } },
    { type: "response.output_item.done", output_index: 0, item },
    { type: "response.completed", response: { ...response, status: "completed", output: [item],
      usage: { input_tokens: 20, output_tokens: 1, total_tokens: 21 } } },
  ];
  res.type("text/event-stream").end(eventos.map((e, sequence_number) =>
    "event: " + e.type + "\ndata: " + JSON.stringify({ ...e, sequence_number }) + "\n\n").join(""));
}

for (const modo of ["Ask", "Build"]) test("Codex 0.179.0 · ponte e catálogo efetivo em " + modo, { timeout: 60000 }, async t => {
  assert.ok(bin && isAbsolute(bin), "Informe o executável conferido em FRAMEANYTHING_QA_CODEX.");
  const cwd = pastaTemporaria(t);
  const env = ambiente(cwd);
  assert.match(execFileSync(bin, ["--version"], { cwd, env, encoding: "utf8", windowsHide: true, timeout: 15000 }), /\b0\.179\.0\b/);
  const modeloLocal = express().use(express.json({ limit: "4mb" }));
  const pedidos = [];
  const testarRetomada = modo === "Ask";
  let corte = false;
  modeloLocal.post("/v1/responses", (req, res) => {
    const { input, client_metadata } = req.body;
    const grupos = JSON.parse(client_metadata["x-codex-turn-metadata"]).tool_namespaces_info;
    const catalogo = Object.fromEntries(Object.entries(grupos).map(([nome, grupo]) => [nome, Object.keys(grupo.functions).sort()]));
    const diretas = input.filter(i => i.type === "additional_tools").flatMap(i => i.tools)
      .filter(g => g.name === "mcp__estudio").flatMap(g => g.tools.map(a => a.name)).sort();
    pedidos.push({ catalogo, diretas, semConta: !req.headers.authorization,
      consultou: input.some(i => i.type === "function_call_output" && i.call_id === "leitura" && JSON.stringify(i.output).includes("variacoes")) });
    // Interrompa o fluxo só depois de a consulta terminar. A CLI real deve
    // retomar a resposta sem repetir a chamada ao estúdio.
    if (testarRetomada && pedidos.length === 2) {
      corte = true;
      const inicio = { type:"response.created", sequence_number:0,
        response:{id:"resp_corte", object:"response", status:"in_progress", output:[]} };
      return res.type("text/event-stream").end("event: response.created\ndata: " + JSON.stringify(inicio) + "\n\n");
    }
    if (pedidos.length === 1) {
      responder(res, "resp_1", { type: "function_call", id: "fc_1", call_id: "leitura",
        namespace: "mcp__estudio", name: "ver_estado", arguments: "{}", status: "completed" });
    } else {
      responder(res, "resp_2", { type: "message", id: "msg_2", role: "assistant", status: "completed",
        content: [{ type: "output_text", text: "OK", annotations: [] }] });
    }
  });
  const alvo = await servir(t, modeloLocal);
  const pronto = Promise.withResolvers();
  const { api, url } = await apiTeste(t, {
    pastasVideo: {}, midia: midiaDeTeste(), adaptadores: { codex: {} }, pastaDados: join(cwd, "dados"),
    rodarIa: async ({ token, ferramentas }) => {
      try {
        const args = argsCodex({ modelo, ponte: { script, url, token } });
        assert.ok(args.every(a => !a.includes(token)));
        args.splice(args.length - 1, 0, "-c", 'model_provider="teste"',
          "-c", 'model_providers.teste={name="Teste",base_url="' + alvo.url + '/v1",wire_api="responses",requires_openai_auth=false,supports_websockets=false,stream_max_retries=' + (testarRetomada ? 2 : 0) + ',request_max_retries=0}',
          "-c", "features.tool_registry.turn_metadata_includes_tool_info=true",
          "-c", "analytics.enabled=false", "-c", "check_for_update_on_startup=false");
        const etapas = [], saidas = [];
        let acoes = 0;
        const r = await rodarCli({ cmd: bin, args, cwd, env: { ...env, ESTUDIO_TURNO_TOKEN: token },
          entrada: "Consultar a campanha fictícia.", sinal: AbortSignal.timeout(35000),
          traduzir: evento => {
            if (evento.type === "item.completed" && evento.item?.type === "mcp_tool_call") acoes++;
            return traduzirCodex(evento);
          },
          aoEvento: e => { if (e.tipo === "progresso") etapas.push(e.etapa); },
          aoFechar: n => saidas.push(n),
        });
        assert.equal(r.texto, "OK");
        assert.equal(corte, testarRetomada);
        assert.equal(etapas.includes("reconectando"), testarRetomada);
        assert.deepEqual(saidas, [0]);
        assert.equal(acoes, 1);
        assert.equal(pedidos.length, testarRetomada ? 3 : 2);
        const esperadas = catalogoEsperado(modo === "Build");
        assert.deepEqual([...ferramentas].sort(), esperadas);
        for (const p of pedidos) {
          assert.ok(p.semConta);
          // exec e wait são do orquestrador JS do Astra. Não pode haver ferramentas
          // aninhadas de terminal, edição de arquivos, navegador ou subagentes.
          assert.deepEqual(p.catalogo, { functions: ["exec", "send_message_to_user_async", "wait"], mcp__estudio: esperadas });
          assert.deepEqual(p.diretas, esperadas);
        }
        assert.ok(pedidos.slice(1).every(p => p.consultou));
        pronto.resolve();
      } catch (erro) { pronto.reject(erro); }
      return { ia: "codex", texto: "OK" };
    },
  });
  assert.equal((await api("chat", { texto: "Consulta de exemplo", modo })).status, 202);
  await pronto.promise;
});
