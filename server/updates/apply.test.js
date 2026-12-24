// Só pastas e arquivos sintéticos em diretórios temporários. Nenhum pacote real
// é instalado ou executado: o "iniciador" e o "servidor" são substitutos.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { setTimeout as dormir } from "node:timers/promises";
import { HEALTH_PATH, SwapError, clearSwap, launchSwap, planSwap, removeBackup, swapHealth, swapStatus } from "./apply.js";
import { executar, gravarEstado, iniciarLancador, lerEstado, processoVivo } from "./swap.js";

const win = process.platform === "win32";
const lancadorDe = plataforma => plataforma === "win32" ? "AdStudio.exe" : "AdStudio";
const nodeDe = plataforma => plataforma === "win32" ? "node.exe" : "node";
const versao = pasta => JSON.parse(fs.readFileSync(path.join(pasta, "package.json"), "utf8")).version;
const DADOS = '{"projeto":"da pessoa"}';

// No Windows um executável só pode ser apagado depois que o processo dele termina:
// a limpeza espera o iniciador de teste que ainda esteja saindo.
async function apagar(pasta) {
  for (let tentativa = 0; ; tentativa++) {
    try {
      return fs.rmSync(pasta, { recursive: true, force: true });
    } catch (erro) {
      if (tentativa >= 60) throw erro;
      await dormir(250);
    }
  }
}

function arvore(pasta, numero, plataforma) {
  const binario = "runtime/bin/" + nodeDe(plataforma);
  for (const [nome, texto] of [["server.js", "// " + numero], ["package.json", JSON.stringify({ version: numero })],
    ["dist/index.html", "<!DOCTYPE html>"], [binario, "binário de mentira " + numero]]) {
    fs.mkdirSync(path.dirname(path.join(pasta, nome)), { recursive: true });
    fs.writeFileSync(path.join(pasta, nome), texto);
  }
  fs.chmodSync(path.join(pasta, binario), 0o755);
}

// Pacote de mentira: <raiz>/app na 1.0.5, a versão nova pronta em <raiz>/app.nova
// e, no portátil, a pasta Dados da pessoa ao lado, que nenhum teste pode alterar.
// O nome da pasta tem espaço e acento, como a pasta de usuário de muita gente.
function instalacao(t, { plataforma = process.platform, instalado = false } = {}) {
  const raiz = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "troca-teste com espaço-")));
  t.after(() => apagar(raiz));
  const appDir = path.join(raiz, "app"), stagedDir = path.join(raiz, "app.nova");
  arvore(appDir, "1.0.5", plataforma);
  arvore(stagedDir, "1.0.6", plataforma);
  fs.writeFileSync(path.join(raiz, lancadorDe(plataforma)), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  if (instalado) fs.writeFileSync(path.join(raiz, "instalado.txt"), "AdStudioLocal-1\n");
  else {
    fs.mkdirSync(path.join(raiz, "Dados"));
    fs.writeFileSync(path.join(raiz, "Dados", "estudio.json"), DADOS);
  }
  return { raiz, appDir, stagedDir, platform: plataforma, portable: !instalado };
}

function dadosIntactos(raiz) {
  assert.deepEqual(fs.readdirSync(path.join(raiz, "Dados")), ["estudio.json"]);
  assert.equal(fs.readFileSync(path.join(raiz, "Dados", "estudio.json"), "utf8"), DADOS);
}

function recusa(code, acao) {
  assert.throws(acao, erro => erro instanceof SwapError && erro.code === code && erro.message.length > 10, "esperava a recusa " + code);
}

// started é o começo deste processo de teste; o resto do corpo é comparado por inteiro.
function saudeDe(appDir) {
  const { started, ...resto } = swapHealth(appDir);
  assert.ok(Number.isInteger(started) && Math.abs(started - (Date.now() - process.uptime() * 1000)) < 5000,
    "started deve ser o início do processo");
  assert.equal(swapHealth(appDir).started, started);
  return resto;
}

async function ate(condicao, prazo = 15000) {
  for (const limite = Date.now() + prazo; Date.now() < limite; await dormir(100)) {
    const valor = condicao();
    if (valor) return valor;
  }
  return condicao();
}

// ---------------------------------------------------------------- contrato

test("planSwap descreve a troca do portátil sem alterar a pasta", t => {
  const p = instalacao(t);
  const antes = fs.readdirSync(p.raiz).sort();
  const plano = planSwap(p);
  assert.equal(Object.isFrozen(plano), true);
  assert.match(plano.id, /^[0-9a-f-]{36}$/);
  assert.deepEqual(
    { de: plano.from, para: plano.to, porta: plano.port, raiz: plano.root, app: plano.appDir, nova: plano.stagedDir,
      anterior: plano.backupDir, troca: plano.workDir, iniciador: plano.launcher, pai: plano.launcherPid },
    { de: "1.0.5", para: "1.0.6", porta: 31723, raiz: p.raiz, app: p.appDir, nova: p.stagedDir,
      anterior: path.join(p.raiz, "app.anterior"), troca: path.join(p.raiz, "app.troca"),
      iniciador: path.join(p.raiz, lancadorDe(process.platform)), pai: win ? process.ppid : 0 });
  assert.deepEqual(fs.readdirSync(p.raiz).sort(), antes);
  assert.deepEqual(saudeDe(p.appDir), { ok: true, version: "1.0.5", swap: null });
  assert.equal(swapStatus(p.appDir), null);
  dadosIntactos(p.raiz);
});

