import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { apiTeste, pastaTemporaria } from "../apoioTeste.js";
import { programarCena } from "../montagem.js";
import { exemploCena3d } from "../../interface/src/studio/cena3d.js";
import { programaVinil } from "../exemploMotionTeste.js";
import { novaCena } from "../../interface/src/studio/revisao.js";
import { ID_EXEMPLO } from "../../interface/src/studio/exemploCinetic.js";

const catalogo = JSON.parse(readFileSync(new URL("./opcionais.json", import.meta.url), "utf8"));
const VERSOES = {
  hyperframes: catalogo.hyperframes.versao,
  raea: catalogo.raea.versao,
};

function motorFalso(aoExecutar = async () => {}) {
  const chamadas = [];
  return {
    chamadas,
    instalado: () => true,
    diagnosticar: async () => ({ protecao: true, rustRGB: true, rustRegioes: false }),
    async executar(op) {
      const registro = {
        formatos: structuredClone(op.formatos),
        temMotoresCena: Object.hasOwn(op, "motoresCena"),
        motoresCena: structuredClone(op.motoresCena),
      };
      chamadas.push(registro);
      await aoExecutar(op, registro);
      throw new Error("Mock encerrado apos registrar argumentos");
    },
  };
}

function gravarInstalacaoLocal(pastaMotores, id, versao = VERSOES[id]) {
  mkdirSync(join(pastaMotores, id, versao), { recursive: true });
  writeFileSync(join(pastaMotores, id, "ativa.json"), JSON.stringify({ versao }));
}

function cenaArte(id, segundos = 5, desenho = "onda") {
  return novaCena({ id, fonte: "arte", desenho, segundos, texto: "Cena " + id });
}

async function montar(t, opcoes = {}) {
  const pastaDados = opcoes.pastaDados ?? pastaTemporaria(t);
  const pastaMotores = opcoes.pastaMotores ?? pastaTemporaria(t);
  const motorCinetic = opcoes.motorCinetic ?? motorFalso();
  const execucoesOpcionais = [];
  const rodarPadrao = async ({ id, acao, pasta, publicar }) => {
    execucoesOpcionais.push({ id, acao });
    if (acao === "instalar") {
      publicar("baixando", 50);
      gravarInstalacaoLocal(pasta, id, VERSOES[id]);
    }
    return null;
  };
  const { api, url, router } = await apiTeste(t, {
    pastaDados,
    recursosProducao: { motion: true },
    motorCinetic,
    motoresOpcionais: {
      pasta: pastaMotores,
      plataforma: "win32",
      arquitetura: "x64",
      rodar: rodarPadrao,
      ...opcoes.motoresOpcionais,
    },
  });
  const mesmaOrigem = { Origin: url, "Sec-Fetch-Site": "same-origin" };

  async function ler(caminho, ...resto) {
    const r = await api(caminho, ...resto);
    assert.ok(r.ok, caminho + " · " + r.status);
    return r.json();
  }
  const ficha = (id = ID_EXEMPLO) => ler("gravacoes/ficha/" + id);
  async function pedido(id = ID_EXEMPLO, extras = {}) {
    const f = await ficha(id);
    return { id, revisaoEdicao: f.revisaoEdicao, pedidoId: randomUUID(), formatos: [f.formato], ...extras };
  }
  async function salvarMontagem(cenas, { programadas = [], ...extras } = {}) {
    const { id, versao, plano } = await ler("chat/montagens/novo");
    let candidato = { ...plano, cenas, ...extras };
    for (const cenaId of programadas) {
      candidato = programarCena(candidato, cenaId, programaVinil());
    }
    return ler("chat/montagens", {
      aprovar: false,
      edicao: { id, versao, nome: "Montagem motores", plano: candidato },
    });
  }
  const postOpcional = (dados, headers = {}) =>
    api("motores/opcionais", dados, "POST", { ...mesmaOrigem, ...headers });

  async function aguardarOpcionalLivre() {
    for (let i = 0; i < 150; i++) {
      const estado = await ler("motores/opcionais");
      if (!estado.ocupado) return estado;
      await esperar(10);
    }
    assert.fail("Preparo do motor opcional não encerrou a tempo");
  }
  async function verificarMotor(id, acao = "verificar") {
    if (acao === "verificar") gravarInstalacaoLocal(pastaMotores, id, VERSOES[id]);
    const res = await postOpcional({ id, acao, confirmar: true });
    assert.equal(res.status, 202, "POST motores/opcionais " + id + " " + acao);
    const estado = await aguardarOpcionalLivre();
    const info = estado.motores.find(m => m.id === id);
    assert.equal(info?.pronto, true, "Motor " + id + " deveria estar pronto");
    assert.equal(info?.instalada, VERSOES[id]);
    return info;
  }
  async function aguardarTermino(trabalhoId) {
    for (let i = 0; i < 250; i++) {
      const d = await ler("gravacoes/" + trabalhoId);
      if (d.terminou) return d;
      await esperar(10);
    }
    assert.fail("Trabalho não terminou: " + trabalhoId);
  }

  return {
    api, url, router, pastaDados, pastaMotores, motorCinetic, execucoesOpcionais,
    ler, ficha, pedido, salvarMontagem, postOpcional, aguardarOpcionalLivre, verificarMotor, aguardarTermino,
  };
}

