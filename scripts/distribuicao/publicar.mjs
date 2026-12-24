// Comando do dono para lançar uma versão. Sem --enviar, nada sai deste computador.
import { spawnSync } from "node:child_process";
import { createPrivateKey } from "node:crypto";
import { constants, existsSync, readFileSync } from "node:fs";
import { copyFile, cp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { notes, version } from "../../server/updates/current.js";
import { compareVersions, download, DOWNLOAD_LIMIT, fileName, HEADER_LIMIT, json, openManifest, openPackage,
  PAGES_FEED, readChannel } from "../../server/updates/manifest.js";
import { packProgram } from "../../server/updates/stage.js";
import { buildPages } from "./pages.mjs";
import { createPackage } from "./release.mjs";

const raiz = resolve(import.meta.dirname, "../..");
const repositorio = "Andretuta/FrameAnything";
const paginas = "https://github.com/" + repositorio + "/releases/latest";
const sistema = "win32-x64";

// A atualização pequena leva só o programa. Se a parte fixa (Node, modelos, vídeos) mudou,
// ou se o dono pediu --completa (o iniciador mudou), a base passa a ser a própria versão
// e o botão pede o instalador completo.
export function planejar({ version, publicado, runtime, completa }) {
  if (publicado && compareVersions(version, publicado.version) <= 0)
    throw new Error("A versão " + publicado.version + " já está publicada. Aumente o número no package.json.");
  const leve = !!publicado && !completa && publicado.runtime === runtime;
  return { leve, base: leve ? publicado.base : version };
}

function rodar(programa, args, opcoes) {
  const r = spawnSync(programa, args, { cwd: raiz, encoding: "utf8", windowsHide: true, maxBuffer: 1 << 28, ...opcoes });
  if (r.status !== 0)
    throw new Error(basename(programa) + " " + args[0] + ": " + (r.error?.message ?? (r.stderr + "\n" + r.stdout).trim().slice(-3000)));
  return r.stdout.trim();
}

// A senha fica cifrada pela conta do Windows e nunca é mostrada.
async function lerSenha(oficina) {
  const { Dpapi } = await import("@primno/dpapi");
  return Buffer.from(Dpapi.unprotectData(readFileSync(join(oficina, "chave/senha.dpapi")), null, "CurrentUser")).toString("utf8");
}

const lerCanal = oficina => readChannel(json(readFileSync(join(oficina, "chave/channel.json"))));

function ultimaPublicada(oficina, key) {
  const arquivo = join(oficina, "site/FrameAnything/updates", sistema, "latest.json");
  if (!existsSync(arquivo)) return null;
  const bytes = readFileSync(arquivo);
  // Aqui não importa se a validade acabou, só qual foi a última versão assinada por esta chave.
  const { published } = json(Buffer.from(json(bytes).data, "base64url"));
  return openManifest(bytes, { key, system: sistema, now: published });
}

async function preparar(oficina, completa) {
  const pasta = join(oficina, "versoes", version), pecas = join(oficina, "pecas");
  if (existsSync(join(pasta, "versao.json")))
    throw new Error("A versão " + version + " já está pronta em " + pasta + ". Use --enviar ou aumente o número no package.json.");
  if (rodar("git", ["status", "--porcelain"])) throw new Error("Há mudanças fora do Git. Faça o commit antes de preparar.");
  const commit = rodar("git", ["rev-parse", "HEAD"]);
  if (!readFileSync(join(raiz, "nativo/texto.rs")).equals(readFileSync(join(pecas, "nativo/texto.rs"))))
    throw new Error("nativo/texto.rs mudou. Compile de novo para pecas/nativo e guarde o texto.rs ao lado.");
  rodar("git", ["pull", "--rebase", "--autostash", "--quiet"], { cwd: join(oficina, "site") });
  const publicado = ultimaPublicada(oficina, lerCanal(oficina).key);
  planejar({ version, publicado }); // Recusa um número repetido antes do trabalho demorado.

  await rm(pasta, { recursive: true, force: true }); // Sobra de uma preparação que falhou.
  const em = nome => join(pasta, nome), tmp = em("tmp"), app = em("win32/AdStudio/app"), canal = join(oficina, "chave/channel.json");
  await mkdir(tmp, { recursive: true });
  const env = { ...process.env, TEMP: tmp, TMP: tmp };
  const python = (nome, ...args) => rodar("python", ["-I", "-B", "-X", "utf8", "scripts/distribuicao/" + nome, ...args], { env });

  console.log("Montando o programa…");
  rodar(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--config", "interface/vite.config.js",
    "--outDir", em("interface"), "--emptyOutDir"], { env });
  python("montar.py", "--destino", em("win32"), "--so", "win32", "--cache", join(pecas, "cache"), "--dist", em("interface"),
    "--nativo", join(pecas, "nativo"), "--channel", canal);

  console.log("Assinando a atualização…");
  const { leve, base } = planejar({ version, publicado, completa, runtime: (await packProgram(app, version)).runtime });
  const privateKey = createPrivateKey({ key: readFileSync(join(oficina, "chave/release.private.pem")), passphrase: await lerSenha(oficina) });
  const { header, bytes } = await createPackage({ app, system: sistema, base, releaseVersion: version, changes: notes, privateKey });
  await mkdir(em("updates/" + sistema), { recursive: true });
  await writeFile(em("updates/" + sistema + "/" + fileName(version)), bytes);
  await writeFile(em("updates/" + sistema + "/latest.json"), header);
  await buildPages(em("site"), em("updates"), canal);

  if (!leve) {
    console.log("Gerando o instalador completo…");
    python("empacotar.py", "--estagio", em("win32"), "--destino", em("pacote"), "--so", "win32", "--tipo", "instalador",
      "--nsis", join(pecas, "nsis/makensis.exe"));
    console.log("Testando o instalador numa pasta descartável…");
    console.log(python("testar-windows.py", "--estagio", em("win32"), "--destino", em("pacote"), "--tipo", "instalador", "--grupos"));
  }
  for (const nome of ["tmp", "interface", "win32"]) await rm(em(nome), { recursive: true, force: true, maxRetries: 3 });
  await writeFile(em("versao.json"), JSON.stringify({ version, commit, leve, base }, null, 2));
  console.log("Versão " + version + " pronta em " + pasta + ". " + (leve ? "Atualização pequena, a partir da " + base + "."
    : "Precisa do instalador completo.") + " Nada foi enviado. Para publicar: npm run publicar -- --enviar");
}

