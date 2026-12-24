import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  artesElegiveis,
  avaliarMotorCena,
  bloqueiosMotoresFicha,
  gravarLocal,
  identificarMotor,
  montarPedidoGravacao,
  motorArteDaAtividade,
  motoresCenaParaFicha,
  motoresTrabalho,
  motorOpcionalPronto,
  reduzirFila,
  resumoMotoresTrabalho,
  temArtesElegiveis,
  voltarAoCinetic,
} from "../interface/src/studio/gravacao.js";
import { activityLabel } from "../interface/src/i18n/display.js";
import { setLocale, tr } from "../interface/src/i18n/locale.js";

const estadoParcial = {
  compativel: true,
  ocupado: false,
  motores: [
    { id: "hyperframes", nome: "HyperFrames", versao: "0.10.58", instalada: "0.10.58", pronto: true },
    { id: "raea", nome: "RAEA", versao: "0.2.0", instalada: "0.2.0", pronto: false },
  ],
};

const estadoAmbosProntos = {
  compativel: true,
  ocupado: false,
  motores: [
    { id: "hyperframes", nome: "HyperFrames", versao: "0.10.58", instalada: "0.10.58", pronto: true },
    { id: "raea", nome: "RAEA", versao: "0.2.0", instalada: "0.2.0", pronto: true },
  ],
};

test("artesElegiveis filtra cenas vetoriais válidas, ordena por cena e oculta quando ausente", () => {
  assert.deepEqual(artesElegiveis({ id: "v1" }), []);
  assert.deepEqual(artesElegiveis({ id: "v1", artes: [] }), []);
  assert.deepEqual(artesElegiveis({ id: "v1", artes: [{ cena: 0, quadros: 30 }, { cena: -2 }, { cena: 1.5 }] }), []);
  assert.deepEqual(
    artesElegiveis({
      id: "v2",
      artes: [{ cena: 3, quadros: 90 }, { cena: 1, quadros: 150 }, { cena: 3, quadros: 60 }],
    }),
    [{ cena: 1, quadros: 150 }, { cena: 3, quadros: 90 }],
  );
  assert.equal(temArtesElegiveis([{ id: "v1" }, { id: "v2", artes: [] }]), false);
  assert.equal(temArtesElegiveis([{ id: "v1" }, { id: "v2", artes: [{ cena: 1, quadros: 150 }] }]), true);
});

test("somente motores verificados e prontos (pronto === true) entram nos overrides da ficha", () => {
  assert.equal(motorOpcionalPronto(estadoParcial, "hyperframes"), true);
  assert.equal(motorOpcionalPronto(estadoParcial, "raea"), false);
  assert.equal(motorOpcionalPronto({ compativel: false, motores: [] }, "hyperframes"), false);

  const ficha = Object.freeze({
    id: "v-arte",
    revisaoEdicao: "a".repeat(24),
    artes: Object.freeze([{ cena: 1, quadros: 150 }, { cena: 2, quadros: 120 }]),
  });

  // RAEA está instalada mas não verificada (pronto: false) — deve ser ignorada.
  assert.deepEqual(
    motoresCenaParaFicha(ficha, { 1: "hyperframes", 2: "raea", 3: "hyperframes" }, estadoParcial),
    [{ cena: 1, motor: "hyperframes" }],
  );

  // Cinetic (padrão) nunca é enviada como override.
  assert.deepEqual(
    motoresCenaParaFicha(ficha, { 1: "cinetic", 2: "raea" }, estadoAmbosProntos),
    [{ cena: 2, motor: "raea" }],
  );
  assert.deepEqual(
    motoresCenaParaFicha(ficha, { 1: "cinetic", 2: "cinetic" }, estadoAmbosProntos),
    [],
  );
});