test("ficha retorna artes 1-based apenas para cenas de arte programadas em c.composicao", async t => {
  const s = await montar(t);

  const unica = await s.salvarMontagem([cenaArte("c1", 5)], { programadas: ["c1"] });
  const fichaUnica = await s.ficha(unica.id);
  assert.deepEqual(fichaUnica.artes, [{ cena: 1, inicio: 0, quadros: 150 }]);

  const mista = await s.salvarMontagem(
    [cenaArte("c1", 2), cenaArte("c2", 5), cenaArte("c3", 1.5, "circulo"), cenaArte("c4", 3)],
    { programadas: ["c2", "c4"] },
  );
  const fichaMista = await s.ficha(mista.id);
  assert.deepEqual(fichaMista.artes, [
    { cena: 2, inicio: 60, quadros: 150 },
    { cena: 4, inicio: 255, quadros: 90 },
  ]);

  const altaTaxa = await s.salvarMontagem([cenaArte("c1", 4)], { programadas: ["c1"], fps: 60 });
  const fichaAlta = await s.ficha(altaTaxa.id);
  assert.deepEqual(fichaAlta.artes, [{ cena: 1, inicio: 0, quadros: 240 }]);

  const semComposicao = await s.salvarMontagem([cenaArte("c1", 3), cenaArte("c2", 2, "circulo")]);
  assert.deepEqual((await s.ficha(semComposicao.id)).artes ?? [], []);
  assert.deepEqual((await s.ficha(ID_EXEMPLO)).artes ?? [], []);
});

test("POST /gravacoes rejeita motoresCena com tipo inválido, campo extra ou ausente, duplicata, motor desconhecido ou mais de 30 itens com 400", async t => {
  const s = await montar(t);
  await s.verificarMotor("hyperframes");
  await s.verificarMotor("raea");
  const v = await s.salvarMontagem([cenaArte("c1", 5), cenaArte("c2", 3)], { programadas: ["c1", "c2"] });

  const invalidos = [
    null,
    "",
    "hyperframes",
    123,
    true,
    false,
    { cena: 1, motor: "hyperframes" },
    [],
    [null],
    ["hyperframes"],
    [1],
    [[]],
    [{}],
    [{ cena: 1 }],
    [{ motor: "hyperframes" }],
    [{ cena: 1, motor: "hyperframes", versao: VERSOES.hyperframes }],
    [{ cena: 1, motor: "hyperframes", versao: "9.9.9" }],
    [{ cena: 1, motor: "hyperframes", extra: true }],
    [{ cena: 1, motor: "hyperframes", pasta: "/tmp" }],
    [{ cena: 0, motor: "hyperframes" }],
    [{ cena: -1, motor: "hyperframes" }],
    [{ cena: 1.5, motor: "hyperframes" }],
    [{ cena: "1", motor: "hyperframes" }],
    [{ cena: null, motor: "hyperframes" }],
    [{ cena: 1, motor: "cinetic" }],
    [{ cena: 1, motor: "desconhecido" }],
    [{ cena: 1, motor: "" }],
    [{ cena: 1, motor: "HYPERFRAMES" }],
    [{ cena: 1, motor: "__proto__" }],
    [{ cena: 1, motor: "constructor" }],
    [{ cena: 1, motor: ["raea"] }],
    [{ cena: 1, motor: "hyperframes" }, { cena: 1, motor: "hyperframes" }],
    [{ cena: 1, motor: "hyperframes" }, { cena: 1, motor: "raea" }],
    Array.from({ length: 31 }, (_, i) => ({ cena: i + 1, motor: "hyperframes" })),
  ];

  for (const motoresCena of invalidos) {
    const res = await s.api("gravacoes", await s.pedido(v.id, { motoresCena }));
    assert.equal(res.status, 400, "Esperava 400 para: " + JSON.stringify(motoresCena));
  }
  assert.deepEqual((await s.ler("gravacoes")).trabalhos, []);
  assert.equal(s.motorCinetic.chamadas.length, 0);
});

