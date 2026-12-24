// Aplica neste computador uma versão já baixada, conferida e preparada ao lado
// da pasta app. Aqui ficam a conferência das pastas e a partida do auxiliar;
// quem troca as pastas é swap.js, fora do servidor. Nada vem do navegador: os
// caminhos saem do próprio servidor e o plano não atravessa JSON.
//
//   planSwap({ appDir, stagedDir, platform, portable })  confere e devolve o plano (ou lança SwapError)
//   launchSwap(plano)      inicia o auxiliar; depois disso o servidor encerra com código 0
//   swapHealth(appDir)     corpo de GET /api/studio/updates/health, que o auxiliar consulta
//   swapStatus(appDir)     resultado da última troca, para a interface (leia antes de clearSwap)
//   clearSwap(appDir)      apaga os arquivos do auxiliar depois que ele termina
//   removeBackup(appDir)   apaga app.anterior, a versão guardada pela última troca
//
// Pastas criadas ao lado de app: app.troca (auxiliar e registro) e app.anterior
// (versão que saiu). Dados, contas, perfis e projetos nunca são tocados.
//
// Contrato entre versões: quem confere a versão nova é o auxiliar da versão
// ANTIGA, e quem lê o registro dele é o servidor NOVO. Por isso o corpo de
// swapHealth ({ ok, version, swap, started }) e o registro (v: 1) só ganham
// campos: nunca perdem nem mudam o sentido dos que já existem.
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { setTimeout as dormir } from "node:timers/promises";
import { ABERTAS, PASTA_ANTERIOR, PASTA_TROCA, ROTA_SAUDE, caminhos, gravarEstado, lerEstado, nomeLivre, processoVivo } from "./swap.js";

export { ROTA_SAUDE as HEALTH_PATH };

// Quando este processo começou. Fica fixo desde a carga do módulo: acertar o
// relógio depois não muda a resposta de saúde.
const INICIO = Math.round(Date.now() - process.uptime() * 1000);

export class SwapError extends Error {
  constructor(code, mensagem) {
    super(mensagem);
    this.name = "SwapError";
    this.code = code;
  }
}

function recusar(code, mensagem) {
  throw new SwapError(code, mensagem);
}

// Atalhos e junções contam como "outro": a troca só renomeia pastas de verdade.
function tipo(caminho) {
  try {
    const s = fs.lstatSync(caminho);
    return s.isDirectory() ? "pasta" : s.isFile() ? "arquivo" : "outro";
  } catch {
    return null;
  }
}

function versaoDe(pasta) {
  try {
    const versao = JSON.parse(fs.readFileSync(path.join(pasta, "package.json"), "utf8")).version;
    return typeof versao === "string" && /^[\w.+-]{1,64}$/.test(versao) ? versao : null;
  } catch {
    return null;
  }
}

// O auxiliar leva minutos. Um registro aberto há horas é de um processo que
// morreu, mesmo que o sistema tenha dado o mesmo número a outro.
function ativa(estado) {
  return !!estado && ABERTAS.has(estado.fase) && estado.pid > 0 && processoVivo(estado.pid) &&
    Date.now() - Date.parse(estado.inicio) < 2 * 3600_000;
}

// Apaga só o que o próprio módulo criou, pelo nome, e nunca de forma recursiva.
// O registro vai por último: enquanto sobrar algo do auxiliar, o resultado continua legível.
const ARQUIVOS_DA_TROCA = ["node", "node.exe", "swap.mjs", "plano.json", "estado.json.tmp", "estado.json"];
function limpar(workDir) {
  if (tipo(workDir) !== "pasta") return tipo(workDir) === null;
  for (const nome of ARQUIVOS_DA_TROCA) {
    try {
      fs.unlinkSync(path.join(workDir, nome));
    } catch (erro) {
      // No Windows o Node do auxiliar só pode ser apagado depois que ele sai.
      if (erro.code !== "ENOENT") return false;
    }
  }
  try { fs.rmdirSync(workDir); } catch { /* Há arquivo de outra origem: fica como está. */ }
  return tipo(workDir) === null;
}

