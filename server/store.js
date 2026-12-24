import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const PALETA_FALLBACK = [
  ["#16233a", "#0f172a", "#d9a43b", "#f6efe6", "#b65a3a"],
  ["#17141f", "#271d3a", "#9b7bff", "#f5f2ff", "#e6a43c"],
  ["#141e1b", "#1e322c", "#52b788", "#eef7f2", "#d9a43b"],
  ["#1f1715", "#35221d", "#e07a5f", "#fbf4f1", "#f2cc8f"],
  ["#101824", "#1b2a41", "#5bc0be", "#f0f7fa", "#f4a261"],
];

function lerJsonSeguro(caminho, padrao) {
  try {
    return JSON.parse(readFileSync(caminho, "utf8"));
  } catch {
    return padrao;
  }
}

export function slugProjeto(titulo) {
  const base = String(titulo || "novo-video")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "novo-video";
}

export function lerVersao(rootDir) {
  try {
    const raw = readFileSync(path.join(rootDir, "VERSAO.txt"), "utf8").trim();
    const m = raw.match(/(\d+\.\d+\.\d+)/);
    return { texto: raw, numero: m ? m[1] : "1.0.5", rotulo: m ? `v${m[1]}` : raw };
  } catch {
    return { texto: "PANDORA Gratuito · versão 1.0.5", numero: "1.0.5", rotulo: "v1.0.5" };
  }
}

export function lerNovidades(rootDir) {
  const versao = lerVersao(rootDir);
  try {
    const md = readFileSync(path.join(rootDir, "NOVIDADES.md"), "utf8");
    const notas = [];
    let atual = null;
    for (const linha of md.split(/\r?\n/)) {
      const h = /^##\s+(.+)$/.exec(linha.trim());
      if (h) {
        atual = { versao: h[1].trim(), itens: [] };
        notas.push(atual);
        continue;
      }
      if (!atual) continue;
      if (/^-\s+/.test(linha)) {
        atual.itens.push(linha.replace(/^-\s+/, "").trim());
      } else if (/^\s{2,}\S/.test(linha) && atual.itens.length) {
        atual.itens[atual.itens.length - 1] += " " + linha.trim();
      }
    }
    return { atual: versao.numero, abrir: false, notas };
  } catch {
    return { atual: versao.numero, abrir: false, notas: [] };
  }
}

function extrairCores(pacote, idx) {
  const cores = [];
  const ed = pacote?.edicao || {};
  if (ed.transicao?.cor) cores.push(ed.transicao.cor);
  if (ed.cartao?.cor_borda) cores.push(ed.cartao.cor_borda);
  if (ed.transicao?.luz_cor) cores.push(ed.transicao.luz_cor);
  if (ed.legenda?.cor) cores.push(ed.legenda.cor);
  if (ed.legenda?.destaque) cores.push(ed.legenda.destaque);
  const base = PALETA_FALLBACK[idx % PALETA_FALLBACK.length];
  const unicas = [...new Set(cores.filter(c => typeof c === "string" && c.startsWith("#")))];
  return unicas.length >= 4 ? unicas.slice(0, 5) : base;
}

