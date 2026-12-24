import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { apiTeste, pastaTemporaria } from "./apoioTeste.js";
import { criarStore } from "./store.js";
import { criarAdsStore } from "./adsStore.js";
import { criarAcoes } from "./acoes.js";
import { criarBibliotecaVideo } from "./bibliotecaVideo.js";
import { receitasVideo } from "./receitasVideo.js";
import { cenaEm, duracao, formatarTempo, linhaDoTempo, montagemValida, preencherComMidia, textoCena } from "../interface/src/studio/montagem.js";

const id = "ad-02";
const receitaId = "grupo-pov";
const rota = "variations/" + id;
const aplicar = { acao: "aplicar", receitaId, instancia: null };
const amostras = { [receitaId]: ["ofertas/exemplo/vertical.mp4", 1, 5] };
const amostrasFeed = { [receitaId]: ["ofertas/exemplo/feed.mp4", 1, 5, "4:5"] };
const nova = () => criarAdsStore(criarBibliotecaVideo({}, { pastasVideo: {} }));
const arquivo = () => ({ nome: "meu clipe.mp4", id: randomUUID(), tipo: "video" });
function gravar(raiz, relativo, conteudo) {
  const nome = join(raiz, relativo);
  mkdirSync(dirname(nome), { recursive: true });
  writeFileSync(nome, conteudo);
}

test("os pacotes originais mantêm identidade, família, paleta, licença, tipos de cena e receita completa", () => {
  const store = criarStore(fileURLToPath(new URL("../", import.meta.url)));
  const biblioteca = criarBibliotecaVideo(store, { pastasVideo: {} });
  const pacotes = biblioteca.listar().filter(p => p.pacote);
  const originais = [
    "pandora.arquivo", "pandora.webdoc", "lemo.archive-lighttable", "lemo.kino-montage",
    "lemo.satellite-briefing", "code2mp4.cinematic", "herk.vox-explainer", "code2mp4.tech",
    "code2mp4.orbital", "hyperframes.vignelli", "mg15.02-line-art", "code2mp4.editorial",
    "code2mp4.brutalist", "code2mp4.organic", "code2mp4.warm-soft", "hyperframes.warm-grain",
    "mg15.06-collage", "mg15.12-aurora-glass",
  ];
  assert.deepEqual(pacotes.map(e => e.id).filter(id => originais.includes(id)), originais);
  for (const e of store.estilos) {
    const pacote = pacotes.find(p => p.id === e.id);
    assert.ok(pacote, e.id);
    for (const campo of ["nome", "familia", "uso", "cores", "licenca"]) {
      assert.deepEqual(pacote[campo], e[campo], e.id + "." + campo);
    }
    assert.equal(pacote.rotulo, e.familia_nome);
    assert.ok(biblioteca.detalhes(e.id).texto?.length > 0);
    assert.equal(biblioteca.detalhes(e.id).texto, store.guias[e.id]);
  }
});

test("usar só o visual preserva roteiro, materiais, montagem editada e histórico de cenas", () => {
  const store = criarStore(fileURLToPath(new URL("../", import.meta.url)));
  const ads = criarAdsStore(criarBibliotecaVideo(store, { pastasVideo: {} }));
  const [a, b] = store.estilos;
  const v = ads.alterarEstilo(id, "visual", { receitaId: a.id });
  assert.equal(v.motionStyleName, a.nome);
  assert.equal(v.typography.highlightColor, a.cores[2]);
  assert.equal(v.montagem, undefined);
  const montagem = structuredClone(ads.alterarEstilo(id, "aplicar", { receitaId }).montagem);
  montagem.cenas[0].arquivo = arquivo();
  montagem.cenas[0].nota = "Conservar a gravação";
  ads.updateVariation(id, { montagem, hookPhrase1: "O meu roteiro" });
  const antes = structuredClone(ads.variations.get(id));
  const editado = ads.alterarEstilo(id, "visual", { receitaId: b.id });
  assert.equal(editado.motionStyleId, b.id);
  assert.deepEqual(editado.typography, { ...antes.typography, highlightColor: b.cores[2] });
  assert.deepEqual(editado.montagem, antes.montagem);
  assert.equal(editado.hookPhrase1, "O meu roteiro");
  assert.deepEqual(ads.variations.get(id).historicoEstilo, antes.historicoEstilo);
  assert.throws(() => ads.alterarEstilo(id, "visual", { receitaId }), /pacote de motion/);
  assert.throws(() => ads.alterarEstilo(id, "visual", { receitaId: "inexistente" }), /pacote de motion/);
});

