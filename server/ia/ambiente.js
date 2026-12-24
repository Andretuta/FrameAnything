import { execFile } from "node:child_process";
import { resolverComando, variaveisDoPerfil } from "./perfis.js";

export function respostaDaSondagem(texto, esperado) {
  return typeof texto === "string" && texto.trim().toLowerCase().replace(/[.!]$/, "") === esperado;
}

export function ambienteDaCli(acesso = "conta", env = process.env) {
  const copia = { ...env };
  const perfil = variaveisDoPerfil();
  for (const chave of Object.keys(copia)) {
    const nome = chave.toUpperCase();
    if (Object.hasOwn(perfil, nome) || /^(ELEVENLABS_|HIGGSFIELD_|HF_API_)/.test(nome)) { delete copia[chave]; continue; }
    if (/^(GOOGLE_|GEMINI_|ANTIGRAVITY_|CLOUDSDK_|KIRO_API_KEY|OPENCODE_|MUSE_API_KEY|CURSOR_API_KEY|PI_API_KEY|AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY|AWS_SESSION_TOKEN)/.test(nome)) {
      delete copia[chave];
      continue;
    }
    if (acesso === "chave" && nome === "ANTHROPIC_API_KEY") continue;
    if (/(?:^|_)(?:TOKEN|SECRET|PASSWORD|PASSWD|API_KEY|APIKEY|PRIVATE_KEY|ACCESS_KEY)$/.test(nome) ||
        /^(?:SSH_AUTH_SOCK|NODE_OPTIONS|NODE_PATH|LD_PRELOAD|DYLD_INSERT_LIBRARIES)$/.test(nome)) {
      delete copia[chave];
      continue;
    }
    if (/^(ANTHROPIC_(API_KEY|AUTH_TOKEN|BASE_URL)|OPENAI_(API_KEY|BASE_URL)|CODEX_API_KEY|CLAUDE_CODE_OAUTH_TOKEN|CLAUDE_CODE_USE_.*|CLAUDECODE|CLAUDE_CODE_ENTRYPOINT|CODEX_THREAD_ID|CODEX_INTERNAL_ORIGINATOR_OVERRIDE)$/.test(nome)) {
      delete copia[chave];
    }
  }
  return Object.assign(copia, perfil);
}

export function consultar(cmd, args, sinal, cwd) {
  if (sinal?.aborted) return Promise.resolve({ codigo: null, saida: "" });
  return new Promise(resolve => {
    const alvo = resolverComando(cmd, args);
    execFile(alvo.cmd, alvo.args, { cwd, signal: sinal, timeout: 15_000, windowsHide: true, env: ambienteDaCli(), maxBuffer: 256 * 1024 },
      (erro, saida, avisos) => resolve({
        codigo: !erro ? 0 : typeof erro.code === "number" ? erro.code : null,
        saida: (saida || avisos || "").trim(),
      }));
  });
}

export async function versaoDe(cmd, executar, sinal) {
  if (sinal?.aborted) return null;
  const { codigo, saida } = await executar(cmd, ["--version"], sinal);
  return codigo === 0 ? saida?.match(/\d+\.\d+\.\d+/)?.[0] ?? null : null;
}
