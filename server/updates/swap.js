// Executor da troca de versão do pacote. launchSwap (apply.js) copia este
// arquivo e o Node para <raiz>/app.troca e o inicia solto do servidor, para
// que nada do auxiliar dependa de app/ enquanto a pasta é renomeada. No
// Windows, a pasta de trabalho de um processo ou um arquivo aberto dentro de
// app impede a renomeação, e um executável em uso não pode ser apagado.
// Por isso ele só usa módulos node: e não importa nada do estúdio.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as dormir } from "node:timers/promises";

export const ROTA_SAUDE = "/api/studio/updates/health";
export const PASTA_ANTERIOR = "app.anterior";
export const PASTA_TROCA = "app.troca";
// Fases em que o auxiliar ainda trabalha. As finais são: concluido, revertido,
// abortado (nada mudou) e falhou (as pastas pedem atenção, veja "erro").
export const ABERTAS = new Set(["preparando", "aguardando", "trocando", "verificando", "revertendo", "reiniciando"]);

// A pasta da versão nova tem nome simples e nunca é uma das que o pacote ou a pessoa já usam.
const RESERVADOS = new Set(["app", "dados", PASTA_ANTERIOR, PASTA_TROCA, "adstudio", "adstudio.exe",
  "instalado.txt", "desinstalar.exe", "leia-me.txt"]);
export const nomeLivre = nome => /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(nome) && !RESERVADOS.has(nome.toLowerCase());

const SEM_APP = "A troca parou no meio e a pasta app não ficou no lugar. Renomeie " + PASTA_ANTERIOR +
  " para app para voltar a abrir o estúdio.";

// Tudo o que a troca toca sai da pasta app: nenhum caminho vem de fora.
export function caminhos(appDir, platform) {
  const root = path.dirname(appDir);
  const win = platform === "win32";
  return {
    root,
    backupDir: path.join(root, PASTA_ANTERIOR),
    workDir: path.join(root, PASTA_TROCA),
    launcher: path.join(root, win ? "AdStudio.exe" : "AdStudio"),
    node: win ? "node.exe" : "node",
  };
}

const arquivoEstado = workDir => path.join(workDir, "estado.json");

// No Windows, renomear por cima de um arquivo que outro processo está lendo falha
// com EPERM, e antivírus e indexador abrem por instantes o que acabou de ser gravado.
// São erros passageiros: o registro e as pastas insistem antes de desistir.
const PASSAGEIRO = new Set(["EPERM", "EBUSY", "EACCES"]);
// Pausa curta sem devolver o controle, só entre tentativas de ler ou gravar o registro.
const pausa = ms => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };

export function lerEstado(workDir) {
  for (let tentativa = 0; ; tentativa++) {
    try {
      const estado = JSON.parse(fs.readFileSync(arquivoEstado(workDir), "utf8"));
      return estado?.v === 1 && typeof estado.id === "string" && typeof estado.fase === "string" ? estado : null;
    } catch (erro) {
      // Quem lê é o servidor, a cada consulta: insiste pouco para não segurar os pedidos.
      if (!PASSAGEIRO.has(erro.code) || tentativa >= 6) return null;
      pausa(25);
    }
  }
}

// Grava inteiro ou não grava: quem lê nunca vê o registro pela metade.
export function gravarEstado(workDir, estado) {
  const destino = arquivoEstado(workDir), tmp = destino + ".tmp";
  for (let tentativa = 0; ; tentativa++) {
    try {
      fs.writeFileSync(tmp, JSON.stringify(estado), { encoding: "utf8", mode: 0o600, flush: true });
      return fs.renameSync(tmp, destino);
    } catch (erro) {
      if (!PASSAGEIRO.has(erro.code) || tentativa >= 80) throw erro;
      pausa(25);
    }
  }
}

export function processoVivo(pid) {
  try {
    process.kill(pid, 0);
  } catch (erro) {
    return erro.code === "EPERM";
  }
  if (process.platform !== "linux") return true;
  // Um processo terminado fica na tabela até o pai recolhê-lo. Ele já soltou arquivos e porta.
  try {
    const ficha = fs.readFileSync("/proc/" + pid + "/stat", "utf8");
    return ficha[ficha.lastIndexOf(")") + 2] !== "Z";
  } catch {
    // Sem a ficha, vale o sinal: trocar com o servidor vivo seria pior do que esperar.
    return true;
  }
}