test("cada estilo da biblioteca cria todas as cenas anunciadas, sem usar os arquivos de exemplo", () => {
  const store = criarStore(fileURLToPath(new URL("../", import.meta.url)));
  const biblioteca = criarBibliotecaVideo(store, { pastasVideo: {} });
  const ads = criarAdsStore(biblioteca);
  const catalogo = biblioteca.listar();
  assert.equal(receitasVideo.length, 21);
  assert.equal(new Set(receitasVideo.map(e => e.familia)).size, 13);
  assert.equal(catalogo.length, 21 + store.estilos.length);
  assert.equal(catalogo.filter(e => e.pacote).length, store.estilos.length);
  const inicial = ads.exportar();
  for (const item of catalogo) {
    const receita = biblioteca.detalhes(item.id);
    assert.equal(item.video, null);
    assert.equal(item.capa, null);
    const v = ads.alterarEstilo(id, "aplicar", { receitaId: item.id });
    assert.ok(montagemValida(v.montagem), item.id);
    assert.ok(v.montagemCompativel && v.podeDesfazerEstilo);
    assert.equal(v.montagem.cenas.length, item.cenas);
    assert.match(v.montagem.revisao, /^[a-f0-9]{12}$/);
    assert.equal(v.montagem.revisao, receita.revisao);
    assert.deepEqual(v.montagem.cenas.map(c => c.nome), receita.cenas.map(c => c.nome));
    assert.equal(v.montagem.formato, item.id === "colagem" ? "16:9" : "9:16");
    assert.ok(v.montagem.cenas.every(c => !c.arquivo && !c.segundo));
    assert.equal(v.historicoEstilo, undefined);
    if (item.pacote) assert.equal(v.motionStyleId, item.id);
    else assert.deepEqual(v.montagem.skills, item.skills);
    assert.throws(() => ads.alterarEstilo(id, "aplicar", { receitaId: item.id }), /já está aplicado/);
    ads.alterarEstilo(id, "desfazer");
  }
  assert.deepEqual(ads.exportar(), inicial);
});

test("linha do tempo respeita cortes, último quadro e legendas vinculadas ou avulsas", () => {
  const ads = nova();
  const v = ads.alterarEstilo(id, "aplicar", { receitaId });
  const { cenas } = v.montagem;
  const linha = linhaDoTempo(cenas);
  assert.equal(duracao(cenas), 13);
  assert.equal(cenaEm(linha, 3.199).id, "c1");
  assert.equal(cenaEm(linha, 3.2).id, "c2");
  assert.equal(cenaEm(linha, 5.3).efeito, "convite");
  assert.equal(cenaEm(linha, 13).id, "c3");
  assert.equal(formatarTempo(62.9), "01:02,9");
  assert.equal(textoCena(cenas[2], v), v.ctaText);
  assert.equal(textoCena({ campo: "livre", texto: "Grupo" }, v), "Grupo");
  assert.equal(textoCena({ campo: "nenhum" }, v), "");
});

