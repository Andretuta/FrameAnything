import {
  applyAutoFix,
  buildMetaCopyAndUtm,
  buildSeedancePrompt,
  detectAndromedaDuplicates,
  evaluateAllGates,
  generateAndromedaBatch,
  TEMPLATES,
} from "../shared/adsEngine.js";
import { criarBibliotecaVideo } from "./bibliotecaVideo.js";
import { ajustarMontagem, aplicarReceita, aplicarVisual, desfazerReceita, editarCena, editarPlano, historicoValido } from "./montagem.js";
import { experimentarEstilo, temPrograma, validarEscritaMotion } from "./montagem.js";
import { versaoDoVideo } from "./quadrosConversa.js";
import { montagemValida } from "../interface/src/studio/montagem.js";

export const camposRoteiro = ["nome", "hookPhrase1", "hookPhrase2", "midLabel1", "midLabel2", "barraTexto"];
export const opcionaisRoteiro = ["ctaText", "awareness", "framework", "template", "clipId", "proofId"];
const editaveis = new Set([...camposRoteiro, ...opcionaisRoteiro, "nivel", "destination", "proofSlice",
  "hookStartFrom", "cutSec", "groupStartFrom", "transition", "ctaStyle", "selfAiDisclosure",
  "motionStyleId", "motionStyleName"]);
const grupos = ["typography", "layout", "voice", "audio"];
const escalar = (v, tipo) => typeof v === tipo &&
  (tipo === "string" ? v.length <= 8000 : tipo === "boolean" || (tipo === "number" && Number.isFinite(v)));

