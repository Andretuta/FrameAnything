import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { receitasVideo } from "./receitasVideo.js";
import { cenasPacote } from "./montagem.js";

const executar = promisify(execFile);
const pastaProjeto = fileURLToPath(new URL("../", import.meta.url));
const normalizar = s => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const rotulos = { estilo: "CATALOGO-ESTILOS.md", skill: "CATALOGO-SKILLS.md" };
// Somente as receitas embutidas e os pacotes catalogados têm amostras públicas.
// Nenhuma listagem ou nome de arquivo livre do acervo entra na vitrine.
const vitrine = new Map(receitasVideo.map(item => [item.id, item.formato || "9:16"]));

// O mapa das amostras do dono é um JSON local, fora do repositório.
function lerAmostras(arquivo) {
  if (!arquivo) return {};
  try {
    const { amostras, amostrasFeed } = JSON.parse(fs.readFileSync(arquivo, "utf8").replace(/^\uFEFF/, ""));
    return { amostras, amostrasFeed };
  } catch {
    console.warn("Mapa de amostras ilegível. Confira ESTUDIO_VIDEO_AMOSTRAS.");
    return {};
  }
}

function pastasLocais() {
  const env = process.env;
  const projeto = env.ESTUDIO_VIDEO_PROJETO;
  return {
    projeto, skills: projeto && path.join(projeto, ".agents", "skills"), apoio: path.join(homedir(), ".codex", "skills"),
    biblioteca: env.ESTUDIO_VIDEO_ESTILOS,
    temporarios: env.ESTUDIO_VIDEO_TEMP,
    eventos: env.ESTUDIO_VIDEO_EVENTOS,
    ofertas: env.ESTUDIO_VIDEO_OFERTAS,
    clipador: env.ESTUDIO_VIDEO_CORTES,
    motion: path.join(pastaProjeto, "motion_pacotes", "_vitrine"),
    ...lerAmostras(env.ESTUDIO_VIDEO_AMOSTRAS),
  };
}

// Não aceita um caminho da requisição. Mesmo uma junção dentro de uma mídia
// autorizada não pode redirecionar a leitura para fora da pasta de origem.
function arquivoLocal(raiz, relativo) {
  if (!raiz) return null;
  try {
    const base = fs.realpathSync.native(raiz);
    const arquivo = fs.realpathSync.native(path.resolve(base, relativo));
    const rel = path.relative(base, arquivo);
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return null;
    const stat = fs.statSync(arquivo);
    if (!stat.isFile() || stat.size === 0) return null;
    return { arquivo, chave: Math.floor(stat.mtimeMs) + "-" + stat.size, tamanho: stat.size };
  } catch { return null; }
}

function lerPequeno(raiz, nome, limite) {
  const local = arquivoLocal(raiz, nome);
  if (!local || local.tamanho > limite) return "";
  try { return fs.readFileSync(local.arquivo, "utf8"); } catch { return ""; }
}

// Só a descrição visual da ficha é exibida. Caminhos, comandos e instruções dos
// repositórios de referência ficam fora da resposta e do contexto da conversa.
function assinaturaVisual(ficha) {
  const trecho = /^- \*\*O que é:\*\* ([^\r\n]{1,500})/m.exec(ficha)?.[1]?.trim();
  if (!trecho || /[\\<>]|:\/\/|[\w.-]+@|:$/.test(trecho)) return "";
  return trecho[0].toLocaleUpperCase("pt-BR") + trecho.slice(1).replaceAll("**", "").replaceAll("`", "");
}