test("as verificações incluem legendas próprias e apontam a mídia ausente sem confundir com exportação real", () => {
  const ads = nova();
  const inicial = ads.alterarEstilo(id, "aplicar", { receitaId: "grupo-dividido" });
  assert.equal(inicial.qa.status, "WARN");
  assert.ok(inicial.qa.issues.some(i => i.code === "MISSING_MEDIA"));
  const montagem = structuredClone(inicial.montagem);
  for (const c of montagem.cenas) { c.arquivo = arquivo(); c.segundo = arquivo(); }
  assert.equal(ads.updateVariation(id, { montagem }).qa.status, "PASS");
  const alterada = ads.alterarEstilo(id, "editar", { cenaId: "c1", mudancas: { texto: "LINK NA BIO" } });
  assert.equal(alterada.qa.canExport, false);
  assert.ok(alterada.qa.issues.some(i => i.code === "FAKE_CLICKABLE_CTA"));
  const longa = ads.alterarEstilo(id, "editar", { cenaId: "c1", mudancas: { texto: "palavra ".repeat(11) } });
  assert.ok(longa.qa.issues.some(i => i.field === "montagem.cenas.0.texto" && i.code === "LINE_TOO_LONG"));
});

test("reutilizar um clipe no meio do plano preserva seu início e os outros arquivos", () => {
  const { cenas } = nova().alterarEstilo(id, "aplicar", { receitaId: "demo-sistema" }).montagem;
  cenas[1].arquivo = arquivo();
  cenas[1].inicio = 10;
  cenas[3].arquivo = arquivo();
  const preenchidas = preencherComMidia(cenas, 1);
  assert.equal(preenchidas[0].inicio, 7.5);
  assert.equal(preenchidas[0].arquivo, cenas[1].arquivo);
  assert.equal(preenchidas[1], cenas[1]);
  assert.equal(preenchidas[2].inicio, 14);
  assert.equal(preenchidas[3], cenas[3]);
  assert.equal(cenas[0].arquivo, null);
});

test("a direção de cena e o áudio respeitam o formato e a faixa escolhida pelo usuário", async () => {
  const ads = nova();
  const { executar } = criarAcoes({ ads });
  const cena = mudancas => executar("editar_cena", { id, cenaId: "c1", mudancas });
  assert.equal((await executar("aplicar_receita", { id, receitaId: "grupo-dividido", formato: "4:5" })).ok, true);
  assert.equal((await cena({ som: "segundo", nota: "Quadro fixo", volume: 25 })).ok, true);
  const { montagem } = (await executar("ver_variacao", { id })).dados;
  assert.equal(montagem.formato, "4:5");
  assert.equal(montagem.cenas[0].volume, 25);
  assert.equal(montagem.cenas[0].som, "segundo");
  // A direção é gravada e editável, porém as notas ficam fora da ferramenta de leitura da IA.
  assert.equal(ads.variations.get(id).montagem.cenas[0].nota, "Quadro fixo");
  assert.equal(Object.hasOwn(montagem.cenas[0], "nota"), false);
  for (const ruim of [{ som: "qualquer" }, { volume: 101 }, { nota: "a".repeat(501) }, { som: "segundo", fonte: "tela" }]) {
    assert.equal((await cena(ruim)).ok, false);
  }
});

test("trocar e desfazer restaura o plano editado sem perder alterações manuais posteriores", () => {
  const ads = nova();
  const v = ads.alterarEstilo(id, "aplicar", { receitaId });
  const plano = structuredClone(v.montagem);
  plano.cenas[0].arquivo = arquivo();
  plano.cenas[0].segundos = 8;
  ads.updateVariation(id, { montagem: plano });
  ads.alterarEstilo(id, "aplicar", { receitaId: "curiosidade" });
  ads.updateVariation(id, { hookPhrase1: "Texto mais recente", typography: { fontFamily: "Sora" } });
  const voltou = ads.alterarEstilo(id, "desfazer");
  assert.notEqual(voltou.montagem.instancia, plano.instancia);
  assert.deepEqual(voltou.montagem.cenas, plano.cenas);
  assert.throws(() => ads.updateVariation(id, { montagem: plano }), /montagem mudou/);
  const fim = ads.alterarEstilo(id, "desfazer");
  assert.equal(fim.montagem, undefined);
  assert.equal(fim.hookPhrase1, "Texto mais recente");
  assert.equal(fim.typography.fontFamily, "Sora");
});

