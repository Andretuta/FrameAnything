import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import { createInterface } from "node:readline";
import { ambienteDaCli } from "./ambiente.js";
import { resolverComando } from "./perfis.js";
import { classificarErro, encerrar, ErroIa } from "./rodar.js";

// Conversa por linhas JSON com o programa oficial. A saída bruta nunca vai para a interface.
const isolamentoOpenCode = new Set(["OPENCODE_DISABLE_PROJECT_CONFIG", "OPENCODE_CONFIG_PROJECT_DISABLE",
  "OPENCODE_DISABLE_CLAUDE_CODE", "OPENCODE_DISABLE_CLAUDE_CODE_SKILLS", "OPENCODE_DISABLE_CLAUDE_CODE_PROMPT",
  "OPENCODE_CONFIG_DIR", "OPENCODE_CONFIG_CONTENT", "OPENCODE_DB"]);

export async function removerPasta(pasta) {
  // Após uma recusa ou cancelamento, o Windows pode manter a pasta de
  // trabalho aberta até o processo sair. Aguarde as tentativas de limpeza.
  if (pasta) {
    await rm(pasta, { recursive: true, force: true, maxRetries: 7, retryDelay: 75 })
      .catch(() => {}); // Não sobrescreva o resultado da revisão com um caminho local.
  }
}

export async function dialogar({ cmd, args, cwd, sinal, notificar, aoFechar, env }, executar) {
  if (sinal?.aborted) throw new ErroIa("outro", "cancelado");
  const alvo = resolverComando(cmd, args);
  const ambiente = ambienteDaCli();
  if (cmd === "opencode" && env) {
    for (const chave of isolamentoOpenCode) if (Object.hasOwn(env, chave)) ambiente[chave] = env[chave];
  }
  const filho = spawn(alvo.cmd, alvo.args, { cwd, env: ambiente, windowsHide: true, shell: false,
    detached: process.platform !== "win32" });
  const pendentes = new Map();
  let sequencia = 0, falha;
  const fim = new Promise(resolve => filho.once("close", resolve));
  const interromper = erro => {
    if (falha) return;
    falha = erro;
    aoFechar?.();
    for (const p of pendentes.values()) p.reject(erro);
    pendentes.clear();
    encerrar(filho);
  };
  const cancelar = () => interromper(new ErroIa("outro", "cancelado"));
  sinal?.addEventListener("abort", cancelar, { once: true });
  filho.once("error", e => interromper(new ErroIa(e.code === "ENOENT" ? "ausente" : "outro")));
  filho.once("close", () => interromper(new ErroIa("outro")));
  filho.stderr.resume();
  filho.stdin.on("error", () => interromper(new ErroIa("outro")));
  const enviar = dados => {
    if (falha) throw falha;
    filho.stdin.write(JSON.stringify(dados) + "\n");
  };
  function pedir(method, params, controleClaude = false) {
    const id = ++sequencia;
    return new Promise((resolve, reject) => {
      pendentes.set(id, { resolve, reject });
      enviar(controleClaude
        ? { type: "control_request", request_id: String(id), request: { subtype: method, ...params } }
        : { jsonrpc: "2.0", id, method, params });
    });
  }
  const linhas = createInterface({ input: filho.stdout, crlfDelay: Infinity });
  linhas.on("line", linha => {
    if (falha) return;
    let msg;
    try { msg = JSON.parse(linha); } catch { return; }
    if (!msg || typeof msg !== "object") return;
    try {
      if (msg.method) {
        const resposta = notificar?.(msg);
        if (msg.id != null) enviar({ jsonrpc: "2.0", id: msg.id, ...(resposta === undefined
          ? { error: { code: -32601, message: "Operação indisponível." } } : { result: resposta }) });
        return;
      }
      const controle = msg.type === "control_response" ? msg.response : null;
      const id = controle ? Number(controle.request_id) : msg.id;
      const pedido = pendentes.get(id);
      if (!pedido) return;
      pendentes.delete(id);
      if (msg.error || controle?.subtype === "error") {
        pedido.reject(new ErroIa(classificarErro(String(msg.error?.message ?? ""))));
      } else pedido.resolve(controle ? controle.response : msg.result);
    } catch (e) { interromper(e instanceof ErroIa ? e : new ErroIa("outro")); }
  });
  try {
    return await executar({ enviar, pedir });
  } finally {
    sinal?.removeEventListener("abort", cancelar);
    if (!falha) {
      filho.stdin.end();
      const timer = setTimeout(() => encerrar(filho), 800);
      await fim;
      clearTimeout(timer);
    }
    linhas.close();
  }
}
