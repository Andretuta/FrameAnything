import express from "express";
import { soSemRede } from "../rede.js";
import { FalhaMidia } from "./base.js";
import { criarCofre } from "./cofre.js";
import { criarElevenLabs } from "./elevenlabs.js";
import { criarHiggsfield } from "./higgsfield.js";
import { criarOauthHiggsfield } from "./oauthHiggsfield.js";

export function criarMidia({ pastaDados, chaveAmbiente, cofre = criarCofre(pastaDados), rede, abrir }) {
  const oauth = criarOauthHiggsfield({ cofre, rede });
  const higgsfield = criarHiggsfield({ oauth, cofre, abrir });
  const elevenlabs = criarElevenLabs({ cofre, chaveAmbiente, rede });
  return { higgsfield, elevenlabs, fechar: higgsfield.fechar, ocupada: oauth.ocupado };
}

export function rotasMidia(router, { aberto, midia }) {
  const base = "/ads/midia";
  const lerJSON = express.json({ limit: "24kb", inflate: false });
  router.use(base, soSemRede(aberto), (req, res, next) => {
    res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" });
    if ((req.headers.origin && req.headers.origin !== "http://" + req.headers.host) ||
       (req.headers["sec-fetch-site"] && !["same-origin", "none"].includes(req.headers["sec-fetch-site"])) ||
       (req.method !== "GET" && (!req.is("application/json") || req.get("X-Estudio-Midia") !== "1"))) {
      return res.status(403).json({ erro: "Abra esta integração dentro do estúdio local." });
    }
    if (req.method === "GET") return next();
    // Um erro do parser pode incluir o corpo inteiro. Nunca o passe adiante.
    lerJSON(req, res, erro => erro
      ? res.status(erro.status === 413 ? 413 : 400).json({ erro: "Confira os dados e tente novamente." })
      : next());
  });
  const ausente = { configurado: false, verificado: false };
  const ler = async servico => {
    if (!servico) return ausente;
    try { return await servico.situacao(); }
    catch { return { ...ausente, aviso: "Não consegui abrir o cofre de senhas do sistema." }; }
  };
  const rota = (acao, audio = false) => async (req, res) => {
    try {
      const dados = await acao(req);
      if (audio) return res.type(dados.tipo).send(dados.bytes);
      res.json(dados);
    } catch (e) {
      const publica = e instanceof FalhaMidia;
      res.status(publica ? e.status : 502).json({ erro: publica ? e.message : "Não consegui concluir a operação de mídia. Confira a conexão." });
    }
  };
  router.get(base, rota(async () => {
    const [higgsfield, elevenlabs] = await Promise.all([ler(midia?.higgsfield), ler(midia?.elevenlabs)]);
    return { higgsfield, elevenlabs };
  }));

  if (!midia) return;
  const { higgsfield: h, elevenlabs: e } = midia;
  const hf = base + "/higgsfield/", el = base + "/elevenlabs/";
  router.post(hf + "conectar", rota(() => h.entrar()));
  router.post(hf + "cancelar", rota(() => h.cancelar()));
  router.post(hf + "desconectar", rota(() => h.sair()));
  router.post(hf + "conferir", rota(async req => ({
    ...await h.catalogo(!!req.body?.atualizar), trabalhos: await h.historico(),
  })));
  router.post(hf + "estimar", rota(req => h.cotar(req.body)));
  router.post(hf + "gerar", rota(req => h.gerar(req.body)));
  router.post(hf + "consultar", rota(req => h.consultar(req.body?.id)));
  router.post(el + "conectar", rota(req => {
    const { chave, ...outros } = req.body ?? {};
    req.body = undefined;
    if (Object.keys(outros).length || typeof chave !== "string") throw new FalhaMidia(400, "Informe apenas a chave da ElevenLabs.");
    return e.conectar(chave.trim());
  }));
  router.post(el + "conferir", rota(req => e.vozes(!!req.body?.atualizar)));
  router.get(el + "amostra/:id", rota(req => e.amostra(req.params.id), true));
  router.post(el + "modelos", rota(() => e.modelos()));
  router.post(el + "preparar", rota(req => e.preparar(req.body)));
  router.post(el + "narrar", rota(req => e.narrar(req.body), true));
  router.post(el + "desconectar", rota(() => e.remover()));
}
