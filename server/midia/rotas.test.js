import test from "node:test";
import assert from "node:assert/strict";
import { midiaDeTeste } from "../../scripts/apoio-midia.mjs";
import { apiTeste } from "../apoioTeste.js";
import { criarAcoes } from "../acoes.js";
import { ambienteDaCli } from "../ia/ambiente.js";

const local = { "X-Estudio-Midia": "1" };

test("conectar, trocar e remover a chave pela interface mantém a anterior se a troca falhar", async t => {
  const { api, url } = await apiTeste(t, { midia: midiaDeTeste() });
  const caminho = "midia/elevenlabs/conectar";
  const rota = (p, corpo = {}) => api("midia/elevenlabs/" + p, corpo, "POST", local);
  const conta = async () => (await (await api("midia")).json()).elevenlabs;
  const errada = { chave: "exemplo-invalido-para-teste" };
  const valida = { chave: "  segunda-chave-de-teste  " };
  assert.equal((await api(caminho, valida)).status, 403);
  assert.equal((await api(caminho, valida, "POST", { ...local, Origin: "https://example.org" })).status, 403);
  assert.equal((await rota("conectar", { ...valida, url: "https://example.org" })).status, 400);
  assert.equal((await rota("conectar", { chave: [valida.chave] })).status, 400);
  const ruim = await rota("conectar", errada);
  assert.equal(ruim.status, 401);
  assert.doesNotMatch(await ruim.text(), /exemplo-invalido/);
  assert.equal((await rota("conferir")).status, 200);
  const previa = await (await rota("preparar", { voz: "voz-iris", modelo: "modelo-local", texto: "Texto" })).json();
  const troca = await rota("conectar", valida);
  assert.equal(troca.status, 200);
  assert.equal(troca.headers.get("cache-control"), "no-store");
  assert.deepEqual(await troca.json(), { configurado: true, fonte: "windows", verificado: true });
  assert.equal((await rota("narrar", { id: previa.id, confirmar: true })).status, 409);
  await rota("desconectar");
  assert.equal((await conta()).configurado, false);
  assert.equal((await rota("conectar", errada)).status, 401);
  assert.equal((await conta()).configurado, false);
  assert.equal((await rota("conectar", valida)).status, 200);
  assert.equal((await rota("conferir")).status, 200);
  assert.equal((await conta()).verificado, true);
  const rede = await apiTeste(t, { aberto: true });
  for (const prefixo of ["ads", "studio"]) {
    const r = await fetch(url + "/api/" + prefixo + "/" + caminho, { method: "POST",
      headers: { ...local, "Content-Type": "application/json" }, body: '{"chave":"exemplo-invalido"' });
    assert.equal(r.status, 400);
    assert.doesNotMatch(await r.text(), /exemplo-invalido/);
    const negada = await fetch(rede.url + "/api/" + prefixo + "/" + caminho, { method: "POST",
      headers: { ...local, "Content-Type": "application/json" }, body: JSON.stringify(valida) });
    assert.equal(negada.status, 403);
  }
});

test("o modo de rede bloqueia estado, catálogo, amostra e escrita nos dois prefixos", async t => {
  const { api, url } = await apiTeste(t, { aberto: true, midia: midiaDeTeste() });
  for (const rota of ["midia", "midia/elevenlabs/amostra/voz-iris", "midia/higgsfield/gerar"]) {
    assert.equal((await api(rota, rota.endsWith("gerar") ? {} : undefined, undefined, local)).status, 403);
    assert.equal((await fetch(url + "/api/ads/" + rota)).status, 403);
  }
});

