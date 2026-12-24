import test from "node:test";
import assert from "node:assert/strict";
import { criarAcoes } from "./acoes.js";
import { criarAdsStore } from "./adsStore.js";
import { apiTeste } from "./apoioTeste.js";
import { orientarMotores } from "./ia/skills.js";
import { programaVinil } from "./exemploMotionTeste.js";
import { exemploCena3d } from "../interface/src/studio/cena3d.js";

const verificados = { cinetic: "1.0.0", hyperframes: "0.10.58", raea: "0.2.0" };
const base = { id: "novo", cenaId: "c1" };
function novo(composicao) {
  const ads = criarAdsStore();
  if (composicao) ads.variations.set("novo", { id: "novo", montagem: { cenas: [{ id: "c1", fonte: "arte", composicao }] } });
  const chamadas = [];
  const aplicarPrivada = (_, a) => { chamadas.push(a.programa); return { ok: true, dados: { cenaId: a.cenaId } }; };
  const acoes = criarAcoes({ ads });
  const rodar = (args, motores = verificados) => acoes.executar("programar_cena", { ...base, ...args }, { aplicarPrivada, motores });
  return { acoes, chamadas, rodar };
}

test("programar_cena aceita motor, motivo e cena3d opcionais e mantém o formato legado sem escolha", async () => {
  const { acoes, chamadas, rodar } = novo();
  const def = acoes.lista().find(a => a.nome === "programar_cena");
  assert.deepEqual(def.entrada.properties.motor.enum, ["cinetic", "hyperframes", "raea"]);
  assert.deepEqual([...def.entrada.required].sort(), ["cenaId", "id"]);
  assert.ok(def.entrada.properties.cena3d && def.entrada.properties.motivo);
  // Sem escolha explícita: exatamente {v:1,formas}, mesmo sem nenhum motor informado pelo servidor.
  assert.equal((await rodar({ programa: programaVinil() }, undefined)).ok, true);
  assert.deepEqual(Object.keys(chamadas.at(-1)).sort(), ["formas", "v"]);
  // Escolha com a versão do servidor e o motivo limpo.
  const r = await rodar({ programa: programaVinil(), motor: "cinetic", motivo: "  Traço 2D\n simples pedido.  " });
  assert.equal(r.ok, true, r.erro);
  assert.deepEqual(chamadas.at(-1).escolha, { motor: "cinetic", versao: "1.0.0", motivo: "Traço 2D simples pedido." });
  assert.equal((await rodar({ programa: programaVinil(), motor: "hyperframes", motivo: "Pedido de vídeo HTML." })).ok, true);
  assert.equal(chamadas.at(-1).escolha.versao, "0.10.58");
  assert.equal((await rodar({ programa: programaVinil(), motor: "raea", motivo: "A pessoa pediu vetores no RAEA." })).ok,true);
  assert.equal(chamadas.at(-1).v,1);
  assert.equal(chamadas.at(-1).escolha.motor,"raea");
});

test("programar_cena recusa escolhas sem motivo, não verificadas ou fora do formato do motor", async () => {
  const { chamadas, rodar } = novo();
  const cena3d = exemploCena3d();
  const recusas = [
    [{ programa: programaVinil(), motor: "cinetic" }, verificados],
    [{ programa: programaVinil(), motivo: "Sem motor." }, verificados],
    [{ programa: programaVinil(), motor: "cinetic", motivo: "Veja https://x.y" }, verificados],
    [{ programa: programaVinil(), motor: "cinetic", motivo: "Arquivo em C:\\pasta" }, verificados],
    [{ programa: programaVinil(), motor: "hyperframes", motivo: "Pedido de HTML." }, { cinetic: "1.0.0" }],
    [{ cena3d }, verificados],
    [{ cena3d, motor: "cinetic", motivo: "Pedido 3D." }, verificados],
    [{ cena3d, motor: "raea", motivo: "Pedido 3D." }, { cinetic: "1.0.0", hyperframes: "0.10.58" }],
    [{ cena3d, programa: programaVinil(), motor: "raea", motivo: "Pedido 3D." }, verificados],
    [{ motor: "cinetic", motivo: "Sem arte atual." }, verificados],
  ];
  for (const [args, motores] of recusas) {
    const r = await rodar(args, motores);
    assert.equal(r.ok, false, JSON.stringify(args));
    assert.ok(r.erro);
  }
  assert.equal(chamadas.length, 0);
  const r = await rodar({ cena3d, motor: "raea", motivo: "Pedido pede profundidade e câmera." });
  assert.equal(r.ok, true, r.erro);
  assert.deepEqual(r.dados.enquadramento,{inicio:[],meio:[],fim:[]});
  assert.deepEqual(chamadas[0], { v: 2, cena3d, escolha: { motor: "raea", versao: "0.2.0", motivo: "Pedido pede profundidade e câmera." } });
});

test("editar arte v1 com escolha preserva a escolha, revalida a versão e permite trocar só o motor", async () => {
  const salva = { v: 1, formas: programaVinil().formas, escolha: { motor: "hyperframes", versao: "0.10.58", motivo: "Escolha da pessoa." } };
  const { chamadas, rodar } = novo(salva);
  assert.equal((await rodar({ edicoes: [{ formas: [1], cor: "#123456" }] })).ok, true);
  assert.deepEqual(chamadas.at(-1).escolha, salva.escolha);
  assert.equal(chamadas.at(-1).formas[0].cor, "#123456");
  // A versão salva já não está verificada: nada muda até a IA escolher de novo.
  const antes = chamadas.length;
  assert.equal((await rodar({ edicoes: [{ formas: [1], cor: "#654321" }] }, { cinetic: "1.0.0", hyperframes: "0.11.0" })).ok, false);
  assert.equal(chamadas.length, antes);
  const troca = await rodar({ motor: "cinetic", motivo: "A pessoa pediu o motor integrado." });
  assert.equal(troca.ok, true, troca.erro);
  assert.deepEqual(chamadas.at(-1), { v: 1, formas: salva.formas, escolha: { motor: "cinetic", versao: "1.0.0", motivo: "A pessoa pediu o motor integrado." } });
  // Arte 3D não aceita edições 2D nem troca só de motor.
  const { rodar: rodar3d } = novo({ v: 2, cena3d: exemploCena3d(), escolha: { motor: "raea", versao: "0.2.0", motivo: "3D." } });
  for (const args of [{ edicoes: [{ formas: [1], cor: "#000000" }] }, { motor: "cinetic", motivo: "Trocar." }])
    assert.equal((await rodar3d(args)).ok, false, JSON.stringify(args));
});

