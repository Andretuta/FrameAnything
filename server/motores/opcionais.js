import { spawn } from "node:child_process";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { navegadorLocal } from "../pacote.js";

const dir = fileURLToPath(new URL(".", import.meta.url));
const catalogo = JSON.parse(readFileSync(join(dir, "opcionais.json"), "utf8"));
const fases = new Set(["retomando", "baixando", "integridade", "verificando", "quadro", "verificado"]);
const motivos = new Set(["ocupado", "espaco", "rede", "iniciar", "integridade", "navegador", "ffmpeg",
  "diagnostico", "memoria", "isolamento", "gpu", "ausente", "ambiente", "arquivos"]);

function pastaLocal() {
  const base = process.platform === "win32" ? process.env.LOCALAPPDATA :
    process.env.XDG_DATA_HOME || join(homedir(), ".local", "share");
  return join(base || homedir(), "FrameAnything", "motores");
}

function diretorio(pasta) {
  try { return lstatSync(pasta).isDirectory(); } catch { return false; }
}

function haDownload(pasta, id) {
  const base = join(pasta,id), cache = join(base,".baixados");
  if (![pasta,base,cache].every(diretorio)) return false;
  try {
    return readdirSync(cache).some(nome => {
      if (!/^[a-f0-9]{64}(?:[.]parte)?$/.test(nome)) return false;
      const arq = lstatSync(join(cache,nome));
      return arq.isFile() && arq.nlink === 1 && arq.size > 0;
    });
  } catch { return false; }
}

function registro(pasta, id, info) {
  try {
    if (!diretorio(pasta) || !diretorio(join(pasta,id))) return {};
    const marca = join(pasta, id, "ativa.json");
    const arq = lstatSync(marca);
    if (!arq.isFile() || arq.size > 512) return {};
    const { versao, anterior } = JSON.parse(readFileSync(marca, "utf8"));
    const existe = v => [info, ...info.anteriores || []].some(x => x.versao === v)
      && diretorio(join(pasta, id, v));
    if (!existe(versao)) return {};
    return { instalada: versao, ...(anterior !== versao && existe(anterior) && { anterior }) };
  } catch { return {}; }
}

// Nenhuma URL, versão, caminho ou instrução do chat chega à linha de comando.
function executar({ id, acao, pasta, publicar }) {
  const win = process.platform === "win32", pacote = process.env.ESTUDIO_EMPACOTADO === "1";
  const runtime = resolve(dir, "../../runtime/python");
  const python = pacote ? join(runtime, win ? "python.exe" : "bin/python3.13") : win ? "python.exe" : "python3";
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
    /^(path|pathext|windir|systemroot|comspec|systemdrive|number_of_processors|programfiles(\(x86\))?|tmp|temp|tmpdir)$/i.test(k)));
  if (pacote && !win) env.LD_LIBRARY_PATH = join(runtime, "lib");
  const chrome = navegadorLocal();
  if (chrome) env.HYPERFRAMES_BROWSER_PATH = chrome;
  return new Promise(resolve => {
    const proc = spawn(python, ["-I", "-B", "-X", "utf8", "-u", join(dir, "preparar.py"), pasta, id, acao,
      process.execPath], { env, cwd: dir, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
    let sucesso = false, erro = "arquivos";
    createInterface({ input: proc.stdout }).on("line", linha => {
      try {
        const { etapa, percentual, falha } = JSON.parse(linha);
        if (motivos.has(falha)) erro = falha;
        if (etapa === "verificado") sucesso = true;
        else if (fases.has(etapa)) publicar(etapa, Number.isInteger(percentual) && percentual >= 0 && percentual <= 100 ? percentual : 0);
      } catch { /* A saída dos motores é privada. */ }
    });
    proc.once("error", () => resolve("ambiente"));
    proc.once("close", code => resolve(code === 0 && sucesso ? null : erro));
  });
}

export function rotasOpcionais(router, ocupado, { pasta = pastaLocal(), rodar = executar,
  plataforma = process.platform, arquitetura = process.arch } = {}) {
  const caminho = "/ads/motores/opcionais";
  const compativel = arquitetura === "x64" && ["linux", "win32"].includes(plataforma);
  const ultimo = new Map();
  let trabalho;
  const descrever = () => ({
    compativel, ocupado: !!trabalho,
    motores: Object.entries(catalogo).map(([id, info]) => {
      const local = registro(pasta, id, info);
      const status = ultimo.get(id);
      const verificado = !!local.instalada && local.instalada === status?.verificada;
      const fase = status?.etapa === "verificado" && !verificado ? undefined : status;
      return {
        id, nome: info.nome, versao: info.versao, download: info[plataforma]?.bytes || 0, reserva: info.reserva,
        ...local, ...fase, pronto: compativel && verificado,
        retomavel: !trabalho && local.instalada !== info.versao && haDownload(pasta,id),
      };
    }),
  });
  // Usa as proteções de origem, tipo JSON e modo local de rotasGravacoes.
  router.get(caminho, (_req, res) => res.json(descrever()));
  router.post(caminho, (req, res) => {
    if (req.headers.origin !== "http://" + req.headers.host || req.headers["sec-fetch-site"] !== "same-origin")
      return res.sendStatus(403);
    const { id, acao, confirmar } = req.body || {};
    if (typeof id !== "string" || !Object.hasOwn(catalogo, id) ||
        !["instalar", "verificar", "voltar"].includes(acao) || confirmar !== true || Object.keys(req.body).length !== 3)
      return res.sendStatus(400);
    if (!compativel) return res.sendStatus(422);
    if (trabalho || ocupado()) return res.sendStatus(409);
    const { instalada, anterior } = registro(pasta, id, catalogo[id]);
    if ((acao === "verificar" && !instalada) || (acao === "voltar" && !anterior)) return res.sendStatus(409);
    const publicar = (etapa, percentual = 0) => ultimo.set(id, { etapa, percentual });
    publicar("preparando");
    trabalho = Promise.resolve().then(() => rodar({ id, acao, pasta, publicar }))
      .catch(() => "arquivos").then(falha => {
        const versao = registro(pasta,id,catalogo[id]).instalada;
        const alvo = acao === "voltar" ? anterior : acao === "verificar" ? instalada : catalogo[id].versao;
        if (!falha && versao && versao === alvo) ultimo.set(id, { etapa:"verificado", percentual:100, verificada:versao });
        else ultimo.set(id, { falha: motivos.has(falha) ? falha : "arquivos" });
      }).finally(() => { trabalho = null; });
    res.status(202).json(descrever());
  });
  return { ocupado: () => !!trabalho, aguardar: () => trabalho,
    paraGravar() {
      if (trabalho || !compativel) return null;
      return { pasta, versoes:new Map(descrever().motores.filter(m=>m.pronto).map(m=>[m.id,m.instalada])) };
    },
  };
}