test("POST /gravacoes retorna 422 para cena não programada ou número de cena inexistente", async t => {
  const s = await montar(t);
  await s.verificarMotor("hyperframes");
  await s.verificarMotor("raea");

  const mista = await s.salvarMontagem([cenaArte("c1", 2), cenaArte("c2", 5)], { programadas: ["c2"] });
  for (const motoresCena of [
    [{ cena: 1, motor: "hyperframes" }],
    [{ cena: 3, motor: "hyperframes" }],
    [{ cena: 2, motor: "hyperframes" }, { cena: 1, motor: "raea" }],
    [{ cena: 2, motor: "hyperframes" }, { cena: 5, motor: "raea" }],
  ]) {
    const res = await s.api("gravacoes", await s.pedido(mista.id, { motoresCena }));
    assert.equal(res.status, 422, "Esperava 422 para: " + JSON.stringify(motoresCena));
  }

  const resExemplo = await s.api("gravacoes", await s.pedido(ID_EXEMPLO, {
    motoresCena: [{ cena: 1, motor: "hyperframes" }],
  }));
  assert.equal(resExemplo.status, 422);

  const midia = await s.salvarMontagem([
    novaCena({ id: "c1", fonte: "video", arquivo: { id: randomUUID(), tipo: "imagem", nome: "foto.jpg" } }),
  ]);
  const resMidia = await s.api("gravacoes", await s.pedido(midia.id, {
    motoresCena: [{ cena: 1, motor: "hyperframes" }],
  }));
  assert.equal(resMidia.status, 422);

  assert.deepEqual((await s.ler("gravacoes")).trabalhos, []);
  assert.equal(s.motorCinetic.chamadas.length, 0);
});

