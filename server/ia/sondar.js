// Diagnóstico manual. O estúdio nunca dispara uma sondagem ao abrir ou conferir o login.
import express from "express";
import { once } from "node:events";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { criarApiRouter } from "../api.js";
import { argsClaude, estadoClaude, traduzirClaude } from "./claude.js";
import { argsCodex, estadoCodex, traduzirCodex } from "./codex.js";
import { rodarCli } from "./rodar.js";
import { ambienteDaCli, respostaDaSondagem } from "./ambiente.js";

const [, , cmd, consentimento] = process.argv;
if (!["claude", "codex"].includes(cmd) || consentimento !== "--usar-cota") {
  console.error("O diagnóstico usa a assinatura. Com autorização, informe claude ou codex e --usar-cota.");
  process.exit(2);
}
const claude = cmd === "claude";
const estado = await (claude ? estadoClaude : estadoCodex)();
if (!estado.logada || estado.metodo !== "assinatura") {
  console.error("Assinatura indisponível. Não iniciei a sondagem.");
  process.exit(1);
}
const raiz = path.resolve(import.meta.dirname, "../..");
const destino = path.join(raiz, "dados/sondagem");
mkdirSync(destino, { recursive: true });
const cwd = mkdtempSync(path.join(destino, "temporario-"));
for (const nome of ["AGENTS.md", "instrucoes.md"]) {
  copyFileSync(path.join(import.meta.dirname, "instrucoes.md"), path.join(cwd, nome));
}
const app = express();
const servidor = app.listen(0, "127.0.0.1");
await once(servidor, "listening");
const url = "http://127.0.0.1:" + servidor.address().port;
let sessaoId = null;
async function testar({ partes, token, sinal }) {
  const segunda = !!sessaoId;
  const esperado = segunda ? "ok" : "pronto";
  const args = (claude ? argsClaude : argsCodex)({
    sessaoId, arquivoInstrucoes: path.join(cwd, "instrucoes.md"),
    ponte: { script: path.join(raiz, "server/mcpEstudio.js"), url, token },
  });
  const amostra = [];
  const { sessaoId: id, texto: final } = await rodarCli({
    cmd, args, cwd, env: { ...ambienteDaCli(), ESTUDIO_TURNO_TOKEN: token }, entrada: partes.mensagem,
    sinal: AbortSignal.any([sinal, AbortSignal.timeout(120_000)]),
    traduzir(e) {
      // Use o mesmo leitor do chat e guarde só os tipos de evento, sem dados da conta.
      if (/^[a-z_.]+$/.test(e.type)) amostra.push({ type: e.type,
        ...(e.item && ["agent_message", "mcp_tool_call"].includes(e.item.type) && { item: { type: e.item.type } }) });
      if (claude && e.subtype === "init" && !e.mcp_servers?.some(s => s.name === "estudio" && s.status === "connected")) {
        return { tipo: "erro", mensagem: "ponte", parar: true };
      }
      return claude ? traduzirClaude(e) : traduzirCodex(e);
    },
  });
  if (!id || (segunda && id !== sessaoId) || !respostaDaSondagem(final, esperado)) {
    throw new Error("Não confirmei a resposta ou a sessão.");
  }
  sessaoId = id;
  writeFileSync(path.join(destino, cmd + (segunda ? "-retomada" : "-turno") + ".jsonl"),
    amostra.map(e => JSON.stringify(e)).join("\n") + "\n");
  return { ia: cmd, sessaoId, texto: esperado };
}
const router = criarApiRouter({}, { pastaDados: cwd, rodarIa: testar });
app.use("/api", router);
try {
  const chat = url + "/api/studio/chat";
  for (const texto of ["Chame a ferramenta ver_estado e depois responda só: pronto.", "Responda só: ok."]) {
    const inicio = await fetch(chat, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto }) });
    if (inicio.status !== 202) throw new Error("Não consegui iniciar o turno.");
    let estado;
    do {
      await new Promise(resolve => setTimeout(resolve, 200));
      estado = await (await fetch(chat)).json();
    } while (estado.turno);
    const resposta = estado.mensagens.at(-1);
    if (resposta.erro || (estado.mensagens.length === 2 && !resposta.atividades.some(a => a.nome === "ver_estado" && a.ok))) {
      throw new Error("Falha na resposta, na ponte ou na retomada.");
    }
    console.log(cmd + " · " + resposta.texto + " · " + resposta.atividades.length + " ação(ões).");
  }
} finally {
  router.fechar();
  servidor.close();
  rmSync(cwd, { recursive: true, force: true, maxRetries: 4 });
}