// Só vale a resposta do servidor desta pasta, na versão esperada e aberto depois
// de "desde": ele devolve o identificador lido de app.troca/estado.json e o
// momento em que o processo começou (swapHealth em apply.js). Um servidor antigo
// que tenha sobrado leria a versão nova do disco, mas começou antes da troca.
function consultarSaude(plano, versao, desde) {
  return new Promise(resolver => {
    const pedido = http.get({ host: "127.0.0.1", port: plano.port, path: ROTA_SAUDE, agent: false, timeout: 3000 }, resposta => {
      let corpo = "";
      resposta.setEncoding("utf8");
      resposta.on("data", parte => {
        corpo += parte;
        if (corpo.length > 4096) pedido.destroy();
      });
      resposta.on("end", () => {
        try {
          const r = JSON.parse(corpo);
          resolver(resposta.statusCode === 200 && r.ok === true && r.version === versao && r.swap === plano.id &&
            typeof r.started === "number" && r.started >= desde);
        } catch {
          resolver(false);
        }
      });
    });
    pedido.on("timeout", () => pedido.destroy());
    pedido.on("error", () => resolver(false));
    pedido.on("close", () => resolver(false));
  });
}

// Abre o estúdio como a pessoa abre: pelo iniciador ao lado de app, sem argumentos.
export function iniciarLancador(plano) {
  let saiu = false;
  // An unattended Windows health probe must be able to fail without a modal
  // message box holding the launcher open until the full timeout.
  const env = plano.platform === "win32" ? { ...process.env, FRAMEANYTHING_UPDATE_PROBE: "1" } : process.env;
  const filho = spawn(plano.launcher, [], { cwd: plano.root, detached: true, stdio: "ignore", env, windowsHide: true });
  // "error" sem número de processo é o iniciador que não abriu; com número, um kill que falhou.
  filho.once("exit", () => { saiu = true; }).on("error", () => { saiu ||= !filho.pid; });
  filho.unref();
  return {
    pid: filho.pid,
    saiu: () => saiu,
    // Só encerra o que este auxiliar abriu e ainda não viu sair: o número não foi reutilizado.
    async matar() {
      if (saiu || !filho.pid) return;
      try {
        if (plano.platform === "win32") {
          // Só o iniciador. O servidor percebe o fim da entrada padrão e encerra sozinho;
          // encerrar a árvore levaria junto o navegador que o iniciador tenha aberto.
          filho.kill();
        } else {
          // No Linux o iniciador vira o servidor (exec) e lidera o próprio grupo.
          // O navegador sai por xdg-open em outra sessão e fica de fora.
          process.kill(-filho.pid, "SIGTERM");
          for (let i = 0; i < 25 && !saiu; i++) await dormir(200);
          if (!saiu) process.kill(-filho.pid, "SIGKILL");
        }
      } catch { /* Já tinha encerrado. */ }
      for (let i = 0; i < 25 && !saiu; i++) await dormir(200);
    },
  };
}

