import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ID, blobRelativo, criarSkillsVideo } from "./skillsVideo.js";
import estilosExternos from "./estilosExternos.json" with { type: "json" };
import { apiTeste } from "./apoioTeste.js";
import { contextoSkills } from "./ia/skills.js";
import { vincularSkills } from "./operacoesSkill.js";
import { LIMITES, classificarLicenca, importar, lerFrontmatter, limparTexto, verificar }
  from "../scripts/importar-skills-video.mjs";

const IMPORTADOR = fileURLToPath(new URL("../scripts/importar-skills-video.mjs", import.meta.url));
const CASA = "C:\\Users\\fulano";
const sha = t => createHash("sha256").update(t).digest("hex");
const limites = { ...LIMITES, script: 2000, linha: 300 };

function temporaria(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "skills-video-"));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 3 }));
  // TEMP pode ser um nome curto ou ter outra capitalização no Windows.
  // Intercepte a escrita no mesmo caminho canônico usado pelo importador.
  return fs.realpathSync.native(pasta);
}

function gravar(raiz, rel, conteudo) {
  const arquivo = path.join(raiz, rel);
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  fs.writeFileSync(arquivo, conteudo);
}

const corte = [
  "---", "name: corte", "description: >-", "  Corta vídeos longos", "  em trechos curtos.", "---",
  "# Corte", "Rode `python tools/montar.py` ou `node scripts/cortar.mjs`.", "Veja [fora](../../fora.py).", "",
].join("\n");

// Árvore sintética com o mesmo desenho da biblioteca real: raiz própria, externas
// com repositórios, cópias idênticas, uma cópia em vendor, junção e skills próprias.
function montar(base) {
  const origem = path.join(base, "video-estilos");
  gravar(origem, "SKILL.md", "---\nname: video-estilos\ndescription: \"Biblioteca \\\"mestre\\\" de vídeos\"\n---\n" +
    "Pasta real em D:\\video-estilos\\externas e notas em C:/Users/fulano/OneDrive/x.\nUse `scripts/qa.py`.\n");
  gravar(origem, "scripts/qa.py", "PASTA = 'C:/Users/fulano/Documents/x'\nCHAVE = 'sk-proj-AAAAAAAAAAAAAAAAAAAAAAAA1'\n" +
    "MODELO = '%s:/%s' % (a, b)\n");
  gravar(origem, "scripts/velho.bak", "antigo");
  gravar(origem, "scripts/__pycache__/qa.pyc", Buffer.from([0, 1, 2, 3]));
  const ext = path.join(origem, "externas");
  gravar(ext, "CATALOGO-SKILLS.md", ["| Repo | Skill | Descrição | Arquivo |", "|---|---|---|---|",
    ...["dono__kit/skills/corte/SKILL.md", "dono__kit/skills/copia/SKILL.md", "sem__licenca/skill.md",
      "gpl__kit/SKILL.md", "sumiu__kit/SKILL.md"].map(p => "| x | **y** | z | `repos/" + p + "` |")].join("\n"));
  const kit = path.join(ext, "repos", "dono__kit");
  gravar(kit, "LICENSE", "MIT License\n\nCopyright (c) 2026 Dono\n");
  for (const nome of ["corte", "copia"]) {
    gravar(kit, "skills/" + nome + "/SKILL.md", corte);
    gravar(kit, "skills/" + nome + "/scripts/cortar.mjs", "export const corte = 1;\n");
    gravar(kit, "skills/" + nome + "/scripts/lib.min.js", "var a=1;\n");
    gravar(kit, "skills/" + nome + "/scripts/grande.js", "a\n".repeat(1100));
    gravar(kit, "skills/" + nome + "/scripts/longo.js", "const s = '" + "y".repeat(400) + "';\n");
    gravar(kit, "skills/" + nome + "/scripts/dados.json", "{}");
    gravar(kit, "skills/" + nome + "/scripts/VERSION", "1.0\n");
    gravar(kit, "skills/" + nome + "/scripts/ferramenta", "#!/bin/sh\necho ok\n");
    gravar(kit, "skills/" + nome + "/scripts/node_modules/pkg/index.js", "module.exports = 1;\n");
    gravar(kit, "skills/" + nome + "/tools/montar.py", "print('montar')\n");
  }
  gravar(kit, "Projects/p/vendor/kit/skills/corte/SKILL.md", corte.replace("em trechos curtos.", "em trechos (versão antiga)."));
  gravar(ext, "repos/sem__licenca/skill.md", "# Sem licença\n\nUma skill sem cabeçalho e sem licença conhecida.\n");
  gravar(ext, "repos/gpl__kit/LICENSE", "GNU AFFERO GENERAL PUBLIC LICENSE\nVersion 3\n");
  gravar(ext, "repos/gpl__kit/SKILL.md", "---\nname: Edição rápida\ndescription: Edita com IA.\n---\ntexto\n");
  gravar(ext, "repos/decl__kit/SKILL.md", "---\nname: declarada\nlicense: Apache-2.0\ndescription: |\n  Linha um\n  linha dois\n---\n");
  const fora = path.join(base, "fora-da-raiz");
  gravar(fora, "SKILL.md", "---\nname: intrusa\n---\nNão deve entrar.\n");
  fs.symlinkSync(fora, path.join(kit, "skills", "atalho"), "junction");
  const proprias = path.join(base, "tek", "reel-x");
  gravar(proprias, "SKILL.md", "---\nname: reel-x\ndescription: Skill própria.\n---\nUse `scripts/a.py`.\n");
  gravar(proprias, "scripts/a.py", "print('a')\n");
  const apoio = path.join(base, "codex", "hyper");
  gravar(apoio, "SKILL.md", "---\nname: hyper\n---\n# Curto\n");
  return {
    origem, kit, proprias: [
      { nome: "reel-x", bloco: "proprias", pasta: proprias },
      { nome: "hyper", bloco: "apoio", pasta: apoio },
      { nome: "sumida", bloco: "ausente", pasta: null },
    ],
  };
}

function preparar(t) {
  const base = temporaria(t);
  const fonte = montar(base);
  const destino = path.join(base, "dados", "skills-video");
  const inv = importar({ ...fonte, destino, limites, casa: CASA });
  return { base, destino, inv, ...fonte, repo: criarSkillsVideo({ pasta: destino }) };
}

const porNome = (repo, nome) => repo.listar({ limite: 200 }).itens.find(x => x.nome === nome);
// Há dois itens "corte": o principal e a versão antiga guardada em vendor.
const corteDe = repo => repo.listar({ busca: "trechos curtos" }).itens[0];

test("criar não toca o disco e, sem pacote, a biblioteca fica vazia sem quebrar", t => {
  const pasta = path.join(temporaria(t), "nao-existe");
  const repo = criarSkillsVideo({ pasta });
  assert.equal(fs.existsSync(pasta), false);
  const vazio = { total: 0, encontrados: 0, itens: [], bytes: 0, totalScripts: 0 };
  assert.deepEqual(repo.listar(), vazio);
  assert.deepEqual(repo.listar(null), vazio);
  assert.deepEqual(repo.listar({ busca: "x", offset: 5, limite: 2 }), vazio);
  assert.equal(repo.detalhes("qualquer-1"), null);
  assert.equal(repo.script("qualquer-1", "x-1"), null);
  assert.equal(fs.existsSync(pasta), false);
  const padrao = criarSkillsVideo();
  assert.deepEqual(Object.keys(padrao).sort(), ["detalhes", "estilos", "listar", "script", "versao"]);
  assert.equal(repo.versao(), null);
});