test("POST /gravacoes retorna 409 quando o motor está ausente, não verificado ou sem validação de mesma origem", async t => {
  const s = await montar(t);
  const v = await s.salvarMontagem([cenaArte("c1", 5), cenaArte("c2", 3)], { programadas: ["c1", "c2"] });

  assert.equal((await s.api("gravacoes", await s.pedido(v.id, {
    motoresCena: [{ cena: 1, motor: "hyperframes" }],
  }))).status, 409);
  assert.equal((await s.api("gravacoes", await s.pedido(v.id, {
    motoresCena: [{ cena: 2, motor: "raea" }],
  }))).status, 409);

  // Arquivos presentes em disco sem verificação via POST /motores/opcionais não liberam gravação.
  gravarInstalacaoLocal(s.pastaMotores, "hyperframes", VERSOES.hyperframes);
  assert.equal((await s.api("gravacoes", await s.pedido(v.id, {
    motoresCena: [{ cena: 1, motor: "hyperframes" }],
  }))).status, 409);

  // Verificação com origem externa ou sem cabeçalhos de mesma origem é recusada e mantém 409.
  assert.equal((await s.api("motores/opcionais", { id: "hyperframes", acao: "verificar", confirmar: true })).status, 403);
  assert.equal((await s.postOpcional(
    { id: "hyperframes", acao: "verificar", confirmar: true },
    { Origin: "https://fora.invalid" },
  )).status, 403);
  assert.equal((await s.api("gravacoes", await s.pedido(v.id, {
    motoresCena: [{ cena: 1, motor: "hyperframes" }],
  }))).status, 409);

  // Apenas um dos dois motores verificado ainda barra o pedido conjunto.
  await s.verificarMotor("hyperframes", "verificar");
  assert.equal((await s.api("gravacoes", await s.pedido(v.id, {
    motoresCena: [{ cena: 1, motor: "hyperframes" }, { cena: 2, motor: "raea" }],
  }))).status, 409);

  // Verificação que falha no auxiliar não libera gravação.
  const falhaAux = await montar(t, { motoresOpcionais: { rodar: async () => "diagnostico" } });
  const vFalha = await falhaAux.salvarMontagem([cenaArte("c1", 5)], { programadas: ["c1"] });
  gravarInstalacaoLocal(falhaAux.pastaMotores, "hyperframes", VERSOES.hyperframes);
  assert.equal((await falhaAux.postOpcional({ id: "hyperframes", acao: "verificar", confirmar: true })).status, 202);
  const estadoFalha = await falhaAux.aguardarOpcionalLivre();
  assert.equal(estadoFalha.motores.find(m => m.id === "hyperframes").pronto, false);
  assert.equal((await falhaAux.api("gravacoes", await falhaAux.pedido(vFalha.id, {
    motoresCena: [{ cena: 1, motor: "hyperframes" }],
  }))).status, 409);

  // Ambiente incompatível (arm64) também não fica pronto.
  const arm = await montar(t, { motoresOpcionais: { arquitetura: "arm64" } });
  const vArm = await arm.salvarMontagem([cenaArte("c1", 5)], { programadas: ["c1"] });
  gravarInstalacaoLocal(arm.pastaMotores, "hyperframes", VERSOES.hyperframes);
  assert.equal((await arm.postOpcional({ id: "hyperframes", acao: "verificar", confirmar: true })).status, 422);
  assert.equal((await arm.api("gravacoes", await arm.pedido(vArm.id, {
    motoresCena: [{ cena: 1, motor: "hyperframes" }],
  }))).status, 409);

  assert.deepEqual((await s.ler("gravacoes")).trabalhos, []);
  assert.equal(s.motorCinetic.chamadas.length, 0);
});

test("motores verificados por mesma origem retornam 202 com versão só do servidor, persistem na lista/reinício e chegam como lista pública ao motorCinetic", async t => {
  const executado = Promise.withResolvers();
  const motor = motorFalso((_op, registro) => { executado.resolve(registro); });
  const s = await montar(t, { motorCinetic: motor });

  const v = await s.salvarMontagem(
    [cenaArte("c1", 2), cenaArte("c2", 5), cenaArte("c3", 1, "circulo"), cenaArte("c4", 3)],
    { programadas: ["c2", "c4"] },
  );
  await s.verificarMotor("hyperframes", "verificar");
  await s.verificarMotor("raea", "instalar");

  const esperado = [
    { cena: 2, motor: "hyperframes", versao: VERSOES.hyperframes },
    { cena: 4, motor: "raea", versao: VERSOES.raea },
  ];
  const res = await s.api("gravacoes", await s.pedido(v.id, {
    motoresCena: [{ cena: 2, motor: "hyperframes" }, { cena: 4, motor: "raea" }],
  }));
  assert.equal(res.status, 202);
  const trabalho = await res.json();
  assert.deepEqual(trabalho.motoresCena, esperado);
  for (const item of trabalho.motoresCena) {
    assert.deepEqual(Object.keys(item).sort(), ["cena", "motor", "versao"]);
  }
  assert.ok(!JSON.stringify(trabalho).includes(s.pastaMotores));

  const lista = await s.ler("gravacoes");
  const naLista = lista.trabalhos.find(x => x.trabalhoId === trabalho.trabalhoId);
  assert.deepEqual(naLista?.motoresCena, esperado);
  assert.deepEqual((await s.ler("gravacoes/" + trabalho.trabalhoId)).motoresCena, esperado);

  const registro = await executado.promise;
  assert.deepEqual(registro.motoresCena, esperado);
  for (const item of registro.motoresCena) {
    assert.deepEqual(Object.keys(item).sort(), ["cena", "motor", "versao"]);
  }
  assert.ok(!JSON.stringify(registro.motoresCena).includes(s.pastaMotores));

  const fim = await s.aguardarTermino(trabalho.trabalhoId);
  assert.equal(fim.etapa, "falhou");
  assert.deepEqual(fim.motoresCena, esperado);

  // Persistência do campo motoresCena após reinicialização do servidor.
  await s.router.fechar();
  const reiniciado = await montar(t, { pastaDados: s.pastaDados, pastaMotores: s.pastaMotores });
  const listaApos = await reiniciado.ler("gravacoes");
  const restaurado = listaApos.trabalhos.find(x => x.trabalhoId === trabalho.trabalhoId);
  assert.deepEqual(restaurado?.motoresCena, esperado);
  assert.deepEqual((await reiniciado.ler("gravacoes/" + trabalho.trabalhoId)).motoresCena, esperado);
});