// ponytail: a troca são dois renames, não é atômica. Se a máquina cair entre
// eles, app some e a anterior fica em app.anterior; quem pode devolver é o
// iniciador (fora deste módulo) ou a pessoa, renomeando a pasta.
export async function executar(plano, deps = {}) {
  const vivo = deps.vivo ?? processoVivo;
  const renomear = deps.renomear ?? fs.renameSync;
  const iniciar = deps.iniciar ?? (() => iniciarLancador(plano));
  const saude = deps.saude ?? ((versao, desde) => consultarSaude(plano, versao, desde));
  const estado = { v: 1, id: plano.id, de: plano.from, para: plano.to, preparada: path.basename(plano.stagedDir),
    pid: process.pid, fase: "aguardando", inicio: new Date().toISOString() };
  let filho;

  function gravar(fase, mais) {
    Object.assign(estado, mais, { fase });
    if (!ABERTAS.has(fase)) estado.fim = new Date().toISOString();
    // O registro informa, mas não pode interromper a troca no meio.
    try { gravarEstado(plano.workDir, estado); } catch { /* Disco cheio ou pasta removida. */ }
    return estado;
  }

  async function mover(de, para) {
    for (const limite = Date.now() + plano.moveMs;;) {
      try {
        return renomear(de, para);
      } catch (erro) {
        if (!PASSAGEIRO.has(erro.code) || Date.now() >= limite) throw erro;
        await dormir(250);
      }
    }
  }

  // Abre o estúdio e espera a versão indicada responder. O processo aberto pelo
  // iniciador vive enquanto o estúdio roda; se ele sair antes, não adianta esperar.
  async function subir(versao, desde = Date.now()) {
    try {
      filho = iniciar();
    } catch {
      return false;
    }
    estado.lancador = filho.pid ?? 0;
    for (const limite = Date.now() + plano.healthMs;;) {
      if (await saude(versao, desde)) return true;
      if (filho.saiu() || Date.now() >= limite) return false;
      await dormir(500);
    }
  }

  // Reabre a versão anterior depois de desistir ou de reverter. Aqui basta ela
  // responder, tenha sido aberta por este auxiliar ou pela pessoa nesse meio-tempo.
  async function voltar(fase, erro) {
    gravar("reiniciando", { erro });
    return gravar(fase, { reiniciou: await subir(plano.from, 0) });
  }

  try {
    gravar("aguardando");
    const pids = [plano.serverPid, plano.launcherPid].filter(Boolean);
    for (const limite = Date.now() + plano.exitMs; pids.some(vivo);) {
      if (Date.now() >= limite)
        return gravar("abortado", { erro: "O estúdio não encerrou a tempo. Nada foi alterado.", reiniciou: false });
      await dormir(200);
    }
    // O sistema ainda solta os arquivos e, no Windows, o evento de instância única do iniciador.
    await dormir(plano.settleMs);

    gravar("trocando");
    if (fs.existsSync(plano.backupDir))
      return voltar("abortado", "Já existe uma cópia em " + PASTA_ANTERIOR + ". Nada foi alterado.");
    try {
      await mover(plano.appDir, plano.backupDir);
    } catch {
      return voltar("abortado", "Não consegui mover a pasta app: há arquivos em uso ou falta permissão. Nada foi alterado.");
    }
    try {
      await mover(plano.stagedDir, plano.appDir);
    } catch {
      try {
        await mover(plano.backupDir, plano.appDir);
      } catch {
        return gravar("falhou", { erro: SEM_APP });
      }
      return voltar("abortado", "Não consegui colocar a versão nova no lugar. Nada foi alterado.");
    }

    gravar("verificando");
    if (await subir(plano.to)) return gravar("concluido");

    gravar("revertendo");
    await filho?.matar();
    try {
      await mover(plano.appDir, plano.stagedDir);
    } catch {
      return gravar("falhou", { erro: "A versão nova não iniciou e não pôde ser retirada: há arquivos em uso. " +
        "A versão anterior está guardada em " + PASTA_ANTERIOR + "." });
    }
    try {
      await mover(plano.backupDir, plano.appDir);
    } catch {
      // Melhor a versão nova no lugar do que o estúdio sem a pasta app.
      try {
        await mover(plano.stagedDir, plano.appDir);
      } catch {
        return gravar("falhou", { erro: SEM_APP });
      }
      return gravar("falhou", { erro: "A versão nova não iniciou e a anterior não pôde voltar. " +
        "Ela está guardada em " + PASTA_ANTERIOR + "." });
    }
    return voltar("revertido", "A versão nova não iniciou. A versão anterior foi restaurada.");
  } catch (erro) {
    return gravar("falhou", { erro: "Falha inesperada na troca: " + (erro?.message ?? erro) });
  }
}

async function principal() {
  const pasta = import.meta.dirname;
  let plano;
  try {
    const lido = JSON.parse(fs.readFileSync(path.join(pasta, "plano.json"), "utf8"));
    // Do arquivo valem as pastas app e da versão nova. As demais são derivadas aqui.
    plano = { ...lido, ...caminhos(lido.appDir, lido.platform) };
    const inteiros = ["port", "serverPid", "launcherPid", "exitMs", "settleMs", "moveMs", "healthMs"];
    // As únicas pastas renomeadas são app e a da versão nova, nesta mesma raiz. Nunca Dados.
    if (plano.platform !== process.platform || path.basename(plano.appDir).toLowerCase() !== "app" ||
        path.dirname(plano.stagedDir) !== plano.root || !nomeLivre(path.basename(plano.stagedDir)) ||
        fs.realpathSync.native(plano.workDir) !== fs.realpathSync.native(pasta) ||
        ![plano.id, plano.from, plano.to].every(texto => typeof texto === "string") ||
        !inteiros.every(chave => Number.isInteger(plano[chave]) && plano[chave] >= 0)) throw new Error("plano");
  } catch {
    // Sem plano válido não há o que trocar. launchSwap percebe a saída e avisa.
    process.exit(2);
  }
  const fim = await executar(plano);
  process.exitCode = fim.fase === "concluido" ? 0 : 1;
}

// Só a cópia em app.troca se executa. O arquivo dentro de app/ é apenas importado.
if (process.argv[2] === "--executar" && path.basename(process.argv[1] ?? "") === "swap.mjs") await principal();
