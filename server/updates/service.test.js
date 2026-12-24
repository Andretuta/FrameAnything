import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPairSync, sign, createPrivateKey } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import express from "express";
import { apiTeste, pastaTemporaria, servir } from "../apoioTeste.js";
import { criarAdsStore } from "../adsStore.js";
import { createPackage, initKeys } from "../../scripts/distribuicao/release.mjs";
import { buildPages } from "../../scripts/distribuicao/pages.mjs";
import { support } from "../../scripts/distribuicao/site/content.mjs";
import { notes, version } from "./current.js";
import { compareVersions, download, fileName, json, openManifest, openPackage, readChannel,
  PAGES_FEED, sha, target } from "./manifest.js";
import { packProgram, unpackProgram } from "./stage.js";
import { checkMigration, createUpdater } from "./service.js";
import { mountUpdates } from "./routes.js";

const system = target();
const win = process.platform === "win32";
const next = (n = 1) => [Number(version.split(".")[0]) + n, 0, 0].join(".");
const releaseVersion = next();
const feed = "https://releases.example.org/studio/";
const keyConfig = (key, url = feed) => ({
  publicKey: key.export({ format: "der", type: "spki" }).toString("base64url"), url,
});
function put(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, typeof content === "string" ? content : JSON.stringify(content));
}
function tree(dir, v, channel) {
  for (const file of ["server.js", "server/api.js", "server/updates/manifest.js", "server/updates/current.js",
    "dist/index.html", "dist/quadro.html", "dist/assets/bundle.js", "interface/src/studio/engine.js"])
    put(join(dir, file), "// " + file + " " + v);
  put(join(dir, "package.json"), { name: "frameanything", version: v, type: "module" });
  put(join(dir, "update-channel.json"), channel);
  put(join(dir, "node_modules/lib/index.js"), "fixed");
  const node = join(dir, "runtime/bin", win ? "node.exe" : "node");
  put(node, "portable runtime");
  chmodSync(node, 0o755);
}
async function fixture(t, extra = {}) {
  const root = realpathSync.native(pastaTemporaria(t));
  const appDir = join(root, "app"), dataDir = join(root, "Dados");
  const original = { formato: 1, ads: criarAdsStore().exportar() };
  original.ads.campaign.nome = "Café • sessão 01";
  put(join(dataDir, "estudio.json"), original);
  put(join(dataDir, "video.mp4"), "preserve");
  const launcher = join(root, win ? "AdStudio.exe" : "AdStudio");
  put(launcher, "test only");
  chmodSync(launcher, 0o755);
  const keys = generateKeyPairSync("ed25519");
  const channel = keyConfig(keys.publicKey, extra.offline ? null : extra.url ?? feed);
  tree(appDir, version, channel);
  const app = join(root, "build", "app");
  tree(app, releaseVersion, channel);
  const pkg = await createPackage({ app, system, base: version, releaseVersion, changes: notes, privateKey: keys.privateKey });
  const calls = [], launches = [];
  const args = { appDir, dataDir, portable: true, busy: () => false, save: () => true,
    launch: async plan => { launches.push(plan); },
    fetcher: async (url, opts) => {
      calls.push(url.href);
      assert.equal(opts.redirect, "error");
      assert.equal(opts.credentials, "omit");
      if (url.href === channel.url + system + "/latest.json") return new Response(pkg.header);
      assert.equal(url.href, channel.url + system + "/" + fileName(releaseVersion));
      return new Response(pkg.bytes);
    } };
  const options = { ...readChannel(channel), system };
  const manifest = openManifest(pkg.header, options);
  function signed(changes) {
    const bytes = Buffer.from(JSON.stringify({ ...manifest, ...changes }));
    return Buffer.from(JSON.stringify({ data: bytes.toString("base64url"),
      signature: sign(null, bytes, keys.privateKey).toString("base64url") }));
  }
  return { ...pkg, ...args, args, root, app, channel, options, original, launches, calls, manifest, signed };
}