// Uma pasta app com estes itens é de desenvolvimento ou guarda dados: não se troca.
const NAO_E_PACOTE = [".git", ".env.local", "dados", "projetos", "contas", "perfis", "config.json", "estudio.json"];

function conferir({ appDir, stagedDir, platform, portable }) {
  if (platform !== "win32" && platform !== "linux")
    recusar("PLATAFORMA", "A atualização pelo estúdio só existe nos pacotes de Windows e Linux.");
  if (typeof portable !== "boolean") recusar("MODO", "Informe se o pacote é o portátil ou o instalado.");
  if (typeof appDir !== "string" || !path.isAbsolute(appDir) || tipo(appDir) !== "pasta")
    recusar("RAIZ", "A pasta app não foi encontrada.");
  if (typeof stagedDir !== "string" || !path.isAbsolute(stagedDir) || tipo(stagedDir) !== "pasta")
    recusar("PREPARADA", "A pasta da versão nova não existe ou é um atalho.");
  // O caminho real evita comparar grafias diferentes da mesma pasta (nome curto, maiúsculas).
  appDir = fs.realpathSync.native(appDir);
  stagedDir = fs.realpathSync.native(stagedDir);
  const win = platform === "win32";
  const c = caminhos(appDir, platform);
  const igual = (a, b) => win ? a.toLowerCase() === b.toLowerCase() : a === b;

  if (!igual(path.basename(appDir), "app") || path.dirname(c.root) === c.root || tipo(c.launcher) !== "arquivo")
    recusar("RAIZ", "Esta pasta não é um pacote do AdStudio: falta o iniciador ao lado da pasta app.");
  const instalado = tipo(path.join(c.root, "instalado.txt")) !== null;
  if (!win && (instalado || !portable))
    recusar("SISTEMA", "Esta instalação pertence ao sistema (.deb em /opt). Atualize instalando o novo pacote .deb.");
  if (portable === instalado) recusar("MODO", "O modo informado não corresponde ao pacote desta pasta.");
  const estranho = NAO_E_PACOTE.find(nome => tipo(path.join(appDir, nome)) !== null);
  if (estranho) recusar("RAIZ", "A pasta app contém " + estranho + " e não será trocada.");
  const from = versaoDe(appDir);
  if (!from) recusar("RAIZ", "Não consegui ler a versão instalada.");

  if (!igual(path.dirname(stagedDir), c.root) || !nomeLivre(path.basename(stagedDir)))
    recusar("PREPARADA", "A versão nova precisa estar em uma pasta própria, de nome simples, ao lado da pasta app.");
  for (const arquivo of ["server.js", "package.json", "dist/index.html", "runtime/bin/" + c.node]) {
    if (tipo(path.join(stagedDir, arquivo)) !== "arquivo")
      recusar("PREPARADA", "A versão nova está incompleta: falta " + arquivo + ".");
  }
  if (tipo(path.join(stagedDir, "app")) !== null || tipo(path.join(stagedDir, path.basename(c.launcher))) !== null)
    recusar("PREPARADA", "A pasta da versão nova deve ter só o conteúdo de app, sem o iniciador.");
  const to = versaoDe(stagedDir);
  if (!to) recusar("PREPARADA", "Não consegui ler a versão nova.");
  if (fs.statSync(stagedDir).dev !== fs.statSync(appDir).dev)
    recusar("PREPARADA", "A versão nova precisa estar no mesmo disco da instalação.");
  if (!win) {
    for (const arquivo of [c.launcher, path.join(stagedDir, "runtime", "bin", c.node)]) {
      try {
        fs.accessSync(arquivo, fs.constants.X_OK);
      } catch {
        recusar(arquivo === c.launcher ? "RAIZ" : "PREPARADA", "Falta a permissão de execução em " + path.basename(arquivo) + ".");
      }
    }
  }

  if (tipo(c.backupDir) !== null)
    recusar("BACKUP", "A versão anterior ainda está guardada em " + PASTA_ANTERIOR + ". Remova-a antes de atualizar de novo.");
  if (ativa(lerEstado(c.workDir))) recusar("EM_ANDAMENTO", "Já existe uma atualização em andamento.");
  // No Windows só uma escrita de verdade revela a permissão. Sem elevação: se falhar, recusa.
  try {
    fs.rmdirSync(fs.mkdtempSync(path.join(c.root, PASTA_TROCA + "-sonda-")));
  } catch {
    recusar("PERMISSAO", "Sem permissão de escrita na pasta do AdStudio. O estúdio não pede elevação: " +
      "use uma pasta do seu usuário ou instale a versão nova pelo instalador.");
  }
  return { ...c, appDir, stagedDir, platform, portable, from, to };
}

