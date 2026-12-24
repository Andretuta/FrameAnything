// PANDORA (versão gratuita) - Copyright (C) 2026 Suavi
// SPDX-License-Identifier: LicenseRef-PANDORA-Gratuito
// Implementação autocontida do núcleo do Oráculo (modelo, datas, notas Markdown, credenciais e importação).

export const PLATFORMS = ["YouTube", "TikTok", "Instagram", "Kwai", "Podcast", "Outro"];

export const CHANNEL_STAGES = {
  organizing: "Organizando",
  active: "Ativo",
  paused: "Pausado",
};

export const STATUSES = {
  idea: "Ideia",
  script: "Roteiro",
  production: "Produção",
  scheduled: "Agendado",
  published: "Publicado",
};

export const FORMATS = ["Vídeo longo", "Shorts", "Reels", "Corte", "Live", "Outro"];

export const BRIEF_FIELDS = {
  niche: "Nicho e tema central",
  audience: "Público-alvo",
  tone: "Tom e linguagem",
  guidelines: "Diretrizes do canal",
  references: "Canais e vídeos de referência",
};

export const NOTE_TYPES = {
  note: "Nota",
  case: "Estudo de caso",
  idea: "Ideia",
  reference: "Referência",
};

export const noteFolders = {
  note: "Notas",
  case: "Estudos de caso",
  idea: "Ideias",
  reference: "Referências",
};

export const CASE_TEMPLATE = `# Estudo de caso

## Vídeo / Canal analisado
- Link:

## O que funcionou
- Gancho:
- Ritmo:

## O que aplicar neste canal
- 
`;

export function channelStage(channel) {
  const s = channel && channel.stage;
  return Object.hasOwn(CHANNEL_STAGES, s) ? s : "organizing";
}

export function newChannel(name, platform = "YouTube", color = "violet") {
  return {
    id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `ch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: String(name || "").trim(),
    platform,
    color,
    stage: "organizing",
    posts: [],
    notes: [],
    folders: ["Notas", "Prints"],
    briefing: { niche: "", audience: "", tone: "", guidelines: "", references: "" },
    logins: [],
    createdAt: new Date().toISOString(),
    revision: null,
  };
}

export function dateKey(d) {
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return "";
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function monthDate(base, delta = 0) {
  const d = base instanceof Date ? base : new Date(base);
  return new Date(d.getFullYear(), d.getMonth() + delta, 1, 12, 0, 0);
}

export function monthDays(mes) {
  const first = monthDate(mes, 0);
  const startOffset = (first.getDay() + 6) % 7; // segunda-feira = 0
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - startOffset, 12, 0, 0);
  const days = [];
  for (let i = 0; i < 42; i++) {
    days.push(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12, 0, 0));
  }
  return days;
}

export function isLate(post, ref = new Date()) {
  if (!post || !post.date || post.status === "published") return false;
  return String(post.date) < dateKey(ref);
}

export function comparePosts(a, b) {
  const da = a?.date || "9999-99-99";
  const db = b?.date || "9999-99-99";
  if (da !== db) return da.localeCompare(db);
  const ta = a?.time || "99:99";
  const tb = b?.time || "99:99";
  if (ta !== tb) return ta.localeCompare(tb);
  return String(a?.title || "").localeCompare(String(b?.title || ""), "pt-BR");
}

export function matchingChannels(channels, query = "", stage = "") {
  const q = String(query || "").trim().toLowerCase();
  return (channels || []).filter(c => {
    if (stage && channelStage(c) !== stage) return false;
    if (!q) return true;
    return `${c.name || ""} ${c.platform || ""}`.toLowerCase().includes(q);
  });
}

export function importChannels(jsonText, existing = []) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error("O arquivo não é um JSON válido.");
  }
  const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.channels) ? parsed.channels : Array.isArray(parsed?.canais) ? parsed.canais : null;
  if (!list || !list.length) throw new Error("Nenhum canal encontrado neste arquivo.");
  const seen = new Set((existing || []).map(c => `${(c.name || "").toLowerCase()}::${c.platform || ""}`));
  const result = [];
  for (const item of list) {
    const name = String(item?.name || "").trim();
    if (!name) continue;
    const platform = String(item?.platform || "YouTube");
    const key = `${name.toLowerCase()}::${platform}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      ...newChannel(name, platform, item?.color || "violet"),
      ...item,
      id: item?.id || newChannel(name, platform).id,
      name,
      platform,
      stage: channelStage(item),
      posts: Array.isArray(item?.posts) ? item.posts : [],
      notes: Array.isArray(item?.notes) ? item.notes : [],
      folders: Array.isArray(item?.folders) ? item.folders : ["Notas", "Prints"],
      briefing: item?.briefing && typeof item.briefing === "object" ? item.briefing : {},
      logins: Array.isArray(item?.logins) ? item.logins : [],
      revision: null,
    });
  }
  if (!result.length) throw new Error("Todos os canais do arquivo já existem no Oráculo.");
  return result;
}

