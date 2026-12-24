// HTML for the lists on each page. Text is always escaped, and colors are never written as style
// attributes because the content policy refuses them.
import { requestFor } from "../styles.mjs";
import { engines, eras, mosaic, providers, requests, scenes, support, tabs, wall } from "./content.mjs";

export const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const each = (list, html) => list.map(html).join("\n");
export const copyIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 9V6.5A2.5 2.5 0 0 0 12.5 4h-6A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 6.5 15H9"/></svg>';

// Shared by the two pages: every preview is served from one folder and starts as a still.
function helpers({ lang, copy, prefix }) {
  const still = (style, alt = "", load = ' loading="lazy"') => '<img src="' + prefix + "assets/styles/" + style.key + '.webp" width="' +
    (style.tall ? 360 : 640) + '" height="' + (style.tall ? 640 : 360) + '"' + load + ' decoding="async" alt="' + escape(alt) + '">';
  return { still, name: style => escape(style.name[lang]), say: (key, values) =>
    copy[key].replace(/\{(\w+)\}/g, (whole, field) => values[field] ?? whole), pick: (en, pt) => escape(lang === "en" ? en : pt ?? en) };
}

export function homeLists(page, { areas, find }) {
  const { copy, prefix, gallery, lang } = page;
  const { still, name, say, pick } = helpers(page);
  const link = key => gallery + "#" + key;
  const opening = find(wall.find(([, stop]) => stop === 1)[0]);
  return {
    wallList: each(wall, ([id, stop]) => {
      const style = find(id);
      return "<li" + (stop ? ' data-stop="' + stop + '" data-key="' + style.key + '" data-name="' + name(style) + '"' : "") +
        (stop === 1 ? ' class="on"' : "") + ">" + still(style, "", "") + "</li>";
    }),
    opening: '<a class="caption" href="' + link(opening.key) + '"><span>' + name(opening) + '</span><span class="cursor" aria-hidden="true"></span></a>',
    eraList: each(eras, ([id, en, pt], i) => {
      const style = find(id);
      return '<label><input type="radio" name="era"' + (i ? "" : " checked") + '><span class="year">' + pick(en, pt) + "</span> <span>" +
        name(style) + "</span></label>\n<figure>" + still(style, say("erasAlt", { name: style.name[lang] })) + "</figure>";
    }),
    mosaicList: each(mosaic, ([size, id]) => {
      const style = find(id);
      return '<li class="' + size + '"><a href="' + link(style.key) + '">' + still(style) + "<span>" + name(style) + "</span></a></li>";
    }),
    areaIndex: each(areas, area => '<li><a href="' + link(area.key) + '">' + escape(area.name[lang]) + " <sup>" + area.items.length + "</sup></a></li>"),
    tabList: each(tabs, ([key, en, pt, about, sobre], i) => {
      const file = prefix + "assets/screens/" + lang + "-" + key;
      return '<label><input type="radio" name="tab"' + (i ? "" : " checked") + "><span>" + pick(en, pt) + "</span></label>\n<figure><figcaption>" +
        pick(about, sobre) + '</figcaption><picture><source media="(max-width: 39rem)" srcset="' + file + '-phone.webp" width="780" height="1040">' +
        '<img src="' + file + '.webp" width="1920" height="1080" loading="lazy" decoding="async" alt="' +
        escape(say("programAlt", { name: lang === "en" ? en : pt })) + '"></picture></figure>';
    }),
    requestList: each(requests, ([en, pt, items]) => "<section><h3>" + pick(en, pt) + '</h3><ul role="list">' + each(items, ([ask, pede, gives, sai]) =>
      '<li><p class="ask">' + pick(ask, pede) + '</p><p class="gives"><b>' + escape(copy.youGet) + "</b> " + pick(gives, sai) +
      '</p><button type="button" class="copy" hidden>' + copyIcon + "<span>" + escape(copy.copy) + "</span></button></li>") + "</ul></section>"),
    engineList: each(engines, (key, i) => '<label><input type="radio" name="engine"' + (i ? "" : " checked") + "><b>" + escape(copy[key]) + "</b> <span>" +
      escape(copy[key + "Text"]) + "</span> <small>" + escape(copy[key + "Fact"]) + '</small></label>\n<figure><img src="' + prefix + "assets/engines/" + key +
      '.webp" width="1280" height="720" loading="lazy" decoding="async" alt=""></figure>'),
    editorList: each(providers.editors, item => "<li>" + escape(item) + "</li>"),
    writerList: each(providers.writers, item => "<li>" + escape(item) + "</li>"),
    needList: each(copy.needs, item => "<li>" + escape(item) + "</li>"),
    sceneList: each(scenes, ([key, start, en, pt]) =>
      '<li><button type="button" data-start="' + start + '" aria-controls="film">' +
      '<span class="still"><img width="416" height="234" alt="" loading="lazy" src="' + prefix + "assets/" + key + '.webp">' +
      '<time datetime="PT' + start + 'S">0:' + String(start).padStart(2, "0") + "</time></span>" +
      '<span class="scene-title">' + pick(en, pt) + "</span></button></li>"),
    supportSection: support.length ? '<section id="support" class="wrap info" aria-labelledby="support-title">\n<h2 id="support-title">' +
      escape(copy.supportTitle) + "</h2>\n<div><p>" + escape(say("supportText", { place: support[0].name })) + "</p>\n" +
      each(support, item => '<a class="back-it" href="' + escape(item.url) + '">' + escape(say("supportOn", { place: item.name })) + "</a>") + "</div>\n</section>" : "",
  };
}

export const supportLinks = ({ copy }) => each(support, item => '<a href="' + escape(item.url) + '">' +
  escape(copy.supportOn.replace("{place}", item.name)) + "</a>");

export function galleryLists(page, { styles, areas }) {
  const { lang, prefix } = page;
  const { still, name } = helpers(page);
  const credits = [...Map.groupBy(styles, style => style.credit)].sort((a, b) => b[1].length - a[1].length);
  return {
    areaIndex: each(areas, area => '<li><a href="#' + area.key + '">' + escape(area.name[lang]) + " <sup>" + area.items.length + "</sup></a></li>"),
    // Mostly vertical categories become a row of posters.
    cardList: each(areas, area => '<section id="' + area.key + '" class="area' +
      (area.items.filter(style => style.tall).length * 2 > area.items.length ? " posters" : "") + '" aria-labelledby="in-' + area.key + '">\n<h2 id="in-' + area.key + '">' +
      escape(area.name[lang]) + " <sup>" + area.items.length + '</sup></h2>\n<ul class="cards" role="list">\n' + each(area.items, style =>
      '<li id="' + style.key + '"' + (style.tall ? ' class="tall"' : "") + ' data-colors="' + style.colors.join(" ") + '" data-request="' +
      escape(requestFor(style, lang)).replaceAll("\n", "&#10;") + '"><a href="' + prefix + "assets/styles/" + style.key + '.mp4">' + still(style) +
      "<b>" + name(style) + "</b></a><p>" + escape(style.text[lang]) + '</p><small><a href="' + escape(style.link) + '">' + escape(style.credit) +
      "</a></small></li>") + "\n</ul>\n</section>"),
    // One style from an author links to its own guide. Several link to the repository they came from.
    creditList: each(credits, ([credit, items]) => '<li><a href="' + escape(items.length > 1 ? items[0].link.split("/").slice(0, 5).join("/") : items[0].link) +
      '">' + escape(credit) + "</a> <sup>" + items.length + "</sup></li>"),
  };
}
