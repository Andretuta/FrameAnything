// Biblioteca local de skills de vídeo, só para leitura. O pacote é gerado por
// scripts/importar-skills-video.mjs em dados/skills-video (fora do git) e não
// depende da árvore de origem. Criar não lê nada: o índice é lido na primeira
// consulta e relido só quando o arquivo muda. Nenhuma consulta recebe caminho,
// e o conteúdo só sai depois de conferir tamanho e hash.
import fs from "node:fs";
import { tituloSkill } from "../interface/src/studio/titulosSkills.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { pacoteCinetic, revisaoCinetic } from "./cinetic.js";
import { idsGuias, pacoteGuia } from "./skillEdicao.js";
import { categoriasSkills, categoriaDe, classificarSkill } from "./categoriasSkills.js";
import estilosExternos from "./estilosExternos.json" with { type: "json" };

export const FORMATO = "skills-video/1";
export const ID = /^[a-z0-9](?:[a-z0-9-]{0,118}[a-z0-9])?$/;
const HASH = /^[a-f0-9]{64}$/;
const PASTA = fileURLToPath(new URL("../dados/skills-video", import.meta.url));
const LIMITE_INDICE = 64 * 1024 * 1024;
const LIMITE_ARQUIVO = 4 * 1024 * 1024;
const STATUS = new Set(["propria", "livre", "restrita", "desconhecida"]);
const AVISOS = {
  bloqueada: "A licença desta coleção limita a consulta à página do autor. O estúdio guarda só a ficha, sem instruções nem scripts.",
  desconhecida: "Licença não identificada: só para consulta privada neste PC. Não copie nem redistribua.",
  restrita: "Licença com restrições: confira os termos antes de qualquer uso comercial.",
};

export const normalizar = s => String(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const blobRelativo = sha => path.join("conteudo", sha.slice(0, 2), sha + ".txt");
const texto = (v, max) => typeof v === "string" ? v.slice(0, max) : "";
const inteiro = (v, padrao, min, max) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
};
const tamanho = n => Number.isSafeInteger(n) && n >= 0 && n <= LIMITE_ARQUIVO;
const vazio = () => ({ total: 0, encontrados: 0, itens: [], bytes: 0, totalScripts: 0 });

const ajustes = x => ["caminhos", "segredos"].filter(a => Array.isArray(x.ajustes) && x.ajustes.includes(a));
const bloqueada = x => x.status === "bloqueada" || x.licenca === "Proprietária";

// As coleções externas usam vocabulário de produção em inglês. Ordenar por
// palavras inteiras evita que "som" traga "wholesome" antes de "sound-design".
const equivalencias = new Map();
for (const grupo of [
  "legenda legendas captions caption subtitle subtitles", "texto letras tipografia typography type",
  "cinetica kinetic", "vetor vetorial vector", "foco focus", "interface ui", "ritmo rhythm timing",
  "som sons audio sound sfx", "trilha musica music score", "voz vozes voice speech tts",
  "sistema app software saas demo demonstracao", "cinetico cinetic",
  "produto product", "lancamento launch", "anuncio anuncios ads ad", "video videos",
  "apresentacao apresentacoes slides deck ppt", "imagem imagens image", "corte cortes cut",
  "edicao editar edit editing", "animar animacao animation motion", "efeito efeitos effect effects vfx",
  "roteiro storytelling script storyboard", "cor cores color palette", "revisar revisao review",
  "3d blender threejs", "exportar exportacao export render", "grafico graficos chart charts",
]) {
  const palavras = grupo.split(" ");
  for (const p of palavras) equivalencias.set(p,palavras);
}
const palavrasDe = t => new Set(t.split(/[^\p{L}\p{N}]+/u).filter(Boolean));
function relevancia(item, termos) {
  let soma = normalizar(item.nome) === termos.join(" ") ? 1000 : 0;
  for (const t of termos) {
    const outros = equivalencias.get(t);
    const area = item.termos.has(t) || outros?.some(o => item.termos.has(o));
    if (item.palavras.has(t)) soma += 20;
    else if (outros?.some(o => item.palavras.has(o))) soma += 14;
    else if (item.tituloBusca.includes(t)) soma += 8;
    else if (item.descritores.has(t)) soma += 7;
    else if (outros?.some(o => item.descritores.has(o))) soma += 6;
    else if (item.busca.includes(t)) soma += 3;
    else if (!area || (t.length < 3 && !outros)) return 0;
    if (area) soma += 4;
  }
  return soma;
}

function itemValido(x) {
  return !!x && typeof x === "object" && ID.test(x.id) && (bloqueada(x) || (HASH.test(x.sha256) && tamanho(x.bytes))) &&
    typeof x.nome === "string" && Array.isArray(x.scripts) && x.scripts.every(s => !!s && ID.test(s.id) &&
      HASH.test(s.sha256) && tamanho(s.bytes) && typeof s.nome === "string") &&
    new Set(x.scripts.map(s => s.id)).size === x.scripts.length;
}