test("montagem inválida, versão futura ou histórico danificado não afetam os demais criativos", () => {
  const ads = nova();
  const { montagem } = ads.alterarEstilo(id, "aplicar", { receitaId });
  const inicial = ads.exportar();
  for (const adulterar of [
    m => m.cenas.push(m.cenas[0]), m => m.cenas.splice(0), m => m.cenas[0].fonte = "constructor",
    m => m.cenas[0].segundos = -1, m => m.cenas[0].segundos = Infinity, m => m.formato = "__proto__",
    m => m.cenas[0].arquivo = { ...arquivo(), nome: "../pasta" }, m => m.cenas[0].url = "file:///invalido",
    m => m.cenas[0].segundo = { ...arquivo(), id: "filme.mov" }, m => m.versao = 2,
  ]) {
    const copia = structuredClone(montagem);
    adulterar(copia);
    assert.throws(() => ads.updateVariation(id, { montagem: copia }));
  }
  assert.deepEqual(ads.exportar(), inicial);
  const sumario = () => ads.getState().variations.find(v => v.id === id);
  const bruto = inicial.variations.find(v => v.id === id);
  bruto.historicoEstilo.anterior = { versao: 99 };
  ads.importar(inicial);
  assert.equal(sumario().podeDesfazerEstilo, false);
  assert.throws(() => ads.alterarEstilo(id, "desfazer"));
  bruto.montagem.versao = 99;
  ads.importar(inicial);
  assert.equal(sumario().montagemCompativel, false);
  assert.throws(() => ads.alterarEstilo(id, "aplicar", { receitaId: "tinta" }));
  assert.throws(() => ads.updateVariation(id, { montagem }));
  assert.equal(ads.updateVariation("ad-03", { nome: "Intacto" }).nome, "Intacto");
  assert.equal(sumario().montagem.versao, 99);
});

test("API grava a edição e o histórico em disco e rejeita janelas com um estilo desatualizado", async t => {
  const opcoes = { pastaDados: pastaTemporaria(t), pastasVideo: {} };
  const { api, router } = await apiTeste(t, opcoes);
  const criar = corpo => api(rota + "/estilo", corpo);
  assert.equal((await api("variations/inexistente/estilo", aplicar)).status, 404);
  assert.equal((await criar({ ...aplicar, acao: "executar" })).status, 400);
  assert.equal((await criar({ ...aplicar, receitaId: "indefinido" })).status, 400);
  const { variation: v } = await (await criar(aplicar)).json();
  const montagem = structuredClone(v.montagem);
  montagem.cenas[0].arquivo = arquivo();
  montagem.formato = "4:5";
  montagem.receitaId = "cortes";
  montagem.skills = ["inventada"];
  const resp = await api(rota, { montagem }, "PATCH");
  assert.equal(resp.status, 200);
  const gravado = (await resp.json()).variation.montagem;
  assert.deepEqual(gravado.skills, v.montagem.skills);
  assert.equal(gravado.receitaId, receitaId);
  assert.equal((await criar({ ...aplicar, receitaId: "tinta" })).status, 409);
  assert.equal((await criar({ ...aplicar, receitaId: "tinta", instancia: montagem.instancia })).status, 200);
  assert.equal((await api(rota, { montagem }, "PATCH")).status, 400);
  router.fechar();
  const { api: reabrir } = await apiTeste(t, opcoes);
  const state = await (await reabrir("state")).json();
  const atual = state.variations.find(v => v.id === id);
  assert.equal(atual.montagem.receitaId, "tinta");
  const voltar = await reabrir(rota + "/estilo", { acao: "desfazer", instancia: atual.montagem.instancia });
  const restaurado = (await voltar.json()).variation.montagem;
  assert.deepEqual(restaurado.cenas, montagem.cenas);
  assert.equal(restaurado.formato, "4:5");
});

