import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { FalhaMidia, contaPendente, criarConfirmacoes } from "./base.js";
import { endpointMcp } from "./oauthHiggsfield.js";

const metodos = new Set(["balance", "models_explore", "models_list", "estimate_video_cost", "generate_video", "job_status"]);
const texto = (s, n = 120) => typeof s === "string" ? s.replace(/[\x00-\x1f]/g, " ").slice(0, n) : "";
const idValido = s => typeof s === "string" && /^[\w.:-]{1,150}$/.test(s);
const semResposta = () => new FalhaMidia(502, "Não consegui consultar o Higgsfield. Verifique a conexão e tente novamente.");
const estadoIncerto = () => new FalhaMidia(502, "O envio ficou sem confirmação. Confira a atividade no Higgsfield antes de pedir outro clipe.");
const eh401 = erro => erro?.code === 401 || erro?.status === 401 || erro?.name === "UnauthorizedError";

export async function abrirMcp(token) {
  const transporte = new StreamableHTTPClientTransport(new URL(endpointMcp), {
    requestInit: { headers: { Authorization: "Bearer " + token }, redirect: "error" },
  });
  const cliente = new Client({ name: "FrameAnything", version: "1.0.5" });
  try {
    await cliente.connect(transporte, { timeout: 12_000 });
    const ferramentas = new Set();
    let cursor;
    do {
      const pagina = await cliente.listTools({ cursor }, { timeout: 12_000 });
      for (const item of pagina.tools) ferramentas.add(item.name);
      cursor = pagina.nextCursor;
    } while (cursor && ferramentas.size < 600);
    return {
      ferramentas,
      async chamar(name, args) {
        if (!metodos.has(name) || !ferramentas.has(name)) throw new FalhaMidia(422, "Ferramenta indisponível no MCP desta conta.");
        const r = await cliente.callTool({ name, arguments: args }, undefined, { timeout: name === "generate_video" ? 90_000 : 25_000 });
        if (r.isError) throw semResposta();
        if (r.structuredContent) return r.structuredContent;
        const t = r.content?.find(i => i.type === "text");
        try { return JSON.parse(t?.text); } catch { throw semResposta(); }
      },
      fechar: () => cliente.close().catch(() => {}),
    };
  } catch (erro) {
    await cliente.close().catch(() => {});
    throw erro;
  }
}

export function adaptarModelo(m) {
  if (!idValido(m?.id) || (m.output_type && m.output_type !== "video")) return;
  const formatos = ["9:16", "4:5", "16:9", "1:1"].filter(x => m.aspect_ratios?.includes(x));
  const param = Array.isArray(m.parameters) ? m.parameters.find(p => p.name === "duration") : null;
  const intervalo = m.duration_range || param;
  let valores = m.durations || param?.options;
  if (!Array.isArray(valores) && Number.isFinite(intervalo?.min) && Number.isFinite(intervalo?.max)) {
    const min = Math.max(1, Math.ceil(intervalo.min)), max = Math.min(120, Math.floor(intervalo.max));
    valores = Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => i + min);
  }
  if (!Array.isArray(valores)) valores = [param?.default];
  const duracoes = [...new Set(valores.map(Number).filter(v => Number.isInteger(v) && v > 0 && v <= 120))];
  if (!formatos.length || !duracoes.length) return;
  const nome = texto(m.name) || m.id;
  return { id: m.id, nome: m.id === "auto" && !/^auto/i.test(nome) ? "Automático · " + nome : nome, formatos, duracoes,
    padrao: duracoes.includes(Number(param?.default)) ? Number(param.default) : duracoes[0] };
}

function estadoPublico(g) {
  if (!idValido(g?.id)) throw semResposta();
  const estado = ["completed","failed","canceled","nsfw","ip_detected"].includes(g.status) ? g.status : "pending";
  const resultado = { id: g.id, estado };
  if (estado === "completed" && g.results?.previewSource !== "input") {
    try {
      const url = new URL(g.results?.rawUrl || g.results?.minUrl);
      if (url.protocol === "https:" && !url.port && !url.username && !url.password &&
          /(^|\.)(higgsfield\.ai|higgsfield\.com|cloudfront\.net|higgsfield\.io|higgsfield\.media)$/.test(url.hostname)) {
        resultado.url = url.href;
      }
    } catch { /* O estado continua visível mesmo sem link de reprodução. */ }
  }
  return resultado;
}

