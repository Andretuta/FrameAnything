import { spawn } from "node:child_process";
import { StringDecoder } from "node:string_decoder";
import { ambienteDaCli } from "./ambiente.js";
import { resolverComando } from "./perfis.js";
import { classificarErro, encerrar, ErroIa } from "./rodar.js";

// Identificadores reservados a assinaturas. Não aceitar provedores por chave.
export const provedoresPi = ["openai-codex", "github-copilot", "google-gemini-cli", "google-antigravity"];
// Sem extensões, ferramentas, skills, modelos de prompt, temas, arquivos de contexto ou sessão gravada.
export const piIsolado = ["--no-extensions", "--no-tools", "--no-prompt-templates", "--no-skills",
  "--no-themes", "--no-context-files", "--no-session"];

const LIMITE_TEXTO = 128_000;            // mesmo limite de rodarCli
const LIMITE_SAIDA = 16 * 1024 * 1024;   // bytes lidos do processo, incluindo eventos de streaming
const MAX_IMAGENS = 32;
const MAX_BASE64 = 40 * 1024 * 1024;
const LIMITE_MS = 240_000;

// Mesmo formato do catálogo: provedor de assinatura e um id simples. Sem ":" (sufixo de raciocínio do --model).
export const idPiVisual = id => typeof id === "string" && /^[a-z0-9-]+\/[A-Za-z0-9][\w.-]{0,99}$/.test(id) &&
  provedoresPi.includes(id.slice(0, id.indexOf("/")));

const entradaInvalida = () => new ErroIa("outro", "A entrada da revisão visual é inválida.");

// Converte a linha stream-json de entradaVisual para o prompt do RPC do Pi: uma mensagem e imagens em memória.
export function mensagemPi(entrada) {
  let objeto;
  try { objeto = JSON.parse(String(entrada).trim()); } catch { throw entradaInvalida(); }
  const conteudo = objeto?.type === "user" && objeto.message?.role === "user" && objeto.message.content;
  if (!Array.isArray(conteudo)) throw entradaInvalida();
  const textos = [], images = [];
  let base64 = 0;
  for (const bloco of conteudo) {
    if (bloco?.type === "text" && typeof bloco.text === "string") {
      // O RPC recebe imagens à parte: cada legenda "Frames ..." passa a nomear a imagem pela ordem de envio.
      textos.push(/^Frames /.test(bloco.text) ? "Image " + (images.length + 1) + ": " + bloco.text : bloco.text);
    } else if (bloco?.type === "image" && bloco.source?.type === "base64" && bloco.source.media_type === "image/jpeg" &&
        typeof bloco.source.data === "string" && bloco.source.data.startsWith("/9j/") &&
        /^[A-Za-z0-9+/]+={0,2}$/.test(bloco.source.data)) {
      base64 += bloco.source.data.length;
      if (images.length >= MAX_IMAGENS || base64 > MAX_BASE64) throw entradaInvalida();
      images.push({ type: "image", data: bloco.source.data, mimeType: "image/jpeg" });
    } else throw entradaInvalida();
  }
  if (!images.length || !textos.length) throw entradaInvalida();
  return { message: textos.join("\n"), images };
}

const mesmoModelo = (m, id) => !!m && typeof m === "object" && typeof m.provider === "string" && typeof m.id === "string" &&
  m.provider + "/" + m.id === id && Array.isArray(m.input) && m.input.includes("image");

