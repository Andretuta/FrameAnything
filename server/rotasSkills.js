import { receitasVideo } from "./receitasVideo.js";
import { soSemRede } from "./rede.js";
import { operacoesDaSkill } from "./operacoesSkill.js";
import { indiceDeSkills } from "./ia/skills.js";

// Nenhuma rota recebe caminhos. Entrega somente texto e metadados pelo índice local.
export function servirSkills(router, { aberto, skillsVideo, habilitarOperacoes }) {
  const base = "/ads/skills";
  router.use(base, soSemRede(aberto), (req, res, next) => {
    res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin" });
    if (req.get("Sec-Fetch-Site") === "cross-site") return res.sendStatus(403);
    next();
  });
  const consultar = fn => (req, res) => {
    try {
      const valor = fn(skillsVideo, req);
      if (valor == null) return res.status(404).json({ erro: "Item indisponível na biblioteca local." });
      res.json(valor);
    } catch { res.status(503).json({ erro: "Não foi possível consultar a biblioteca. Confira a importação local." }); }
  };
  router.get(base, consultar((repo, { query }) => repo.listar({
    ...(["chat","consulta","ficha","proprias","scripts"].includes(query.uso) && { uso: query.uso }),
    busca: typeof query.busca === "string" ? query.busca.slice(0,120) : "",
    ...(typeof query.categoria === "string" && query.categoria && { categoria: query.categoria.slice(0,40) }),
    ...(query.relacionadas === "1" && { relacionadas: true }),
    offset: Math.max(0, Math.min(100000, Math.trunc(Number(query.offset)) || 0)),
    limite: Math.max(1, Math.min(50, Math.trunc(Number(query.limite)) || 30)),
  })));
  router.get(base + "/sistema/indice", consultar((repo, {query}) => indiceDeSkills(repo, query.idioma)));
  router.get(base + "/:id", consultar((repo, { params }) => {
    const item = repo.detalhes(params.id);
    if (!item) return null;
    // A ficha da biblioteca não define suas próprias permissões.
    const { operacoes, ...d } = item;
    if (habilitarOperacoes) d.operacoes = operacoesDaSkill(d);
    if (!d.integrado && d.status !== "propria" && d.origem !== "Skills de apoio") return d;
    return { ...d, receitas: receitasVideo.filter(r => r.skills.includes(d.nome)).length };
  }));
  router.get(base + "/:id/scripts/:script", consultar((repo, { params }) => repo.script(params.id, params.script)));
}