test("planSwap: Windows instalado usa a porta 31722 e Linux instalado fica com o sistema", t => {
  const windows = instalacao(t, { plataforma: "win32", instalado: true });
  assert.equal(planSwap(windows).port, 31722);
  recusa("MODO", () => planSwap({ ...windows, portable: true }));
  recusa("MODO", () => planSwap({ ...instalacao(t, { plataforma: "win32" }), portable: false }));
  recusa("MODO", () => planSwap({ ...windows, portable: "sim" }));

  // O .deb fica em /opt e pertence ao gerenciador de pacotes, mesmo que a pasta aceite escrita.
  const deb = instalacao(t, { plataforma: "linux", instalado: true });
  recusa("SISTEMA", () => planSwap(deb));
  recusa("SISTEMA", () => planSwap({ ...deb, portable: true }));
  recusa("SISTEMA", () => planSwap({ ...instalacao(t, { plataforma: "linux" }), portable: false }));
  assert.deepEqual(fs.readdirSync(deb.raiz).sort(), ["AdStudio", "app", "app.nova", "instalado.txt"]);

  const portatil = planSwap(instalacao(t, { plataforma: "linux" }));
  assert.equal(portatil.port, 31723);
  assert.equal(portatil.launcherPid, 0);
});

for (const [caso, code, estragar] of [
  ["pasta app com outro nome", "RAIZ", p => { fs.renameSync(p.appDir, p.appDir + "x"); p.appDir += "x"; }],
  ["caminho relativo", "RAIZ", p => { p.appDir = "app"; }],
  ["pasta sem o iniciador", "RAIZ", p => fs.rmSync(path.join(p.raiz, lancadorDe(p.platform)))],
  ["pasta de desenvolvimento", "RAIZ", p => fs.mkdirSync(path.join(p.appDir, ".git"))],
  ["dados dentro de app", "RAIZ", p => fs.mkdirSync(path.join(p.appDir, "dados"))],
  ["versão instalada ilegível", "RAIZ", p => fs.writeFileSync(path.join(p.appDir, "package.json"), "{")],
  ["versão nova fora da pasta do pacote", "PREPARADA", p => {
    const fora = path.join(p.raiz, "Dados", "nova");
    fs.renameSync(p.stagedDir, fora);
    p.stagedDir = fora;
  }],
  ["versão nova com nome reservado", "PREPARADA", p => {
    const reservado = path.join(p.raiz, "app.troca");
    fs.renameSync(p.stagedDir, reservado);
    p.stagedDir = reservado;
  }],
  ["versão nova atrás de atalho ou junção", "PREPARADA", p => {
    fs.renameSync(p.stagedDir, p.stagedDir + "-real");
    fs.symlinkSync(p.stagedDir + "-real", p.stagedDir, "junction");
  }],
  ["a própria pasta app como versão nova", "PREPARADA", p => { p.stagedDir = p.appDir; }],
  ["versão nova sem o Node", "PREPARADA", p => fs.rmSync(path.join(p.stagedDir, "runtime"), { recursive: true })],
  ["versão nova sem número de versão", "PREPARADA", p => fs.writeFileSync(path.join(p.stagedDir, "package.json"), "{}")],
  ["pacote inteiro no lugar do conteúdo de app", "PREPARADA", p => fs.mkdirSync(path.join(p.stagedDir, "app"))],
  ["versão anterior ainda guardada", "BACKUP", p => fs.mkdirSync(path.join(p.raiz, "app.anterior"))],
  ["sistema sem pacote", "PLATAFORMA", p => { p.platform = "darwin"; }],
  ["tempo inválido", "PLANO", p => { p.timeouts = { healthMs: "120000" }; }],
  ["porta inválida", "PLANO", p => { p.port = 0; }],
]) {
  test("planSwap recusa: " + caso, t => {
    const p = instalacao(t);
    estragar(p);
    const antes = fs.readdirSync(p.raiz).sort();
    recusa(code, () => planSwap(p));
    assert.deepEqual(fs.readdirSync(p.raiz).sort(), antes);
    if (!caso.startsWith("versão nova fora")) dadosIntactos(p.raiz);
  });
}

test("planSwap recusa pasta sem permissão de escrita, sem pedir elevação",
  { skip: win || process.getuid?.() === 0 ? "exige POSIX sem root" : false }, t => {
    const p = instalacao(t);
    fs.chmodSync(p.raiz, 0o555);
    try {
      recusa("PERMISSAO", () => planSwap(p));
    } finally {
      fs.chmodSync(p.raiz, 0o755);
    }
    assert.equal(versao(p.appDir), "1.0.5");
  });

