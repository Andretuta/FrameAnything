import { Dpapi, isPlatformSupported } from "@primno/dpapi";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cofreLinux } from "./segredosLinux.js";

// A API nativa mantém compatibilidade com o cofre já criado para este usuário.
// Não inicia outro processo e nunca grava texto sem proteção.
function proteger(entrada, abrir) {
  if (!isPlatformSupported) throw new Error("A proteção local de credenciais requer Windows.");
  try {
    return abrir ? Dpapi.unprotectData(entrada, null, "CurrentUser")
      : Dpapi.protectData(entrada, null, "CurrentUser");
  } catch {
    throw new Error("Não foi possível acessar a proteção de credenciais do Windows.");
  }
}

export function criarCofre(pastaDados) {
  if (process.platform === "linux") return cofreLinux(pastaDados);
  const dir = join(pastaDados, "credenciais");
  const cache = new Map();
  function caminho(id) {
    if (!["elevenlabs", "higgsfield", "pedidos-higgsfield"].includes(id)) throw new Error("Serviço desconhecido.");
    return join(dir, id + ".dpapi");
  }
  return {
    async ler(id) {
      let dados;
      try { dados = await readFile(caminho(id)); }
      catch (e) { if (e.code === "ENOENT") { cache.delete(id); return null; } throw e; }
      const anterior = cache.get(id);
      if (anterior?.dados.equals(dados)) return anterior.valor;
      const texto = proteger(dados, true);
      let conteudo;
      try { conteudo = JSON.parse(texto.toString("utf8")); }
      finally { texto.fill(0); }
      if (conteudo.id !== id || conteudo.versao !== 1) throw new Error("Credencial local inválida.");
      cache.set(id, { dados, valor: conteudo.valor });
      return conteudo.valor;
    },
    async salvar(id, valor) {
      const destino = caminho(id);
      const temp = destino + "." + randomUUID() + ".tmp";
      const texto = Buffer.from(JSON.stringify({ id, versao: 1, valor }));
      let dados;
      try { dados = proteger(texto, false); }
      finally { texto.fill(0); }
      await mkdir(dir, { recursive: true });
      try {
        await writeFile(temp, dados, { flag: "wx", mode: 0o600 });
        await rename(temp, destino);
      } finally { await unlink(temp).catch(() => {}); }
    },
    async remover(id) {
      cache.delete(id);
      try { await unlink(caminho(id)); }
      catch (e) { if (e.code !== "ENOENT") throw e; }
    },
  };
}