// O servidor só pede a campanha demonstrativa em testes que precisam do lote legado.
function campanhaExemplo() {
  const campaign = {
    id: "camp-moto-br-01",
    nome: "Grupo Motos de Exemplo · Lote Andromeda",
    slug: "motos-de-exemplo",
    nicho: "Peças e Acessórios de Moto",
    landingUrl: "https://example.com/motos",
    objetivo: "Entrada em Grupo WhatsApp · Meta/TikTok Ads",
  };

  const clipLibrary = [
    {
      id: "B-01",
      prefixo: "B",
      categoria: "Motoboy",
      nome: "Motoboy acelerando avenida SP (9:16)",
      duracaoSec: 7.4,
      autorizadoAds: true,
      licenca: "Gravação própria autorizada",
      cena: "motoboy_avenida",
      cor: "#1e293b",
    },
    {
      id: "B-02",
      prefixo: "B",
      categoria: "Motoboy",
      nome: "Troca de óleo e kit relação na oficina",
      duracaoSec: 8.2,
      autorizadoAds: true,
      licenca: "Gravação própria autorizada",
      cena: "oficina_moto",
      cor: "#27272a",
    },
    {
      id: "P-01",
      prefixo: "P",
      categoria: "Pexels",
      nome: "Garagem noturna com moto esportiva",
      duracaoSec: 9.0,
      autorizadoAds: true,
      licenca: "Pexels License (comercial liberado)",
      cena: "garagem_moto",
      cor: "#17202a",
    },
    {
      id: "M-01",
      prefixo: "M",
      categoria: "Mixkit",
      nome: "Close em capacete e luvas na estrada",
      duracaoSec: 6.5,
      autorizadoAds: true,
      licenca: "Mixkit Stock Video Free (comercial)",
      cena: "capacete_estrada",
      cor: "#1c1f24",
    },
    {
      id: "R-01",
      prefixo: "R",
      categoria: "Memes",
      nome: "Reação olhando nota fiscal cara na oficina",
      duracaoSec: 5.2,
      autorizadoAds: true,
      licenca: "Acervo interno autorizado",
      cena: "reacao_nota",
      cor: "#241e1c",
    },
    {
      id: "Y-01",
      prefixo: "Y",
      categoria: "YouTube Autorizado",
      nome: "Review comparativo pneu esportivo (CC-BY)",
      duracaoSec: 11.0,
      autorizadoAds: true,
      licenca: "Creative Commons / Autorizado pelo canal",
      cena: "review_pneu",
      cor: "#1f2421",
    },
    {
      id: "X-01",
      prefixo: "X",
      categoria: "X / Twitter",
      nome: "Clipe viral pista molhada (só orgânico)",
      duracaoSec: 6.0,
      autorizadoAds: false,
      licenca: "Requer autorização comercial para Ads",
      cena: "viral_pista",
      cor: "#261b1e",
    },
    {
      id: "H-01",
      prefixo: "H",
      categoria: "Higgsfield IA",
      nome: "Hook Seedance 2.5 · Capacete caindo no balcão",
      duracaoSec: 4.0,
      autorizadoAds: true,
      licenca: "Higgsfield MCP (exige self_ai_disclosure)",
      cena: "higgsfield_capacete",
      cor: "#1a222b",
    },
    {
      id: "U-01",
      prefixo: "U",
      categoria: "Meus Vídeos",
      nome: "Unboxing caixa de peças no balcão da loja",
      duracaoSec: 8.8,
      autorizadoAds: true,
      licenca: "Acervo próprio (100% liberado)",
      cena: "unboxing_pecas",
      cor: "#20231e",
    },
  ];

  const proofRecordings = [
    {
      id: "proof-whats-motos",
      nome: "Grupo Motos de Exemplo · Gravação 01 (0:24)",
      duracaoSec: 24,
      cobrirTelefones: true,
      telefonesMascarados: 0,
      ofertas: [
        { hora: "09:14", titulo: "Capacete LS2 FF358 Sport Preto", precoDe: "R$ 689", precoPor: "R$ 419", loja: "Mercado Livre Oficial", desconto: "-39%" },
        { hora: "09:22", titulo: "Pneu Pirelli Diablo Rosso II 140/70-17", precoDe: "R$ 540", precoPor: "R$ 368", loja: "Loja Oficial Pirelli", desconto: "-32%" },
        { hora: "09:41", titulo: "Kit Relação DID + Corrente com Retentor", precoDe: "R$ 289", precoPor: "R$ 174", loja: "Distribuidora MotoParts", desconto: "-40%" },
        { hora: "10:05", titulo: "Jaqueta Impermeável X11 Evo 4", precoDe: "R$ 790", precoPor: "R$ 489", loja: "Amazon Prime BR", desconto: "-38%" },
        { hora: "10:18", titulo: "Óleo Motul 5100 10W40 (Kit 3 Litros)", precoDe: "R$ 219", precoPor: "R$ 142", loja: "Oficial Motul BR", desconto: "-35%" },
      ],
    },
    {
      id: "proof-whats-oficina",
      nome: "Grupo Peças Direto Fábrica · Gravação 02 (0:19)",
      duracaoSec: 19,
      cobrirTelefones: false,
      telefonesMascarados: 0,
      ofertas: [
        { hora: "11:02", titulo: "Escapamento Esportivo Pro Tork V3", precoDe: "R$ 349", precoPor: "R$ 219", loja: "Loja Oficial Pro Tork", desconto: "-37%" },
        { hora: "11:19", titulo: "Baú Givi 45L Monolock com Base", precoDe: "R$ 620", precoPor: "R$ 399", loja: "Distribuidora Givi", desconto: "-36%" },
        { hora: "11:35", titulo: "Luva X11 Blackout Proteção Carbono", precoDe: "R$ 189", precoPor: "R$ 109", loja: "Mercado Livre Full", desconto: "-42%" },
      ],
    },
  ];

  const audioTracks = [
    { id: "shooting-stars", nome: "Shooting Stars (Edit Feed)", origem: "Acervo Feed", bpm: 125, dropSec: 2.6, licencaAds: "Atenção (usar Meta Sound em Ads)" },
    { id: "sunroof", nome: "Sunroof (Instrumental)", origem: "Acervo Feed", bpm: 132, dropSec: 2.8, licencaAds: "Liberada Meta Sound Collection" },
    { id: "mixkit-trap", nome: "Mixkit Urban Garage Beat", origem: "Mixkit", bpm: 128, dropSec: 2.2, licencaAds: "Mixkit Commercial Free" },
    { id: "meta-pulse", nome: "Meta Sound · Drive Pulse 128", origem: "Meta Sound Collection", bpm: 128, dropSec: 2.4, licencaAds: "100% liberado Meta/IG Ads" },
  ];

  // Semeia 5 variações iniciais Andromeda (AD-01..AD-05)
  const seeded = generateAndromedaBatch(campaign.nicho, 0);
  seeded[0].id = "ad-01";
  seeded[0].status = "pronto";
  seeded[0].renderProgress = 100;
  seeded[0].outputs = {
    vertical9x16: "saida/ad-01_9x16_1080x1920.mp4",
    feed4x5: "saida/ad-01_4x5_1080x1350.mp4",
    poster: "saida/ad-01_poster.jpg",
    copyJson: "saida/ad-01_copy-meta.json",
  };
  seeded[1].id = "ad-02";
  seeded[2].id = "ad-03";
  seeded[3].id = "ad-04";
  // Deixa AD-04 intencionalmente com 1 bloqueio real (pílula 🔗 LINK em tráfego pago) para demonstrar o Gate em ação
  seeded[3].ctaStyle = "link_pill";
  seeded[3].ctaText = "🔗 LINK NA BIO";
  seeded[4].id = "ad-05";

  const higgsfield = {
    connected: true,
    plan: "Simulação local",
    credits: 420,
    lastSync: new Date().toISOString(),
    takes: [
      {
        id: "H-01",
        mode: "A",
        model: "Seedance 2.5",
        durationSec: 4,
        creditsCost: 18,
        prompt: buildSeedancePrompt(),
        createdAt: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
        selfAiDisclosure: true,
      },
    ],
  };

  return { campaign, clipLibrary, proofRecordings, audioTracks, seeded, higgsfield };
}