test("launchSwap só aceita, uma vez, o plano feito neste processo e para este sistema", async t => {
  const p = instalacao(t);
  const plano = planSwap(p);
  await assert.rejects(launchSwap({ ...plano }), { code: "PLANO" });
  await assert.rejects(launchSwap(JSON.parse(JSON.stringify(plano))), { code: "PLANO" });
  await assert.rejects(launchSwap(undefined), { code: "PLANO" });

  const outro = planSwap(instalacao(t, { plataforma: win ? "linux" : "win32" }));
  await assert.rejects(launchSwap(outro), { code: "PLATAFORMA" });
  await assert.rejects(launchSwap(outro), { code: "PLANO" });

  // A pasta mudou entre o plano e a confirmação: nada é escrito.
  fs.writeFileSync(path.join(p.stagedDir, "package.json"), JSON.stringify({ version: "9.9.9" }));
  await assert.rejects(launchSwap(plano), { code: "PLANO" });
  assert.deepEqual(fs.readdirSync(p.raiz).sort(), [lancadorDe(process.platform), "Dados", "app", "app.nova"].sort());
});

// ---------------------------------------------------------------- executor

function planoDeTeste(t) {
  const p = instalacao(t);
  const plano = { ...planSwap({ ...p, timeouts: { exitMs: 1500, settleMs: 0, moveMs: 600, healthMs: 1200 } }),
    serverPid: 1111, launcherPid: 2222 };
  fs.mkdirSync(plano.workDir);
  return { ...p, plano };
}

// O mundo em volta do executor: processos, iniciador e resposta de saúde.
// "desde" guarda, por versão, a partir de quando o servidor precisa ter sido aberto.
function cenario({ responde = () => true, vivoPor = 0, iniciadorSai = false, renomear } = {}) {
  const visto = { inicios: 0, mortes: 0, saude: [] };
  const desde = {};
  let restam = vivoPor;
  const deps = {
    vivo: () => restam-- > 0,
    iniciar() {
      visto.inicios++;
      return { pid: 4242, saiu: () => iniciadorSai, matar: async () => { visto.mortes++; } };
    },
    saude: async (numero, aPartirDe) => {
      visto.saude.push(numero);
      desde[numero] = aPartirDe;
      return responde(numero);
    },
    ...(renomear && { renomear }),
  };
  return { visto, deps, desde };
}

const presa = quando => (de, para) => {
  if (quando(de, para)) throw Object.assign(new Error("em uso"), { code: "EPERM" });
  fs.renameSync(de, para);
};

test("executar espera o estúdio sair, troca as pastas e confirma a versão nova", async t => {
  const { plano, raiz } = planoDeTeste(t);
  const { visto, deps, desde } = cenario();
  let consultas = 0;
  deps.vivo = pid => {
    // Enquanto o servidor ou o iniciador vivem, nada pode ter sido movido.
    assert.equal(versao(plano.appDir), "1.0.5");
    assert.ok([1111, 2222].includes(pid));
    return ++consultas < 4;
  };
  const antes = Date.now();
  const fim = await executar(plano, deps);
  assert.equal(fim.fase, "concluido");
  assert.ok(consultas >= 4);
  assert.equal(versao(plano.appDir), "1.0.6");
  assert.equal(versao(plano.backupDir), "1.0.5");
  assert.equal(fs.existsSync(plano.stagedDir), false);
  assert.deepEqual(visto, { inicios: 1, mortes: 0, saude: ["1.0.6"] });
  // A versão nova só vale de um servidor aberto depois da troca.
  assert.ok(desde["1.0.6"] >= antes && desde["1.0.6"] <= Date.now());

  const status = swapStatus(plano.appDir);
  assert.deepEqual(
    { fase: status.fase, id: status.id, de: status.de, para: status.para, ativo: status.ativo,
      interrompido: status.interrompido, versaoAtual: status.versaoAtual, backup: status.backup, lancador: status.lancador },
    { fase: "concluido", id: plano.id, de: "1.0.5", para: "1.0.6", ativo: false,
      interrompido: false, versaoAtual: "1.0.6", backup: true, lancador: 4242 });
  assert.ok(Date.parse(status.fim) >= Date.parse(status.inicio));
  assert.deepEqual(saudeDe(plano.appDir), { ok: true, version: "1.0.6", swap: plano.id });
  dadosIntactos(raiz);
});

