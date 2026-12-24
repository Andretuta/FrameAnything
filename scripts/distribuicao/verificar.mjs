// Executar com o Node do próprio pacote, usando apenas dados efêmeros.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdtempSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:net";
import { once } from "node:events";
import { pathToFileURL } from "node:url";

const app = resolve(process.argv[2] ?? "app");
const temporaria = mkdtempSync(join(tmpdir(), "validacao-estudio-"));
const temp = join(temporaria, "tmp");
mkdirSync(temp);
const win = process.platform === "win32";
// Reproduza a estrutura normal do Windows dentro do teste, sem apontar para o perfil real.
const local = win ? join(temporaria, "AppData", "Local") : temporaria;
const roaming = win ? join(temporaria, "AppData", "Roaming") : temporaria;
if (win) {
  mkdirSync(local, {recursive:true});
  mkdirSync(roaming, {recursive:true});
}
const node = join(app, "runtime/bin/node"+(win ? ".exe" : ""));
assert.equal(win ? resolve(process.execPath).toLowerCase() : resolve(process.execPath),
  win ? node.toLowerCase() : node);
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) =>
    /^(SystemRoot|windir|ComSpec|PATHEXT|programfiles.*|programw6432|SystemDrive|lang|number_of_processors|processor_architecture)$/i.test(k))),
  TEMP: temp, TMP: temp, TMPDIR: temp, HOME: temporaria, USERPROFILE: temporaria,
  LOCALAPPDATA: local, APPDATA: roaming, XDG_CONFIG_HOME: temporaria,
  XDG_DATA_HOME: temporaria, CODEX_HOME: temporaria, PANDORA_DADOS: temporaria,
  PATH: win ? join(process.env.SystemRoot,"System32") : "/usr/bin:/bin",
};
const minimo = process.argv.includes("--minimo");
// Uso exclusivo da cópia recém-extraída pelo teste, sem tocar num projeto existente.
const portatil = process.argv.includes("--portatil-teste");
const modo = portatil ? "portatil" : "instalado";
const dadosUsb = resolve(app, "..", "Dados");
async function rodar(primeira) {
  const reserva = createServer().listen(0, "127.0.0.1");
  await once(reserva, "listening");
  const porta = reserva.address().port;
  reserva.close();
  await once(reserva, "close");
  const origem = "http://127.0.0.1:" + porta;
  const servidor = spawn(node, ["server.js", "--prod", "--"+modo, "--bandeja", "--sem-janela", "--port", String(porta)],
    { cwd: app, env, stdio:["pipe","pipe","inherit"], windowsHide:true });
  const fim = once(servidor, "close");
  const limite = setTimeout(()=>servidor.kill(),process.argv.includes("--grupos") ? 900000 : 300000);
  try {
    let tela = "";
    for await (const linha of createInterface({input:servidor.stdout})) {
      if (linha.startsWith("PRONTO ")) { tela = linha.slice(7); break; }
    }
    assert.equal(tela, "/#/");
    const obter = async (url, corpo) => {
      const r = await fetch(origem + url, corpo === undefined ? {} : {
        method:"POST", headers: {"content-type":"application/json"}, body:JSON.stringify(corpo),
      });
      assert.ok(r.ok, url + " HTTP " + r.status + (r.ok ? "" : " " + (await r.text()).slice(0,200)));
      return r;
    };
    const json = async (url, corpo) => (await obter("/api/" + url,corpo)).json();
    for (const pagina of ["/","/quadro.html"]) {
      const html = await (await obter(pagina)).text();
      assert.match(html, /<script/);
      const ativos = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)];
      assert.ok(ativos.length);
      for (const [, url] of ativos) {
        const r = await obter(url);
        assert.ok(!r.headers.get("content-type").includes("text/html"));
        await r.arrayBuffer();
      }
    }
    const lote = await json("studio/state");
    // O primeiro uso é vazio. Só o ensaio de grupo cria um vídeo, antes de reabrir.
    const grupoSalvo = !primeira && !minimo && process.argv.includes("--grupos");
    assert.equal(lote.variations.length, grupoSalvo ? 1 : 0);
    assert.deepEqual(lote.clipLibrary, []);
    assert.deepEqual(lote.proofRecordings, []);
    assert.deepEqual(lote.higgsfield.takes, []);
    assert.equal(lote.higgsfield.connected, false);
    assert.doesNotMatch(JSON.stringify(lote), /\bmotos?\b/i);
    const build = await json("studio/updates");
    assert.equal(build.kind, portatil ? "portable" : win ? "installed" : "managed");
    assert.equal((await json("studio/updates/health")).version, build.version);
    assert.ok(build.notes.en.length && build.notes["pt-BR"].length);
    assert.ok(["offline", "online", "missing"].includes(build.channel));
    const { estilos, novos } = await json("studio/estilos");
    assert.deepEqual([novos.length, novos.filter(e => e.capa).length, novos.filter(e => e.video).length], [499, 499, 499]);
    for (const e of novos.filter(e => e.capa)) {
      assert.equal((await obter(e.capa)).headers.get("content-type"), "image/webp");
      if (e.video) assert.equal((await obter(e.video)).headers.get("content-type"), "video/mp4");
    }
    assert.equal(estilos.length, 39);
    assert.equal(estilos.filter(e => e.video).length, 39);
    const receitas = estilos.filter(e => !e.pacote);
    assert.equal(receitas.length, 21);
    // Todas as capas precisam abrir mesmo sem FFmpeg na busca do sistema.
    for (const e of estilos) {
      assert.equal(e.formato, e.pacote || e.id === "colagem" ? "16:9" : "9:16");
      assert.equal(e.duracao, 5);
      const capa = await obter(e.capa);
      assert.equal(capa.headers.get("content-type"), "image/webp");
      assert.equal(Buffer.from(await capa.arrayBuffer()).toString("ascii", 8, 12), "WEBP");
      const exemplo = await obter(e.video);
      assert.equal(exemplo.headers.get("content-type"), "video/mp4");
      assert.equal(Buffer.from(await exemplo.arrayBuffer()).toString("ascii", 4, 8), "ftyp");
    }
    const skills = await json("studio/skills");
    assert.ok(skills.total >= 3);
    const guia = await json("studio/skills/edit-by-handoff");
    assert.equal(guia.status, "propria");
    assert.equal(guia.scripts.length, 0);
    assert.equal(guia.guias.length, 2);
    for (const arquivo of guia.guias) {
      const recurso = await json("studio/skills/edit-by-handoff/scripts/" + arquivo.id);
      assert.equal(Buffer.byteLength(recurso.texto), arquivo.bytes);
    }
    assert.equal((await json("studio/skills/eight-minutes")).status, "livre");
    assert.equal((await json("perfil-maquina")).maquina.pacote, modo);
    const encerrar = origem + "/api/studio/sistema/encerrar";
    const opcoes = {method:"POST", headers:{"content-type":"application/json"}, body:'{"confirmar":true}'};
    assert.equal((await fetch(encerrar, opcoes)).status, 403);
    const historico = (await json("studio/gravacoes")).trabalhos;
    if (grupoSalvo) {
      assert.equal(historico.length, 1);
      assert.equal(historico[0].etapa, "concluido");
      assert.equal(historico[0].resultados.length, 3);
      for (const r of historico[0].resultados) assert.equal(r.protecao.conferidos, 48);
    } else assert.equal(historico.length, 0);
    if (primeira) {
      await json("instrucoes", { nome: "Prova da instalação", texto: "Uma cena de demonstração" });
      if (!minimo) {
        const motor = await json("studio/motores/conferir",{});
        assert.equal(motor.instalado, true);
        assert.equal(motor.ocr, true);
        if (process.argv.includes("--grupos")) {
          const verificar = spawn(win ? "python.exe" : "python3", ["-B", "-X", "utf8", "-u", "scripts/qa-interface.py", origem],
            { windowsHide:true, stdio:"inherit", env: { ...process.env, ESTUDIO_QA_EDICAO:"grupos" } });
          assert.equal((await once(verificar, "exit"))[0], 0);
        }
      }
    } else {
      assert.equal((await json("instrucoes"))[0].nome, "Prova da instalação");
    }
    console.log(tela, lote.variations.length, "criativos,", skills.total, "skills internas, 39 estilos, 39 com prévia");
    if (primeira) servidor.stdin.end("encerrar\n");
    else {
      const r = await fetch(encerrar, {...opcoes, headers:{
        ...opcoes.headers, origin:origem, "sec-fetch-site":"same-origin"
      }});
      assert.equal(r.status, 200);
    }
    assert.equal((await fim)[0], 0);
  } finally {
    clearTimeout(limite);
    if (servidor.exitCode == null) servidor.kill();
  }
}

