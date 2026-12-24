// Every style the studio lists, ready for the site. Names, areas, colours, credits and links come
// from the studio's own catalogues, so the totals on the pages can never drift from the program.
import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { receitasVideo } from "../../server/receitasVideo.js";
import { carregarEstilosMotion } from "../../server/store.js";
import { requireUpdate } from "../../server/updates/manifest.js";
import { studioLabel } from "../../interface/src/i18n/locale.js";
import { areaOrder } from "./site/content.mjs";

const repository = "https://github.com/Andretuta/FrameAnything";
// File names that ad blockers refuse, and two packs that carry the name of the project they came from.
const renamed = {
  "cinetic.banner-pop": "cinetic-notice-pop", "lemo.paper-popup": "lemo-paper-theatre",
  "pandora.arquivo": "suavi-desk-dossier", "pandora.webdoc": "suavi-noir",
};
export const styleKey = id => renamed[id] ?? id.replaceAll(".", "-");
export const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// LightWord reads as Light Word. The request keeps the exact name the program uses.
const spaced = name => name.replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/^Git Hub/, "GitHub").replace(/^VSCode/, "VS Code");

function packCredit(origin, license) {
  const source = /^([\w.-]+\/[\w.-]+)/.exec(origin)?.[1];
  return source ? { credit: source + " · " + /^[\w.-]+/.exec(license)[0], link: "https://github.com/" + source }
    : { credit: "Suavi", link: "https://github.com/Suaviiiii" };
}

export async function loadStyles(root) {
  const read = async path => JSON.parse(await readFile(join(root, path), "utf8"));
  const [community, previews, english, looks] = await Promise.all([
    read("server/estilosExternos.json"), read("motion_pacotes/_externos/previas.json"),
    read("scripts/distribuicao/site/styles-en.json"), read("scripts/distribuicao/site/looks.json"),
  ]);
  const own = (item, area, folder, more) => ({
    id: item.id, folder, area, name: { en: studioLabel(item.nome), "pt-BR": item.nome }, colors: [], recipe: true, ...more,
  });
  const styles = [
    ...receitasVideo.map(item => own(item, { en: "Video recipes", "pt-BR": "Receitas de vídeo" }, "_vitrine", {
      text: { en: studioLabel(item.resumo), "pt-BR": item.resumo }, tall: item.formato !== "16:9",
      credit: "FrameAnything", link: repository,
    })),
    ...carregarEstilosMotion(root).estilos.map(item => {
      return own(item, { en: "Motion looks", "pt-BR": "Visuais de motion" }, "_vitrine", {
        text: looks[item.id], tall: false, colors: [...new Set(item.cores.map(color => color.toUpperCase()))], ...packCredit(item.origem, item.licenca),
      });
    }),
    ...community.map(item => {
      const { credito, formato } = previews[item.id];
      const [repo, ...path] = item.doc.split("/");
      return {
        id: item.id, folder: "_externos", area: { en: studioLabel(item.area), "pt-BR": item.area }, original: item.original, motion: !!item.movimento,
        name: { en: item.movimento ? spaced(item.original) : item.original, "pt-BR": item.nome },
        text: { en: english[item.id], "pt-BR": item.resumo }, tall: formato === "9:16", colors: item.cores,
        credit: credito, link: "https://github.com/" + repo.replace("__", "/") + "/blob/HEAD/" + encodeURI(path.join("/")),
      };
    }),
  ];
  for (const style of styles) {
    style.key = styleKey(style.id);
    for (const lang of ["en", "pt-BR"]) requireUpdate(style.name[lang] && style.text?.[lang] && style.area[lang], "style");
    for (const type of ["mp4", "webp"]) {
      const file = await lstat(join(root, previewFile(style, type)));
      requireUpdate(file.isFile() && file.size && file.size <= 8 * 1024 ** 2, "style");
    }
  }
  requireUpdate(new Set(styles.map(style => style.key)).size === styles.length, "style");
  const rank = name => (areaOrder.indexOf(name) + 1) || areaOrder.length + 1;
  const areas = [...Map.groupBy(styles, style => style.area.en)]
    .map(([name, items]) => ({ key: slug(name), name: items[0].area, items }))
    .sort((a, b) => rank(a.name.en) - rank(b.name.en));
  return { styles, areas, find: id => {
    const style = styles.find(item => item.id === id);
    requireUpdate(style, "style");
    return style;
  } };
}

export const previewFile = (style, type) => "motion_pacotes/" + style.folder + "/" + style.id + "." + type;

// The same words the studio writes when a style is sent to the chat (ReceitaEstilo.jsx and useConversa.js).
export function requestFor(style, lang) {
  const en = lang === "en", name = "“" + style.name[lang] + "”";
  if (style.recipe) {
    const exact = !renamed[style.id] ? " (" + style.id + ")" : en ? " (" + style.name["pt-BR"] + ")" : "";
    return en ? "Please apply the recipe " + name + exact + " to this video. Adapt the scenes to the script, show the edit and list missing media."
      : "Aplique a receita " + name + exact + " neste vídeo. Ajuste as cenas ao roteiro, mostre o resultado no editor e indique quais materiais faltam.";
  }
  const start = style.motion
    ? en ? "Use the motion “" + style.original + "” (Cinetic) in this video." : "Use o movimento " + name + " (Cinetic · " + style.original + ") neste vídeo."
    : en ? "Use the style " + name + " as the visual direction for this video." : "Use o estilo " + name + " como direção visual deste vídeo.";
  return [start + " " + style.text[lang], style.colors.length && (en ? "Colors: " : "Cores: ") + style.colors.join(", "),
    (en ? "Author’s guide: " : "Guia do autor: ") + style.link].filter(Boolean).join("\n");
}
