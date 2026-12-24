import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, statSync } from "node:fs";
import path from "node:path";

// Os caminhos são resolvidos no servidor. A página nunca escolhe um programa
// arbitrário, um comando de shell ou o diretório de credenciais de outra conta.
export const programas = {
  codex: { nome: "Codex", cmd: "codex", pasta: "CODEX_HOME" },
  claude: { nome: "Claude", cmd: "claude", pasta: "CLAUDE_CONFIG_DIR" },
  grok: { nome: "Grok Build", cmd: "cursor-agent" },
  opencode: { nome: "OpenCode", cmd: "opencode" },
  gemini: { nome: "Antigravity", cmd: "agy", pasta: "GEMINI_HOME" },
  muse: { nome: "Muse Code", cmd: "muse" },
  pi: { nome: "Pi", cmd: "pi", pasta: "PI_CODING_AGENT_DIR" },
  kiro: { nome: "Kiro", cmd: "kiro-cli" },
};
const contexto = new AsyncLocalStorage();
const windows = process.platform === "win32";
const eArquivo = p => { try { return statSync(p).isFile(); } catch { return false; } };

export function binarios(tipo) {
  const cmd = programas[tipo].cmd;
  const opcoes = [];
  for (const pasta of (process.env.PATH || "").split(path.delimiter)) {
    if (!path.isAbsolute(pasta) || (windows && pasta.startsWith("\\\\"))) continue;
    opcoes.push(path.join(pasta, cmd + (windows ? ".exe" : "")));
    if (windows && tipo === "opencode") opcoes.push(path.join(pasta, "node_modules/@opencode/cli/bin/opencode.exe"));
    if (windows && tipo === "pi") opcoes.push(path.join(pasta, "node_modules/@earendil-works/pi-coding-agent/dist/cli.js"));
  }
  return [...new Set(opcoes)].filter(eArquivo);
}

export function resolverComando(cmd, args) {
  const perfil = contexto.getStore();
  if (!perfil || perfil.cmd !== cmd) return { cmd, args };
  if (!perfil.binario) return { cmd, args };
  return perfil.binario.endsWith(".js")
    ? { cmd: process.execPath, args: [perfil.binario, ...args] }
    : { cmd: perfil.binario, args };
}

export const variaveisDoPerfil = () => contexto.getStore()?.ambiente ?? {};
export const tipoDe = id => id.split("~")[0];
export function idValido(id) {
  return typeof id === "string" && Object.hasOwn(programas, tipoDe(id)) &&
    (tipoDe(id) === id || (!!programas[tipoDe(id)].pasta && /^[a-z]+~[a-f0-9]{16}$/.test(id)));
}

const propriedades = ["nome", "cor", "uso", "ativo", "binario"];
function validar(tipo, campos, atual, restaurando = false) {
  if (!campos || typeof campos !== "object" || Array.isArray(campos) ||
    Object.keys(campos).some(k => !propriedades.includes(k))) throw new Error("Preferência de provedor inválida.");
  const op = { ...atual, ...campos };
  if (typeof op.nome !== "string" || !/^[\p{L}\p{M}\d ._()+-]{1,42}$/u.test(op.nome.trim())) {
    throw new Error("Use um nome de até 42 caracteres, sem endereço de e-mail.");
  }
  op.nome = op.nome.trim();
  if (typeof op.cor !== "string" || (op.cor && !/^#[a-f\d]{6}$/i.test(op.cor))) throw new Error("Cor inválida.");
  if (typeof op.uso !== "boolean" || typeof op.ativo !== "boolean") throw new Error("Preferência inválida.");
  if (typeof op.binario !== "string" || (op.binario && op.binario !== programas[tipo].cmd &&
      !binarios(tipo).includes(op.binario))) {
    if (!restaurando) throw new Error("Use o comando padrão ou selecione uma instalação disponível neste PC.");
    op.binario = "";
    op.ativo = false;
  }
  if (op.binario === programas[tipo].cmd) op.binario = "";
  return op;
}

export function criarPerfis({ adaptadores, diretorio, pastaPerfis, iniciais = Object.keys(adaptadores) }) {
  const perfis = new Map();
  const padrao = tipo => ({ nome: programas[tipo].nome, cor: "", ativo: true, uso: true, binario: "" });
  const listar = () => [...perfis.keys()];
  const existe = id => perfis.has(id);
  const info = id => {
    const tipo = tipoDe(id);
    const dados = perfis.get(id);
    if (!dados) throw new Error("Provedor inexistente.");
    return { ...dados, tipo, id, isolado: tipo !== id, comando: programas[tipo].cmd };
  };
  function criar(tipo, campos = {}) {
    if (!Object.hasOwn(adaptadores, tipo) || !Object.hasOwn(programas, tipo)) throw new Error("Provedor não disponível neste servidor.");
    if (perfis.size >= 24) throw new Error("O estúdio aceita até 24 perfis.");
    const adicional = existe(tipo);
    if (adicional && !programas[tipo].pasta) throw new Error("Este provedor já usa a conta deste computador.");
    const id = adicional ? tipo + "~" + randomBytes(8).toString("hex") : tipo;
    const dados = padrao(tipo);
    if (adicional) {
      let n = 2;
      while ([...perfis.values()].some(p => p.nome === dados.nome + n)) n++;
      dados.nome += n;
      dados.cor = "#ef4444";
    }
    const novo = validar(tipo, campos, dados);
    perfis.set(id, novo);
    return id;
  }
  function editar(id, campos) {
    const { tipo } = info(id);
    perfis.set(id, validar(tipo, campos, perfis.get(id)));
  }
  function remover(id) {
    if (!existe(id) || iniciais.includes(id)) throw new Error("Para um provedor padrão, use o interruptor.");
    perfis.delete(id);
  }
  function importar(registros) {
    perfis.clear();
    for (const id of iniciais) perfis.set(id, padrao(id));
    if (!Array.isArray(registros)) return;
    for (const item of registros.slice(0, 24)) {
      if (!idValido(item?.id)) continue;
      const { id, ...campos } = item;
      const tipo = tipoDe(id);
      if (!Object.hasOwn(adaptadores, tipo)) continue;
      try { perfis.set(id, validar(tipo, campos, padrao(tipo), true)); }
      catch { if (perfis.has(id)) perfis.get(id).ativo = false; }
    }
  }
  function executar(id, fn) {
    const { tipo, isolado, binario, comando } = info(id);
    const ambiente = {};
    if (isolado) {
      const pasta = path.join(pastaPerfis || path.join(diretorio(), "perfis"), id);
      if (!existsSync(pasta)) mkdirSync(pasta, { recursive: true, mode: 0o700 });
      ambiente[programas[tipo].pasta] = pasta;
      if (tipo === "gemini") Object.assign(ambiente, {
        AGY_ACP_FORCE_FILE_STORAGE: "1", AGY_CLI_FORCE_FILE_TOKEN_STORAGE: "1",
        AGY_CLI_DISABLE_AUTO_UPDATE: "true", SSH_CONNECTION: "127.0.0.1 0 127.0.0.1 0",
      });
    }
    const caminho = binario || (windows && ["opencode", "pi"].includes(tipo) ? binarios(tipo)[0] : "");
    return contexto.run({ cmd: comando, binario: caminho, ambiente }, () => fn(adaptadores[tipo], tipo));
  }
  importar();
  return { listar, existe, info, criar, editar, remover, executar, importar,
    exportar: () => listar().map(id => ({ id, ...perfis.get(id) })) };
}