test("o chat pode dirigir uma cena e nunca recebe o nome nem o identificador dos arquivos pessoais", async () => {
  const ads = nova();
  const { executar } = criarAcoes({ ads });
  assert.equal((await executar("listar_opcoes", { receitaId: "demo-sistema" })).dados.cenas.length, 5);
  assert.equal((await executar("listar_opcoes", { receitaId: "nao-existe" })).ok, false);
  assert.equal((await executar("aplicar_receita", { id, receitaId })).ok, true);
  const m = structuredClone(ads.variations.get(id).montagem);
  const file = arquivo();
  m.cenas[0].arquivo = file;
  ads.updateVariation(id, { montagem: m });
  for (const mudancas of [{ arquivo: file }, { ordem: -1 }, { inicio: "12" }, { efeito: "invalido" }, {}]) {
    assert.equal((await executar("editar_cena", { id, cenaId: "c1", mudancas })).ok, false);
  }
  assert.equal((await executar("editar_variacao", { id, mudancas: { montagem: m } })).ok, false);
  assert.equal((await executar("editar_cena", { id, cenaId: "c1", mudancas: { ordem: 2, texto: "Destaque", zoom: 2 } })).ok, true);
  const leitura = await executar("ver_variacao", { id });
  assert.equal(leitura.dados.montagem.cenas[1].arquivo, "video");
  assert.ok(!JSON.stringify(leitura).includes(file.id));
  assert.ok(!JSON.stringify(leitura).includes(file.nome));
  const mudou = ads.variations.get(id).montagem;
  assert.equal(mudou.cenas[1].campo, "livre");
  assert.equal(mudou.cenas[1].texto, "Destaque");
  assert.deepEqual(mudou.cenas[1].arquivo, file);
  assert.notEqual(mudou.instancia, m.instancia);
  assert.equal((await executar("desfazer_receita", { id })).ok, true);
});

test("vídeos locais aceitam saltos no tempo, não revelam caminhos e ficam restritos ao estúdio", async t => {
  const ofertas = pastaTemporaria(t);
  const conteudo = "0123456789";
  gravar(ofertas, amostras[receitaId][0].slice("ofertas/".length), conteudo);
  gravar(ofertas, amostrasFeed[receitaId][0].slice("ofertas/".length), "outra proporção");
  const pastasVideo = { ofertas, amostras, amostrasFeed };
  const { api, url } = await apiTeste(t, { pastasVideo });
  const catalogo = await (await api("estilos")).json();
  assert.equal(catalogo.estilos.filter(e => e.video).length, 1);
  assert.equal(catalogo.local, true);
  assert.ok(!JSON.stringify(catalogo).includes(amostras[receitaId][0].split("/").at(-1)));
  const item = catalogo.estilos.find(e => e.id === receitaId);
  const endereco = url + item.video;
  assert.equal(item.feed.formato, "4:5");
  assert.equal(await (await fetch(url + item.feed.video)).text(), "outra proporção");
  assert.equal((await api(rota + "/estilo", { ...aplicar, formato: "3:4" })).status, 400);
  const feed = await (await api(rota + "/estilo", { ...aplicar, formato: "4:5" })).json();
  assert.equal(feed.variation.montagem.formato, "4:5");
  const res = await fetch(endereco, { headers: { Range: "bytes=1-4" } });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("content-range"), "bytes 1-4/10");
  assert.equal(res.headers.get("content-type"), "video/mp4");
  assert.equal(res.headers.get("cross-origin-resource-policy"), "same-origin");
  assert.equal(await res.text(), "1234");
  const fora = await fetch(endereco, { headers: { Range: "bytes=11-15" } });
  assert.equal(fora.status, 416);
  assert.equal(fora.headers.get("content-range"), "bytes */10");
  assert.equal((await fetch(endereco, { headers: { "Sec-Fetch-Site": "cross-site" } })).status, 403);
  assert.equal((await api("estilos/desconhecido/receita")).status, 404);
  assert.equal((await api("estilos/__proto__/video")).status, 404);
  const rede = await apiTeste(t, { pastasVideo, aberto: true });
  const restrito = await (await rede.api("estilos")).json();
  assert.equal(restrito.local, false);
  assert.ok(restrito.estilos.every(e => !e.video && !e.capa && !e.feed));
  assert.equal((await rede.api("estilos/grupo-pov/video")).status, 404);
  assert.equal((await rede.api("estilos/referencias")).status, 403);
});

