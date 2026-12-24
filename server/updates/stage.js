import { createHash } from "node:crypto";
import { constants, createReadStream } from "node:fs";
import { copyFile, lstat, mkdir, readFile, readdir, realpath, rm, statfs, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { gzip, gunzip } from "node:zlib";
import { DOWNLOAD_LIMIT, exact, json, requireUpdate, sha, UpdateError } from "./manifest.js";

const inflate = promisify(gunzip);
const compress = promisify(gzip);
const MAX_RAW = 64 * 1024 * 1024;
const MAX_FILES = 2400;
const fixed = new Set(["runtime", "node_modules", "motion_pacotes", "recursos", "licencas", "motores", "beta_cortes.json", "marca.svg"]);
const fixedPaths = new Set(["motores/palito-historia/motor/vendor/LICENSE-three.txt"]);
const program = new Set(["server", "shared", "interface", "dist", "pandora", "LICENSE.md", "LICENCAS.md",
  "VERSAO.txt", "NOVIDADES.md", "package.json", "verificar.mjs", "server.js"]);
const programFiles = new Set([
  "server/estilosExternos.json",
  "server/motores/preparar.py",
  "server/motores/opcionais.json",
  "server/motores/hyperframes.lock.json",
]);
const required = ["package.json", "server.js", "server/api.js", "server/updates/manifest.js",
  "server/updates/current.js", "dist/index.html", "dist/quadro.html"];

// A release carries code and browser assets only. Runtimes and media packs are fingerprinted
// separately and copied locally. No archive can write to Dados, accounts or a launcher.
// The version already installed checks the next one with this rule, so it looks at where a file
// lands, not at its type: a later release may bring a new kind of data file. A new top-level name
// still needs the complete installer (npm run publicar -- --completa).
function checkPath(name) {
  requireUpdate(typeof name === "string" && name.length <= 205 && program.has(name.split("/")[0]) &&
    name.split("/").every(segment => /^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(segment) &&
      !segment.endsWith(".") && !/^(?:aux|nul|prn|clock\$|con|com\d|lpt\d)(?:\.|$)/i.test(segment)) &&
    !/(?:^|\/)(?:__pycache__|node_modules|credenciais|dados|perfis|projetos)(?:\/|$)|\.(?:test\.js|exe|dll|com|bat|cmd|ps1|msi|scr|pyc|pyo|pem|key|pfx|p12)$/i.test(name), "structure");
}
// Packing is stricter: only the files a release is known to carry, so a stray one never ships.
function checkName(name) {
  checkPath(name);
  requireUpdate(!name.includes("/") || programFiles.has(name) ||
    /^(?:(?:server|shared|interface\/src)\/[\w./-]+\.(?:js|md)|(?:server\/motores\/cinetic|pandora)\/[\w./-]+\.py|dist\/(?:index\.html|quadro\.html|assets\/[\w.-]+\.(?:js|css|woff2?|ttf|svg|png|webp)))$/.test(name), "structure");
}

async function regular(file, directory = false) {
  const stat = await lstat(file);
  requireUpdate(directory ? stat.isDirectory() : stat.isFile(), "structure");
  return stat;
}
export async function readSmall(path, max) {
  requireUpdate((await regular(path)).size <= max, "limit");
  return readFile(path);
}
async function layout(dir) {
  requireUpdate(basename(dir) === "app" && await realpath(dir) === resolve(dir), "structure");
  await regular(dir, true);
  const entries = await readdir(dir);
  requireUpdate(entries.every(n => n === "update-channel.json" || fixed.has(n) || program.has(n)) &&
    ["runtime", "node_modules", "package.json", "server.js", "dist"].every(n => entries.includes(n)), "structure");
}
async function* tree(dir, root) {
  const entries = await readdir(dir);
  for (const name of entries.sort()) {
    if (root && !root.has(name)) continue;
    const file = join(dir, name);
    const stat = await lstat(file);
    if (stat.isDirectory()) {
      for await (const entry of tree(file)) yield { ...entry, name: name + "/" + entry.name };
    } else {
      requireUpdate(stat.isFile(), "structure");
      yield { name, bytes: stat.size, file };
    }
  }
}
async function writeExclusive(base, name, bytes) {
  const path = join(base, name);
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, bytes, { flag: "wx", mode: 0o600, flush: true });
}
async function fixedFiles(dir, destination) {
  const hash = createHash("sha256");
  let copied = 0;
  for await (const { name, file, bytes } of tree(dir, fixed)) {
    if (name.startsWith("motores/")) requireUpdate(fixedPaths.has(name), "structure");
    const target = destination ? join(destination, name) : file;
    if (destination) {
      await mkdir(dirname(target), { recursive: true, mode: 0o700 });
      await copyFile(file, target, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE);
    }
    hash.update(JSON.stringify([name, bytes]) + "\n");
    for await (const chunk of createReadStream(target)) hash.update(chunk);
    copied += bytes;
  }
  return { digest: hash.digest("hex"), bytes: copied };
}
function checkProgram(files, version) {
  requireUpdate(Array.isArray(files) && files.length <= MAX_FILES, "structure");
  const names = new Set();
  let pkg;
  for (const entry of files) {
    requireUpdate(exact(entry, ["name", "data"]), "structure");
    const { name, data } = entry;
    checkPath(name);
    requireUpdate(!names.has(name.toLowerCase()) && typeof data === "string" &&
      Buffer.from(data, "base64").toString("base64") === data, "structure");
    names.add(name.toLowerCase());
    if (name === "package.json") pkg = json(Buffer.from(data, "base64"));
  }
  requireUpdate(required.every(name => files.some(f => f.name === name)) &&
    ["frameanything", "adstudio-local"].includes(pkg?.name) && pkg.type === "module" && pkg.version === version, "structure");
}

