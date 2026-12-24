import { existsSync, mkdirSync, accessSync, constants } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { spawn } from "node:child_process";

export function navegadorLocal(env = process.env, plataforma = process.platform, existe = existsSync) {
  const bases = [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter(Boolean);
  const opcoes = plataforma === "win32" ? [
    ...bases.map(b => join(b, "Google/Chrome/Application/chrome.exe")),
    ...bases.map(b => join(b, "Microsoft/Edge/Application/msedge.exe")),
  ] : ["/usr/bin/google-chrome-stable", "/usr/bin/google-chrome", "/usr/bin/chromium",
    "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge-stable"];
  return opcoes.find(p => existe(p));
}

export function caminhosPacote(raiz, portatil, local) {
  // A conta da IA fica neste usuário mesmo se o aplicativo vier de um pendrive.
  return {
    dados: portatil ? resolve(raiz, "..", "Dados") : join(local, "dados"),
    contas: join(local, "contas", portatil ? "portatil" : "instalado"),
    codex: join(local, "contas", portatil ? "codex-portatil" : "codex"),
    runtime: join(raiz, "runtime"),
  };
}

export function prepararPacote(raiz, opcoes, argv = process.argv) {
  const portatil = argv.includes("--portatil");
  if (!portatil && !argv.includes("--instalado")) return null;
  if (!opcoes.prod || opcoes.host !== "127.0.0.1" || opcoes.aberto)
    throw new Error("A versão empacotada só pode iniciar neste computador.");
  const win = process.platform === "win32";
  const local = win ? join(process.env.LOCALAPPDATA, "AdStudio") :
    join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "adstudio");
  const { dados, contas, codex, runtime } = caminhosPacote(raiz, portatil, local);
  for (const pasta of [dados, contas, codex]) {
    mkdirSync(pasta, { recursive: true, mode: 0o700 });
    accessSync(pasta, constants.W_OK);
  }
  const bin = join(runtime, "bin");
  const cli = join(runtime, "codex", "bin");
  for (const arq of [join(bin, "node"), join(bin, "ffprobe"), join(bin, "ffmpeg"), join(cli, "codex")]) {
    if (!existsSync(arq + (win ? ".exe" : ""))) throw new Error("Pacote incompleto. Extraia o aplicativo inteiro.");
  }
  process.env.PATH = [bin, cli, join(runtime, "codex", "codex-path"), process.env.PATH].filter(Boolean).join(delimiter);
  process.env.CODEX_HOME = codex;
  process.env.ESTUDIO_DADOS = dados;
  process.env.ESTUDIO_EMPACOTADO = "1";
  return {
    portatil, dados, contas, primeiraVez: !existsSync(join(dados, "estudio.json")),
    pastasVideo: { motion: join(raiz, "motion_pacotes", "_vitrine") },
  };
}

export function abrirNoLinux(url) {
  const processo = spawn("/usr/bin/xdg-open", [url], { stdio: "ignore", detached: true });
  processo.on("error", () => console.warn("Abra o endereço local no navegador."));
  processo.unref();
}