test("Pages serves only an informational version to builds without a trust anchor", async t => {
  const f = await fixture(t);
  let data = { product: "FrameAnything", version: releaseVersion };
  const calls = [];
  const updater = createUpdater({ ...f.args, appDir: f.root, fetcher: async (url, opts) => {
    calls.push(url.href);
    assert.equal(opts.credentials, "omit");
    assert.equal(opts.redirect, "error");
    assert.equal(opts.cache, "no-store");
    return data instanceof Response ? data : Response.json(data);
  } });
  assert.deepEqual(await updater.check(), { status: "published", version: releaseVersion });
  await assert.rejects(updater.install("made-up"), { code: "ticket" });
  data.version = version;
  assert.deepEqual(await updater.check(), { status: "current" });
  for (const untrusted of [{ url: feed }, { ticket: "no" }, { publicKey: f.channel.publicKey },
    { version: "2.0" }, { product: "different" }]) {
    data = { product: "FrameAnything", version: releaseVersion, ...untrusted };
    await assert.rejects(updater.check(), { code: "invalid" });
  }
  for (const [status, code] of [[404, "unpublished"], [302, "network"], [403, "network"], [500, "network"]]) {
    data = new Response(null, { status });
    await assert.rejects(updater.check(), { code });
  }
  data = new Response("x".repeat(513));
  await assert.rejects(updater.check(), { code: "limit" });
  assert.deepEqual([...new Set(calls)], [PAGES_FEED + "version.json"]);
  assert.equal(f.launches.length, 0);
});

test("Pages checks signed notes first and only fetches the selected package after confirmation", async t => {
  const f = await fixture(t, { url: PAGES_FEED });
  const updater = createUpdater(f.args);
  const data = await updater.check();
  const root = PAGES_FEED + system + "/";
  assert.deepEqual(f.calls, [root + "latest.json"]);
  assert.deepEqual(data.release.notes, notes);
  assert.equal(f.launches.length, 0);
  await updater.install(data.ticket);
  assert.deepEqual(f.calls, [root + "latest.json", root + fileName(releaseVersion)]);
  assert.equal(f.launches.length, 1);
  const missing = createUpdater({ ...f.args, fetcher: async () => new Response(null, { status: 404 }) });
  await assert.rejects(missing.check(), { code: "unpublished" });
});

