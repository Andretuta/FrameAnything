import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { apiTeste, pastaTemporaria } from "./apoioTeste.js";
import { criarAdsStore } from "./adsStore.js";
import { dadosValidos } from "./persistencia.js";

async function ler(api,rota) {
  const r=await api(rota);
  assert.equal(r.status,200);
  return r.json();
}
const semExemplos = { exemplos:false };
test("primeira abertura e reabertura sem vídeos, anúncios ou contas simuladas", async t=>{
  const pastaDados=pastaTemporaria(t);
  for (let i=0;i<2;i++) {
    const {api,router}=await apiTeste(t,{...semExemplos,pastaDados});
    const estado=await ler(api,"state");
    assert.deepEqual(estado.variations,[]);
    assert.deepEqual(estado.clipLibrary,[]);
    assert.deepEqual(estado.proofRecordings,[]);
    assert.equal(estado.higgsfield.takes.length,0);
    assert.equal(estado.higgsfield.connected,false);
    assert.doesNotMatch(JSON.stringify(estado),/\bmotos?\b|AD-0[1-5]/i);
    assert.deepEqual(await ler(api,"chat/montagens"),[]);
    await router.fechar();
    const salvo=JSON.parse(readFileSync(join(pastaDados,"estudio.json"),"utf8"));
    assert.ok(dadosValidos(salvo));
    assert.equal(salvo.ads.ultimoNumero,0);
  }
});

test("a primeira criação vira AD-01 e continua disponível sem anúncios ao reabrir",async t=>{
  const pastaDados=pastaTemporaria(t);
  const {api,router}=await apiTeste(t,{...semExemplos,pastaDados});
  const {plano}=await ler(api,"chat/montagens/novo");
  const edicao={id:"novo",versao:"novo",plano,nome:"Bem-vindo"};
  const criado=await api("chat/montagens",{edicao,aprovar:false});
  assert.equal(criado.ok,true,await criado.text());
  await router.fechar();
  const reinicio=await apiTeste(t,{...semExemplos,pastaDados});
  const {variations}=await ler(reinicio.api,"state");
  assert.deepEqual(variations.map(v=>v.code),["AD-01"]);
  assert.equal(variations[0].nome,edicao.nome);
  assert.doesNotMatch(JSON.stringify(variations[0].metaCopy),/\bmotos?\b|oficina|capacete/i);
});

test("atualização mantém vídeos editados, numeração e histórico da campanha instalada",async t=>{
  const pastaDados=pastaTemporaria(t);
  const arquivo=join(pastaDados,"estudio.json");
  const ads=criarAdsStore();
  for (const v of ads.variations.values()) v.nome="Minha edição "+v.code;
  ads.variations.get("ad-01").historicoConversa=[{quando:"2026-12-21",observacao:"não apagar"}];
  const original=ads.exportar();
  assert.equal(original.variations.length,5);
  writeFileSync(arquivo,JSON.stringify({formato:1,ads:original}));
  const {api,router}=await apiTeste(t,{...semExemplos,pastaDados});
  assert.deepEqual((await ler(api,"state")).variations.map(v=>v.nome),original.variations.map(v=>v.nome));
  const {plano}=await ler(api,"chat/montagens/novo");
  const r=await api("chat/montagens",{edicao:{id:"novo",versao:"novo",plano,nome:"Teste"},aprovar:false});
  assert.equal(r.ok,true,await r.text());
  await router.fechar();
  const salvo=JSON.parse(readFileSync(arquivo,"utf8")).ads;
  assert.equal(salvo.variations.pop().code,"AD-06");
  assert.deepEqual({...salvo,ultimoNumero:5},original);
});