export function carregarEstilosMotion(rootDir) {
  const cortes = lerJsonSeguro(path.join(rootDir, "beta_cortes.json"), { fora: [], estilos: [] });
  const lista = [];
  const capas = {};
  const guias = {};

  (cortes.estilos || []).forEach(([id, familiaNome], idx) => {
    const dir = path.join(rootDir, "motion_pacotes", id);
    const pacote = lerJsonSeguro(path.join(dir, "pacote.json"), null);
    if (!pacote) return;

    const cenas = Array.isArray(pacote.cenas) ? pacote.cenas : [];
    const inteiras = cenas.filter(c => c.cobre !== false).length;
    const porCima = cenas.filter(c => c.cobre === false).length;
    const vitrinePath = path.join(rootDir, "motion_pacotes", "_vitrine", `${id}.mp4`);
    const temDemo = existsSync(vitrinePath);
    const receitaPath = path.join(dir, "receita.md");
    const receita = existsSync(receitaPath) ? readFileSync(receitaPath, "utf8") : "";

    const familiaId = slugProjeto(familiaNome);
    lista.push({
      id,
      nome: pacote.nome || id,
      familia: familiaId,
      familia_nome: familiaNome || "Outros",
      formato_ideal: "16:9",
      resumo: pacote.tecnica || pacote.origem || "",
      origem: pacote.origem || "",
      licenca: pacote.licenca || "",
      cores: extrairCores(pacote, idx),
      paletas: [],
      uso: { inteiras, por_cima: porCima },
      pacote: true,
      guia: true,
      cenas: cenas.map(c => ({ nome: c.nome, quando: c.quando, cobre: c.cobre !== false })),
    });

    capas[id] = {
      capa: false,
      demo: temDemo ? `/vitrine-motion/${encodeURIComponent(id)}.mp4` : null,
    };

    const textoGuia =
      receita ||
      [
        `# ${pacote.nome || id}`,
        "",
        pacote.tecnica ? `Técnica: ${pacote.tecnica}` : "",
        pacote.origem ? `Origem: ${pacote.origem}` : "",
        pacote.licenca ? `Licença: ${pacote.licenca}` : "",
        "",
        "## Cenas incluídas",
        ...cenas.map(c => `- ${c.nome}: ${c.quando || ""}`),
      ]
        .filter(Boolean)
        .join("\n");

    guias[id] = textoGuia;
  });

  return { cortes, estilos: lista, capas, guias };
}