test("executar devolve a versão anterior quando a nova não responde", async t => {
  const { plano, raiz } = planoDeTeste(t);
  const { visto, deps, desde } = cenario({ responde: numero => numero === "1.0.5" });
  const fim = await executar(plano, deps);
  assert.equal(fim.fase, "revertido");
  assert.equal(fim.reiniciou, true);
  // Para a versão anterior basta responder: ela pode ter sido aberta pela própria pessoa.
  assert.equal(desde["1.0.5"], 0);
  assert.match(fim.erro, /anterior foi restaurada/);
  assert.equal(versao(plano.appDir), "1.0.5");
  assert.equal(versao(plano.stagedDir), "1.0.6");
  assert.equal(fs.existsSync(plano.backupDir), false);
  assert.equal(visto.inicios, 2);
  assert.equal(visto.mortes, 1);
  // Insistiu na versão nova durante o prazo antes de desistir.
  assert.ok(visto.saude.filter(numero => numero === "1.0.6").length >= 3);
  assert.equal(visto.saude.at(-1), "1.0.5");
  // O registro diz qual pasta ficou com a versão nova, para quem for limpá-la depois.
  assert.deepEqual({ backup: swapStatus(plano.appDir).backup, preparada: swapStatus(plano.appDir).preparada },
    { backup: false, preparada: path.basename(plano.stagedDir) });
  // Depois da reversão o pacote está como antes: dá para planejar de novo.
  assert.equal(planSwap({ appDir: plano.appDir, stagedDir: plano.stagedDir, portable: true }).to, "1.0.6");
  dadosIntactos(raiz);
});

test("executar não espera o prazo quando o iniciador da versão nova já saiu", async t => {
  const { plano } = planoDeTeste(t);
  const { visto, deps } = cenario({ responde: numero => numero === "1.0.5", iniciadorSai: true });
  const inicio = Date.now();
  const fim = await executar({ ...plano, healthMs: 60_000 }, deps);
  assert.equal(fim.fase, "revertido");
  assert.ok(Date.now() - inicio < 10_000);
  assert.deepEqual(visto.saude, ["1.0.6", "1.0.5"]);
  assert.equal(versao(plano.appDir), "1.0.5");
});

test("executar reverte e avisa quando nem o iniciador abre", async t => {
  const { plano } = planoDeTeste(t);
  const { deps } = cenario();
  deps.iniciar = () => { throw new Error("iniciador ausente"); };
  const fim = await executar(plano, deps);
  assert.equal(fim.fase, "revertido");
  assert.equal(fim.reiniciou, false);
  assert.equal(versao(plano.appDir), "1.0.5");
  assert.equal(versao(plano.stagedDir), "1.0.6");
});

test("executar não toca em nada se o estúdio não encerra", async t => {
  const { plano, raiz } = planoDeTeste(t);
  const { visto, deps } = cenario({ vivoPor: Infinity });
  const fim = await executar(plano, deps);
  assert.equal(fim.fase, "abortado");
  assert.equal(fim.reiniciou, false);
  assert.equal(visto.inicios, 0);
  assert.equal(versao(plano.appDir), "1.0.5");
  assert.equal(versao(plano.stagedDir), "1.0.6");
  assert.equal(fs.existsSync(plano.backupDir), false);
  dadosIntactos(raiz);
});

test("executar desiste e reabre a versão anterior se a pasta app está em uso", async t => {
  const { plano } = planoDeTeste(t);
  const { visto, deps } = cenario({ renomear: presa(de => de === plano.appDir) });
  const fim = await executar(plano, deps);
  assert.equal(fim.fase, "abortado");
  assert.equal(fim.reiniciou, true);
  assert.match(fim.erro, /Nada foi alterado/);
  assert.deepEqual(visto, { inicios: 1, mortes: 0, saude: ["1.0.5"] });
  assert.equal(versao(plano.appDir), "1.0.5");
  assert.equal(versao(plano.stagedDir), "1.0.6");
  assert.equal(fs.existsSync(plano.backupDir), false);
});

test("executar insiste quando o bloqueio da pasta é passageiro", async t => {
  const { plano } = planoDeTeste(t);
  let falhas = 2;
  const { deps } = cenario({ renomear: presa(() => falhas-- > 0) });
  const fim = await executar(plano, deps);
  assert.equal(fim.fase, "concluido");
  assert.equal(versao(plano.appDir), "1.0.6");
});

test("executar devolve a pasta app se a versão nova não entra no lugar", async t => {
  const { plano } = planoDeTeste(t);
  const { visto, deps } = cenario({ renomear: presa((de, para) => de === plano.stagedDir && para === plano.appDir) });
  const fim = await executar(plano, deps);
  assert.equal(fim.fase, "abortado");
  assert.equal(fim.reiniciou, true);
  assert.deepEqual(visto.saude, ["1.0.5"]);
  assert.equal(versao(plano.appDir), "1.0.5");
  assert.equal(versao(plano.stagedDir), "1.0.6");
  assert.equal(fs.existsSync(plano.backupDir), false);
});

