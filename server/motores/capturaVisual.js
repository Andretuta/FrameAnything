// Captura de revisão: até 5 quadros reais da prévia do editor, numa página isolada
// na GPU. Só arte pura (composição ou desenho): nenhuma mídia, arquivo ou rede.
// Os quadros voltam em memória como base64 JPEG. Nada fica no disco.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { ensaiarPlano } from "../../interface/src/studio/ensaioCinetic.js";
import { FORMATOS, temComposicao, temDesenho } from "../../interface/src/studio/montagem.js";
import { ambiente, pythonLocal } from "./cinetic.js";
import { Falha } from "./plano.js";

const script = fileURLToPath(new URL("./cinetic/captura_visual.py", import.meta.url));
const raiz = fileURLToPath(new URL("../../", import.meta.url));
export const MAX_QUADROS = 5, MAX_BYTES = 200 * 1024;
const mensagens = {
  CANCELADO:"Captura cancelada.",
  TEMPO:"A captura da prévia demorou demais. Tente de novo.",
  GPU:"A captura precisa da placa NVIDIA com aceleração gráfica ativa.",
  WEBGL:"A prévia 3D precisa de WebGL 2 na placa de vídeo.",
  CHROME:"O Chrome não abriu a prévia isolada. Confira a instalação do Chrome.",
  INTERFACE:"O compositor está ausente. Reinstale a interface do FrameAnything.",
  DEPENDENCIAS:"Confira o Python e os módulos do Cinetic neste PC.",
  VAZIO:"A prévia ficou vazia num dos quadros. Confira a arte da cena.",
  CENA:"A captura aceita somente cenas de arte com composição ou desenho.",
  ESBOCO:"A captura aceita somente cenas de arte com composição ou desenho.",
  QUADRO:"Escolha de 1 a 5 quadros dentro da duração do vídeo.",
  CAPTURA:"Não consegui capturar os quadros da prévia.",
};
const falha = (codigo, status = 503) => new Falha(status, mensagens[codigo] ?? mensagens.CAPTURA);

// Mesma fronteira da página: a projeção de preparar().video, com arte pura.
export function validarCaptura(video, frames) {
  const m = video?.montagem;
  if (!m || !Object.hasOwn(FORMATOS, m.formato) || !Array.isArray(m.cenas) || !m.cenas.length ||
      m.cenas.some(c => !c || c.fonte !== "arte" || c.arquivo || c.segundo || c.trilha || !(temComposicao(c) || temDesenho(c))))
    throw falha("CENA", 422);
  if (!Array.isArray(frames) || !frames.length || frames.length > MAX_QUADROS ||
      frames.some(f => !Number.isSafeInteger(f) || f < 0)) throw falha("QUADRO", 400);
  let quadros;
  try { quadros = ensaiarPlano(m, video).quadros; } catch { throw falha("CENA", 422); }
  if (frames.some(f => f >= quadros)) throw falha("QUADRO", 400);
  // Sem trilha: a página de revisão não recebe áudio nem arquivo algum.
  const copia = structuredClone(video);
  copia.montagem.trilha = null;
  copia.montagem.volumeTrilha = 0;
  return copia;
}

export function jpegValido(b64) {
  if (typeof b64 !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4) return false;
  const dados = Buffer.from(b64, "base64");
  return dados.length <= MAX_BYTES && dados[0] === 0xff && dados[1] === 0xd8 && dados[2] === 0xff &&
    dados.at(-2) === 0xff && dados.at(-1) === 0xd9;
}

export async function capturarQuadros({ video, frames, sinal, dist = join(raiz, "dist") }) {
  if (!(sinal instanceof AbortSignal)) throw new TypeError("sinal");
  const copia = validarCaptura(video, frames);
  if (sinal.aborted) throw falha("CANCELADO");
  if (!existsSync(join(dist, "quadro.html"))) throw falha("INTERFACE");
  const pasta = mkdtempSync(join(tmpdir(), "fa-captura-"));
  try {
    return await executar(pasta, { dist: resolve(dist), video: copia, frames }, sinal, frames.length);
  } finally {
    // O Chrome pode soltar o perfil um instante depois de encerrado.
    rmSync(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

function executar(pasta, corpo, sinal, total) {
  return new Promise((ok, falhar) => {
    const filho = spawn(pythonLocal(), ["-I", "-B", "-X", "utf8", "-u", script], {
      windowsHide: true, cwd: pasta, env: ambiente(pasta, false), stdio: ["pipe", "pipe", "ignore"],
      detached: process.platform !== "win32", // Grupo próprio, para encerrar também os filhos.
    });
    const jpegs = [];
    let codigo, fase, limite, forcar, pronto = false, encerrado = false;
    const encerrar = () => {
      if (encerrado || forcar) return;
      try { writeFileSync(join(pasta, ".cancelar"), "", { flag: "wx" }); } catch { /* o limite abaixo encerra */ }
      forcar = setTimeout(() => {
        if (encerrado || !filho.pid) return;
        if (process.platform === "win32") {
          const matar = spawn(join(process.env.SystemRoot, "System32", "taskkill.exe"),
            ["/PID", String(filho.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
          matar.on("error", () => { if (!encerrado) filho.kill(); });
        } else try { process.kill(-filho.pid, "SIGKILL"); } catch { /* O grupo já saiu. */ }
      }, fase === "esperando_placa" ? 2000 : 10000).unref();
    };
    const renovar = () => {
      clearTimeout(limite);
      // Espera fixa pela trava da GPU; uma gravação longa na fila vira TEMPO.
      limite = setTimeout(() => { codigo ??= "TEMPO"; encerrar(); },
        fase === "esperando_placa" ? 10 * 60000 : 60000).unref();
    };
    renovar();
    sinal.addEventListener("abort", encerrar, { once: true });
    filho.stdin.on("error", () => {});
    filho.on("error", () => { codigo ??= "DEPENDENCIAS"; });
    createInterface({ input: filho.stdout, crlfDelay: Infinity }).on("line", linha => {
      if (encerrado || codigo || !linha.startsWith("{") || linha.length > 400000) return;
      let e;
      try { e = JSON.parse(linha); } catch { return; }
      fase = e?.etapa;
      renovar();
      if (fase === "erro") codigo = typeof e.codigo === "string" ? e.codigo : "CAPTURA";
      else if (fase === "quadro") {
        if (e.indice !== jpegs.length || !jpegValido(e.jpeg)) { codigo = "CAPTURA"; encerrar(); }
        else jpegs.push(e.jpeg);
      } else if (fase === "pronto") pronto = true;
    });
    filho.on("close", status => {
      encerrado = true;
      sinal.removeEventListener("abort", encerrar);
      clearTimeout(forcar);
      clearTimeout(limite);
      if (sinal.aborted) codigo = "CANCELADO";
      if (!codigo && status === 0 && pronto && jpegs.length === total) return ok(jpegs);
      falhar(falha(codigo ?? "CAPTURA", ["CENA", "ESBOCO", "QUADRO"].includes(codigo) ? 422 : 503));
    });
    filho.stdin.end(JSON.stringify(corpo) + "\n");
  });
}
