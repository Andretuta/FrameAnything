import { spawn, execFile } from "node:child_process";
import { createInterface } from "node:readline";
import { resolverComando } from "./perfis.js";

export class ErroIa extends Error {
  constructor(motivo, mensagem = "A IA não conseguiu concluir a resposta. Confira o modelo no chat e a conta em Configurações.") {
    super(mensagem);
    this.motivo = motivo;
  }
}

export function classificarErro(texto) {
  // ponytail: heurística de texto até as duas CLIs oferecerem códigos de erro estáveis.
  // Só desative a arte se o provedor identificar esta ferramenta e o esquema recusado.
  if (/(?:^|[^a-z0-9])programar_cena(?!\w)/i.test(texto) &&
      /schema|oneOf/i.test(texto) && /invalid|unsupported|rejected|not (?:supported|allowed|permitted)/i.test(texto)) {
    return "esquema_motion";
  }
  if (/usage[ _]limit|rate[ _]limit|quota|429|limit reached/i.test(texto)) return "cota";
  if (/login|logged|authenticat|unauthorized|401/i.test(texto)) return "login";
  return "outro";
}

export function encerrar(filho) {
  if (!filho.pid || filho.exitCode !== null || filho.signalCode !== null) return;
  if (process.platform === "win32") {
    // Só a árvore que abrimos para este turno, incluindo a ponte em stdio.
    execFile("taskkill.exe", ["/pid", String(filho.pid), "/T", "/F"], { windowsHide: true, timeout: 1200 },
      erro => { if (erro && filho.exitCode === null) filho.kill(); });
  } else {
    try { process.kill(-filho.pid, "SIGKILL"); } catch { filho.kill("SIGKILL"); }
  }
}

export function rodarCli({ cmd, args, cwd, env, entrada, traduzir, aoEvento = () => {}, sinal, temCartao, antesDeEnviar, aoFechar }) {
  return new Promise((resolve, reject) => {
    const cancelado = new ErroIa("outro", "cancelado");
    if (sinal?.aborted) return reject(cancelado);
    const alvo = resolverComando(cmd, args);
    const filho = spawn(alvo.cmd, alvo.args, { cwd, env, shell: false, windowsHide: true, detached: process.platform !== "win32" });
    let texto = "", avisos = "", sessaoId = null, fim = false, erro = null, recusaAntes;
    let ultimaMensagem;
    // O mesmo turno pode corrigir uma entrada recusada. Uma consulta diferente
    // ou apenas uma mensagem de sucesso não comprova que o ajuste foi feito.
    const recusadas = new Set();
    const parar = () => encerrar(filho);
    sinal?.addEventListener("abort", parar, { once: true });
    filho.on("error", e => reject(new ErroIa(e.code === "ENOENT" ? "ausente" : "outro")));
    filho.stdin.on("error", () => {}); // Se saiu antes de ler, o evento close traz o motivo.
    filho.stderr.setEncoding("utf8").on("data", s => { avisos = (avisos + s).slice(-4096); });
    const linhas = createInterface({ input: filho.stdout, crlfDelay: Infinity });
    linhas.on("line", linha => {
      if (sinal?.aborted || erro?.parar) return;
      let evento;
      try { evento = traduzir(JSON.parse(linha)); } catch { return; }
      if (!evento) return;
      if (evento.tipo === "sessao") sessaoId = evento.id;
      if (evento.tipo === "progresso" && !erro) aoEvento({ tipo: "progresso", etapa: evento.etapa });
      if (evento.tipo === "resultado_acao") {
        for (const alvo of evento.alvos) {
          if (!evento.ok) {
            recusadas.add(alvo);
            continue;
          }
          // Parte nula é o que a chamada recusada deixou de informar.
          const feito = JSON.parse(alvo);
          for (const r of recusadas) if (JSON.parse(r).every((v, i) => v === null || v === feito[i])) recusadas.delete(r);
        }
      }
      if (evento.tipo === "texto" && typeof evento.delta === "string" && !erro && !recusadas.size) {
        if (texto.length + evento.delta.length > 128_000) {
          erro = { parar: true, mensagem: "Resposta muito longa." };
          return parar();
        }
        // O Codex pode anunciar a ação antes de enviar a resposta em outra mensagem.
        // O Claude envia fragmentos de uma mesma mensagem.
        const delta = evento.completa && texto ? "\n\n" + evento.delta : evento.delta;
        if (evento.completa) ultimaMensagem = evento.andamento ? "" : evento.delta;
        texto += delta;
        aoEvento({ tipo: "texto", delta });
      }
      if (evento.tipo === "erro") {
        erro = evento;
        if (evento.parar) parar();
      }
      if (evento.tipo === "fim") {
        fim = true;
        texto = evento.texto ?? ultimaMensagem ?? texto;
      }
    });
    filho.once("close", codigo => {
      sinal?.removeEventListener("abort", parar);
      // O ensaio observa apenas o código de saída. O diagnóstico não interfere no turno.
      try { aoFechar?.(codigo); } catch { /* observação opcional */ }
      if (recusaAntes) return reject(recusaAntes.erro);
      if (sinal?.aborted) return reject(cancelado);
      // Com cartão, um erro aqui apagaria a pergunta e o rascunho; a recusa segue em vermelho na atividade e o texto posterior já é descartado.
      if (erro?.mensagem === "ponte" || (!erro && recusadas.size && !temCartao?.())) {
        return reject(new ErroIa("outro", "A IA não conseguiu usar a ferramenta do estúdio. Confira as ações antes de tentar de novo."));
      }
      if (erro || !fim || codigo !== 0 || (!texto.trim() && !temCartao?.())) {
        // A saída bruta pode conter informações de conta, caminhos ou uma chave.
        return reject(new ErroIa(classificarErro(erro?.mensagem || avisos)));
      }
      resolve({ sessaoId, texto });
    });
    const escrever = () => filho.stdin.end(entrada, "utf8");
    if (!antesDeEnviar) return escrever();
    // Só depois que o programa abriu de fato: um binário ausente não gasta o envio.
    filho.once("spawn", () => {
      if (sinal?.aborted) return;
      try { antesDeEnviar(); } catch (e) {
        recusaAntes = { erro: e };
        filho.stdin.destroy();
        return parar();
      }
      escrever();
    });
  });
}