test("mídia local exige cabeçalho e JSON, rejeita origens externas e protege o conteúdo", async t => {
  const { api } = await apiTeste(t, { midia: midiaDeTeste() });
  const r = await api("midia");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  const estado = await r.json();
  assert.equal(estado.elevenlabs.configurado, true);
  assert.equal(estado.higgsfield.configurado, true);
  assert.doesNotMatch(JSON.stringify(estado), /exemplo-chave|token-de-teste/);
  const caminho = "midia/elevenlabs/conferir";
  assert.equal((await api(caminho, {})).status, 403);
  assert.equal((await api(caminho, {}, "POST", { ...local, "Content-Type": "text/plain" })).status, 403);
  assert.equal((await api(caminho, {}, "POST", { ...local, "Sec-Fetch-Site": "cross-site" })).status, 403);
  const catalogo = await (await api(caminho, {}, "POST", local)).json();
  assert.equal(catalogo.vozes.length, 2);
  assert.doesNotMatch(JSON.stringify(catalogo), /storage\.googleapis|exemplo-chave/);
  const previa = await api("midia/elevenlabs/amostra/voz-iris");
  assert.equal(previa.headers.get("content-type"), "audio/wav");
  assert.equal(previa.headers.get("x-content-type-options"), "nosniff");
  assert.equal(previa.headers.get("cross-origin-resource-policy"), "same-origin");
  const desconhecida = await api("midia/elevenlabs/amostra/voz-invalida");
  assert.equal(desconhecida.status, 404);
  assert.equal((await api("midia/higgsfield/gerar", { confirmar: true }, "POST", local)).status, 409);
  assert.equal((await api("midia/elevenlabs/narrar", { confirmar: true }, "POST", local)).status, 409);
});

test("desconectar as contas de exemplo não altera a outra integração nem a simulação", async t => {
  const { api } = await apiTeste(t, { midia: midiaDeTeste() });
  const snapshot = async () => (await (await api("state")).json()).higgsfield;
  const antes = await snapshot();
  const enviar = async caminho => api("midia/" + caminho, {}, "POST", local);
  assert.equal((await enviar("elevenlabs/desconectar")).status, 200);
  assert.equal((await enviar("elevenlabs/conferir")).status, 401);
  assert.equal((await enviar("higgsfield/conferir")).status, 200);
  assert.equal((await enviar("higgsfield/desconectar")).status, 200);
  assert.equal((await enviar("higgsfield/conferir")).status, 401);
  assert.deepEqual(await snapshot(), antes);
});

test("ferramentas de mídia do chat só consultam e sugerem, sem autorizar geração ou editar o lote", async () => {
  const eventos = [];
  const midia = midiaDeTeste();
  const deps = { ads: { marcarMudanca: () => assert.fail("não deve modificar o lote") }, emitir: e => eventos.push(e) };
  const originais = new Set(criarAcoes(deps).lista().map(a => a.nome));
  const acoes = criarAcoes({ ...deps, midia });
  assert.deepEqual(acoes.lista().filter(a => !originais.has(a.nome)).map(a => a.nome), ["consultar_integracao","preparar_midia"]);
  for (const servico of ["elevenlabs","higgsfield"]) {
    const r = await acoes.executar("consultar_integracao", { servico });
    assert.equal(r.dados.total, 2);
    assert.doesNotMatch(JSON.stringify(r), /creditos|chave-de-teste|token-de-teste|quote_ref|googleapis/);
    assert.equal((await acoes.executar("preparar_midia", { servico, texto: "Minha cena" })).ok, true);
    assert.equal((await acoes.executar("preparar_midia", { servico, texto: "Minha cena", confirmar: true })).ok, false);
  }
  assert.deepEqual(eventos.map(e=>e.caminho), ["/vozes", "/ads/higgsfield"]);
  assert.ok(eventos.every(e => e.tipo === "navegar" && e.preparo.texto === "Minha cena"));
  for (const args of [{ servico: "aleatorio" }, { servico: "higgsfield", duracao: 0 },
    { servico: "elevenlabs", formato: "9:16" }, { servico: "higgsfield", formato: "20:9" }])
    assert.equal((await acoes.executar("preparar_midia", { ...args, texto: "Teste" })).ok, false);
  assert.equal((await acoes.executar("generate_video", {})).ok, false);
  midia.higgsfield.catalogo = () => { throw new Error("mensagem secreta do provedor"); };
  const r = await acoes.executar("consultar_integracao", { servico: "higgsfield" });
  assert.equal(r.ok, false);
  assert.doesNotMatch(JSON.stringify(r), /secreta/);
  midia.fechar();
});

test("as CLIs da conversa não herdam variáveis de autenticação de vídeo ou voz", () => {
  const env = { PATH: "teste", ELEVENLABS_API_KEY: "a", Higgsfield_token: "b", HF_API_SECRET: "c" };
  for (const modo of ["conta", "chave"]) {
    const copia = ambienteDaCli(modo, env);
    assert.equal(copia.PATH, "teste");
    assert.equal(Object.keys(copia).filter(k => /^(ELEVENLABS_|HIGGSFIELD_|HF_API_)/i.test(k)).length, 0);
  }
});
