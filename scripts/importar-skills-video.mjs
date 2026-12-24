// Importa as skills de vídeo para um pacote local que funciona sem a árvore de
// origem: SKILL.md, scripts associados e um índice com origem, licença, status e
// hashes, em dados/skills-video (fora do git). Só lê texto das raízes
// declaradas, sem seguir links. Nada de terceiros é executado nem baixado.
//
//   node scripts/importar-skills-video.mjs [--origem PASTA] [--destino PASTA] [--simular]
//   node scripts/importar-skills-video.mjs --verificar [--destino PASTA]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { FORMATO, ID, blobRelativo, criarSkillsVideo, normalizar } from "../server/skillsVideo.js";
import { receitasVideo } from "../server/receitasVideo.js";
import { nomesCinetic } from "../server/cinetic.js";
import estilosExternos from "../server/estilosExternos.json" with { type: "json" };

export const DESTINO = fileURLToPath(new URL("../dados/skills-video", import.meta.url));
export const LIMITES = { skill: 1024 * 1024, script: 1152 * 1024, linha: 5000, licenca: 64 * 1024, catalogo: 4 * 1024 * 1024 };
const IGNORAR_BUSCA = new Set([".git", "node_modules"]);
const IGNORAR_SCRIPTS = new Set([".git", "node_modules", "__pycache__", ".venv", "venv", "site-packages", "vendor",
  "third_party", "dist", "build", "coverage", ".cache", ".next"]);
const CODIGO = new Set([".py", ".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".tsx", ".jsx", ".sh", ".bash", ".zsh",
  ".fish", ".ps1", ".psm1", ".bat", ".cmd", ".rb", ".pl", ".lua", ".go", ".rs", ".swift", ".kt", ".java", ".r", ".jl",
  ".php", ".applescript", ".vbs", ".sql", ".glsl", ".frag", ".vert", ".wgsl", ".hlsl", ".awk", ".c", ".h", ".cpp",
  ".hpp", ".cs", ".dart", ".vue", ".svelte"]);
