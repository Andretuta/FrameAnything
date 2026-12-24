import catalog from "./catalog.en.json" with { type: "json" };
import pt from "./pt-BR.json" with { type: "json" };

// Preferences belong to the browser, never to a shared campaign or an AI account.
const LANGUAGE = "frameanything.locale";
const TOUR = "frameanything.tour.v1";
const listeners = new Set();

function read(key) {
  try { return globalThis.window?.localStorage?.getItem(key); } catch { return null; }
}
function write(key, value) {
  try { globalThis.window?.localStorage?.setItem(key, value); } catch { /* Session only in private mode. */ }
}
export const normalizeLocale = value => value === "pt-BR" ? "pt-BR" : "en";
let current = normalizeLocale(read(LANGUAGE));
export const locale = () => current;
export const regional = () => current === "en" ? "en-US" : current;
export const firstVisit = () => read(TOUR) !== "done";
export const endTour = () => write(TOUR, "done");

/** Only translate UI messages. Keep typed text, campaign data and API identifiers unchanged. */
export function tr(key, ...params) {
  const template = current === "pt-BR" && Object.hasOwn(pt, key) ? pt[key] : key;
  return params.length ? template.replace(/\{(\d+)\}/g, (slot, i) => i < params.length ? String(params[i]) : slot) : template;
}

// Status/enum labels still arrive from older local services in Brazilian Portuguese.
// Only call this on studio-controlled labels, never on user messages or file names.
let labels;
export function studioLabel(value) {
  if (current === "pt-BR" || typeof value !== "string" || !value) return value;
  if (Object.hasOwn(catalog, value)) return catalog[value];
  labels ??= new Map(Object.entries(pt).map(([en, br]) => [br, en]));
  return labels.get(value) ?? value;
}

function metadata() {
  if (typeof document === "undefined") return;
  document.documentElement.lang = current;
  document.title = tr("FrameAnything · Local video studio");
  const description = tr("Turn a chat brief into a script, edit scenes and export 9:16, 4:5 or 16:9 videos with Cinetic.");
  for (const key of ["description", "og:description", "og:title"]) {
    document.querySelector(`meta[${key.startsWith("og:") ? "property" : "name"}="${key}"]`)
      ?.setAttribute("content", key === "og:title" ? document.title : description);
  }
}
function select(value) {
  const next = normalizeLocale(value);
  if (next === current) return;
  current = next;
  metadata();
  listeners.forEach(notify => notify());
}
export function setLocale(value) {
  const selected = normalizeLocale(value);
  write(LANGUAGE, selected);
  select(selected);
}
function sync(event) {
  if (event.key === LANGUAGE || event.key === null) select(event.newValue);
}
export function subscribe(notify) {
  if (!listeners.size) globalThis.addEventListener?.("storage", sync);
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
    if (!listeners.size) globalThis.removeEventListener?.("storage", sync);
  };
}
metadata();