test("montarPedidoGravacao envia apenas overrides da própria ficha e preserva request antigo sem escolhas", () => {
  const fichaA = { id: "video-a", revisaoEdicao: "1".repeat(24), artes: [{ cena: 1, quadros: 150 }, { cena: 2, quadros: 90 }] };
  const fichaB = { id: "video-b", revisaoEdicao: "2".repeat(24), artes: [{ cena: 1, quadros: 120 }] };
  const fichaSemArte = { id: "video-c", revisaoEdicao: "3".repeat(24) };

  const base = {
    formatos: ["9:16"],
    semSom: false,
    telaConferida: false,
    protecao: { modo: "numeros", todas: false },
    disco: "local",
  };

  // Sem escolhas: formato idêntico ao antigo (sem motoresCena nem motoresPorFicha).
  const legado = montarPedidoGravacao(fichaA, base, "00000000-0000-4000-8000-000000000001");
  assert.equal("motoresCena" in legado, false);
  assert.equal("motoresPorFicha" in legado, false);
  assert.deepEqual(legado, {
    ...base,
    id: fichaA.id,
    revisaoEdicao: fichaA.revisaoEdicao,
    pedidoId: "00000000-0000-4000-8000-000000000001",
  });

  // Lote com overrides apenas na ficha A.
  const configLote = {
    ...base,
    motoresPorFicha: {
      "video-a": [{ cena: 2, motor: "raea" }, { cena: 1, motor: "hyperframes" }],
      "video-b": [{ cena: 1, motor: "cinetic" }],
    },
  };
  const pedidoA = montarPedidoGravacao(fichaA, configLote, "00000000-0000-4000-8000-000000000002");
  assert.equal("motoresPorFicha" in pedidoA, false);
  assert.deepEqual(pedidoA.motoresCena, [
    { cena: 1, motor: "hyperframes" },
    { cena: 2, motor: "raea" },
  ]);

  const pedidoB = montarPedidoGravacao(fichaB, configLote, "00000000-0000-4000-8000-000000000003");
  assert.equal("motoresPorFicha" in pedidoB, false);
  assert.equal("motoresCena" in pedidoB, false);

  const pedidoC = montarPedidoGravacao(fichaSemArte, configLote, "00000000-0000-4000-8000-000000000004");
  assert.equal("motoresPorFicha" in pedidoC, false);
  assert.equal("motoresCena" in pedidoC, false);
});

test("gravarLocal envia POST /api/studio/gravacoes com motoresCena só quando há overrides", async t => {
  const enviados = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    enviados.push({ url, body: JSON.parse(init.body) });
    return Response.json({ trabalhoId: "job-1", pendentes: [], etapa: "na_fila" });
  });

  const fichaComArte = {
    id: "v1",
    revisaoEdicao: "a".repeat(24),
    arquivos: [],
    artes: [{ cena: 1, quadros: 150 }, { cena: 2, quadros: 90 }],
  };
  const fichaSemArte = {
    id: "v2",
    revisaoEdicao: "b".repeat(24),
    arquivos: [],
  };
  const controle = new AbortController();

  await gravarLocal(
    fichaComArte,
    { formatos: ["9:16"], semSom: true, disco: "local", motoresPorFicha: { v1: [{ cena: 1, motor: "hyperframes" }] } },
    () => {},
    controle.signal,
  );
  await gravarLocal(
    fichaSemArte,
    { formatos: ["9:16"], semSom: true, disco: "local", motoresPorFicha: { v1: [{ cena: 1, motor: "hyperframes" }] } },
    () => {},
    controle.signal,
  );

  assert.equal(enviados.length, 2);
  assert.equal(enviados[0].url, "/api/studio/gravacoes");
  assert.deepEqual(enviados[0].body.motoresCena, [{ cena: 1, motor: "hyperframes" }]);
  assert.equal("motoresPorFicha" in enviados[0].body, false);
  assert.equal("motoresCena" in enviados[1].body, false);
  assert.equal("motoresPorFicha" in enviados[1].body, false);
});