function extrairReferencias(raiz) {
  const ler = nome => lerPequeno(raiz, "externas/" + nome, 4_000_000).split(/\r?\n/);
  const licencas = new Map();
  for (const linha of ler("INDICE.md")) {
    const m = /^\| \[([\w.-]+\/[\w.-]+)\][^|]+\| ([^|]+)\|/.exec(linha);
    if (m) licencas.set(m[1], m[2].trim().slice(0, 60));
  }
  const itens = [];
  for (const [tipo, arquivo] of Object.entries(rotulos)) {
    for (const linha of ler(arquivo)) {
      const m = /^\| ([\w.-]+\/[\w.-]+) \| \*\*(.{1,240}?)\*\* \| (.*?) \| `repos\//.exec(linha);
      if (!m) continue;
      const [, repo, nome, descricao] = m;
      const item = { tipo, repo, nome, descricao: descricao.slice(0, 280), licenca: licencas.get(repo) || "A conferir" };
      itens.push({ item, busca: normalizar([repo, nome, item.descricao, item.licenca].join(" ")) });
    }
  }
  return itens;
}

// Uma só extração leve por vez. Um pedido cancelado não abre outro processo
// para a mesma capa. Não há transcodificação de vídeos no carregamento.
function criarCapas(pasta) {
  const pendentes = new Map();
  let anterior = Promise.resolve();
  return function obterCapa(midia) {
    if (midia.capa) return Promise.resolve({ arquivo: midia.capa.arquivo });
    const chave = createHash("sha256").update([midia.arquivo, midia.chave, midia.tempo, "capa-1"].join("|")).digest("hex");
    const destino = pasta && path.join(pasta, "capas-video", chave + ".jpg");
    if (destino && fs.existsSync(destino)) return Promise.resolve({ arquivo: destino });
    if (pendentes.has(chave)) return pendentes.get(chave);
    const tarefa = anterior.then(async () => {
      const { stdout } = await executar("ffmpeg", [
        "-nostdin", "-v", "error", "-threads", "1", "-ss", String(midia.tempo), "-i", midia.arquivo,
        "-an", "-sn", "-frames:v", "1", "-filter_threads", "1", "-vf", "scale=432:-2",
        "-threads", "1", "-q:v", "4", "-f", "image2pipe", "-vcodec", "mjpeg", "pipe:1",
      ], { encoding: "buffer", maxBuffer: 1_500_000, timeout: 9000, windowsHide: true });
      if (!stdout.length) throw new Error("Não foi possível extrair o quadro.");
      if (destino) {
        try {
          await fs.promises.mkdir(path.dirname(destino), { recursive: true });
          const tmp = destino + "." + process.pid + ".tmp";
          await fs.promises.writeFile(tmp, stdout, { mode: 0o600 });
          await fs.promises.rename(tmp, destino);
        } catch { /* Sem espaço para cache, sirva apenas o quadro em memória. */ }
      }
      return { bytes: stdout };
    }).finally(() => pendentes.delete(chave));
    pendentes.set(chave, tarefa);
    anterior = tarefa.catch(() => {});
    return tarefa;
  };
}

export function criarBibliotecaVideo(store, opcoes = {}) {
  const pastas = opcoes.pastasVideo ?? pastasLocais();
  const capa = criarCapas(opcoes.pastaDados);
  const pacotes = (store.estilos || []).filter(e => /^[a-zA-Z0-9_.-]+$/.test(e.id));
  const itens = new Map(receitasVideo.map(e => [e.id, e]));
  for (const e of pacotes) itens.set(e.id, { ...e, categoria: "Motion", rotulo: e.familia_nome,
    pacote: true, cenas: cenasPacote(e) });
  const fontes = new Map();
  let referencias, versaoDasSkills, externas;

  // Demonstrações dos autores para os estilos da aba Novos, ao lado da vitrine original.
  function externa(id) {
    if (!externas) {
      externas = new Map();
      const pasta = pastas.motion && path.join(pastas.motion, "..", "_externos");
      try {
        for (const [nome, item] of Object.entries(JSON.parse(lerPequeno(pasta, "previas.json", 500_000)))) {
          const capa = arquivoLocal(pasta, nome + ".webp");
          if (capa) externas.set(nome, { ...item, tempo: 0, capa, ...(item.duracao && arquivoLocal(pasta, nome + ".mp4")) });
        }
      } catch { /* Sem as demonstrações, a aba continua com as cores de cada estilo. */ }
    }
    return externas.get(id) || null;
  }

  function midia(id, feed = false) {
    const item = itens.get(id);
    if (!item) return externa(id);
    // Fora do estúdio local só saem amostras públicas; a do dono vem primeiro neste PC.
    const dono = !opcoes.aberto && !item.pacote && (feed ? pastas.amostrasFeed : pastas.amostras)?.[id];
    if (Array.isArray(dono)) {
      const [nome, tempo, duracao, formato = "9:16"] = dono;
      const [raiz, ...partes] = String(nome).split("/");
      const local = arquivoLocal(pastas[raiz], partes.join("/"));
      if (local) return { ...local, tempo, duracao, formato };
    }
    const formato = item.pacote ? "16:9" : vitrine.get(id);
    if (feed || !formato) return null;
    const local = arquivoLocal(pastas.motion, id + ".mp4");
    return local && { ...local, tempo: 2.4, duracao: 5, formato, capa: arquivoLocal(pastas.motion, id + ".webp") };
  }

  function origem(item) {
    if (item.pacote || opcoes.aberto) return null;
    const versao = opcoes.skillsVideo?.versao?.();
    if (versao !== versaoDasSkills) {
      fontes.clear();
      versaoDasSkills = versao;
    }
    if (!fontes.has(item.id)) {
      const ficha = lerPequeno(pastas.biblioteca, "references/estilos.md", 300_000)
        .split(/^## /m).find(s => s.startsWith(item.guia + ". ")) || "";
      const arquivos = item.skills.map(nome => {
        const pacote = opcoes.skillsVideo;
        const item = pacote?.listar({ nomeLocal: nome, limite: 1 }).itens[0];
        const fichaLocal = item?.nome === nome && pacote.detalhes(item.id);
        // Sem o pacote, a receita embutida e a verificação de origem continuam funcionando.
        const md = fichaLocal?.texto || lerPequeno(pastas.skills, nome + "/SKILL.md", 200_000) ||
          lerPequeno(pastas.apoio, nome + "/SKILL.md", 200_000);
        return { nome, md, id: fichaLocal?.id };
      });
      const revisao = createHash("sha256").update([ficha, ...arquivos.map(a => a.md)].join("\n")).digest("hex").slice(0, 12);
      fontes.set(item.id, { ficha: !!ficha, revisao, assinatura: assinaturaVisual(ficha),
        skills: arquivos.map(a => ({ nome: a.nome, presente: !!a.md, ...(a.id && { id: a.id }) })) });
    }
    return fontes.get(item.id);
  }

  function previa(id, feed = false) {
    const m = midia(id, feed);
    if (!m) return null;
    const base = "/api/studio/estilos/" + encodeURIComponent(id);
    const versao = "?v=" + m.chave + "-" + m.tempo + (feed ? "&feed=1" : "");
    const capa = m.capa ? "?v=" + m.capa.chave : versao;
    return { formato: m.formato, duracao: m.duracao, capa: base + "/capa" + capa, video: m.arquivo ? base + "/video" + versao : null,
      ...(m.credito && { credito: m.credito }) };
  }

  function listar() {
    return [...itens.values()].map(item => {
      const { id, nome, familia, rotulo, categoria, resumo, pacote, cores } = item;
      const principal = previa(id), feed = previa(id, true);
      return { id, nome, familia, rotulo, categoria, pacote: !!pacote, cores,
        ...(pacote && { uso: item.uso, licenca: item.licenca }),
        resumo: resumo.slice(0, 210), cenas: item.cenas.length, fps: item.fps || 30,
        skills: item.skills, ...(principal || feed || { formato: item.formato || (pacote ? "16:9" : "9:16"), capa: null, video: null }),
        ...(principal && feed && { feed }) };
    });
  }

  function detalhes(id) {
    const item = itens.get(id);
    if (!item) return null;
    const detalhe = item.pacote ? { ...item, texto: store.guias?.[id] || "" } : { ...item, origem: origem(item) };
    // Identifica a adaptação efetivamente aplicada, inclusive em instalações
    // sem as fontes locais. Uma mudança no catálogo não reescreve projetos.
    const revisao = createHash("sha256").update(JSON.stringify(detalhe)).digest("hex").slice(0, 12);
    return { ...detalhe, revisao };
  }

  function pesquisar({ q, tipo, pagina }) {
    const t = Object.hasOwn(rotulos, tipo) ? tipo : "";
    const termos = normalizar(typeof q === "string" ? q.slice(0, 100) : "").trim().split(/\s+/);
    const n = Math.min(1000, Math.max(1, Number.parseInt(pagina, 10) || 1));
    referencias ??= extrairReferencias(pastas.biblioteca);
    const selecionados = referencias.filter(x => (!t || x.item.tipo === t) && termos.every(s => x.busca.includes(s)));
    return { total: selecionados.length, disponiveis: referencias.length, pagina: n,
      referencias: selecionados.slice((n - 1) * 24, n * 24).map(x => x.item) };
  }

  return { listar, detalhes, midia, previa, capa, pesquisar, atualizar() { fontes.clear(); referencias = externas = undefined; } };
}

export function servirEstilos(router, biblioteca, ads, aberto, skillsVideo) {
  router.get("/ads/estilos", (req, res) => {
    if (req.query.atualizar === "1") biblioteca.atualizar();
    const variacoes = [...ads.variations.values()].map(({ id, code, nome, montagem, motionStyleId, motionStyleName }) =>
      ({ id, code, nome, receitaId: montagem?.receitaId, instancia: montagem?.instancia || null, motionStyleId, motionStyleName }));
    res.set("Cache-Control", "no-store").json({ estilos: biblioteca.listar(), novos: aberto ? [] : (skillsVideo?.estilos?.() ?? []).map(e => ({ ...e, ...biblioteca.previa(e.id) })), variacoes, local: !aberto });
  });
  router.get("/ads/estilos/referencias", (req, res) => {
    if (aberto) return res.status(403).json({ erro: "As referências estão disponíveis somente neste PC." });
    res.json(biblioteca.pesquisar(req.query));
  });
  router.get("/ads/estilos/:id/receita", (req, res) => {
    const detalhe = biblioteca.detalhes(req.params.id);
    if (!detalhe) return res.status(404).json({ erro: "Estilo não encontrado." });
    res.json(detalhe);
  });
  router.get("/ads/estilos/:id/:tipo(video|capa)", async (req, res) => {
    if (req.get("Sec-Fetch-Site") === "cross-site") return res.sendStatus(403);
    const m = biblioteca.midia(req.params.id, req.query.feed === "1");
    if (!m || (req.params.tipo === "video" && !m.arquivo)) return res.status(404).json({ erro: "Exemplo indisponível neste computador." });
    res.set({ "Cross-Origin-Resource-Policy": "same-origin", "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400" });
    try {
      const resultado = req.params.tipo === "capa" ? await biblioteca.capa(m) : m;
      if (res.destroyed) return;
      if (resultado.bytes) return res.type("jpeg").send(resultado.bytes);
      res.sendFile(resultado.arquivo, { cacheControl: false }, erro => {
        if (!erro || res.destroyed) return;
        if (res.headersSent) return res.end();
        if (erro.status === 416) res.set("Content-Range", "bytes */" + m.tamanho);
        res.status(erro.status === 416 ? 416 : 404).end();
      });
    } catch { if (!res.destroyed) res.status(503).json({ erro: "Capa indisponível. Abra o vídeo para conferir." }); }
  });
}
