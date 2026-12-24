import assert from "node:assert/strict";
import test from "node:test";
import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { pastaTemporaria } from "../apoioTeste.js";
import { sha } from "./manifest.js";
import { packProgram, stageProgram, unpackProgram } from "./stage.js";

const VERSION = "1.1.0";
const win = process.platform === "win32";
const channel = { publicKey: "placeholder", url: null };
const THREE_LICENSE = "motores/palito-historia/motor/vendor/LICENSE-three.txt";

function put(file, content) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content));
}

function makeManifest(payload, runtime, version = VERSION) {
  return { version, runtime, bytes: payload.length, sha256: sha(payload) };
}

// Fixture mínima com os caminhos exatos produzidos por scripts/distribuicao/montar.py
// (incluindo revisão visual multimodelo, opcionais, JSONs fixados, preparar.py e licença do Three.js).
function montarFixture(t, version = VERSION) {
  const root = realpathSync.native(pastaTemporaria(t));
  const appDir = join(root, "app");
  const programFiles = [
    "server.js",
    "verificar.mjs",
    "LICENSE.md",
    "LICENCAS.md",
    "VERSAO.txt",
    "NOVIDADES.md",
    "server/api.js",
    "server/revisaoVideo.js",
    "server/revisaoVisual.js",
    "server/ia/revisaoVisual.js",
    "server/ia/revisaoVisualCodex.js",
    "server/ia/revisaoVisualGemini.js",
    "server/ia/revisaoVisualPi.js",
    "server/ia/revisaoVisualAcp.js",
    "server/ia/instrucoes.md",
    "server/ia/instrucoes.en.md",
    "server/estilosExternos.json",
    "server/updates/manifest.js",
    "server/updates/current.js",
    "server/motores/opcionais.js",
    "server/motores/opcionais.json",
    "server/motores/hyperframes.lock.json",
    "server/motores/preparar.py",
    "server/motores/cinetic/stage.py",
    "shared/adsEngine.js",
    "interface/src/studio/engine.js",
    "interface/src/telas/rotas.js",
    "pandora/__init__.py",
    "pandora/nucleo/__init__.py",
    "dist/index.html",
    "dist/quadro.html",
    "dist/assets/bundle.js",
  ];
  for (const name of programFiles) {
    put(join(appDir, name), name.endsWith(".json") ? '{"ok":true}\n' : `// ${name}\n`);
  }
  put(join(appDir, "package.json"), { name: "frameanything", type: "module", private: true, version });
  put(join(appDir, "update-channel.json"), channel);

  const fixedFiles = [
    ["node_modules/lib/index.js", "fixed-dep"],
    ["motion_pacotes/pandora.arquivo/pacote.json", "{}"],
    ["recursos/cinetic/LICENSE", "license"],
    ["licencas/MIT.md", "mit"],
    [THREE_LICENSE, "MIT License Three.js"],
    ["beta_cortes.json", "{}"],
    ["marca.svg", "<svg/>"],
  ];
  for (const [name, content] of fixedFiles) put(join(appDir, name), content);
  const node = join(appDir, "runtime/bin", win ? "node.exe" : "node");
  put(node, "runtime-stub");
  chmodSync(node, 0o755);

  return { root, appDir, stagedDir: join(root, "app.nova") };
}

test("packProgram, unpackProgram e stageProgram aceitam a fixture exata do estágio de montar.py", async t => {
  const { appDir, stagedDir } = montarFixture(t);
  const packed = await packProgram(appDir, VERSION);
  const manifest = makeManifest(packed.payload, packed.runtime);

  const files = await unpackProgram({ payload: packed.payload, manifest });
  const names = new Set(files.map(entry => entry.name));
  for (const expected of [
    "server/estilosExternos.json",
    "server/motores/preparar.py",
    "server/motores/opcionais.json",
    "server/motores/hyperframes.lock.json",
    "server/ia/revisaoVisualCodex.js",
    "server/ia/revisaoVisualGemini.js",
    "server/ia/revisaoVisualPi.js",
    "server/ia/revisaoVisualAcp.js",
  ]) {
    assert.ok(names.has(expected), `esperava ${expected} no pacote`);
  }
  assert.ok(!names.has(THREE_LICENSE), "conteúdo fixo não deve entrar no payload de atualização");

  await stageProgram({ appDir, stagedDir, payload: packed.payload, manifest, channel });
  assert.equal(readFileSync(join(stagedDir, THREE_LICENSE), "utf8"), "MIT License Three.js");
  assert.equal(readFileSync(join(stagedDir, "server/motores/preparar.py"), "utf8"), "// server/motores/preparar.py\n");
  assert.equal(readFileSync(join(stagedDir, "server/motores/opcionais.json"), "utf8"), '{"ok":true}\n');
  assert.equal(readFileSync(join(stagedDir, "server/motores/hyperframes.lock.json"), "utf8"), '{"ok":true}\n');
});