test("aceita até 30 cenas programadas em motoresCena", async t => {
  const executado = Promise.withResolvers();
  const motor = motorFalso((_op, registro) => { executado.resolve(registro); });
  const s = await montar(t, { motorCinetic: motor });
  await s.verificarMotor("hyperframes");
  await s.verificarMotor("raea");

  const cenas = Array.from({ length: 30 }, (_, i) => cenaArte("c" + (i + 1), 1));
  const programadas = cenas.map(c => c.id);
  const v = await s.salvarMontagem(cenas, { programadas });

  const f = await s.ficha(v.id);
  assert.equal(f.artes.length, 30);
  assert.deepEqual(f.artes[0], { cena: 1, inicio: 0, quadros: 30 });
  assert.deepEqual(f.artes[29], { cena: 30, inicio: 870, quadros: 30 });

  const entrada = Array.from({ length: 30 }, (_, i) => ({
    cena: i + 1,
    motor: i % 2 === 0 ? "hyperframes" : "raea",
  }));
  const esperado = entrada.map(item => ({ ...item, versao: VERSOES[item.motor] }));

  const res = await s.api("gravacoes", await s.pedido(v.id, { motoresCena: entrada }));
  assert.equal(res.status, 202);
  const trabalho = await res.json();
  assert.deepEqual(trabalho.motoresCena, esperado);

  const registro = await executado.promise;
  assert.deepEqual(registro.motoresCena, esperado);
  await s.aguardarTermino(trabalho.trabalhoId);
});

test("padrão sem motoresCena mantém o contrato atual mesmo sem motores opcionais instalados", async t => {
  const sinais = [Promise.withResolvers(), Promise.withResolvers()];
  let n = 0;
  const motor = motorFalso((_op, registro) => { sinais[n++]?.resolve(registro); });
  const s = await montar(t, { motorCinetic: motor });

  const v = await s.salvarMontagem([cenaArte("c1", 5)], { programadas: ["c1"] });
  const resArte = await s.api("gravacoes", await s.pedido(v.id));
  assert.equal(resArte.status, 202);
  const jArte = await resArte.json();
  assert.equal(jArte.motoresCena, undefined);
  const chamadaArte = await sinais[0].promise;
  assert.ok(!chamadaArte.motoresCena?.length);
  await s.aguardarTermino(jArte.trabalhoId);

  const resPadrao = await s.api("gravacoes", await s.pedido(ID_EXEMPLO));
  assert.equal(resPadrao.status, 202);
  const jPadrao = await resPadrao.json();
  assert.equal(jPadrao.motoresCena, undefined);
  const chamadaPadrao = await sinais[1].promise;
  assert.ok(!chamadaPadrao.motoresCena?.length);
  await s.aguardarTermino(jPadrao.trabalhoId);
});

