// Assemble an isolated GitHub Pages directory. This command never pushes or uploads.
import { constants, copyFile, lstat, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { notes, version } from "../../server/updates/current.js";
import { DOWNLOAD_LIMIT, HEADER_LIMIT, fileName, json, openPackage, PAGES_FEED,
  readChannel, requireUpdate, sha, target } from "../../server/updates/manifest.js";
import { readSmall } from "../../server/updates/stage.js";
import { engines, languages, scenes, tabs, wave } from "./site/content.mjs";
import { copyIcon, escape, galleryLists, homeLists, supportLinks } from "./site/markup.mjs";
import { loadStyles, previewFile } from "./styles.mjs";

const root = resolve(import.meta.dirname, "../..");
const siteUrl = new URL("../", PAGES_FEED);
const repository = "https://github.com/Andretuta/FrameAnything";
const paths = {
  home: { en: "index.html", "pt-BR": "pt-BR/index.html" },
  gallery: { en: "styles/index.html", "pt-BR": "pt-BR/estilos/index.html" },
};
const site = "scripts/distribuicao/site/", film = "showcase/", iris = film + "iris/FrameAnything-IRIS";
const eachLanguage = name => Object.keys(languages).map(lang => name + "." + lang + ".vtt");
// Source files and the folder they are served from. One copy for both languages.
// Do not glob the film, QA, font or script folders.
const assets = [
  ...["site.css", "site.js", "player.js", "gallery.js", "share.jpg", "orbit.webp", "orbit-9x16.webp", "orbit-4x5.webp", "foilrush.webp", "iris.webp", "iris-9x16.webp",
    ...scenes.map(([key]) => key + ".webp")].map(name => [site + name]),
  ...engines.flatMap(name => ["mp4", "webp"].map(type => [site + "engines/" + name + "." + type, "engines/"])),
  ...Object.keys(languages).flatMap(lang => tabs.flatMap(([key]) => ["", "-phone"].map(size =>
    [site + "screens/" + lang + "-" + key + size + ".webp", "screens/"]))),
  ["interface/src/estilo/marca/PlusJakartaSans-wght.ttf"], ["interface/src/estilo/marca/OFL-PlusJakartaSans.txt"],
  ["interface/src/fontes/ApfelGrotezk-Mittel.woff2"], ["licencas/Apfel-Grotezk.txt"],
  ["interface/src/fontes/previa/anton-latin-400-normal.woff2"], ["licencas/fontes/anton.txt"],
  ...["FrameAnything", "FOILRUSH", "iris/FrameAnything-IRIS", "iris/FrameAnything-IRIS-9x16"].map(name => [film + name + ".mp4"]),
  ...[film + "FrameAnything", film + "FOILRUSH", iris].flatMap(eachLanguage).map(name => [name]),
];
const icon = (name, path) => '<svg class="' + name + '" viewBox="0 0 24 24" aria-hidden="true">' + path + "</svg>";

function page(kind, lang, shell, body, { catalog, platforms, media, revisions }) {
  const total = catalog.styles.length;
  const copy = Object.fromEntries(Object.entries(languages[lang]).map(([key, text]) =>
    [key, typeof text === "string" ? text.replaceAll("{n}", total) : text]));
  const path = paths[kind][lang], prefix = "../".repeat(path.split("/").length - 1) || "./";
  const url = code => new URL(paths[kind][code].replace("index.html", ""), siteUrl).href;
  const asset = name => prefix + "assets/" + name + "?v=" + revisions[name];
  const vtt = name => media.get(name + "." + lang + ".vtt").toString("utf8").trim();
  const home = kind === "home";
  // The gallery of each language sits one folder below its home page.
  const context = { lang, copy, prefix, gallery: paths.gallery[lang].split("/").slice(-2).join("/") };
  const markup = {
    ...home ? homeLists(context, catalog) : galleryLists(context, catalog),
    copyIcon, supportLinks: supportLinks(context),
    stylesLink: '<a href="' + (home ? "#styles" : '#top" aria-current="page') + '">' + escape(copy.navStyles) + "</a>",
    items: notes[lang].map(note => "<li>" + escape(note) + "</li>").join("\n"),
    hush: '<button type="button" class="hush" data-pause="' + escape(copy.pausePreviews) + '" data-play="' + escape(copy.playPreviews) + '" hidden>' +
      icon("pause", '<path d="M8 5v14m8-14v14" stroke-width="4"/>') + icon("play", '<path d="M6.5 4v16L20 12Z" fill="currentColor"/>') + "<span></span></button>",
  };
  const fields = {
    ...copy, lang, prefix, version, total, wave, repository, gallery: context.gallery,
    title: home ? copy.title : copy.galleryTitle, description: home ? copy.description : copy.galleryDescription,
    home: home ? "" : "../index.html", link: prefix + paths[kind][copy.other],
    pageUrl: url(lang), enUrl: url("en"), ptUrl: url("pt-BR"), shareUrl: new URL("assets/share.jpg", siteUrl).href,
    styleRev: revisions["site.css"], siteRev: revisions["site.js"],
    script: home ? "player.js" : "gallery.js", scriptRev: revisions[home ? "player.js" : "gallery.js"],
    orbitUrl: asset("FrameAnything.mp4"), foilUrl: asset("FOILRUSH.mp4"),
    irisUrl: asset("FrameAnything-IRIS.mp4"), irisTallUrl: asset("FrameAnything-IRIS-9x16.mp4"),
    vtt: vtt("FrameAnything"), trailerVtt: vtt("FOILRUSH"), irisVtt: vtt("FrameAnything-IRIS"),
    availability: platforms.length ? copy.package + " " + platforms.join(" / ") : copy.none,
  };
  const fill = (template, main) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (key === "main" && main) return main;
    if (Object.hasOwn(markup, key)) return markup[key];
    requireUpdate(Object.hasOwn(fields, key), "template");
    return escape(fields[key]);
  });
  return fill(shell, fill(body));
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
  const [shell, home, gallery] = await Promise.all(["pages.html", "site/home.html", "site/gallery.html"]
    .map(name => readFile(join(import.meta.dirname, name), "utf8")));
  const catalog = await loadStyles(root);
  const platforms = pairs.map(pair => pair.name);
  const media = new Map();
  for (const [source, folder = ""] of assets) {
    const name = folder + source.split("/").at(-1);
    const data = await readSmall(join(root, source), source.endsWith(".mp4") ? 64 * 1024 ** 2 : 1024 ** 2);
    requireUpdate(data.length && !media.has(name), "asset");
    media.set(name, data);
  }
  // A changed mix needs a new URL even when the application version stays the same.
  const revisions = Object.fromEntries(["site.css", "site.js", "player.js", "gallery.js", "FrameAnything.mp4", "FOILRUSH.mp4",
    "FrameAnything-IRIS.mp4", "FrameAnything-IRIS-9x16.mp4"].map(name => [name, sha(media.get(name)).slice(0, 12)]));
  const shared = { catalog, platforms, media, revisions };
  const pages = Object.keys(languages).flatMap(lang => [["home", home], ["gallery", gallery]]
    .map(([kind, body]) => [paths[kind][lang], page(kind, lang, shell, body, shared)]));
  await mkdir(dest);
  async function put(file, data) {
    const path = join(dest, file);
    await mkdir(resolve(path, ".."), { recursive: true });
    await writeFile(path, data, { flag: "wx" });
  }
  await put(".nojekyll", "");
  for (const [path, html] of pages) await put(path, html);
  await put("mark.svg", await readSmall(join(root, "interface/src/estilo/marca.svg"), 4096));
  for (const [name, bytes] of media) await put(join("assets", name), bytes);
  // More than a thousand previews: copy them one by one instead of holding them all in memory.
  await mkdir(join(dest, "assets/styles"));
  for (const style of catalog.styles) for (const type of ["mp4", "webp"])
    await copyFile(join(root, previewFile(style, type)), join(dest, "assets/styles", style.key + "." + type), constants.COPYFILE_EXCL);
  for (const { system, header, bytes } of pairs) {
    await put(join("updates", system, fileName(version)), bytes);
    await put(join("updates", system, "latest.json"), header);
  }
  await put("updates/version.json", JSON.stringify({ product: "FrameAnything", version }) + "\n");
  return { version, platforms, styles: catalog.styles.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.length !== 1 && args.length !== 3) {
    console.error("pages.mjs <new-site-directory> [<signed-updates-directory> <public-channel.json>]");
    process.exitCode = 2;
  } else {
    buildPages(...args).then(({ version, platforms, styles }) => {
      console.log("Local Pages site ready.", version, styles + " styles.", platforms.join(", ") || "No update packages.", "Nothing was published.");
    }).catch(err => {
      console.error("Site preparation stopped.", err.code || "Check the release files.");
      process.exitCode = 1;
    });
  }
}