function novidades({ leve }) {
  const texto = {
    en: !leve ? "Download the `Setup.exe` below and choose an empty folder. If an older version is installed, uninstall it first. Your projects stay in a separate folder. The installer has no publisher signature yet, so Windows may show a warning. Compare its SHA-256 with `SHA256SUMS.txt`, then choose **More info → Run anyway**."
      : "Already installed? Open **Settings → Language and updates → Check for updates**. New here? Install the [full version](" + paginas + ") first and update inside the studio.",
    "pt-BR": !leve ? "Baixe o `Setup.exe` abaixo e escolha uma pasta vazia. Se já houver uma versão mais antiga, desinstale antes. Seus projetos ficam em outra pasta. O instalador ainda não tem assinatura de editor, então o Windows pode mostrar um aviso. Compare o SHA-256 com o `SHA256SUMS.txt` e escolha **Mais informações → Executar assim mesmo**."
      : "Já tem o estúdio instalado? Abra **Configurações → Idioma e atualizações → Verificar atualizações**. Primeira vez? Instale a [versão completa](" + paginas + ") e atualize por dentro do estúdio.",
  };
  return ["en", "pt-BR"].map(l => texto[l] + "\n\n" + notes[l].map(n => "- " + n).join("\n")).join("\n\n---\n\n") + "\n";
}

