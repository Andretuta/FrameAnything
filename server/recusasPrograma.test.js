import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { Readable } from "node:stream";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { criarAcoes } from "./acoes.js";
import { criarAdsStore } from "./adsStore.js";
import { apiTeste, aoEncerrar, pastaTemporaria } from "./apoioTeste.js";
import { criarPainel } from "../scripts/diagnostico/servidor.mjs";
import { criarRegistro } from "../scripts/diagnostico/registro.mjs";
import { pedidoOrbital } from "./exemploProducaoTeste.js";
import { programaVinil } from "./exemploMotionTeste.js";
import { programaValido, tamanhoPrograma } from "../interface/src/studio/programaVisual.js";
import { exemploCena3d } from "../interface/src/studio/cena3d.js";
import { MOTIVOS_RECUSA_PROGRAMA, montarPrograma } from "./programaCompacto.js";
import { activityLabel } from "../interface/src/i18n/display.js";
import { setLocale } from "../interface/src/i18n/locale.js";

// Constrói uma animação sintética de relógio (<= 96 formas, <= 16 chaves por forma,
// t inteiro crescente a partir de 0) com tamanho exato em bytes UTF-8 para reproduzir FA-02.
function programaRelogioComBytes(alvoBytes) {
  const chavesDe = (n, baseX, baseY, giroFinal) => Array.from({ length: n }, (_, i) => ({
    t: Math.round((1000 * i) / Math.max(1, n - 1)),
    x: baseX,
    y: baseY,
    graus: Math.round((giroFinal * i) / Math.max(1, n - 1)),
    escala: 1,
    alpha: 1,
  }));
  const formas = [
    { tipo: "disco", cor: "#121624", raio: 420, chaves: chavesDe(16, 0, 0, 0) },
    { tipo: "anel", cor: "#E8B95B", raio: 410, espessura: 16, chaves: chavesDe(16, 0, 0, 360) },
    { tipo: "retangulo", cor: "#FFFFFF", largura: 10, altura: 280, chaves: chavesDe(16, 0, -110, 360) },
    { tipo: "retangulo", cor: "#FF5A36", largura: 6, altura: 340, chaves: chavesDe(16, 0, -140, 1800) },
    { tipo: "disco", cor: "#E8B95B", raio: 18, chaves: chavesDe(16, 0, 0, 0) },
  ];
  // Completa marcas do mostrador com chaves válidas até chegar logo abaixo do alvo.
  for (let i = 0; i < 91; i++) {
    const ang = (i * 360) / 91;
    const rad = (ang * Math.PI) / 180;
    const x = Math.round(350 * Math.sin(rad));
    const y = Math.round(-350 * Math.cos(rad));
    formas.push({
      tipo: "retangulo", cor: "#D8DEE9", largura: 8, altura: 28,
      chaves: chavesDe(16, x, y, Math.round(ang)),
    });
    if (tamanhoPrograma({ v: 1, formas }) >= alvoBytes) break;
  }
  const programa = { v: 1, formas };
  // Se passou do alvo, reduz chaves das últimas formas até ficar <= alvoBytes.
  for (let i = formas.length - 1; i >= 0 && tamanhoPrograma(programa) > alvoBytes; i--) {
    while (formas[i].chaves.length > 2 && tamanhoPrograma(programa) > alvoBytes) {
      formas[i].chaves.pop();
    }
    if (tamanhoPrograma(programa) > alvoBytes && formas.length > 5) formas.pop();
  }
  // Ajuste fino de bytes exatos usando coordenadas válidas dentro de [-1000, 1000].
  let falta = alvoBytes - tamanhoPrograma(programa);
  assert.ok(falta >= 0, "alvo pequeno demais para base: falta=" + falta);
  for (const f of formas) {
    for (const k of f.chaves) {
      for (const campo of ["x", "y", "graus"]) {
        if (falta <= 0) break;
        const atualStr = String(k[campo]);
        if (atualStr.includes(".")) continue;
        // Primeiro tenta +1 byte (ex.: 0 -> 10), ou decimais de 2..6 bytes.
        if (falta === 1 && k[campo] >= 0 && k[campo] < 10) {
          k[campo] = 10;
          falta -= 1;
        } else if (falta >= 2) {
          const casas = Math.min(5, falta - 1);
          const frac = Number("0." + "12345".slice(0, casas));
          const candidato = k[campo] >= 0 ? Number((k[campo] + frac).toFixed(casas)) : Number((k[campo] - frac).toFixed(casas));
          const ganho = String(candidato).length - atualStr.length;
          if (ganho > 0 && ganho <= falta) {
            k[campo] = candidato;
            falta -= ganho;
          }
        }
      }
      if (falta <= 0) break;
    }
    if (falta <= 0) break;
  }
  assert.equal(tamanhoPrograma(programa), alvoBytes);
  return programa;
}

