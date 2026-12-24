import test from "node:test";
import assert from "node:assert/strict";
import { recursosProducao } from "./recursosProducao.js";
import { apiTeste } from "./apoioTeste.js";

test("somente opções internas booleanas habilitam os recursos", async t => {
  const off = {direcao:false, skills:false, motion:false};
  assert.deepEqual(recursosProducao(), off);
  assert.deepEqual(recursosProducao({direcao:1, skills:"true", motion:null}), off);
  for (let n=0; n<8; n++) {
    const f = {direcao:!!(n&1), skills:!!(n&2), motion:!!(n&4)};
    assert.deepEqual(recursosProducao(f), f);
    assert.equal(Object.isFrozen(recursosProducao(f)), true);
    const {api} = await apiTeste(t, {recursosProducao:f});
    assert.deepEqual((await (await api("chat")).json()).recursosProducao, f);
  }
  const local=await apiTeste(t,{rodarIa:async()=>assert.fail("pedido não autorizado")});
  const tentativa=await local.api("chat",{texto:"teste",producao:true,recursosProducao:{direcao:true}});
  assert.equal(tentativa.status,403);
  const {api} = await apiTeste(t, {aberto:true, recursosProducao:{direcao:true}});
  assert.equal((await api("chat")).status, 403);
});

test("o cliente não liga recursos nem pede produção com a direção desligada", async t => {
  const {api} = await apiTeste(t, {rodarIa:async()=>assert.fail("pedido não autorizado")});
  assert.equal((await api("chat",{texto:"teste",producao:true})).status, 403);
  assert.equal((await api("chat",{texto:"teste",recursosProducao:{}})).status, 403);
  assert.deepEqual((await (await api("chat")).json()).recursosProducao, {direcao:false, skills:false, motion:false});
  const ligado = await apiTeste(t, {recursosProducao:{direcao:true}, rodarIa:async()=>assert.fail("pedido não autorizado")});
  assert.equal((await ligado.api("chat",{texto:"teste",recursosProducao:{skills:true}})).status, 403);
  assert.equal((await ligado.api("chat",{texto:"teste",producao:true,recursosProducao:{direcao:false}})).status, 403);
});

test("o chat padrão e a produção habilitada aceitam mensagens, sem elevar privilégios", async t => {
  for (const direcao of [false, true]) {
    let chamadas = 0;
    const { api } = await apiTeste(t, { recursosProducao: { direcao },
      rodarIa: async () => { chamadas++; return { ia: "claude", texto: "OK" }; } });
    assert.equal((await api("chat", { texto: "teste", producao: "false" })).status, 400);
    assert.equal(chamadas, 0);
    assert.equal((await api("chat", { texto: "teste", ...(direcao && { producao: true }) })).status, 202);
    assert.equal(chamadas, 1);
  }
  const rede = await apiTeste(t, { aberto: true, recursosProducao: { direcao: true } });
  assert.equal((await rede.api("chat", { texto: "teste", producao: true })).status, 403);
});

test("o piloto é local, tem dados próprios e não altera instalação ou versão portátil", async () => {
  const { configurarPiloto } = await import("./recursosProducao.js");
  const { join } = await import("node:path");
  const local = {host:"127.0.0.1", aberto:false, prod:true};
  assert.equal(configurarPiloto("raiz",local,[]), null);
  assert.equal(configurarPiloto("raiz",local,["--portatil"]), null);
  const piloto = configurarPiloto("raiz",local,["--pilot"]);
  assert.deepEqual(piloto.recursosProducao, {direcao:true,skills:true,motion:true});
  assert.equal(piloto.leituraSequencial,process.platform==="win32");
  assert.equal(piloto.pastaDados,join("raiz","dados","one-prompt-pilot"));
  assert.deepEqual(piloto.pastasVideo,{motion:join("raiz","motion_pacotes","_vitrine")});
  for (const op of [{prod:false},{host:"0.0.0.0"},{aberto:true}])
    assert.throws(()=>configurarPiloto("raiz",{...local,...op},["--pilot"]),/piloto/);
  for (const arg of ["--instalado","--portatil"])
    assert.throws(()=>configurarPiloto("raiz",local,["--pilot",arg]),/piloto/);
});