async function enviar(oficina) {
  const pasta = join(oficina, "versoes", version), site = join(oficina, "site"), tag = "v" + version;
  if (!existsSync(join(pasta, "versao.json"))) throw new Error("Prepare a versão " + version + " primeiro: npm run publicar");
  const versao = json(readFileSync(join(pasta, "versao.json")));
  const gh = (...args) => rodar("gh", args);
  const rodadas = JSON.parse(gh("run", "list", "--repo", repositorio, "--branch", "main", "--commit", versao.commit, "--json", "conclusion"));
  if (!rodadas.some(r => r.conclusion === "success"))
    throw new Error("Os testes do GitHub ainda não aprovaram este código na main. Envie o commit e espere a rodada terminar.");

  // Primeiro a página com o instalador; o canal só anuncia a versão depois que ela existe.
  if (JSON.parse(gh("release", "list", "--repo", repositorio, "--limit", "100", "--json", "tagName,isDraft")).some(r => r.tagName === tag && !r.isDraft)) {
    if (gh("release", "view", tag, "--repo", repositorio, "--json", "targetCommitish", "--jq", ".targetCommitish") !== versao.commit)
      throw new Error("A página " + tag + " já existe no GitHub com outro código. Aumente o número no package.json.");
  } else {
    console.log("Criando a página da versão no GitHub" + (versao.leve ? "" : " e enviando o instalador") + "…");
    await writeFile(join(pasta, "novidades.md"), novidades(versao));
    const arquivos = versao.leve ? [] : (await readdir(join(pasta, "pacote"))).map(nome => join(pasta, "pacote", nome));
    gh("release", "create", tag, "--repo", repositorio, "--target", versao.commit, "--title", "FrameAnything " + version,
      "--notes-file", join(pasta, "novidades.md"), "--latest=" + !versao.leve, ...arquivos);
  }

  console.log("Atualizando o site…");
  const git = (...args) => rodar("git", args, { cwd: site });
  git("pull", "--rebase", "--autostash", "--quiet");
  await rm(join(site, "FrameAnything"), { recursive: true, force: true });
  await cp(join(pasta, "site"), join(site, "FrameAnything"), { recursive: true, filter: de => basename(de) !== ".nojekyll" });
  git("add", "-A", "FrameAnything");
  if (git("status", "--porcelain", "--", "FrameAnything")) git("commit", "--quiet", "-m", "Publish FrameAnything " + version);
  git("push", "--quiet", "origin", "HEAD:main");

  console.log("Esperando o endereço público responder com a versão nova…");
  const esperado = readFileSync(join(pasta, "updates", sistema, "latest.json"));
  const baixar = (nome, limite) => download(new URL(sistema + "/" + nome, PAGES_FEED), limite, undefined, 120_000);
  for (const prazo = Date.now() + 15 * 60_000; !(await baixar("latest.json", HEADER_LIMIT).catch(() => null))?.equals(esperado);) {
    if (Date.now() > prazo) throw new Error("O site ainda não mostrou a versão nova. Rode --enviar de novo em alguns minutos.");
    await new Promise(resolve => setTimeout(resolve, 10_000));
  }
  const { manifest } = openPackage(await baixar(fileName(version), HEADER_LIMIT + 1 + DOWNLOAD_LIMIT),
    { key: lerCanal(oficina).key, system: sistema }, esperado);
  console.log("Versão " + version + " no ar, com a assinatura conferida no endereço público. A assinatura vale até " +
    new Date(manifest.expires).toLocaleDateString("pt-BR") + ": publique outra versão antes disso.");
}

function dentroDoProjeto(pasta) {
  const rel = relative(raiz, pasta);
  return !isAbsolute(rel) && rel.split(/[\\/]/)[0] !== "..";
}

// Sem esta cópia, trocar de computador ou reinstalar o Windows encerra o canal de atualização.
async function copiarChave(oficina, destino) {
  if (dentroDoProjeto(destino)) throw new Error("Indique o caminho completo de uma pasta fora do projeto, como a do pendrive.");
  await mkdir(destino, { recursive: true });
  for (const nome of ["release.private.pem", "channel.json"])
    await copyFile(join(oficina, "chave", nome), join(destino, nome), constants.COPYFILE_EXCL);
  rodar("clip", [], { input: await lerSenha(oficina) });
  console.log("Chave copiada para " + destino + ". A senha está na área de transferência: cole agora no seu gerenciador de senhas, longe da chave.");
}

async function principal() {
  const { values } = parseArgs({ options: { completa: { type: "boolean" }, enviar: { type: "boolean" }, "copia-da-chave": { type: "string" } } });
  if (existsSync(join(raiz, ".env.local"))) process.loadEnvFile(join(raiz, ".env.local"));
  const oficina = process.env.FRAMEANYTHING_OFICINA && resolve(process.env.FRAMEANYTHING_OFICINA);
  if (!oficina || !existsSync(join(oficina, "chave/channel.json")))
    throw new Error("Indique a oficina de publicação em FRAMEANYTHING_OFICINA, no arquivo .env.local.");
  if (dentroDoProjeto(oficina)) throw new Error("A oficina precisa ficar fora da pasta do projeto.");
  if (values["copia-da-chave"]) return copiarChave(oficina, resolve(values["copia-da-chave"]));
  return values.enviar ? enviar(oficina) : preparar(oficina, values.completa);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  principal().catch(e => { console.error("Publicação interrompida. " + e.message); process.exitCode = 1; });