export function criarSkillsVideo({ pasta = PASTA, emPreparo = false, incluirCinetic = pasta === PASTA && !emPreparo,
  incluirEdicao = pasta === PASTA && !emPreparo } = {}) {
  const raiz = path.resolve(pasta);
  let estado = null;

  function carregar() {
    const arquivo = path.join(raiz, emPreparo ? "indice.json.tmp" : "indice.json");
    let st;
    try { st = fs.lstatSync(arquivo); } catch { if (!incluirCinetic && !incluirEdicao) return (estado = null); }
    const chave = [st?.ino, st?.mtimeMs, st?.size, incluirCinetic ? revisaoCinetic : ""].join(":");
    if (estado?.chave === chave) return estado;
    // Um índice inválido também fica em memória, para não ser relido a cada consulta.
    estado = { chave, itens: new Map(), fontes: new Map(), lista: [], bytes: 0, totalScripts: 0, fichas: 0, scriptsUnicos: 0 };
    let dados;
    try {
      if (st?.isFile() && st.size <= LIMITE_INDICE) dados = JSON.parse(fs.readFileSync(arquivo, "utf8"));
    } catch { /* O Cinetic é independente do índice de importação. */ }
    const locais = dados?.formato === FORMATO && Array.isArray(dados.itens) ? dados.itens : [];
    const fixos = incluirCinetic ? pacoteCinetic().itens : [];
    estado.ausentes = incluirCinetic ? [...pacoteCinetic().ausentes] : [];
    if (incluirCinetic && !locais.length) estado.ausentes.push("coleção importada");
    // Um guia distribuído só preenche uma ausência. Uma ficha pessoal,
    // inclusive bloqueada, conserva seu próprio conteúdo e sua licença.
    const guias = new Map();
    for (const id of incluirEdicao ? idsGuias : []) {
      if (locais.some(x => x?.id === id || x?.nome === id)) continue;
      try { const p = pacoteGuia(id); guias.set(p.item, p); } catch { estado.ausentes.push(id); }
    }
    const blobs = new Map();
    const scripts = new Set();
    for (const x of [...fixos, ...guias.keys(), ...locais]) {
      if (!itemValido(x) || estado.itens.has(x.id)) continue;
      const integrado = fixos.includes(x);
      const fonte = integrado ? pacoteCinetic() : guias.get(x);
      const fontes = Array.isArray(x.fontes) ? x.fontes.filter(f => typeof f === "string") : [];
      const item = {
        id: x.id, nome: texto(x.nome, 120), descricao: bloqueada(x) ? "Somente a ficha de origem" : texto(x.descricao, 400), origem: texto(x.origem, 120),
        licenca: texto(x.licenca, 80), status: bloqueada(x) ? "bloqueada" : STATUS.has(x.status) ? x.status : "desconhecida",
        arquivo: texto(fontes[0], 400), copias: Math.max(1, fontes.length), sha256: x.sha256, bytes: x.bytes,
        integrado, lerInterno: fonte?.ler, guias: fonte ? x.guias.map(g => ({ ...g, ajustes: [] })) : [], ajustes: bloqueada(x) ? [] : ajustes(x),
        github: typeof x.github === "string" && /^[a-z0-9][\w-]{0,38}\/[a-z0-9][\w.-]{0,99}$/i.test(x.github) ? x.github : null,
        scripts: bloqueada(x) ? [] : x.scripts.map(s => ({ id: s.id, nome: texto(s.nome, 300),
          sha256: s.sha256, bytes: s.bytes, ajustes: ajustes(s) })),
      };
      item.categoria = classificarSkill(item);
      const { nome, termos } = categoriaDe(item.categoria);
      item.tituloBusca = normalizar(tituloSkill(item) + " " + item.nome);
      item.palavras = palavrasDe(item.tituloBusca);
      item.termos = new Set(normalizar(nome + " " + termos).split(" "));
      // Cruzar idiomas apenas em palavras inteiras, sem abrir as fichas e sem
      // elevar o conteúdo dos scripts à descrição de uma técnica.
      item.descritores = palavrasDe(normalizar([item.descricao, fonte ? x.assuntos : "",
        ...item.guias.map(g => g.nome)].join(" ")));
      item.busca = normalizar([item.tituloBusca, item.descricao, item.origem, item.licenca,
        ...item.scripts.map(s => s.nome), ...item.guias.map(g => g.nome)].join(" "));
      if (bloqueada(item)) estado.fichas++;
      else {
        for (const b of [item, ...item.scripts, ...item.guias]) blobs.set(b.sha256, b.bytes);
        for (const s of item.scripts) scripts.add(s.sha256);
      }
      estado.itens.set(item.id, item);
      for (const f of fontes) estado.fontes.set(f, item);
      estado.lista.push(item);
      estado.totalScripts += item.scripts.length;
    }
    estado.scriptsUnicos = scripts.size;
    for (const b of blobs.values()) estado.bytes += b;
    return estado;
  }

  // O caminho sai só do hash validado. Links dentro do pacote não levam a
  // leitura para fora dele, e um arquivo alterado não é servido.
  function ler(sha, bytes) {
    try {
      const base = fs.realpathSync.native(raiz);
      const arquivo = fs.realpathSync.native(path.join(base, blobRelativo(sha)));
      const rel = path.relative(base, arquivo);
      if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return null;
      const st = fs.statSync(arquivo);
      if (!st.isFile() || st.size !== bytes) return null;
      const dados = fs.readFileSync(arquivo);
      if (createHash("sha256").update(dados).digest("hex") !== sha) return null;
      return dados.toString("utf8");
    } catch { return null; }
  }

  const item = id => typeof id === "string" && ID.test(id) ? carregar()?.itens.get(id) || null : null;

  return {
    versao: () => carregar()?.chave ?? null,
    listar(opcoes) {
      const { busca = "", offset = 0, limite = 30, uso, nomeLocal, categoria, relacionadas } = opcoes ?? {};
      const e = carregar();
      if (!e) return vazio();
      const termos = normalizar(texto(busca, 120)).split(/\s+/).filter(Boolean);
      const contagens = new Map();
      const pontos = new Map();
      const achados = e.lista.filter(x => {
        if (nomeLocal && (x.nome !== nomeLocal || !(x.integrado || x.status === "propria" || x.origem === "Skills de apoio"))) return false;
        if (uso === "chat" && !["propria","livre"].includes(x.status)) return false;
        if (uso === "consulta" && !["restrita","desconhecida"].includes(x.status)) return false;
        if (uso === "ficha" && !bloqueada(x)) return false;
        if (uso === "proprias" && x.status !== "propria") return false;
        if (uso === "scripts" && !x.scripts.length) return false;
        if (termos.length && relacionadas) {
          const nota = relevancia(x,termos);
          if (!nota) return false;
          pontos.set(x,nota);
        } else if (!termos.every(t => x.busca.includes(t))) return false;
        contagens.set(x.categoria, (contagens.get(x.categoria) || 0) + 1);
        return !categoria || x.categoria === categoria;
      });
      if (termos.length && relacionadas) achados.sort((a,b) => pontos.get(b) - pontos.get(a));
      const categorias = categoriasSkills.map(({ id, nome }) => ({ id, nome, total: contagens.get(id) || 0 }));
      const inicio = inteiro(offset, 0, 0, Number.MAX_SAFE_INTEGER);
      const itens = achados.slice(inicio, inicio + inteiro(limite, 30, 1, 200)).map(x => ({
        id: x.id, nome: x.nome, descricao: x.descricao, origem: x.origem, licenca: x.licenca, status: x.status,
        categoria: x.categoria, scripts: x.scripts.length, ...(x.integrado && { integrado: true, revisao: revisaoCinetic }),
      }));
      return { total: e.lista.length, encontrados: achados.length, categorias, itens, bytes: e.bytes, totalScripts: e.totalScripts,
        scriptsUnicos: e.scriptsUnicos, fichas: e.fichas, ...(e.ausentes.length && { indisponiveis: [...e.ausentes] }) };
    },
    // Catálogo de estilos externos. Com a biblioteca neste PC, o guia abre aqui; sem ela, vai o link do autor.
    estilos() {
      const fontes = carregar()?.fontes;
      return estilosExternos.map(({ doc, ...e }) => {
        const x = fontes?.get("video-estilos:externas/repos/" + doc) ?? fontes?.get(doc.split("/").slice(-2).join("/"));
        const [repo, ...partes] = doc.split("/"), origem = repo.replace("__", "/");
        return { ...e, origem, guia: "https://github.com/" + origem + "/blob/HEAD/" + encodeURI(partes.join("/")),
          ...(x && !bloqueada(x) && { skillId: x.id, origem: x.origem, licenca: x.licenca }) };
      });
    },
    detalhes(id) {
      const x = item(id);
      const conteudo = x && (bloqueada(x) ? "" : x.lerInterno ? x.lerInterno(x.sha256) : ler(x.sha256, x.bytes));
      if (conteudo == null) return null;
      return {
        id: x.id, nome: x.nome, descricao: x.descricao, origem: x.origem, licenca: x.licenca, status: x.status,
        categoria: x.categoria,
        ...(x.integrado && { integrado: true, revisao: revisaoCinetic }),
        ...(x.lerInterno && { guias: x.guias.map(({ id, nome, bytes }) => ({ id, nome, bytes })) }),
        ...(x.github && { github: x.github }),
        aviso: AVISOS[x.status] || null, ajustes: [...x.ajustes], arquivo: x.arquivo, copias: x.copias, texto: conteudo,
        scripts: x.scripts.map(({ id: sid, nome, bytes, ajustes }) => ({ id: sid, nome, bytes, ajustes: [...ajustes] })),
      };
    },
    script(id, scriptId) {
      const x = item(id);
      const s = x && typeof scriptId === "string" && ID.test(scriptId)
        ? [...x.scripts, ...x.guias].find(a => a.id === scriptId) : null;
      const conteudo = s && (x.lerInterno ? x.lerInterno(s.sha256) : ler(s.sha256, s.bytes));
      return conteudo == null ? null : { nome: s.nome, texto: conteudo, ajustes: [...s.ajustes] };
    },
  };
}