test("motoresTrabalho, identificarMotor e reduzirFila preservam identificação real após recarregar", () => {
  const trabalho = {
    trabalhoId: "job-99",
    nome: "Vídeo vetorial",
    code: "AD-01",
    etapa: "concluido",
    motoresCena: [
      { cena: 2, motor: "raea", versao: "v0.2.0" },
      { cena: 1, motor: "hyperframes", versao: "0.10.58" },
      { cena: 3, motor: "hyperframes", versao: "0.10.58" },
    ],
  };

  assert.deepEqual(motoresTrabalho(trabalho), [
    { cena: 1, motor: "hyperframes", versao: "0.10.58" },
    { cena: 2, motor: "raea", versao: "v0.2.0" },
    { cena: 3, motor: "hyperframes", versao: "0.10.58" },
  ]);
  assert.equal(identificarMotor({ motor: "hyperframes", versao: "0.10.58" }), "HyperFrames v0.10.58");
  assert.equal(identificarMotor({ motor: "raea", versao: "v0.2.0" }), "RAEA v0.2.0");
  assert.equal(identificarMotor({ motor: "raea" }), "RAEA");
  assert.deepEqual(resumoMotoresTrabalho(trabalho), ["HyperFrames v0.10.58", "RAEA v0.2.0"]);

  const recarregado = reduzirFila({ revisao: 0, trabalhos: [] }, { revisao: 4, trabalhos: [trabalho] });
  assert.deepEqual(recarregado.trabalhos[0].motoresCena, trabalho.motoresCena);

  const atualizado = reduzirFila(recarregado, {
    revisao: 5,
    trabalho: { ...trabalho, etapa: "concluido", progresso: 100 },
  });
  assert.deepEqual(atualizado.trabalhos[0].motoresCena, trabalho.motoresCena);
});

test("artesElegiveis preserva escolha da IA (motivo puro) e tridimensional, mantendo legado intacto", () => {
  const ficha = {
    id: "v-ia",
    artes: [
      {
        cena: 2,
        quadros: 120,
        tridimensional: true,
        escolha: { motor: "raea", versao: "0.2.0", motivo: "Câmera orbital 3D com luz lateral" },
      },
      {
        cena: 1,
        quadros: 90,
        escolha: { motor: "hyperframes", versao: "0.10.58", motivo: "Tipografia cinética com grade precisa" },
      },
      {
        cena: 3,
        quadros: 60,
        escolha: { motor: "desconhecido", versao: "1.0.0", motivo: "Ignorar" },
      },
    ],
  };

  assert.deepEqual(artesElegiveis(ficha), [
    {
      cena: 1,
      quadros: 90,
      escolha: { motor: "hyperframes", versao: "0.10.58", motivo: "Tipografia cinética com grade precisa" },
    },
    {
      cena: 2,
      quadros: 120,
      tridimensional: true,
      escolha: { motor: "raea", versao: "0.2.0", motivo: "Câmera orbital 3D com luz lateral" },
    },
    { cena: 3, quadros: 60 },
  ]);
});