test("executar deixa a versão anterior guardada e explica quando a pasta app não volta", async t => {
  const { plano, raiz } = planoDeTeste(t);
  const { visto, deps } = cenario({ renomear: presa((_de, para) => para === plano.appDir) });
  const fim = await executar(plano, deps);
  assert.equal(fim.fase, "falhou");
  assert.match(fim.erro, /Renomeie app\.anterior para app/);
  assert.equal(visto.inicios, 0);
  assert.equal(fs.existsSync(plano.appDir), false);
  assert.equal(versao(plano.backupDir), "1.0.5");
  assert.equal(versao(plano.stagedDir), "1.0.6");
  dadosIntactos(raiz);
});

test("executar preserva as duas versões quando a reversão é impossível", async t => {
  const { plano } = planoDeTeste(t);
  const { visto, deps } = cenario({ responde: () => false, iniciadorSai: true,
    renomear: presa((de, para) => de === plano.appDir && para === plano.stagedDir) });
  const fim = await executar(plano, deps);
  assert.equal(fim.fase, "falhou");
  assert.match(fim.erro, /app\.anterior/);
  assert.equal(visto.inicios, 1);
  assert.equal(versao(plano.appDir), "1.0.6");
  assert.equal(versao(plano.backupDir), "1.0.5");
  // A versão guardada pode ser a única boa: não se apaga sem reconhecer a falha.
  await assert.rejects(removeBackup(plano.appDir), { code: "PENDENTE" });
  arvore(plano.stagedDir, "1.0.7", process.platform);
  recusa("BACKUP", () => planSwap({ appDir: plano.appDir, stagedDir: plano.stagedDir, portable: true }));
  assert.equal(versao(plano.backupDir), "1.0.5");
});

test("executar desiste se uma cópia anterior apareceu depois do plano", async t => {
  const { plano } = planoDeTeste(t);
  fs.mkdirSync(plano.backupDir);
  fs.writeFileSync(path.join(plano.backupDir, "de outra pessoa.txt"), "preservar");
  const fim = await executar(plano, cenario().deps);
  assert.equal(fim.fase, "abortado");
  assert.equal(versao(plano.appDir), "1.0.5");
  assert.equal(versao(plano.stagedDir), "1.0.6");
  assert.deepEqual(fs.readdirSync(plano.backupDir), ["de outra pessoa.txt"]);
});

// ------------------------------------------------- resultado, limpeza e cópia

test("clearSwap apaga só os arquivos do auxiliar e removeBackup só a versão guardada", async t => {
  const { plano, raiz } = planoDeTeste(t);
  assert.equal(await removeBackup(plano.appDir), false);
  await executar(plano, cenario().deps);
  fs.writeFileSync(path.join(plano.workDir, "anotação.txt"), "de outra pessoa");
  assert.equal(clearSwap(plano.appDir), false);
  assert.deepEqual(fs.readdirSync(plano.workDir), ["anotação.txt"]);
  fs.rmSync(path.join(plano.workDir, "anotação.txt"));
  assert.equal(clearSwap(plano.appDir), true);
  assert.equal(fs.existsSync(plano.workDir), false);
  assert.equal(swapStatus(plano.appDir), null);

  assert.equal(await removeBackup(plano.appDir), true);
  assert.equal(await removeBackup(plano.appDir), false);
  assert.deepEqual(fs.readdirSync(raiz).sort(), [lancadorDe(process.platform), "Dados", "app"].sort());
  await assert.rejects(removeBackup(path.join(raiz, "Dados")), { code: "RAIZ" });
  dadosIntactos(raiz);
});

test("uma troca em andamento bloqueia novo plano, limpeza e remoção da cópia", async t => {
  const p = instalacao(t);
  const troca = path.join(p.raiz, "app.troca");
  const registro = { v: 1, id: "em-curso", de: "1.0.5", para: "1.0.6", pid: process.pid, fase: "verificando" };
  fs.mkdirSync(troca);
  gravarEstado(troca, { ...registro, inicio: new Date().toISOString() });
  recusa("EM_ANDAMENTO", () => planSwap(p));
  assert.equal(clearSwap(p.appDir), false);
  assert.equal(swapStatus(p.appDir).ativo, true);
  fs.mkdirSync(path.join(p.raiz, "app.anterior"));
  await assert.rejects(removeBackup(p.appDir), { code: "EM_ANDAMENTO" });
  fs.rmdirSync(path.join(p.raiz, "app.anterior"));

  // Um registro aberto há horas é de um auxiliar que morreu, mesmo com o número de processo em uso.
  gravarEstado(troca, { ...registro, inicio: new Date(Date.now() - 3 * 3600_000).toISOString() });
  const status = swapStatus(p.appDir);
  assert.deepEqual({ ativo: status.ativo, interrompido: status.interrompido, versaoAtual: status.versaoAtual },
    { ativo: false, interrompido: true, versaoAtual: "1.0.5" });
  assert.equal(planSwap(p).to, "1.0.6");
  assert.equal(clearSwap(p.appDir), true);
  assert.equal(fs.existsSync(troca), false);
});

// ------------------------------------------------------- processos de verdade

