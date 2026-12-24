import { createHash, createPublicKey, verify } from "node:crypto";

export const HEADER_LIMIT = 16 * 1024;
export const DOWNLOAD_LIMIT = 32 * 1024 * 1024;
// The public index is informational. Installation always needs a pinned key.
export const PAGES_FEED = "https://andretuta.github.io/FrameAnything/updates/";
const MAX_VALIDITY = 180 * 86400_000;
const release = /^(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})$/;
const digest = /^[a-f0-9]{64}$/;
export const sha = bytes => createHash("sha256").update(bytes).digest("hex");
export class UpdateError extends Error {
  constructor(code) { super(code); this.code = code; }
}
export function requireUpdate(condition, code = "invalid") {
  if (!condition) throw new UpdateError(code);
}

export function compareVersions(a, b) {
  requireUpdate(typeof a === "string" && release.test(a) && typeof b === "string" && release.test(b));
  const B = b.split(".").map(Number);
  for (const [i, n] of a.split(".").entries()) {
    if (+n !== B[i]) return Math.sign(+n - B[i]);
  }
  return 0;
}

export function json(bytes) {
  try { return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { throw new UpdateError("invalid"); }
}
export function exact(value, keys) {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
}

function decode(value, limit) {
  requireUpdate(typeof value === "string" && value.length > 0 && value.length <= limit && /^[\w-]+$/.test(value));
  const bytes = Buffer.from(value, "base64url");
  requireUpdate(bytes.toString("base64url") === value);
  return bytes;
}

// This key is delivered with the trusted installer, never by the web page or a downloaded file.
export function readChannel(config) {
  requireUpdate(exact(config, ["publicKey", "url"]), "channel");
  const { publicKey, url } = config;
  let key;
  try {
    const der = decode(publicKey, 80);
    key = createPublicKey({ key: der, format: "der", type: "spki" });
    requireUpdate(key.asymmetricKeyType === "ed25519" && key.export({ format: "der", type: "spki" }).equals(der));
    if (url !== null) {
      const u = new URL(url);
      requireUpdate(typeof url === "string" && url.length < 1024 && u.protocol === "https:" && !u.username &&
        !u.password && !u.search && !u.hash && u.href === url && u.pathname.endsWith("/"));
    }
  } catch { throw new UpdateError("channel"); }
  return { key, url };
}
export function target(platform = process.platform, arch = process.arch) {
  requireUpdate(["win32", "linux"].includes(platform) && arch === "x64", "platform");
  return platform + "-" + arch;
}
export function fileName(version) {
  requireUpdate(typeof version === "string" && release.test(version));
  return "FrameAnything-" + version + ".faupdate";
}
function safeNotes(notes) {
  return exact(notes, ["en", "pt-BR"]) && Object.values(notes).every(items =>
    Array.isArray(items) && items.length > 0 && items.length <= 12 &&
    items.every(s => typeof s === "string" && s.trim() === s && s.length && s.length <= 320 &&
      !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(s)));
}

// Verify the exact signed bytes before interpreting version, platform, size or release notes.
export function openManifest(bytes, { key, system, now = Date.now() }) {
  requireUpdate(bytes.length > 0 && bytes.length <= HEADER_LIMIT);
  const envelope = json(bytes);
  requireUpdate(exact(envelope, ["data", "signature"]));
  const data = decode(envelope.data, HEADER_LIMIT);
  const signature = decode(envelope.signature, 96);
  requireUpdate(key?.asymmetricKeyType === "ed25519" && signature.length === 64 &&
    verify(null, data, key, signature), "signature");
  const m = json(data);
  requireUpdate(exact(m, ["schema", "product", "target", "version", "base", "runtime", "published",
    "expires", "notes", "bytes", "sha256"]) && m.schema === 1 && m.product === "FrameAnything");
  requireUpdate(m.target === system, "platform");
  // base equal to version marks a release that older copies can only get through the full installer.
  requireUpdate(Number.isSafeInteger(m.bytes) && m.bytes > 0 && m.bytes <= DOWNLOAD_LIMIT &&
    typeof m.sha256 === "string" && digest.test(m.sha256) && typeof m.runtime === "string" &&
    digest.test(m.runtime) && compareVersions(m.version, m.base) >= 0 && safeNotes(m.notes));
  requireUpdate(Number.isSafeInteger(m.published) && Number.isSafeInteger(m.expires) &&
    m.published > 0 && m.published <= now + 5 * 60_000 && m.expires > m.published &&
    m.expires <= m.published + MAX_VALIDITY && now <= m.expires, "expired");
  return m;
}
export function openPackage(bytes, options, expected) {
  const i = bytes.subarray(0, HEADER_LIMIT + 1).indexOf(10);
  requireUpdate(i > 0 && i <= HEADER_LIMIT);
  const header = bytes.subarray(0, i);
  if (expected) requireUpdate(header.equals(expected), "changed");
  const manifest = openManifest(header, options);
  const payload = bytes.subarray(i + 1);
  requireUpdate(payload.length === manifest.bytes && sha(payload) === manifest.sha256, "integrity");
  return { header, manifest, payload };
}

// Only a build-time HTTPS origin is used. No cookies, auth headers, proxy URLs or redirects.
export async function download(url, limit, fetcher = fetch, timeout = 30_000) {
  let response;
  try {
    response = await fetcher(url, { signal: AbortSignal.timeout(timeout), redirect: "error",
      cache: "no-store", credentials: "omit", headers: { "Accept-Encoding": "identity" } });
    if (response.status === 404 && url.href?.startsWith(PAGES_FEED)) throw new UpdateError("unpublished");
    requireUpdate(response.status === 200 && response.body, "network");
    const declared = response.headers.get("content-length");
    requireUpdate(!declared || Number(declared) <= limit, "limit");
    const chunks = [];
    let size = 0;
    for await (const part of response.body) {
      size += part.byteLength;
      requireUpdate(size <= limit, "limit");
      chunks.push(part);
    }
    return Buffer.concat(chunks, size);
  } catch (e) {
    if (response?.body && !response.body.locked) await response.body.cancel().catch(() => {});
    if (e instanceof UpdateError) throw e;
    throw new UpdateError("network");
  }
}