test("avaliarMotorCena e bloqueiosMotoresFicha bloqueiam ausente, não verificado e versão diferente, salvo override 2D manual", () => {
  const arte2D = {
    cena: 1,
    quadros: 120,
    escolha: { motor: "hyperframes", versao: "0.10.58", motivo: "Grade tipográfica limpa" },
  };
  const arte3D = {
    cena: 2,
    quadros: 150,
    tridimensional: true,
    escolha: { motor: "raea", versao: "0.2.0", motivo: "Iluminação e materiais 3D" },
  };
  const arteLegado = { cena: 3, quadros: 90 };
  const ficha = { id: "v-mix", revisaoEdicao: "9".repeat(24), artes: [arte2D, arte3D, arteLegado] };

  // Versões prontas e compatíveis: pré-seleciona escolha da IA sem bloqueios.
  assert.equal(avaliarMotorCena(arte2D, undefined, estadoAmbosProntos).motor, "hyperframes");
  assert.equal(avaliarMotorCena(arte2D, undefined, estadoAmbosProntos).bloqueio, null);
  assert.equal(avaliarMotorCena(arte3D, undefined, estadoAmbosProntos).motor, "raea");
  assert.equal(avaliarMotorCena(arte3D, undefined, estadoAmbosProntos).bloqueio, null);
  assert.deepEqual(bloqueiosMotoresFicha(ficha, {}, estadoAmbosProntos), []);

  // Motor ausente bloqueia 2D e 3D.
  const estadoAusente = {
    compativel: true,
    motores: [{ id: "hyperframes", nome: "HyperFrames", versao: "0.10.58", instalada: "", pronto: false }],
  };
  assert.equal(avaliarMotorCena(arte2D, undefined, estadoAusente).bloqueio, "ausente");
  assert.equal(avaliarMotorCena(arte3D, undefined, estadoAusente).bloqueio, "ausente");

  // Motor instalado mas não verificado bloqueia.
  assert.equal(avaliarMotorCena(arte3D, undefined, estadoParcial).bloqueio, "nao_verificado");

  // Versão diferente bloqueia mesmo com pronto: true, inclusive se usuário tentar selecionar o mesmo motor.
  const estadoVersaoDiferente = {
    compativel: true,
    motores: [
      { id: "hyperframes", nome: "HyperFrames", versao: "0.10.59", instalada: "0.10.59", pronto: true },
      { id: "raea", nome: "RAEA", versao: "0.3.0", instalada: "0.3.0", pronto: true },
    ],
  };
  const status2DDif = avaliarMotorCena(arte2D, undefined, estadoVersaoDiferente);
  assert.equal(status2DDif.bloqueio, "versao_diferente");
  assert.equal(status2DDif.versaoEsperada, "0.10.58");
  assert.equal(status2DDif.versaoInstalada, "0.10.59");
  assert.equal(avaliarMotorCena(arte2D, "hyperframes", estadoVersaoDiferente).bloqueio, "versao_diferente");

  // Escolha manual 2D de outro motor (Cinetic ou RAEA pronto) libera a cena 2D.
  const overrideCinetic = avaliarMotorCena(arte2D, "cinetic", estadoVersaoDiferente);
  assert.equal(overrideCinetic.motor, "cinetic");
  assert.equal(overrideCinetic.manualAtivo, true);
  assert.equal(overrideCinetic.bloqueio, null);

  const overrideRaea = avaliarMotorCena(arte2D, "raea", estadoVersaoDiferente);
  assert.equal(overrideRaea.motor, "raea");
  assert.equal(overrideRaea.manualAtivo, true);
  assert.equal(overrideRaea.bloqueio, null);

  // Cena 3D é travada em RAEA: tentativa manual de Cinetic ou HyperFrames é ignorada e bloqueio permanece.
  const tentativa3DCinetic = avaliarMotorCena(arte3D, "cinetic", estadoVersaoDiferente);
  assert.equal(tentativa3DCinetic.motor, "raea");
  assert.equal(tentativa3DCinetic.manualAtivo, false);
  assert.equal(tentativa3DCinetic.bloqueio, "versao_diferente");

  const tentativa3DHF = avaliarMotorCena(arte3D, "hyperframes", estadoAmbosProntos);
  assert.equal(tentativa3DHF.motor, "raea");
  assert.equal(tentativa3DHF.manualAtivo, false);

  // Legado sem escolha nunca bloqueia mesmo quando a consulta de motores falha ou o PC é incompatível.
  assert.equal(avaliarMotorCena(arteLegado, undefined, { compativel: false, motores: [] }, { erro: true }).bloqueio, null);
  assert.equal(avaliarMotorCena(arte2D, undefined, { compativel: false, motores: [] }, { erro: true }).bloqueio, "indisponivel");
  assert.equal(avaliarMotorCena(arte2D, undefined, null, { carregando: true }).bloqueio, "carregando");
});