function criarAcaoComCena({ composicao, cenas, trilha } = {}) {
  const ads = criarAdsStore();
  const listaCenas = cenas ?? [
    { id: "c1", nome: "Relógio", segundos: 5, fonte: "arte", efeito: "corte", campo: "nenhum", texto: "", dica: "", inicio: 0, zoom: 1, x: 50, y: 50, ajuste: "conter", arquivo: null, segundo: null, ...(composicao ? { composicao } : {}) },
    { id: "c2", nome: "Fechamento", segundos: 3, fonte: "arte", efeito: "corte", campo: "nenhum", texto: "", dica: "", inicio: 0, zoom: 1, x: 50, y: 50, ajuste: "conter", arquivo: null, segundo: null },
  ];
  ads.variations.set("novo", {
    id: "novo",
    montagem: {
      versao: 1, instancia: "00000000-0000-4000-8000-000000000000", receitaId: "livre",
      nome: "Relógio", direcao: "", skills: [], revisao: "", formato: "9:16", fps: 30,
      cenas: listaCenas, ...(trilha ? { trilha } : {}),
    },
  });
  const aplicadas = [];
  const aplicarPrivada = (_, args) => {
    aplicadas.push(structuredClone(args));
    const cena = ads.variations.get("novo").montagem.cenas.find(c => c.id === args.cenaId);
    cena.composicao = structuredClone(args.programa);
    return { ok: true, dados: { cenaId: args.cenaId, formas: args.programa.formas?.length, versao: args.programa.v } };
  };
  const acoes = criarAcoes({ ads });
  return { ads, acoes, aplicadas, executar: (args, motores = { cinetic: "1.0.0", raea: "0.2.0" }) =>
    acoes.executar("programar_cena", args, { aplicarPrivada, motores }) };
}

test("FA-04: relógios de 20665 e 20033 bytes entram inteiros; acima de 98304 recusa com tamanho/limite/ponto; ajuste parcial preserva arte", async () => {
  const v1 = programaRelogioComBytes(20_665);
  const v2 = programaRelogioComBytes(20_033);
  const grande = programaRelogioComBytes(100_665);
  assert.equal(programaValido(v1), true);
  assert.equal(programaValido(v2), true);
  assert.equal(programaValido(grande), false);

  const { ads, executar, aplicadas } = criarAcaoComCena();

  const r1 = await executar({ id: "novo", cenaId: "c1", programa: grande });
  assert.equal(r1.ok, false);
  assert.equal(r1.motivoRecusa, "tamanho_excedido");
  assert.match(r1.erro, /100665 bytes e o limite é 98304/);
  assert.match(r1.erro, /excesso de 2361 bytes/);
  assert.match(r1.erro, /maior peso na forma \d+ com \d+ bytes/);
  assert.match(r1.proximo_passo, /98304 bytes/);
  assert.equal(aplicadas.length, 0);

  for (const [programa, bytes] of [[v1, 20_665], [v2, 20_033]]) {
    const r = await executar({ id: "novo", cenaId: "c1", programa });
    assert.equal(r.ok, true, r.erro);
    assert.equal(r.motivoRecusa, undefined);
    const salvo = ads.variations.get("novo").montagem.cenas[0].composicao;
    assert.equal(salvo.formas.length, programa.formas.length);
    assert.equal(tamanhoPrograma(salvo), bytes);
    assert.deepEqual(salvo, programa);
  }
  assert.equal(aplicadas.length, 2);

  // Nova tentativa acima do teto com arte já salva informa conservação da arte anterior e caminho de edicoes.
  const r4 = await executar({ id: "novo", cenaId: "c1", programa: grande });
  assert.equal(r4.ok, false);
  assert.equal(r4.motivoRecusa, "tamanho_excedido");
  assert.match(r4.erro, /A arte anterior foi mantida; corrija só parte dela com edicoes/);
  assert.match(r4.proximo_passo, /20033 bytes.*foi mantida.*edicoes/s);
  assert.deepEqual(ads.variations.get("novo").montagem.cenas[0].composicao, v2);

  // Ajuste parcial via edicoes altera apenas o ponteiro (forma 4) mantendo todas as outras idênticas.
  const r5 = await executar({ id: "novo", cenaId: "c1", edicoes: [{ formas: [4], cor: "#00D4FF" }] });
  assert.equal(r5.ok, true, r5.erro);
  const depois = ads.variations.get("novo").montagem.cenas[0].composicao;
  assert.equal(depois.formas[3].cor, "#00D4FF");
  assert.deepEqual(depois.formas[0], v2.formas[0]);
  assert.deepEqual(depois.formas[1], v2.formas[1]);
  assert.deepEqual(depois.formas[2], v2.formas[2]);
});

