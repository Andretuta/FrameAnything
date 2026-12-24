import { randomUUID } from "node:crypto";
import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import { lstat, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { dadosValidos } from "../persistencia.js";
import { version, notes } from "./current.js";
import { compareVersions, download, exact, fileName, HEADER_LIMIT, DOWNLOAD_LIMIT, json, PAGES_FEED,
  openManifest, openPackage, readChannel, requireUpdate, target, UpdateError } from "./manifest.js";
import { stageProgram } from "./stage.js";
import { launchSwap, planSwap, removeBackup, swapHealth, swapStatus } from "./apply.js";
import { caminhos } from "./swap.js";

export const PACKAGE_LIMIT = DOWNLOAD_LIMIT + HEADER_LIMIT + 1;
const LIFETIME = 10 * 60_000;
const isOutside = (root, file) => {
  const rel = relative(root, file);
  return isAbsolute(rel) || rel.split(sep)[0] === "..";
};

function loadChannel(appDir) {
  const file = join(appDir, "update-channel.json");
  try {
    const stat = lstatSync(file);
    requireUpdate(stat.isFile() && stat.size < 4096);
    const channel = json(readFileSync(file));
    const { key, url } = readChannel(channel);
    return { channel, key, url, type: url ? "online" : "offline" };
  } catch (e) {
    return { type: e.code === "ENOENT" ? "missing" : "invalid" };
  }
}

// Never let the new version quarantine a project it cannot read during the startup probe.
export function checkMigration(appDir, dataDir) {
  if (swapStatus(appDir)?.fase !== "verificando") return;
  requireUpdate(dadosValidos(json(readFileSync(join(dataDir, "estudio.json")))), "backup");
}

async function snapshot({ appDir, dataDir, save }) {
  try {
    const base = await realpath(dataDir);
    requireUpdate(isOutside(appDir, base) && isOutside(base, appDir));
    const source = join(base, "estudio.json");
    requireUpdate(save() === true && (await lstat(source)).isFile());
    const bytes = await readFile(source);
    requireUpdate(dadosValidos(json(bytes)));
    const backups = join(base, "backups");
    await mkdir(backups, { recursive: true, mode: 0o700 });
    requireUpdate((await lstat(backups)).isDirectory() && await realpath(backups) === backups);
    const file = join(backups, "before-update-" + version + "-" + Date.now() + "-" + randomUUID() + ".json");
    await writeFile(file, bytes, { flag: "wx", mode: 0o600, flush: true });
    requireUpdate((await readFile(file)).equals(bytes));
  } catch { throw new UpdateError("backup"); }
}

// Only the version leaving app/ is kept, since each copy takes over 1 GB. The one before it
// goes now, and only if the update that produced it is known to have finished well.
async function dropOlder(appDir) {
  const { backupDir } = caminhos(appDir, process.platform);
  if (!existsSync(backupDir)) return;
  const state = swapStatus(appDir);
  requireUpdate(state?.fase === "concluido" && !state.ativo && state.para === version &&
    compareVersions(state.de, version) < 0 &&
    (await lstat(backupDir)).isDirectory() && await realpath(backupDir) === backupDir, "previous");
  // A removal that stopped halfway may already have taken package.json with it.
  const pkg = join(backupDir, "package.json");
  requireUpdate(!existsSync(pkg) || json(await readFile(pkg)).version === state.de, "previous");
  await removeBackup(appDir);
}

export function createUpdater({
  appDir = resolve(import.meta.dirname, "../.."), dataDir, portable, busy, save, launch = launchSwap,
  platform = process.platform, arch = process.arch, fetcher, clock = Date.now,
}) {
  // A source checkout, even one called "app", is never an install target.
  const kind = typeof portable !== "boolean" ? "source" : portable ? "portable" :
    platform === "linux" ? "managed" : "installed";
  if (kind !== "source") appDir = realpathSync.native(appDir);
  const trusted = loadChannel(appDir);
  const options = () => ({ key: trusted.key, system: target(platform, arch), now: clock() });
  const root = () => new URL(options().system + "/", trusted.url);
  let operation = null, pending = null, handoff = null;
  function status() {
    const state = kind === "source" ? null : swapStatus(appDir);
    // If this server never exited, the helper can time out without touching app/.
    // Only that exact terminal record can release the write lock in the old process.
    if (operation === "restarting" && state?.id === handoff && state.fase === "abortado" &&
        !state.ativo && state.versaoAtual === version && state.de === version) {
      handoff = null;
      operation = null;
    }
    return state;
  }
  function locked() {
    if (operation === "restarting") status();
    return operation === "install" || operation === "restarting";
  }
  function info() {
    const state = status();
    return { version, notes, kind, channel: trusted.type, working: ["install", "restarting"].includes(operation) || !!state?.ativo,
      last: state && { result: state.interrompido ? "interrupted" : state.fase, backup: state.backup } };
  }
  function health() {
    if (kind === "source") return { ok: true, version, swap: null };
    const state = swapHealth(appDir);
    return { ...state, ok: state.version === version && existsSync(join(appDir, "dist", "index.html")) };
  }
  async function exclusive(action, fn) {
    requireUpdate(!status()?.ativo && !operation, "busy");
    operation = action;
    try { return await fn(); }
    finally { if (operation !== "restarting") operation = null; }
  }
  function check(bytes) {
    return exclusive("check", async () => {
      pending = null;
      // Without an embedded key, expose only a strictly validated version number.
      // This path cannot acquire trust, offer a ticket or select any download URL.
      if (!bytes && trusted.type === "missing") {
        const summary = json(await download(new URL("version.json", PAGES_FEED), 512, fetcher));
        requireUpdate(exact(summary, ["product", "version"]) && summary.product === "FrameAnything", "invalid");
        return compareVersions(summary.version, version) > 0 ?
          { status: "published", version: summary.version } : { status: "current" };
      }
      requireUpdate(trusted.key, trusted.type === "missing" ? "missing" : "channel");
      let header, manifest;
      if (bytes) {
        requireUpdate(Buffer.isBuffer(bytes) && bytes.length <= PACKAGE_LIMIT, "limit");
        ({ header, manifest } = openPackage(bytes, options()));
      } else {
        requireUpdate(trusted.url, "offline");
        header = await download(new URL("latest.json", root()), HEADER_LIMIT, fetcher);
        manifest = openManifest(header, options());
      }
      const relation = compareVersions(manifest.version, version);
      requireUpdate(relation >= 0, "older");
      if (!relation) return { status: "current" };
      const release = { version: manifest.version, notes: manifest.notes, published: manifest.published,
        bytes: manifest.bytes + header.length + 1 };
      if (kind === "source" || kind === "managed" || compareVersions(version, manifest.base) < 0)
        return { status: "installer", release };
      const ticket = randomUUID();
      pending = { ticket, header, bytes, until: clock() + LIFETIME };
      return { status: "available", release, ticket };
    });
  }
  function install(ticket) {
    return exclusive("install", async () => {
      requireUpdate(kind === "portable" || kind === "installed", "installer");
      const request = pending;
      requireUpdate(request && request.ticket === ticket && request.until > clock(), "ticket");
      requireUpdate(!busy(), "busy");
      pending = null;
      const signed = openManifest(request.header, options());
      requireUpdate(compareVersions(signed.version, version) > 0 && compareVersions(version, signed.base) >= 0, "installer");
      const bytes = request.bytes ?? await download(new URL(fileName(signed.version), root()), PACKAGE_LIMIT, fetcher, 120_000);
      const { manifest, payload } = openPackage(bytes, options(), request.header);
      const stagedDir = join(dirname(appDir), "app.new-" + randomUUID());
      await stageProgram({ appDir, stagedDir, payload, manifest, channel: trusted.channel });
      try {
        requireUpdate(!busy(), "busy");
        await snapshot({ appDir, dataDir, save });
        await dropOlder(appDir);
        const plan = planSwap({ appDir, stagedDir, platform, portable });
        requireUpdate(plan.from === version && plan.to === manifest.version, "changed");
        requireUpdate(!busy(), "busy");
        await launch(plan);
        handoff = plan.id;
        operation = "restarting";
        return { status: "restarting", version: manifest.version, swap: plan.id };
      } catch (e) {
        // This name is private and freshly created by stageProgram, never a request parameter.
        await rm(stagedDir, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
        throw e;
      }
    });
  }
  return { info, health, check, install, locked };
}