test("motoresCenaParaFicha, montarPedidoGravacao e voltarAoCinetic respeitam omissão da IA, override Cinetic explícito e trava 3D", () => {
  const ficha = {
    id: "v-decisao",
    revisaoEdicao: "f".repeat(24),
    artes: [
      { cena: 1, quadros: 90, escolha: { motor: "hyperframes", versao: "0.10.58", motivo: "Texto vetorial" } },
      { cena: 2, quadros: 120, escolha: { motor: "cinetic", versao: "1.0.0", motivo: "Movimento simples" } },
      { cena: 3, quadros: 150, tridimensional: true, escolha: { motor: "raea", versao: "0.2.0", motivo: "Cena 3D" } },
      { cena: 4, quadros: 60 },
    ],
  };

  // Sem override: servidor aplica escolha da IA (motoresCena omitido).
  const semOverride = montarPedidoGravacao(ficha, { formatos: ["9:16"] }, "00000000-0000-4000-8000-000000000010");
  assert.equal("motoresCena" in semOverride, false);

  // Escolher o mesmo motor da IA também omite a cena da requisição.
  assert.deepEqual(
    motoresCenaParaFicha(ficha, { 1: "hyperframes", 2: "cinetic", 3: "raea", 4: "cinetic" }, estadoAmbosProntos),
    [],
  );

  // Override manual para Cinetic sobre IA externa envia { cena, motor: "cinetic" } somente nessa cena; 3D é ignorada.
  const pedidoCinetic = montarPedidoGravacao(
    ficha,
    { formatos: ["9:16"], motoresPorFicha: { "v-decisao": { 1: "cinetic", 2: "cinetic", 3: "cinetic", 4: "cinetic" } } },
    "00000000-0000-4000-8000-000000000011",
  );
  assert.deepEqual(pedidoCinetic.motoresCena, [{ cena: 1, motor: "cinetic" }]);

  // Botão explícito "Voltar ao Cinetic" muda todas as cenas 2D para Cinetic e nunca afeta 3D.
  const aposVoltarCinetic = voltarAoCinetic([ficha], { "v-decisao": { 2: "raea", 4: "hyperframes" } });
  assert.deepEqual(aposVoltarCinetic, { "v-decisao": { 1: "cinetic" } });
  assert.deepEqual(motoresCenaParaFicha(ficha, aposVoltarCinetic["v-decisao"], estadoAmbosProntos), [
    { cena: 1, motor: "cinetic" },
  ]);
  assert.equal(avaliarMotorCena(artesElegiveis(ficha)[2], aposVoltarCinetic["v-decisao"][3], estadoAmbosProntos).motor, "raea");
});

test("motorArteDaAtividade valida programar_cena bem-sucedida, preserva motivo puro e ignora falhas", () => {
  const valida = {
    nome: "programar_cena",
    ok: true,
    motorArte: {
      motor: "raea",
      versao: "0.2.0",
      motivo: "Usa luz volumétrica e câmera orbital em 3D",
      cenaId: "c2",
    },
  };
  assert.deepEqual(motorArteDaAtividade(valida, false), {
    motor: "raea",
    versao: "0.2.0",
    motivo: "Usa luz volumétrica e câmera orbital em 3D",
    cenaId: "c2",
  });

  // Aceita cenaId numérico inteiro positivo.
  assert.deepEqual(
    motorArteDaAtividade({ ...valida, motorArte: { ...valida.motorArte, cenaId: 1 } }, false),
    { motor: "raea", versao: "0.2.0", motivo: "Usa luz volumétrica e câmera orbital em 3D", cenaId: "1" },
  );

  // Ignora atividades com falha, outro nome ou payload inválido.
  assert.equal(motorArteDaAtividade(valida, "Erro na cena"), null);
  assert.equal(motorArteDaAtividade({ ...valida, ok: false }, false), null);
  assert.equal(motorArteDaAtividade({ ...valida, nome: "editar_cena" }, false), null);
  assert.equal(motorArteDaAtividade({ ...valida, motorArte: { ...valida.motorArte, motor: "outro" } }, false), null);
  assert.equal(motorArteDaAtividade({ ...valida, motorArte: { ...valida.motorArte, motivo: "   " } }, false), null);
  assert.equal(motorArteDaAtividade({ ...valida, motorArte: { ...valida.motorArte, cenaId: "" } }, false), null);
  assert.equal(motorArteDaAtividade({ nome: "programar_cena", ok: true }, false), null);
});