function campanhaLimpa() {
  return {
    campaign: { id: "camp-local", nome: "FrameAnything", slug: "frameanything", nicho: "", landingUrl: "", objetivo: "" },
    clipLibrary: [], proofRecordings: [], audioTracks: [], seeded: [],
    higgsfield: { connected: false, plan: "", credits: 0, lastSync: "", takes: [] },
  };
}

export function criarAdsStore(biblioteca = criarBibliotecaVideo({}), {
  revisao:emRevisao = false, recursosProducao, exemplos = !emRevisao,
} = {}) {
  const {campaign, clipLibrary, proofRecordings, audioTracks, seeded, higgsfield} =
    exemplos ? campanhaExemplo() : campanhaLimpa();
  const variations = new Map(seeded.map(v => [v.id, v]));
  let ultimoNumero = seeded.length;
  const opcoes = { template: TEMPLATES, clipId: clipLibrary, proofId: proofRecordings };

  function enrichVariation(v) {
    const qa = evaluateAllGates(v, clipLibrary, proofRecordings);
    const derivedStatus =
      v.status === "renderizando"
        ? "renderizando"
        : !qa.canExport
          ? "bloqueado"
          : v.status === "pronto"
            ? "pronto"
            : "rascunho";

    const { historicoEstilo, historicoConversa, aprovacao, ...publica } = v;
    return {
      ...publica,
      ...(aprovacao && aprovacao.versao === versaoDoVideo(v) && { aprovadaEm: aprovacao.quando }),
      ...(v.montagem && { podeDesfazerEstilo: historicoValido(historicoEstilo), montagemCompativel: montagemValida(v.montagem) }),
      status: derivedStatus,
      qa,
      metaCopy: buildMetaCopyAndUtm(v, campaign),
    };
  }

  function getState() {
    const list = [...variations.values()].map(enrichVariation);
    const andromedaWarnings = detectAndromedaDuplicates(list);
    return {
      campaign,
      variations: list,
      andromedaWarnings,
      simulado: ["render", "higgsfield", "ocr", "clipes"],
      gravacaoReal: { motor:"cinetic", protecao:"grupo", revisao:"todos_os_quadros" },
      clipLibrary,
      proofRecordings,
      audioTracks,
      higgsfield,
    };
  }

  function alterarEstilo(id, acao, args = {}) {
    const v = variations.get(id);
    if (!v) return null;
    if (v.status === "renderizando") throw new Error("Aguarde o fim da simulação para mudar o estilo.");
    let novo;
    if (acao === "aplicar" && emRevisao) {
      const montagem=experimentarEstilo(v.montagem,biblioteca.detalhes(args.receitaId));
      novo=ajustarMontagem({ ...v,montagem },{formato:args.formato ?? montagem.formato});
    } else if (acao === "aplicar") novo = aplicarReceita(v, biblioteca.detalhes(args.receitaId), args.formato);
    else if (acao === "visual") novo = aplicarVisual(v, biblioteca.detalhes(args.receitaId));
    else if (acao === "desfazer") novo = desfazerReceita(v);
    else if (acao === "editar") novo = editarCena(v, args.cenaId, args.mudancas);
    else if (acao === "ajustar") novo = ajustarMontagem(v, args);
    else throw new Error("Ação de montagem inválida.");
    if (acao === "aplicar" && args.segundos !== undefined) novo = ajustarMontagem(novo, { segundos: args.segundos });
    if (temPrograma(v.montagem) || temPrograma(novo.montagem)) {
      // As ações internas renovam a instância só depois de editar o corte atual.
      validarEscritaMotion(v.montagem, { ...novo.montagem, instancia: v.montagem?.instancia }, false);
    }
    novo.status = "rascunho";
    novo.renderProgress = 0;
    delete novo.outputs;
    variations.set(id, novo);
    return enrichVariation(novo);
  }

  function updateVariation(id, dados = {}, ignorados = []) {
    const curr = variations.get(id);
    if (!curr) return null;
    const patch = {};
    for (const [chave, valor] of Object.entries(dados)) {
      if (chave === "montagem") {
        if (curr.status === "renderizando") throw new Error("Aguarde o fim da simulação para editar as cenas.");
        if (temPrograma(curr.montagem) || temPrograma(valor))
          validarEscritaMotion(curr.montagem, valor, recursosProducao?.motion);
        patch.montagem = editarPlano(curr.montagem, valor);
      } else if (grupos.includes(chave) && valor && typeof valor === "object" && !Array.isArray(valor)) {
        for (const [campo, item] of Object.entries(valor)) {
          const tipo = Object.hasOwn(curr[chave], campo) ? typeof curr[chave][campo] : typeof item;
          if (/^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(campo) && !Object.hasOwn(Object.prototype, campo) && escalar(item, tipo)) {
            (patch[chave] ??= {})[campo] = item;
          } else ignorados.push(chave + "." + campo);
        }
      } else if (editaveis.has(chave) && escalar(valor, typeof (curr[chave] ?? "")) &&
                 (!Object.hasOwn(opcoes, chave) || opcoes[chave].some(o => o.id === valor))) {
        patch[chave] = valor;
      } else ignorados.push(chave);
    }
    if (!Object.keys(patch).length) throw new Error("Envie pelo menos um campo editável com valor válido.");
    const merged = {
      ...curr,
      ...patch,
      typography: { ...curr.typography, ...(patch.typography || {}) },
      layout: { ...curr.layout, ...(patch.layout || {}) },
      voice: { ...curr.voice, ...(patch.voice || {}) },
      audio: { ...curr.audio, ...(patch.audio || {}) },
    };
    // Regra automática do destino Meta/TikTok Ads vs Orgânico
    if (patch.destination === "meta_ads" && curr.destination !== "meta_ads") {
      if (merged.ctaStyle === "link_pill" || /🔗|link/i.test(merged.ctaText || "")) {
        merged.ctaStyle = "barra_branca";
        merged.ctaText = "toca aqui embaixo 👇";
      }
    }
    if (merged.status === "pronto") {
      merged.status = "rascunho";
      merged.renderProgress = 0;
      delete merged.outputs;
    }
    variations.set(id, merged);
    return enrichVariation(merged);
  }

  function autoFixVariation(id) {
    const curr = variations.get(id);
    if (!curr) return null;
    const fixed = applyAutoFix(curr);
    // Preferência da demonstração. Não atesta proteção do arquivo real.
    const proof = proofRecordings.find(p => p.id === fixed.proofId);
    if (proof && !proof.cobrirTelefones) {
      proof.cobrirTelefones = true;
      proof.telefonesMascarados = 0;
    }
    // Garante clipe autorizado se em Meta Ads
    const clip = clipLibrary.find(c => c.id === fixed.clipId);
    if (fixed.destination === "meta_ads" && clip && !clip.autorizadoAds) {
      fixed.clipId = "P-01";
    }
    variations.set(id, fixed);
    return enrichVariation(fixed);
  }

  function adicionarLote(itens) {
    return itens.map(item => {
      let id;
      do { id = "ad-" + String(++ultimoNumero).padStart(2, "0"); } while (variations.has(id));
      const v = { ...item, id, code: id.toUpperCase(), status: "rascunho", renderProgress: 0 };
      variations.set(id, v);
      return enrichVariation(v);
    });
  }

  function criarVariacoes(roteiros) {
    if (!Array.isArray(roteiros) || roteiros.length < 1 || roteiros.length > 10) {
      throw new Error("Envie entre 1 e 10 roteiros.");
    }
    const bases = generateAndromedaBatch(campaign.nicho, 0);
    const itens = roteiros.map((roteiro, i) => {
      const item = { ...bases[i % bases.length] };
      if (!roteiro || typeof roteiro !== "object" || Array.isArray(roteiro)) throw new Error("Roteiro inválido.");
      for (const chave of new Set([...camposRoteiro, ...Object.keys(roteiro)])) {
        if (!camposRoteiro.includes(chave) && !opcionaisRoteiro.includes(chave)) throw new Error("Campo inválido: " + chave);
        const valor = roteiro[chave];
        if (typeof valor !== "string" || !valor.trim() || valor.length > 120) {
          throw new Error(`Roteiro ${i + 1}: ${chave} precisa de 1 a 120 caracteres.`);
        }
        if (opcoes[chave] && !opcoes[chave].some(o => o.id === valor)) {
          throw new Error(`Escolha ${chave} entre: ${opcoes[chave].map(o => o.id).join(", ")}.`);
        }
        item[chave] = valor.trim();
      }
      return item;
    });
    return adicionarLote(itens);
  }

  function createAndromedaBatch(topic) {
    return adicionarLote(generateAndromedaBatch(topic || campaign.nicho, 0));
  }

  function addClip(clip) {
    const duracaoSec = Number(clip.duracaoSec ?? 6);
    if (!Number.isFinite(duracaoSec) || duracaoSec <= 0 ||
        ["prefixo", "categoria", "nome", "licenca", "cena", "cor"].some(k =>
          clip[k] !== undefined && !escalar(clip[k], "string"))) {
      throw new Error("Confira o nome, a duração e os dados do clipe.");
    }
    const prefix = String(clip.prefixo || "U").toUpperCase();
    const count = clipLibrary.filter(c => c.prefixo === prefix).length + 1;
    const item = {
      id: `${prefix}-${String(count).padStart(2, "0")}`,
      prefixo: prefix,
      categoria: clip.categoria || "Meus Vídeos",
      nome: String(clip.nome || "Novo clipe enviado").trim(),
      duracaoSec,
      autorizadoAds: clip.autorizadoAds !== false,
      licenca: clip.licenca || "Acervo próprio (100% liberado)",
      cena: clip.cena || "unboxing_pecas",
      cor: clip.cor || "#1e242b",
    };
    clipLibrary.unshift(item);
    return item;
  }

  function generateHiggsfieldTake({ mode = "A", model = "Seedance 2.5", durationSec = 4, prompt, targetVariationId } = {}) {
    const duracao = Number(durationSec);
    if (!["A", "B", "C"].includes(mode) || !escalar(model, "string") || !Number.isFinite(duracao) || duracao <= 0 ||
        (prompt !== undefined && typeof prompt !== "string")) {
      throw new Error("Confira o modo, o modelo e a duração da simulação.");
    }
    const cost = mode === "B" ? 32 : mode === "C" ? 12 : 18;
    if (!higgsfield.connected) {
      throw new Error("Ative a simulação de Higgsfield para criar um exemplo.");
    }
    if (higgsfield.credits < cost) {
      throw new Error("O saldo de exemplo é insuficiente para esta simulação.");
    }
    higgsfield.credits -= cost;
    const nextNum = clipLibrary.filter(c => c.prefixo === "H").length + 1;
    const clipId = `H-${String(nextNum).padStart(2, "0")}`;
    const finalPrompt = String(prompt || buildSeedancePrompt()).trim();

    const clip = {
      id: clipId,
      prefixo: "H",
      categoria: "Higgsfield IA",
      nome: `${model} (${durationSec}s) · Modo ${mode}`,
      duracaoSec: duracao,
      autorizadoAds: true,
      licenca: "Higgsfield MCP (exige self_ai_disclosure)",
      cena: "higgsfield_capacete",
      cor: "#1b242c",
    };
    clipLibrary.unshift(clip);

    const take = {
      id: clipId,
      mode,
      model,
      durationSec: duracao,
      creditsCost: cost,
      prompt: finalPrompt,
      createdAt: new Date().toISOString(),
      selfAiDisclosure: true,
    };
    higgsfield.takes.unshift(take);

    if (targetVariationId && variations.has(targetVariationId)) {
      const target = variations.get(targetVariationId);
      target.clipId = clipId;
      target.selfAiDisclosure = true;
      variations.set(targetVariationId, target);
    }

    return { take, clip, credits: higgsfield.credits };
  }

  function applyBulkProof({ proofId, cobrirTelefones = true }) {
    const proof = proofRecordings.find(p => p.id === proofId);
    if (!proof) throw new Error("Gravação de prova não encontrada.");
    if (cobrirTelefones) {
      proof.cobrirTelefones = true;
      proof.telefonesMascarados = 0;
    }
    const slices = ["a", "b", "c"];
    let idx = 0;
    for (const v of variations.values()) {
      v.proofId = proof.id;
      v.proofSlice = slices[idx % slices.length];
      v.groupStartFrom = Number((idx * 2.4 + 1.0).toFixed(1));
      idx += 1;
    }
    return getState();
  }

  function deleteVariation(id) {
    return variations.delete(id);
  }

  let revisao = 0;
  const assinantes = new Set();
  function marcarMudanca(origem = "manual") {
    revisao++;
    for (const fn of assinantes) fn(origem);
  }
  function aoMudar(fn) {
    assinantes.add(fn);
    return () => assinantes.delete(fn);
  }
  function exportar() {
    return structuredClone({
      campaign, variations: [...variations.values()], clipLibrary, proofRecordings, audioTracks, higgsfield, ultimoNumero,
    });
  }
  function importar(dump) {
    const dados = structuredClone(dump);
    Object.assign(campaign, dados.campaign);
    Object.assign(higgsfield, dados.higgsfield);
    delete higgsfield.account;
    for (const [nome, lista] of Object.entries({ clipLibrary, proofRecordings, audioTracks })) {
      if (Array.isArray(dados[nome])) {
        lista.length = 0;
        for (const item of dados[nome]) lista.push(item);
      }
    }
    if (Array.isArray(dados.variations)) {
      variations.clear();
      ultimoNumero = Number.isSafeInteger(dados.ultimoNumero) ? dados.ultimoNumero : 0;
      for (const item of dados.variations) {
        if (item.status === "renderizando") {
          item.status = "rascunho";
          item.renderProgress = 0;
          delete item.outputs;
        }
        variations.set(item.id, item);
        ultimoNumero = Math.max(ultimoNumero, Number(/^AD-(\d+)$/.exec(item.code)?.[1] || 0));
      }
    }
  }

  return {
    recursosProducao, exportar, importar, aoMudar, marcarMudanca, versao: () => revisao,
    campaign,
    variations,
    clipLibrary,
    proofRecordings,
    audioTracks,
    higgsfield,
    enrichVariation,
    getState,
    biblioteca,
    alterarEstilo,
    updateVariation,
    autoFixVariation,
    createAndromedaBatch,
    criarVariacoes,
    incluirMontagem(item) {
      const anterior = ultimoNumero;
      const { id, code } = adicionarLote([item])[0];
      return { id, code, reverter() { variations.delete(id); ultimoNumero = anterior; } };
    },
    addClip,
    generateHiggsfieldTake,
    applyBulkProof,
    deleteVariation,
  };
}
