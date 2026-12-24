import path from "node:path";
import { ambienteDaCli, consultar, versaoDe } from "./ambiente.js";
import { resolverComando } from "./perfis.js";
import { ErroIa } from "./rodar.js";

// Os dois SDKs são opcionais, carregados só ao adicionar o provedor respectivo.
async function cursor(cwd) {
  const { Cursor, FileCredentialStore, Agent } = await import("@cursor/sdk");
  const store = new FileCredentialStore(path.resolve(cwd, "../perfis/grok/auth.json"));
  return { Cursor, Agent, store };
}

async function acessoCursor(store) {
  const estado = await store.load();
  if (!estado?.apiKey || (estado.apiKeyExpiresAtMs && Date.now() >= estado.apiKeyExpiresAtMs)) throw new ErroIa("login");
  return { apiKey: estado.apiKey };
}
function resposta(texto, aoEvento) {
  if (typeof texto !== "string" || !texto.trim() || texto.length > 128000) throw new ErroIa("outro");
  aoEvento({ tipo: "texto", delta: texto });
  return { texto };
}
const mensagem = ({ instrucoes, entrada }) => [instrucoes, "Apenas texto neste provedor. Não execute ações.", entrada].join("\n\n");

export const grok = {
  async estado(_executar, _sinal, { cwd, identificar }) {
    const sdk = await cursor(cwd).catch(() => null);
    if (!sdk) return { instalada: false, logada: false, pendencia: "O SDK do Grok Build não está disponível." };
    const status = await sdk.Cursor.auth.status({ store: sdk.store });
    const logada = status.status === "logged-in" && (!status.apiKeyExpiresAtMs || status.apiKeyExpiresAtMs > Date.now());
    if (logada) identificar(status.email);
    return { instalada: true, versao: "1.5.5", logada, metodo: logada ? "assinatura" : null };
  },
  async entrar(_id, { cwd, sinal }) {
    const { Cursor, store } = await cursor(cwd);
    const inicio = Promise.withResolvers();
    const fim = Cursor.auth.login({ store, signal: sinal, openBrowser: false, apiKeyName: "AdStudio Local",
      onLoginUrl: endereco => {
        const url = new URL(endereco);
        if (url.protocol !== "https:" || !/(^|\.)cursor\.(com|sh)$/.test(url.hostname)) throw new Error("Origem inesperada.");
        inicio.resolve(url.href);
      } }).then(() => true).catch(() => {
        inicio.reject(new Error("O login do Grok Build não foi concluído."));
        return false;
      });
    return { fim, url: await inicio.promise };
  },
  async sair(_id, { cwd }) {
    const { Cursor, store } = await cursor(cwd);
    await Cursor.auth.logout({ store });
    return true;
  },
  async modelos({ cwd }) {
    const { Cursor, store } = await cursor(cwd);
    const lista = await Cursor.models.list(await acessoCursor(store));
    return lista.map(m => ({ id: m.id, nome: m.displayName }));
  },
  async rodar(op) {
    const { Agent, store } = await cursor(op.cwd);
    const agente = await Agent.create({ ...await acessoCursor(store), model: { id: op.modelo }, tools: [],
      local: { cwd: op.cwd, settingSources: [], suppressDefaultShellExecutor: true } });
    let turno;
    const cancelar = () => { turno?.cancel().catch(() => {}); };
    try {
      op.sinal.throwIfAborted();
      turno = await agente.send(mensagem(op));
      op.sinal.addEventListener("abort", cancelar, { once: true });
      if (op.sinal.aborted) cancelar();
      const fim = await turno.wait();
      return resposta(fim.result, op.aoEvento);
    } finally {
      op.sinal.removeEventListener("abort", cancelar);
      await agente.close?.();
    }
  },
};

const cliente = { name: "estudio", title: "AdStudio", version: "1.0.0" };
async function modelosMuse({ cwd, sinal }) {
  const { spawnMspConnection } = await import("@muse-code/sdk");
  const alvo = resolverComando("muse", ["serve"]);
  const canal = spawnMspConnection({ command: alvo.cmd, args: alvo.args, cwd, env: ambienteDaCli() });
  const fechar = () => { canal.close().catch(() => {}); };
  sinal?.addEventListener("abort", fechar, { once: true });
  try {
    const host = await canal.initialize({ clientInfo: cliente, capabilities: { requestedCapabilities: [] } });
    const { models } = await host.connection.request("model/list", {});
    return models.filter(m => m.providerId === "meta").map(m => ({ id: m.modelId, nome: m.displayLabel }));
  } finally {
    sinal?.removeEventListener("abort", fechar);
    await canal.close();
  }
}
export const muse = {
  async estado(executar = consultar, sinal, { cwd }) {
    const versao = await versaoDe("muse", executar, sinal);
    if (!versao) return { instalada: false, logada: false };
    const modelos = await modelosMuse({ cwd, sinal }).catch(() => []);
    // O catálogo embarcado no Muse pode existir sem login. Só auth status
    // positivo autoriza uma chamada pela conta.
    const r = await executar("muse", ["auth", "status"], sinal, cwd);
    const logada = !!modelos.length && r.codigo === 0 && /^(?:signed in|logged in|authenticated)\b/im.test(r.saida);
    return { instalada: true, logada, versao, metodo: logada ? "assinatura" : null,
      pendencia: logada ? undefined : "Confirme o login na instalação local do Muse Code." };
  },
  modelos: modelosMuse,
  async rodar(op) {
    const { MuseClient } = await import("@muse-code/sdk");
    const client = await MuseClient.spawn({ museBin: resolverComando("muse", []).cmd, args: ["serve"],
      clientInfo: cliente, env: ambienteDaCli() });
    const fechar = () => { client.close().catch(() => {}); };
    op.sinal.addEventListener("abort", fechar, { once: true });
    try {
      op.sinal.throwIfAborted();
      const sessao = await client.startSession({ workspaceRoot: op.cwd, modelId: op.modelo,
        providerId: "meta", approvalMode: "denyUnmatched" });
      const turno = await sessao.sendUserTurn({ input: [{ type: "text", text: mensagem(op) }] });
      const itens = new Map();
      for await (const item of turno.items()) if (item.kind === "agentMessage") itens.set(item.itemId, item.text);
      await turno.completed;
      return resposta([...itens.values()].join("\n"), op.aoEvento);
    } finally {
      op.sinal.removeEventListener("abort", fechar);
      await client.close();
    }
  },
};
