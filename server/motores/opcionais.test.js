import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { apiTeste, pastaTemporaria } from "../apoioTeste.js";

const rota = "motores/opcionais";
const corpo = { id: "hyperframes", acao: "instalar", confirmar: true };
async function montar(t, opcoes = {}) {
  const pasta = pastaTemporaria(t);
  const instancias = [];
  const { api, router, url } = await apiTeste(t, {
    aberto: opcoes.aberto,
    motoresOpcionais: { pasta, plataforma: "win32", arquitetura: "x64",
      rodar: async dados => { instancias.push(dados.id); return "ambiente"; }, ...opcoes },
  });
  const headers = { Origin: url, "Sec-Fetch-Site": "same-origin" };
  return { pasta, api, router, instancias, get: () => api(rota),
    post: (dados = corpo, ajuste = {}) => api(rota, dados, "POST", { ...headers, ...ajuste }) };
}

test("catálogo passivo sem caminhos, com instalação restrita ao estúdio local e à confirmação explícita", async t => {
  const { get, post, api, instancias, pasta } = await montar(t);
  const resposta = await get();
  assert.equal(resposta.headers.get("cache-control"), "no-store");
  const dados = await resposta.json();
  assert.deepEqual(dados.motores.map(m => [m.id, m.versao, m.instalada]), [
    ["hyperframes", "0.10.58", undefined], ["raea", "0.2.0", undefined],
  ]);
  assert.ok(!JSON.stringify(dados).includes(pasta));
  assert.equal((await api(rota, corpo)).status, 403);
  assert.equal((await post(corpo, { Origin: "https://example.com" })).status, 403);
  assert.equal((await post(corpo, { "Sec-Fetch-Site": "cross-site" })).status, 403);
  for (const extra of [{ confirmar: false }, { confirmar: "true" }, { id: ["raea"] }, { id: "__proto__" },
    { acao: "render" }, { versao: "latest" }, { caminho: "." }, { url: "https://example.com" }])
    assert.equal((await post({ ...corpo, ...extra })).status, 400);
  for (const acao of ["verificar", "voltar"]) assert.equal((await post({ ...corpo, acao })).status, 409);
  assert.deepEqual(instancias, []);
  const rede = await montar(t, { aberto: true });
  assert.equal((await rede.get()).status, 403);
  assert.equal((await rede.post()).status, 403);
  const arm = await montar(t, { arquitetura: "arm64" });
  assert.equal((await (await arm.get()).json()).compativel, false);
  assert.equal((await arm.post()).status, 422);
});

test("preparo em andamento impede duplicação e encerramento, conclusão só vale com registro da versão", async t => {
  const trava = Promise.withResolvers();
  t.after(() => trava.resolve());
  const { get, post, router } = await montar(t, { rodar: async ({ pasta, id, publicar }) => {
    publicar("baixando", 48);
    await trava.promise;
    mkdirSync(join(pasta, id, "0.10.58"), { recursive: true });
    writeFileSync(join(pasta, id, "ativa.json"), '{"versao":"0.10.58"}');
    return null;
  } });
  try {
    assert.equal((await post()).status, 202);
    assert.equal(router.ocupado(), true);
    assert.equal((await post({ ...corpo, id: "raea" })).status, 409);
    const { motores } = await (await get()).json();
    assert.equal(motores[0].etapa, "baixando");
    assert.equal(motores[0].percentual, 48);
  } finally { trava.resolve(); }
  const resultado = await (await get()).json();
  assert.equal(router.ocupado(), false);
  assert.equal(resultado.motores[0].instalada, "0.10.58");
  assert.equal(resultado.motores[0].etapa, "verificado");
});

test("a falha do auxiliar não publica a saída e não inventa uma instalação", async t => {
  const { get, post } = await montar(t, { rodar: async () => { throw Error("dado privado"); } });
  assert.equal((await post()).status, 202);
  const estado = await (await get()).json();
  assert.equal(estado.motores[0].falha, "arquivos");
  assert.equal(estado.motores[0].instalada, undefined);
  assert.ok(!JSON.stringify(estado).includes("dado privado"));
});

test("versão instalada pede verificação, versão trocada perde o estado pronto e uma parte permite retomar", async t => {
  const { pasta, get, post } = await montar(t, { rodar:async () => null });
  const base = join(pasta,"hyperframes");
  const cache = join(base,".baixados");
  mkdirSync(cache,{recursive:true});
  writeFileSync(join(cache,"temporario"),"ignorar");
  const ler = async () => (await (await get()).json()).motores[0];
  assert.equal((await ler()).retomavel,false);
  writeFileSync(join(cache,"a".repeat(64)+".parte"),"inicio");
  assert.equal((await ler()).retomavel,true);
  mkdirSync(join(base,"0.10.58"));
  const marca = join(base,"ativa.json");
  writeFileSync(marca,'{"versao":"0.10.58"}');
  assert.equal((await ler()).retomavel,false);
  assert.equal((await ler()).pronto,false);
  assert.equal((await post({...corpo,acao:"verificar"})).status,202);
  assert.equal((await ler()).pronto,true);
  writeFileSync(marca,'{"versao":"0.0.1"}');
  const outra = await ler();
  assert.equal(outra.pronto,false);
  assert.equal(outra.etapa,undefined);
});
