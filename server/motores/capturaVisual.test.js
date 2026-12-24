import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { novaCena } from "../../interface/src/studio/revisao.js";
import { capturarQuadros, jpegValido, validarCaptura } from "./capturaVisual.js";

const video = (cenas = [novaCena({ id: "a", fonte: "arte", desenho: "onda", segundos: 2, texto: "Arte" })]) => ({
  typography: { fontFamily: "Baloo 2", fontSize: 74, strokeWidth: 0, color: "#fffaf3", highlightColor: "#ffac60" },
  layout: { topoLegendaY: 440, barraTopY: 1370 },
  montagem: { formato: "9:16", fps: 30, cenas, visual: {}, trilha: { id: "t", tipo: "audio" }, volumeTrilha: 1 },
});

test("aceita arte pura, tira a trilha e limita os quadros", () => {
  const v = video();
  const copia = validarCaptura(v, [0, 30, 59]);
  assert.equal(copia.montagem.trilha, null);
  assert.equal(copia.montagem.volumeTrilha, 0);
  assert.ok(v.montagem.trilha, "não altera o original");
  for (const frames of [[], [0, 1, 2, 3, 4, 5], [-1], [1.5], ["0"], [60], undefined])
    assert.throws(() => validarCaptura(v, frames), { status: 400 });
});

test("recusa cena com mídia ou sem arte", () => {
  const midia = novaCena({ id: "m", fonte: "upload", segundos: 2, texto: "x" });
  midia.arquivo = { id: "f", tipo: "video" };
  assert.throws(() => validarCaptura(video([midia]), [0]), { status: 422 });
  assert.throws(() => validarCaptura(video([novaCena({ id: "b", fonte: "arte", segundos: 2 })]), [0]), { status: 422 });
  for (const alteracao of [{arquivo:midia.arquivo}, {segundo:midia.arquivo}, {trilha:midia.arquivo},
    ...["grupo","tela","dupla","video"].map(fonte=>({fonte}))]) {
    const misto = video();
    misto.montagem.cenas.push({...misto.montagem.cenas[0],id:"vizinha",...alteracao});
    assert.throws(() => validarCaptura(misto,[0]), {status:422});
  }
  assert.throws(() => validarCaptura({}, [0]), { status: 422 });
});

test("JPEG puro e dentro do limite", () => {
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0xff, 0xd9]).toString("base64");
  assert.ok(jpegValido(jpg));
  assert.ok(!jpegValido("data:image/jpeg;base64," + jpg));
  assert.ok(!jpegValido(Buffer.from("\x89PNG....").toString("base64")));
  assert.ok(!jpegValido(Buffer.alloc(200 * 1024 + 1, 0xff).toString("base64")));
});

test("cancelado ou sem compositor falha antes de abrir o navegador", async () => {
  const c = new AbortController();
  c.abort();
  await assert.rejects(capturarQuadros({ video: video(), frames: [0], sinal: c.signal }), /cancelada/);
  await assert.rejects(capturarQuadros({ video: video(), frames: [0], sinal: new AbortController().signal,
    dist: fileURLToPath(new URL("./nao-existe", import.meta.url)) }), /compositor/);
});

test("Python: JPEG de até 720 px e 200 KiB, quadro vazio recusado", t => {
  const python = process.platform === "win32" ? "python.exe" : "python3";
  const pasta = fileURLToPath(new URL("./cinetic/", import.meta.url));
  const r = spawnSync(python, ["-I", "-B", "-c", `
import sys, io, base64, os, tempfile
os.chdir(tempfile.gettempdir()); sys.path.insert(0, sys.argv[1])
import captura_visual as c
from PIL import Image
ruido = Image.effect_noise((1080, 1920), 90).convert("RGB")
b = io.BytesIO(); ruido.save(b, "PNG")
d = base64.b64decode(c.jpeg(b.getvalue()))
im = Image.open(io.BytesIO(d))
assert im.format == "JPEG" and max(im.size) == 720 and len(d) <= 200*1024 and "exif" not in im.info
b = io.BytesIO(); Image.new("RGB", (1080, 1920), "#131a2b").save(b, "PNG")
try: c.jpeg(b.getvalue()); raise SystemExit("vazio aceito")
except ValueError as e: assert str(e) == "VAZIO"
cena = {"fonte": "arte", "arquivo": None, "segundo": None}
ok = {"frames": [0], "video": {"montagem": {"formato": "9:16", "cenas": [cena], "trilha": None}}}
c.validar(ok)
for ruim in ({**ok, "frames": [0]*6}, {**ok, "frames": [True]},
             {**ok, "video": {"montagem": {"formato": "9:16", "cenas": [{**cena, "arquivo": {"id": "x"}}]}}}):
    try: c.validar(ruim); raise SystemExit("aceito")
    except ValueError: pass
print("ok")
`, pasta], { encoding: "utf8" });
  if (r.error || /No module named 'PIL'/.test(r.stderr)) return t.skip("Python com Pillow ausente");
  assert.equal(r.stdout.trim(), "ok", r.stderr);
});