// Called by the release tool on a new packaging stage, never on the operator’s source checkout.
export async function packProgram(dir, version) {
  await layout(dir);
  const files = [];
  let size = 0;
  for await (const { file, name, bytes } of tree(dir, program)) {
    checkName(name);
    size += bytes;
    requireUpdate(size < MAX_RAW && files.length < MAX_FILES, "limit");
    files.push({ name, data: (await readFile(file)).toString("base64") });
  }
  checkProgram(files, version);
  const text = JSON.stringify(files);
  requireUpdate(text.length <= MAX_RAW, "limit");
  const payload = await compress(text, { level: 9 });
  requireUpdate(payload.length <= DOWNLOAD_LIMIT, "limit");
  return { payload, runtime: (await fixedFiles(dir)).digest };
}

export async function unpackProgram({ payload, manifest }) {
  requireUpdate(payload.length === manifest.bytes && sha(payload) === manifest.sha256, "integrity");
  let contents;
  try { contents = await inflate(payload, { maxOutputLength: MAX_RAW }); }
  catch { throw new UpdateError("structure"); }
  const files = json(contents);
  checkProgram(files, manifest.version);
  return files;
}

export async function stageProgram({ appDir, stagedDir, payload, manifest, channel }) {
  await layout(appDir);
  requireUpdate(resolve(stagedDir) === stagedDir && dirname(stagedDir) === dirname(appDir) &&
    stagedDir !== appDir && !/^dados$/i.test(basename(stagedDir)), "structure");
  const files = await unpackProgram({ payload, manifest });
  const { bavail, bsize } = await statfs(dirname(appDir));
  let needed = MAX_RAW + 32 * 1024 * 1024;
  for await (const entry of tree(appDir, fixed)) needed += entry.bytes + 4096;
  requireUpdate(bavail * bsize >= needed, "disk");
  await mkdir(stagedDir, { mode: 0o700 });
  try {
    const current = await fixedFiles(appDir, stagedDir);
    requireUpdate(current.digest === manifest.runtime, "runtime");
    for (const entry of files) await writeExclusive(stagedDir, entry.name, Buffer.from(entry.data, "base64"));
    await writeExclusive(stagedDir, "update-channel.json", JSON.stringify(channel));
  } catch (e) {
    // Only the fresh, private sibling created above belongs to this invocation.
    await rm(stagedDir, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
    throw e;
  }
}
