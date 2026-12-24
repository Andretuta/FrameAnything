import test from "node:test";
import assert from "node:assert/strict";
import fs, { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { apiTeste, pastaTemporaria } from "./apoioTeste.js";
import { criarBibliotecaVideo } from "./bibliotecaVideo.js";
import { receitasVideo } from "./receitasVideo.js";

const amostras = { "produto-motion": ["projeto/exemplos/vertical.mp4", 0, 5] };
const amostrasFeed = { "produto-motion": ["projeto/exemplos/feed.mp4", 0, 5, "4:5"] };
const vitrinePublica = JSON.parse(readFileSync(new URL("../scripts/distribuicao/vitrine.json", import.meta.url), "utf8"));
const publicas = Object.fromEntries(Object.entries(vitrinePublica).map(([id, f]) => [id, f.formato]));

test("a lista de distribuição cobre exatamente as receitas do editor, sem nomes de arquivos livres", () => {
  assert.equal(Object.keys(publicas).length, 21);
  assert.deepEqual(publicas, Object.fromEntries(receitasVideo.map(e => [e.id, e.formato || "9:16"])));
  for (const id of Object.keys(publicas)) assert.match(id, /^[a-z][a-z0-9-]*$/);
  assert.deepEqual(Object.keys(vitrinePublica).filter(id => vitrinePublica[id].som).sort(),
    ["dublagem", "grupo-direto", "grupo-narrado"]);
});
const gravar = (raiz, rel, conteudo) => {
  mkdirSync(dirname(join(raiz, rel)), { recursive: true });
  writeFileSync(join(raiz, rel), conteudo);
};

// Fixtures falsas: não são vídeos, então uma capa extraída pelo FFmpeg falharia.
function vitrine(t, ids = Object.keys(publicas)) {
  const motion = pastaTemporaria(t);
  for (const id of ids) {
    gravar(motion, id + ".mp4", "video-publico-" + id);
    gravar(motion, id + ".webp", "capa-pronta-" + id);
  }
  return motion;
}

test("as amostras públicas da vitrine servem fora do estúdio, com capa pronta e formato real", async t => {
  const motion = vitrine(t);
  const projeto = pastaTemporaria(t);
  gravar(projeto, amostras["produto-motion"][0].slice("projeto/".length), "amostra-do-dono");
  gravar(projeto, amostrasFeed["produto-motion"][0].slice("projeto/".length), "feed-do-dono");
  const { api, url } = await apiTeste(t, { pastasVideo: { motion, projeto, amostras, amostrasFeed }, aberto: true });
  const catalogo = await (await api("estilos")).json();
  const comVideo = catalogo.estilos.filter(e => e.video);
  assert.deepEqual(comVideo.map(e => e.id).sort(), Object.keys(publicas).sort());
  const texto = JSON.stringify(catalogo);
  assert.ok(!texto.includes(motion) && !texto.includes(".webp") && !texto.includes(".mp4"));
  for (const item of comVideo) {
    assert.equal(item.formato, publicas[item.id]);
    assert.equal(item.duracao, 5);
    assert.equal(item.feed, undefined);
    assert.equal(await (await fetch(url + item.video)).text(), "video-publico-" + item.id);
    const capa = await fetch(url + item.capa);
    assert.equal(capa.status, 200);
    assert.equal(capa.headers.get("content-type"), "image/webp");
    assert.equal(await capa.text(), "capa-pronta-" + item.id);
  }
  // A rede só recebe a amostra pública, nunca o arquivo do dono.
  assert.equal((await api("estilos/produto-motion/video?feed=1")).status, 404);
  assert.equal((await api("estilos/fora-do-catalogo/video")).status, 404);
});

test("no estúdio local a amostra do dono continua valendo e a pública cobre a ausente", async t => {
  const motion = vitrine(t);
  const projeto = pastaTemporaria(t);
  gravar(projeto, amostras["produto-motion"][0].slice("projeto/".length), "amostra-do-dono");
  const { api, url } = await apiTeste(t, { pastasVideo: { motion, projeto, amostras, amostrasFeed } });
  const estilos = (await (await api("estilos")).json()).estilos;
  const produto = estilos.find(e => e.id === "produto-motion");
  assert.equal(await (await fetch(url + produto.video)).text(), "amostra-do-dono");
  const dados = estilos.find(e => e.id === "dados-3d");
  assert.equal(await (await fetch(url + dados.video)).text(), "video-publico-dados-3d");
});

test("sem a vitrine ou com outro nome na pasta, nenhuma receita ganha prévia", async t => {
  const motion = vitrine(t, []);
  gravar(motion, "fora-do-catalogo.mp4", "fora da lista");
  gravar(motion, "grupo-pov.webp", "uma capa sem vídeo");
  const { api } = await apiTeste(t, { pastasVideo: { motion }, aberto: true });
  const catalogo = await (await api("estilos")).json();
  assert.ok(catalogo.estilos.every(e => !e.video && !e.capa));
});

test("sem variáveis não há pasta pessoal; com o mapa indicado a amostra do dono é servida", async t => {
  const nomes = ["PROJETO", "ESTILOS", "TEMP", "EVENTOS", "OFERTAS", "CORTES", "AMOSTRAS"].map(n => "ESTUDIO_VIDEO_" + n);
  const antes = nomes.map(n => [n, process.env[n]]);
  t.after(() => { for (const [n, v] of antes) if (v === undefined) delete process.env[n]; else process.env[n] = v; });
  for (const n of nomes) delete process.env[n];

  const real = fs.realpathSync.native, consultadas = [];
  const espia = t.mock.method(fs.realpathSync, "native", p => { consultadas.push(String(p)); return real(p); });
  const biblioteca = criarBibliotecaVideo({});
  assert.equal(biblioteca.listar().length, receitasVideo.length);
  for (const r of receitasVideo) assert.ok(biblioteca.detalhes(r.id));
  assert.equal(biblioteca.pesquisar({}).disponiveis, 0);
  espia.mock.restore();
  const permitidas = [fileURLToPath(new URL("../", import.meta.url)), join(homedir(), ".codex", "skills")]
    .flatMap(p => { try { return [p, real(p)]; } catch { return [p]; } });
  const dentro = (base, p) => { const r = relative(base, p); return !r.startsWith("..") && !isAbsolute(r); };
  assert.ok(consultadas.length);
  assert.deepEqual(consultadas.filter(p => !permitidas.some(base => dentro(base, p))), []);

  const raiz = pastaTemporaria(t);
  gravar(raiz, "exemplos/vertical.mp4", "amostra-do-dono");
  gravar(raiz, "amostras.json", JSON.stringify({ amostras, amostrasFeed }));
  process.env.ESTUDIO_VIDEO_PROJETO = raiz;
  process.env.ESTUDIO_VIDEO_AMOSTRAS = join(raiz, "amostras.json");
  const { api, url } = await apiTeste(t);
  const { estilos } = await (await api("estilos")).json();
  const produto = estilos.find(e => e.id === "produto-motion");
  assert.equal(await (await fetch(url + produto.video)).text(), "amostra-do-dono");
});
