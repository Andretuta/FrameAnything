import { idValido, programas, tipoDe } from "./perfis.js";
import { consultar } from "./ambiente.js";
export { iniciarLogin, sairDoPrograma } from "./login.js";

export const nomes = Object.fromEntries(Object.entries(programas).map(([id, p]) => [id, p.nome]));
const niveis = ["none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra", "persistent"];
const modeloValido = id => typeof id === "string" && /^[a-z0-9][a-z0-9._:/-]{0,79}$/i.test(id);

export function selecaoValida(s) {
  return s && typeof s === "object" && idValido(s.ia) &&
    Object.keys(s).every(k => ["ia", "modelo", "esforco", "velocidade", "permissao"].includes(k)) &&
    ((s.modelo === "" && s.esforco === "" && ["codex", "claude"].includes(tipoDe(s.ia))) || modeloValido(s.modelo)) &&
    (s.esforco === "" || niveis.includes(s.esforco)) &&
    (!("velocidade" in s) || (tipoDe(s.ia) === "codex" && s.modelo && s.velocidade === "fast")) &&
    (!("permissao" in s) || s.permissao === "leitura") &&
    (tipoDe(s.ia) !== "gemini" || s.modelo.startsWith("gemini-"));
}

function filtrarModelos(lista) {
  const vistos = new Set();
  return lista.filter(m => {
    if (!modeloValido(m?.id) || vistos.has(m.id)) return false;
    vistos.add(m.id);
    return true;
  }).slice(0, 300).map(m => ({
    ...(niveis.includes(m.esforcoPadrao) && m.esforcos?.includes(m.esforcoPadrao) ? { esforcoPadrao: m.esforcoPadrao } : {}),
    ...(m.rapido === true ? { rapido: true } : {}),
    ...(m.cyber === true ? { cyber: true } : {}),
    ...(m.revisaoVisual === true ? { revisaoVisual: true } : {}),
    id: m.id, nome: typeof m.nome === "string" && /^[\p{L}\d .():+_/-]{1,80}$/u.test(m.nome) ? m.nome : m.id,
    esforcos: niveis.filter(n => Array.isArray(m.esforcos) && m.esforcos.includes(n)), padrao: m.padrao === true,
  }));
}

function mascarar(email) {
  if (typeof email !== "string") return null;
  const partes = /^([\p{L}\d])[^@\s]*@([\p{L}\d])[^@\s]*\.([a-z]{2,8})$/iu.exec(email);
  return partes ? partes[1] + "••••••••@" + partes[2] + "•••••." + partes[3] : null;
}

// As instâncias usam caches separados, inclusive quando usam o mesmo programa.
export function criarContas({ perfis, config, diretorio, chaveDisponivel }) {
  const catalogos = new Map(), estados = new Map();
  const fechar = new AbortController();
  const existe = perfis.existe;
  const ligada = id => existe(id) && perfis.info(id).ativo && !config().desligadas.includes(id);
  async function login(id, sinal, detalhar = false) {
    return perfis.executar(id, async a => {
      let conta = null;
      const identificar = email => { conta = mascarar(email); };
      const cwd = diretorio();
      const atual = { ...await a.estado(undefined, sinal, { cwd, identificar }) };
      if (detalhar && atual.logada && atual.metodo === "assinatura" && a.detalhes) {
        try {
          const extra = await a.detalhes({ cwd, sinal });
          if (extra.email) identificar(extra.email);
          if (extra.plano) atual.plano = extra.plano;
        } catch { /* O programa pode ser anterior à consulta de planos. */ }
      }
      const { instalada, versao, logada, metodo, plano, pendencia } = atual;
      return { instalada, versao, logada, metodo, plano, conta, pendencia };
    });
  }
  async function consultarUma(id, sinal, detalhar = false) {
    const perfil = perfis.info(id);
    if (!ligada(id)) {
      const versao = detalhar && await perfis.executar(id, a => a.versao?.(perfil.comando, consultar, sinal));
      return { ...perfil, ...(versao ? { instalada: true, versao } : {}),
        desconectada: config().desligadas.includes(id), logada: false };
    }
    const dados = await login(id, sinal, detalhar);
    return { ...perfil, ...dados };
  }
  function invalidar(id) {
    for (const mapa of [catalogos, estados]) {
      for (const [chave, item] of mapa) {
        if (id && id !== chave) continue;
        item.controle.abort();
        mapa.delete(chave);
      }
    }
  }
  function consultarComCache(mapa, id, validade, fn, reserva) {
    const salvo = mapa.get(id);
    if (salvo?.vence > Date.now()) return salvo.valor;
    const controle = new AbortController();
    const sinal = AbortSignal.any([fechar.signal, controle.signal, AbortSignal.timeout(20000)]);
    const item = { controle, vence: Date.now() + validade };
    item.valor = fn(sinal).catch(() => reserva).then(v => {
      if ((v === reserva || sinal.aborted || (Array.isArray(v) && !v.length)) && mapa.get(id) === item) mapa.delete(id);
      return sinal.aborted ? reserva : v;
    });
    mapa.set(id, item);
    return item.valor;
  }
  const estadoDe = id => consultarComCache(estados, id, 30000, sinal => consultarUma(id, sinal, true),
    { ...perfis.info(id), logada: false, pendencia: "Não consegui verificar a conta. Atualize para tentar de novo." });
  function estado(forcar = false) {
    if (forcar) invalidar(typeof forcar === "string" ? forcar : undefined);
    return Promise.all(perfis.listar().map(estadoDe));
  }
  // Um envio de imagem requer confirmação do catálogo agora. Reuse a consulta, sem o cache do seletor.
  async function modelosAtuais(id, sinal) {
    if (!ligada(id) || sinal.aborted) return [];
    const limite = AbortSignal.any([fechar.signal, sinal, AbortSignal.timeout(20000)]);
    try {
      const lista = await perfis.executar(id, a => a.modelos?.({ cwd: diretorio(), sinal: limite }));
      return !limite.aborted && ligada(id) && Array.isArray(lista) ? filtrarModelos(lista) : [];
    } catch { return []; }
  }
  function modelos(id) {
    if (!ligada(id)) return Promise.resolve([]);
    return consultarComCache(catalogos, id, 300000, async sinal => {
      const conta = await estadoDe(id);
      const porChave = config()[id]?.acesso === "chave" && chaveDisponivel();
      if (sinal.aborted || !conta.instalada || !(porChave || (conta.logada && conta.metodo === "assinatura"))) return [];
      return modelosAtuais(id, sinal);
    }, []);
  }
  return { existe, ligada, consultarUma, login, estado, invalidar, modelos, modelosAtuais, fechar: () => fechar.abort() };
}