test("orientarMotores lista só os motores do turno, sem caminhos, e só com programar_cena", () => {
  assert.equal(orientarMotores({ idioma: "pt", motores: verificados }, ["ver_variacao"]), "");
  const pt = orientarMotores({ idioma: "pt", motores: { cinetic: "1.0.0" } }, ["programar_cena"]);
  assert.match(pt, /Cinetic 1\.0\.0/);
  assert.doesNotMatch(pt, /HyperFrames|RAEA|cena3d/);
  assert.match(pt, /Nunca instale/);
  const en = orientarMotores({ idioma: "en", motores: verificados }, ["programar_cena"]);
  assert.match(en, /HyperFrames 0\.10\.58/);
  assert.match(en, /RAEA 0\.2\.0/);
  assert.match(en, /cena3d/);
  assert.match(en, /Never install/);
  assert.doesNotMatch(en + pt, /[A-Za-z]:\\|\/home\/|motores\//);
});

test("a conversa entrega a capacidade real do turno e devolve motorArte na ação e na atividade", { timeout: 30000 }, async t => {
  let falha, cenario;
  const { api } = await apiTeste(t, {
    pastasVideo: {}, recursosProducao: { motion: true },
    rodarIa: async ({ token, partes }) => {
      try { await cenario({ token, partes }); } catch (e) { falha = e; throw e; }
      return { ia: "claude", texto: "Pronto." };
    },
  });
  const agir = async (token, nome, args) => (await api("acoes/" + nome, args, "POST", { "X-Estudio-Turno": token })).json();
  cenario = async ({ token, partes }) => {
    // Neste ambiente nenhum opcional está verificado: só o Cinetic integrado, sem pasta.
    assert.deepEqual(partes.motores, { cinetic: "1.0.0" });
    assert.equal((await agir(token, "criar_montagem", { nome: "V", cenas: [{ desenho: "circulo" }, { desenho: "planeta" }] })).ok, true);
    const p = { id: "novo", cenaId: "c1", programa: programaVinil() };
    assert.equal((await agir(token, "programar_cena", { ...p, motor: "hyperframes", motivo: "Pedido HTML." })).ok, false);
    const legado = await agir(token, "programar_cena", p);
    assert.deepEqual(legado.dados, { cenaId: "c1", formas: 6, versao: 1 });
    const r = await agir(token, "programar_cena", { ...p, motor: "cinetic", motivo: "Traço 2D pedido." });
    assert.equal(r.ok, true, r.erro);
    assert.deepEqual(r.dados.motorArte, { motor: "cinetic", versao: "1.0.0", motivo: "Traço 2D pedido.", cenaId: "c1" });
  };
  assert.equal((await api("chat", { texto: "Desenhe um disco de vinil" })).status, 202);
  const limite = Date.now() + 10000;
  while ((await (await api("chat")).json()).turno && Date.now() < limite) await new Promise(r => setTimeout(r, 25));
  if (falha) throw falha;
  const atividades = (await (await api("chat")).json()).mensagens.at(-1).atividades.filter(a => a.nome === "programar_cena" && a.ok);
  assert.equal(atividades.length, 2);
  assert.equal(atividades[0].motorArte, undefined);
  assert.deepEqual(atividades[1].motorArte, { motor: "cinetic", versao: "1.0.0", motivo: "Traço 2D pedido.", cenaId: "c1" });
  assert.equal(atividades[1].resumo, "Cena c1 · 6 formas");
});

test("a IA ajusta só a câmera 3D sem reenviar as peças, com validação do movimento e do motor", async () => {
  const salva = { v:2, cena3d:exemploCena3d(), escolha:{motor:"raea",versao:"0.2.0",motivo:"Movimento em três dimensões."} };
  const anterior = structuredClone(salva);
  const {rodar,chamadas} = novo(salva);
  const camera3d = {orbita:180,fov:35};
  for (const invalida of [{camera3d:{}}, {camera3d:{fov:0}}, {camera3d:{eixo:"X"}},
    {camera3d:{de:[0,0,1],ate:[0,0,-1]}}, {camera3d,programa:programaVinil()},
    {camera3d,cena3d:salva.cena3d}, {camera3d,motor:"cinetic",motivo:"Teste"}])
    assert.equal((await rodar(invalida)).ok,false);
  assert.equal((await novo().rodar({camera3d})).ok,false);
  assert.equal((await rodar({camera3d},{raea:"0.2.1"})).ok,false);
  assert.equal(chamadas.length,0);
  const r=await rodar({camera3d});
  assert.equal(r.ok,true,r.erro);
  assert.deepEqual(chamadas[0],{...salva,cena3d:{...salva.cena3d,camera:{...salva.cena3d.camera,...camera3d}}});
  assert.deepEqual(salva,anterior);
  assert.ok(JSON.stringify({camera3d}).length < JSON.stringify(salva).length/5);
});