test("mesmo pedidoId é idempotente com os mesmos motores e dá 409 ao trocar motor, cena ou omitir motoresCena", async t => {
  const s = await montar(t);
  await s.verificarMotor("hyperframes");
  await s.verificarMotor("raea");

  const v = await s.salvarMontagem([cenaArte("c1", 5), cenaArte("c2", 3)], { programadas: ["c1", "c2"] });
  const base = await s.pedido(v.id, { motoresCena: [{ cena: 1, motor: "hyperframes" }] });

  const res1 = await s.api("gravacoes", base);
  assert.equal(res1.status, 202);
  const j1 = await res1.json();

  const resRepetido = await s.api("gravacoes", base);
  assert.equal(resRepetido.status, 202);
  const jRepetido = await resRepetido.json();
  assert.equal(jRepetido.trabalhoId, j1.trabalhoId);
  assert.deepEqual(jRepetido.motoresCena, j1.motoresCena);

  assert.equal((await s.api("gravacoes", { ...base, motoresCena: [{ cena: 1, motor: "raea" }] })).status, 409);
  assert.equal((await s.api("gravacoes", { ...base, motoresCena: [{ cena: 2, motor: "hyperframes" }] })).status, 409);
  assert.equal((await s.api("gravacoes", {
    ...base,
    motoresCena: [{ cena: 1, motor: "hyperframes" }, { cena: 2, motor: "raea" }],
  })).status, 409);
  const { motoresCena: _omitido, ...semMotores } = base;
  assert.equal((await s.api("gravacoes", semMotores)).status, 409);

  await s.aguardarTermino(j1.trabalhoId);

  const pedidoPadrao = await s.pedido(v.id);
  const res2 = await s.api("gravacoes", pedidoPadrao);
  assert.equal(res2.status, 202);
  const j2 = await res2.json();
  assert.equal((await s.api("gravacoes", {
    ...pedidoPadrao,
    motoresCena: [{ cena: 1, motor: "hyperframes" }],
  })).status, 409);

  await s.aguardarTermino(j2.trabalhoId);
  assert.equal(s.motorCinetic.chamadas.length, 2);
});

test("alteração posterior de disponibilidade impede fallback silencioso na fila e recusa novos pedidos com 409", async t => {
  const primeiroIniciou = Promise.withResolvers();
  const liberarPrimeiro = Promise.withResolvers();
  t.after(() => liberarPrimeiro.resolve());

  const motor = motorFalso(async op => {
    if (op.formatos[0] === "4:5") {
      primeiroIniciou.resolve();
      await liberarPrimeiro.promise;
    }
  });
  const s = await montar(t, { motorCinetic: motor });
  await s.verificarMotor("hyperframes", "verificar");
  const v = await s.salvarMontagem([cenaArte("c1", 5)], { programadas: ["c1"] });

  // Ocupa a fila com um trabalho independente para enfileirar o segundo pedido.
  const res1 = await s.api("gravacoes", await s.pedido(ID_EXEMPLO, { formatos: ["4:5"] }));
  assert.equal(res1.status, 202);
  const j1 = await res1.json();
  await primeiroIniciou.promise;

  let j2;
  try {
    const res2 = await s.api("gravacoes", await s.pedido(v.id, {
      formatos: ["9:16"],
      motoresCena: [{ cena: 1, motor: "hyperframes" }],
    }));
    assert.equal(res2.status, 202);
    j2 = await res2.json();
    assert.equal(j2.etapa, "na_fila");

    // Invalida ativa.json antes de o trabalho enfileirado começar a executar.
    writeFileSync(join(s.pastaMotores, "hyperframes", "ativa.json"), JSON.stringify({ versao: "0.0.1" }));
    const estadoDepois = await s.ler("motores/opcionais");
    assert.equal(estadoDepois.motores.find(m => m.id === "hyperframes").pronto, false);
  } finally {
    liberarPrimeiro.resolve();
  }

  await s.aguardarTermino(j1.trabalhoId);
  const fim2 = await s.aguardarTermino(j2.trabalhoId);
  assert.equal(fim2.etapa, "falhou");
  assert.ok(typeof fim2.erro === "string" && fim2.erro.length > 0);
  // Apenas o primeiro trabalho pode ter alcançado motorCinetic.executar; nenhum fallback silencioso.
  assert.equal(motor.chamadas.length, 1);
  assert.deepEqual(motor.chamadas[0].formatos, ["4:5"]);

  // Novo pedido com ativa.json alterada é recusado com 409.
  assert.equal((await s.api("gravacoes", await s.pedido(v.id, {
    motoresCena: [{ cena: 1, motor: "hyperframes" }],
  }))).status, 409);

  // Revalida e depois remove a pasta da versão instalada: também perde disponibilidade e dá 409.
  await s.verificarMotor("hyperframes", "verificar");
  rmSync(join(s.pastaMotores, "hyperframes", VERSOES.hyperframes), { recursive: true, force: true });
  const estadoSemPasta = await s.ler("motores/opcionais");
  assert.equal(estadoSemPasta.motores.find(m => m.id === "hyperframes").pronto, false);
  assert.equal((await s.api("gravacoes", await s.pedido(v.id, {
    motoresCena: [{ cena: 1, motor: "hyperframes" }],
  }))).status, 409);
  assert.equal(motor.chamadas.length, 1);
});

