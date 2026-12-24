import express from "express";
import { copyFileSync, constants } from "node:fs";
import { criarAcervo, rotasAcervo } from "./acervo.js";
import { servirSkills } from "./rotasSkills.js";
import { criarSkillsVideo } from "./skillsVideo.js";
import { criarAdsStore } from "./adsStore.js";
import { criarBibliotecaVideo, servirEstilos } from "./bibliotecaVideo.js";
import path from "node:path";
import { lerDadosDoEstudio, criarSalvador } from "./persistencia.js";
import { soSemRede } from "./rede.js";
import { rotasMidia } from "./midia/rotas.js";
import { criarFila } from "./motores/fila.js";
import { rotasOpcionais } from "./motores/opcionais.js";
import { rotasGravacoes } from "./motores/rotas.js";
import { criarAcoes } from "./acoes.js";
import { criarConversa, ErroConversa } from "./conversa.js";
import { recursosProducao } from "./recursosProducao.js";
import { ErroMotion } from "./montagem.js";
import { abrirVideo, ErroRevisao, listarVideos, preverEstilo, salvarVideo } from "./revisaoVideo.js";
import { montarRevisaoVisual } from "./revisaoVisual.js";
import { criarIa } from "./ia/index.js";
import { hostname } from "node:os";
import { binarios } from "./ia/perfis.js";
import { podeSair } from "./ia/login.js";
import { criarLeituraDeMaquina } from "./maquina.js";
import { mountUpdates } from "./updates/routes.js";

// Apenas os percentuais escolhidos no estúdio entram no projeto. A configuração
// compartilhada com o núcleo contém outros campos, inclusive de autenticação.
function proporcaoValida(dados) {
  const { realPct, motionPct } = dados ?? {};
  if (!Number.isInteger(realPct) || realPct < 10 || realPct > 80 ||
      !Number.isInteger(motionPct) || motionPct < 0 || motionPct > 50 ||
      realPct + motionPct > 100 || realPct % 5 || motionPct % 5) return undefined;
  return { realPct, motionPct, iaPct: 100 - realPct - motionPct };
}