export function nameIsValid(name) {
  const s = String(name || "").trim();
  return s.length > 0 && s.length <= 120 && !/[\\/:*?"<>|]/.test(s) && s !== "." && s !== "..";
}

export function parentPath(p) {
  const clean = String(p || "").replace(/^\/+|\/+$/g, "");
  const idx = clean.lastIndexOf("/");
  return idx < 0 ? "" : clean.slice(0, idx);
}

export function ancestors(folder) {
  const parts = String(folder || "").split("/").filter(Boolean);
  const out = [];
  let acc = "";
  for (const part of parts) {
    acc = acc ? `${acc}/${part}` : part;
    out.push(acc);
  }
  return out;
}

export function notePath(folder, title) {
  const cleanFolder = String(folder || "").replace(/^\/+|\/+$/g, "");
  const cleanTitle = String(title || "Sem título").trim();
  const file = cleanTitle.toLowerCase().endsWith(".md") ? cleanTitle : `${cleanTitle}.md`;
  return cleanFolder ? `${cleanFolder}/${file}` : file;
}

export function html(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function resolveTarget(target, _currentPath, entries = []) {
  const raw = String(target || "").trim();
  const [namePart, heading = ""] = raw.split("#");
  const needle = namePart.trim().toLowerCase();
  const found = (entries || []).find(
    e => (e.title || "").toLowerCase() === needle || (e.path || "").toLowerCase() === needle || (e.path || "").toLowerCase() === `${needle}.md`
  );
  return found ? { entry: found, heading } : null;
}

export function renderMarkdown(markdown, currentPath = "", entries = []) {
  const src = String(markdown || "").trim();
  if (!src) return "";
  const lines = src.split(/\r?\n/);
  const out = [];
  let inList = false;

  const formatInline = text => {
    let s = html(text);
    s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    s = s.replace(/\[\[([^\]]+)\]\]/g, (_m, inner) => {
      const res = resolveTarget(inner, currentPath, entries);
      if (res && res.entry) {
        const action = res.entry.kind === "asset" ? "open-asset" : "open-note";
        return `<button type="button" class="on-link" data-action="${action}" data-id="${html(res.entry.id)}" data-key="${html(res.heading)}">${html(inner)}</button>`;
      }
      return `<span class="on-link-missing">${html(inner)}</span>`;
    });
    return s;
  };

  for (const line of lines) {
    const t = line.trim();
    if (!t) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      continue;
    }
    const h = /^(#{1,4})\s+(.+)$/.exec(t);
    if (h) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      const lvl = h[1].length;
      out.push(`<h${lvl} data-heading="${html(h[2])}">${formatInline(h[2])}</h${lvl}>`);
      continue;
    }
    if (/^[-*]\s+/.test(t)) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${formatInline(t.replace(/^[-*]\s+/, ""))}</li>`);
      continue;
    }
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
    out.push(`<p>${formatInline(t)}</p>`);
  }
  if (inList) out.push("</ul>");
  return out.join("\n");
}

export async function deriveKey(password, salt) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
}

export async function decryptAccounts(key, record) {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: record.iv }, key, record.ciphertext);
  return JSON.parse(new TextDecoder().decode(plain));
}

export function toTxt(channelName, accounts = []) {
  const lines = [`Logins — ${channelName || "Canal"}`, ""];
  for (const a of accounts) {
    lines.push(`Serviço: ${a.service || a.label || ""}`);
    if (a.email || a.username) lines.push(`Usuário: ${a.email || a.username}`);
    if (a.password) lines.push(`Senha: ${a.password}`);
    if (a.notes) lines.push(`Notas: ${a.notes}`);
    lines.push("");
  }
  return lines.join("\n");
}

export function startNote(channel, original, type = "note") {
  if (original) {
    return {
      id: original.id,
      isNew: false,
      title: original.title || "",
      folder: original.folder || "",
      path: original.path || notePath(original.folder || "", original.title || ""),
      type: original.type || "note",
      markdown: original.markdown || "",
      mode: "edit",
      version: 0,
      savedVersion: 0,
      saving: false,
      error: "",
    };
  }
  const defaultFolder = channel?.folders?.includes(noteFolders[type]) ? noteFolders[type] : "";
  return {
    id: "",
    isNew: true,
    title: "",
    folder: defaultFolder,
    path: "",
    type,
    markdown: type === "case" ? CASE_TEMPLATE : "",
    mode: "edit",
    version: 0,
    savedVersion: 0,
    saving: false,
    error: "",
  };
}

export function noteSaveStatus(draft) {
  if (!draft) return "";
  if (draft.saving) return "Salvando…";
  if (draft.error) return draft.error;
  if (draft.version !== draft.savedVersion) return "Alterações pendentes";
  return draft.id ? "Salvo" : "Rascunho novo";
}

export function formatSelection(text, start, end, kind) {
  const before = text.slice(0, start);
  const selected = text.slice(start, end) || "texto";
  const after = text.slice(end);
  const wrap = (l, r = l) => ({
    value: `${before}${l}${selected}${r}${after}`,
    start: start + l.length,
    end: start + l.length + selected.length,
  });
  if (kind === "bold") return wrap("**");
  if (kind === "italic") return wrap("*");
  if (kind === "code") return wrap("`");
  if (kind === "heading") return wrap("## ", "");
  if (kind === "list") return wrap("- ", "");
  if (kind === "link") return wrap("[[", "]]");
  return { value: text, start, end };
}

export function isImage(item) {
  const mime = String(item?.mime || item?.type || "").toLowerCase();
  const name = String(item?.name || item?.path || "").toLowerCase();
  return mime.startsWith("image/") || /\.(png|jpe?g|webp|gif|avif|bmp)$/i.test(name);
}

export function prepareScreenshots(files, channel) {
  return (files || []).map(f => ({
    id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    channelId: channel.id,
    path: `Prints/${f.name}`,
    name: f.name,
    mime: f.type || "image/png",
    bytes: f.size || 0,
    createdAt: new Date().toISOString(),
    blob: f,
  }));
}

export async function prepareVault(files, channel) {
  const folders = new Set();
  const notes = [];
  const assets = [];
  let skipped = 0;

  for (const f of files || []) {
    const rel = String(f.webkitRelativePath || f.name).replace(/^\/+/, "");
    const parts = rel.split("/").filter(Boolean);
    if (parts.some(p => p.startsWith("."))) {
      skipped += 1;
      continue;
    }
    const cleanParts = parts.length > 1 ? parts.slice(1) : parts;
    const fileName = cleanParts[cleanParts.length - 1];
    const folder = cleanParts.slice(0, -1).join("/");
    for (const anc of ancestors(folder)) folders.add(anc);

    if (/\.md$/i.test(fileName)) {
      const title = fileName.replace(/\.md$/i, "");
      notes.push({
        id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `n-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        folder,
        path: notePath(folder, title),
        type: "note",
        markdown: await f.text(),
        updatedAt: Date.now(),
      });
    } else {
      assets.push({
        id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        channelId: channel.id,
        path: cleanParts.join("/"),
        name: fileName,
        mime: f.type || "application/octet-stream",
        bytes: f.size || 0,
        createdAt: new Date().toISOString(),
        blob: f,
      });
    }
  }

  return { folders: [...folders], notes, assets, skipped };
}
