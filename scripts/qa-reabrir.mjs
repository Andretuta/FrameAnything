// Reabre apenas o diretório criado por pastaTemporaria no teste de GPU.
// O leitor anterior recebe outra cópia descartável, sem credenciais nem mídia.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync, copyFileSync, readFileSync, rmSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {apiTeste} from "../server/apoioTeste.js";

const base = "f1061e8e67923123d60a65477ff95aa93c2d8af9";

function reabrirAnterior(arquivo, pasta, id) {
  // O CI raso e o instalador não trazem o histórico do repositório. Só
  // executar quando houver a revisão completa com todas as fontes antigas.
  const dados = execFileSync("git", ["archive", "--format=tar", base, "--", "server", "shared",
    "interface/src/studio", "interface/src/telas/rotas.js", "package.json"], {windowsHide:true, maxBuffer:32*1024*1024});
  execFileSync("tar", ["-xf", "-", "-C", pasta], {input:dados, windowsHide:true});
  const copia = join(pasta, "estudio.json");
  copyFileSync(arquivo, copia);
  const carregar = nome => import(pathToFileURL(join(pasta,"server",nome+".js")).href);
  return Promise.all(["persistencia", "adsStore", "revisaoVideo"].map(carregar)).then(([leitor, loja, video]) => {
    assert.equal(JSON.parse(readFileSync(join(pasta,"package.json"))).version, "1.1.0");
    const original = readFileSync(copia);
    assert.ok(leitor.dadosValidos(JSON.parse(original)));
    const ads = loja.criarAdsStore();
    ads.importar(leitor.lerDadosDoEstudio(copia).ads);
    const protegido = structuredClone(ads.variations.get(id));
    assert.ok(protegido?.montagem.cenas[0].composicao);
    assert.throws(()=>video.abrirVideo(ads,id), e=>e.status===409);
    const legado = video.abrirVideo(ads,"ad-02");
    const nome = "Edição no leitor 1.1.0";
    video.salvarVideo(ads, { id:legado.id, plano:legado.plano, versao:legado.versao, nome }, false, ()=>true);
    assert.equal(video.abrirVideo(ads,"ad-02").nome, nome);
    assert.deepEqual(ads.variations.get(id), protegido);
    assert.deepEqual(readFileSync(copia), original);
    console.log("Leitor 1.1.0 · original editável, arte nova preservada com 409 na cópia isolada");
  });
}

export async function conferirReabertura(t, pasta, opcoes) {
  const {api, url} = await apiTeste(t, {...opcoes, pastaDados:pasta});
  const chat = await (await api("chat")).json();
  assert.deepEqual(chat.recursosProducao, { direcao:false, motion:false, skills:false });
  const {id, versao} = chat.producao.salva;
  const ficha = await (await api("chat/montagens/" + id)).json();
  assert.equal(ficha.versao, versao);
  assert.ok(ficha.plano.cenas.every(c => c.composicao?.formas.length === 6));
  const {trabalhos, aviso} = await (await api("gravacoes")).json();
  assert.ok(!aviso);
  assert.equal(trabalhos.length, 4);
  assert.ok(trabalhos.every(j => j.etapa === "concluido"));
  assert.equal(trabalhos.filter(j=>j.id===id && j.revisaoEdicao===versao).length, 2);
  const {plano, nome} = ficha;
  plano.cenas[0].composicao.formas[0].cor = "#ABCDEF";
  assert.equal((await api("chat/montagens", {edicao:{id,versao,plano,nome}, aprovar:false})).status, 403);
  assert.equal((await (await api("chat/montagens/" + id)).json()).versao, versao);
  if (process.env.ESTUDIO_QA_LEITOR_ANTERIOR === "1") {
    const destino = mkdtempSync(join(process.cwd(),".qa-leitor-"));
    try { await reabrirAnterior(join(pasta,"estudio.json"), destino, id); }
    finally { rmSync(destino, {recursive:true, force:true, maxRetries:3}); }
  }
  return url;
}