test("unpackProgram recusa executáveis, nomes repetidos e caminhos fixos no payload", async t => {
  const { appDir } = montarFixture(t);
  const packed = await packProgram(appDir, VERSION);
  const manifest = makeManifest(packed.payload, packed.runtime);
  const baseFiles = await unpackProgram({ payload: packed.payload, manifest });

  for (const badName of [
    "server/motores/PREPARAR.py",
    "server/motores/OPCIONAIS.json",
    "pasta-nova/arquivo.js",
    "server/chave.PEM",
    "server/motores/binario.exe",
    "server/motores/lib.dll",
    "server/motores/__pycache__/preparar.cpython-313.pyc",
    THREE_LICENSE,
    "motores/outro.txt",
    "licencas/MIT.md",
    "recursos/cinetic/LICENSE",
    "../Dados/estudio.json",
  ]) {
    const payload = gzipSync(JSON.stringify([...baseFiles, { name: badName, data: "WA==" }]));
    await assert.rejects(
      unpackProgram({ payload, manifest: makeManifest(payload, packed.runtime) }),
      { code: "structure" },
      badName,
    );
  }
});

// Quem confere a próxima versão é a que já está instalada: um dado novo não pode travar a atualização.
test("a versão instalada aceita arquivos novos de uma versão futura", async t => {
  const { appDir, stagedDir } = montarFixture(t);
  const packed = await packProgram(appDir, VERSION);
  const futuros = ["server/catalogoNovo.json", "server/motores/outro.py", "shared/tabela.csv",
    "interface/src/studio/data.json", "dist/assets/motor.wasm", "dist/assets/aviso.mp3"];
  const payload = gzipSync(JSON.stringify([
    ...await unpackProgram({ payload: packed.payload, manifest: makeManifest(packed.payload, packed.runtime) }),
    ...futuros.map(name => ({ name, data: "WA==" })),
  ]));
  await stageProgram({ appDir, stagedDir, payload, manifest: makeManifest(payload, packed.runtime), channel });
  for (const name of futuros) assert.equal(readFileSync(join(stagedDir, name), "utf8"), "X", name);
});

test("packProgram recusa arquivos indevidos nas pastas do produto e em motores/", async t => {
  for (const badName of [
    "server/motores/outro.py",
    "server/motores/outro.json",
    "server/motores/config.json",
    "server/outro.py",
    "shared/helper.py",
    "server/ia/auth.json",
    "shared/dados.json",
    "interface/src/studio/data.json",
    "dist/assets/config.json",
    "server/config.json",
    "server/motores/binario.exe",
    "motores/outro.txt",
    "motores/palito-historia/motor/index.js",
    "motores/palito-historia/motor/vendor/license-three.txt",
  ]) {
    const { appDir } = montarFixture(t);
    if (badName.toLowerCase() === THREE_LICENSE.toLowerCase()) rmSync(join(appDir, THREE_LICENSE));
    put(join(appDir, badName), "indevido");
    await assert.rejects(packProgram(appDir, VERSION), { code: "structure" }, badName);
  }
});

test("stageProgram recusa arquivo extra em motores/ e troca em conteúdo fixo", async t => {
  {
    const { appDir, stagedDir } = montarFixture(t);
    const packed = await packProgram(appDir, VERSION);
    const manifest = makeManifest(packed.payload, packed.runtime);
    put(join(appDir, "motores/extra.js"), "indevido");
    await assert.rejects(
      stageProgram({ appDir, stagedDir, payload: packed.payload, manifest, channel }),
      { code: "structure" },
    );
    assert.equal(existsSync(stagedDir), false);
  }

  for (const fixedFile of [THREE_LICENSE, "beta_cortes.json", "recursos/cinetic/LICENSE"]) {
    const { appDir, stagedDir } = montarFixture(t);
    const packed = await packProgram(appDir, VERSION);
    const manifest = makeManifest(packed.payload, packed.runtime);
    put(join(appDir, fixedFile), "alterado");
    await assert.rejects(
      stageProgram({ appDir, stagedDir, payload: packed.payload, manifest, channel }),
      { code: "runtime" },
      fixedFile,
    );
    assert.equal(existsSync(stagedDir), false);
  }
});