test("o registro é gravado mesmo com outro processo lendo o arquivo sem parar", async t => {
  const pasta = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "troca-registro-")));
  t.after(() => apagar(pasta));
  gravarEstado(pasta, { v: 1, id: "leitura", fase: "preparando", n: 0 });
  // No Windows, enquanto alguém tem o registro aberto, a troca de nome que o substitui falha.
  const leitor = spawn(process.execPath, ["-e",
    "const fs = require('node:fs'); for (;;) { try { fs.readFileSync(process.argv[1]); } catch {} }",
    path.join(pasta, "estado.json")], { stdio: "ignore" });
  try {
    await dormir(500);
    for (let n = 1; n <= 8; n++) gravarEstado(pasta, { v: 1, id: "leitura", fase: "aguardando", n });
    assert.equal(lerEstado(pasta).n, 8);
  } finally {
    leitor.kill();
  }
});

test("o auxiliar encerra o iniciador que abriu, e o estúdio aberto por ele sai junto", async t => {
  const pasta = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "troca-iniciador-")));
  t.after(() => apagar(pasta));
  const anotado = path.join(pasta, "processos.txt");
  let plano;
  const antes = process.env.NODE_OPTIONS;
  if (win) {
    // Sem argumentos, um Node só fica vivo com um módulo de partida. Ele faz o papel do
    // AdStudio.exe: abre o "servidor" preso à entrada padrão, que encerra quando ela
    // fecha (como o server.js com --bandeja), e anota os dois processos.
    const partida = path.join(pasta, "partida.mjs");
    fs.writeFileSync(partida, `
      import { spawn } from "node:child_process";
      import { writeFileSync } from "node:fs";
      if (process.env.FRAMEANYTHING_UPDATE_PROBE !== "1") process.exit(1);
      delete process.env.NODE_OPTIONS;
      const servidor = "process.stdin.on('end', () => process.exit(0)).resume()";
      const filho = spawn(process.execPath, ["-e", servidor], { stdio: ["pipe", "ignore", "ignore"] });
      writeFileSync(${JSON.stringify(anotado)}, process.pid + " " + filho.pid);
      setInterval(() => {}, 1000);`);
    plano = { launcher: process.execPath, root: pasta, platform: "win32" };
    process.env.NODE_OPTIONS = "--import " + pathToFileURL(partida).href;
  } else {
    // No Linux o iniciador vira o servidor (exec) e o que ele abriu fica no mesmo grupo.
    const iniciador = path.join(pasta, "AdStudio");
    fs.writeFileSync(iniciador, '#!/bin/sh\nsleep 300 &\necho "$$ $!" > processos.txt\nexec sleep 300\n', { mode: 0o755 });
    plano = { launcher: iniciador, root: pasta, platform: process.platform };
  }
  let aberto, pids;
  try {
    aberto = iniciarLancador(plano);
  } finally {
    if (antes === undefined) delete process.env.NODE_OPTIONS;
    else process.env.NODE_OPTIONS = antes;
  }
  t.after(async () => {
    await aberto.matar();
    for (const pid of pids || []) {
      try { process.kill(pid, "SIGKILL"); } catch { /* Já tinha saído. */ }
    }
  });
  pids = await ate(() => {
    try {
      const lidos = fs.readFileSync(anotado, "utf8").trim().split(" ").map(Number);
      return lidos.length === 2 && lidos.every(Number.isInteger) && lidos;
    } catch {
      return false;
    }
  });
  assert.ok(pids, "o iniciador de teste não abriu");
  assert.equal(pids[0], aberto.pid);
  assert.equal(aberto.saiu(), false);
  assert.ok(pids.every(processoVivo));
  await aberto.matar();
  assert.equal(aberto.saiu(), true);
  assert.equal(await ate(() => !pids.some(processoVivo)), true, "sobrou processo do iniciador");
});

test("launchSwap entrega a troca a um auxiliar solto, que desiste sem tocar em nada se o estúdio continua aberto",
  { timeout: 120_000 }, async t => {
    const p = instalacao(t);
    const opcoes = { ...p, launcherPid: 0, timeouts: { exitMs: 5000 } };
    const plano = planSwap(opcoes), outro = planSwap(opcoes);
    // O "estúdio" aqui é este processo de teste, que não encerra e atende numa porta.
    const escuta = net.createServer().listen(0, "127.0.0.1").unref();
    await once(escuta, "listening");
    const porta = escuta.address().port;
    const partida = launchSwap(plano);
    await assert.rejects(launchSwap(outro), { code: "EM_ANDAMENTO" });
    const { id, pid } = await partida;
    assert.equal(id, plano.id);
    assert.ok(pid > 0 && pid !== process.pid && processoVivo(pid));
    recusa("EM_ANDAMENTO", () => planSwap(p));
    assert.equal(clearSwap(p.appDir), false);

    // O auxiliar não pode herdar a escuta do estúdio: com ele ainda vivo, a porta
    // precisa ficar livre para a versão nova assim que o estúdio a solta.
    escuta.close();
    await once(escuta, "close");
    const deNovo = net.createServer().listen(porta, "127.0.0.1").unref();
    await once(deNovo, "listening");
    assert.equal(swapStatus(p.appDir).ativo, true, "a conferência da porta precisa do auxiliar vivo");
    deNovo.close();

    const fim = await ate(() => {
      const status = swapStatus(p.appDir);
      return status && !status.ativo && status.fase === "abortado" && status;
    }, 60_000);
    assert.ok(fim, "o auxiliar não desistiu: " + JSON.stringify(swapStatus(p.appDir)));
    assert.deepEqual({ id: fim.id, pid: fim.pid, reiniciou: fim.reiniciou }, { id, pid, reiniciou: false });
    assert.match(fim.erro, /não encerrou a tempo/);
    assert.equal(versao(p.appDir), "1.0.5");
    assert.equal(versao(p.stagedDir), "1.0.6");
    assert.equal(await ate(() => clearSwap(p.appDir)), true);
    assert.deepEqual(fs.readdirSync(p.raiz).sort(), [lancadorDe(process.platform), "Dados", "app", "app.nova"].sort());
    dadosIntactos(p.raiz);
  });