// `lancamento` existe para os testes trocarem o executável; em produção é sempre o `pi` do perfil.
export async function revisarPi({ selecao, cwd, entrada, sinal, tarefa, antesDeEnviar }, lancamento = {}) {
  const { cmd = "pi", prefixo = [], limiteMs = LIMITE_MS } = lancamento;
  const modelo = selecao?.modelo;
  if (!idPiVisual(modelo) || typeof tarefa !== "string" || !tarefa.trim()) {
    throw new ErroIa("outro", "Este modelo do Pi não está disponível para revisão visual.");
  }
  if (sinal?.aborted) throw new ErroIa("outro", "cancelado");
  const { message, images } = mensagemPi(entrada);
  const provedor = modelo.slice(0, modelo.indexOf("/")), idModelo = modelo.slice(provedor.length + 1);
  const semConfirmacao = () => new ErroIa("outro",
    "O Pi não confirmou o modelo escolhido com entrada de imagem. Nenhuma imagem foi enviada.");

  const alvo = resolverComando(cmd, [...prefixo, ...piIsolado, "--offline", "--no-approve", "--mode", "rpc",
    "--model", modelo, "--system-prompt", tarefa]);
  const filho = spawn(alvo.cmd, alvo.args, { cwd, env: ambienteDaCli("conta"), shell: false, windowsHide: true,
    detached: process.platform !== "win32" });
  const pendentes = new Map();
  let falha, terminou = false, enviado = false, sequencia = 0, bytes = 0, avisos = "", pedaco = "";
  let final = null, motivoErro = "outro", resolverFim, rejeitarFim;
  const concluido = new Promise((resolve, reject) => { resolverFim = resolve; rejeitarFim = reject; });
  concluido.catch(() => {});
  const fechou = new Promise(resolve => filho.once("close", resolve));
  const interromper = erro => {
    if (falha || terminou) return;
    falha = erro;
    for (const p of pendentes.values()) p.reject(erro);
    pendentes.clear();
    rejeitarFim(erro);
    encerrar(filho);
  };
  const cancelar = () => interromper(new ErroIa("outro", "cancelado"));
  sinal?.addEventListener("abort", cancelar, { once: true });
  const relogio = setTimeout(() => interromper(new ErroIa("outro", "A revisão visual demorou demais.")), limiteMs);
  filho.once("error", e => interromper(new ErroIa(e.code === "ENOENT" ? "ausente" : "outro")));
  filho.once("close", () => interromper(new ErroIa(classificarErro(avisos))));
  filho.stdin.on("error", () => interromper(new ErroIa("outro")));
  filho.stderr.setEncoding("utf8").on("data", s => { avisos = (avisos + s).slice(-4096); });

  function pedir(type, extra = {}) {
    return new Promise((resolve, reject) => {
      if (falha) return reject(falha);
      const id = "r" + ++sequencia;
      pendentes.set(id, { resolve, reject });
      filho.stdin.write(JSON.stringify({ id, type, ...extra }) + "\n");
    });
  }
  function aoEvento(m) {
    if (m.type === "response") {
      const p = pendentes.get(m.id);
      if (!p) return;
      pendentes.delete(m.id);
      return m.success === true ? p.resolve(m.data) : p.reject(new ErroIa(classificarErro(String(m.error ?? ""))));
    }
    if (["extension_ui_request", "extension_error", "tool_execution_start", "auto_retry_start"].includes(m.type)) {
      return interromper(new ErroIa("outro", "O Pi tentou usar um recurso fora da revisão visual. A análise foi interrompida."));
    }
    if (!enviado) return;
    const a = m.message;
    if (m.type === "message_end" && a?.role === "assistant") {
      // Sem fallback: a resposta precisa vir do mesmo provedor e modelo que foram confirmados.
      if (a.provider !== provedor || a.model !== idModelo) return interromper(semConfirmacao());
      if (Array.isArray(a.content) && a.content.some(c => c?.type === "toolCall")) {
        return interromper(new ErroIa("outro", "O Pi solicitou uma ferramenta. A análise foi interrompida."));
      }
      if (a.stopReason !== "stop") { final = null; motivoErro = classificarErro(String(a.errorMessage ?? "")); return; }
      final = (Array.isArray(a.content) ? a.content : []).filter(c => c?.type === "text" && typeof c.text === "string")
        .map(c => c.text).join("");
      if (final.length > LIMITE_TEXTO) interromper(new ErroIa("outro", "Resposta muito longa."));
    } else if (m.type === "agent_settled") {
      if (final?.trim()) resolverFim(final);
      else rejeitarFim(new ErroIa(motivoErro));
    }
  }
  // O RPC do Pi usa só LF como separador; readline também quebraria em U+2028 e U+2029.
  const decodificador = new StringDecoder("utf8");
  filho.stdout.on("data", dados => {
    bytes += dados.length;
    if (bytes > LIMITE_SAIDA) return interromper(new ErroIa("outro", "Resposta muito longa."));
    pedaco += decodificador.write(dados);
    let i;
    while ((i = pedaco.indexOf("\n")) >= 0) {
      const linha = pedaco.slice(0, i).replace(/\r$/, "");
      pedaco = pedaco.slice(i + 1);
      if (falha || !linha) continue;
      let m;
      try { m = JSON.parse(linha); } catch { continue; }
      if (m && typeof m === "object") aoEvento(m);
    }
  });

  try {
    // Nada de imagem antes de confirmar modelo e provedor exatos, entrada de imagem, assinatura e isolamento.
    const estado = await pedir("get_state");
    if (!mesmoModelo(estado?.model, modelo) || estado.isStreaming || estado.messageCount > 0) throw semConfirmacao();
    const lista = await pedir("get_available_models");
    if (!Array.isArray(lista?.models) || !lista.models.some(m => mesmoModelo(m, modelo))) throw semConfirmacao();
    const comandos = await pedir("get_commands");
    if (!Array.isArray(comandos?.commands) || comandos.commands.length) {
      throw new ErroIa("outro", "O Pi carregou recursos extras. Nenhuma imagem foi enviada.");
    }
    await pedir("set_auto_retry", { enabled: false });
    if (falha) throw falha;
    // O erro do chamador sai como veio, sem virar ErroIa, e o processo é encerrado.
    try { antesDeEnviar?.(); } catch (e) { interromper(e); throw e; }
    enviado = true;
    await pedir("prompt", { message, images });
    return await concluido;
  } catch (e) {
    interromper(e instanceof ErroIa ? e : new ErroIa("outro"));
    throw falha;
  } finally {
    terminou = true;
    clearTimeout(relogio);
    sinal?.removeEventListener("abort", cancelar);
    if (!falha) {
      filho.stdin.end();
      const timer = setTimeout(() => encerrar(filho), 800);
      await fechou;
      clearTimeout(timer);
    }
  }
}
