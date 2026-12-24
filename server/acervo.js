// Só os campos editáveis das três abas. A estrutura herdada de canais também
// aceita logins e anexos, que não pertencem ao arquivo do estúdio.
class Invalido extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
function campo(valor = "", limite = 180, obrigatorio = false) {
  if (typeof valor !== "string" || valor.length > limite || (obrigatorio && !valor.trim()))
    throw new Invalido("Confira os campos obrigatórios e o tamanho dos textos.");
  return valor.trim();
}
function lista(valor, maximo, item) {
  if (!Array.isArray(valor) || valor.length > maximo) throw new Invalido("Lista inválida ou muito extensa.");
  return valor.map(item);
}
function id(valor) {
  const texto = campo(valor, 120, true);
  if (!/^[a-zA-Z0-9_-]+$/.test(texto)) throw new Invalido("Identificador inválido.");
  return texto;
}
function canal(c) {
  if (!c || (c.revision != null && (!Number.isSafeInteger(c.revision) || c.revision < 1)))
    throw new Invalido("Canal ou revisão inválida.");
  return {
    id: id(c.id), name: campo(c.name, 200, true), platform: campo(c.platform),
    color: campo(c.color, 32), stage: campo(c.stage, 32), createdAt: campo(c.createdAt, 64),
    revision: c.revision ?? null,
    folders: lista(c.folders ?? [], 20, x => campo(x)),
    notes: lista(c.notes ?? [], 300, n => ({
      id: id(n?.id), title: campo(n.title, 250, true), body: campo(n.body, 8000),
    })),
    briefing: Object.fromEntries(["niche", "audience", "tone", "guidelines", "references"]
      .map(k => [k, campo(c.briefing?.[k], 8000)])),
  };
}
function regra(r) {
  if (typeof r?.ativa !== "boolean") throw new Invalido("Estado de regra inválido.");
  return { nome: campo(r.nome, 140, true), categoria: campo(r.categoria ?? "Roteiro", 40, true),
    texto: campo(r.texto, 2000, true), ativa: r.ativa };
}
const voz = v => campo(v, 180, true);
const chave = nome => nome.normalize("NFC").toLocaleLowerCase("pt-BR");

export function criarAcervo(store) {
  const { instrucoes, vozesFavoritas, canaisOraculo } = store;
  if (!instrucoes || !vozesFavoritas || !canaisOraculo) return;
  function exportar() {
    return { versao: 1, regras: instrucoes.map(regra), vozes: [...vozesFavoritas],
      canais: [...canaisOraculo.values()].map(canal) };
  }
  function importar(a) {
    if (a?.versao !== 1) throw new Invalido("Versão de acervo desconhecida.");
    const regras = lista(a.regras, 300, regra);
    const vozes = lista(a.vozes, 2000, voz);
    const canais = lista(a.canais, 500, canal);
    if (new Set(canais.map(c => c.id)).size !== canais.length ||
        new Set(regras.map(r => chave(r.nome))).size !== regras.length)
      throw new Invalido("Nomes de regras ou referências em duplicidade.");
    instrucoes.splice(0, instrucoes.length, ...regras);
    vozesFavoritas.clear();
    for (const v of vozes) vozesFavoritas.add(v);
    canaisOraculo.clear();
    for (const c of canais) canaisOraculo.set(c.id, c);
  }
  function orientacoes() {
    const ativas = instrucoes.filter(r => r.ativa).map(({ nome, categoria, texto }) => ({ nome, categoria, texto }));
    return ativas.length ? JSON.stringify(ativas) : "";
  }
  return { importar, exportar, orientacoes };
}

export function rotasAcervo(router, store, acervo, salvar) {
  const { instrucoes, vozesFavoritas, canaisOraculo } = store;
  function alterar(caminho, executar) {
    router.post(caminho, (req, res, next) => {
      if (!req.is("application/json")) return res.status(415).json({ erro: "Envie dados em JSON." });
      const antes = acervo.exportar();
      try {
        const resposta = executar(req.body || {}, req.params);
        if (instrucoes.length > 300 || vozesFavoritas.size > 2000 || canaisOraculo.size > 500 ||
            acervo.orientacoes().length > 10000 || Buffer.byteLength(JSON.stringify(acervo.exportar())) > 4_000_000)
          throw new Invalido("Limite do acervo atingido. Reduza o texto ou pause regras antes de salvar.");
        if (!salvar()) throw new Invalido("Não foi possível salvar no disco. Confira a pasta de dados.", 503);
        return res.json({ ok: true, ...resposta });
      } catch (e) {
        acervo.importar(antes);
        if (e instanceof Invalido) return res.status(e.status).json({ erro: e.message });
        return next(e);
      }
    });
  }
  router.get("/oraculo/canais", (_req, res) => res.json({ canais: acervo.exportar().canais }));
  alterar("/oraculo/gravar", ({ registro }) => {
    const novo = canal(registro);
    if (canaisOraculo.get(novo.id)?.revision !== novo.revision)
      throw new Invalido("Referência alterada ou removida. Recarregue antes de salvar.", 409);
    return { registro: store.gravarCanalOraculo(novo) };
  });
  alterar("/oraculo/canais/adicionar", ({ canais }) => {
    const novos = lista(canais, 50, canal);
    if (!novos.length) throw new Invalido("Inclua uma referência.");
    return { canais: novos.map(c => {
      if (canaisOraculo.has(c.id)) throw new Invalido("Referência já cadastrada.", 409);
      return store.gravarCanalOraculo(c);
    }) };
  });
  alterar("/oraculo/canais/:id/apagar", (_, params) => {
    if (!canaisOraculo.delete(params.id)) throw new Invalido("Referência não encontrada.", 404);
  });
  router.get("/voz/favoritos", (_req, res) => res.json({ ids: [...vozesFavoritas] }));
  alterar("/voz/favoritos", dados => {
    const v = voz(dados.id);
    if (!vozesFavoritas.delete(v)) vozesFavoritas.add(v);
    return { ids: [...vozesFavoritas] };
  });
  router.get("/instrucoes", (_req, res) => res.json(instrucoes));
  alterar("/instrucoes", dados => {
    const nova = regra({ ...dados, ativa: true });
    if (instrucoes.some(r => chave(r.nome) === chave(nova.nome))) throw new Invalido("Já existe uma regra com este nome.", 409);
    instrucoes.unshift(nova);
    return { itens: instrucoes };
  });
  for (const acao of ["toggle", "remover"]) {
    alterar("/instrucoes/" + acao, ({ nome }) => {
      const i = instrucoes.findIndex(r => r.nome === nome);
      if (i < 0) throw new Invalido("Regra não encontrada.", 404);
      if (acao === "remover") instrucoes.splice(i, 1);
      else instrucoes[i].ativa = !instrucoes[i].ativa;
      return { itens: instrucoes };
    });
  }
}