test("launchSwap desfaz a preparação e avisa quando o auxiliar não abre", async t => {
  const p = instalacao(t);
  const plano = planSwap(p);
  // Um "Node" que não é um executável, como se a máquina barrasse a cópia.
  const node = process.execPath;
  process.execPath = path.join(p.stagedDir, "runtime", "bin", nodeDe(process.platform));
  try {
    await assert.rejects(launchSwap(plano),
      erro => erro instanceof SwapError && erro.code === "AUXILIAR" && /Nada foi alterado/.test(erro.message));
  } finally {
    process.execPath = node;
  }
  assert.equal(swapStatus(p.appDir), null);
  assert.deepEqual(fs.readdirSync(p.raiz).sort(), [lancadorDe(process.platform), "Dados", "app", "app.nova"].sort());
  assert.equal(planSwap(p).to, "1.0.6");
  dadosIntactos(p.raiz);
});

test("o auxiliar recusa um plano adulterado e não move pasta nenhuma", async t => {
  const p = instalacao(t), outra = instalacao(t);
  const plano = { ...planSwap(p), serverPid: 0 };
  fs.mkdirSync(plano.workDir);
  const auxiliar = path.join(plano.workDir, "swap.mjs");
  fs.copyFileSync(new URL("./swap.js", import.meta.url), auxiliar);
  const rodar = async () => (await once(spawn(process.execPath, [auxiliar, "--executar"], { stdio: "ignore" }), "close"))[0];
  assert.equal(await rodar(), 2, "sem plano.json");
  for (const [caso, mudanca] of [
    ["Dados como versão nova", { stagedDir: path.join(p.raiz, "Dados") }],
    ["Dados como pasta app", { appDir: path.join(p.raiz, "Dados") }],
    ["versão nova fora da raiz", { stagedDir: outra.stagedDir }],
    ["outra instalação", { appDir: outra.appDir, stagedDir: outra.stagedDir }],
    ["outro sistema", { platform: win ? "linux" : "win32" }],
    ["tempo que não é número", { exitMs: "0" }],
  ]) {
    fs.writeFileSync(path.join(plano.workDir, "plano.json"), JSON.stringify({ ...plano, ...mudanca }));
    assert.equal(await rodar(), 2, caso);
  }
  for (const { raiz, appDir, stagedDir } of [p, outra]) {
    assert.equal(versao(appDir), "1.0.5");
    assert.equal(versao(stagedDir), "1.0.6");
    assert.equal(fs.existsSync(path.join(raiz, "app.anterior")), false);
    dadosIntactos(raiz);
  }
});

// O "servidor" roda com um Node que fica dentro de app e com a pasta de trabalho
// em app, como no pacote. No Windows é essa pasta de trabalho que impede renomear
// app com o servidor vivo, e o executável em uso não pode ser apagado.
const SERVIDOR = `
import { openSync } from "node:fs";
const [modulo, porta, prazo] = process.argv.slice(2);
const { planSwap, launchSwap } = await import(modulo);
const appDir = import.meta.dirname;
// Um arquivo de app fica aberto até o servidor sair. O auxiliar não pode herdá-lo:
// no Windows a pasta não sairia do lugar.
openSync(import.meta.filename, "r");
const plano = planSwap({ appDir, stagedDir: appDir + ".nova", platform: process.platform, portable: true,
  launcherPid: 0, port: Number(porta), timeouts: { settleMs: 100, healthMs: Number(prazo) } });
process.stdout.write(JSON.stringify(await launchSwap(plano)));
`;