test("textos bilíngues, TrilhaConversa e descrição atualizada de Configurações → Motores (2D e 3D)", t => {
  t.after(() => setLocale("en"));
  const raiz = resolve(import.meta.dirname, "../interface/src");
  const motoresSrc = readFileSync(resolve(raiz, "telas/estudio/MotoresOpcionais.jsx"), "utf8");
  const gravacoesSrc = readFileSync(resolve(raiz, "telas/estudio/Gravacoes.jsx"), "utf8");
  const trilhaSrc = readFileSync(resolve(raiz, "telas/estudio/TrilhaConversa.jsx"), "utf8");

  assert.doesNotMatch(motoresSrc, /Video exports still use Cinetic/);
  assert.doesNotMatch(motoresSrc, /experimental engines for vector art scenes/);
  assert.match(motoresSrc, /camera, lighting and materials/);
  assert.match(motoresSrc, /2D art scenes and 3D rendering/);
  // Após voltar à versão antiga, m.anterior pode ser a própria versão atual: não duplicar Voltar e Atualizar.
  assert.match(motoresSrc, /m\.anterior\s*&&\s*m\.anterior\s*!==\s*m\.versao/);
  // Com a versão atual corrompida, o reparo precisa aparecer na tela.
  assert.match(motoresSrc, /m\.falha === "integridade"/);

  assert.match(gravacoesSrc, /\/api\/studio\/motores\/opcionais/);
  assert.match(gravacoesSrc, /#\/configuracoes\/motores/);
  assert.match(gravacoesSrc, /st-grv-motores-usados/);
  assert.match(gravacoesSrc, /st-grv-lista-motores/);
  assert.match(gravacoesSrc, /st-grv-motor-escolha/);
  assert.match(gravacoesSrc, /st-grv-motor-travado/);
  assert.match(gravacoesSrc, /st-grv-motores-bloqueio/);
  assert.match(gravacoesSrc, /data-acao="voltar-cinetic"/);
  assert.match(gravacoesSrc, /data-acao="voltar-ia"/);
  assert.match(gravacoesSrc, /data-acao="abrir-configuracoes"/);
  assert.match(gravacoesSrc, /className="st-grv-motor-motivo">\{a\.escolha\.motivo\}/);

  assert.match(trilhaSrc, /motorArteDaAtividade/);
  assert.match(trilhaSrc, /st-trilha-motor/);
  assert.match(trilhaSrc, /className="st-trilha-motor-motivo">\{m\.motivo\}/);

  setLocale("en");
  assert.equal(tr("Settings → Engines"), "Settings → Engines");
  assert.equal(tr("Cinetic (default)"), "Cinetic (default)");
  assert.equal(tr("Scene {0}", 1), "Scene 1");
  assert.equal(tr("Restore AI choice"), "Restore AI choice");
  assert.equal(tr("3D only"), "3D only");
  assert.equal(tr("Settings"), "Settings");
  assert.equal(activityLabel("Cena c1 · 3 formas · HyperFrames"), "Scene c1 · 3 shapes · HyperFrames");
  assert.equal(activityLabel("Cena c2 · 2 objetos 3D · RAEA"), "Scene c2 · 2 3D objects · RAEA");
  assert.equal(activityLabel("Cena c2 · 3D · RAEA"), "Scene c2 · 3D · RAEA");

  setLocale("pt-BR");
  assert.equal(tr("Settings → Engines"), "Configurações → Motores");
  assert.equal(tr("Cinetic (default)"), "Cinetic (padrão)");
  assert.equal(tr("Scene {0}", 1), "Cena 1");
  assert.equal(tr("Restore AI choice"), "Voltar à escolha da IA");
  assert.equal(tr("3D only"), "Somente 3D");
  assert.equal(tr("Settings"), "Configurações");
  assert.equal(
    tr("Renders 2D scenes and 3D scenes with camera, lighting and materials. Verification checks graphics support with a 320 × 180 test frame."),
    "Renderiza cenas 2D e cenas 3D com câmera, luz e materiais. A verificação testa o suporte gráfico com um quadro de 320 × 180.",
  );
});