function arteEscolhida(id, motor, versao = VERSOES[motor]) {
  const { desenho, traco, ...base } = cenaArte(id);
  const arte = motor === "raea" ? {v:2, cena3d:exemploCena3d()} : programaVinil();
  return { ...base, composicao:{...arte, escolha:{motor,versao,motivo:"Motivo editorial da cena " + id}} };
}

test("escolha da IA sobrevive à reabertura, exige o motor 3D e admite troca só na exportação 2D", async t => {
  const anterior = await montar(t);
  const cenas = [arteEscolhida("c1","hyperframes"), arteEscolhida("c2","raea")];
  const {id} = await anterior.salvarMontagem(cenas);
  await anterior.router.fechar();
  const s = await montar(t,{pastaDados:anterior.pastaDados});
  const original = await s.ler("chat/montagens/"+id);
  assert.deepEqual(original.plano.cenas.map(c=>c.composicao),cenas.map(c=>c.composicao));
  const f = await s.ficha(id);
  assert.equal(f.artes[1].tridimensional,true);
  assert.deepEqual(f.artes.map(a=>a.escolha),cenas.map(c=>c.composicao.escolha));
  const enviar = async motoresCena => s.api("gravacoes",await s.pedido(id,{motoresCena}));
  assert.equal((await enviar()).status,409);
  await s.verificarMotor("raea");
  assert.equal((await enviar()).status,409);
  const manual = await enviar([{cena:1,motor:"cinetic"}]);
  assert.equal(manual.status,202);
  await s.aguardarTermino((await manual.json()).trabalhoId);
  const tres = {cena:2,motor:"raea",versao:VERSOES.raea};
  assert.deepEqual(s.motorCinetic.chamadas[0].motoresCena,[tres]);
  await s.verificarMotor("hyperframes");
  for (const motor of ["cinetic","hyperframes"]) assert.equal((await enviar([{cena:2,motor}])).status,422);
  const padrao=await enviar();
  assert.equal(padrao.status,202);
  await s.aguardarTermino((await padrao.json()).trabalhoId);
  assert.deepEqual(s.motorCinetic.chamadas[1].motoresCena,[{cena:1,motor:"hyperframes",versao:VERSOES.hyperframes},tres]);
  assert.deepEqual((await s.ler("chat/montagens/"+id)).plano,original.plano);
});

test("a versão atual jamais substitui a versão que a IA escolheu sem autorização", async t => {
  const s = await montar(t);
  await s.verificarMotor("raea");
  const {id} = await s.salvarMontagem([arteEscolhida("c1","raea","0.1.1")]);
  for (const extras of [{},{motoresCena:[{cena:1,motor:"raea"}]}]) {
    assert.equal((await s.api("gravacoes",await s.pedido(id,extras))).status,409);
  }
  assert.equal(s.motorCinetic.chamadas.length,0);
});