test("diferencia formato_invalido, cena_alvo, ordem_chaves, quantidade_formas_chaves, tamanho_excedido e motor_invalido", async () => {
  const { executar } = criarAcaoComCena({ composicao: programaVinil() });
  const k = (t, extra = {}) => ({ t, x: 0, y: 0, graus: 0, escala: 1, alpha: 1, ...extra });
  const disco = { tipo: "disco", cor: "#112233", raio: 100, chaves: [k(0)] };

  // 1) formato_invalido
  const rTipo = await executar({ id: "novo", cenaId: "c1", programa: { v: 1, formas: [{ ...disco, tipo: "estrela" }] } });
  assert.equal(rTipo.motivoRecusa, "formato_invalido");
  assert.match(rTipo.erro, /Forma 1: tipo de forma inválido/);

  const rCor = await executar({ id: "novo", cenaId: "c1", programa: { v: 1, formas: [{ ...disco, cor: "vermelho" }] } });
  assert.equal(rCor.motivoRecusa, "formato_invalido");
  assert.match(rCor.erro, /Forma 1: cor inválida/);

  const rCampoExtra = await executar({ id: "novo", cenaId: "c1", programa: programaVinil(), segredoExtra: "nao-vazar" });
  assert.equal(rCampoExtra.motivoRecusa, "formato_invalido");
  assert.doesNotMatch(rCampoExtra.erro, /segredoExtra|nao-vazar/);

  const rMedidaErrada = await executar({ id: "novo", cenaId: "c1", formas: [{ tipo: "disco", cor: "#112233", raio: 20, largura: 50 }] });
  assert.equal(rMedidaErrada.motivoRecusa, "formato_invalido");
  assert.match(rMedidaErrada.erro, /disco não usa largura/);

  // 2) cena_alvo
  const rId = await executar({ id: "ad-01", cenaId: "c1", programa: programaVinil() });
  assert.equal(rId.motivoRecusa, "cena_alvo");
  assert.match(rId.erro, /id novo/);

  const rCena = await executar({ id: "novo", cenaId: "c99", programa: programaVinil() });
  assert.equal(rCena.motivoRecusa, "cena_alvo");
  assert.match(rCena.erro, /Cena c99 não encontrada.*c1, c2/);

  const rSemArte = await executar({ id: "novo", cenaId: "c2", edicoes: [{ formas: [1], cor: "#FFFFFF" }] });
  assert.equal(rSemArte.motivoRecusa, "cena_alvo");
  assert.match(rSemArte.erro, /ainda não tem arte programada/);

  const rIndice = await executar({ id: "novo", cenaId: "c1", edicoes: [{ formas: [9], cor: "#FFFFFF" }] });
  assert.equal(rIndice.motivoRecusa, "cena_alvo");
  assert.match(rIndice.erro, /não existe a forma 9; o programa tem 6/);

  const comMidia = criarAcaoComCena({
    cenas: [{ id: "c1", nome: "Clipe", segundos: 5, fonte: "video", efeito: "corte", campo: "nenhum", texto: "", dica: "", inicio: 0, zoom: 1, x: 50, y: 50, ajuste: "cobrir", arquivo: null, segundo: null }],
  });
  const rMidia = await comMidia.executar({ id: "novo", cenaId: "c1", programa: programaVinil() });
  assert.equal(rMidia.motivoRecusa, "cena_alvo");
  assert.match(rMidia.erro, /não aceita arte programada/);

  // 3) ordem_chaves
  const rInicio = await executar({ id: "novo", cenaId: "c1", programa: { v: 1, formas: [{ ...disco, chaves: [k(120)] }] } });
  assert.equal(rInicio.motivoRecusa, "ordem_chaves");
  assert.match(rInicio.erro, /Forma 1, chave 1: a primeira chave precisa ter t 0 \(recebido 120\)/);

  const rOrdem = await executar({ id: "novo", cenaId: "c1", programa: { v: 1, formas: [disco, { ...disco, chaves: [k(0), k(600), k(450)] }] } });
  assert.equal(rOrdem.motivoRecusa, "ordem_chaves");
  assert.match(rOrdem.erro, /Forma 2, chave 3: t \(450\) precisa ser maior que a chave anterior \(600\)/);

  const rCurtoOrdem = await executar({ id: "novo", cenaId: "c1", formas: [{ tipo: "disco", cor: "#000000", raio: 10, chaves: [[0], [500], [500]] }] });
  assert.equal(rCurtoOrdem.motivoRecusa, "ordem_chaves");
  assert.match(rCurtoOrdem.erro, /chave 3 tem t 500 após 500/);

  const rRotIntervalo = await executar({ id: "novo", cenaId: "c1", formas: [{ tipo: "disco", cor: "#000000", raio: 10, rotacao: { graus: [0, 360], t: [700, 300] } }] });
  assert.equal(rRotIntervalo.motivoRecusa, "ordem_chaves");
  assert.match(rRotIntervalo.erro, /intervalo t precisa crescer/);

  // 4) quantidade_formas_chaves (inclusive retangulo com 17 chaves, sem erro confuso de oneOf)
  const rMuitasFormas = await executar({ id: "novo", cenaId: "c1", programa: { v: 1, formas: Array(97).fill(disco) } });
  assert.equal(rMuitasFormas.motivoRecusa, "quantidade_formas_chaves");
  assert.match(rMuitasFormas.erro, /97 formas e o limite é 96 \(excesso de 1\)/);

  const rZeroFormas = await executar({ id: "novo", cenaId: "c1", programa: { v: 1, formas: [] } });
  assert.equal(rZeroFormas.motivoRecusa, "quantidade_formas_chaves");
  assert.match(rZeroFormas.erro, /recebeu 0 formas/);

  const retangulo17 = {
    tipo: "retangulo", cor: "#ABCDEF", largura: 40, altura: 20,
    chaves: Array.from({ length: 17 }, (_, i) => k(i * 50)),
  };
  const rMuitasChaves = await executar({ id: "novo", cenaId: "c1", programa: { v: 1, formas: [disco, retangulo17] } });
  assert.equal(rMuitasChaves.motivoRecusa, "quantidade_formas_chaves");
  assert.match(rMuitasChaves.erro, /Forma 2: recebeu 17 chaves e o limite é 16/);

  const rRepetir97 = await executar({ id: "novo", cenaId: "c1", formas: [
    { tipo: "disco", cor: "#000000", raio: 5 },
    { tipo: "disco", cor: "#000000", raio: 5, repetir: { n: 96 } },
  ] });
  assert.equal(rRepetir97.motivoRecusa, "quantidade_formas_chaves");
  assert.match(rRepetir97.erro, /97 formas e o limite é 96/);

  // 5) tamanho_excedido na montagem total (96 KiB = 98304 bytes)
  const bloco15k = programaRelogioComBytes(15_994);
  const cenasLotadas = Array.from({ length: 7 }, (_, i) => ({
    id: "c" + (i + 1), nome: "Cena " + (i + 1), segundos: 2, fonte: "arte", efeito: "corte",
    campo: "nenhum", texto: "", dica: "", inicio: 0, zoom: 1, x: 50, y: 50, ajuste: "conter",
    arquivo: null, segundo: null, ...(i < 6 ? { composicao: structuredClone(bloco15k) } : {}),
  }));
  const lotada = criarAcaoComCena({ cenas: cenasLotadas });
  const r96k = await lotada.executar({ id: "novo", cenaId: "c7", programa: bloco15k });
  assert.equal(r96k.ok, false);
  assert.equal(r96k.motivoRecusa, "tamanho_excedido");
  assert.match(r96k.erro, /soma 111958 bytes e o limite é 98304 \(96 KiB/);
  assert.match(r96k.proximo_passo, /^As outras cenas já somam 95964 bytes: esta cabe em até 2340 bytes\. Reduza formas ou chaves/);

  // 6) motor_invalido
  const rMotor = await executar({ id: "novo", cenaId: "c1", programa: programaVinil(), motor: "hyperframes", motivo: "Teste." });
  assert.equal(rMotor.motivoRecusa, "motor_invalido");
  assert.match(rMotor.erro, /não está verificado/);
});

test("edição em lote é atômica: falha em uma edição do lote preserva toda a arte anterior", async () => {
  const inicial = programaVinil();
  const { ads, executar } = criarAcaoComCena({ composicao: structuredClone(inicial) });

  // Lote 1: edição 1 válida + edição 2 com índice inexistente -> nenhuma mudança aplicada.
  const r1 = await executar({
    id: "novo", cenaId: "c1",
    edicoes: [
      { formas: [1], cor: "#FF0000" },
      { formas: [99], cor: "#00FF00" },
    ],
  });
  assert.equal(r1.ok, false);
  assert.equal(r1.motivoRecusa, "cena_alvo");
  assert.match(r1.proximo_passo, /A arte anterior desta cena.*foi mantida/);
  assert.deepEqual(ads.variations.get("novo").montagem.cenas[0].composicao, inicial);

  // Lote 2: edição 1 válida + edição 2 com ordem de chaves inválida -> nenhuma mudança aplicada.
  const r2 = await executar({
    id: "novo", cenaId: "c1",
    edicoes: [
      { formas: [1], mover: [20, -10] },
      { formas: [2], chaves: [[0], [500], [400]] },
    ],
  });
  assert.equal(r2.ok, false);
  assert.equal(r2.motivoRecusa, "ordem_chaves");
  assert.match(r2.proximo_passo, /A arte anterior desta cena.*foi mantida.*edicoes/);
  assert.deepEqual(ads.variations.get("novo").montagem.cenas[0].composicao, inicial);

  // Lote 3: remove todas as formas (fica 0) -> recusado atomicamente e arte anterior intacta.
  const r3 = await executar({
    id: "novo", cenaId: "c1",
    edicoes: [{ formas: [1, 2, 3, 4, 5, 6], remover: true }],
  });
  assert.equal(r3.ok, false);
  assert.equal(r3.motivoRecusa, "quantidade_formas_chaves");
  assert.match(r3.erro, /ficou com 0 formas/);
  assert.deepEqual(ads.variations.get("novo").montagem.cenas[0].composicao, inicial);

  // Confirma que montarPrograma direto também não muta o programa original em falha no meio do lote.
  const copia = structuredClone(inicial);
  assert.throws(() => montarPrograma({ edicoes: [{ formas: [1], cor: "#AA0000" }, { formas: [1], largura: 99 }] }, copia));
  assert.deepEqual(copia, inicial);
});

test("fluxo HTTP + MCP + painel de diagnóstico: registra códigos fechados nas recusas do relógio sem vazar segredos", { timeout: 30000 }, async t => {
  const scriptMcp = fileURLToPath(new URL("./mcpEstudio.js", import.meta.url));
  const v100665 = programaRelogioComBytes(100_665);
  const v100033 = programaRelogioComBytes(100_033);
  const v15994 = programaRelogioComBytes(15_994);
  let portaApi, falha;
  let tokenUsado = "";

  const { api, servidor } = await apiTeste(t, {
    pastaDados: pastaTemporaria(t),
    recursosProducao: { direcao: true, motion: true, skills: true },
    rodarIa: async ({ token }) => {
      tokenUsado = token;
      const filho = spawn(process.execPath, [scriptMcp, "http://127.0.0.1:" + portaApi], {
        env: { ...process.env, ESTUDIO_TURNO_TOKEN: token },
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
      });
      const respostas = new Map();
      createInterface({ input: filho.stdout }).on("line", l => {
        try { const msg = JSON.parse(l); if (msg.id != null) respostas.get(msg.id)?.(msg); } catch { /* ignora */ }
      });
      const pedir = (id, method, params = {}) => new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("timeout " + method)), 5000);
        respostas.set(id, msg => { clearTimeout(timer); resolve(msg); });
        filho.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
      });
      const chamar = async (id, name, args) => {
        const r = await pedir(id, "tools/call", { name, arguments: args });
        return { isError: r.result?.isError, corpo: JSON.parse(r.result.content[0].text) };
      };
      try {
        await pedir(1, "initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "fa02", version: "1.0.0" } });
        filho.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

        assert.equal((await chamar(2, "planejar_producao", pedidoOrbital())).corpo.ok, true);

        // 1) 100665 bytes -> tamanho_excedido
        const r1 = await chamar(3, "programar_cena", { id: "novo", cenaId: "c1", programa: v100665 });
        assert.equal(r1.isError, true);
        assert.equal(r1.corpo.motivoRecusa, "tamanho_excedido");
        assert.match(r1.corpo.erro, /100665 bytes e o limite é 98304/);

        // 2) 100033 bytes -> tamanho_excedido
        const r2 = await chamar(4, "programar_cena", { id: "novo", cenaId: "c1", programa: v100033 });
        assert.equal(r2.isError, true);
        assert.equal(r2.corpo.motivoRecusa, "tamanho_excedido");
        assert.match(r2.corpo.erro, /100033 bytes e o limite é 98304/);

        // 3) 15994 bytes -> aceito!
        const r3 = await chamar(5, "programar_cena", { id: "novo", cenaId: "c1", programa: v15994 });
        assert.equal(r3.isError, false);
        assert.equal(r3.corpo.ok, true);

        // 4) Ordem de chaves inválida sobre a arte existente -> ordem_chaves (e preserva 15994 B!)
        const r4 = await chamar(6, "programar_cena", { id: "novo", cenaId: "c1", edicoes: [{ formas: [1], chaves: [[0], [400], [300]] }] });
        assert.equal(r4.isError, true);
        assert.equal(r4.corpo.motivoRecusa, "ordem_chaves");
        assert.match(r4.corpo.proximo_passo, /15994 bytes.*foi mantida/);

        // 5) Cena errada (id ad-01) -> cena_alvo
        const r5 = await chamar(7, "programar_cena", { id: "ad-01", cenaId: "c1", edicoes: [{ formas: [1], cor: "#00FF00" }] });
        assert.equal(r5.isError, true);
        assert.equal(r5.corpo.motivoRecusa, "cena_alvo");

        // 6) Campo proibido com segredo sintético -> formato_invalido sem vazar segredo
        const r6 = await chamar(8, "programar_cena", { id: "novo", cenaId: "c1", programa: v15994, segredo_privado: "sk-SEGREDO-FA02-987654321" });
        assert.equal(r6.isError, true);
        assert.equal(r6.corpo.motivoRecusa, "formato_invalido");
        assert.doesNotMatch(JSON.stringify(r6.corpo), /segredo_privado|sk-SEGREDO-FA02/);

        // 7) Ajuste parcial válido sobre a arte de 15994 B (sem reenviar tudo) -> aceito!
        const r7 = await chamar(9, "programar_cena", { id: "novo", cenaId: "c1", edicoes: [{ formas: [4], cor: "#33EEAA" }] });
        assert.equal(r7.isError, false);
        assert.equal(r7.corpo.ok, true);

        // 8) Valida que rota de diagnóstico recusa motivoRecusa fora da lista fechada (400).
        const badMotivo = await api("chat/diagnostico", {
          evento: "mcp_ferramenta", nome: "programar_cena", idaVoltaMs: 12, ok: false, status: 200,
          motivoRecusa: "texto livre sk-SEGREDO-INJETADO",
        }, "POST", { "X-Estudio-Turno": token });
        assert.equal(badMotivo.status, 400);

        filho.stdin.end();
        await once(filho, "close");
      } catch (e) {
        falha = e;
        throw e;
      } finally {
        if (filho.exitCode === null) filho.kill();
      }
      return { ia: "claude~perfil-privado", modelo: "opus-privado", texto: "RESPOSTA-SECRETA-RELÓGIO" };
    },
  });

  portaApi = servidor.address().port;
  const painel = criarPainel({ portaEstudio: portaApi });
  painel.servidor.listen(0, "127.0.0.1");
  await once(painel.servidor, "listening");
  aoEncerrar(t, painel.fechar);
  const base = "http://127.0.0.1:" + painel.servidor.address().port;

  const medicao = "m-fa0212345678";
  const fluxo = await fetch(base + "/eventos", { signal: AbortSignal.timeout(15_000) });
  const linhas = createInterface({ input: Readable.fromWeb(fluxo.body) });
  let enviado = false, concluido = false;
  for await (const linha of linhas) {
    if (!linha.startsWith("data:")) continue;
    assert.doesNotMatch(linha, /PROMPT-RELOGIO-SECRETO|RESPOSTA-SECRETA|sk-SEGREDO|segredo_privado|#121624|#33EEAA|perfil-privado/);
    const { estado } = JSON.parse(linha.slice(5));
    if (!enviado && estado.canais.chat && estado.canais.video) {
      enviado = true;
      assert.equal((await api("chat", {
        texto: "PROMPT-RELOGIO-SECRETO", producao: true, medicao: { id: medicao, envioEm: Date.now() },
      })).status, 202);
    }
    if (enviado && estado.pedido?.medicao === medicao && estado.pedido.fim != null && estado.pedido.ferramentas.idaVoltaMedicoes >= 8) {
      concluido = true;
      break;
    }
  }
  if (falha) throw falha;
  assert.ok(concluido);

  // Confere que a arte final do rascunho preservou a versão de 15994 B com apenas a cor da forma 4 alterada.
  const conversa = await (await api("chat")).json();
  const prod = await (await api("chat/producao?conversaId=" + encodeURIComponent(conversa.conversaId))).json();
  const arteFinal = prod.entrada.plano.cenas[0].composicao;
  assert.equal(arteFinal.formas.length, v15994.formas.length);
  assert.equal(arteFinal.formas[3].cor, "#33EEAA");
  assert.deepEqual(arteFinal.formas[0], v15994.formas[0]);

  // Confere relatório JSON público do painel: motivos em lista fechada e zero vazamento.
  const textoRelatorio = await (await fetch(base + "/relatorio.json")).text();
  assert.equal(textoRelatorio.includes(tokenUsado), false);
  assert.doesNotMatch(textoRelatorio, /PROMPT-RELOGIO-SECRETO|RESPOSTA-SECRETA|sk-SEGREDO|segredo_privado|#121624|#33EEAA|perfil-privado|100665 bytes|turnoId|producaoId|conversaId/);

  const relatorio = JSON.parse(textoRelatorio);
  const pc = relatorio.pedidoAtual.programarCena;
  assert.equal(pc.chamadas, 7);
  assert.equal(pc.aceitas, 2);
  assert.equal(pc.recusadas, 5);
  assert.deepEqual(pc.porMotivoRecusa, {
    formato_invalido: 1,
    cena_alvo: 1,
    ordem_chaves: 1,
    quantidade_formas_chaves: 0,
    tamanho_excedido: 2,
    motor_invalido: 0,
    permissao_turno: 0,
    desconhecido: 0,
  });

  const chamadasProg = relatorio.pedidoAtual.chamadas.filter(c => c.nome === "programar_cena");
  assert.deepEqual(chamadasProg.map(c => [c.ok, c.motivoRecusa ?? null]), [
    [false, "tamanho_excedido"],
    [false, "tamanho_excedido"],
    [true, null],
    [false, "ordem_chaves"],
    [false, "cena_alvo"],
    [false, "formato_invalido"],
    [true, null],
  ]);
  for (const c of chamadasProg) {
    if (!c.ok) assert.ok(MOTIVOS_RECUSA_PROGRAMA.has(c.motivoRecusa));
  }
  const eventosErro = relatorio.eventos.filter(e => e.tipo === "erro");
  assert.ok(eventosErro.some(e => e.detalhe.includes("Tamanho excedido")));
  assert.ok(eventosErro.some(e => e.detalhe.includes("Ordem de chaves")));
  assert.ok(eventosErro.some(e => e.detalhe.includes("Cena ou alvo")));
  assert.ok(eventosErro.some(e => e.detalhe.includes("Formato inválido")));

  const jsPainel = await (await fetch(base + "/painel.js")).text();
  assert.match(jsPainel, /programar_cena_motivos=/);
  assert.match(jsPainel, /"tamanho_excedido"/);
});