const EMPACOTADO = /\.(?:min|bundle|umd)\.[a-z]+$/i;
const ARQUIVO_LICENCA = /^(?:licen[cs]e|copying)(?:[.-][\w.-]*)?$/i;
const SEGREDO = "[segredo removido]";
const MARCADOR = /your|xxx|example|exemplo|placeholder|here|aqui|<|\$\{|process\.env|environ|\.\.\./i;

// Os mesmos padrões limpam o texto e depois conferem o pacote.
const PADROES = {
  usuarioWindows: /\b[A-Za-z]:[\\/]+(?:Users|Usuarios|Usuários|Documents and Settings)[\\/]+(?!Public\b)[^\\/\s"'`<>|)\]]+/gi,
  usuarioUnix: /(?<![\w.~\/:-])(?:\/mnt)?(?:\/[A-Za-z])?\/(?:Users|home)\/[\w.-]+(?=\/)/g,
  unidade: /(?<![\w/\\%${.])[A-Za-z]:[\\/][^\s"'`<>|)\]]*/g,
  chavePrivada: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  token: /\b(?:sk-(?:proj-|ant-)?[\w-]{20,}|sk_[A-Za-z0-9]{24,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{40,}|xox[abprs]-[\w-]{10,}|AIza[\w-]{35}|hf_[A-Za-z0-9]{30,}|r8_[A-Za-z0-9]{30,})/g,
  atribuicao: /(\b(?:[\w.-]{1,128}[_.-])?(?:api[_-]?key|secret|token|password|passwd|senha)\b["']?\s*[:=]\s*["'])([^"'\s]{12,})(["'])/gi,
};
const LICENCAS = [
  [/gnu affero|\bagpl/i, "AGPL-3.0", "restrita"],
  [/gnu lesser|\blgpl/i, "LGPL", "restrita"],
  [/gnu general public|\bgpl-?[23]/i, "GPL", "restrita"],
  [/polyform[ -]noncommercial/i, "PolyForm NC", "restrita"],
  [/remotion license|remotion\.pro\/license/i, "Remotion License", "restrita"],
  [/creative commons zero|\bcc0\b/i, "CC0-1.0", "livre"],
  [/\bcc-by-nc|creative commons[\s\S]*?non-?commercial/i, "CC BY-NC", "restrita"],
  [/\bcc-by-sa|creative commons[\s\S]*?share-?alike/i, "CC BY-SA", "restrita"],
  [/creative commons|\bcc-by\b/i, "CC BY", "livre"],
  [/mozilla public license|\bmpl-2/i, "MPL-2.0", "livre"],
  [/apache license|\bapache-2/i, "Apache-2.0", "livre"],
  [/\bmit license\b|permission is hereby granted, free of charge|^mit$/i, "MIT", "livre"],
  [/\bisc license\b|permission to use, copy, modify, and\/or distribute|^isc$/i, "ISC", "livre"],
  [/redistribution and use in source and binary forms|\bbsd-[23]/i, "BSD", "livre"],
  [/unlicense|free and unencumbered software/i, "Unlicense", "livre"],
  [/proprietary|propriet[aá]ri|all rights reserved|todos os direitos reservados|no licen[sc]e is granted/i, "Proprietária", "restrita"],
];
const PRIORIDADE = { bloqueada: 0, propria: 0, livre: 1, restrita: 2, desconhecida: 3 };

const sha = dados => createHash("sha256").update(dados).digest("hex");
const slug = (s, max) => normalizar(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, max).replace(/-+$/, "");
const curto = (s, max) => s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s;
const juntar = (...partes) => path.posix.join(...partes.filter(Boolean));
const pastaDe = rel => { const d = path.posix.dirname(rel); return d === "." ? "" : d; };
const dentro = (pai, filho) => { const r = path.relative(pai, filho); return !r.startsWith("..") && !path.isAbsolute(r); };
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function comoTexto(dados) {
  try { const t = utf8.decode(dados); return t.includes("\0") ? null : t; } catch { return null; }
}

// O Lemo-Opuscar soma à CC BY-NC uma permissão para usar os guias nos próprios filmes, inclusive comerciais.
const PARA_FILMES = /permission to you\b[\s\S]{0,300}?to make your own films \(commercial/i;

export function classificarLicenca(texto) {
  if (PARA_FILMES.test(texto)) return { licenca: "CC BY-NC (liberada para seus filmes)", status: "livre" };
  const t = String(texto || "").slice(0, 4000).trim();
  const achada = t && LICENCAS.find(([regra]) => regra.test(t));
  return achada ? { licenca: achada[1], status: achada[2] } : null;
}

// Preserve pastas públicas do sistema e expressões como I:\s+ e a:/re/.test(x).
// Nos dois acervos remova caminhos privados, inclusive em cópias externas editadas no PC.
function protegerUnidade(m) {
  if (/^[a-z]:\\+[sdbw](?![\w.\\/])/i.test(m) || /^[a-z]:\/[^/]+\/\.[a-z]+\(/i.test(m)) return m;
  if (/^[a-z]:[\\/]+(?:Program|Windows|ProgramData|Users[\\/]+Public)(?:$|[\\/])/i.test(m)) return m;
  return "[caminho local]";
}

// Tira caminhos absolutos e segredos do que vai para o pacote. A origem não muda.
export function limparTexto(texto, casa = os.homedir()) {
  const ajustes = new Set();
  const trocar = (tipo, troca) => (...m) => {
    const novo = typeof troca === "function" ? troca(...m) : troca;
    if (novo !== m[0]) ajustes.add(tipo);
    return novo;
  };
  const partes = casa.split(/[\\/]+/).filter(Boolean).map(p => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  let t = texto;
  const inicio = /^[\\/]/.test(casa) ? "[\\\\/]+" : "";
  if (partes.length > 1) t = t.replace(new RegExp(inicio + partes.join("[\\\\/]+") + "(?![\\w.-])", "gi"), trocar("caminhos", "~"));
  t = t.replace(PADROES.chavePrivada, trocar("segredos", SEGREDO))
    .replace(PADROES.token, trocar("segredos", SEGREDO))
    .replace(PADROES.atribuicao, trocar("segredos", (m, a, valor, b) =>
      /[a-z]/i.test(valor) && /\d/.test(valor) && !MARCADOR.test(valor) ? a + SEGREDO + b : m))
    .replace(PADROES.usuarioWindows, trocar("caminhos", "~"))
    .replace(PADROES.usuarioUnix, trocar("caminhos", "~"))
    .replace(PADROES.unidade, trocar("caminhos", protegerUnidade));
  return { texto: t, ajustes: [...ajustes].sort() };
}

// Lê nome, descrição e licença do cabeçalho YAML sem dependência externa:
// valores simples, entre aspas, em várias linhas e blocos > ou |.
export function lerFrontmatter(texto) {
  const meta = {};
  const m = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(texto);
  if (!m) return meta;
  const linhas = m[1].split(/\r?\n/);
  const recuada = i => /^\s+\S/.test(linhas[i] ?? "");
  for (let i = 0; i < linhas.length; i++) {
    const c = /^([A-Za-z_][\w-]*)[ \t]*:(?:[ \t]+(.*))?$/.exec(linhas[i]);
    if (!c) continue;
    let valor = (c[2] || "").trim();
    if (/^["']/.test(valor)) {
      const fecho = valor[0] === '"' ? /^"((?:[^"\\]|\\.)*)"/ : /^'((?:[^']|'')*)'/;
      while (!fecho.test(valor) && i + 1 < linhas.length) valor += " " + linhas[++i].trim();
      const q = fecho.exec(valor);
      valor = !q ? valor.slice(1) : valor[0] === "'" ? q[1].replace(/''/g, "'")
        : q[1].replace(/\\[nrt]/g, " ").replace(/\\(.)/g, "$1");
    } else {
      const partes = /^[|>][+-]?\d*(?:\s+#.*)?$/.test(valor) ? [] : [valor];
      while (recuada(i + 1) || (!linhas[i + 1]?.trim() && i + 1 < linhas.length && recuada(i + 2))) partes.push(linhas[++i].trim());
      valor = partes.join(" ");
    }
    meta[c[1].toLowerCase()] ??= valor.replace(/\s+/g, " ").trim();
  }
  return meta;
}

function resumoCorpo(texto) {
  const corpo = texto.replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[^\n]*\n?/, "");
  for (const linha of corpo.split(/\r?\n/)) {
    const l = linha.trim().replace(/^[#>*\-\s]+/, "").trim();
    if (l.length > 25 && !/^(?:!\[|<|\||```|\[!|import |export |\/\/|\/\*)/.test(l)) return l;
  }
  return "";
}

// Percorre sem seguir links. Pastas de dependências ficam de fora.
function andar(raiz, inicio, ignorar, aoArquivo, aoExcluir, pular = new Set()) {
  const pilha = [inicio];
  while (pilha.length) {
    const rel = pilha.pop();
    let entradas;
    try { entradas = fs.readdirSync(path.join(raiz, rel), { withFileTypes: true }); } catch { aoExcluir("pasta ilegível", rel); continue; }
    for (const e of entradas) {
      const filho = juntar(rel, e.name);
      if (pular.has(filho)) continue;
      if (e.isSymbolicLink()) aoExcluir("link ignorado", filho);
      else if (e.isDirectory()) {
        if (ignorar.has(e.name)) aoExcluir("pasta de dependências ou saída", filho);
        else pilha.push(filho);
      } else if (e.isFile()) aoArquivo(filho, e.name);
    }
  }
}

// Lê um arquivo comum da raiz real. Recusa links em qualquer parte do caminho.
function lerDentro(raiz, rel, limite) {
  const alvo = path.join(raiz, rel);
  try {
    const st = fs.lstatSync(alvo);
    if (!st.isFile()) return { motivo: "link ou arquivo especial" };
    if (st.size > limite) return { motivo: "acima do limite de tamanho", detalhe: Math.ceil(st.size / 1024) + " KB" };
    const real = fs.realpathSync.native(alvo);
    const iguais = process.platform === "win32" ? real.toLowerCase() === alvo.toLowerCase() : real === alvo;
    if (!iguais || !dentro(raiz, real)) return { motivo: "link no caminho" };
    return { dados: fs.readFileSync(real) };
  } catch { return { motivo: "arquivo ilegível" }; }
}

function referencias(texto) {
  const tokens = new Set();
  const limpo = texto.replace(/\b[a-z][a-z0-9+.-]{0,30}:\/\/\S+/gi, " ");
  for (const m of limpo.matchAll(/(?<![\w./@+-])[\w./@+-]{1,512}\.([A-Za-z0-9]{1,12})\b/g)) {
    if (CODIGO.has("." + m[1].toLowerCase()) && !/^[/\\]/.test(m[0])) tokens.add(m[0].replace(/^\.\//, ""));
    if (tokens.size >= 2000) break;
  }
  return tokens;
}

function fontesDoIndice(itens) {
  return new Set(itens.flatMap(x => x?.fontes ?? []).filter(f => typeof f === "string"));
}

function conferirRemocoes(anterior, itens, permitirReducao, inv) {
  const fontes = fontesDoIndice(itens);
  const ids = new Set(itens.map(x => x.id));
  const antigos = anterior?.itens || [];
  inv.skills.removidos = antigos.filter(x => x?.id && ID.test(x.id) && !ids.has(x.id)).map(x => x.id).sort();
  inv.skills.fontesRemovidas = [...fontesDoIndice(antigos)].filter(f => !fontes.has(f)).sort();
  if (permitirReducao) return;
  const faltam = inv.skills.fontesRemovidas.filter(f => /^(?:proprias|apoio):/.test(f));
  if (faltam.length) throw new Error(
    "Há " + faltam.length + " fonte(s) de receitas próprias ou de apoio indisponível(is). " +
    "Pacote anterior preservado. Confira as pastas ou use --permitir-reducao para uma remoção intencional.");
  if (itens.length < antigos.length * 0.9) {
    throw new Error("Importação cancelada por redução de " + antigos.length + " para " + itens.length +
      " itens. Confira a origem. Se a redução for intencional, use --permitir-reducao.");
  }
}

const AVISO_TRAVA = "Há uma importação em andamento ou interrompida. Confira se ela terminou e separe os arquivos .importando e indice.json.tmp antes de tentar novamente.";

// Somente um processo publica por vez. Não faça a limpeza de arquivos obsoletos
// se outro importador já publicou um índice diferente durante a varredura.
function publicar(destino, indice, blobs, anterior, hashAnterior, inv) {
  const conteudo = path.join(destino, "conteudo");
  const ignorar = path.join(destino, ".gitignore");
  const trava = path.join(destino, ".importando");
  const atual = path.join(destino, "indice.json");
  const tmp = atual + ".tmp";
  fs.mkdirSync(destino, { recursive: true });
  try {
    fs.writeFileSync(trava, String(process.pid), { flag: "wx" });
  } catch (e) {
    if (e.code === "EEXIST") throw new Error(AVISO_TRAVA);
    throw e;
  }
  try {
    if (fs.existsSync(tmp)) throw new Error(AVISO_TRAVA);
    if (fs.existsSync(atual) ? !hashAnterior || sha(fs.readFileSync(atual)) !== hashAnterior : hashAnterior) {
      throw new Error("O pacote mudou durante a leitura. Repita a importação com a origem atual.");
    }
    const criouRegra = !fs.existsSync(ignorar);
    if (criouRegra) fs.writeFileSync(ignorar, "*\n", { flag: "wx" });
    const novasPastas = [];
    try {
      if (fs.mkdirSync(conteudo, { recursive: true })) novasPastas.push(conteudo);
      gravarVersao(destino, indice, blobs, anterior, tmp, atual, novasPastas);
    } catch (erro) {
      // Na primeira tentativa, sobras fariam a próxima leitura recusar o destino.
      // Só recolha pastas criadas aqui, ainda vazias, sem tocar em conteúdo alheio.
      for (const pasta of novasPastas.reverse()) {
        if (fs.readdirSync(pasta).length === 0) fs.rmdirSync(pasta);
      }
      if (!anterior && criouRegra && fs.readFileSync(ignorar, "utf8") === "*\n") fs.unlinkSync(ignorar);
      throw erro;
    }
    for (const sub of fs.readdirSync(conteudo, { withFileTypes: true })) {
      if (!sub.isDirectory() || !/^[a-f0-9]{2}$/.test(sub.name)) continue;
      for (const nome of fs.readdirSync(path.join(conteudo, sub.name))) {
        const h = /^([a-f0-9]{64})\.txt(?:\.tmp)?$/.exec(nome);
        if (h && (!blobs.has(h[1]) || nome.endsWith(".tmp"))) fs.rmSync(path.join(conteudo, sub.name, nome), { force: true });
      }
    }
    inv.verificacao = verificar(destino);
    fs.writeFileSync(path.join(destino, "inventario.json"), JSON.stringify(inv, null, 1));
  } finally {
    fs.rmSync(trava, { force: true });
  }
}

// Arquivos novos sem uso só são descartados se tiverem sido criados nesta tentativa.
function gravarVersao(destino, indice, blobs, anterior, tmp, atual, novasPastas) {
  const preservados = new Set((anterior?.itens || []).flatMap(x => [x.sha256, ...x.scripts.map(s => s.sha256)]));
  const criados = new Set();
  try {
    for (const [h, dados] of blobs) {
      const arquivo = path.join(destino, blobRelativo(h));
      const parcial = arquivo + ".tmp";
      if ([path.dirname(arquivo), arquivo, parcial].some(p => fs.lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink())) {
        throw new Error("Link inesperado na pasta do pacote.");
      }
      const st = fs.statSync(arquivo, { throwIfNoEntry: false });
      if (st?.size === dados.length && sha(fs.readFileSync(arquivo)) === h) continue;
      const criada = fs.mkdirSync(path.dirname(arquivo), { recursive: true });
      if (criada) novasPastas.push(criada);
      criados.add(parcial);
      fs.writeFileSync(parcial, dados);
      fs.renameSync(parcial, arquivo);
      criados.delete(parcial);
      if (!st && !preservados.has(h)) criados.add(arquivo);
    }
    fs.writeFileSync(tmp, JSON.stringify(indice), { flag: "wx" });
    const previa = verificarIndice(destino, true);
    if (!previa.ok || previa.itens !== indice.itens.length || previa.scripts !== indice.totais.scripts) {
      throw new Error("Índice novo não passou na verificação. Índice anterior preservado.");
    }
    fs.renameSync(tmp, atual);
  } catch (erro) {
    if (erro.code !== "EEXIST") fs.rmSync(tmp, { force: true });
    for (const arquivo of criados) fs.rmSync(arquivo, { force: true });
    if (erro.code === "EEXIST") throw new Error(AVISO_TRAVA);
    throw erro;
  }
}

export function importar({ origem, proprias = [], destino = DESTINO, limites = LIMITES, casa = os.homedir(), permitirReducao = false, simular = false } = {}) {
  const inv = {
    formato: "skills-video-inventario/1", gerado: new Date().toISOString(),
    skills: { encontradas: 0, porBloco: {}, lidas: 0, itens: 0, copiasIdenticas: 0, indiceAntigo: null, foraDoIndiceAntigo: [], ausentesNoDisco: [] },
    scripts: { vistos: 0, aceitos: 0, entradas: 0, unicos: 0 },
    arquivosPercorridos: 0, pastasIgnoradas: 0, bytes: { lidos: 0, gravados: 0 },
    licencas: { porStatus: {}, porLicenca: {} }, ajustes: { caminhos: 0, segredos: 0 },
    naoScripts: {}, excecoes: { porMotivo: {}, lista: [] },
  };
  const excecao = (motivo, arquivo, detalhe) => {
    inv.excecoes.porMotivo[motivo] = (inv.excecoes.porMotivo[motivo] || 0) + 1;
    inv.excecoes.lista.push({ motivo, arquivo, ...(detalhe && { detalhe: String(detalhe).slice(0, 160) }) });
  };

  // Raízes declaradas. externas pode ser uma junção para outro disco: vale só a declarada.
  const raizes = [];
  const raizOrigem = fs.realpathSync.native(origem);
  raizes.push({ bloco: "video-estilos", rotulo: "video-estilos", raiz: raizOrigem, prefixo: "" });
  const pastaExternas = path.join(origem, "externas");
  if (fs.existsSync(pastaExternas)) {
    raizes.push({ bloco: "video-estilos", rotulo: "externas", raiz: fs.realpathSync.native(pastaExternas), prefixo: "externas/" });
  }
  for (const p of proprias) {
    if (!p.pasta || !fs.existsSync(p.pasta) || !/^[\w.-]+$/.test(p.nome) || /^\.+$/.test(p.nome)) { excecao("skill própria referenciada ausente", p.bloco + ":" + p.nome); continue; }
    raizes.push({ bloco: p.bloco, rotulo: p.bloco, raiz: fs.realpathSync.native(p.pasta), prefixo: p.nome + "/", unica: true });
  }
  let destinoReal = path.resolve(destino);
  const resto = [];
  while (!fs.existsSync(destinoReal) && path.dirname(destinoReal) !== destinoReal) {
    resto.unshift(path.basename(destinoReal));
    destinoReal = path.dirname(destinoReal);
  }
  destinoReal = path.join(fs.realpathSync.native(destinoReal), ...resto);
  if (raizes.some(r => dentro(r.raiz, destinoReal) || dentro(destinoReal, r.raiz))) {
    throw new Error("O destino não pode ficar dentro das pastas de origem nem conter uma delas.");
  }

  let anterior, hashAnterior;
  if (fs.existsSync(destinoReal) && fs.readdirSync(destinoReal).length) {
    if ([".importando", "indice.json.tmp"].some(nome => fs.lstatSync(path.join(destinoReal, nome), { throwIfNoEntry: false }))) {
      throw new Error(AVISO_TRAVA);
    }
    const lido = lerDentro(destinoReal, "indice.json", 64 * 1024 * 1024);
    if (lido.dados) try { anterior = JSON.parse(lido.dados); hashAnterior = sha(lido.dados); } catch { /* recusar abaixo */ }
    if (anterior?.formato !== FORMATO || !Array.isArray(anterior.itens)) {
      throw new Error("O destino não está vazio e não contém um pacote válido de skills.");
    }
    for (const nome of ["indice.json.tmp", "conteudo", "inventario.json", ".gitignore"]) {
      if (fs.lstatSync(path.join(destinoReal, nome), { throwIfNoEntry: false })?.isSymbolicLink()) {
        throw new Error("O destino contém um link. Use uma pasta própria para o pacote.");
      }
    }
  }

  // 1. Encontrar toda SKILL.md (sem diferenciar maiúsculas), inclusive em pastas vendor.
  const achadas = [];
  for (const r of raizes) {
    const aoExcluir = (motivo, rel) => motivo === "pasta de dependências ou saída" ? inv.pastasIgnoradas++
      : excecao(motivo, r.bloco + ":" + r.prefixo + rel);
    if (r.unica) {
      achadas.push({ r, rel: "SKILL.md" });
      continue;
    }
    andar(r.raiz, "", IGNORAR_BUSCA, (rel, nome) => {
      inv.arquivosPercorridos++;
      if (nome.toLowerCase() === "skill.md") achadas.push({ r, rel });
    }, aoExcluir, new Set(r.prefixo ? [] : ["externas"]));
  }
  for (const { r } of achadas) inv.skills.porBloco[r.rotulo] = (inv.skills.porBloco[r.rotulo] || 0) + 1;
  inv.skills.encontradas = achadas.length;

  if (anterior?.itens.some(i => i?.fontes?.some(f => f.startsWith("video-estilos:externas/"))) &&
      !inv.skills.porBloco.externas) throw new Error("A origem externas está ausente ou ilegível. Pacote anterior preservado.");
  if (inv.excecoes.porMotivo["pasta ilegível"] || !achadas.length) throw new Error("Origem incompleta ou ilegível.");

  // Confere contra o catálogo antigo, quando existe, para mostrar as skills novas.
  const externas = raizes.find(r => r.rotulo === "externas");
  // Um nome de pasta isolado não comprova o repositório de origem.
  const rotulosExternos = externas && lerDentro(externas.raiz, "INDICE.md", limites.catalogo).dados;
  const repositorios = new Map();
  for (const linha of rotulosExternos?.toString("utf8").split("\n") || []) {
    const registro = /\]\(https:\/\/github\.com\/([\w-]+\/[\w.-]+)\)\s+\(\x60repos\/([\w.-]+)\x60\)/i.exec(linha);
    if (registro) repositorios.set(registro[2], registro[1]);
  }
  const catalogo = externas && lerDentro(externas.raiz, "CATALOGO-SKILLS.md", limites.catalogo).dados;
  if (catalogo) {
    const antigos = new Set([...catalogo.toString("utf8").matchAll(/`(repos\/[^`]+?\/skill\.md)`/gi)].map(m => m[1]));
    const atuais = new Set(achadas.filter(a => a.r === externas).map(a => a.rel));
    inv.skills.indiceAntigo = antigos.size;
    inv.skills.foraDoIndiceAntigo = [...atuais].filter(x => !antigos.has(x)).sort().map(x => "externas/" + x);
    inv.skills.ausentesNoDisco = [...antigos].filter(x => !atuais.has(x)).sort().map(x => "externas/" + x);
  }

  // O catálogo dá nome e resumo em português. Os guias que não são SKILL.md ficam fora das contagens e do escopo dos scripts.
  const doCatalogo = new Map(externas ? estilosExternos.map(e => ["repos/" + e.doc, e]) : []);
  const guias = [...doCatalogo.keys()].filter(rel => !/\/skill\.md$/i.test(rel) && fs.existsSync(path.join(externas.raiz, rel)))
    .map(rel => ({ r: externas, rel, guia: true }));
  inv.skills.guiasDeEstilo = guias.length;

  // 2. Ler cada skill, seus scripts e as licenças.
  const blobs = new Map();
  const guardar = (texto, fonte) => {
    const dados = Buffer.from(texto, "utf8");
    const h = sha(dados);
    if (!blobs.has(h)) blobs.set(h, dados);
    return { sha256: h, bytes: dados.length, ...(h !== fonte && { sha256Fonte: fonte }) };
  };
  const ajustados = { caminhos: new Set(), segredos: new Set() };
  const marcar = (ajustes, h) => { for (const a of ajustes) ajustados[a].add(h); };
  const vistos = new Map();
  const excluidos = new Set();
  const licencasPasta = new Map();

  // O resultado vale por arquivo físico; o nome relativo é de cada skill que o cita.
  function aceitarScript(r, rel) {
    const chave = r.raiz + "|" + rel;
    if (vistos.has(chave)) return vistos.get(chave);
    let resultado = null;
    const base = path.posix.basename(rel);
    const ext = path.posix.extname(base).toLowerCase();
    const onde = r.bloco + ":" + r.prefixo + rel;
    inv.scripts.vistos++;
    if (ext && !CODIGO.has(ext)) inv.naoScripts[ext] = (inv.naoScripts[ext] || 0) + 1;
    else if (base.startsWith(".")) excecao("arquivo oculto ou de configuração", onde);
    else if (EMPACOTADO.test(base)) excecao("minificado ou empacotado", onde);
    else {
      const lido = lerDentro(r.raiz, rel, limites.script);
      const texto = lido.dados && comoTexto(lido.dados);
      if (!lido.dados) excecao(lido.motivo, onde, lido.detalhe);
      else if (texto == null) excecao("binário ou fora de UTF-8", onde);
      else if (!ext && !texto.startsWith("#!")) inv.naoScripts["(sem extensão)"] = (inv.naoScripts["(sem extensão)"] || 0) + 1;
      else if (texto.split("\n").reduce((n,l) => l.length > limites.linha ? n + l.length : n, 0) > texto.length / 2) excecao("minificado ou empacotado", onde, "linha longa");
      else {
        const limpo = limparTexto(texto, casa);
        resultado = { ajustes: limpo.ajustes, ...guardar(limpo.texto, sha(lido.dados)) };
        marcar(limpo.ajustes, resultado.sha256);
        inv.scripts.aceitos++;
        inv.bytes.lidos += lido.dados.length;
      }
    }
    vistos.set(chave, resultado);
    return resultado;
  }


  // Rastreia o código da própria skill sem atravessar as receitas filhas. Os
  // diretórios da raiz local podem conter modelos em Python além de scripts/.
  const limitesDasSkills = new Map();
  for (const { r, rel } of achadas) {
    if (!limitesDasSkills.has(r)) limitesDasSkills.set(r, new Set());
    limitesDasSkills.get(r).add(pastaDe(rel));
  }

  function scriptsDa(r, dir, texto) {
    const lista = new Map();
    const local = !r.prefixo || r.bloco === "proprias";
    const repo = r.rotulo === "externas" ? /^repos\/[^/]+/.exec(dir)?.[0] : "";
    const inicio = "/" + dir;
    const nomeDe = rel => path.posix.relative(inicio, "/" + rel);
    const fonte = r.bloco + ":" + r.prefixo + juntar(dir, "SKILL.md");
    function incluir(rel) {
      const nome = nomeDe(rel);
      if (lista.has(nome)) return;
      const s = aceitarScript(r, rel);
      if (s) lista.set(nome, { nome, ...s });
    }
    const pular = limitesDasSkills.get(r);
    if (!r.prefixo) pular.add("externas");
    andar(r.raiz, dir, IGNORAR_SCRIPTS, (rel, nome) => {
      const partes = nomeDe(rel).split("/").slice(0, -1);
      if (partes.some(p => p.startsWith("."))) return;
      if (partes.includes("scripts") || (local && CODIGO.has(path.posix.extname(nome).toLowerCase()))) incluir(rel);
    }, (motivo, rel) => {
      const chave = motivo + "|" + r.raiz + "|" + rel;
      if (!excluidos.has(chave)) { excluidos.add(chave); excecao(motivo, r.bloco + ":" + r.prefixo + rel); }
    }, pular);

    // Um comando do README pode ser relativo à raiz do kit. Uma mera menção
    // a src/ não basta para copiar código do aplicativo que o contém.
    const comandos = new Set();
    for (const linha of texto.split("\n")) {
      if (/(?:^|[\s\x60(>])(?:node|npx|tsx|ts-node|python(?:3(?:\.\d+)?)?|py|bun|deno|sh|bash|pwsh|ruby)(?:\s|$)|(?:^|[\s\x60])\.\//i.test(linha)) {
        for (const ref of referencias(linha)) comandos.add(ref);
      }
    }
    for (const ref of referencias(texto)) {
      const citado = juntar(dir, ref);
      const dentroDaSkill = dir ? citado.startsWith(dir + "/") : !citado.startsWith("../") && !citado.startsWith("externas/");
      const executado = comandos.has(ref);
      const possiveis = [citado];
      if (repo && executado && !ref.startsWith("../")) {
        for (let pai = dir; pai !== repo && pai.startsWith(repo + "/");) {
          pai = pastaDe(pai);
          possiveis.push(juntar(pai, ref));
        }
      }
      let encontrado = false;
      let existe = false;
      for (const rel of new Set(possiveis)) {
        const dentroDoRepo = !!repo && rel.startsWith(repo + "/");
        if (!(rel === citado && dentroDaSkill) && !dentroDoRepo) continue;
        const pastas = (dentroDoRepo ? rel.slice(repo.length+1) : nomeDe(rel)).split("/").slice(0, -1);
        const compartilhado = pastas.some(p => ["scripts","lib","bin","tools"].includes(p));
        if (pastas.some(p => (p.startsWith(".") && !dir.startsWith(repo + "/" + p + "/")) || IGNORAR_SCRIPTS.has(p.toLowerCase()))) continue;
        if (!fs.lstatSync(path.join(r.raiz, rel), { throwIfNoEntry: false })?.isFile()) continue;
        existe = true;
        if (!(rel === citado && dentroDaSkill) && !compartilhado && !executado) continue;
        incluir(rel);
        encontrado = true;
        break;
      }
      if (!encontrado && (!dentroDaSkill || executado)) {
        excecao(dentroDaSkill ? "comando sem script local" : "referência fora da pasta da skill", fonte, ref);
        inv.excecoes.lista.at(-1).existe = existe;
      }
    }
    return [...lista.values()].sort((a, b) => a.nome < b.nome ? -1 : a.nome > b.nome ? 1 : 0);
  }

  function licencaNaPasta(r, dir) {
    const chave = r.raiz + "|" + dir;
    if (!licencasPasta.has(chave)) {
      let achada = null;
      try {
        const nomes = fs.readdirSync(path.join(r.raiz, dir), { withFileTypes: true })
          .filter(e => e.isFile() && ARQUIVO_LICENCA.test(e.name)).map(e => e.name).sort();
        for (const nome of nomes) {
          const dados = lerDentro(r.raiz, juntar(dir, nome), limites.licenca).dados;
          achada = classificarLicenca(dados && comoTexto(dados)) || { licenca: "Desconhecida (ver " + nome + ")", status: "desconhecida" };
          if (achada.status !== "desconhecida") break;
        }
      } catch { /* sem licença nesta pasta */ }
      licencasPasta.set(chave, achada);
    }
    return licencasPasta.get(chave);
  }

  function licencaDa(r, dir, limite, declarada) {
    if (r.bloco === "proprias" || (!r.prefixo && r.bloco === "video-estilos")) return { licenca: "Própria", status: "propria" };
    for (let atual = dir; ; atual = pastaDe(atual)) {
      const achada = licencaNaPasta(r, atual);
      if (achada) return achada.status === "desconhecida" ? classificarLicenca(declarada) || achada : achada;
      if (atual === limite || !atual) break;
    }
    return classificarLicenca(declarada) || { licenca: "Desconhecida", status: "desconhecida" };
  }

  // Leia primeiro as procedências. Um espelho que traz outra licença no
  // diretório pai não pode liberar o mesmo SKILL.md, nem mesmo por outra ordem de leitura.
  const entradas = [];
  const reservadas = new Set();
  for (const { r, rel, guia } of [...achadas, ...guias]) {
    const fonte = r.bloco + ":" + r.prefixo + rel;
    const lido = lerDentro(r.raiz, rel, limites.skill);
    const original = lido.dados && comoTexto(lido.dados);
    if (!lido.dados) { excecao(lido.motivo, fonte, lido.detalhe); continue; }
    if (original == null) { excecao("binário ou fora de UTF-8", fonte); continue; }
    if (!original.trim()) { excecao("SKILL.md vazia", fonte); continue; }
    inv.skills.lidas++;
    inv.bytes.lidos += lido.dados.length;
    const dir = pastaDe(rel);
    const repo = r.rotulo === "externas" ? /^repos\/([^/]+)\//.exec(rel)?.[1] : null;
    const limiteRepo = repo ? "repos/" + repo : dir;
    const github = repositorios.get(repo);
    const origem = r.rotulo === "externas" ? github || (repo ? repo.replace("__", "/") : "externas")
      : r.bloco === "proprias" ? "Skills próprias" : r.bloco === "apoio" ? "Skills de apoio" : "video-estilos";
    const declarada = lerFrontmatter(original).license;
    const direitos = licencaDa(r, dir, limiteRepo, declarada);
    const hash = sha(lido.dados);
    const reservada = direitos.licenca === "Proprietária" || classificarLicenca(declarada)?.licenca === "Proprietária";
    if (reservada) reservadas.add(hash);
    entradas.push({ r, dir, fonte, origem, github, original, direitos, hash, reservada, guia, estilo: r === externas && doCatalogo.get(rel) });
  }

  const grupos = new Map();
  for (const { r, dir, fonte, origem, github, original, direitos, hash, reservada, guia, estilo } of entradas) {
    if (reservadas.has(hash)) {
      // Só procedência. O hash bruto existe apenas em memória.
      const chave = "ficha|" + hash;
      if (!grupos.has(chave)) grupos.set(chave, []);
      grupos.get(chave).push({ fonte, origem, github, nome: path.posix.basename(dir) || origem, reservada,
        descricao: "Somente a ficha de origem", licenca: "Proprietária", status: "bloqueada", bytes: 0, ajustes: [], scripts: [] });
      continue;
    }
    const limpo = limparTexto(original, casa);
    const meta = lerFrontmatter(limpo.texto);
    const skill = guardar(limpo.texto, hash);
    marcar(limpo.ajustes, skill.sha256);
    const scripts = guia ? [] : scriptsDa(r, dir, original);
    const nome = curto(meta.name || path.posix.basename(dir) || r.prefixo.replace(/\/$/, "") || "video-estilos", 100);
    const copia = {
      fonte, ...skill, ajustes: limpo.ajustes, scripts, origem, nome, nomeOriginal: nome,
      descricao: curto(meta.description || resumoCorpo(limpo.texto), 300),
      ...direitos, ...(estilo && { nome: estilo.nome, descricao: estilo.resumo + " · " + estilo.original }),
    };
    const chave = skill.sha256 + "|" + scripts.map(s => s.nome + ":" + s.sha256).join("|");
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(copia);
  }

  // 3. Um item por conteúdo idêntico. A cópia com licença mais clara dá origem e licença.
  const itens = [];
  const ids = new Set();
  for (const copias of grupos.values()) {
    copias.sort((a, b) => Number(!!b.reservada) - Number(!!a.reservada) || PRIORIDADE[a.status] - PRIORIDADE[b.status] || (a.fonte < b.fonte ? -1 : 1));
    const p = copias[0];
    const id = (slug(p.nomeOriginal || p.nome, 48) || "skill") + "-" + sha(p.fonte).slice(0, 10);
    if (ids.has(id) || !ID.test(id)) throw new Error("Identificador repetido ou inválido: " + id);
    ids.add(id);
    const scripts = p.scripts.map(s => ({
      id: (slug(s.nome, 60) || "script") + "-" + sha(s.nome).slice(0, 8), nome: s.nome, sha256: s.sha256,
      bytes: s.bytes, ...(s.sha256Fonte && { sha256Fonte: s.sha256Fonte }), ...(s.ajustes.length && { ajustes: s.ajustes }),
    }));
    if (new Set(scripts.map(s => s.id)).size !== scripts.length) throw new Error("Script repetido em " + id);
    itens.push({
      id, nome: p.nome, descricao: p.descricao, origem: p.origem, licenca: p.licenca, status: p.status,
      ...(p.github && { github: p.github }),
      sha256: p.sha256, bytes: p.bytes, ...(p.sha256Fonte && { sha256Fonte: p.sha256Fonte }),
      ...(p.ajustes.length && { ajustes: p.ajustes }), scripts, fontes: copias.map(c => c.fonte),
    });
  }
  itens.sort((a, b) => (a.status === "propria" ? 0 : 1) - (b.status === "propria" ? 0 : 1) ||
    a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }) || (a.id < b.id ? -1 : 1));

  conferirRemocoes(anterior, itens, permitirReducao, inv);

  // 4. Inventário e verificação pelo mesmo leitor do estúdio.
  const totalScripts = itens.reduce((n, x) => n + x.scripts.length, 0);
  let gravados = 0;
  for (const dados of blobs.values()) gravados += dados.length;
  const indice = { formato: FORMATO, gerado: inv.gerado, totais: { itens: itens.length, scripts: totalScripts, bytes: gravados }, itens };
  inv.skills.itens = itens.length;
  inv.skills.copiasIdenticas = inv.skills.lidas - itens.length;
  inv.scripts.entradas = totalScripts;
  inv.scripts.unicos = new Set(itens.flatMap(x => x.scripts.map(s => s.sha256))).size;
  inv.bytes.gravados = gravados;
  inv.ajustes = { caminhos: ajustados.caminhos.size, segredos: ajustados.segredos.size };
  for (const x of itens) {
    inv.licencas.porStatus[x.status] = (inv.licencas.porStatus[x.status] || 0) + 1;
    inv.licencas.porLicenca[x.licenca] = (inv.licencas.porLicenca[x.licenca] || 0) + 1;
  }
  inv.excecoes.lista.sort((a, b) => a.motivo.localeCompare(b.motivo) || (a.arquivo < b.arquivo ? -1 : 1));
  const desconhecidas = inv.licencas.porStatus.desconhecida || 0;
  inv.aviso = desconhecidas ? desconhecidas + " itens têm licença não identificada: ficam só neste PC, para consulta privada." : null;
  if (!simular) publicar(destinoReal, indice, blobs, anterior, hashAnterior, inv);
  return inv;
}

// Confere o pacote sem a árvore de origem: índice, hashes, órfãos, caminhos e segredos.
export function verificar(destino = DESTINO) {
  return verificarIndice(destino, false);
}

function verificarIndice(destino, emPreparo) {
  const problemas = [];
  let dados;
  try {
    const arquivo = path.join(destino, emPreparo ? "indice.json.tmp" : "indice.json");
    if (!fs.lstatSync(arquivo).isFile()) throw new Error("Índice inválido.");
    dados = JSON.parse(fs.readFileSync(arquivo, "utf8"));
  } catch {
    return { ok: false, itens: 0, scripts: 0, problemas: ["indice.json ausente ou ilegível"] };
  }
  const todos = Array.isArray(dados?.itens) ? dados.itens : [];
  const itens = todos.filter(x => x && typeof x === "object");
  // Os kits que acompanham o estúdio têm assinatura e ciclo de atualização próprios.
  const repo = criarSkillsVideo({ pasta: destino, emPreparo, incluirCinetic: false, incluirEdicao: false });
  const { total } = repo.listar();
  if (dados?.formato !== FORMATO) problemas.push("formato desconhecido");
  if (!Array.isArray(dados?.itens)) problemas.push("lista de itens ausente");
  if (total !== todos.length) problemas.push(todos.length - total + " itens inválidos ou repetidos no índice");
  if (problemas.length) return { ok: false, itens: total, scripts: 0, problemas, totalProblemas: problemas.length };
  const sensivel = t => limparTexto(t).ajustes.length > 0;
  const usados = new Set();
  let scripts = 0;
  for (const x of itens) {
    if (x.status !== "bloqueada") usados.add(x?.sha256);
    const d = repo.detalhes(x?.id);
    if (!d) problemas.push("instruções ausentes ou alteradas: " + x?.id);
    else if (sensivel(d.texto)) problemas.push("caminho absoluto ou segredo nas instruções: " + x.id);
    for (const s of x?.scripts || []) {
      scripts++;
      usados.add(s?.sha256);
      const c = repo.script(x.id, s?.id);
      if (!c) problemas.push("script ausente ou alterado: " + x.id + "/" + s?.id);
      else if (sensivel(c.texto)) problemas.push("caminho absoluto ou segredo no script: " + x.id + "/" + s.id);
    }
  }
  const metadados = JSON.stringify(itens.map(({ scripts: s, ...x }) => [x, s?.map(y => y?.nome)]));
  if (sensivel(metadados)) problemas.push("caminho absoluto ou segredo no índice");
  let orfaos = 0;
  const conteudo = path.join(destino, "conteudo");
  for (const sub of !emPreparo && fs.existsSync(conteudo) ? fs.readdirSync(conteudo, { withFileTypes: true }) : []) {
    if (!sub.isDirectory()) { orfaos++; continue; }
    for (const nome of fs.readdirSync(path.join(conteudo, sub.name))) if (!usados.has(nome.replace(/\.txt$/, ""))) orfaos++;
  }
  if (orfaos) problemas.push(orfaos + " arquivos sem uso em conteudo/");
  return { ok: !problemas.length, itens: total, scripts, problemas: problemas.slice(0, 50), totalProblemas: problemas.length };
}

export function propriasReferenciadas(env = process.env, casa = os.homedir()) {
  const projeto = env.ESTUDIO_VIDEO_PROJETO;
  const bases = [...(projeto ? [["proprias", path.join(projeto, ".agents", "skills")]] : []), ["apoio", path.join(casa, ".codex", "skills")]];
  const nomes = [...new Set(receitasVideo.flatMap(r => r.skills || []))].filter(nome => !nomesCinetic.includes(nome)).sort();
  return nomes.map(nome => {
    const achada = /^[\w.-]+$/.test(nome) && bases.find(([, base]) => fs.existsSync(path.join(base, nome, "SKILL.md")));
    return achada ? { nome, bloco: achada[0], pasta: path.join(achada[1], nome) } : { nome, bloco: "ausente", pasta: null };
  });
}

function principal() {
  const { values } = parseArgs({ options: { origem: { type: "string" }, destino: { type: "string" }, verificar: { type: "boolean" }, simular: { type: "boolean" }, "permitir-reducao": { type: "boolean" } } });
  const destino = path.resolve(values.destino || DESTINO);
  const relativo = path.relative(process.cwd(), destino);
  const onde = relativo && !relativo.startsWith("..") && !path.isAbsolute(relativo) ? relativo : path.basename(destino);
  const mb = n => (n / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " MiB";
  const mostrarVerificacao = v => {
    console.log("Verificação: " + (v.ok ? "ok" : "FALHOU") + " (" + v.itens + " itens, " + v.scripts + " vínculos de scripts)");
    for (const p of v.problemas) console.log("  - " + p);
  };
  if (values.verificar) {
    const v = verificar(destino);
    mostrarVerificacao(v);
    process.exitCode = v.ok ? 0 : 1;
    return;
  }
  const origem = values.origem || process.env.ESTUDIO_VIDEO_ESTILOS;
  if (!origem || !fs.existsSync(path.join(origem, "SKILL.md"))) {
    console.error("Não encontrei a pasta video-estilos. Informe --origem ou a variável ESTUDIO_VIDEO_ESTILOS.");
    process.exitCode = 1;
    return;
  }
  const inv = importar({ origem, proprias: propriasReferenciadas(), destino, permitirReducao: values["permitir-reducao"], simular: values.simular });
  const s = inv.skills;
  console.log(values.simular ? "Simulação. Nenhum arquivo foi gravado." : "Pacote gravado em " + onde);
  console.log("SKILL.md encontradas: " + s.encontradas + " (" + Object.entries(s.porBloco).map(([k, n]) => k + " " + n).join(", ") + ")");
  if (s.indiceAntigo != null) console.log("Fora do catálogo antigo (" + s.indiceAntigo + "): " + s.foraDoIndiceAntigo.length);
  console.log("Itens após deduplicar: " + s.itens + " (" + s.copiasIdenticas + " cópias idênticas)");
  console.log("Fichas removidas: " + s.removidos.length + ". Fontes ausentes: " + s.fontesRemovidas.length + (values.simular ? "." : ". Detalhes em inventario.json."));
  console.log("Scripts: " + inv.scripts.entradas + " nas skills, " + inv.scripts.unicos + " arquivos únicos");
  console.log("Licenças: " + Object.entries(inv.licencas.porStatus).map(([k, n]) => k + " " + n).join(" · "));
  console.log("Tamanho: " + mb(inv.bytes.lidos) + " lidos, " + mb(inv.bytes.gravados) + " gravados");
  console.log("Exceções: " + Object.entries(inv.excecoes.porMotivo).map(([k, n]) => k + " " + n).join(" · "));
  if (values.simular) return;
  mostrarVerificacao(inv.verificacao);
  if (inv.aviso) console.log("Aviso: " + inv.aviso);
  process.exitCode = inv.verificacao.ok ? 0 : 1;
}

if (import.meta.main ?? (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url)) {
  try { principal(); } catch (erro) { console.error("Falha na importação: " + erro.message); process.exitCode = 1; }
}