try {
  if (portatil) mkdirSync(dadosUsb, {mode:0o700});
  if (!minimo) {
    if (win) {
      const { criarCofre } = await import(pathToFileURL(join(app,"server/midia/cofre.js")).href);
      const dir = join(temporaria,"prova-cofre");
      await criarCofre(dir).salvar("elevenlabs",{ teste: "valor fictício" });
      assert.deepEqual(await criarCofre(dir).ler("elevenlabs"),{teste:"valor fictício"});
      await criarCofre(dir).remover("elevenlabs");
      assert.equal(await criarCofre(dir).ler("elevenlabs"),null);
    }
    const codex = join(app, "runtime/codex/bin/codex"+(win ? ".exe" : ""));
    assert.ok(existsSync(codex));
    const versao = execFileSync(codex, ["--version"], { env, cwd: temporaria, windowsHide:true, timeout:60000, encoding:"utf8" });
    assert.match(versao,/0\.179\.0/);
    console.log(versao.trim());
  }
  await rodar(true);
  await rodar(false);
  if (portatil) {
    assert.ok(existsSync(join(dadosUsb,"estudio.json")));
    for (const nome of ["ia","perfis","credenciais","contas"]) assert.ok(!existsSync(join(dadosUsb,nome)));
  }
  console.log("OK", process.platform, process.version, minimo ? "inicialização isolada" : "pacote local com componentes de vídeo");
} finally {
  if (dirname(temporaria) === resolve(tmpdir())) rmSync(temporaria,{recursive:true,force:true,maxRetries:3});
}