const planos = new WeakSet();

export function planSwap({ appDir, stagedDir, platform = process.platform, portable, launcherPid, port, timeouts } = {}) {
  const base = conferir({ appDir, stagedDir, platform, portable });
  const numero = (valor, padrao, maximo, minimo = 0) => valor === undefined ? padrao
    : Number.isInteger(valor) && valor >= minimo && valor <= maximo ? valor
      : recusar("PLANO", "Opção numérica inválida no plano.");
  const plano = Object.freeze({
    id: randomUUID(), ...base,
    port: numero(port, portable ? 31723 : 31722, 65535, 1),
    // No Windows o servidor é filho do AdStudio.exe, que guarda o evento de instância única.
    launcherPid: numero(launcherPid, platform === "win32" ? process.ppid : 0, 2 ** 31 - 1),
    exitMs: numero(timeouts?.exitMs, 120_000, 600_000),
    settleMs: numero(timeouts?.settleMs, 1_000, 60_000),
    moveMs: numero(timeouts?.moveMs, 30_000, 120_000),
    healthMs: numero(timeouts?.healthMs, 120_000, 600_000),
  });
  planos.add(plano);
  return plano;
}

function ambiente() {
  const fora = new Set(["NODE_OPTIONS", "NODE_PATH", "NODE_EXTRA_CA_CERTS", "ELECTRON_RUN_AS_NODE"]);
  return Object.fromEntries(Object.entries(process.env).filter(([chave]) => !fora.has(chave.toUpperCase())));
}

export async function launchSwap(plano) {
  if (!planos.delete(plano)) recusar("PLANO", "Use, uma única vez, o plano devolvido por planSwap neste processo.");
  if (plano.platform !== process.platform) recusar("PLATAFORMA", "O plano é de outro sistema.");
  // A confirmação pode ter demorado: confira tudo de novo antes de escrever.
  const agora = conferir(plano);
  if (agora.from !== plano.from || agora.to !== plano.to || agora.appDir !== plano.appDir || agora.stagedDir !== plano.stagedDir)
    recusar("PLANO", "As pastas mudaram depois do plano. Planeje de novo.");
  const { workDir } = plano;
  if (!limpar(workDir))
    recusar("TRABALHO", "A pasta " + PASTA_TROCA + " ainda está em uso ou tem arquivos que não são da atualização. Tente de novo em instantes.");
  // Até o auxiliar assumir, a troca em andamento é deste servidor: outra partida é recusada.
  const registro = { v: 1, id: plano.id, de: plano.from, para: plano.to, preparada: path.basename(plano.stagedDir),
    pid: process.pid, fase: "preparando", inicio: new Date().toISOString() };
  let filho, saiu = false;
  try {
    fs.mkdirSync(workDir, { mode: 0o700 });
    gravarEstado(workDir, registro);
    // O Node em uso fica dentro de app, que vai ser renomeada. O auxiliar roda de uma
    // cópia fora dela, com a pasta de trabalho em app.troca, e não depende de app.
    const node = path.join(workDir, plano.node);
    const script = path.join(workDir, "swap.mjs");
    fs.copyFileSync(process.execPath, node, fs.constants.COPYFILE_EXCL);
    fs.copyFileSync(fileURLToPath(new URL("./swap.js", import.meta.url)), script, fs.constants.COPYFILE_EXCL);
    // A cópia herda o "somente leitura" da origem, o que impediria apagá-la depois no Windows.
    fs.chmodSync(node, 0o700);
    fs.chmodSync(script, 0o600);
    fs.writeFileSync(path.join(workDir, "plano.json"), JSON.stringify({ ...plano, serverPid: process.pid }),
      { encoding: "utf8", mode: 0o600, flush: true });
    filho = spawn(node, [script, "--executar"], { cwd: workDir, detached: true, stdio: "ignore", windowsHide: true, env: ambiente() });
    // "error" sem número de processo é o executável que não abriu; com número, um kill que falhou.
    filho.once("exit", () => { saiu = true; }).on("error", () => { saiu ||= !filho.pid; });
    // Só devolve o controle quando o auxiliar prova que roda fora de app:
    // antivírus e políticas da máquina podem barrar o executável copiado.
    for (const limite = Date.now() + 30_000; lerEstado(workDir)?.pid !== filho.pid;) {
      if (saiu || Date.now() >= limite) recusar("AUXILIAR", "O auxiliar da atualização não iniciou. Nada foi alterado.");
      await dormir(100);
    }
    filho.unref();
    return { id: plano.id, pid: filho.pid };
  } catch (erro) {
    // Um auxiliar que não confirmou a partida não pode ficar vivo para trocar as pastas depois.
    if (filho?.pid && !saiu) {
      filho.kill("SIGKILL");
      for (let i = 0; i < 30 && !saiu; i++) await dormir(100);
    }
    const falha = erro instanceof SwapError ? erro
      : new SwapError("AUXILIAR", "Não consegui preparar a troca (" + (erro.code ?? erro.message) + "). Nada foi alterado.");
    // Se um arquivo do auxiliar ficar preso, o registro que sobra já diz que a troca não aconteceu.
    try {
      gravarEstado(workDir, { ...registro, fase: "abortado", erro: falha.message, fim: new Date().toISOString() });
    } catch { /* A pasta de trabalho nem chegou a existir. */ }
    limpar(workDir);
    throw falha;
  }
}

