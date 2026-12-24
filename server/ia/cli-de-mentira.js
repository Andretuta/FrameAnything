// Auxiliar exclusivo dos testes de execução de processos.
import { readFileSync } from "node:fs";

const [, , modo, arquivo] = process.argv;
const escrever = evento => console.log(JSON.stringify(evento));
switch (modo) {
  case "partida": {
    console.log("linha ignorada");
    const bytes = Buffer.from(JSON.stringify({ type: "item.completed", item: { type: "agent_message", text: "Ação" } }));
    const i = bytes.indexOf("ç") + 1;
    process.stdout.write(bytes.subarray(0, i));
    setTimeout(() => {
      process.stdout.write(bytes.subarray(i));
      console.log();
      escrever({ type: "turn.completed" });
    }, 50);
    break;
  }
  case "amostra": process.stdout.write(readFileSync(arquivo)); break;
  case "travada": setInterval(() => {}, 1000); break;
  case "falha-cota": console.error("usage limit reached"); process.exitCode = 1; break;
  case "falha-login": console.error("401 authentication"); process.exitCode = 1; break;
  case "falha-privada": console.error("token-privado pessoa@exemplo.org"); process.exitCode = 1; break;
  case "so-andamento":
    escrever({ type: "item.completed", item: { type: "agent_message", phase: "commentary", text: "Vou consultar a campanha." } });
    escrever({ type: "turn.completed" });
    break;
  case "fora-da-ponte":
    escrever({ type: "item.started", item: { type: "command_execution" } });
    escrever({ type: "item.completed", item: { type: "agent_message", text: "Texto inválido." } });
    escrever({ type: "turn.completed" });
    break;
  case "falsa-vitoria":
    escrever({ type: "item.completed", item: { type: "mcp_tool_call", server: "estudio", status: "failed" } });
    escrever({ type: "item.completed", item: { type: "agent_message", text: "Feito" } });
    escrever({ type: "turn.completed" });
    break;
  case "eco": {
    let entrada = "";
    for await (const pedaco of process.stdin) entrada += pedaco;
    escrever({ type: "thread.started", thread_id: "sessao-teste" });
    escrever({ type: "item.completed", item: { type: "agent_message", text: entrada } });
    escrever({ type: "turn.completed" });
    break;
  }
}
