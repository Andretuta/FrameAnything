import { spawn } from "node:child_process";
import { once } from "node:events";
import { ambienteDaCli, consultar, versaoDe } from "./ambiente.js";
import { resolverComando, programas } from "./perfis.js";
import { encerrar } from "./rodar.js";

// São os subcomandos do próprio programa detectado. Nunca se solicita
// elevação, nunca se executa um script de instalação recebido da página.
const atualizacoes = {
  codex: ["update"], claude: ["update"], gemini: ["update"], kiro: ["update"], opencode: ["upgrade"],
};
export const gerenciavel = tipo => Object.hasOwn(atualizacoes, tipo) &&
  !(tipo === "codex" && process.env.ESTUDIO_EMPACOTADO === "1");

export async function atualizarRuntime(tipo, { versao, cwd }) {
  if (!gerenciavel(tipo)) throw new Error("Atualize este programa pelo distribuidor oficial.");
  const cmd = programas[tipo].cmd;
  const antes = await versaoDe(cmd, consultar);
  if (!antes || antes !== versao) throw new Error("A instalação mudou. Verifique a versão e tente de novo.");
  const alvo = resolverComando(cmd, atualizacoes[tipo]);
  const filho = spawn(alvo.cmd, alvo.args, { cwd, stdio: "ignore", shell: false, windowsHide: true, env: ambienteDaCli() });
  const prazo = setTimeout(() => encerrar(filho), 240000);
  try {
    const [codigo] = await once(filho, "close");
    if (codigo !== 0) throw new Error("O atualizador oficial não concluiu. Consulte as instruções de instalação.");
    const depois = await versaoDe(cmd, consultar);
    if (!depois) throw new Error("Não consegui verificar a versão após a atualização.");
    return { antes, depois };
  } finally { clearTimeout(prazo); }
}
