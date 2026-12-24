import { spawn } from "node:child_process";
import { once } from "node:events";
import { ambienteDaCli, consultar } from "./ambiente.js";
import { iniciarCodex } from "./codex.js";
import { dialogar } from "./stdio.js";
import { encerrar } from "./rodar.js";
import { resolverComando } from "./perfis.js";
import path from "node:path";

const comandos = {
  claude: { entrar: ["claude", "auth", "login", "--claudeai"], sair: ["claude", "auth", "logout"] },
  codex: { entrar: ["codex", "login"], sair: ["codex", "logout"] },
  gemini: { entrar: ["agy", "login"], sair: ["agy", "logout"] },
  opencode: { entrar: ["opencode", "auth", "login"] },
  kiro: { entrar: ["kiro-cli", "login"], sair: ["kiro-cli", "logout"] },
  pi: { entrar: ["pi"] },
  muse: { entrar: ["muse", "login"] },
};

export function podeSair(id) { return !!comandos[id]?.sair; }
export async function sairDoPrograma(id, executar = consultar) {
  if (!Object.hasOwn(comandos, id) || !podeSair(id)) throw new Error("Saia pelo programa oficial.");
  const [cmd, ...args] = comandos[id].sair;
  const { codigo } = await executar(cmd, args);
  return codigo === 0;
}

// O próprio app-server mantém a chave de autorização, recebe o retorno do
// navegador e grava a sessão. Só o endereço público de entrada sai deste módulo.
export async function loginCodex({ cwd, sinal, dispositivo = false, transporte = dialogar }) {
  const inicio = Promise.withResolvers();
  const completo = Promise.withResolvers();
  let loginId;
  function notificar({ method, params }) {
    if (method === "account/login/completed" && loginId && params?.loginId === loginId) {
      completo.resolve(params.success === true);
    }
  }
  const cancelar = () => completo.resolve(false);
  sinal.addEventListener("abort", cancelar, { once: true });
  const fim = transporte({ cmd: "codex", args: ["app-server", "--stdio"], cwd, sinal, notificar, aoFechar: cancelar }, async canal => {
    await iniciarCodex(canal);
    const resposta = await canal.pedir("account/login/start", { type: dispositivo ? "chatgptDeviceCode" : "chatgpt" });
    const url = new URL(dispositivo ? resposta.verificationUrl : resposta.authUrl);
    if (!resposta.loginId || !["https://auth.openai.com", "https://chatgpt.com"].includes(url.origin) ||
        url.username || url.password || (dispositivo && !/^[a-z0-9-]{4,24}$/i.test(resposta.userCode ?? ""))) {
      throw new Error("Endereço de autenticação inválido.");
    }
    loginId = resposta.loginId;
    inicio.resolve({ url: url.href, ...(dispositivo ? { codigo: resposta.userCode } : {}) });
    return completo.promise;
  }).catch(() => {
    inicio.reject(new Error("Não foi possível iniciar o login do Codex."));
    return false;
  }).finally(() => sinal.removeEventListener("abort", cancelar));
  return { ...await inicio.promise, fim };
}

export async function iniciarLogin(id, { cwd, sinal, dispositivo } = {}) {
  if (!Object.hasOwn(comandos, id)) throw new Error("IA desconhecida.");
  if (id === "codex") return loginCodex({ cwd, sinal, dispositivo });
  const comando = comandos[id].entrar;
  if (process.platform !== "win32") return { manual: comando.join(" ") + (id === "pi" ? " e /login" : "") };
  // Só comandos constantes. O programa oficial recebe o código de uso único
  // em sua própria janela. /wait permite distinguir cancelamento de sucesso.
  const env = ambienteDaCli();
  const alvo = resolverComando(comando[0], []);
  if (path.isAbsolute(alvo.cmd) && alvo.cmd !== process.execPath) {
    const chave = Object.keys(env).find(k => k.toUpperCase() === "PATH") ?? "PATH";
    env[chave] = path.dirname(alvo.cmd) + path.delimiter + (env[chave] ?? "");
  }
  const janela = spawn("cmd.exe", ["/d", "/c", "start", "", "/wait", "cmd.exe", "/d", "/c", ...comando],
    { cwd, windowsHide: true, stdio: "ignore", shell: false, env });
  const parar = () => encerrar(janela);
  sinal?.addEventListener("abort", parar, { once: true });
  const fim = once(janela, "close").then(([codigo]) => codigo === 0).catch(() => false)
    .finally(() => sinal?.removeEventListener("abort", parar));
  await once(janela, "spawn");
  return { fim, ...(id === "pi" ? { instrucao: "Digite /login na janela do Pi e saia após conectar." } : {}) };
}

// Um login por vez neste computador. Nem o link de autorização nem o processo
// transitório são persistidos ou transmitidos pelo fluxo de eventos.
export function criarLogin({ perfis, diretorio, atualizar, iniciar = iniciarLogin }) {
  let pendente = null;
  function cancelar() {
    const atual = pendente;
    pendente = null;
    atual?.controle.abort();
  }
  async function entrar(id, dispositivo = false) {
    if (pendente) throw new Error("Há um login em andamento.");
    const controle = new AbortController();
    const sinal = AbortSignal.any([controle.signal, AbortSignal.timeout(5 * 60_000)]);
    const atual = { id, controle };
    pendente = atual;
    try {
      const expirou = new Promise(resolve => sinal.addEventListener("abort", () => resolve(null), { once: true }));
      const resultado = await Promise.race([expirou,
        perfis.executar(id, (a, tipo) => (a.entrar ?? iniciar)(tipo, { cwd: diretorio(), sinal, dispositivo }))]);
      if (sinal.aborted) throw new Error("A tentativa de login expirou.");
      const { fim, url, codigo, manual, instrucao } = resultado ?? {};
      if (fim) {
        Promise.race([fim, expirou]).catch(() => false).then(ok => {
          if (pendente !== atual) return;
          pendente = null;
          atualizar(id, !!ok && !sinal.aborted);
        });
      } else pendente = null;
      return { url, codigo, manual, instrucao };
    } catch (e) {
      if (pendente === atual) cancelar();
      throw e;
    }
  }
  return { entrar, cancelar, atual: () => pendente?.id ?? null };
}