// started é quando ESTE processo começou. O auxiliar só aceita um servidor aberto
// depois da troca: um que tenha sobrado da versão antiga não se passa pela nova.
export function swapHealth(appDir) {
  return {
    ok: true,
    version: versaoDe(appDir),
    swap: lerEstado(caminhos(path.resolve(appDir), process.platform).workDir)?.id ?? null,
    started: INICIO,
  };
}

export function swapStatus(appDir) {
  const { workDir, backupDir } = caminhos(path.resolve(appDir), process.platform);
  const estado = lerEstado(workDir);
  if (!estado) return null;
  const ativo = ativa(estado);
  // interrompido: o auxiliar morreu no meio. versaoAtual diz qual versão ficou em app.
  return { ...estado, ativo, interrompido: !ativo && ABERTAS.has(estado.fase), versaoAtual: versaoDe(appDir),
    backup: tipo(backupDir) === "pasta" };
}

export function clearSwap(appDir) {
  const { workDir } = caminhos(path.resolve(appDir), process.platform);
  return !ativa(lerEstado(workDir)) && limpar(workDir);
}

// ponytail: apaga a pasta inteira, inclusive o que alguém tenha colocado lá.
// Para uma remoção seletiva, use a lista de arquivos da versão anterior.
export async function removeBackup(appDir) {
  appDir = path.resolve(appDir);
  const { backupDir, workDir, launcher } = caminhos(appDir, process.platform);
  if (path.basename(appDir).toLowerCase() !== "app" || tipo(launcher) !== "arquivo")
    recusar("RAIZ", "Esta pasta não é um pacote do AdStudio: falta o iniciador ao lado da pasta app.");
  const achado = tipo(backupDir);
  if (achado === null) return false;
  if (achado !== "pasta") recusar("BACKUP", PASTA_ANTERIOR + " não é uma pasta comum. Nada foi apagado.");
  const estado = lerEstado(workDir);
  if (ativa(estado)) recusar("EM_ANDAMENTO", "Há uma atualização em andamento.");
  // Depois de uma troca que não terminou bem, app.anterior pode ser a única versão boa.
  if (estado && estado.fase !== "concluido")
    recusar("PENDENTE", "A última atualização não terminou bem. Confira swapStatus e use clearSwap antes de apagar a versão anterior.");
  await fs.promises.rm(backupDir, { recursive: true, maxRetries: 3, retryDelay: 200 });
  return true;
}