test("as receitas acompanham a troca do índice de skills sem reiniciar", () => {
  let versao = 1;
  const skillsVideo = {
    versao: () => versao,
    listar: ({nomeLocal}) => ({itens: versao ? [{id: "teste-" + versao, nome: nomeLocal}] : []}),
    detalhes: id => ({id, texto: "Versão " + versao}),
  };
  const biblioteca = criarBibliotecaVideo({}, {pastasVideo: {}, skillsVideo});
  const inicial = biblioteca.detalhes(receitaId);
  assert.equal(inicial.origem.skills[0].id, "teste-1");
  versao = 2;
  const nova = biblioteca.detalhes(receitaId);
  assert.notEqual(nova.revisao, inicial.revisao);
  assert.equal(nova.origem.skills[0].id, "teste-2");
  versao = 0;
  assert.equal(biblioteca.detalhes(receitaId).origem.skills[0].presente, false);
});

test("a ficha local tem revisão e a busca por referências mantém origem e licença separadas das receitas", t => {
  const raiz = pastaTemporaria(t);
  const b = criarBibliotecaVideo({}, { pastasVideo: { biblioteca: raiz, skills: raiz } });
  gravar(raiz, "references/estilos.md", "## 6. Grupos\n- **O que é:** vídeo de oferta.\n- **Comece por:** meu-caminho");
  gravar(raiz, "reel-feed-nativo-br/SKILL.md", "## Meu título\nDado privado");
  gravar(raiz, "externas/INDICE.md", "| [autor/repo](origem) | MIT |");
  gravar(raiz, "externas/CATALOGO-ESTILOS.md", Array.from({ length: 25 },
    (_, i) => "| autor/repo | **Gráfico " + i + "** | Números grandes | `repos/a` |").join("\n"));
  gravar(raiz, "externas/CATALOGO-SKILLS.md", "| outro/repositorio | **Outra** | Título | `repos/b` |");
  const { origem } = b.detalhes(receitaId);
  const revisao = b.detalhes(receitaId).revisao;
  assert.equal(origem.assinatura, "Vídeo de oferta.");
  assert.equal(origem.skills[0].presente, true);
  assert.doesNotMatch(JSON.stringify(origem), /Dado privado|meu-caminho/);
  gravar(raiz, "reel-feed-nativo-br/SKILL.md", "Nova versão");
  b.atualizar();
  assert.notEqual(b.detalhes(receitaId).origem.revisao, origem.revisao);
  assert.notEqual(b.detalhes(receitaId).revisao, revisao);
  const lista = b.pesquisar({ q: "grafico NUMEROS", tipo: "estilo", pagina: 2 });
  assert.equal(lista.total, 25);
  assert.equal(lista.disponiveis, 26);
  assert.equal(lista.referencias.length, 1);
  assert.equal(lista.referencias[0].licenca, "MIT");
  assert.equal(b.pesquisar({ tipo: "skill" }).referencias[0].licenca, "A conferir");
  assert.equal(b.detalhes("outro/repositorio"), null);
});