export function criarHiggsfield({ oauth, abrir = abrirMcp, relogio = Date.now, cofre }) {
  const confirmacoes = criarConfirmacoes(relogio);
  let canal, lista, renovar, aguardandoEnvio = false, encerrando = false, geracao = 0;
  const trabalhos = new Map();
  function invalidar() {
    geracao++;
    const antigo = canal;
    canal = lista = renovar = null;
    confirmacoes.limpar();
    antigo?.cliente.fechar();
  }
  async function conectar(forcar = false) {
    const versao = geracao;
    const token = await oauth.token(forcar);
    if (encerrando || versao !== geracao) throw contaPendente();
    if (canal?.token === token && canal.expira > relogio()) return canal.cliente;
    if (!renovar) {
      const inicio = geracao;
      renovar = abrir(token).then(cliente => {
        if (inicio !== geracao) { cliente.fechar(); throw contaPendente(); }
        canal?.cliente.fechar();
        canal = { cliente, token, expira: relogio() + 15 * 60_000 };
        return cliente;
      }).finally(() => { if (inicio === geracao) renovar = null; });
    }
    return renovar;
  }
  async function consulta(operacao) {
    try {
      try { return await operacao(await conectar()); }
      catch (e) {
        if (!eh401(e)) throw e;
        invalidar();
        return await operacao(await conectar(true));
      }
    } catch (e) {
      if (e instanceof FalhaMidia) throw e;
      if (eh401(e)) throw contaPendente();
      throw semResposta();
    }
  }
  async function catalogo(atualizar = false) {
    if (!atualizar && lista && lista.ate > relogio()) return lista.valor;
    return consulta(async c => {
      const explorar = c.ferramentas.has("models_explore");
      const [b, m] = await Promise.all([
        c.chamar("balance", {}),
        c.chamar(explorar ? "models_explore" : "models_list", {
          ...(explorar ? { action: "list" } : {}), type: "video", input: "text", limit: 100,
        }),
      ]);
      if (b?.error || m?.error || !Array.isArray(m?.items)) throw semResposta();
      const modelos = m.items.map(adaptarModelo).filter(Boolean);
      const nomes = new Set();
      for (const modelo of modelos) {
        if (nomes.has(modelo.nome)) modelo.nome += " · " + modelo.id.replaceAll("_", " ");
        nomes.add(modelo.nome);
      }
      const valor = { creditos: Number.isFinite(b.credits) ? b.credits : null,
        plano: texto(b.subscription_plan_type, 60), modelos, ferramentas: c.ferramentas.size,
        permiteGerar: ["estimate_video_cost", "generate_video", "job_status"].every(n => c.ferramentas.has(n)),
        atualizado: relogio() };
      if (canal?.cliente !== c) throw contaPendente();
      lista = { valor, ate: relogio() + 180_000 };
      return valor;
    });
  }
  async function cotar({ modelo, formato, duracao, descricao } = {}) {
    if (typeof descricao !== "string" || !descricao.trim() || descricao.length > 4000) throw new FalhaMidia(400, "Descreva o clipe em até 4.000 caracteres.");
    const opcoes = await catalogo();
    const m = opcoes.modelos.find(m => m.id === modelo);
    if (!opcoes.permiteGerar || !m || !m.formatos.includes(formato) || !m.duracoes.includes(duracao))
      throw new FalhaMidia(400, "Confira a combinação de modelo, proporção e duração na sua conta.");
    return consulta(async c => {
      const params = { model: modelo, aspect_ratio: formato, duration: duracao, prompt: descricao.trim(), count: 1 };
      const r = await c.chamar("estimate_video_cost", { params });
      if (r?.error || !Number.isFinite(r?.cost?.credits) || r.cost.credits < 0 || !r.quote_ref || typeof r.quote_ref !== "string")
        throw new FalhaMidia(422, "Não houve cotação válida. Experimente outro modelo ou ajuste a descrição.");
      if (c !== canal?.cliente) throw contaPendente();
      const alteracoes = Object.entries(r.adjustments || {}).slice(0, 12).flatMap(([campo, a]) => {
        if (!/^params\.(model|duration|aspect_ratio|resolution|generate_audio|count)$/.test(campo)) return [];
        return [{ campo: campo.slice(7), valor: texto(String(a?.used ?? ""), 60) }];
      });
      if (alteracoes.some(a => a.campo === "count" && a.valor !== "1")) throw new FalhaMidia(422, "A cotação inclui mais de um vídeo.");
      const nome = opcoes.modelos.find(item => item.id === r.adjustments?.["params.model"]?.used)?.nome || m.nome;
      const ajustes = Object.fromEntries(alteracoes.map(a => [a.campo, a.valor]));
      const valores = {
        modelo: nome, creditos: r.cost.credits,
        formato: ajustes.aspect_ratio || formato, duracao: Number(ajustes.duration) || duracao,
      };
      if (Number.isFinite(r.cost.credits_exact) && r.cost.credits_exact >= 0 && r.cost.credits_exact !== valores.creditos)
        valores.creditosExatos = r.cost.credits_exact;
      const id = confirmacoes.reservar({ ref: r.quote_ref, cliente: c, ...valores });
      return { id, ...valores, alteracoes };
    });
  }
  // Nunca chamar generate_video pelo caminho de leitura que renova e repete.
  async function gerar(pedido) {
    if (aguardandoEnvio) throw new FalhaMidia(409, "Aguarde o envio do clipe anterior.");
    await historico();
    if (aguardandoEnvio) throw new FalhaMidia(409, "Aguarde o envio do clipe anterior.");
    const q = confirmacoes.consumir(pedido);
    if (encerrando || !canal || canal.cliente !== q.cliente) throw new FalhaMidia(409, "A sessão mudou. Consulte o custo novamente.");
    aguardandoEnvio = true;
    try {
      const r = await q.cliente.chamar("generate_video", { params: { ref: q.ref } });
      const g = r?.results?.[0];
      if (!g || r.error) throw estadoIncerto();
      const resultado = estadoPublico(g);
      const item = { id: resultado.id, modelo: q.modelo, formato: q.formato, duracao: q.duracao,
        creditos: q.creditos, criado: relogio() };
      trabalhos.set(item.id, item);
      lista = null;
      if (trabalhos.size > 60) trabalhos.delete(trabalhos.keys().next().value);
      let salvo = true;
      try { await cofre.salvar("pedidos-higgsfield", [...trabalhos.values()].slice(-60)); }
      catch { salvo = false; }
      return { ...item, ...resultado, salvo };
    } catch { throw estadoIncerto(); }
    finally { aguardandoEnvio = false; }
  }
  async function historico() {
    const versao = geracao;
    if (encerrando || !(await oauth.situacao()).configurado) return [];
    const itens = await cofre.ler("pedidos-higgsfield");
    if (encerrando || versao !== geracao) return [];
    if (Array.isArray(itens)) for (const i of itens) if (idValido(i.id) && !trabalhos.has(i.id)) trabalhos.set(i.id, i);
    return [...trabalhos.values()].sort((a,b) => b.criado - a.criado).slice(0, 60);
  }
  async function consultar(id) {
    if (!idValido(id) || !(await historico()).some(i => i.id === id)) throw new FalhaMidia(404, "Clipe não encontrado nesta conta do estúdio.");
    return consulta(async c => {
      const r = await c.chamar("job_status", { jobId: id });
      if (r?.generation?.id !== id || r.error) throw semResposta();
      return { ...trabalhos.get(id), ...estadoPublico(r.generation) };
    });
  }
  async function sair() {
    if (aguardandoEnvio || encerrando) throw new FalhaMidia(409, "Aguarde o envio atual.");
    encerrando = true;
    try {
      invalidar();
      await cofre.remover("pedidos-higgsfield");
      trabalhos.clear();
      await oauth.sair();
      return await oauth.situacao();
    } finally { encerrando = false; }
  }
  return {
    situacao: async () => ({ ...await oauth.situacao(), verificado: !!lista && lista.ate > relogio() }),
    async entrar() {
      if (encerrando || (await oauth.situacao()).configurado)
        throw new FalhaMidia(409, "Desconecte a conta atual antes de iniciar outra sessão.");
      return { url: await oauth.iniciar() };
    },
    cancelar() { oauth.cancelar(); return { ok: true }; },
    sair, catalogo, cotar, gerar, consultar, historico,
    fechar() { oauth.cancelar(); invalidar(); },
  };
}