test("importa toda SKILL.md, inclusive em vendor e com nome minúsculo, e confere o catálogo antigo", t => {
  const { inv } = preparar(t);
  assert.equal(inv.skills.encontradas, 9);
  assert.deepEqual(inv.skills.porBloco, { "video-estilos": 1, externas: 6, proprias: 1, apoio: 1 });
  assert.equal(inv.skills.lidas, 9);
  assert.equal(inv.skills.itens, 8);
  assert.equal(inv.skills.copiasIdenticas, 1);
  assert.equal(inv.skills.indiceAntigo, 5);
  assert.deepEqual(inv.skills.foraDoIndiceAntigo, [
    "externas/repos/decl__kit/SKILL.md", "externas/repos/dono__kit/Projects/p/vendor/kit/skills/corte/SKILL.md"]);
  assert.deepEqual(inv.skills.ausentesNoDisco, ["externas/repos/sumiu__kit/SKILL.md"]);
  assert.equal(inv.verificacao.ok, true, JSON.stringify(inv.verificacao));
  assert.equal(inv.aviso.startsWith("2 itens"), true);
});

test("os guias de estilo do catálogo entram com nome em português, licença própria e sem prévia", async t => {
  const base = temporaria(t);
  const { origem, proprias } = montar(base);
  const repos = path.join(origem, "externas", "repos");
  gravar(repos, "doorlessai__explainer-video/LICENSE", "MIT License\n");
  gravar(repos, "doorlessai__explainer-video/styles/vox-halftone/STYLE.md", "# Vox Halftone\nRode `node scripts/x.mjs`.\n");
  gravar(repos, "doorlessai__explainer-video/styles/vox-halftone/scripts/x.mjs", "export const x = 1;\n");
  gravar(repos, "doorlessai__explainer-video/styles/fora-do-catalogo/STYLE.md", "# Fora\n");
  gravar(repos, "artemnovitckii__claude-animation-skills/LICENSE", "MIT License\n");
  gravar(repos, "artemnovitckii__claude-animation-skills/skills/anthropic/SKILL.md", "---\nname: anthropic-look\n---\n# Horizon\n");
  gravar(repos, "lemomo-ai__lemo-opuscar/LICENSE", "The docs are licensed under CC BY-NC 4.0.\n" + "x\n".repeat(2500) +
    "grants a permission to you and the people working with you to read, follow, copy and adapt the docs to make your own films (commercial and client films included).\n");
  gravar(repos, "lemomo-ai__lemo-opuscar/styles/art-deco/STYLE.md", "# Art Deco\n");
  const pastaSkills = path.join(base, "dados", "skills-video");
  const inv = importar({ origem, proprias, destino: pastaSkills, limites, casa: CASA });
  assert.equal(inv.skills.encontradas, 10);
  assert.equal(inv.skills.guiasDeEstilo, 2);
  const repo = criarSkillsVideo({ pasta: pastaSkills });
  assert.equal(repo.estilos().length, 499);
  const novos = repo.estilos().filter(e => e.skillId);
  assert.deepEqual(novos.map(e => [e.id, e.nome, e.licenca]).sort(), [
    ["animacao.anthropic", "Horizonte fixo", "MIT"],
    ["explainer.vox-halftone", "Reportagem com mapa e retícula", "MIT"],
    ["lemo.art-deco", "Art déco", "CC BY-NC (liberada para seus filmes)"]]);
  for (const e of novos) {
    const ficha = repo.detalhes(e.skillId);
    assert.equal(ficha.nome, e.nome);
    assert.equal(ficha.status, "livre");
    assert.deepEqual(ficha.scripts, []);
    assert.equal("doc" in e, false);
    assert.equal(vincularSkills(repo, [e.skillId])[0].nome, e.nome);
  }
  // O identificador continua vindo do nome original, para não soltar fichas já anexadas.
  assert.match(novos.find(e => e.id === "animacao.anthropic").skillId, /^anthropic-look-[a-f0-9]{10}$/);
  assert.equal(repo.listar({ busca: "horizonte fixo" }).encontrados, 1);
  const semGuias = criarSkillsVideo({ pasta: path.join(base, "nada") }).estilos();
  assert.equal(semGuias.length, 499);
  assert.ok(semGuias.every(e => !e.skillId && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/blob\/HEAD\/[^\s"<>]+\.md(#[\w-]+)?$/.test(e.guia)));
  const local = await (await (await apiTeste(t, { pastaSkills })).api("estilos")).json();
  assert.deepEqual(local.novos.filter(e => e.skillId).map(e => e.skillId), novos.map(e => e.skillId));

  const pacotes = path.join(base, "motion_pacotes"), pastasVideo = { motion: path.join(pacotes, "_vitrine") };
  gravar(pacotes, "_externos/previas.json", JSON.stringify({
    "lemo.art-deco": { formato: "16:9", duracao: 4, credito: "Lemomo · CC BY 4.0", fonte: "https://exemplo.test/x.mp4" },
    "explainer.vox-halftone": { formato: "9:16", duracao: 0, credito: "Doorless · MIT" },
    "animacao.anthropic": { formato: "9:16", duracao: 4, credito: "Sem arquivo" },
    "../fora": { formato: "16:9", duracao: 4 } }));
  gravar(pacotes, "fora.webp", "fora");
  for (const arquivo of ["lemo.art-deco.mp4", "lemo.art-deco.webp", "explainer.vox-halftone.webp"])
    gravar(pacotes, "_externos/" + arquivo, arquivo);
  const { api } = await apiTeste(t, { pastaSkills, pastasVideo });
  const comPrevia = new Map((await (await api("estilos")).json()).novos.map(e => [e.id, e]));
  const deco = comPrevia.get("lemo.art-deco"), vox = comPrevia.get("explainer.vox-halftone");
  assert.deepEqual([deco.formato, deco.duracao, deco.credito, "fonte" in deco], ["16:9", 4, "Lemomo · CC BY 4.0", false]);
  assert.equal(await (await api(deco.video.slice("/api/studio/".length))).text(), "lemo.art-deco.mp4");
  assert.equal(await (await api(deco.capa.slice("/api/studio/".length))).text(), "lemo.art-deco.webp");
  assert.equal(vox.video, null);
  assert.equal((await api("estilos/explainer.vox-halftone/video")).status, 404);
  assert.equal("capa" in comPrevia.get("animacao.anthropic"), false);
  assert.equal((await api("estilos/" + encodeURIComponent("../fora") + "/capa")).status, 404);
  const rede = await (await (await apiTeste(t, { pastaSkills, aberto: true })).api("estilos")).json();
  assert.deepEqual(rede.novos, []);
});

test("cada demonstração do repositório tem capa, vídeo e lugar na galeria", () => {
  const pasta = path.join(import.meta.dirname, "..", "motion_pacotes", "_externos");
  const previas = JSON.parse(fs.readFileSync(path.join(pasta, "previas.json"), "utf8"));
  const galeria = fs.readFileSync(path.join(pasta, "README.md"), "utf8");
  const ids = new Set(estilosExternos.map(e => e.id)), esperados = ["README.md", "previas.json"];
  for (const [id, p] of Object.entries(previas)) {
    assert.ok(ids.has(id) && p.credito && p.fonte && galeria.includes(id + ".webp"), id);
    esperados.push(id + ".webp", ...(p.duracao ? [id + ".mp4"] : []));
  }
  assert.deepEqual(fs.readdirSync(pasta).sort(), esperados.sort());
  assert.ok(Object.values(previas).every(p => p.duracao));
  assert.equal(Object.keys(previas).length, ids.size);
});

test("o catálogo de estilos externos não repete nem deixa campos vazios", () => {
  assert.equal(estilosExternos.length, 499);
  for (const campo of ["id", "nome"]) assert.equal(new Set(estilosExternos.map(e => e[campo])).size, 499, campo);
  // Peças do mesmo kit podem dividir um capítulo do guia.
  const guias = estilosExternos.map(e => e.doc).filter(d => !d.includes("#"));
  assert.equal(new Set(guias).size, guias.length);
  for (const e of estilosExternos) {
    for (const campo of ["nome", "original", "area", "resumo"]) assert.ok(e[campo]?.trim(), e.id + "." + campo);
    assert.match(e.doc, /^[\w.-]+__[\w.-]+\/[^\\]+\.md(#[\w-]+)?$/);
    assert.ok(!e.doc.includes("..") && e.cores.every(c => /^#[0-9a-f]{6}$/i.test(c)), e.id);
  }
});

test("registra exceções e só incorpora scripts de código seguros", t => {
  const { inv, repo } = preparar(t);
  const motivos = inv.excecoes.porMotivo;
  const lista = motivo => inv.excecoes.lista.filter(e => e.motivo === motivo).map(e => e.arquivo);
  assert.deepEqual(lista("link ignorado"), ["video-estilos:externas/repos/dono__kit/skills/atalho"]);
  assert.equal(motivos["acima do limite de tamanho"], 2);
  assert.equal(motivos["minificado ou empacotado"], 4);
  assert.equal(motivos["skill própria referenciada ausente"], 1);
  assert.equal(motivos["pasta de dependências ou saída"], 3);
  assert.equal(inv.excecoes.lista.find(e => e.motivo === "referência fora da pasta da skill").detalhe, "../../fora.py");
  assert.deepEqual(inv.naoScripts, { ".bak": 1, ".json": 2, "(sem extensão)": 2 });
  const item = repo.detalhes(corteDe(repo).id);
  assert.deepEqual(item.scripts.map(s => s.nome), ["scripts/cortar.mjs", "scripts/ferramenta", "tools/montar.py"]);
  assert.equal(item.copias, 2);
  assert.equal(item.arquivo, "video-estilos:externas/repos/dono__kit/skills/copia/SKILL.md");
  assert.equal(item.descricao, "Corta vídeos longos em trechos curtos.");
  assert.equal(repo.listar({ busca: "intrusa" }).encontrados, 0);
  assert.equal(inv.scripts.entradas, 5);
  assert.equal(inv.scripts.unicos, 5);
});

test("um script citado por duas skills leva o nome relativo de cada uma", t => {
  const base = temporaria(t);
  const repoRaiz = path.join(base, "origem", "externas", "repos", "dono__duplo");
  gravar(path.join(base, "origem"), "SKILL.md", "---\nname: raiz\n---\n");
  gravar(repoRaiz, "SKILL.md", "---\nname: geral\n---\nRode `skills/a/scripts/s.py`.\n");
  gravar(repoRaiz, "skills/a/SKILL.md", "---\nname: parte\n---\n");
  gravar(repoRaiz, "skills/a/scripts/s.py", "print(1)\n");
  const destino = path.join(base, "pacote");
  importar({ origem: path.join(base, "origem"), destino, limites, casa: CASA });
  const repo = criarSkillsVideo({ pasta: destino });
  const nomes = nome => repo.detalhes(porNome(repo, nome).id).scripts.map(s => s.nome);
  assert.deepEqual(nomes("geral"), ["skills/a/scripts/s.py"]);
  assert.deepEqual(nomes("parte"), ["scripts/s.py"]);
});

test("origem, licença, status e aviso seguem a fonte mais clara", t => {
  const { repo } = preparar(t);
  const ver = nome => {
    const { id } = porNome(repo, nome);
    const { origem, licenca, status, aviso } = repo.detalhes(id);
    return { origem, licenca, status, aviso: !!aviso };
  };
  assert.deepEqual(ver("video-estilos"), { origem: "video-estilos", licenca: "Própria", status: "propria", aviso: false });
  assert.deepEqual(ver("reel-x"), { origem: "Skills próprias", licenca: "Própria", status: "propria", aviso: false });
  assert.deepEqual(ver("hyper"), { origem: "Skills de apoio", licenca: "Desconhecida", status: "desconhecida", aviso: true });
  assert.deepEqual(ver("corte"), { origem: "dono/kit", licenca: "MIT", status: "livre", aviso: false });
  assert.deepEqual(ver("Edição rápida"), { origem: "gpl/kit", licenca: "AGPL-3.0", status: "restrita", aviso: true });
  assert.deepEqual(ver("declarada"), { origem: "decl/kit", licenca: "Apache-2.0", status: "livre", aviso: false });
  assert.deepEqual(ver("sem__licenca"), { origem: "sem/licenca", licenca: "Desconhecida", status: "desconhecida", aviso: true });
  assert.equal(porNome(repo, "sem__licenca").descricao, "Uma skill sem cabeçalho e sem licença conhecida.");
  assert.equal(porNome(repo, "hyper").descricao, "");
  const lista = repo.listar({ limite: 200 }).itens;
  assert.deepEqual(lista.slice(0, 2).map(x => x.status), ["propria", "propria"]);
});

test("o pacote não guarda caminhos absolutos, segredos, binários nem configuração", t => {
  const { base, destino, origem, repo } = preparar(t);
  const indice = fs.readFileSync(path.join(destino, "indice.json"), "utf8");
  for (const proibido of [base, origem, base.replaceAll("\\", "/"), JSON.stringify(base).slice(1, -1), "fulano", "sk-proj-"]) {
    assert.equal(indice.includes(proibido), false, proibido);
  }
  assert.equal(fs.readFileSync(path.join(destino, ".gitignore"), "utf8"), "*\n");
  const raiz = repo.detalhes(porNome(repo, "video-estilos").id);
  assert.equal(raiz.texto.includes("D:\\"), false);
  assert.match(raiz.texto, /Pasta real em \[caminho local\] e notas em ~\/OneDrive\/x\./);
  assert.equal(raiz.descricao, "Biblioteca \"mestre\" de vídeos");
  const qa = repo.script(raiz.id, raiz.scripts[0].id);
  assert.equal(qa.nome, "scripts/qa.py");
  assert.equal(qa.texto, "PASTA = '~/Documents/x'\nCHAVE = '[segredo removido]'\nMODELO = '%s:/%s' % (a, b)\n");
  const item = JSON.parse(indice).itens.find(x => x.id === raiz.id);
  assert.deepEqual(item.ajustes, ["caminhos"]);
  assert.deepEqual(item.scripts[0].ajustes, ["caminhos", "segredos"]);
  assert.equal(item.sha256Fonte, sha(fs.readFileSync(path.join(origem, "SKILL.md"))));
  for (const sub of fs.readdirSync(path.join(destino, "conteudo"))) {
    for (const nome of fs.readdirSync(path.join(destino, "conteudo", sub))) {
      assert.match(nome, /^[a-f0-9]{64}\.txt$/);
      assert.equal(sha(fs.readFileSync(path.join(destino, "conteudo", sub, nome))) + ".txt", nome);
    }
  }
});

test("funciona sem a árvore de origem e em outra pasta, com IDs estáveis e limpeza do que saiu", t => {
  const { base, destino, origem, proprias, repo } = preparar(t);
  const antes = repo.listar({ limite: 200 }).itens.map(x => x.id);
  assert.ok(antes.every(id => ID.test(id)));
  assert.equal(new Set(antes).size, antes.length);
  const copia = path.join(base, "copia-do-pacote");
  fs.cpSync(destino, copia, { recursive: true });
  const reimportado = importar({ origem, proprias, destino, limites, casa: CASA });
  assert.deepEqual(criarSkillsVideo({ pasta: destino }).listar({ limite: 200 }).itens.map(x => x.id), antes);
  assert.equal(reimportado.verificacao.ok, true);
  fs.rmSync(path.join(origem, "externas", "repos", "gpl__kit"), { recursive: true });
  assert.throws(() => importar({ origem, proprias, destino, limites, casa: CASA }), /redução/);
  assert.equal(repo.listar().total, antes.length);
  const menor = importar({ origem, proprias, destino, limites, casa: CASA, permitirReducao: true });
  assert.equal(menor.skills.itens, 7);
  assert.equal(menor.verificacao.ok, true, JSON.stringify(menor.verificacao));
  // O mesmo leitor já aberto percebe o índice novo sem reiniciar.
  assert.equal(repo.listar({ busca: "edicao" }).encontrados, 0);
  fs.rmSync(origem, { recursive: true, force: true });
  for (const pasta of [destino, copia]) {
    const r = criarSkillsVideo({ pasta });
    const { id } = corteDe(r);
    const d = r.detalhes(id);
    assert.match(d.texto, /^---\nname: corte/);
    assert.equal(r.script(id, d.scripts[0].id).texto, "export const corte = 1;\n");
  }
});

test("listar busca sem acento, pagina com limites e resume os totais", t => {
  const { repo, inv } = preparar(t);
  const tudo = repo.listar({ limite: 200 });
  assert.equal(tudo.total, 8);
  assert.equal(tudo.totalScripts, 5);
  assert.equal(tudo.bytes, inv.bytes.gravados);
  assert.deepEqual(Object.keys(tudo.itens[0]).sort(), ["categoria", "descricao", "id", "licenca", "nome", "origem", "scripts", "status"]);
  assert.equal(repo.listar({ busca: "EDIÇÃO" }).itens[0].nome, "Edição rápida");
  assert.equal(repo.listar({ busca: "edicao ia" }).encontrados, 1);
  assert.equal(repo.listar({ busca: "edicao inexistente" }).encontrados, 0);
  assert.equal(repo.listar({ busca: "dono/kit" }).encontrados, 2);
  assert.equal(repo.listar({ busca: ["corte"] }).encontrados, 8);
  assert.equal(repo.listar().itens.length, 8);
  assert.equal(repo.listar({ limite: 0 }).itens.length, 1);
  assert.equal(repo.listar({ limite: "abc" }).itens.length, 8);
  assert.equal(repo.listar({ limite: 3, offset: -4 }).itens[0].id, tudo.itens[0].id);
  assert.deepEqual(repo.listar({ limite: 3, offset: "2" }).itens.map(x => x.id), tudo.itens.slice(2, 5).map(x => x.id));
  const fim = repo.listar({ offset: 99 });
  assert.equal(fim.itens.length, 0);
  assert.equal(fim.encontrados, 8);
});

test("detalhes e script recusam IDs inválidos e conteúdo alterado ou fora do pacote", t => {
  const { base, destino, repo } = preparar(t);
  const { id } = corteDe(repo);
  const d = repo.detalhes(id);
  for (const ruim of ["../indice", "..", "", "A-B", "a/b", null, 123, {}, id + "\n"]) {
    assert.equal(repo.detalhes(ruim), null);
    assert.equal(repo.script(id, ruim), null);
    assert.equal(repo.script(ruim, d.scripts[0].id), null);
  }
  assert.equal(repo.script(id, "nao-existe-1"), null);
  const indice = JSON.parse(fs.readFileSync(path.join(destino, "indice.json"), "utf8"));
  const blob = path.join(destino, blobRelativo(indice.itens.find(x => x.id === id).sha256));
  const original = fs.readFileSync(blob);
  fs.writeFileSync(blob, Buffer.from(original.toString("utf8").replace("corte", "CORTE")));
  assert.equal(repo.detalhes(id), null);
  const falha = verificar(destino);
  assert.equal(falha.ok, false);
  assert.match(falha.problemas.join("\n"), /instruções ausentes ou alteradas/);
  fs.writeFileSync(blob, original);
  assert.notEqual(repo.detalhes(id), null);
  // Uma junção dentro do pacote não leva a leitura para fora dele, mesmo com hash certo.
  const sub = path.dirname(blob);
  const fora = path.join(base, "fora-do-pacote");
  fs.cpSync(sub, fora, { recursive: true });
  fs.rmSync(sub, { recursive: true });
  fs.symlinkSync(fora, sub, "junction");
  assert.equal(repo.detalhes(id), null);
});

test("índice ilegível, de outro formato ou com itens inválidos não derruba a biblioteca", t => {
  const pasta = temporaria(t);
  const repo = criarSkillsVideo({ pasta });
  const arquivo = path.join(pasta, "indice.json");
  fs.writeFileSync(arquivo, "{ quebrado");
  assert.equal(repo.listar().total, 0);
  assert.equal(repo.detalhes("a-1"), null);
  fs.writeFileSync(arquivo, JSON.stringify({ formato: "outro/9", itens: [] }));
  assert.equal(repo.listar().total, 0);
  const bom = { id: "ok-1", nome: "ok", sha256: "a".repeat(64), bytes: 1, scripts: [] };
  fs.writeFileSync(arquivo, JSON.stringify({ formato: "skills-video/1", itens: [
    bom, { ...bom }, { ...bom, id: "../x" }, { ...bom, id: "b-1", sha256: "z" }, { ...bom, id: "c-1", bytes: -1 },
    { ...bom, id: "d-1", scripts: [{ id: "s-1", nome: "x", sha256: "b".repeat(64), bytes: 1 }, { id: "s-1", nome: "y", sha256: "b".repeat(64), bytes: 1 }] },
    null, "texto", { ...bom, id: "e-1", status: "inventado", nome: 5 },
  ] }));
  const lista = repo.listar();
  assert.deepEqual(lista.itens.map(x => [x.id, x.status]), [["ok-1", "desconhecida"]]);
  assert.equal(repo.detalhes("ok-1"), null);
  assert.equal(verificar(pasta).ok, false);
  assert.deepEqual(verificar(path.join(pasta, "nada")).problemas, ["indice.json ausente ou ilegível"]);
});

test("limparTexto troca caminhos pessoais e segredos sem mexer em URLs nem marcadores", () => {
  const { texto, ajustes } = limparTexto([
    "C:\\Users\\fulano\\x e C:/users/FULANO/y e /c/Users/beltrano/z e /home/ciclano/w e /Users/maria/q",
    "F:\\dados\\a b e `E:/ferramentas/py.exe` e https://site.com/home/joao e '%s:/x' e http://x.com/C:/y",
    "token = 'abc123def456ghi' e api_key: \"YOUR_API_KEY_123456\" e AKIAABCDEFGHIJKLMNOP",
    "-----BEGIN RSA PRIVATE KEY-----\nMIIE\n-----END RSA PRIVATE KEY-----",
  ].join("\n"), CASA);
  assert.equal(texto, [
    "~\\x e ~/y e ~/z e ~/w e ~/q",
    "[caminho local] b e `[caminho local]` e https://site.com/home/joao e '%s:/x' e http://x.com/C:/y",
    "token = '[segredo removido]' e api_key: \"YOUR_API_KEY_123456\" e [segredo removido]",
    "[segredo removido]",
  ].join("\n"));
  assert.deepEqual(ajustes, ["caminhos", "segredos"]);
  assert.deepEqual(limparTexto("/home/fulano/x", "/home/fulano"), { texto: "~/x", ajustes: ["caminhos"] });
  assert.deepEqual(limparTexto("nada a trocar", CASA), { texto: "nada a trocar", ajustes: [] });
});

test("lerFrontmatter entende aspas, blocos, várias linhas, CRLF e BOM", () => {
  assert.deepEqual(lerFrontmatter("sem cabeçalho"), {});
  assert.deepEqual(lerFrontmatter("\uFEFF---\r\nname: a\r\ndescription: 'It''s ok'\r\n---\r\ncorpo"),
    { name: "a", description: "It's ok" });
  assert.deepEqual(lerFrontmatter("---\nname: \"b \\\"c\\\"\"\ndescription: \"quebra\n  em duas\"\nlicense: MIT\n---\n"),
    { name: "b \"c\"", description: "quebra em duas", license: "MIT" });
  assert.deepEqual(lerFrontmatter("---\ndescription: |\n  um\n\n  dois\nmetadata:\n  autor: x\nname: d\n---\n"),
    { description: "um dois", metadata: "autor: x", name: "d" });
  assert.deepEqual(lerFrontmatter("---\ndescription: comeca\n  e continua\nname: e\nname: repetido\n---"),
    { description: "comeca e continua", name: "e" });
  assert.deepEqual(lerFrontmatter("---\ndescription: \"sem fecho\nname: f\n---\n"), { description: "sem fecho name: f" });
});

test("classificarLicenca reconhece os textos e declarações usuais", () => {
  const casos = {
    "MIT License\nCopyright": "MIT/livre", "Permission is hereby granted, free of charge, to any person": "MIT/livre",
    "Apache License\nVersion 2.0": "Apache-2.0/livre", "Apache-2.0": "Apache-2.0/livre",
    "GNU AFFERO GENERAL PUBLIC LICENSE": "AGPL-3.0/restrita", "GPL-3.0-only": "GPL/restrita",
    "Creative Commons Attribution-NonCommercial 4.0": "CC BY-NC/restrita", "CC0 1.0 Universal": "CC0-1.0/livre",
    "CC-BY-4.0": "CC BY/livre", "PolyForm Noncommercial License 1.0.0": "PolyForm NC/restrita",
    "Remotion License": "Remotion License/restrita", "Proprietary. LICENSE.txt has complete terms": "Proprietária/restrita",
    "BSD-3-Clause": "BSD/livre", "This is free and unencumbered software": "Unlicense/livre", "ISC": "ISC/livre",
  };
  for (const [texto, esperado] of Object.entries(casos)) {
    const r = classificarLicenca(texto);
    assert.equal(r && r.licenca + "/" + r.status, esperado, texto);
  }
  for (const nada of ["", null, undefined, "Complete terms in LICENSE.txt"]) assert.equal(classificarLicenca(nada), null);
});

test("a linha de comando importa, confere e recusa destino dentro da origem", t => {
  const base = temporaria(t);
  const { origem } = montar(base);
  const casa = path.join(base, "casa");
  fs.mkdirSync(casa);
  const env = { ...process.env, USERPROFILE: casa, HOME: casa, ESTUDIO_VIDEO_PROJETO: path.join(base, "projeto-vazio"),
    ESTUDIO_VIDEO_ESTILOS: path.join(base, "nao-existe") };
  const rodar = (...args) => spawnSync(process.execPath, [IMPORTADOR, ...args], { cwd: base, env, encoding: "utf8", windowsHide: true });
  const destino = path.join(base, "pacote");
  const simular = rodar("--simular", "--origem", origem, "--destino", destino);
  assert.equal(simular.status, 0);
  assert.match(simular.stdout, /Nenhum arquivo foi gravado/);
  assert.equal(fs.existsSync(destino), false);
  const ok = rodar("--origem", origem, "--destino", destino);
  assert.equal(ok.status, 0, ok.stderr + ok.stdout);
  assert.match(ok.stdout, /Pacote gravado em pacote/);
  assert.match(ok.stdout, /SKILL\.md encontradas: 7 \(video-estilos 1, externas 6\)/);
  assert.match(ok.stdout, /Verificação: ok/);
  assert.equal(ok.stdout.includes(base), false);
  assert.equal(rodar("--verificar", "--destino", destino).status, 0);
  assert.equal(rodar("--verificar", "--destino", path.join(base, "vazio")).status, 1);
  const semOrigem = rodar("--destino", destino);
  assert.equal(semOrigem.status, 1);
  assert.match(semOrigem.stderr, /Não encontrei a pasta video-estilos/);
  const dentroDaOrigem = rodar("--origem", origem, "--destino", path.join(origem, "pacote"));
  assert.equal(dentroDaOrigem.status, 1);
  assert.match(dentroDaOrigem.stderr, /O destino não pode ficar dentro das pastas de origem/);
  assert.equal(fs.existsSync(path.join(origem, "pacote")), false);
});

test("a busca inclui o nome em português, o nome original e os scripts", t => {
  const base = temporaria(t);
  const origem = path.join(base, "origem");
  const pasta = path.join(base, "pacote");
  gravar(origem, "SKILL.md", "---\nname: reel-feed-nativo-br\n---\nDireção de cena");
  gravar(origem, "scripts/decupagem.ps1", "Write-Output 'Cena'\n");
  importar({ origem, destino: pasta });
  const repo = criarSkillsVideo({ pasta });
  for (const busca of ["ofertas no feed brasileiro", "reel-feed-nativo-br", "decupagem.ps1"]) {
    assert.equal(repo.listar({ busca }).encontrados, 1, busca);
  }
});

test("aceita código-fonte legível e scripts compartilhados do mesmo repositório, sem trazer o aplicativo", t => {
  const base = temporaria(t);
  const origem = path.join(base, "origem");
  const pasta = path.join(base, "pacote");
  const kit = path.join(origem, "externas/repos/dono__projeto");
  gravar(origem, "SKILL.md", "# Guia");
  gravar(kit, "skills/abertura/SKILL.md", [
    "---", "name: abertura", "---", "../../lib/a.sh", "../recorte/scripts/b.ts", "../../src/app.tsx",
    "../../node_modules/scripts/instalar.js", "../../../vizinho/scripts/terceiro.ts", "../../.private/scripts/secreto.ts",
    "../../lib/d.js", "../../lib/scripts/sem-acesso.py", "../../lib/atalho.sh",
  ].join("\n"));
  gravar(kit, "lib/a.sh", "echo teste");
  gravar(kit, "lib/d.js", "export const a = 5;");
  gravar(kit, "skills/recorte/scripts/b.ts", "export const b = 1;");
  gravar(kit, "src/app.tsx", "export const App = null;");
  gravar(kit, "node_modules/scripts/instalar.js", "0");
  gravar(kit, ".private/scripts/secreto.ts", "0");
  gravar(path.dirname(kit), "vizinho/scripts/terceiro.ts", "0");
  gravar(kit, "skills/abertura/scripts/grande.js", "// Função legível em várias linhas.\n".repeat(18000));
  const alvo = path.join(base, "outra-pasta");
  gravar(alvo, "sem-acesso.py", "0");
  fs.symlinkSync(alvo, path.join(kit, "lib/scripts"), "junction");
  const inv = importar({ origem, destino: pasta });
  assert.equal(inv.verificacao.ok, true);
  const repo = criarSkillsVideo({ pasta });
  const d = repo.detalhes(porNome(repo, "abertura").id);
  assert.deepEqual(d.scripts.map(s => s.nome), ["../../lib/a.sh", "../../lib/d.js", "../recorte/scripts/b.ts", "scripts/grande.js"]);
  assert.equal(repo.script(d.id, d.scripts[0].id).texto, "echo teste");
});

test("a limpeza conserva expressões regulares, comandos e pastas do sistema em scripts públicos", () => {
  const original = 're.findall(r"I:\\s+(-?[\\d.]+|-inf) LUFS", err)\nC:\\Program Files\\Chrome\\'
    + "\nset PATH=C:\\Windows\\System32;%PATH%\nc ? a:/re/.test(s) : b";
  const chaveTeste = "valorSomenteDeTeste123";
  const r = limparTexto(original + '\nX_API_KEY="' + chaveTeste + '"\nC:/Users/fulano/Documents', CASA, false);
  assert.equal(r.texto, original + '\nX_API_KEY="[segredo removido]"\n~/Documents');
});

test("descobre scripts aninhados e de repositório sem atravessar outra skill", t => {
  const base = temporaria(t);
  const origem = path.join(base, "origem");
  const pasta = path.join(base, "destino");
  const kit = path.join(origem, "externas/repos/p__kit");
  gravar(origem, "SKILL.md", "# Guia");
  gravar(origem, "modelos/cena.py", "print(2)");
  gravar(origem, "references/nota.md", "Texto de referência");
  gravar(kit, "SKILL.md", "Guia do kit");
  gravar(kit, "skills/motion/SKILL.md", "---\nname: movimento\n---\nnode sims/capture.mjs\nnode bin/ausente.mjs\nExcerto de src/view.tsx.");
  gravar(kit, "sims/capture.mjs", "export const a = 1;");
  gravar(kit, "src/view.tsx", "export const app = 1;");
  gravar(kit, "skills/motion/xyz/scripts/minha.py", "print(1)");
  gravar(kit, "skills/motion/xyz/scripts/legivel.py", "# rotina em várias linhas\n".repeat(20) + "#" + "a".repeat(305));
  gravar(kit, "skills/motion/xyz/scripts/binario.js", Buffer.from([255,0,250]));
  gravar(kit, "skills/motion/xyz/scripts/.oculto.py", "0");
  gravar(kit, "skills/motion/templates/SKILL.md", "---\nname: modelo\n---\nModelo");
  gravar(kit, "skills/motion/templates/scripts/max.py", "print(3)");
  const inv = importar({ origem, destino: pasta, limites });
  assert.equal(inv.verificacao.ok, true);
  const repo = criarSkillsVideo({ pasta });
  const nomes = nome => repo.detalhes(porNome(repo, nome).id).scripts.map(s => s.nome);
  assert.deepEqual(nomes("video-estilos"), ["modelos/cena.py"]);
  assert.deepEqual(nomes("movimento"), ["../../sims/capture.mjs", "xyz/scripts/legivel.py", "xyz/scripts/minha.py"]);
  assert.deepEqual(nomes("modelo"), ["scripts/max.py"]);
  assert.deepEqual(nomes("p__kit"), []);
  assert.equal(inv.excecoes.porMotivo["binário ou fora de UTF-8"], 1);
  assert.equal(inv.excecoes.porMotivo["arquivo oculto ou de configuração"], 1);
  assert.ok(inv.excecoes.lista.some(e => e.detalhe === "bin/ausente.mjs" && e.existe === false));
});

test("licença proprietária mantém só a ficha. Leitor recusa texto mesmo com índice antigo", t => {
  const base = temporaria(t);
  const origem = path.join(base, "origem");
  const pasta = path.join(base, "destino");
  const kit = path.join(origem, "externas/repos/p__kit");
  gravar(origem, "SKILL.md", "# Guia");
  gravar(kit, "LICENSE", "Proprietary and confidential. All rights reserved.");
  gravar(kit, "exemplo/SKILL.md", "Conteúdo que não deve aparecer.");
  gravar(kit, "exemplo/scripts/x.py", "print(234)");
  const inv = importar({ origem, destino: pasta });
  const repo = criarSkillsVideo({ pasta });
  assert.equal(inv.verificacao.ok, true);
  const id = porNome(repo, "exemplo").id;
  const d = repo.detalhes(id);
  assert.equal(d.status, "bloqueada");
  assert.match(d.aviso, /licença/i);
  assert.equal(d.github, undefined);
  assert.equal(d.texto, "");
  assert.deepEqual(d.scripts, []);
  assert.equal(inv.bytes.gravados, Buffer.byteLength("# Guia"));
  assert.doesNotMatch(fs.readFileSync(path.join(pasta, "indice.json"), "utf8"), /Conteúdo que/);
  gravar(origem, "externas/INDICE.md", "| [origem/real](https://github.com/origem/real) (`repos/p__kit`) |");
  importar({ origem, destino: pasta });
  assert.equal(repo.detalhes(id).github, "origem/real");
  assert.equal(repo.detalhes(id).origem, "origem/real");
  const antigo = JSON.parse(fs.readFileSync(path.join(pasta, "indice.json"), "utf8"));
  const salvo = antigo.itens.find(i => i.status === "propria");
  Object.assign(salvo, { status: "restrita", licenca: "Proprietária" });
  gravar(pasta, "indice.json", JSON.stringify(antigo));
  assert.equal(repo.detalhes(salvo.id).texto, "");
});

test("reimportação protege destinos alheios, .gitignore e o pacote de uma origem incompleta", t => {
  const { base, origem, destino, proprias, repo } = preparar(t);
  const reservado = path.join(base, "outro");
  gravar(reservado, ".gitignore", "privado\n");
  assert.throws(() => importar({ origem, destino: reservado }), /destino/i);
  assert.equal(fs.readFileSync(path.join(reservado, ".gitignore"), "utf8"), "privado\n");
  gravar(destino, ".gitignore", "*\n# meu arquivo\n");
  importar({ origem, proprias, destino, limites, casa: CASA });
  assert.equal(fs.readFileSync(path.join(destino, ".gitignore"), "utf8"), "*\n# meu arquivo\n");
  const total = repo.listar().total;
  fs.renameSync(path.join(origem, "externas"), path.join(base, "indisponivel"));
  assert.throws(() => importar({ origem, proprias, destino, permitirReducao: true }), /externas/);
  assert.equal(repo.listar().total, total);
});

test("índice incompleto durante a gravação não substitui a biblioteca em uso", t => {
  const { origem, destino, proprias } = preparar(t);
  const antes = fs.readFileSync(path.join(destino, "indice.json"));
  const parcial = path.join(destino, "indice.json.tmp");
  const escrever = fs.writeFileSync;
  const interceptar = t.mock.method(fs, "writeFileSync", (arquivo, dados, opcoes) =>
    escrever(arquivo, arquivo === parcial ? "{" : dados, opcoes));
  assert.throws(() => importar({ origem, destino, proprias, limites, casa: CASA }), /anterior preservado/);
  interceptar.mock.restore();
  assert.deepEqual(fs.readFileSync(path.join(destino, "indice.json")), antes);
  assert.equal(fs.existsSync(parcial), false);
  assert.equal(verificar(destino).ok, true);
});

test("conferência recusa uma estrutura inválida e arquivos sem uso sem lançar exceção", t => {
  const { destino } = preparar(t);
  gravar(destino, "conteudo/ff/solto.txt", "isolado");
  assert.match(verificar(destino).problemas.join(" "), /arquivos sem uso/);
  const arquivo = path.join(destino, "indice.json");
  const dados = JSON.parse(fs.readFileSync(arquivo));
  dados.itens[0].scripts = {};
  fs.writeFileSync(arquivo, JSON.stringify(dados));
  assert.equal(verificar(destino).ok, false);
});

test("uma cópia livre do mesmo conteúdo proprietário permanece só como ficha, em qualquer ordem", t => {
  for (const [original, espelho] of [["a__autor","z__copia"], ["z__autor","a__copia"]]) {
    const base = temporaria(t);
    const origem = path.join(base, "origem");
    const pasta = path.join(base, "destino");
    gravar(origem, "SKILL.md", "# Guia");
    const restrito = "---\nname: interno\n---\nTexto privado da coleção.";
    for (const r of [original, espelho]) {
      const kit = path.join(origem, "externas/repos", r);
      gravar(kit, "LICENSE", r === original ? "Proprietary" : "MIT License");
      gravar(kit, "manual/SKILL.md", restrito);
      gravar(kit, "manual/scripts/x.py", "print('material privado')");
    }
    const inv = importar({ origem, destino: pasta });
    const repo = criarSkillsVideo({ pasta });
    assert.equal(inv.verificacao.ok, true);
    assert.equal(repo.listar({uso: "chat"}).encontrados, 1);
    const [item] = repo.listar({uso: "ficha"}).itens;
    const d = repo.detalhes(item.id);
    assert.equal(d.copias, 2);
    assert.equal(d.origem, original.replace("__","/"));
    assert.equal(d.texto, "");
    assert.deepEqual(d.scripts, []);
    assert.equal(inv.bytes.gravados, Buffer.byteLength("# Guia"));
    assert.equal(fs.existsSync(path.join(pasta,blobRelativo(sha(restrito)))), false);
    assert.doesNotMatch(fs.readFileSync(path.join(pasta,"indice.json"), "utf8"), /privado|interno/);
  }
});

test("declarações explícitas de reserva de direitos recebem só ficha e não se sobrepõem a BSD", () => {
  for (const frase of ["All rights reserved.", "Todos os direitos reservados.", "No license is granted."]) {
    assert.equal(classificarLicenca(frase)?.licenca, "Proprietária");
  }
  assert.equal(classificarLicenca("All rights reserved.\nRedistribution and use in source and binary forms").licenca, "BSD");
});

test("reimportar sem uma única fonte própria ou de apoio exige intenção explícita", t => {
  for (const indice of [0,1]) {
    const base = temporaria(t);
    const {origem, proprias} = montar(base);
    const destino = path.join(base, "pacote");
    for (let i=0; i<16; i++) gravar(origem, "externas/repos/a__mais/" + i + "/SKILL.md", "Mais " + i);
    const opcoes = {origem, destino, proprias, limites, casa: CASA};
    const total = importar(opcoes).skills.itens;
    const anterior = fs.readFileSync(path.join(destino, "indice.json"));
    const indisponivel = proprias[indice];
    if (!indice) proprias[0] = {...indisponivel, bloco: "ausente", pasta: null};
    else fs.renameSync(path.join(indisponivel.pasta, "SKILL.md"), path.join(indisponivel.pasta, "ausente.md"));
    assert.throws(() => importar(opcoes), /anterior preservado.*permitir-reducao/i);
    assert.deepEqual(fs.readFileSync(path.join(destino,"indice.json")), anterior);
    assert.equal(verificar(destino).ok,true);
    const nova = importar({...opcoes, permitirReducao:true});
    assert.equal(nova.skills.itens, total-1);
    assert.equal(nova.skills.removidos.length, 1);
    assert.deepEqual(nova.skills.fontesRemovidas, [indisponivel.bloco + ":" + indisponivel.nome + "/SKILL.md"]);
  }
});

test("o inventário registra o que saiu mesmo abaixo do limite de dez por cento", t => {
  const base = temporaria(t);
  const origem = path.join(base, "origem");
  const destino = path.join(base, "destino");
  for (let i=0; i<21; i++) gravar(origem, "externas/repos/p__kit/" + i + "/SKILL.md", "Exemplo " + i);
  importar({origem, destino});
  const repo = criarSkillsVideo({pasta:destino});
  const saiu = porNome(repo, "7").id;
  fs.renameSync(path.join(origem,"externas/repos/p__kit/7"),path.join(base,"anterior"));
  const inv = importar({origem,destino});
  assert.deepEqual(inv.skills.removidos, [saiu]);
  assert.deepEqual(inv.skills.fontesRemovidas, ["video-estilos:externas/repos/p__kit/7/SKILL.md"]);
  assert.equal(verificar(destino).ok,true);
});

test("preserva código, rotas e pastas de sistema e avisa quais textos foram ajustados", t => {
  const { repo } = preparar(t);
  const d = repo.detalhes(porNome(repo,"video-estilos").id);
  assert.deepEqual(d.ajustes, ["caminhos"]);
  assert.deepEqual(repo.script(d.id,d.scripts[0].id).ajustes, ["caminhos","segredos"]);
  const codigo = 're.findall(r"I:\\s+(-?[\\d.]+|-inf) LUFS", err)\nC:\\Program Files\\Chrome\\\n'
    + 'set PATH=C:\\Windows\\System32;%PATH%\nc ? a:/re/.test(s) : b\napp.get("/home/about", h)\n'
    + '"C:\\\\Users\\\\Public\\\\Desktop"\nC:/Users/Public/Documents\nC:/Program Files (x86)/Editor\n';
  const r = limparTexto(codigo + "D:\\clientes\\oferta\\privado\nC:/Users/fulano/arquivo", CASA);
  assert.equal(r.texto, codigo + "[caminho local]\n~/arquivo");
});

test("a primeira importação pode ser repetida se falhar antes de publicar o índice", t => {
  const { origem } = preparar(t);
  const destino = path.join(temporaria(t), "primeiro-pacote");
  const renomear = fs.renameSync;
  const mock = t.mock.method(fs, "renameSync", (de, para) => {
    if (para === path.join(destino, "indice.json")) throw new Error("interrupção inicial");
    return renomear(de, para);
  });
  assert.throws(() => importar({origem, destino}), /interrupção inicial/);
  mock.mock.restore();
  assert.deepEqual(fs.readdirSync(destino), []);
  assert.equal(importar({origem, destino}).verificacao.ok, true);
});

test("uma atualização interrompida ou concorrente preserva os arquivos da versão em uso", t => {
  const {origem, destino, proprias} = preparar(t);
  const opcoes = {origem, destino, proprias, limites, casa:CASA};
  const antigo = fs.readFileSync(path.join(destino,"indice.json"));
  gravar(origem, "externas/repos/p__novo/SKILL.md", "Entrada nova");
  for (const nome of ["indice.json.tmp",".importando"]) {
    gravar(destino,nome,"outra operação");
    assert.throws(() => importar(opcoes), /em andamento|interrompida/i);
    assert.equal(fs.readFileSync(path.join(destino,nome),"utf8"),"outra operação");
    fs.unlinkSync(path.join(destino,nome));
    assert.equal(verificar(destino).ok,true);
  }
  const renomear = fs.renameSync;
  const mock = t.mock.method(fs,"renameSync", (de,para) => {
    if (para===path.join(destino,"indice.json")) throw new Error("interrupção simulada");
    return renomear(de,para);
  });
  assert.throws(() => importar(opcoes), /interrupção simulada/);
  mock.mock.restore();
  assert.equal(verificar(destino).ok,true);
  assert.deepEqual(fs.readFileSync(path.join(destino,"indice.json")),antigo);
  assert.equal(fs.existsSync(path.join(destino,".importando")), false);
  assert.equal(importar(opcoes).verificacao.ok,true);
});

test("o importador não trava com uma palavra de quase 1 MiB e mantém a referência seguinte", t => {
  const base = temporaria(t);
  const origem = path.join(base, "origem");
  const destino = path.join(base, "pacote");
  gravar(origem, "SKILL.md", "Guia");
  gravar(origem, "externas/repos/t__kit/SKILL.md", "a".repeat(1000000) + "\nnode lib/teste.js");
  gravar(origem, "externas/repos/t__kit/lib/teste.js", "console.log(1)");
  const r = spawnSync(process.execPath, [IMPORTADOR, "--origem", origem, "--destino", destino], {
    timeout: 8000, windowsHide: true, cwd: base, encoding: "utf8",
    env: {...process.env, HOME: base, USERPROFILE: base, ESTUDIO_VIDEO_PROJETO: base},
  });
  assert.equal(r.status, 0, r.error?.message || r.stderr);
  assert.equal(criarSkillsVideo({pasta: destino}).listar().totalScripts, 1);
});

test("o bloco das skills anexadas leva só metadados e cabe em 1024 caracteres", t => {
  const repo = criarSkillsVideo({ pasta: temporaria(t), incluirCinetic: true });
  const lista = vincularSkills(repo, ["cinetic-studio", "cinetic"]);
  const bloco = contextoSkills(lista);
  assert.ok(bloco.startsWith("<skills-anexadas>\n") && bloco.endsWith("\n</skills-anexadas>"));
  for (const v of lista) assert.ok(bloco.includes(v.id) && bloco.includes(v.nome) && bloco.includes(v.revisao.slice(0, 12)), v.id);
  assert.ok(bloco.includes("efeito"));
  assert.equal(bloco.includes(repo.detalhes("cinetic-studio").texto.slice(0, 60)), false);
  assert.equal(contextoSkills([]), "");
  const en = contextoSkills(lista,"en");
  assert.match(en,/user/i);
  assert.match(en,/version /);
  assert.match(en,/capabilities.*efeito/);
  assert.match(en,/reference only/);
  assert.doesNotMatch(en,/Referências|só consulta|versão/);
  const longo = Array.from({ length: 3 }, (_, i) => ({ id: "skill-" + i + "x".repeat(90), nome: "Nome <b>" + "n".repeat(120),
    licenca: "MIT", revisao: "r".repeat(64), operacoes: Array.from({ length: 16 }, (_, j) => "op" + j + "y".repeat(50)) }));
  const cheio = contextoSkills(longo);
  assert.ok(cheio.length <= 1024 && cheio.endsWith("\n</skills-anexadas>"), cheio.length);
  assert.equal([...cheio.matchAll(/skill-\d/g)].length, 3);
  assert.equal(cheio.includes("<b>"), false);
  assert.ok(contextoSkills(longo, "en").length <= 1024);
});

test("a versão e as operações aparecem até para nomes compridos e o contexto recusa excesso", () => {
  const lista = Array.from({length:3}, (_,i) => ({id:String(i)+"a".repeat(119),nome:"n".repeat(180),
    operacoes:["efeito"],revisao:"abcdef123456"}));
  const bloco = contextoSkills(lista);
  assert.ok(bloco.length<=1024);
  for (const v of lista) assert.ok(bloco.includes(v.id));
  for (const s of ["abcdef123456","efeito","nnnn"]) assert.equal(bloco.split(s).length>=4,true,s);
  assert.equal(contextoSkills(Array(2000).fill(lista[0])), "");
});

test("a ficha só anuncia operações verificadas quando a aplicação de skills está ligada", async t => {
  const repo = criarSkillsVideo({ pasta: temporaria(t), incluirCinetic:true });
  const sem = await apiTeste(t, {skillsVideo:repo});
  const com = await apiTeste(t, {skillsVideo:repo, recursosProducao:{skills:true}});
  const adulterada = await apiTeste(t, {skillsVideo:{
    detalhes:id => ({...repo.detalhes(id),status:"desconhecida",operacoes:["efeito"]}),
  }, recursosProducao:{skills:true}});
  const ficha = async (a, id="cinetic-studio") => (await a.api("skills/"+id)).json();
  assert.equal("operacoes" in await ficha(sem),false);
  assert.deepEqual((await ficha(com)).operacoes,["efeito"]);
  assert.deepEqual((await ficha(com,"cinetic")).operacoes,[]);
  assert.deepEqual((await ficha(adulterada)).operacoes,[]);
});
