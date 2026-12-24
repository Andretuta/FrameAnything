// A pasta contém só um identificador aleatório por item. O conteúdo pertence
// ao Secret Service da sessão gráfica. A entrada padrão evita segredo em argv.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

const indisponivel = () => new Error("Desbloqueie o cofre de senhas do Linux e confira o serviço de segredos.");
const limite = 1024 * 1024;
function secretTool(acao, item, corpo) {
  const args = [acao, ...(acao === "store" ? ["--label=AdStudio Local"] : []),
    "application", "adstudio-local", "item", item];
  return new Promise((ok, falhar) => {
    const processo = spawn("/usr/bin/secret-tool", args, {
      stdio: ["pipe", "pipe", "ignore"], timeout: 25000, windowsHide: true,
    });
    let bytes = 0;
    const saida = [];
    processo.on("error", () => falhar(indisponivel()));
    processo.stdin.on("error", () => falhar(indisponivel()));
    processo.stdout.on("data", dados => {
      bytes += dados.length;
      if (bytes > limite) processo.kill();
      else saida.push(dados);
    });
    processo.on("close", codigo => codigo === 0 && bytes <= limite
      ? ok(Buffer.concat(saida).toString("utf8")) : falhar(indisponivel()));
    processo.stdin.end(corpo);
  });
}

export function cofreLinux(pasta, executar = secretTool) {
  const cache = new Map(), pendentes = new Map();
  const arquivo = id => join(pasta, "credenciais", id + ".servico");
  async function identificador(id) {
    try {
      const chave = await readFile(arquivo(id), "utf8");
      if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(chave)) throw indisponivel();
      return chave;
    } catch (e) { if (e.code === "ENOENT") return null; throw e; }
  }
  function operar(id, fn) {
    if (!["elevenlabs", "higgsfield", "pedidos-higgsfield"].includes(id))
      return Promise.reject(new Error("Serviço desconhecido."));
    const antes = pendentes.get(id) ?? Promise.resolve();
    const tarefa = antes.catch(() => {}).then(() => fn(id));
    pendentes.set(id, tarefa);
    return tarefa.finally(() => { if (pendentes.get(id) === tarefa) pendentes.delete(id); });
  }
  return {
    ler: id => operar(id, async () => {
      const chave = await identificador(id);
      if (!chave) return null;
      if (cache.get(id)?.chave === chave) return cache.get(id).valor;
      const item = JSON.parse(await executar("lookup", chave));
      if (item.versao !== 1 || item.id !== id) throw indisponivel();
      cache.set(id, { chave, valor: item.valor });
      return item.valor;
    }),
    salvar: (id, valor) => operar(id, async () => {
      const anterior = await identificador(id);
      const chave = anterior ?? randomUUID();
      const texto = JSON.stringify({ versao: 1, id, valor });
      if (Buffer.byteLength(texto) > limite - 1) throw indisponivel();
      if (!anterior) await mkdir(join(pasta, "credenciais"), { recursive: true, mode: 0o700 });
      await executar("store", chave, texto);
      if (!anterior) {
        try { await writeFile(arquivo(id), chave, { flag: "wx", mode: 0o600 }); }
        catch (e) { await executar("clear", chave).catch(() => {}); throw e; }
      }
      cache.set(id, { chave, valor });
    }),
    remover: id => operar(id, async () => {
      const chave = await identificador(id);
      cache.delete(id);
      if (!chave) return;
      await executar("clear", chave);
      await unlink(arquivo(id));
    }),
  };
}