test("quadro real usa a fila e o motor da cena, pode ser cancelado e não deixa nada no projeto", async t => {
  const motorCinetic = motorFalso();
  const quadros = [], pastas = [];
  let soltar, aoComecar = () => {};
  motorCinetic.quadro = async op => {
    quadros.push({ quadro:op.quadro, formato:op.formato, motoresCena:op.motoresCena });
    pastas.push(op.pasta);
    aoComecar();
    await new Promise((ok, falhar) => {
      soltar = ok;
      op.sinal.addEventListener("abort", () => falhar(Object.assign(Error(), { codigo:"CANCELADO" })), { once:true });
    });
    return Buffer.from([0xff, 0xd8, 0xff]);
  };
  const comecar = () => new Promise(ok => { aoComecar = ok; });
  // Sobra de um estúdio que caiu no meio de um quadro.
  const pastaDados = pastaTemporaria(t), sobra = join(pastaDados, "gravacoes", "teste-antigo");
  mkdirSync(sobra, { recursive: true });
  const s = await montar(t, { motorCinetic, pastaDados });
  const comum = cenaArte("c1", 2);
  const { id } = await s.salvarMontagem([comum, arteEscolhida("c2", "raea"), arteEscolhida("c3", "hyperframes")]);
  const antes = await s.ler("chat/montagens/" + id);
  const f = await s.ficha(id);
  const pedir = (quadro, extras = {}, sinal) => fetch(s.url + "/api/studio/gravacoes/quadro", {
    method:"POST", signal:sinal, headers:{ "Content-Type":"application/json", Origin:s.url },
    body:JSON.stringify({ id, revisaoEdicao:f.revisaoEdicao, formato:f.formato, quadro, ...extras }) });

  // Motor ausente recusa só o quadro. O projeto continua abrindo igual.
  assert.equal((await pedir(f.artes[0].inicio)).status, 409);
  await s.verificarMotor("raea");
  for (const [quadro, status] of [[0, 422], [1e6, 422], [-1, 400], [1.5, 400], ["2", 400]])
    assert.equal((await pedir(quadro)).status, status, "quadro " + quadro);
  assert.equal(quadros.length, 0);

  // A outra cena pede um motor que falta, mas não impede ver esta.
  let ocupado = comecar();
  const bom = pedir(f.artes[0].inicio + 3);
  await ocupado;
  assert.equal((await pedir(f.artes[0].inicio)).status, 409);
  // Uma gravação pedida agora espera a vez: nunca duas tarefas na placa.
  const gravacao = await (await s.api("gravacoes", await s.pedido(id, { motoresCena:[{ cena:3, motor:"cinetic" }] }))).json();
  assert.equal((await s.ler("gravacoes/" + gravacao.trabalhoId)).etapa, "na_fila");
  assert.equal(motorCinetic.chamadas.length, 0);
  soltar();
  const resposta = await bom;
  assert.equal(resposta.status, 200);
  assert.match(resposta.headers.get("content-type"), /^image\/jpeg/);
  assert.equal((await resposta.arrayBuffer()).byteLength, 3);
  assert.deepEqual(quadros, [{ quadro:f.artes[0].inicio + 3, formato:f.formato,
    motoresCena:[{ cena:2, motor:"raea", versao:VERSOES.raea }] }]);
  await s.aguardarTermino(gravacao.trabalhoId);
  assert.equal(motorCinetic.chamadas.length, 1);

  // Fechar a chamada encerra o motor e libera a vez.
  ocupado = comecar();
  const controle = new AbortController();
  const desistido = pedir(f.artes[0].inicio, {}, controle.signal);
  await ocupado;
  controle.abort();
  await assert.rejects(desistido, { name:"AbortError" });
  // O próximo pedido espera o motor cancelado sair. Só há recusa se o aviso de desistência ainda não chegou.
  ocupado = comecar();
  let outro;
  for (let i = 0; i < 100 && quadros.length < 3; i++) {
    outro = pedir(f.artes[1].inicio, { motoresCena:[{ cena:3, motor:"cinetic" }] });
    await Promise.race([ocupado, outro]);
  }
  soltar();
  assert.equal((await outro).status, 200);
  assert.equal(quadros[2].motoresCena, undefined);

  for (const pasta of [...pastas, sobra]) assert.throws(() => readdirSync(pasta), { code:"ENOENT" });
  assert.deepEqual(await s.ler("chat/montagens/" + id), antes);
  assert.equal((await s.ler("gravacoes")).trabalhos.length, 1);
});