export function criarStore(rootDir) {
  const versao = lerVersao(rootDir);
  const novidades = lerNovidades(rootDir);
  const { cortes, estilos, capas, guias } = carregarEstilosMotion(rootDir);
  const cfgBase = lerJsonSeguro(path.join(rootDir, "config.exemplo.json"), {});

  const config = {
    ...cfgBase,
    canais: ["Canal Principal"],
    pasta_projetos: "projetos",
    ia_preset: "pre_selecionado",
    modelo_pela_tarefa: true,
    assistente_ok: true,
    inteligencia: {
      selo: {
        curto: "Claude Sonnet",
        texto: "Claude Sonnet · ambiente web",
        detalhe: "Configuração local de demonstração no navegador",
        testada: true,
      },
      programas: { claude: true, codex: false, antigravity: false, opencode: false },
      funcoes: [
        { id: "escrita", nome: "Roteirista", efetiva: ["sonnet"] },
        { id: "direcao", nome: "Diretor de cena", efetiva: ["sonnet"] },
        { id: "motion", nome: "Motion", efetiva: ["sonnet"] },
        { id: "busca", nome: "Busca de mídia", efetiva: ["haiku"] },
        { id: "visao", nome: "Olhar imagens", efetiva: ["sonnet"] },
        { id: "diretor", nome: "Diretor", efetiva: [] },
      ],
    },
    mistura: {
      realPct: 40,
      motionPct: 20,
      iaPct: 40,
    },
  };

  const pastas = ["Documentários", "Curiosidades"];
  const agoraIso = new Date().toISOString();

  const projetos = new Map();
  const adicionarProjetoInicial = p => projetos.set(p.nome, p);

  adicionarProjetoInicial({
    nome: "a-fossa-das-marianas",
    titulo: "A Fossa das Marianas: o ponto mais fundo do planeta",
    formato: "16:9",
    modo: "longo",
    estado: "espera",
    falta: "roteiro",
    ultima_ok: null,
    chars: 0,
    minutos: 10,
    pasta: "Documentários",
    arquivado: false,
    fechado: false,
    automatico: false,
    atualizado: agoraIso,
    entrada: {
      titulo: "A Fossa das Marianas: o ponto mais fundo do planeta",
      texto: "Uma expedição visual pelos 11 km de profundidade no Oceano Pacífico, da pressão extrema às criaturas bioluminescentes.",
      publico: "Curiosos sobre ciência, oceanos e grandes mistérios da Terra",
      tom: "Documental, envolvente e visual",
      idioma: "Português (Brasil)",
      canal: "Canal Principal",
      tipo_video: "noticia",
      chars_alvo: 10000,
      motion: { estilo: "pandora.arquivo" },
      referencias: [],
    },
    roteiro: { texto: "", caracteres: 0 },
    aprovacoes: {},
    voz: null,
    etapas: [],
    revisao: [],
  });

  const textoRelampagos =
    "Em uma fração de segundo, o ar acima da sua cabeça aquece cinco vezes mais que a superfície do Sol. Mas antes do clarão, uma engenharia invisível de gelo e correntes de vento trabalha em silêncio dentro da nuvem.";

  adicionarProjetoInicial({
    nome: "como-nascem-os-relampagos",
    titulo: "Como nascem os relâmpagos dentro de uma tempestade",
    formato: "16:9",
    modo: "longo",
    estado: "pronto",
    falta: null,
    ultima_ok: "miniatura",
    chars: 9840,
    minutos: 11.5,
    pasta: "Curiosidades",
    arquivado: false,
    fechado: false,
    automatico: true,
    atualizado: new Date(Date.now() - 3600 * 1000 * 4).toISOString(),
    entrada: {
      titulo: "Como nascem os relâmpagos dentro de uma tempestade",
      texto: "Como cargas elétricas se separam nas nuvens cumulonimbus até rasgarem o céu em milissegundos.",
      publico: "Geral, entusiastas de ciência e natureza",
      tom: "Explicativo e dinâmico",
      idioma: "Português (Brasil)",
      canal: "Canal Principal",
      tipo_video: "noticia",
      chars_alvo: 10000,
      motion: { estilo: "herk.vox-explainer" },
      referencias: [],
    },
    roteiro: { texto: textoRelampagos, caracteres: 9840 },
    aprovacoes: { roteiro: true },
    voz: { duracao: 690 },
    etapas: [
      { nome: "roteiro", status: "ok" },
      { nome: "voz", status: "ok" },
      { nome: "direcao", status: "ok" },
      { nome: "montagem", status: "ok" },
      { nome: "miniatura", status: "ok" },
    ],
    revisao: [],
  });

  const chats = new Map();
  const canaisOraculo = new Map([
    [
      "canal-principal",
      {
        id: "canal-principal",
        name: "Canal Principal",
        platform: "YouTube",
        color: "violet",
        stage: "active",
        posts: [],
        notes: [],
        folders: ["Notas", "Prints"],
        briefing: {
          niche: "Ciência e documentários visuais",
          audience: "Curiosos sobre natureza, oceanos e tecnologia",
          tone: "Documental, claro e cinematográfico",
          guidelines: "Documentários curtos e ciência explicada em 16:9 com foco em ritmo visual.",
          references: "",
        },
        logins: [],
        createdAt: agoraIso,
        revision: 1,
      },
    ],
    [
      "meta-ofertas-moto",
      {
        id: "meta-ofertas-moto",
        name: "Biblioteca Meta · Motos de Exemplo",
        platform: "Meta Ads Library",
        color: "amber",
        stage: "active",
        posts: [],
        notes: [
          {
            id: "n-1",
            title: "Hook de Preço Real + Nota Fiscal (2.4s)",
            body: "Abrir direto com print real do grupo WhatsApp e corte seco para o capacete/peça na mão. Evita queda de retenção nos primeiros 3 segundos.",
          },
          {
            id: "n-2",
            title: "CTA Nativo sem cara de propaganda",
            body: "Fechar com 'Grupo de ofertas aberto hoje' em tarja limpa dentro da Safe Zone 4:5 (acima de y=1490px).",
          },
        ],
        folders: ["Hooks", "Provas"],
        briefing: {
          niche: "Peças e Acessórios de Moto",
          audience: "Motociclistas urbanos e entregadores no Brasil",
          tone: "Direto de garagem, prova real e sem jargão de marketing",
          guidelines: "Formato 9:16 + 4:5 · Legenda Baloo 2 até 5 palavras por linha · Zero promessa absoluta.",
          references: "Meta Ad Library · 14 criativos ativos há +30 dias",
        },
        logins: [],
        createdAt: agoraIso,
        revision: 1,
      },
    ],
    [
      "tiktok-ugc-garagem",
      {
        id: "tiktok-ugc-garagem",
        name: "TikTok Creative · UGC Garagem & Oficina",
        platform: "TikTok Ads",
        color: "emerald",
        stage: "active",
        posts: [],
        notes: [
          {
            id: "n-3",
            title: "Pattern Interrupt 3s + Corte Seco",
            body: "Usar 3s de cena visual inesperada (Higgsfield ou close-up de oficina) e cortar no drop musical para a gravação de tela.",
          },
        ],
        folders: ["Hooks", "UGC"],
        briefing: {
          niche: "Acessórios e Manutenção de Moto",
          audience: "Donos de motos 150cc–600cc buscando economia real",
          tone: "Conversa natural de oficina, ritmo 160 WPM",
          guidelines: "Corte a cada 2.5s · 40% filmagem real + 20% motion por cima · Áudio em -14 LUFS.",
          references: "TikTok Creative Center BR · Top CTR Automotivo",
        },
        logins: [],
        createdAt: agoraIso,
        revision: 1,
      },
    ],
  ]);

  const ruasCidade = [];
  const predefinicoes = [];
  const instrucoes = [
    {
      nome: "Gancho direto nos primeiros 2.4s",
      categoria: "Roteiro",
      ativa: true,
      texto: "Nunca abrir anúncio com saudação genérica ('Olá pessoal'). Iniciar imediatamente na dor, contraste de preço ou prova visual real.",
    },
    {
      nome: "Mistura padrão 40% real e 20% motion",
      categoria: "Visual",
      ativa: true,
      texto: "Combinar filmagens reais (oficina, produto na mão, prova WhatsApp) com até 20% de motion por cima da imagem para evitar estética artificial.",
    },
    {
      nome: "Zero atributos pessoais ou promessa absoluta",
      categoria: "Policy",
      ativa: true,
      texto: "Evitar 'você está perdendo dinheiro' ou '100% garantido' para não reprovar na revisão de Meta Ads e TikTok Ads.",
    },
    {
      nome: "Master de áudio -14 LUFS e 160 WPM",
      categoria: "Áudio",
      ativa: true,
      texto: "Normalizar locução em -14.0 LUFS com True Peak abaixo de -1.0 dBFS e ritmo entre 155 e 170 palavras por minuto.",
    },
  ];
  const preferencias = [];
  const vozesFavoritas = new Set(["pt-BR-AntonioNeural", "jonas-eleven-v4"]);

  function resumoProjeto(p) {
    return {
      nome: p.nome,
      titulo: p.titulo,
      formato: p.formato,
      modo: p.modo,
      estado: p.estado,
      falta: p.falta,
      ultima_ok: p.ultima_ok,
      chars: p.chars,
      minutos: p.minutos,
      pasta: p.pasta,
      arquivado: !!p.arquivado,
      fechado: !!p.fechado,
      automatico: !!p.automatico,
      atualizado: p.atualizado,
      progresso: p.progresso || 0,
      etapa_atual: p.etapa_atual || null,
      falhou_em: p.falhou_em || null,
    };
  }

  function listarProjetos({ incluirArquivados = false } = {}) {
    return [...projetos.values()]
      .filter(p => incluirArquivados || !p.arquivado)
      .map(resumoProjeto)
      .sort((a, b) => String(b.atualizado || "").localeCompare(String(a.atualizado || "")));
  }

  function criarProjeto(corpo = {}) {
    const titulo = String(corpo.titulo || "Novo vídeo").trim() || "Novo vídeo";
    let nome = slugProjeto(titulo);
    let n = 2;
    while (projetos.has(nome)) {
      nome = `${slugProjeto(titulo)}-${n++}`;
    }
    const charsAlvo = Number(corpo.caracteres || corpo.chars_alvo || 10000);
    const roteiroTexto = typeof corpo.roteiro === "string" ? corpo.roteiro : String(corpo.roteiro?.texto || "");
    const projeto = {
      nome,
      titulo,
      formato: corpo.formato || "16:9",
      modo: corpo.animado ? "animado" : "longo",
      estado: "rascunho",
      falta: "roteiro",
      ultima_ok: null,
      chars: roteiroTexto.length,
      minutos: Math.round((charsAlvo / 950) * 10) / 10,
      pasta: corpo.pasta || "",
      arquivado: false,
      fechado: false,
      automatico: corpo.revisao === "direto" || !!corpo.automatico,
      atualizado: new Date().toISOString(),
      entrada: {
        titulo,
        texto: String(corpo.texto || ""),
        publico: String(corpo.publico || ""),
        tom: String(corpo.tom || ""),
        idioma: String(corpo.idioma || "Português (Brasil)"),
        texto_capa: String(corpo.texto_capa || ""),
        canal: String(corpo.canal || ""),
        tipo_video: String(corpo.tipo_video || ""),
        chars_alvo: charsAlvo,
        animado: !!corpo.animado,
        motion: corpo.motion || {},
        referencias: Array.isArray(corpo.referencias) ? corpo.referencias : [],
      },
      roteiro: { texto: roteiroTexto, caracteres: roteiroTexto.length },
      aprovacoes: {},
      voz: null,
      etapas: [],
      revisao: [],
    };
    projetos.set(nome, projeto);
    return projeto;
  }

  function atualizarProjeto(id, campos = {}) {
    const p = projetos.get(id);
    if (!p) return null;
    if (typeof campos.titulo === "string" && campos.titulo.trim()) {
      p.titulo = campos.titulo.trim();
      p.entrada.titulo = p.titulo;
    }
    for (const k of [
      "texto",
      "publico",
      "tom",
      "idioma",
      "texto_capa",
      "canal",
      "tipo_video",
      "chars_alvo",
      "sem_referencias",
      "estrutura",
      "motion",
      "referencias",
      "animado",
    ]) {
      if (campos[k] !== undefined) p.entrada[k] = campos[k];
    }
    if (campos.caracteres !== undefined) {
      p.entrada.chars_alvo = Number(campos.caracteres) || p.entrada.chars_alvo;
    }
    if (typeof campos.roteiro === "string") {
      p.roteiro = { texto: campos.roteiro, caracteres: campos.roteiro.length };
      p.chars = campos.roteiro.length;
    }
    if (typeof campos.pasta === "string") p.pasta = campos.pasta;
    if (typeof campos.arquivado === "boolean") p.arquivado = campos.arquivado;
    if (typeof campos.automatico === "boolean") p.automatico = campos.automatico;
    p.atualizado = new Date().toISOString();
    return p;
  }

  function duplicarProjeto(id) {
    const orig = projetos.get(id);
    if (!orig) return null;
    const copia = criarProjeto({
      ...orig.entrada,
      titulo: `${orig.titulo} (cópia)`,
      formato: orig.formato,
      pasta: orig.pasta,
      roteiro: orig.roteiro?.texto || "",
      automatico: orig.automatico,
    });
    return copia;
  }

  function excluirProjeto(id) {
    return projetos.delete(id);
  }

  function gerenciarPasta({ acao, nome, novo }) {
    const n = String(nome || "").trim();
    if (acao === "criar" && n) {
      if (!pastas.includes(n)) pastas.push(n);
    } else if (acao === "renomear" && n && String(novo || "").trim()) {
      const nv = String(novo).trim();
      const idx = pastas.indexOf(n);
      if (idx >= 0) pastas[idx] = nv;
      for (const p of projetos.values()) if (p.pasta === n) p.pasta = nv;
    } else if (acao === "apagar" || acao === "apagar_tudo") {
      const idx = pastas.indexOf(n);
      if (idx >= 0) pastas.splice(idx, 1);
      for (const [k, p] of projetos.entries()) {
        if (p.pasta === n) {
          if (acao === "apagar_tudo") projetos.delete(k);
          else p.pasta = "";
        }
      }
    }
    return [...pastas];
  }

  function gravarCanalOraculo(registro) {
    if (!registro || !registro.id) throw new Error("Registro de canal inválido.");
    const existente = canaisOraculo.get(registro.id);
    if (existente && registro.revision != null && registro.revision !== existente.revision) {
      throw new Error("Este canal foi alterado em outra tela. Recarregue antes de salvar.");
    }
    const salvo = {
      ...registro,
      revision: (existente ? existente.revision : 0) + 1,
    };
    canaisOraculo.set(salvo.id, salvo);
    return salvo;
  }

  function lerMensagens(chave) {
    return chats.get(chave) || [];
  }

  function adicionarMensagem(chave, msg) {
    const lista = chats.get(chave) || [];
    lista.push({ ...msg, quando: new Date().toISOString() });
    chats.set(chave, lista);
    return lista;
  }

  return {
    versao,
    novidades,
    cortes,
    estilos,
    capas,
    guias,
    config,
    pastas,
    projetos,
    canaisOraculo,
    ruasCidade,
    predefinicoes,
    instrucoes,
    preferencias,
    vozesFavoritas,
    listarProjetos,
    criarProjeto,
    atualizarProjeto,
    duplicarProjeto,
    excluirProjeto,
    gerenciarPasta,
    gravarCanalOraculo,
    lerMensagens,
    adicionarMensagem,
  };
}