async function trocaDeVerdade(t, recemAberto, prazo) {
  const p = instalacao(t);
  const node = path.join(p.appDir, "runtime", "bin", nodeDe(process.platform));
  fs.copyFileSync(process.execPath, node);
  fs.chmodSync(node, 0o755);
  fs.writeFileSync(path.join(p.appDir, "servidor-de-teste.mjs"), SERVIDOR);
  // Iniciador de mentira que abre e sai: um Node sem argumentos no Windows, um script no Linux.
  const iniciador = path.join(p.raiz, lancadorDe(process.platform));
  if (win) fs.copyFileSync(process.execPath, iniciador);
  else fs.writeFileSync(iniciador, '#!/bin/sh\necho aberto >> "$(dirname "$0")/aberturas.txt"\n');

  // Quem atende na porta é este processo de teste, com a versão que estiver em app.
  // Com recemAberto ele se apresenta como o servidor que o iniciador acabou de abrir.
  // Sem isso é o que ele é de fato: um processo aberto antes da troca, que só lê do
  // disco a versão nova e por isso não pode ser aceito no lugar dela.
  const saude = http.createServer((req, res) => {
    if (req.url !== HEALTH_PATH) {
      res.writeHead(404).end();
      return;
    }
    const corpo = { ...swapHealth(p.appDir), ...(recemAberto && { started: Date.now() }) };
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(corpo));
  }).listen(0, "127.0.0.1").unref();
  await once(saude, "listening");
  t.after(() => {
    saude.close();
    saude.closeAllConnections();
  });

  const servidor = spawn(node, ["servidor-de-teste.mjs", new URL("./apply.js", import.meta.url).href,
    String(saude.address().port), String(prazo)], { cwd: p.appDir, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  let saida = "", erros = "";
  servidor.stdout.on("data", parte => { saida += parte; });
  servidor.stderr.on("data", parte => { erros += parte; });
  const [codigo] = await once(servidor, "close");
  assert.equal(codigo, 0, erros);
  const partida = JSON.parse(saida);

  const fim = await ate(() => {
    const status = swapStatus(p.appDir);
    return status && ["concluido", "revertido", "abortado", "falhou"].includes(status.fase) && status;
  }, 120_000);
  assert.ok(fim, "a troca não terminou: " + JSON.stringify(swapStatus(p.appDir)));
  assert.equal(fim.id, partida.id);
  assert.equal(fim.pid, partida.pid);
  // O auxiliar termina assim que a saúde responde; o iniciador de mentira pode ainda estar saindo.
  if (fim.lancador) assert.equal(await ate(() => !processoVivo(fim.lancador)), true, "o iniciador de teste não saiu");
  const aberturas = () => win ? null : fs.readFileSync(path.join(p.raiz, "aberturas.txt"), "utf8").trim().split("\n").length;
  return { ...p, fim, node, aberturas };
}

test("troca de verdade: servidor dentro de app, auxiliar solto, versão nova confirmada e limpeza",
  { timeout: 240_000 }, async t => {
    const { raiz, appDir, stagedDir, fim, aberturas } = await trocaDeVerdade(t, true, 60_000);
    assert.equal(fim.fase, "concluido", fim.erro);
    assert.equal(versao(appDir), "1.0.6");
    assert.equal(fs.existsSync(stagedDir), false);
    // A versão anterior saiu inteira, com o Node que estava em execução.
    const anterior = path.join(raiz, "app.anterior");
    assert.equal(versao(anterior), "1.0.5");
    assert.equal(fs.statSync(path.join(anterior, "runtime", "bin", nodeDe(process.platform))).size, fs.statSync(process.execPath).size);
    if (win) assert.ok(fim.lancador > 0);
    else assert.equal(aberturas(), 1);
    dadosIntactos(raiz);

    // O auxiliar sai logo depois de gravar o resultado. Só então os arquivos dele podem ser apagados.
    assert.equal(await ate(() => clearSwap(appDir)), true);
    assert.equal(fs.existsSync(path.join(raiz, "app.troca")), false);
    assert.equal(await removeBackup(appDir), true);
    assert.deepEqual(fs.readdirSync(raiz).filter(nome => nome !== "aberturas.txt").sort(),
      [lancadorDe(process.platform), "Dados", "app"].sort());
  });

test("troca de verdade: um servidor que já estava aberto não vale pela versão nova e a anterior volta sozinha",
  { timeout: 240_000 }, async t => {
    const { raiz, appDir, stagedDir, fim, node, aberturas } = await trocaDeVerdade(t, false, 20_000);
    assert.equal(fim.fase, "revertido", fim.erro);
    assert.equal(fim.reiniciou, true);
    assert.equal(versao(appDir), "1.0.5");
    assert.equal(fs.statSync(node).size, fs.statSync(process.execPath).size);
    assert.equal(versao(stagedDir), "1.0.6");
    assert.equal(fs.existsSync(path.join(raiz, "app.anterior")), false);
    if (!win) assert.equal(aberturas(), 2);
    dadosIntactos(raiz);
    assert.equal(await ate(() => clearSwap(appDir)), true);
    assert.deepEqual(fs.readdirSync(raiz).filter(nome => nome !== "aberturas.txt").sort(),
      [lancadorDe(process.platform), "Dados", "app", "app.nova"].sort());
  });
