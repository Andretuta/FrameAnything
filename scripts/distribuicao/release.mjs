// Offline release operator tool. No upload or publishing capability.
import { createPrivateKey, generateKeyPairSync, sign } from "node:crypto";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { notes, version } from "../../server/updates/current.js";
import { fileName, json, openPackage, PAGES_FEED, readChannel, requireUpdate, sha, target } from "../../server/updates/manifest.js";
import { packProgram } from "../../server/updates/stage.js";

const repo = resolve(import.meta.dirname, "../..");
const secretName = "release.private.pem";

export async function initKeys(dir, url, passphrase) {
  requireUpdate(typeof passphrase === "string" && passphrase.length >= 16, "passphrase");
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const config = { publicKey: publicKey.export({ format: "der", type: "spki" }).toString("base64url"), url };
  readChannel(config);
  await mkdir(dir, { mode: 0o700 });
  const options = { mode: 0o600, flag: "wx", flush: true };
  const encrypted = privateKey.export({ format: "pem", type: "pkcs8", cipher: "aes-256-cbc", passphrase });
  await writeFile(join(dir, secretName), encrypted, options);
  await writeFile(join(dir, "channel.json"), JSON.stringify(config, null, 2) + "\n", options);
  return config;
}

export async function createPackage({ app, system, base, releaseVersion, changes, privateKey, now = Date.now() }) {
  const channel = readChannel(json(await readFile(join(app, "update-channel.json"))));
  const { payload, runtime } = await packProgram(app, releaseVersion);
  const data = Buffer.from(JSON.stringify({ schema: 1, product: "FrameAnything", target: system,
    version: releaseVersion, base, runtime, published: now, expires: now + 170 * 86400_000,
    notes: changes, bytes: payload.length, sha256: sha(payload) }));
  const header = Buffer.from(JSON.stringify({ data: data.toString("base64url"),
    signature: sign(null, data, privateKey).toString("base64url") }));
  const bytes = Buffer.concat([header, Buffer.from("\n"), payload]);
  openPackage(bytes, { ...channel, system, now });
  return { header, bytes };
}

function separate(root, target) {
  const rel = relative(root, target);
  requireUpdate(isAbsolute(rel) || rel.split(/[\\/]/)[0] === "..", "outside-checkout");
}
async function main([command, ...args]) {
  const passphrase = process.env.FRAMEANYTHING_RELEASE_PASSWORD;
  delete process.env.FRAMEANYTHING_RELEASE_PASSWORD;
  if (command === "check-channel" && args.length === 1) {
    const config = json(await readFile(args[0]));
    readChannel(config);
    // Return only the two public fields that passed validation, never the source bytes.
    process.stdout.write(JSON.stringify({ publicKey: config.publicKey, url: config.url }) + "\n");
    return;
  }
  if (command === "init" && args.length === 2) {
    const [dir, url] = args;
    const dest = resolve(dir);
    separate(repo, dest);
    separate(repo, await realpath(resolve(dest, "..")));
    await initKeys(dest, url === "offline" ? null : url === "pages" ? PAGES_FEED : url, passphrase);
    console.log("Key created. Back up the encrypted private key offline. Only channel.json belongs in an installer.");
    return;
  }
  if (command === "build" && args.length === 5) {
    const [stage, platform, base, keyDir, out] = args;
    const app = await realpath(stage);
    const keys = await realpath(keyDir);
    const system = target(platform, "x64");
    const dest = resolve(out, system);
    separate(repo, keys);
    separate(app, keys);
    for (const root of [keys, app, repo]) separate(root, dest);
    requireUpdate(typeof passphrase === "string" && passphrase.length >= 16, "passphrase");
    const privateKey = createPrivateKey({ key: await readFile(join(keys, secretName)), passphrase });
    requireUpdate(privateKey.asymmetricKeyType === "ed25519");
    const { header, bytes } = await createPackage({
      app, system, base, releaseVersion: version, changes: notes, privateKey,
    });
    // Use a new output folder for every publication. Upload latest.json last.
    await mkdir(dest, { recursive: true, mode: 0o700 });
    for (const root of [keys, app, repo]) separate(root, await realpath(dest));
    await writeFile(join(dest, fileName(version)), bytes, { flag: "wx", flush: true });
    await writeFile(join(dest, "latest.json"), header, { flag: "wx", flush: true });
    console.log("Verified", fileName(version), system, sha(bytes));
    return;
  }
  console.error("init <new-key-directory> <pages | offline | HTTPS URL ending in />");
  console.error("build <staged-app-path> <win32|linux> <oldest-compatible-version> <key-directory> <new-output-directory>");
  process.exitCode = 2;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch(e => {
    console.error("Release preparation stopped.", /^(?:[a-z-]{1,30}|E[A-Z]+)$/.test(e.code) ? e.code : "Check inputs and key.");
    process.exitCode = 1;
  });
}