test("Pages builder isolates the bilingual site and refuses to publish mismatched or edited files", async t => {
  const f = await fixture(t);
  const site = join(f.root, "site"), input = join(f.root, "updates");
  const channel = join(f.app, "update-channel.json");
  const keys = generateKeyPairSync("ed25519");
  put(channel, keyConfig(keys.publicKey, PAGES_FEED));
  put(join(f.app, "package.json"), { name: "frameanything", type: "module", version });
  const pair = await createPackage({ app: f.app, system, base: "1.0.5", releaseVersion: version,
    changes: notes, privateKey: keys.privateKey });
  const dir = join(input, system);
  put(join(input, "credentials.txt"), "not public");
  put(join(dir, "release.private.pem"), "not public");
  const latest = join(dir, "latest.json"), file = join(dir, fileName(version));
  writeFileSync(latest, pair.header);
  writeFileSync(file, pair.bytes);
  await buildPages(site, input, channel);
  const files = dir => readdirSync(dir).sort();
  assert.deepEqual(files(site), [".nojekyll", "assets", "index.html", "mark.svg", "pt-BR", "styles", "updates"]);
  assert.deepEqual(files(join(site, "pt-BR")), ["estilos", "index.html"]);
  for (const gallery of ["styles", "pt-BR/estilos"]) assert.deepEqual(files(join(site, gallery)), ["index.html"]);
  const assets = join(site, "assets");
  assert.deepEqual(files(assets), [
    "Apfel-Grotezk.txt", "ApfelGrotezk-Mittel.woff2", "PlusJakartaSans-wght.ttf", "OFL-PlusJakartaSans.txt",
    "orbit.webp", "FrameAnything.mp4", "FrameAnything.en.vtt", "FrameAnything.pt-BR.vtt",
    "foilrush.webp", "FOILRUSH.mp4", "FOILRUSH.en.vtt", "FOILRUSH.pt-BR.vtt",
    "iris.webp", "iris-9x16.webp", "FrameAnything-IRIS.mp4", "FrameAnything-IRIS-9x16.mp4",
    "FrameAnything-IRIS.en.vtt", "FrameAnything-IRIS.pt-BR.vtt",
    "anton-latin-400-normal.woff2", "anton.txt", "share.jpg",
    "site.js", "player.js", "gallery.js", "site.css", "orbit-4x5.webp", "orbit-9x16.webp",
    "brief.webp", "styles.webp", "chat.webp", "motion.webp", "sound.webp", "compare.webp", "export.webp", "results.webp",
    "engines", "screens", "styles",
  ].sort());
  const same = (file, source) =>
    assert.equal(sha(readFileSync(join(assets, file))), sha(readFileSync(new URL("../../" + source, import.meta.url))), file);
  for (const file of ["FrameAnything.mp4", "FrameAnything.en.vtt", "FrameAnything.pt-BR.vtt",
    "FOILRUSH.mp4", "FOILRUSH.en.vtt", "FOILRUSH.pt-BR.vtt"]) same(file, "showcase/" + file);
  for (const file of ["FrameAnything-IRIS.mp4", "FrameAnything-IRIS-9x16.mp4", "FrameAnything-IRIS.en.vtt",
    "FrameAnything-IRIS.pt-BR.vtt"]) same(file, "showcase/iris/" + file);
  assert.deepEqual(files(join(assets, "engines")), ["cinetic", "hyperframes", "raea"].flatMap(name => [name + ".mp4", name + ".webp"]));
  assert.deepEqual(files(join(assets, "screens")), ["en", "pt-BR"].flatMap(lang =>
    ["campaigns", "chat", "editor", "exports", "references", "rules", "settings", "styles", "voices"].flatMap(name =>
      [lang + "-" + name + "-phone.webp", lang + "-" + name + ".webp"])).sort());
  // Every preview the studio ships, and nothing else from the folders of the packs.
  const previews = ["_externos", "_vitrine"].flatMap(folder => files(new URL("../../motion_pacotes/" + folder, import.meta.url)))
    .filter(name => /\.(?:mp4|webp)$/.test(name));
  assert.equal(files(join(assets, "styles")).length, previews.length);
  same("styles/arte-greek.mp4", "motion_pacotes/_externos/arte.greek.mp4");
  assert.deepEqual(files(join(site, "updates")), [system, "version.json"].sort());
  assert.deepEqual(files(join(site, "updates", system)), [fileName(version), "latest.json"].sort());
  assert.deepEqual(json(readFileSync(join(site, "updates/version.json"))), { product: "FrameAnything", version });
  for (const [lang, path] of [["en", "index.html"], ["pt-BR", "pt-BR/index.html"]]) {
    const html = readFileSync(join(site, path), "utf8");
    assert.ok(html.includes('<html lang="' + lang + '">'));
    const home = "https://andretuta.github.io/FrameAnything/";
    const url = home + (lang === "en" ? "" : "pt-BR/");
    assert.ok(html.includes('<link rel="canonical" href="' + url + '">'));
    assert.ok(html.includes('<meta property="og:url" content="' + url + '">'));
    assert.ok(html.includes('<meta property="og:image" content="' + home + 'assets/share.jpg">'));
    assert.ok(html.includes('<meta property="og:locale" content="' + (lang === "en" ? "en_US" : "pt_BR") + '">'));
    // Header and footer open the public repository; the download buttons open its latest release.
    const githubLinks = [...html.matchAll(/href="(https:\/\/github\.com\/[^"]+)"/g)].map(match => match[1]);
    const repository = "https://github.com/Andretuta/FrameAnything";
    const latestRelease = repository + "/releases/latest";
    assert.deepEqual(githubLinks, [repository, latestRelease, latestRelease, latestRelease, repository]);
    assert.equal(html.split('href="https://apoia.se/frameanything"').length, 3);
    assert.ok(html.includes('<section id="support"'));
    for (const note of notes[lang]) assert.ok(html.includes(note));
    const prefix = lang === "en" ? "./" : "../";
    const resource = name => prefix + "assets/" + name + "?v=" + sha(readFileSync(join(assets, name))).slice(0, 12);
    const scripts = name => ["site.js", name].map(file => '<script src="' + resource(file) + '" defer></script>');
    const closed = (html, names) => {
      for (const script of names) {
        assert.ok(html.includes(script));
        html = html.replace(script, "");
      }
      assert.doesNotMatch(html, /<script|\son\w+\s*=|\sstyle=|unsafe-inline|\{\{|not public|pandora/i);
    };
    assert.ok(html.includes('href="' + resource("site.css") + '"'));
    closed(html, scripts("player.js"));
    assert.ok(html.includes("default-src 'none'") && html.includes("script-src 'self'"));
    assert.ok(html.includes('src="' + resource("FrameAnything.mp4") + '"'));
    assert.ok(html.includes('src="' + resource("FOILRUSH.mp4") + '"'));
    assert.ok(html.includes('src="' + resource("FrameAnything-IRIS.mp4") + '"'));
    assert.ok(html.includes('src="' + resource("FrameAnything-IRIS-9x16.mp4") + '"'));
    assert.ok(html.includes('poster="' + prefix + 'assets/foilrush.webp"'));
    assert.ok(html.includes('href="#use-cases"') && html.includes('id="foilrush"'));
    assert.deepEqual([...html.matchAll(/data-cut="([\d.]+)"/g)].map(match => Number(match[1])), [0, 6, 9.5]);
    assert.ok(html.includes('poster="' + prefix + 'assets/orbit.webp"'));
    assert.ok(html.includes('<track kind="captions" srclang="' + lang + '"'));
    assert.ok(html.includes('<section id="notes"') && html.includes("v" + version));
    assert.ok(html.includes(system === target("linux", "x64") ? "Linux x64" : "Windows x64"));
    assert.deepEqual([...html.matchAll(/data-start="(\d+)"/g)].map(match => Number(match[1])),
      [0, 12, 18, 25, 30, 34, 39, 44]);
    const served = (html, path, prefix) => {
      for (const [, url] of html.matchAll(/(?:src|poster|srcset)="([^"]*)"/g)) {
        assert.ok(url.startsWith(prefix) && existsSync(join(dirname(join(site, path)), url.split("?")[0])), url);
      }
    };
    served(html, path, prefix);
    // The full gallery has its own page. Each style has a name, a still, a video, its author and a ready request.
    const folder = lang === "en" ? "styles/" : "pt-BR/estilos/", up = lang === "en" ? "../" : "../../";
    const gallery = readFileSync(join(site, folder, "index.html"), "utf8");
    assert.ok(gallery.includes('<html lang="' + lang + '">') && gallery.includes('<link rel="canonical" href="' + home + folder + '">'));
    for (const [code, place] of [["en", "styles/"], ["pt-BR", "pt-BR/estilos/"], ["x-default", "styles/"]])
      assert.ok(gallery.includes('hreflang="' + code + '" href="' + home + place + '"'));
    closed(gallery, scripts("gallery.js").map(script => script.replace(prefix, up)));
    served(gallery, folder + "index.html", up);
    const cards = [...gallery.matchAll(/<li id="([\w-]+)"[^>]* data-request="([^"]+)"><a href="([^"]+)"><img [^>]+><b>([^<]+)<\/b><\/a><p>[^<]+<\/p><small><a href="https:\/\/github\.com\/[^"]+">/g)];
    assert.equal(cards.length * 2, previews.length);
    for (const [, key, request, url, name] of cards) {
      assert.equal(url, up + "assets/styles/" + key + ".mp4");
      // The card separates the words of a name such as IsoFloor. The request keeps the one the studio knows.
      assert.ok(request.replaceAll(" ", "").includes(name.replaceAll(" ", "")), key);
    }
    assert.ok(html.includes(">" + (lang === "en" ? "See the " : "Ver os ") + cards.length + (lang === "en" ? " styles<" : " estilos<")));
  }
  const result = openPackage(readFileSync(join(site, "updates", system, fileName(version))),
    { system, key: keys.publicKey }, readFileSync(join(site, "updates", system, "latest.json")));
  assert.equal(result.manifest.version, version);
  await assert.rejects(buildPages(site), { code: "EEXIST" });
  // Without support links, nothing about support appears.
  const blank = join(f.root, "no-packages"), links = support.splice(0);
  await buildPages(blank).finally(() => support.push(...links));
  for (const path of ["index.html", "pt-BR/index.html", "styles/index.html", "pt-BR/estilos/index.html"])
    assert.doesNotMatch(readFileSync(join(blank, path), "utf8"), /id="support"|apoia\.se/);
  assert.deepEqual(files(join(blank, "updates")), ["version.json"]);
  assert.match(readFileSync(join(blank, "index.html"), "utf8"), /No packages published/);
  assert.match(readFileSync(join(blank, "pt-BR/index.html"), "utf8"), /Sem pacotes publicados/);
  const bad = join(f.root, "invalid");
  await assert.rejects(buildPages(bad, input, join(f.appDir, "update-channel.json")), { code: "channel" });
  writeFileSync(latest, f.header);
  await assert.rejects(buildPages(bad, input, channel), { code: "changed" });
  writeFileSync(latest, pair.header);
  pair.bytes[pair.bytes.length - 1] ^= 1;
  writeFileSync(file, pair.bytes);
  await assert.rejects(buildPages(bad, input, channel), { code: "integrity" });
  assert.ok(!existsSync(bad));
});

test("release keys stay encrypted and a private key is never accepted as channel metadata", async t => {
  const dir = join(pastaTemporaria(t), "keys");
  await assert.rejects(initKeys(dir, null, "too short"), { code: "passphrase" });
  const password = "test only synthetic phrase";
  const config = await initKeys(dir, null, password);
  const key = readFileSync(join(dir, "release.private.pem"));
  assert.match(key.toString(), /ENCRYPTED PRIVATE KEY/);
  assert.equal(createPrivateKey({ key, passphrase: password }).asymmetricKeyType, "ed25519");
  assert.equal(readChannel(config).url, null);
  assert.throws(() => readChannel({ ...config, passphrase: "anything" }));
  for (const url of ["https://domain", "http://insecure.test/", "https://user@host/", "file:///root/", feed + "?token=invalid"])
    assert.throws(() => readChannel({ ...config, url }), { code: "channel" });
  await assert.rejects(initKeys(dir, feed, password), { code: "EEXIST" });
  assert.deepEqual(readFileSync(join(dir, "release.private.pem")), key);
});

test("only strict numeric releases, supported targets and verified bilingual notes are accepted", async t => {
  assert.equal(compareVersions("1.10.0", "1.9.9"), 1);
  for (const v of ["1.2", "01.2.3", "0.1.2-beta", "v1.1.0", "../2.0.1"]) assert.throws(() => compareVersions(v, version));
  assert.throws(() => target("linux", "arm64"));
  const f = await fixture(t);
  const open = header => openManifest(header, f.options);
  assert.deepEqual(open(f.header).notes, notes);
  for (const data of [{ url: feed }, { schema: 2 }, { product: "Other" }, { published: Date.now() + 3600_000 },
    { base: next(2) }, { expires: Date.now() - 5 }, { notes: { en: ["Incomplete"] } },
    { notes: { ...notes, en: ["line\nbreak"] } }, { bytes: -1 }, { target: "other" }])
    assert.throws(() => open(f.signed(data)));
  const untrusted = generateKeyPairSync("ed25519").publicKey;
  assert.throws(() => openManifest(f.header, { ...f.options, key: untrusted }), { code: "signature" });
  const edited = json(f.header);
  edited.data = Buffer.from(JSON.stringify({ ...f.manifest, notes: { ...notes, en: ["Modified"] } })).toString("base64url");
  assert.throws(() => open(Buffer.from(JSON.stringify(edited))), { code: "signature" });
  assert.throws(() => openPackage(f.bytes.subarray(0, -1), f.options), { code: "integrity" });
  assert.throws(() => openPackage(f.bytes, f.options, f.signed({ version: next(3) })), { code: "changed" });
});

test("a release that needs the full installer says so before any package download", async t => {
  const f = await fixture(t);
  const calls = [];
  const up = createUpdater({ ...f.args, fetcher: async url => {
    calls.push(url.href);
    return new Response(f.signed({ base: releaseVersion }));
  } });
  const data = await up.check();
  assert.equal(data.status, "installer");
  assert.deepEqual(data.release.notes, notes);
  assert.deepEqual(calls, [f.channel.url + system + "/latest.json"]);
});

test("package extraction cannot address a parent, a user file, device or a duplicate", async t => {
  const f = await fixture(t);
  for (const name of ["../Dados/estudio.json", "Dados/1.txt", "/server.js", "dist/assets/../x.js",
    "dist/assets/CON.js", "server/C:\\bad.js", "server/%2e%2e.js", "server/.env", "server/node_modules/x.js",
    "runtime/bin/node.exe", "server/ok.test.js", "server/test.js:alt", "server/keys.pem", "server/API.js"]) {
    const original = openPackage(f.bytes, f.options);
    const files = await unpackProgram(original);
    files.push({ name, data: "WA==" });
    const payload = gzipSync(JSON.stringify(files));
    await assert.rejects(unpackProgram({ payload, manifest: { ...f.manifest, bytes: payload.length, sha256: sha(payload) } }),
      { code: "structure" }, name);
  }
  put(join(f.app, "Dados/untouched"), "private");
  await assert.rejects(packProgram(f.app, releaseVersion), { code: "structure" });
});

test("HTTPS reads stop on server errors, overlong streams and redirects", async () => {
  for (const status of [301, 404, 503])
    await assert.rejects(download(feed, 32, async () => new Response(null, { status })), { code: "network" });
  await assert.rejects(download(feed, 2, async () => new Response("abc")), { code: "limit" });
  await assert.rejects(download(feed, 5, async () => new Response("ok", { headers: { "content-length": "6" } })), { code: "limit" });
});

for (const offline of [false, true]) test((offline ? "Offline file" : "Online update") + " preserves the project, media and key", async t => {
  const f = await fixture(t, { offline });
  const up = createUpdater(f.args);
  if (offline) await assert.rejects(up.check(), { code: "offline" });
  const data = await up.check(offline ? f.bytes : undefined);
  assert.equal(data.status, "available");
  assert.equal(data.release.version, releaseVersion);
  assert.equal(f.launches.length, 0);
  await assert.rejects(up.install("other"), { code: "ticket" });
  const result = await up.install(data.ticket);
  assert.equal(result.status, "restarting");
  assert.ok(up.locked());
  await assert.rejects(up.install(data.ticket), { code: "busy" });
  assert.equal(f.calls.length, offline ? 0 : 2);
  assert.equal(f.launches.length, 1);
  const plan = f.launches[0];
  assert.equal(plan.id, result.swap);
  assert.equal(plan.to, releaseVersion);
  const read = (dir, file) => readFileSync(join(dir, file), "utf8");
  assert.equal(read(plan.stagedDir, "server.js"), read(f.app, "server.js"));
  assert.notEqual(read(plan.stagedDir, "server.js"), read(f.appDir, "server.js"));
  assert.equal(read(plan.stagedDir, "node_modules/lib/index.js"), "fixed");
  assert.deepEqual(JSON.parse(read(plan.stagedDir, "update-channel.json")), f.channel);
  const backups = join(f.dataDir, "backups");
  const files = readdirSync(backups);
  assert.equal(files.length, 1);
  assert.equal(read(backups, files[0]), JSON.stringify(f.original));
  assert.equal(read(f.dataDir, "estudio.json"), JSON.stringify(f.original));
  assert.equal(read(f.dataDir, "video.mp4"), "preserve");
  assert.ok(!existsSync(join(plan.stagedDir, "Dados")));
});

test("a cancelled handoff frees the previous server only after its own helper aborts", async t => {
  const f = await fixture(t);
  const up = createUpdater(f.args);
  const { ticket } = await up.check();
  const { swap } = await up.install(ticket);
  const state = join(f.root, "app.troca/estado.json");
  assert.equal(up.locked(), true);
  const aborted = { v: 1, id: swap, de: version, para: releaseVersion, fase: "abortado" };
  for (const other of [{ id: "another" }, { de: releaseVersion }, { fase: "aguardando" }, { fase: "falhou" }]) {
    put(state, { ...aborted, ...other });
    assert.equal(up.locked(), true);
  }
  put(state, aborted);
  assert.equal(up.locked(), false);
  assert.equal(up.info().working, false);
  assert.equal(up.info().last.result, "abortado");
  await assert.rejects(up.install(ticket), { code: "ticket" });
  assert.equal((await up.check()).status, "available");
});

test("busy operation, stale tickets and changed package block app replacement", async t => {
  const f = await fixture(t);
  let locked = true, time = Date.now();
  const up = createUpdater({ ...f.args, busy: () => locked, clock: () => time });
  const data = await up.check(f.bytes);
  await assert.rejects(up.install(data.ticket), { code: "busy" });
  locked = false;
  time += 601_000;
  await assert.rejects(up.install(data.ticket), { code: "ticket" });
  const other = await up.check();
  f.bytes[f.bytes.length - 1] ^= 1;
  await assert.rejects(up.install(other.ticket), { code: "integrity" });
  await assert.rejects(up.install(other.ticket), { code: "ticket" });
  assert.ok(!up.locked());
  assert.equal(f.launches.length, 0);
});

test("incompatible runtimes, failed saves, invalid projects or launch errors preserve the only app", async t => {
  for (const error of ["runtime", "save", "data", "helper", "previous"]) {
    const f = await fixture(t);
    if (error === "runtime") put(join(f.appDir, "node_modules/lib/index.js"), "changed");
    if (error === "save") f.args.save = () => false;
    if (error === "data") put(join(f.dataDir, "estudio.json"), { incomplete: true });
    if (error === "previous") put(join(f.root, "app.anterior/private.txt"), "untouched");
    if (error === "helper") f.args.launch = async () => { throw Object.assign(new Error(), { code: "helper" }); };
    const up = createUpdater(f.args);
    const data = await up.check(f.bytes);
    await assert.rejects(up.install(data.ticket), { code: ["save", "data"].includes(error) ? "backup" : error });
    assert.equal(f.launches.length, 0);
    assert.equal(readdirSync(f.root).filter(n => n.startsWith("app.new-")).length, 0);
    assert.ok(existsSync(join(f.appDir, "server.js")) && !up.locked());
    if (error === "previous") assert.ok(existsSync(join(f.root, "app.anterior/private.txt")));
  }
});

for (const left of ["package.json", "server.js"]) test("a second update drops the older program, even with only " + left + " left", async t => {
  const f = await fixture(t);
  put(join(f.root, "app.anterior", left), { version: "0.0.1" });
  put(join(f.root, "app.troca/estado.json"), { v: 1, id: "first", de: "0.0.1", para: version, fase: "concluido" });
  const up = createUpdater(f.args);
  await up.install((await up.check()).ticket);
  assert.equal(f.launches.length, 1);
  assert.deepEqual(readdirSync(f.root).filter(n => n.startsWith("app.anterior")), []);
});

test("managed Linux, source, missing trust and incompatible releases never issue install tickets", async t => {
  const f = await fixture(t);
  for (const portable of [undefined, false]) {
    const source = portable === undefined;
    const up = createUpdater({ ...f.args, portable, platform: source ? process.platform : "linux",
      fetcher: async () => new Response(f.signed({ target: source ? system : "linux-x64" })) });
    assert.equal(up.info().kind, source ? "source" : "managed");
    const data = await up.check();
    assert.equal(data.status, "installer");
    assert.equal(data.ticket, undefined);
    await assert.rejects(up.install("abc"), { code: "installer" });
  }
  const read = header => createUpdater({ ...f.args, fetcher: async () => new Response(header) }).check();
  assert.equal((await read(f.signed({ version, base: "0.0.1" }))).status, "current");
  await assert.rejects(read(f.signed({ version: "0.2.0", base: "0.0.1" })), { code: "older" });
  assert.equal((await read(f.signed({ base: next(), version: next(2) }))).status, "installer");
  const noKey = createUpdater({ ...f.args, appDir: f.root });
  assert.equal(noKey.info().channel, "missing");
  await assert.rejects(noKey.check(f.bytes), { code: "missing" });
  put(join(f.root, "update-channel.json"), { publicKey: "fake", url: feed });
  await assert.rejects(createUpdater({ ...f.args, appDir: f.root }).check(), { code: "channel" });
});

test("a failed data compatibility probe does not quarantine or rewrite the original", async t => {
  const f = await fixture(t);
  put(join(f.root, "app.troca/estado.json"), { v: 1, id: "probe", fase: "verificando" });
  checkMigration(f.appDir, f.dataDir);
  put(join(f.dataDir, "estudio.json"), "invalid");
  assert.throws(() => checkMigration(f.appDir, f.dataDir));
  assert.equal(readFileSync(join(f.dataDir, "estudio.json"), "utf8"), "invalid");
});

test("local API requires same-origin confirmation, single-use ticket and no pending writes", async t => {
  const f = await fixture(t);
  const server = express();
  let restart = 0, pending;
  mountUpdates(server, { ...f.args, open: false, restart: () => restart++, inUse: () => false });
  server.post("/save", (_req, res) => { pending = res; res.write("waiting"); });
  const { url } = await servir(t, server);
  const api = url + "/ads/updates";
  const headers = { Origin: url, "Sec-Fetch-Site": "same-origin", "X-FrameAnything-Update": "1", "Content-Type": "application/json" };
  const post = (path, body, extra) => fetch(api + path, { method: "POST", headers: { ...headers, ...extra },
    body: Buffer.isBuffer(body) ? body : JSON.stringify(body) });
  assert.equal((await post("/check", {}, { Origin: "https://another.test" })).status, 403);
  assert.equal((await post("/check", {}, { "X-FrameAnything-Update": "0" })).status, 403);
  assert.equal((await post("/check", {}, { "Sec-Fetch-Site": "cross-site" })).status, 403);
  assert.equal((await post("/check", { url: feed })).status, 400);
  assert.equal((await post("/file", {})).status, 415);
  const file = await post("/file", f.bytes, { "Content-Type": "application/octet-stream" });
  assert.equal(file.status, 200);
  const { ticket } = await file.json();
  const confirm = { ticket, confirm: true };
  assert.equal((await post("/install", { ticket })).status, 400);
  assert.equal((await post("/install", { ...confirm, file: "unexpected" })).status, 400);
  const write = await fetch(url + "/save", { method: "POST" });
  assert.equal((await post("/install", confirm)).status, 409);
  pending.end();
  await write.text();
  assert.equal((await post("/install", confirm)).status, 200);
  assert.equal((await post("/install", confirm)).status, 409);
  assert.equal((await fetch(url + "/save", { method: "POST" })).status, 409);
  assert.equal(restart, 0);
  assert.equal(f.launches.length, 1);
  assert.equal(f.calls.length, 0);
});

test("studio health and version endpoints are local and do not require a network", async t => {
  const { api } = await apiTeste(t);
  const info = await (await api("updates")).json();
  assert.equal(info.version, version);
  assert.equal(info.kind, "source");
  assert.equal("key" in info, false);
  assert.deepEqual(await (await api("updates/health")).json(), { ok: true, version, swap: null });
  const remote = await apiTeste(t, { aberto: true });
  assert.equal((await remote.api("updates")).status, 403);
  assert.equal((await remote.api("updates/check", {})).status, 403);
});