export function criarApiRouter(store, opcoes = {}) {
  const router = express.Router();
  router.use((req, _res, next) => {
    if (req.url === "/studio" || req.url.startsWith("/studio/") || req.url.startsWith("/studio?")) {
      req.url = "/ads" + req.url.slice("/studio".length);
    }
    next();
  });
  const updates = mountUpdates(router, {
    open: opcoes.aberto, portable: opcoes.pacote?.portatil, dataDir: opcoes.pastaDados,
    save: salvar, restart: opcoes.restart,
    inUse: () => fechado || ocupacao() || visual.ocupada() || conversa.janelas() > 1 || alterandoConta ||
      !!ia.login.atual() || opcoes.midia?.ocupada?.(),
  });
  rotasMidia(router, opcoes);
  // O índice só é lido ao consultar uma skill ou a origem de uma receita.
  const skills = opcoes.skillsVideo ?? criarSkillsVideo({ pasta: opcoes.pastaSkills });
  const biblioteca = criarBibliotecaVideo(store, { ...opcoes, skillsVideo: skills });
  const recursos = recursosProducao(opcoes.aberto ? undefined : opcoes.recursosProducao);
  const ads = criarAdsStore(biblioteca, { recursosProducao: recursos, exemplos: opcoes.exemplos === true });
  const gravacoes = criarFila(ads,{...opcoes, consultarMotores:()=>motores.paraGravar()});
  rotasGravacoes(router,gravacoes,opcoes.aberto,()=>visual.ocupada());
  const motores = rotasOpcionais(router, () => fechado || updates.locked() || ocupacao(), opcoes.motoresOpcionais);
  router.use(express.json({ limit: "20mb" }));
  let salvador, misturaSalva, fechado = false;
  const config = store.config ?? {};
  let ultimoLogin;
  const skillsVideo = opcoes.aberto ? undefined : skills;
  // O pendrive leva a edição. Perfis, área de execução da IA e credenciais
  // de mídia pertencem ao usuário do sistema operacional.
  const ia = criarIa({ ...opcoes, pastaDados: opcoes.pacote?.contas ?? opcoes.pastaDados,
    skillsVideo, aoAutenticar(id, ok) {
    ultimoLogin = { id, ok };
    conversa.emitir({ tipo: "ias" });
  } });
  const acoes = criarAcoes({ ads, skillsVideo, recursosProducao: recursos, gravacoes, emitir: e => conversa.emitir(e), midia: opcoes.aberto ? undefined : opcoes.midia });
  const erroDisco = "Não consegui salvar. Confira a pasta de dados e o espaço em disco.";
  function salvar() {
    if (fechado || !salvador) return true;
    try {
      salvador.agora();
      return true;
    } catch {
      conversa.emitir({ tipo: "disco", erro: erroDisco });
      return false;
    }
  }
  const acervo = criarAcervo(store);
  const conversa = criarConversa({
    ads, acoes, skillsVideo, recursosProducao: recursos, salvar, pastaDados: opcoes.pastaDados,
    obterRegras: acervo?.orientacoes,
    obterMistura: () => misturaSalva,
    rodarIa: opcoes.rodarIa ?? ia.rodar,
    // Só as versões verificadas; a pasta dos motores nunca chega à conversa.
    consultarMotores: () => motores.paraGravar()?.versoes ?? null,
  });
  const guardados = { ads, conversa, ias: ia };
  if (acervo) guardados.acervo = acervo;
  if (opcoes.pastaDados) {
    const arquivo = path.join(opcoes.pastaDados, "estudio.json");
    const dados = lerDadosDoEstudio(arquivo);
    misturaSalva = proporcaoValida(dados.mistura);
    if (misturaSalva) config.mistura = misturaSalva;
    for (const [nome, parte] of Object.entries(guardados)) {
      if (!dados[nome]) continue;
      try { parte.importar(dados[nome]); }
      catch (erro) {
        if (nome !== "acervo") throw erro;
        copyFileSync(arquivo, arquivo + ".acervo-" + Date.now(), constants.COPYFILE_EXCL);
        console.warn("Acervo inválido. A cópia anterior foi preservada na pasta de dados.");
      }
    }
    salvador = criarSalvador(arquivo, () => {
      const tudo = { formato: 1, mistura: misturaSalva };
      for (const [nome, parte] of Object.entries(guardados)) tudo[nome] = parte.exportar();
      return tudo;
    });
    ads.aoMudar(salvador.agendar);
  }
  const ocupacao = () => motores.ocupado() || !!conversa.estado().turno ||
    gravacoes.testando() || (!!opcoes.pastaDados && !opcoes.aberto && gravacoes.estado().trabalhos.some(j => !j.terminou));
  router.ocupado = () => updates.locked() || ocupacao() || visual.ocupada();
  router.fechar = () => {
    if (fechado) return;
    if (!salvar()) console.warn(erroDisco);
    fechado = true;
    visual.fechar();
    conversa.cancelar();
    ia.fechar();
    opcoes.midia?.fechar?.();
    return Promise.all([gravacoes.fechar(), motores.aguardar()]);
  };

  router.use(["/ads/chat", "/ads/acoes", "/ads/ias"], soSemRede(opcoes.aberto));
  router.use(["/instrucoes", "/oraculo", "/voz/favoritos"], soSemRede(opcoes.aberto));
  if (acervo) rotasAcervo(router, store, acervo, salvar);
  router.use(["/ads/ias", "/ads/chat"], (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  const responder = (fn, status = 200) => async (req, res, next) => {
    try { res.status(status).json(await fn(req)); }
    catch (e) {
      if (e instanceof ErroConversa || e instanceof ErroRevisao || e instanceof ErroMotion) {
        res.status(e.status).json({ erro: e.message, code: e instanceof ErroRevisao || e instanceof ErroConversa ? e.code : undefined });
      }
      else next(e);
    }
  };
  router.get("/ads/ias", responder(async req => {
    const alvo = req.query.conferir;
    const ias = await ia.estado(alvo === "1" || (ia.contas.existe(alvo) && alvo));
    const mensagens = conversa.estado().mensagens;
    return {
      ias: ias.map(p => ({ ...p, podeSair: podeSair(p.tipo) || p.tipo === "grok",
        respostas: p.uso ? mensagens.filter(m => m.ia === p.id && !m.erro && !m.cancelado).length : null })),
      ambiente: hostname(), catalogo: ia.catalogo(), login: ia.login.atual(), ultimoLogin,
      config: ia.config(), defaultEnglish: ia.defaultEnglish?.(), chaveNoServidor: ia.chaves(),
    };
  }));
  router.get("/ads/ias/programas/:tipo", responder(req => {
    if (!ia.catalogo().some(p => p.id === req.params.tipo)) throw new ErroConversa(404, "Provedor desconhecido.");
    return { binarios: binarios(req.params.tipo) };
  }));
  let alterandoConta = false;
  function exigirLivre() {
    if (alterandoConta || ia.login.atual()) throw new ErroConversa(409, "Aguarde a alteração da conta.");
    if (conversa.estado().turno || visual.ocupada()) throw new ErroConversa(409, "Espere a resposta terminar para mudar a configuração.");
    visual.fechar();
  }
  router.post("/ads/ias/config", responder(req => {
    exigirLivre();
    const anterior = ia.config();
    let config;
    try { config = ia.salvarConfig(req.body); }
    catch (e) {
      if (e.code) throw e;
      throw new ErroConversa(400, e.message);
    }
    if (!salvar()) {
      ia.salvarConfig(anterior);
      throw new ErroConversa(503, erroDisco);
    }
    conversa.emitir({ tipo: "ias" });
    return { ok: true, config, defaultEnglish: ia.defaultEnglish?.() };
  }));
  router.post("/ads/ias/perfis", responder(req => {
    exigirLivre();
    const { acao, id, campos } = req.body ?? {};
    if (!req.is("application/json") || typeof id !== "string" ||
        (acao === "remover" && req.body.confirmar !== true)) throw new ErroConversa(400, "Verifique a alteração do perfil.");
    const anterior = ia.exportar();
    let perfil;
    try { perfil = ia.alterarPerfil(acao, id, campos); }
    catch (e) { throw new ErroConversa(400, e.message); }
    try {
      // Salvar o perfil sem conectar não deve assumir uma sessão já aberta no PC.
      if (acao === "criar" && req.body.conectar === false) ia.vincular(perfil, false);
      const mudouPrograma = acao === "editar" && anterior.perfis.find(p => p.id === perfil)?.binario !== ia.info(perfil).binario;
      if (acao === "remover" || campos?.ativo === false || mudouPrograma) conversa.desvincular(perfil);
      else if (!salvar()) throw new ErroConversa(503, erroDisco);
    } catch (e) { ia.importar(anterior); throw e; }
    conversa.emitir({ tipo: "ias" });
    return { ok: true, id: perfil };
  }));
  router.post("/ads/ias/:id/atualizar", responder(async req => {
    exigirLivre();
    const { id } = req.params;
    if (!ia.contas.existe(id)) throw new ErroConversa(404, "Provedor inexistente.");
    if (!req.is("application/json") || req.body.confirmar !== true ||
        typeof req.body.versao !== "string" || !/^\d+\.\d+\.\d+$/.test(req.body.versao)) {
      throw new ErroConversa(400, "Confirme a atualização do programa instalado.");
    }
    if (!ia.contas.ligada(id) || !ia.catalogo().some(c => c.id === ia.info(id).tipo && c.atualizavel)) {
      throw new ErroConversa(409, "Este programa não está disponível para atualização.");
    }
    alterandoConta = true;
    try {
      const { antes, depois } = await ia.atualizar(id, req.body.versao);
      return { ok: true, antes, depois };
    } catch (e) {
      throw new ErroConversa(502, e.code ? "Falha ao executar o atualizador oficial." : e.message);
    } finally {
      alterandoConta = false;
      conversa.emitir({ tipo: "ias" });
    }
  }));
  router.post("/ads/ias/:id/cancelar-login", responder(req => {
    if (!req.is("application/json") || ia.login.atual() !== req.params.id) throw new ErroConversa(409, "Login encerrado.");
    ia.login.cancelar();
    ia.contas.invalidar(req.params.id);
    conversa.emitir({ tipo: "ias" });
    return { ok: true };
  }));
  router.get("/ads/ias/:id/modelos", responder(async req => {
    if (!ia.contas.existe(req.params.id)) throw new ErroConversa(404, "IA desconhecida.");
    return { modelos: await ia.contas.modelos(req.params.id) };
  }));
  function alterarVinculo(id, conectar) {
    const anterior = ia.exportar();
    ia.vincular(id, conectar);
    try { conversa.desvincular(id); }
    catch (e) { ia.importar(anterior); throw e; }
    conversa.emitir({ tipo: "ias" });
  }
  router.post(["/ads/ias/:id/entrar", "/ads/ias/:id/desconectar"], responder(async req => {
    const { id } = req.params;
    if (!ia.contas.existe(id)) throw new ErroConversa(404, "IA desconhecida.");
    if (!req.is("application/json")) throw new ErroConversa(400, "Envie a ação pelo estúdio.");
    exigirLivre();
    alterandoConta = true;
    try {
      if (/\/desconectar\/?$/i.test(req.path)) {
        if (req.body?.confirmar !== true || typeof req.body.sairDoPrograma !== "boolean") {
          throw new ErroConversa(400, "Confirme como deseja desconectar a conta.");
        }
        if (!ia.contas.ligada(id)) throw new ErroConversa(409, "Esta conta já está desconectada do estúdio.");
        if (req.body.sairDoPrograma && !podeSair(ia.info(id).tipo) && ia.info(id).tipo !== "grok") {
          throw new ErroConversa(400, "Saia pelo programa oficial.");
        }
        alterarVinculo(id, false);
        if (req.body.sairDoPrograma) {
          const saiu = await ia.sair(id);
          const depois = saiu && await ia.consultarLogin(id);
          if (!depois?.instalada || depois.logada !== false) {
            throw new ErroConversa(502, "Desconectei do estúdio, mas não confirmei a saída do programa neste PC.");
          }
        }
        return { ok: true };
      }
      const situacao = await ia.consultarLogin(id);
      if (!situacao.instalada) throw new ErroConversa(409, "O programa não está instalado neste PC.");
      const pronta = (situacao.logada && situacao.metodo === "assinatura") || ia.config()[id]?.acesso === "chave";
      const trocar = req.body.trocar === true;
      if (trocar && req.body.confirmar !== true) throw new ErroConversa(400, "Confirme a troca de conta.");
      const aguardar = trocar || !pronta;
      ultimoLogin = undefined;
      let login;
      if (aguardar) {
        try { login = await ia.login.entrar(id, req.body.dispositivo === true); }
        catch { throw new ErroConversa(502, "Não consegui abrir o login oficial. Atualize o provedor e tente de novo."); }
      }
      try { alterarVinculo(id, true); }
      catch (e) { ia.login.cancelar(); throw e; }
      return { ok: true, aguardando: aguardar, ...login };
    } finally { alterandoConta = false; }
  }));
  router.use("/ads/chat", (req, res, next) => {
    // Impede que uma aba atrasada envie ou desfaça algo na conversa nova.
    if (req.method !== "GET") {
      try { conversa.conferirAtiva(req.body?.conversaId); }
      catch (e) { return res.status(e.status).json({ erro: e.message }); }
    }
    next();
  });
  const visual=montarRevisaoVisual(router,{
    conversa,ia,recursos,capturar:opcoes.capturarQuadros,
    indisponivel:()=>fechado || updates.locked() || alterandoConta || ia.login.atual() || ocupacao(),
  });
  router.use("/ads/chat",(req,res,next)=>{
    if (req.method!=="GET" && visual.ocupada())
      return res.status(409).json({code:"OCUPADO",erro:"Pare a revisão visual antes de mudar a conversa."});
    next();
  });
  router.get("/ads/chat", responder(() => conversa.estado()));
  router.get("/ads/chat/conversas/:id/anteriores", responder(req => conversa.anteriores(req.params.id, Number(req.query.antes))));
  router.get("/ads/chat/montagens", responder(() => listarVideos(ads)));
  router.post("/ads/chat/prever-estilo", responder(req => preverEstilo(ads, req.body?.edicao, req.body?.receitaId)));
  router.get("/ads/chat/montagens/:id", responder(req => abrirVideo(ads, req.params.id)));
  router.get("/ads/chat/propostas/:id", responder(req => conversa.lerProposta(req.params.id, true)));
  router.post("/ads/chat/montagens", responder(req => {
    if (conversa.estado().turno) throw new ErroConversa(409, "Aguarde a resposta antes de aplicar a montagem.");
    // A edição manual do rascunho de uma produção cita o ponto salvo; o plano vem do servidor, nunca do corpo.
    let ponto;
    if (req.body && Object.hasOwn(req.body, "producao")) {
      if (typeof req.body.conversaId !== "string" || req.body?.edicao?.id !== "novo" || req.body.aprovar !== false)
        throw new ErroConversa(400, "Confira a produção, a revisão e o pedido de salvamento.");
      ponto = conversa.planoConfiavel(req.body.producao);
    }
    return salvarVideo(ads, req.body?.edicao, req.body?.aprovar, salvar, undefined, ponto);
  }));
  // Nas rotas da produção a identidade é obrigatória, inclusive em leituras.
  router.get("/ads/chat/producao", responder(req => {
    if (typeof req.query.conversaId !== "string") throw new ErroConversa(400, "Confira a conversa atual.");
    conversa.conferirAtiva(req.query.conversaId);
    const registro = conversa.lerProducao();
    if (!registro) throw new ErroConversa(404, "Esta conversa não tem uma produção.");
    if (registro.vinculoSalvo) delete registro.vinculoSalvo.pedidoId;
    return registro;
  }));
  router.post("/ads/chat/producao/descartar", responder(req => {
    const { conversaId, ...comando } = req.body ?? {};
    if (typeof conversaId !== "string") throw new ErroConversa(400, "Confira a conversa atual.");
    return conversa.descartarProducao(comando);
  }));
  router.post("/ads/chat/producao/salvar", responder(req => {
    const { conversaId, ...comando } = req.body ?? {};
    if (typeof conversaId !== "string") throw new ErroConversa(400, "Salve a produção pela conversa aberta no estúdio.");
    return conversa.salvarProducao(comando);
  }));
  router.post("/ads/chat", responder(req => {
    if (alterandoConta || ia.login.atual()) throw new ErroConversa(409, "Aguarde a alteração da conta.");
    if (typeof req.body?.selecao?.ia === "string" && !ia.contas.ligada(req.body.selecao.ia)) {
      throw new ErroConversa(400, "Conta indisponível. Escolha outra IA ou abra Configurações.");
    }
    return conversa.enviar(req.body || {});
  }, 202));
  router.post("/ads/chat/cancelar", responder(req => ({ ok: conversa.cancelar(req.body?.turnoId) })));
  router.post("/ads/chat/desfazer", responder(() => ({ ok: conversa.desfazer() })));
  router.post("/ads/chat/nova", responder(req => ({ ok: true, conversaId: conversa.nova(req.body?.guardarVazia === true) })));
  router.post("/ads/chat/conversas/:id/abrir", responder(req =>
    ({ ok: true, conversaId: conversa.abrir(req.params.id, req.body?.guardarVazia === true) })));
  router.post("/ads/chat/conversas/:id/editar", responder(req => {
    const { conversaId, ...alteracao } = req.body || {};
    return conversa.alterar(req.params.id, alteracao);
  }));
  router.post("/ads/chat/pedidos/:id", responder(req => conversa.responderPedido(req.params.id, req.body?.aprovar)));
  router.get("/ads/chat/eventos", (_req, res) => {
    res.set({ "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", Connection: "keep-alive" });
    res.flushHeaders();
    const sair = conversa.assinar(e => res.write("data: " + JSON.stringify(e) + "\n\n"));
    const timer = setInterval(() => res.write(": ping\n\n"), 25_000);
    res.once("close", () => { clearInterval(timer); sair(); });
  });
  const token = req => req.get("X-Estudio-Turno");
  router.get("/ads/acoes", responder(req => {
    if (!conversa.tokenValido(token(req))) throw new ErroConversa(403, "O turno não está ativo.");
    return { acoes: conversa.ferramentasPermitidas() };
  }));
  router.post("/ads/acoes/:nome", responder(req => conversa.executarAcao(token(req), req.params.nome, req.body)));
  router.post("/ads/chat/diagnostico", responder(req => {
    if (!req.is("application/json")) throw new ErroConversa(400, "Evento de diagnóstico inválido.");
    return conversa.registrarDiagnostico(req.body, token(req));
  }));

  // As edições manuais são síncronas. Só confirme depois da troca atômica do arquivo.
  const alterar = fn => (req, res) => {
    const antes = salvador && ads.exportar();
    const resultado = fn(req, res);
    if (res.headersSent) return;
    ads.marcarMudanca();
    if (!salvar()) {
      ads.importar(antes);
      return res.status(503).json({ erro: erroDisco });
    }
    res.json(resultado);
  };

  // --- AdStudio Local (Lote Andromeda, Editor, Gates, SSE Render, Higgsfield MCP) ---
  router.get("/ads/state", (_req, res) => res.json(ads.getState()));
  servirEstilos(router, biblioteca, ads, opcoes.aberto, skills);
  servirSkills(router, { aberto: opcoes.aberto, skillsVideo: skills, habilitarOperacoes: recursos.skills });
  router.post("/ads/variations/:id/estilo", alterar((req, res) => {
    const { acao, receitaId, instancia, formato } = req.body || {};
    if (!req.is("application/json") || !["aplicar", "visual", "desfazer"].includes(acao)) {
      return res.status(400).json({ erro: "Escolha usar o visual, aplicar ou desfazer o estilo." });
    }
    const v = ads.variations.get(req.params.id);
    if (!v) return res.status(404).json({ erro: "Variação não encontrada." });
    if (instancia !== undefined && instancia !== (v.montagem?.instancia || null)) {
      return res.status(409).json({ erro: "O estilo mudou em outra janela. Atualize a página antes de continuar." });
    }
    try {
      const variation = ads.alterarEstilo(req.params.id, acao, { receitaId, formato });
      return { ok: true, variation };
    } catch (e) { return res.status(e instanceof ErroMotion ? e.status : 400).json({ erro: e.message }); }
  }));

  router.patch("/ads/campaign", alterar((req, res) => {
    const { nome, nicho, landingUrl, objetivo } = req.body || {};
    if (typeof nome === "string" && nome.trim()) ads.campaign.nome = nome.trim();
    if (typeof nicho === "string" && nicho.trim()) ads.campaign.nicho = nicho.trim();
    if (typeof landingUrl === "string" && landingUrl.trim()) ads.campaign.landingUrl = landingUrl.trim();
    if (typeof objetivo === "string" && objetivo.trim()) ads.campaign.objetivo = objetivo.trim();
    return { ok: true, campaign: ads.campaign };
  }));

  router.post("/ads/andromeda-batch", alterar((req, res) => {
    const topic = req.body?.topic || ads.campaign.nicho;
    const created = ads.createAndromedaBatch(topic);
    return { ok: true, created, state: ads.getState() };
  }));

  router.patch("/ads/variations/:id", alterar((req, res) => {
    let updated;
    try { updated = ads.updateVariation(req.params.id, req.body || {}); }
    catch (e) { return res.status(e instanceof ErroMotion ? e.status : 400).json({ erro: e.message }); }
    if (!updated) return res.status(404).json({ erro: "Variação não encontrada." });
    return { ok: true, variation: updated, state: ads.getState() };
  }));

  router.post("/ads/variations/:id/autofix", alterar((req, res) => {
    const fixed = ads.autoFixVariation(req.params.id);
    if (!fixed) return res.status(404).json({ erro: "Variação não encontrada." });
    return { ok: true, variation: fixed, state: ads.getState() };
  }));

  router.delete("/ads/variations/:id", alterar((req, res) => {
    if (!ads.deleteVariation(req.params.id)) return res.status(404).json({ erro: "Variação não encontrada." });
    return { ok: true, state: ads.getState() };
  }));

  router.post("/ads/bulk/proof", alterar((req, res) => {
    try {
      const state = ads.applyBulkProof(req.body || {});
      return { ok: true, state };
    } catch (e) {
      res.status(400).json({ erro: e.message });
    }
  }));

  router.post("/ads/bulk/autofix", alterar((_req, res) => {
    for (const id of ads.variations.keys()) {
      ads.autoFixVariation(id);
    }
    return { ok: true, state: ads.getState() };
  }));

  router.post("/ads/ocr-mask", alterar((req, res) => {
    const proof = ads.proofRecordings.find(p => p.id === req.body?.proofId);
    if (!proof) return res.status(404).json({ erro: "Gravação de prova não encontrada." });
    proof.cobrirTelefones = req.body?.enabled !== false;
    proof.telefonesMascarados = 0;
    return { ok: true, simulado:true, proof, state: ads.getState() };
  }));

  router.post("/ads/clips", alterar((req, res) => {
    try {
      const clip = ads.addClip(req.body || {});
      return { ok: true, clip, state: ads.getState() };
    } catch {
      res.status(400).json({ erro: "Confira o nome, a duração e os dados do clipe." });
    }
  }));

  router.post("/ads/detect-drop", (req, res) => {
    const track = ads.audioTracks.find(t => t.id === req.body?.trackId);
    const dropSec = track ? track.dropSec : 2.6;
    res.json({ ok: true, dropSec, bpm: track?.bpm || 128 });
  });

  router.get("/ads/render-stream", (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const idsParam = String(req.query.ids || "").trim();
    const requestedIds = idsParam
      ? idsParam.split(",").filter(Boolean)
      : [...ads.variations.keys()];

    const queue = requestedIds
      .map(id => ads.variations.get(id))
      .filter(Boolean)
      .map(v => ads.enrichVariation(v));

    const stages = [
      { pct: 20, label: "DeepFilterNet + Whisper" },
      { pct: 45, label: "RapidOCR cobrir_telefones" },
      { pct: 75, label: "Render 9:16 + Crop 4:5" },
      { pct: 100, label: "Master -14.0 LUFS + Pacote Meta" },
    ];

    let closed = false;
    res.once("close", () => {
      closed = true;
    });

    const send = (event, payload) => {
      if (closed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    const jobs = [];
    for (const item of queue) {
      if (!item.qa.canExport) {
        send("skipped", {
          id: item.id,
          code: item.code,
          reason: `${item.qa.blockedCount} bloqueio(s) de Gate impedem exportação.`,
        });
      } else {
        jobs.push(item);
      }
    }

    if (!jobs.length) {
      send("done", { rendered: 0, state: ads.getState() });
      res.end();
      return;
    }

    let jobIdx = 0;
    let concluidas = 0;
    const originais = new Map(jobs.map(item => [item.id, ads.variations.get(item.id)]));
    let stageIdx = 0;
    const timer = setInterval(() => {
      if (closed) {
        clearInterval(timer);
        return;
      }
      const current = jobs[jobIdx];
      const stage = stages[stageIdx];
      const raw = ads.variations.get(current.id);
      // Porcentagens intermediárias vivem apenas no fluxo da tela. Um corte de
      // conexão ou uma edição em paralelo não pode deixar uma tarefa fantasma.
      if (raw && raw === originais.get(current.id) && stage.pct === 100) {
        raw.status = "pronto";
        raw.renderProgress = 100;
        raw.outputs = {
          vertical9x16: `saida/${raw.code.toLowerCase()}_9x16_1080x1920.mp4`,
          feed4x5: `saida/${raw.code.toLowerCase()}_4x5_1080x1350.mp4`,
          poster: `saida/${raw.code.toLowerCase()}_poster.jpg`,
          copyJson: `saida/${raw.code.toLowerCase()}_copy-meta.json`,
        };
        concluidas++;
        ads.marcarMudanca();
      }

      send("progress", {
        id: current.id,
        code: current.code,
        pct: stage.pct,
        stage: stage.label,
        status: stage.pct >= 100 ? "pronto" : "renderizando",
      });

      stageIdx += 1;
      if (stageIdx >= stages.length) {
        stageIdx = 0;
        jobIdx += 1;
      }
      if (jobIdx >= jobs.length) {
        clearInterval(timer);
        send("done", { rendered: concluidas, state: ads.getState() });
        res.end();
      }
    }, 180);
  });

  router.post("/ads/higgsfield/connect", alterar((req, res) => {
    ads.higgsfield.connected = req.body?.connected !== false;
    ads.higgsfield.lastSync = new Date().toISOString();
    return { ok: true, higgsfield: ads.higgsfield };
  }));

  router.post("/ads/higgsfield/generate", alterar((req, res) => {
    try {
      const result = ads.generateHiggsfieldTake(req.body || {});
      return { ok: true, ...result, state: ads.getState() };
    } catch (e) {
      res.status(400).json({ erro: e.message });
    }
  }));

  // --- Estado geral, versão, cortes e preparo ---
  router.get("/beta/cortes", (_req, res) => res.json({ fora: store.cortes.fora || [] }));
  router.get("/beta/build", (_req, res) =>
    res.json({ rotulo: store.versao.rotulo, versao: store.versao.texto, conferida: null })
  );
  router.post("/beta/concluir", (_req, res) => {
    store.config.assistente_ok = true;
    res.json({ ok: true });
  });
  router.post("/beta/diagnostico", (_req, res) =>
    res.json({ ok: true, msg: "Diagnóstico disponível na instalação local do Windows." })
  );
  router.get("/beta/log/:id", (req, res) =>
    res.json({ id: req.params.id, linhas: ["Ambiente web ativo: nenhum log de execução pesada pendente."] })
  );

  router.get("/atualizacao/versao", (_req, res) =>
    res.json({
      estado: "atualizado",
      versao: store.versao.numero,
      msg: `PANDORA Gratuito ${store.versao.numero} em execução.`,
    })
  );
  router.post("/atualizacao/buscar", (_req, res) =>
    res.json({ ok: true, msg: `Você já está na versão ${store.versao.numero}.` })
  );
  router.get("/atualizacao/novidades", (_req, res) => res.json(store.novidades));
  router.post("/atualizacao/novidades/vistas", (_req, res) => res.json({ ok: true }));

  router.get("/preparo", (_req, res) =>
    res.json({
      pronto: true,
      abrir_assistente: false,
      comando_codex: "npm install -g @openai/codex",
      itens: [
        {
          id: "ia",
          estado: "ok",
          titulo: "IA de texto",
          msg: "Ambiente web pronto para explorar projetos e estilos.",
          ias: [{ programa: "claude", instalada: true, estado: "ok" }],
        },
      ],
    })
  );
  router.post("/preparo/auto", (_req, res) =>
    res.json({ ok: true, pegar_leve: { mudou: [] }, resumo: ["Ambiente já ajustado."] })
  );

  router.get("/fila-unica", (_req, res) =>
    res.json({
      gpu: { ocupada: false, tarefa: "", desde_s: 0, pc_fraco: false, fora_do_minimo: false, aviso: "" },
      projetos: store.listarProjetos({ incluirArquivados: false }),
      tarefas: [],
      mimico: [],
      navegador_esperando: 0,
      navegador_verificacao: "",
      vozlab: { ok: false, carregado: false },
    })
  );

  // --- Configuração e inteligência ---
  router.get("/config", (_req, res) => res.json(config));
  router.post("/config", (req, res) => {
    const { mistura, ...restante } = req.body || {};
    if (mistura !== undefined) {
      const nova = proporcaoValida(mistura);
      if (!nova) return res.status(400).json({ erro: "Confira os percentuais de material real e animação." });
      const anterior = misturaSalva;
      misturaSalva = nova;
      if (!salvar()) {
        misturaSalva = anterior;
        return res.status(503).json({ erro: erroDisco });
      }
      config.mistura = nova;
    }
    Object.assign(config, restante);
    res.json({ ok: true, ...config });
  });
  router.get("/login-ia", (_req, res) => res.json({ vencidos: [], conectados: ["claude"] }));
  router.post("/inteligencia/confirmar", (_req, res) =>
    res.json({ ok: true, segundos: 0.4, msg: "Ambiente web respondeu normalmente." })
  );
  router.post("/inteligencia/login", (_req, res) =>
    res.json({ estado: "conectado", msg: "Conectado no modo demonstração." })
  );
  router.post("/inteligencia/abrir", (_req, res) =>
    res.json({ ok: true, msg: "Login externo só abre na instalação local no Windows." })
  );
  router.get("/ia-guia", (_req, res) => res.json({ ativo: false, tarefas: [], modo: "padrao" }));

  // --- Projetos e pastas ---
  router.get("/pastas", (_req, res) => res.json({ pastas: store.pastas }));
  router.post("/pastas", (req, res) => {
    const pastas = store.gerenciarPasta(req.body || {});
    res.json({ ok: true, pastas });
  });

  router.get("/projetos", (_req, res) => res.json(store.listarProjetos({ incluirArquivados: true })));
  router.post("/projetos", (req, res) => {
    const p = store.criarProjeto(req.body || {});
    res.json(p);
  });
  router.get("/projetos/:id", (req, res) => {
    const p = store.projetos.get(req.params.id);
    if (!p) return res.status(404).json({ erro: "Projeto não encontrado." });
    res.json(p);
  });
  router.post("/projetos/:id/config", (req, res) => {
    const p = store.atualizarProjeto(req.params.id, req.body || {});
    if (!p) return res.status(404).json({ erro: "Projeto não encontrado." });
    res.json({ ok: true, projeto: p });
  });
  router.post("/projetos/:id/renomear", (req, res) => {
    const p = store.atualizarProjeto(req.params.id, { titulo: req.body?.titulo });
    if (!p) return res.status(404).json({ erro: "Projeto não encontrado." });
    res.json({ ok: true, projeto: p });
  });
  router.post("/projetos/:id/pasta", (req, res) => {
    const p = store.atualizarProjeto(req.params.id, { pasta: req.body?.pasta || "" });
    if (!p) return res.status(404).json({ erro: "Projeto não encontrado." });
    res.json({ ok: true });
  });
  router.post("/projetos/:id/arquivar", (req, res) => {
    const p = store.atualizarProjeto(req.params.id, { arquivado: !!req.body?.arquivar });
    if (!p) return res.status(404).json({ erro: "Projeto não encontrado." });
    res.json({ ok: true });
  });
  router.post("/projetos/:id/duplicar", (req, res) => {
    const copia = store.duplicarProjeto(req.params.id);
    if (!copia) return res.status(404).json({ erro: "Projeto não encontrado." });
    res.json(copia);
  });
  router.post("/projetos/:id/excluir", (req, res) => {
    const ok = store.excluirProjeto(req.params.id);
    if (!ok) return res.status(404).json({ erro: "Projeto não encontrado." });
    res.json({ ok: true });
  });
  router.post("/projetos/:id/fechar", (req, res) => {
    const p = store.projetos.get(req.params.id);
    if (!p) return res.status(404).json({ erro: "Projeto não encontrado." });
    p.fechado = true;
    res.json({ ok: true });
  });
  router.post("/projetos/:id/roteiro", (req, res) => {
    const p = store.atualizarProjeto(req.params.id, { roteiro: req.body?.texto ?? req.body?.roteiro ?? "" });
    if (!p) return res.status(404).json({ erro: "Projeto não encontrado." });
    res.json({ ok: true, chars: p.chars });
  });
  router.post("/projetos/:id/:acao", (req, res) => {
    if (!store.projetos.has(req.params.id)) return res.status(404).json({ erro: "Projeto não encontrado." });
    res.json({ ok: true, msg: "Ação registrada no projeto." });
  });

  router.post("/blocos/:id/automatico", (req, res) => {
    const p = store.atualizarProjeto(req.params.id, { automatico: !!req.body?.ligado });
    if (!p) return res.status(404).json({ erro: "Projeto não encontrado." });
    res.json({ ok: true, seguiu: false });
  });
  router.get("/blocos/:id", (_req, res) => res.json({ blocos: [], automatico: false }));

  // --- Biblioteca de estilos de motion (lidos de motion_pacotes/) ---
  router.get("/motion/estilos", (_req, res) => res.json(store.estilos));
  router.get("/capas", (_req, res) => res.json(store.capas));
  router.get("/motion/guia/:id", (req, res) => {
    const texto = store.guias[req.params.id];
    if (!texto) return res.status(404).json({ erro: "Guia não encontrado." });
    res.json({ texto });
  });
  router.post("/motion/previa", (req, res) => {
    const id = req.body?.estilo;
    const capa = store.capas[id];
    if (capa?.demo) return res.json({ ok: true, url: capa.demo });
    res.status(501).json({ erro: "A gravação de prévias novas precisa da placa de vídeo local." });
  });
  router.get("/repos/conferir", (_req, res) => res.json({ repos: [], novidades: 0 }));
  router.get("/animado/estilos", (_req, res) =>
    res.json({
      estilos: [
        {
          id: "palito-historia",
          nome: "História de palito",
          resumo: "Vídeo 16:9 desenhado por código com personagens de palito e quadros narrativos.",
        },
      ],
    })
  );

  // --- Oráculo (canais, calendário, ficha, notas) ---
  router.get("/oraculo/anexos/:canal", (_req, res) => res.json({ anexos: [] }));
  router.get("/oraculo/cofre/:canal", (_req, res) => res.json({ registro: null }));

  // --- Cidade Pandora / Reinado ---
  router.get("/reinado/estado", (_req, res) =>
    res.json({
      ruas: store.ruasCidade,
      avulsos: { total: store.projetos.size, projetos: store.listarProjetos() },
      chamados: [],
      esquecidos: [],
      sinal: { algo_errado: 0, esperando_voce: 0 },
      mapa: { existe: false },
      moradoras: [],
      diario: [],
    })
  );
  router.post("/reinado/rua", (req, res) => {
    const { acao, nome } = req.body || {};
    if (acao === "criar" && nome) {
      store.ruasCidade.push({
        id: `rua-${store.ruasCidade.length + 1}`,
        nome: String(nome).trim(),
        casas: [],
      });
    }
    res.json({ ok: true, ruas: store.ruasCidade });
  });

  // --- Conversa / Pandorinha ---
  router.get("/chat/:id", (req, res) => res.json({ mensagens: store.lerMensagens(`p:${req.params.id}`) }));
  router.post("/chat/:id/anotar", (req, res) => {
    const msg = { quem: req.body?.quem || "voce", texto: String(req.body?.texto || "") };
    store.adicionarMensagem(`p:${req.params.id}`, msg);
    res.json({ ok: true });
  });
  router.post("/chat/:id", (req, res) => {
    const texto = String(req.body?.texto || "").trim();
    const chave = `p:${req.params.id}`;
    const voce = { quem: "voce", texto };
    const pandora = {
      quem: "pandora",
      texto:
        "Anotei o seu recado neste projeto! Como estamos no ambiente web de demonstração, a produção pesada de vídeo e IA local só roda no PANDORA instalado no Windows.",
    };
    store.adicionarMensagem(chave, voce);
    store.adicionarMensagem(chave, pandora);
    res.json({ mensagens: [voce, pandora] });
  });
  router.get("/chat-area/:area", (req, res) => res.json({ mensagens: store.lerMensagens(`a:${req.params.area}`) }));
  router.post("/chat-area/:area", (req, res) => {
    const texto = String(req.body?.texto || "").trim();
    const chave = `a:${req.params.area}`;
    const voce = { quem: "voce", texto };
    const pandora = {
      quem: "pandora",
      texto: "Recebi sua mensagem! Você pode explorar projetos, estilos de motion, Oráculo e ajustes livremente por aqui.",
    };
    store.adicionarMensagem(chave, voce);
    store.adicionarMensagem(chave, pandora);
    res.json({ mensagens: [voce, pandora] });
  });

  // --- Vozes, Navegador, Ajustes, Busca, Conserte ---
  router.get("/vozlab/omnivoice/status", (_req, res) =>
    res.json({ status: "offline", model_loaded: false, loaded: false })
  );
  router.post("/vozlab/omnivoice/control", (_req, res) => res.json({ ok: true }));
  router.get("/vozlab/omnivoice/voices", (_req, res) =>
    res.json({
      voices: [
        {
          id: "jonas-eleven-v4",
          name: "Jonas (Ad Narrado BR)",
          lang: "pt-BR",
          motor: "ElevenLabs v4",
          cadenciaWpm: 162,
          perfil: "Varejo / Ofertas · Ritmo firme de feed",
          custo: "Crédito ElevenLabs",
          sampleText: "Parei de pagar o dobro na oficina depois que entrei nesse grupo de ofertas.",
        },
        {
          id: "diego-eleven-v4",
          name: "Diego (Garagem Direto)",
          lang: "pt-BR",
          motor: "ElevenLabs v4",
          cadenciaWpm: 168,
          perfil: "UGC Conversacional · Quebra de objeção",
          custo: "Crédito ElevenLabs",
          sampleText: "Olha a diferença de preço dessa peça hoje no grupo do WhatsApp.",
        },
        {
          id: "pt-BR-AntonioNeural",
          name: "Antônio (Narrador Padrão)",
          lang: "pt-BR",
          motor: "Local / Edge",
          cadenciaWpm: 156,
          perfil: "Explicativo / Prova Técnica · R$ 0",
          custo: "Grátis (local)",
          sampleText: "Compare o preço real da loja com as ofertas verificadas de hoje.",
        },
        {
          id: "pt-BR-FranciscaNeural",
          name: "Francisca (Editorial Claro)",
          lang: "pt-BR",
          motor: "Local / Edge",
          cadenciaWpm: 154,
          perfil: "Review / Demonstração calma · R$ 0",
          custo: "Grátis (local)",
          sampleText: "Veja como funciona na prática antes de decidir pela troca.",
        },
        {
          id: "lucas-ugc-local",
          name: "Lucas (OmniVoice Local)",
          lang: "pt-BR",
          motor: "OmniVoice GPU",
          cadenciaWpm: 165,
          perfil: "Dinâmico · Hook rápido de 3 segundos",
          custo: "GPU Local (R$ 0)",
          sampleText: "Em três segundos você entende por que ninguém mais compra fora do grupo.",
        },
        {
          id: "minha-voz-mic",
          name: "Minha Voz (Mic + DeepFilterNet)",
          lang: "pt-BR",
          motor: "Microfone Local",
          cadenciaWpm: 160,
          perfil: "Autenticidade máxima · Limpeza de ruído local",
          custo: "Local (R$ 0)",
          sampleText: "Gravação direta no estúdio com remoção automática de ruído e silêncios.",
        },
      ],
    })
  );
  router.get("/vozlab/omnivoice/historico", (_req, res) => res.json({ geracoes: [] }));
  router.get("/voz-motor/ritmo", (_req, res) => res.json({ cps: 15.5, palavras_min: 160 }));
  router.get("/voz-motor/ajustes", (_req, res) => res.json({ velocidade: 1.04, pausa_ms: 280 }));
  router.get("/voz-motor/arquivos", (_req, res) => res.json({ arquivos: [] }));

  router.get("/navegador", (_req, res) =>
    res.json({
      extensao: { vista: 0 },
      codigo_extensao: "pandora-web",
      navegador: { padrao: null, instalados: [] },
      pedidos: [],
    })
  );
  router.get("/navegador/historico", (_req, res) => res.json({ itens: [] }));
  router.get("/geracao-ia", (_req, res) => res.json({ itens: [], pendentes: [] }));
  router.get("/geracao-ia/opcoes", (_req, res) => res.json({ sites: [], proporcoes: ["9:16", "4:5", "16:9"] }));

  router.get("/predefinicoes", (_req, res) => res.json(store.predefinicoes));
  router.get("/preferencias", (_req, res) => res.json({ itens: store.preferencias }));
  router.get("/skills", (_req, res) => res.json({ skills: [] }));
  router.get("/sons", (_req, res) => res.json({ sons: [], seus: [] }));
  router.get("/musicas", (_req, res) => res.json({ musicas: [] }));

  const lerMaquina=criarLeituraDeMaquina();
  router.get("/perfil-maquina", async (_req,res)=>{
    const pacote = opcoes.pacote && (opcoes.pacote.portatil ? "portatil" : "instalado");
    res.set("Cache-Control","no-store").json({maquina:opcoes.aberto?null:{...await lerMaquina(), pacote}, recomendado:{}, aplicado:false});
  });
  router.post("/perfil-maquina/aplicar", (_req,res)=>res.status(501).json({erro:"O perfil de hardware é somente para consulta."}));

  router.get("/conserto", (_req, res) =>
    res.json({
      itens: [
        { id: "versao", estado: "ok", titulo: "Versão do PANDORA", msg: `Versão ${store.versao.numero} ativa.` },
        { id: "ia", estado: "ok", titulo: "Interface web", msg: "Servidor Express e interface React operando normalmente." },
      ],
      consertos: {},
    })
  );

  router.get("/procurar", (req, res) => {
    const q = String(req.query.q || "").trim().toLowerCase();
    const projetos = store
      .listarProjetos({ incluirArquivados: true })
      .filter(p => !q || p.titulo.toLowerCase().includes(q) || p.nome.toLowerCase().includes(q));
    const estilos = store.estilos.filter(
      e => !q || e.nome.toLowerCase().includes(q) || e.familia_nome.toLowerCase().includes(q)
    );
    res.json({ projetos, estilos, vozes: [], blocos: [] });
  });

  // Fallback seguro para demais rotas /api/*
  router.all("*", (_req, res) => {
    res.status(404).json({ erro: "Rota não encontrada." });
  });
  router.use((erro, _req, res, _next) => {
    const status = erro.status === 413 ? 413 : erro.status === 400 ? 400 : 500;
    res.status(status).json({ erro: status === 500 ? "O estúdio não conseguiu concluir o pedido." : "Pedido inválido ou muito grande." });
  });

  return router;
}
