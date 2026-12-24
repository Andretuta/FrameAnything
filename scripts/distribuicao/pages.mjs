// Assemble an isolated GitHub Pages directory. This command never pushes or uploads.
import { lstat, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { notes, version } from "../../server/updates/current.js";
import { DOWNLOAD_LIMIT, HEADER_LIMIT, fileName, json, openPackage, PAGES_FEED,
  readChannel, requireUpdate, sha, target } from "../../server/updates/manifest.js";
import { readSmall } from "../../server/updates/stage.js";
import { languages, scenes, wave } from "./site/content.mjs";

const root = resolve(import.meta.dirname, "../..");
const siteUrl = new URL("../", PAGES_FEED);
// One copy for both languages. Do not glob the film, QA, font or script folders.
const assets = [
  ...["site.css", "player.js", "orbit-9x16.webp", "orbit-4x5.webp",
    ...scenes.map(([key]) => key + ".webp")].map(name => "scripts/distribuicao/site/" + name),
  "interface/src/estilo/marca/PlusJakartaSans-wght.ttf", "interface/src/estilo/marca/OFL-PlusJakartaSans.txt",
  "interface/src/fontes/ApfelGrotezk-Mittel.woff2", "licencas/Apfel-Grotezk.txt",
  "interface/src/fontes/previa/anton-latin-400-normal.woff2", "licencas/fontes/anton.txt",
  "showcase/poster.jpg", "showcase/FrameAnything.mp4", "showcase/FOILRUSH.jpg", "showcase/FOILRUSH.mp4",
  ...Object.keys(languages).flatMap(lang => ["FrameAnything", "FOILRUSH"].map(name => "showcase/" + name + "." + lang + ".vtt")),
];
const escape = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;").replaceAll("'", "&#39;");

function page(template, lang, platforms, media, revisions) {
  const copy = languages[lang];
  const prefix = lang === "en" ? "./" : "../";
  const markup = {
    sceneList: scenes.map(([key, start, en, pt]) =>
      '<li><button type="button" data-start="' + start + '" aria-controls="film">' +
      '<span class="still"><img width="416" height="234" alt="" src="' + prefix + 'assets/' + key + '.webp">' +
      '<time datetime="PT' + start + 'S">0:' + String(start).padStart(2, "0") + '</time></span>' +
      '<span class="scene-title">' + escape(lang === "en" ? en : pt) + '</span></button></li>'
    ).join("\n"),
    items: notes[lang].map(note => "<li>" + escape(note) + "</li>").join("\n"),
  };
  const fields = {
    ...copy, lang, prefix, version, link: lang === "en" ? "./pt-BR/index.html" : "../index.html",
    pageUrl: new URL(lang === "en" ? "./" : lang + "/", siteUrl).href,
    posterUrl: new URL("assets/poster.jpg", siteUrl).href,
    styleRev: revisions["site.css"], playerRev: revisions["player.js"],
    orbitUrl: prefix + "assets/FrameAnything.mp4?v=" + revisions["FrameAnything.mp4"],
    foilUrl: prefix + "assets/FOILRUSH.mp4?v=" + revisions["FOILRUSH.mp4"],
    vtt: media.get("FrameAnything." + lang + ".vtt").toString("utf8").trim(),
    trailerVtt: media.get("FOILRUSH." + lang + ".vtt").toString("utf8").trim(), wave,
    availability: platforms.length ? copy.package + " " + platforms.join(" / ") : copy.none,
  };
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (Object.hasOwn(markup, key)) return markup[key];
    requireUpdate(Object.hasOwn(fields, key), "template");
    return escape(fields[key]);
  });
}

// Publish only complete signed pairs. Never copy the input directory, the channel
// or any other artifact (private keys, full installers, logs, source or user files).
async function verifiedReleases(input, channelFile) {
  if (!input && !channelFile) return [];
  requireUpdate(input && channelFile, "channel");
  const channel = readChannel(json(await readSmall(channelFile, 4096)));
  requireUpdate(channel.url === PAGES_FEED, "channel");
  const pairs = [];
  for (const platform of ["win32", "linux"]) {
    const system = target(platform, "x64");
    const dir = join(input, system);
    const stat = await lstat(dir).catch(e => { if (e.code !== "ENOENT") throw e; });
    if (!stat) continue;
    requireUpdate(stat.isDirectory(), "structure");
    const header = await readSmall(join(dir, "latest.json"), HEADER_LIMIT);
    const bytes = await readSmall(join(dir, fileName(version)), HEADER_LIMIT + 1 + DOWNLOAD_LIMIT);
    const { manifest } = openPackage(bytes, { ...channel, system }, header);
    requireUpdate(manifest.version === version && isDeepStrictEqual(manifest.notes, notes), "changed");
    pairs.push({ system, header, bytes, name: platform === "win32" ? "Windows x64" : "Linux x64" });
  }
  requireUpdate(pairs.length, "empty");
  return pairs;
}

export async function buildPages(output, input, channelFile) {
  const dest = resolve(output);
  const parent = await realpath(resolve(dest, ".."));
  const rel = relative(root, parent);
  requireUpdate(isAbsolute(rel) || rel.split(/[\\/]/)[0] === "..", "outside-checkout");
  const pairs = await verifiedReleases(input, channelFile);
  const template = await readFile(join(import.meta.dirname, "pages.html"), "utf8");
  const platforms = pairs.map(pair => pair.name);
  const media = new Map();
  for (const source of assets) {
    const name = source.split("/").at(-1);
    const data = await readSmall(join(root, source), source.endsWith(".mp4") ? 64 * 1024 ** 2 : 1024 ** 2);
    requireUpdate(data.length && !media.has(name), "asset");
    media.set(name, data);
  }
  // A changed mix needs a new URL even when the application version stays the same.
  const revisions = Object.fromEntries(["site.css", "player.js", "FrameAnything.mp4", "FOILRUSH.mp4"]
    .map(name => [name, sha(media.get(name)).slice(0, 12)]));
  const en = page(template, "en", platforms, media, revisions);
  const pt = page(template, "pt-BR", platforms, media, revisions);
  await mkdir(dest);
  async function put(file, data) {
    const path = join(dest, file);
    await mkdir(resolve(path, ".."), { recursive: true });
    await writeFile(path, data, { flag: "wx" });
  }
  await put(".nojekyll", "");
  await put("index.html", en);
  await put("pt-BR/index.html", pt);
  await put("mark.svg", await readSmall(join(root, "interface/src/estilo/marca.svg"), 4096));
  for (const [name, bytes] of media) await put(join("assets", name), bytes);
  for (const { system, header, bytes } of pairs) {
    await put(join("updates", system, fileName(version)), bytes);
    await put(join("updates", system, "latest.json"), header);
  }
  await put("updates/version.json", JSON.stringify({ product: "FrameAnything", version }) + "\n");
  return { version, platforms };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.length !== 1 && args.length !== 3) {
    console.error("pages.mjs <new-site-directory> [<signed-updates-directory> <public-channel.json>]");
    process.exitCode = 2;
  } else {
    buildPages(...args).then(({version, platforms}) => {
      console.log("Local Pages site ready.", version, platforms.join(", ") || "Two films and release notes. No update packages.", "Nothing was published.");
    }).catch(err => {
      console.error("Site preparation stopped.", err.code || "Check the release files.");
      process.exitCode = 1;
    });
  }
}
