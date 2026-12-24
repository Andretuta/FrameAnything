// Teste de integração local. Nem o perfil do navegador nem os dados do estúdio do usuário são usados.
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { dirname, join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { setTimeout as aguardar } from "node:timers/promises";
import express from "express";
import { build } from "vite";
import { criarStore } from "../server/store.js";
import { criarApiRouter } from "../server/api.js";
import { soDestePc } from "../server/rede.js";
import { montarInterface } from "../server/interfaceEstatica.js";
import { aoEncerrar, pastaTemporaria, servir } from "../server/apoioTeste.js";
import { midiaDeTeste } from "./apoio-midia.mjs";
import { blobRelativo, criarSkillsVideo, FORMATO } from "../server/skillsVideo.js";

const modoQA = process.env.ESTUDIO_QA_EDICAO;
// Na matriz de produção só existem as duas skills integradas.
const matriz = new Map([
  ["direcao",     {direcao:true,  skills:false, motion:false}],
  ["sem-direcao", {direcao:false, skills:true,  motion:true}],
  ["sem-skills",  {direcao:true,  skills:false, motion:true}],
  ["sem-motion",  {direcao:true,  skills:true,  motion:false}],
  ["integrado",   {direcao:true,  skills:true,  motion:true}],
]);
const chaves = matriz.get(modoQA);
const testarVisao = modoQA === "integrado" && process.env.ESTUDIO_QA_VISAO === "1";
const testarExtras = modoQA === "integrado" && process.env.ESTUDIO_QA_VISAO === "extras";
const medirCartao = modoQA === "fluidez" && process.env.ESTUDIO_QA_CARTAO === "1";
const exemplo = { id: "amostra", nome: "Exemplo de vídeo", origem: "Teste local", status: "propria", licenca: "Própria" };
function bibliotecaTeste(pasta) {
  function blob(texto, ajuste) {
    const sha256 = createHash("sha256").update(texto).digest("hex");
    const destino = join(pasta,blobRelativo(sha256));
    mkdirSync(dirname(destino), {recursive:true});
    writeFileSync(destino,texto);
    return { sha256, bytes:Buffer.byteLength(texto), ajustes:[ajuste] };
  }
  const script = { id:"ajustar", nome:"ajuste.py", ...blob("# Somente leitura","segredos") };
  const itens = [{...exemplo, ...blob("Cortes curtos.","caminhos"), scripts:[script]}];
  if (modoQA === "producao") itens.push({
    ...exemplo, id:"quarta", nome:"Quarta técnica", status:"livre", licenca:"MIT", ...blob("Ritmo de teste.","caminhos"), scripts:[]
  });
  // Uma página cheia e outra parcial, sem acessar o acervo privado da instalação.
  for(let i=0;i<24;i++) itens.push({ id:"consulta-"+i, nome:"Referência "+i, status:"bloqueada",
    licenca:"Proprietária", origem:"Exemplo", scripts:[] });
  writeFileSync(join(pasta,"indice.json"),JSON.stringify({formato:FORMATO,itens}));
  return criarSkillsVideo({pasta, incluirCinetic:true});
}
const perfil = nome => ({
  estado: async () => ({ instalada: true, logada: true, versao: "1.2.3", metodo: "assinatura" }),
  modelos: async () => [{ id: nome.toLowerCase().replaceAll(" ", "-"), nome, esforcos: ["medium", "high"], esforcoPadrao: "medium" }],
  detalhes: async () => ({ plano: "Teste local" }),
});

// Só para a matriz opt-in. A captura é a mesma da prévia, mas a análise termina
// nestes dublês locais. Compare os JPEGs sem imprimi-los em caso de divergência.
async function revisoresExtras(dist) {
  const { idPiVisual } = await import("../server/ia/revisaoVisualPi.js");
  const { capturarQuadros, jpegValido } = await import("../server/motores/capturaVisual.js");
  const pi = "openai-codex/gpt-6.3-astra";
  assert.ok(idPiVisual(pi));
  const lotes = [], envios = [];
  const assinatura = b64 => createHash("sha256").update(b64).digest("hex");
  function revisor(ia, id, nome, parecer) {
    return {
      ...perfil(nome),
      modelos: async () => [{ id, nome, esforcos: [], revisaoVisual: true }],
      revisar: async ({ entrada, selecao, antesDeEnviar }) => {
        assert.deepEqual(selecao, { ia, modelo: id, esforco: "" });
        const imagens = JSON.parse(entrada).message.content.filter(b => b.type === "image");
        assert.ok(imagens.length && imagens.every(({ source }) => source.type === "base64" &&
          source.media_type === "image/jpeg" && jpegValido(source.data)));
        // O primeiro preparo do Pi é descartado antes do envio.
        assert.equal(lotes.length, envios.length + 2);
        assert.deepEqual(imagens.map(b => assinatura(b.source.data)), lotes.at(-1));
        antesDeEnviar();
        envios.push({ ia, modelo: id, imagens: imagens.length });
        return JSON.stringify({ parecer });
      },
    };
  }
  return {
    adaptadores: {
      codex: perfil("GPT-6.3 Astra"),
      pi: revisor("pi", pi, "Astra", "Pi conferiu o vinil."),
      opencode: revisor("opencode", "opencode/nemotron-3.5-super-vl-free", "Nemotron", "OpenCode conferiu o vinil."),
      kiro: perfil("Kiro Texto"),
    },
    async capturar(opcoes) {
      assert.equal(opcoes.video.montagem.formato, "4:5");
      const fotos = await capturarQuadros({ ...opcoes, dist });
      assert.equal(fotos.length, 4);
      assert.ok(fotos.every(jpegValido));
      // entradaVisual reúne os instantes que apresentam exatamente a mesma imagem.
      lotes.push([...new Set(fotos.map(assinatura))]);
      return fotos;
    },
    conferir() {
      assert.equal(lotes.length, 3);
      assert.deepEqual(envios.map(e => e.ia), ["opencode", "pi"]);
      console.log("JPEGs recebidos por cada dublê após confirmação", envios);
    },
  };
}

const aberturas = [
  ["Na estrada", "Quanto custa rodar todo dia?", "O gasto começa antes da partida.", "B-01"],
  ["Detalhe do produto", "De olho nesse capacete?", "Veja as ofertas que chegam ao grupo.", "M-01"],
  ["Na oficina", "Vai trocar a viseira?", "Compare os preços antes de comprar.", "B-02"],
  ["A reação", "Olha o valor dessa peça", "Veja o que chegou ao grupo.", "R-01"],
  ["Na garagem", "Antes de sair de casa", "Confira as ofertas da semana.", "P-01"],
].map(([nome, hookPhrase1, hookPhrase2, clipId]) => ({ nome, hookPhrase1, hookPhrase2, clipId,
  midLabel1: "Confira os detalhes", midLabel2: "Compare as ofertas", barraTexto: "Entre no grupo" }));

function responder(url) {
  return async ({ partes, token, sinal, aoEvento, selecao, ferramentas }) => {
    const agir = async (nome, args = {}, esperado = true) => {
      const r = await fetch(url + "/api/studio/acoes/" + nome, {
        method: "POST", body: JSON.stringify(args), signal: sinal,
        headers: { "Content-Type": "application/json", "X-Estudio-Turno": token },
      });
      assert.ok(r.ok, nome);
      assert.equal((await r.json()).ok, esperado, nome);
    };
    // A IA simulada compara duas referências e decide conforme o pedido do teste.
    // Exercitar a mesma API de um turno real, sem chamar um conector externo.
    const consultar = async (en, manual = false) => {
      assert.equal(partes.referencias, manual ? "anexadas" : "automaticas");
      assert.equal(ferramentas.includes("buscar_skills"), !manual);
      if (!manual) await agir("buscar_skills", { busca: en ? "vector motion" : "animação 2D" });
      await agir("ler_skill", {id:"cinetic-studio"});
      await agir("ler_skill", {id:"cinetic"});
      const escolhas = [{id:"cinetic-studio", uso: en ? "Bring the time into focus at the cut." : "Revelar o horário em foco no corte."}];
      if (!manual) escolhas.push({id:"cinetic", uso:en ? "Match the orbit across the two shots." : "Manter a órbita contínua entre as cenas."});
      await agir("selecionar_skills", {escolhas});
    };
    const ia = selecao?.ia || "claude";
    aoEvento({ tipo: "modelo", ia, modelo: selecao?.modelo || "Exemplo" });
    if (partes.mensagem === "Relógio em motion · QA") {
      for (const busca of ["foco","motion","cinético","direção"]) await agir("buscar_skills", { busca });
      for (const id of ["cinetic-studio","cinetic","amostra"]) await agir("ler_skill", { id });
      for (const arquivo of ["docs/studio.md","references/effects.md"]) await agir("ler_skill", { id:"cinetic-studio", arquivo });
      aoEvento({ tipo:"progresso", etapa:"preparando" });
      await aguardar(60_000, null, { signal: sinal });
      throw new Error("O teste deveria parar a resposta.");
    }
    if (partes.mensagem.includes("devagar")) await aguardar(1800, null, { signal: sinal });
    await agir("ver_estado");
    if (modoQA === "gravacao" && partes.mensagem === "Noite Orbital em 6 segundos") {
      const { criarVinil } = await import("./apoio-producao.mjs");
      return { ia, texto: await criarVinil(agir) };
    }
    if (modoQA === "producao" || chaves) {
      if (partes.mensagem === "Interromper o vinil após a arte") {
        const { criarVinil } = await import("./apoio-producao.mjs");
        await criarVinil(agir, partes.idioma === "en", chaves);
        throw new Error("Interrupção simulada depois de criar a arte");
      }
      if (partes.mensagem === "Conferir efeito recusado") {
        await agir("selecionar_skills", {escolhas:[{id:"cinetic-studio",uso:"Colocar o detalhe em foco."}]}, false);
        await agir("criar_montagem", {nome:"Teste", cenas:[{desenho:"onda"}]});
        await agir("aplicar_skill", { id:"novo", skill:"cinetic-studio", operacao:"efeito",
          cenaId:"c9", efeito:"foco" }, false);
        return { ia, texto:"A cena escolhida está ausente." };
      }
      if (["Meu pedido","My prompt"].includes(partes.mensagem)) {
        await consultar(partes.idioma === "en", true);
        await agir("criar_montagem", { nome:"Orbit", cenas:[{desenho:"planeta"},{desenho:"circulo"}] });
        const efeito = { id:"novo", skill:"cinetic-studio", operacao:"efeito", cenaId:"c2", efeito:"foco" };
        await agir("aplicar_skill", efeito);
        await agir("aplicar_skill", efeito);
        return { ia, texto: partes.mensagem === "My prompt" ? "Check the second shot." : "Confira a segunda cena." };
      }
      if (["Noite Orbital em 6 segundos", "Orbital night in 6 seconds"].includes(partes.mensagem)) {
        const en = partes.mensagem.startsWith("Orbital");
        if (chaves) {
          assert.equal(ferramentas.includes("planejar_producao"), chaves.direcao);
          await consultar(en);
          if (!chaves.direcao) {
            await agir("criar_montagem",{nome:"Orbit", cenas:[{desenho:"planeta"},{desenho:"circulo"}]});
            return {ia, texto:en ? "Standard preview ready." : "Prévia comum pronta."};
          }
          assert.equal(ferramentas.includes("programar_cena"), chaves.motion);
          assert.equal(ferramentas.includes("aplicar_skill"), chaves.skills);
          const {criarVinil} = await import("./apoio-producao.mjs");
          const texto = await criarVinil(agir, en, chaves);
          if (chaves.motion || chaves.skills) {
            await agir("ajustar_montagem",{id:"novo", visual:{fonte:"estúdio",escala:145}});
            await agir("revisar_ritmo",{id:"novo"});
          }
          return {ia,texto};
        }
        const { pedidoOrbital } = await import("../server/exemploProducaoTeste.js");
        const pedido = pedidoOrbital();
        if (en) pedido.cenas[1].texto = "Tonight, 8 PM";
        await agir("planejar_producao", pedido);
        return { ia, texto: en ? "The draft is ready." : "A prévia está pronta." };
      }
      if (["Check the pace", "Keep this version"].includes(partes.mensagem)) {
        const livre = partes.mensagem === "Check the pace";
        assert.equal(partes.referencias, livre ? "automaticas" : "sem");
        assert.equal(ferramentas.includes("buscar_skills"),livre);
        return { ia, texto: "Done." };
      }
      if (partes.mensagem === "QA interromper depois do ajuste") {
        await agir("editar_cena", { id:"novo", cenaId:"c2", mudancas:{texto:"QA 21h"} });
        throw new Error("Interrupção simulada depois de editar uma prévia existente");
      }
      if (partes.mensagem === "Change only the time to 9 PM") {
        await agir("editar_cena", { id:"novo", cenaId:"c2", mudancas:{texto:"Tonight, 9 PM"} });
        return { ia, texto: "I changed the second caption." };
      }
    }
    if (partes.mensagem === "Peça para excluir a segunda variação") {
      await agir("excluir_variacao", { id: "ad-02" });
      return { ia, texto: "Aguardando a decisão." };
    }
    if (partes.mensagem === "Teste de fluidez") {
      if (medirCartao) {
        const { criarVinil } = await import("./apoio-producao.mjs");
        await criarVinil(agir);
      }
      let texto = "";
      for (let n = 1; n <= 480; n++) {
        const delta = "f" + n + " ";
        aoEvento({ tipo: "texto", delta });
        texto += delta;
        await aguardar(6, null, { signal: sinal });
      }
      return { ia, texto };
    }
    if (partes.mensagem === "Prepare o clipe de café") {
      await agir("consultar_integracao", { servico: "higgsfield" });
      await agir("preparar_midia", { servico: "higgsfield", texto: "Café em uma xícara de porcelana.", formato: "4:5", duracao: 7 });
      return { ia, texto: "Confira a sugestão de clipe." };
    }
    if (partes.mensagem === "Prepare a fala de café") {
      await agir("preparar_midia", { servico: "elevenlabs", texto: "Uma pausa para o café.", voz: "voz-iris" });
      return { ia, texto: "Confira a sugestão de voz." };
    }
    if (partes.mensagem === "Crie uma vinheta 2D de 5 s em 4:5 com um planeta") {
      await consultar(false);
      await agir("criar_montagem", { nome:"Em órbita", cenas:[
        { desenho:"planeta", texto:"Uma volta ao mundo", efeito:"elastico" }, { desenho:"aviao", texto:"Vamos voar?" }
      ], visual:{fundo:"#17273d",tinta:"#ffe2be"} });
      return {ia,texto:"**Em órbita** começa com o desenho de um planeta e termina com um avião de papel."};
    }
    if (partes.mensagem==="Mostre três opções de luz para o meu café") {
      await agir("solicitar_briefing", { titulo:"Anúncio de café", perguntas:[
        { pergunta:"Qual luz combina com a pausa para o café?",opcoes:["Fim de tarde","Manhã fria","Luz de recorte"],amostras:["quente","fria","dramatica"] },
        { pergunta:"Como o preço entra em cena?",opcoes:["Pela direita","Aos poucos"],amostras:["elastico","suave"] }
      ] });
      return { ia, texto:"Escolha a luz e a entrada do preço. Se preferir, descreva do seu jeito." };
    }
    if (partes.mensagem.startsWith("Coloque o preço aqui")) {
      assert.match(partes.contexto,/Marcação feita pela pessoa na cena c1 aos 3.2 s/);
      assert.match(partes.contexto,/legendaX=60% e legendaY=50%/);
      await agir("ver_variacao", { id: "novo" });
      await agir("ver_variacao", { id: "novo" });
      await agir("editar_cena", { id:"novo", cenaId:"c1",
        mudancas:{ efeito:"elastico", texto:"Café por R$ 12", legendaX:60, legendaY:50 } });
      await agir("ajustar_montagem", { id:"novo", segundos:7, formato:"4:5",
        visual:{fundo:"#362419",tinta:"#f4b77d"} });
      const texto = "**Café por R$ 12** ficou no ponto marcado. Compare a entrada pela direita com a primeira versão.\n\n" +
        "| Cena | Efeito |\n| --- | --- |\n| Abertura | Elástico |\n\n- Confira a posição\n- Ajuste o tempo";
      return {ia,texto};
    }
    if (partes.mensagem.includes("abra o editor")) await agir("abrir_tela", { tela: "editor", id: "ad-02" });
    // Respostas programadas exclusivamente no perfil de testes. O navegador não recebe este catálogo.
    if (partes.mensagem === "quero um video em 2D algo de 5 segundos de teste") {
      await agir("solicitar_briefing", { titulo: "Animação 2D · 5 segundos", perguntas: [
        { pergunta: "O que você quer animar nesse teste?", opcoes: ["Formas geométricas", "Uma palavra", "Um personagem", "Um logotipo"] },
        { pergunta: "Como a animação deve terminar?", opcoes: ["Voltar ao início", "Parar no último quadro"] },
      ] });
      return { ia, texto: "Dá para testar um movimento curto e ver como fica o final." };
    }
    if (partes.mensagem.includes("Trecho local") && partes.mensagem.startsWith("Use a legenda")) {
      await agir("solicitar_briefing", { titulo: "Edição com a legenda enviada", perguntas: [
        { pergunta: "O que destacar na legenda?", opcoes: ["Nomes", "Verbos", "Números"], multipla: true },
        { pergunta: "Qual frase abre o vídeo?" },
      ] });
      return { ia, texto: "" };
    }
    if (partes.contexto.includes("pediu um briefing") && partes.mensagem === "Trilha de encerramento") {
      await agir("solicitar_briefing", { perguntas: [{ pergunta: "Como a música termina?", opcoes: ["Corte seco", "Aos poucos"] }] });
      return { ia, texto: "" };
    }
    if (partes.mensagem.includes("pergunte")) {
      await agir("perguntar", { pergunta: "Como mostrar o produto?", opcoes: ["Em uso", "No grupo"] });
    }
    if (partes.mensagem.includes("edite")) {
      await agir("editar_variacao", { id: "ad-02", mudancas: { hookPhrase1: "Ensaio de interface" } });
    }
    let texto = "Resposta do perfil de teste.";
    if (partes.mensagem.includes("aberturas para o grupo")) {
      const roteiros = partes.mensagem.includes("cinco") ? aberturas : aberturas.slice(0, 3);
      await agir("criar_roteiros", { roteiros });
      texto = "Eu começaria pelo capacete. O produto aparece logo no primeiro segundo.";
    }
    if (partes.mensagem === "Compare as cinco opções") {
      await agir("comparar_variacoes", { ids: ["ad-05", "ad-02", "ad-01", "ad-04", "ad-03"] });
      texto = "Separei as cinco aberturas da campanha.";
    }
    if (partes.mensagem === "Encurte a primeira frase") {
      const id = /Opção marcada no chat: (ad-\d+)/.exec(partes.contexto)?.[1];
      await agir("ver_variacao", { id });
      await agir("editar_variacao", { id, mudancas: { hookPhrase1: "Olha esse capacete" } });
      texto = "Encurtei a primeira frase.";
    }
    aoEvento({ tipo: "texto", delta: texto });
    return { ia, texto };
  };
}

const gravar = ["gravacao","grupos"].includes(modoQA);
const grupoHibrido = modoQA === "grupos" && ["hyperframes","raea"].includes(process.env.ESTUDIO_QA_MOTOR_GRUPO);
if (grupoHibrido && !process.env.ESTUDIO_QA_PASTA_MOTORES?.trim()) throw new Error("Informe a pasta de motores do ensaio de grupos.");
// A suíte completa também percorre o seletor em seis combinações de idioma e largura.
const prazoInterface = !modoQA || process.env.CI ? 360000 : 180000;
test(gravar ? "Cinetic na GPU · gravar, retomar, reproduzir e baixar MP4 em dados descartáveis" :
  "abas, acessibilidade, biblioteca e conversa em servidor descartável · " + (modoQA ?? "estúdio"), { timeout: grupoHibrido ? 2700000 : gravar ? 900000 : testarVisao || testarExtras ? 420000 : prazoInterface }, async t => {
  const pasta = pastaTemporaria(t);
  const dist = join(pasta, "dist");
  await build({ configFile: "interface/vite.config.js", logLevel: "error", build: { outDir: dist } });
  const app = express();
  const { porta, url } = await servir(t, app);
  app.use(soDestePc({ porta, aberto: false }));
  const indisponivel = () => { throw new Error("Login desativado em testes"); };
  const extras = testarExtras ? await revisoresExtras(dist) : null;
  const comVinil = modoQA === "gravacao";
  const producao = comVinil || medirCartao || modoQA === "producao";
  if (producao) (await import("./apoio-producao.mjs")).montarTesteDeArte(app);
  const router = criarApiRouter(criarStore(process.cwd()), {
    exemplos: modoQA !== "primeiro-uso",
    recursosProducao: chaves ?? (producao ? {direcao:true, skills:true, motion:true} : grupoHibrido ? {motion:true} : undefined),
    motoresOpcionais: grupoHibrido ? { pasta: resolve(process.env.ESTUDIO_QA_PASTA_MOTORES) } : { pasta: join(pasta, "motores-qa"), plataforma: "win32", arquitetura: "x64",
      rodar: async ({ pasta, id }) => {
        // A primeira tentativa deixa um download parcial. Outra instância o recolhe na segunda.
        const cache = join(pasta, id, ".baixados");
        const parcial = join(cache, "a".repeat(64) + ".parte");
        if (existsSync(parcial)) {
          unlinkSync(parcial);
          return "ocupado";
        }
        mkdirSync(cache, { recursive: true });
        writeFileSync(parcial, "teste");
        return "rede";
      } },
    urlEstudio: url, pastaDados: pasta, dist, iniciarLogin: indisponivel, sairDoPrograma: indisponivel,
    skillsVideo: comVinil || chaves || medirCartao ? criarSkillsVideo({ pasta:join(pasta,"biblioteca"), incluirCinetic:true })
      : bibliotecaTeste(join(pasta,"biblioteca")),
    // Uma instalação limpa só tem os 39 MP4 distribuídos. Nunca leia a biblioteca pessoal de quem roda o teste.
    pastasVideo: { motion: join(process.cwd(), "motion_pacotes", "_vitrine") },
    adaptadores: extras ? extras.adaptadores : testarVisao ? Object.fromEntries([
      ["claude", "opus", "Opus 5.5"], ["codex", "gpt-6.3-astra", "GPT-6.3 Astra"],
      ["gemini", "gemini-4-neon", "Gemini Neon"],
    ].map(([ia, id, nome]) => [ia, {
      ...perfil(nome),
      modelos: async () => [{id, nome, esforcos:["medium"], revisaoVisual:true}],
      revisar: async ({entrada, selecao, antesDeEnviar}) => {
        antesDeEnviar();
        assert.deepEqual(selecao, {ia,modelo:id,esforco:"medium"});
        assert.ok(JSON.parse(entrada).message.content.some(b=>b.type==="image"));
        return JSON.stringify({parecer:"QA 4:5", ajuste:{forma:1,cor:"#e32131"}});
      },
    }])) : {
      codex: perfil("GPT-6.3 Astra"), claude: perfil("Claude de teste"), gemini: perfil("Gemini de teste"),
      ...(producao && { opencode: perfil("Texto QA") })},
    ...(extras && { capturarQuadros: extras.capturar }),
    ...(testarVisao && {capturarQuadros: async opcoes=>{
      const { capturarQuadros } = await import("../server/motores/capturaVisual.js");
      assert.equal(opcoes.video.montagem.formato,"4:5");
      return capturarQuadros({...opcoes,dist});
    }}),
    rodarIa: responder(url), midia: midiaDeTeste(),
  });
  aoEncerrar(t, () => router.fechar());
  app.use("/api", router);
  app.use("/vitrine-motion", express.static("motion_pacotes/_vitrine"));
  montarInterface(app, dist);
  const inicio = await fetch(url);
  assert.equal(inicio.headers.get("cache-control"), "no-store");
  const recursos = [...(await inicio.text()).matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)];
  assert.ok(recursos.length > 0);
  for (const [, caminho] of recursos) {
    const r = await fetch(url + caminho, { method: "HEAD" });
    assert.equal(r.status, 200, caminho);
    assert.match(r.headers.get("cache-control"), /immutable/, caminho);
  }
  const ausente = await fetch(url + "/assets/ausente.js");
  assert.equal(ausente.status, 404);
  assert.equal(ausente.headers.get("cache-control"), "no-store");
  const alternativa = await fetch(url + "/editor");
  assert.equal(alternativa.status, 200);
  assert.equal(alternativa.headers.get("cache-control"), "no-store");
  const filho = spawn(process.env.PYTHON || "python", ["-X", "utf8", "-u", "scripts/qa-interface.py", url],
    { stdio: "inherit", windowsHide: true, signal: t.signal, env: {...process.env, ESTUDIO_QA_EDICAO:modoQA} });
  const [codigo] = await once(filho, "exit");
  assert.equal(codigo, 0, "O teste da interface não terminou corretamente.");
  extras?.conferir();
  if (comVinil) {
    await router.fechar();
    const { conferirReabertura } = await import("./qa-reabrir.mjs");
    const local = await conferirReabertura(t, pasta, {dist, iniciarLogin:indisponivel, sairDoPrograma:indisponivel,
      adaptadores:{}, rodarIa:indisponivel, pastasVideo:{motion:join(process.cwd(), "motion_pacotes", "_vitrine")}});
    const abrir = spawn(process.env.PYTHON || "python", ["-X", "utf8", "-u", "scripts/qa_vinil.py", local],
      {stdio:"inherit", windowsHide:true, signal:t.signal});
    const [saida] = await once(abrir, "exit");
    assert.equal(saida, 0, "Confira os arquivos anteriores após reabrir o estúdio.");
  }
});