test("privacidade: erros brutos com segredos e motivos fora da lista fechada são sanitizados na ação e no diagnóstico", async () => {
  // 1) Erro bruto com caminho e token vindo de dentro de aplicarPrivada não vaza para a IA.
  const ads = criarAdsStore();
  const acoes = criarAcoes({ ads });
  const rBruto = await acoes.executar("programar_cena", { id: "novo", cenaId: "c1", programa: programaVinil() }, {
    aplicarPrivada: () => { throw new Error("EACCES C:\\Users\\pessoa\\segredo.json token=sk-secret9999999999"); },
  });
  assert.equal(rBruto.ok, false);
  assert.equal(rBruto.motivoRecusa, "desconhecido");
  assert.doesNotMatch(JSON.stringify(rBruto), /C:\\Users|segredo\.json|sk-secret|EACCES/);

  // 2) cena3d acima de 16384 bytes explica tamanho e limite sem vazar geometria no diagnóstico.
  const cena3dGrande = {
    ...exemploCena3d(),
    objetos: Array.from({ length: 48 }, (_, i) => ({
      tipo: "caixa",
      tamanho: [1.123456789, 2.234567891, 3.345678912],
      posicao: [i * 0.123456789, -i * 0.234567891, i * 0.051234567],
      ate: [i * 0.223456789, i * 0.134567891, -i * 0.091234567],
      rotacao: [12.345678, 23.456789, 34.567891],
      giro: [110.123456, 220.234567, 330.345678],
      orbita: [45.123456, 90.234567, 135.345678],
      cor: "#123456",
      metal: 0.512345,
      rugosidade: 0.412345,
      brilho: 1.212345,
      opacidade: 0.812345,
    })),
  };
  assert.ok(tamanhoPrograma({ v: 2, cena3d: cena3dGrande, escolha: { motor: "raea", versao: "0.2.0", motivo: "3D." } }) > 16_384);
  const { executar } = criarAcaoComCena();
  const r3d = await executar({ id: "novo", cenaId: "c1", cena3d: cena3dGrande, motor: "raea", motivo: "Cena 3D densa." });
  assert.equal(r3d.ok, false);
  assert.equal(r3d.motivoRecusa, "tamanho_excedido");
  assert.match(r3d.erro, /A cena 3D tem \d+ bytes e o limite é 16384/);
  assert.match(r3d.proximo_passo, /^Reduza a cena 3D para até 16384 bytes/);

  // 3) registro.mjs ignora texto livre em motivoRecusa e erro bruto, convertendo tudo para lista fechada.
  let t = 5_000_000;
  const reg = criarRegistro(() => t);
  const medicaoHex = "m-deadbeef0001";
  reg.chat({ tipo: "turno", fase: "inicio", id: "t-privado", desde: new Date(t).toISOString(), medicao: { id: medicaoHex, envioEm: t } });
  t += 10;
  reg.chat({
    tipo: "atividade", turnoId: "t-privado", id: "a1", nome: "programar_cena", fase: "fim",
    ok: false, erro: "C:\\Users\\privado\\chave.pem sk-LEAK-RAW-ERROR",
    argumentoBytes: 20_665, formatoArgumento: "completo",
    motivoRecusa: "motivo-livre-sk-LEAK-MOTIVO",
  });
  reg.chat({
    tipo: "diagnostico", evento: "rejeicao", id: "d-deadbeef0001", medicao: medicaoHex,
    nome: "programar_cena", argumentoBytes: 20_033, formatoArgumento: "compacto",
    motivoRecusa: "injetado-privado-C:\\Users",
  });
  const rel = reg.relatorio();
  const json = JSON.stringify(rel);
  assert.doesNotMatch(json, /sk-LEAK|chave\.pem|C:\\Users|motivo-livre|injetado-privado/);
  assert.equal(rel.pedidoAtual.programarCena.porMotivoRecusa.desconhecido, 2);
  assert.equal(rel.pedidoAtual.programarCena.ultimoMotivoRecusa, "desconhecido");
});

test("fluxo HTTP com modo somente leitura registra permissao_turno no diagnóstico sem alterar estado", { timeout: 15000 }, async t => {
  let portaApi, falha;
  const { api, servidor } = await apiTeste(t, {
    pastaDados: pastaTemporaria(t),
    recursosProducao: { direcao: true, motion: true, skills: true },
    rodarIa: async ({ token }) => {
      try {
        const res = await fetch("http://127.0.0.1:" + portaApi + "/api/studio/acoes/programar_cena", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Estudio-Turno": token },
          body: JSON.stringify({ id: "novo", cenaId: "c1", programa: programaVinil() }),
        });
        assert.equal(res.status, 403);
      } catch (e) { falha = e; throw e; }
      return { ia: "claude", texto: "Somente leitura." };
    },
  });
  portaApi = servidor.address().port;
  const painel = criarPainel({ portaEstudio: portaApi });
  painel.servidor.listen(0, "127.0.0.1");
  await once(painel.servidor, "listening");
  aoEncerrar(t, painel.fechar);
  const base = "http://127.0.0.1:" + painel.servidor.address().port;

  const medicao = "m-fa0200000009";
  const fluxo = await fetch(base + "/eventos", { signal: AbortSignal.timeout(10_000) });
  const linhas = createInterface({ input: Readable.fromWeb(fluxo.body) });
  let enviado = false, ok = false;
  for await (const linha of linhas) {
    if (!linha.startsWith("data:")) continue;
    const { estado } = JSON.parse(linha.slice(5));
    if (!enviado && estado.canais.chat && estado.canais.video) {
      enviado = true;
      assert.equal((await api("chat", { texto: "Pergunta", modo: "Ask", medicao: { id: medicao, envioEm: Date.now() } })).status, 202);
    }
    if (enviado && estado.pedido?.medicao === medicao && estado.pedido.fim != null) { ok = true; break; }
  }
  if (falha) throw falha;
  assert.ok(ok);
  const relatorio = await (await fetch(base + "/relatorio.json")).json();
  assert.equal(relatorio.pedidoAtual.programarCena.porMotivoRecusa.permissao_turno, 1);
  assert.equal(relatorio.pedidoAtual.programarCena.ultimoMotivoRecusa, "permissao_turno");
});

test("display.js traduz avisos de recusa do programa para inglês preservando português", t => {
  t.after(() => setLocale("en"));
  setLocale("en");
  assert.equal(
    activityLabel("O programa expandido tem 20665 bytes e o limite é 16384 (excesso de 4281 bytes; 26 formas, 412 chaves; maior peso na forma 2 com 840 bytes e 16 chaves). A arte anterior foi mantida; corrija só parte dela com edicoes ou reduza formas e chaves."),
    "Expanded artwork is 20665 bytes (limit 16,384; 4281 bytes over; 26 shapes, 412 keyframes; heaviest is shape 2 with 840 bytes and 16 keyframes). Previous artwork was kept; adjust part of it with edicoes or reduce shapes and keyframes.",
  );
  assert.equal(
    activityLabel("Forma 2, chave 3: t (450) precisa ser maior que a chave anterior (600)."),
    "Shape 2, keyframe 3 · t (450) must be greater than the previous keyframe (600).",
  );
  assert.equal(
    activityLabel("Forma 1, chave 1: a primeira chave precisa ter t 0 (recebido 120)."),
    "Shape 1, keyframe 1 · the first keyframe must have t 0 (received 120).",
  );
  assert.equal(
    activityLabel("Cena c99 não encontrada no rascunho. Cenas de arte disponíveis: c1, c2."),
    "Scene c99 was not found in the draft. Available artwork scenes: c1, c2.",
  );
  assert.equal(
    activityLabel("O programa tem 33 formas e o limite é 32 (excesso de 1). Reduza a quantidade de formas."),
    "Artwork has 33 shapes (limit 32; 1 over). Reduce the number of shapes.",
  );
  // As mensagens novas, com os tetos atuais.
  assert.equal(
    activityLabel("O programa expandido tem 100665 bytes e o limite é 98304 (excesso de 2361 bytes; 96 formas, 1536 chaves; maior peso na forma 2 com 1040 bytes e 16 chaves). Reduza formas ou chaves."),
    "Expanded artwork is 100665 bytes (limit 98,304; 2361 bytes over; 96 shapes, 1536 keyframes; heaviest is shape 2 with 1040 bytes and 16 keyframes). Reduce shapes or keyframes.",
  );
  assert.equal(
    activityLabel("O programa tem 97 formas e o limite é 96 (excesso de 1). Reduza a quantidade de formas."),
    "Artwork has 97 shapes (limit 96; 1 over). Reduce the number of shapes.",
  );
  assert.equal(
    activityLabel("Forma 1: repetir.n precisa ser inteiro de 2 a 96."),
    "Shape 1 · repetir.n must be an integer from 2 to 96.",
  );
  setLocale("pt-BR");
  assert.equal(
    activityLabel("Forma 2, chave 3: t (450) precisa ser maior que a chave anterior (600)."),
    "Forma 2, chave 3: t (450) precisa ser maior que a chave anterior (600).",
  );
});
