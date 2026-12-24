import test from "node:test";
import assert from "node:assert/strict";
import { criarConversa } from "./conversa.js";
import { criarAdsStore } from "./adsStore.js";
import { criarAcoes } from "./acoes.js";
import { criarSkillsVideo } from "./skillsVideo.js";
import { pastaTemporaria } from "./apoioTeste.js";
import { abrirVideo } from "./revisaoVideo.js";
import { vincularSkills } from "./operacoesSkill.js";
import { conversaValida, limparAnexos } from "./persistencia.js";
import { lerReferencias, usoValido } from "./escolhaSkills.js";
import { pedidoOrbital } from "./exemploProducaoTeste.js";

const status = codigo => e => e?.status === codigo;
const leitura = { ia: "claude", modelo: "", esforco: "", permissao: "leitura" };
const cartao = { pergunta: "Qual estilo?", opcoes: ["Vinil", "Neon"] };
const uso = "Usar bandas para marcar a virada do texto";
const outro = "Seguir o guia do kit Remotion nas transições";
const escolha = (id = "cinetic-studio", u = uso) => ({ escolhas: [{ id, uso: u }] });
const selecionar = "selecionar_skills";

// Catálogo descartável com ganchos para a skill sumir ou mudar entre a leitura e a seleção.
function catalogo(t) {
  const real = criarSkillsVideo({ pasta: pastaTemporaria(t), incluirCinetic: true });
  const estado = { sumiu: false, mudou: false };
  const skillsVideo = new Proxy(real, { get: (o, k) => k === "detalhes"
    ? id => { const d = o.detalhes(id); return !d || estado.sumiu ? undefined : estado.mudou ? { ...d, licenca: "MIT-0" } : d; }
    : typeof o[k] === "function" ? o[k].bind(o) : o[k] });
  return { skillsVideo, estado, real };
}
function montar(ia, { skillsVideo, recursosProducao } = {}) {
  const ads = criarAdsStore();
  const eventos = [];
  const acoes = criarAcoes({ ads, skillsVideo, recursosProducao, emitir: () => assert.fail("Sem navegação") });
  let erro;
  const conversa = criarConversa({ ads, acoes, skillsVideo, recursosProducao, rodarIa: async a => {
    try { await ia({ ...a, agir: (nome, args) => conversa.executarAcao(a.token, nome, args) }); }
    catch (e) { erro = e; throw e; }
    return { ia: "teste", texto: "Pronto." };
  } });
  conversa.assinar(e => eventos.push(structuredClone(e)));
  async function turno(args) {
    erro = undefined;
    const fim = new Promise(resolve => {
      const sair = conversa.assinar(e => { if (e.tipo === "turno" && e.fase === "fim") { sair(); resolve(); } });
    });
    conversa.enviar(args);
    await fim;
    if (erro) throw erro;
    return conversa.estado().mensagens.at(-1);
  }
  return { ads, conversa, turno, eventos };
}
const lerFicha = (agir, id) => agir("ler_skill", { id });
const aceitas = m => m.atividades.filter(a => a.nome === selecionar && a.ok);

test("só fichas consultadas da primeira página no próprio turno podem ser selecionadas, e o recibo expõe só o necessário", async t => {
  const { skillsVideo, real } = catalogo(t);
  const resultados = [];
  let seguinte;
  const { conversa, turno, eventos } = montar(async ({ agir, ferramentas, partes }) => {
    assert.ok(ferramentas.includes(selecionar));
    if (partes.mensagem === "De novo") { seguinte = await agir(selecionar, escolha()); return; }
    resultados.push(await agir(selecionar, escolha()));
    await agir("buscar_skills", { busca: "cinetic" });
    resultados.push(await agir(selecionar, escolha()));
    await agir("ler_skill", { id: "cinetic-studio", arquivo: "references/effects.md" });
    resultados.push(await agir(selecionar, escolha()));
    await agir("ler_skill", { id: "cinetic-studio", inicio: 5 });
    resultados.push(await agir(selecionar, escolha()));
    await lerFicha(agir, "cinetic");
    resultados.push(await agir(selecionar, escolha()));
    await lerFicha(agir, "cinetic-studio");
    resultados.push(await agir(selecionar, { escolhas: [{ id: "cinetic-studio", uso }, { id: "cinetic", uso: outro }] }));
  }, { skillsVideo });
  const m = await turno({ texto: "Faça uma vinheta" });
  assert.deepEqual(resultados.map(r => r.ok), [false, false, false, false, false, true]);
  for (const r of resultados.slice(0, 5)) assert.match(r.erro, /ler_skill/);
  const [a, ...resto] = aceitas(m);
  assert.equal(resto.length, 0);
  assert.deepEqual(Object.keys(a).sort(), ["automatica", "id", "nome", "ok", "quando", "referencias", "rotulo"]);
  assert.equal(new Date(a.quando).toISOString(), a.quando);
  assert.equal(a.rotulo, "Selecionando skills");
  assert.equal(a.automatica, true);
  const [studio, guia] = vincularSkills(real, ["cinetic-studio", "cinetic"]);
  assert.deepEqual(a.referencias, [
    { id: "cinetic-studio", nome: studio.nome, revisao: studio.revisao, licenca: studio.licenca, uso },
    { id: "cinetic", nome: guia.nome, revisao: guia.revisao, licenca: guia.licenca, uso: outro }]);
  assert.ok(m.atividades.filter(x => x.nome === selecionar && !x.ok).every(x => !("referencias" in x) && !("automatica" in x)));
  const ficha = real.detalhes("cinetic-studio").texto.split("\n").find(l => l.length > 80).slice(0, 60);
  const publico = JSON.stringify([conversa.estado(), eventos.filter(e => e.tipo !== "texto")]);
  assert.equal(publico.includes(JSON.stringify(ficha).slice(1, -1)), false);
  // Uma leitura anterior não vale para a mensagem seguinte.
  await turno({ texto: "De novo" });
  assert.equal(aceitas(conversa.estado().mensagens.at(-1)).length, 0);
  assert.equal(seguinte.ok, false);
});

test("o uso é uma frase curta e simples; um recusado não gasta a seleção", async t => {
  const { skillsVideo, real } = catalogo(t);
  const trecho = real.detalhes("cinetic-studio").texto.replace(/\s+/g, " ").slice(400, 470);
  const ruins = ["", "   ", "a ".repeat(81), "<b>negrito</b>", "Ver https://exemplo.org/x", "Ver www.exemplo.org",
    "Abrir C:\\Users\\a\\x.mp4", "Usar /etc/passwd", "Usar ../x", "linha um\nlinha dois", "com\ttab", "Chave sk-abcdefghijklmnop1234",
    "senha: 12345", "a".repeat(40), trecho];
  const respostas = [];
  const { turno } = montar(async ({ agir }) => {
    await lerFicha(agir, "cinetic-studio");
    await lerFicha(agir, "cinetic");
    for (const u of ruins) respostas.push(await agir(selecionar, escolha("cinetic-studio", u)));
    for (const mau of [7, null, { uso }, [], { escolhas: [] }, { escolhas: [{ id: "cinetic-studio" }] },
      { escolhas: [{ id: "cinetic-studio", uso, texto: "extra" }] }, { escolhas: [{ id: "../x", uso }] },
      { escolhas: [{ id: "cinetic-studio", uso }, { id: "cinetic-studio", uso }] },
      { escolhas: ["a", "b", "c", "d"].map(id => ({ id, uso })) }, { escolhas: [{ id: "cinetic-studio", uso: 4 }] }])
      respostas.push(await agir(selecionar, mau));
    respostas.push(await agir(selecionar, escolha("cinetic-studio", uso)));
  }, { skillsVideo });
  const m = await turno({ texto: "Vinheta" });
  assert.equal(respostas.at(-1).ok, true, JSON.stringify(respostas.at(-1)));
  assert.deepEqual(respostas.slice(0, -1).filter(r => r.ok), []);
  assert.equal(aceitas(m).length, 1);
});

test("a seleção é atômica por turno: repetir igual não duplica e declarar outra é recusado, inclusive em paralelo", async t => {
  const { skillsVideo } = catalogo(t);
  let repetida, diferente, par;
  const { turno, conversa } = montar(async ({ agir, partes }) => {
    await lerFicha(agir, "cinetic-studio");
    await lerFicha(agir, "cinetic");
    if (partes.mensagem === "Um") {
      assert.ok((await agir(selecionar, escolha())).ok);
      repetida = await agir(selecionar, escolha());
      diferente = await agir(selecionar, escolha("cinetic", outro));
    } else par = await Promise.all([agir(selecionar, escolha()), agir(selecionar, escolha("cinetic", outro))]);
  }, { skillsVideo });
  const um = await turno({ texto: "Um" });
  assert.equal(repetida.ok, true);
  assert.equal(diferente.ok, false);
  assert.match(diferente.erro, /neste turno/);
  assert.equal(um.atividades.filter(a => a.nome === selecionar).length, 2);
  assert.equal(aceitas(um).length, 1);
  const dois = await turno({ texto: "Dois" });
  assert.deepEqual(par.map(r => r.ok).sort(), [false, true]);
  assert.equal(aceitas(dois).length, 1);
  assert.equal(conversa.estado().turno, null);
});

test("com anexos da pessoa só vale a seleção dentro deles, e a seleção nunca vira vínculo nem poder", async t => {
  const { skillsVideo } = catalogo(t);
  const resultados = [];
  const nomes = [];
  const { conversa, turno, ads } = montar(async ({ agir, ferramentas }) => {
    nomes.push(ferramentas);
    assert.equal(ferramentas.includes("buscar_skills"), false);
    await assert.rejects(agir("buscar_skills", {}), status(403));
    await assert.rejects(lerFicha(agir, "cinetic-studio"), status(403));
    await lerFicha(agir, "cinetic");
    resultados.push(await agir(selecionar, { escolhas: [{ id: "cinetic-studio", uso }, { id: "cinetic", uso: outro }] }));
    resultados.push(await agir(selecionar, escolha()));
    resultados.push(await agir(selecionar, escolha("cinetic", outro)));
  }, { skillsVideo, recursosProducao: { skills: true } });
  const antes = ads.exportar();
  const m = await turno({ texto: "Vinheta", skills: ["cinetic"] });
  assert.deepEqual(resultados.map(r => r.ok), [false, false, true]);
  assert.match(resultados[0].erro, /anexad/);
  assert.match(resultados[1].erro, /anexad/);
  const [a] = aceitas(m);
  assert.equal(a.automatica, false);
  assert.deepEqual(a.referencias.map(r => r.id), ["cinetic"]);
  assert.deepEqual(conversa.estado().mensagens.find(x => x.quem === "voce").skills.map(s => s.id), ["cinetic"]);
  assert.deepEqual(ads.exportar(), antes);
  // Sem anexo ou com uma skill sem a operação, escolher não libera aplicar_skill.
  const sem = montar(async ({ agir, ferramentas }) => {
    await lerFicha(agir, "cinetic-studio");
    assert.ok((await agir(selecionar, escolha())).ok);
    assert.equal(ferramentas.includes("aplicar_skill"), false);
    await assert.rejects(agir("aplicar_skill", { id: "novo", skill: "cinetic-studio", operacao: "efeito", cenaId: "c1", efeito: "foco" }), status(403));
  }, { skillsVideo, recursosProducao: { skills: true } });
  await sem.turno({ texto: "Vinheta" });
  assert.equal(nomes.length, 1);
});

test("skills:[] desliga a seleção e a resposta a um cartão preserva isso", async t => {
  const { skillsVideo } = catalogo(t);
  const vistos = [];
  const { conversa, turno } = montar(async ({ agir, ferramentas, partes }) => {
    vistos.push([partes.mensagem, ferramentas.includes(selecionar), partes.referencias]);
    if (partes.mensagem === "Vinheta") await agir("perguntar", cartao);
    else {
      await assert.rejects(lerFicha(agir, "cinetic-studio"), status(403));
      await assert.rejects(agir(selecionar, escolha()), status(403));
    }
  }, { skillsVideo, recursosProducao: { skills: true } });
  const pergunta = (await turno({ texto: "Vinheta", skills: [] })).atividades.at(-1);
  assert.equal(pergunta.referenciasDesligadas, true);
  assert.equal(conversaValida(conversa.exportar()), true);
  await turno({ texto: "Vinil", respostaA: pergunta.id });
  assert.deepEqual(vistos, [["Vinheta", false, "sem"], ["Vinil", false, "sem"]]);
  const copia = montar(async () => {}, { skillsVideo, recursosProducao: { skills: true } });
  copia.conversa.importar(conversa.exportar());
  assert.equal(copia.conversa.estado().mensagens.find(x => x.quem === "ia").atividades.at(-1).referenciasDesligadas, true);
});

test("a skill que sai ou muda entre a leitura e a seleção é recusada, inclusive a anexada", async t => {
  for (const [campo, extra] of [["sumiu", {}], ["mudou", {}], ["mudou", { skills: ["cinetic-studio"] }]]) {
    const { skillsVideo, estado } = catalogo(t);
    let r;
    const { turno } = montar(async ({ agir }) => {
      await lerFicha(agir, "cinetic-studio");
      estado[campo] = true;
      r = await agir(selecionar, escolha());
      estado[campo] = false;
      assert.ok((await agir(selecionar, escolha())).ok);
    }, { skillsVideo, recursosProducao: { skills: true } });
    const m = await turno({ texto: "Vinheta", ...extra });
    assert.equal(r.ok, false);
    assert.match(r.erro, /saiu da biblioteca ou mudou/);
    assert.equal(aceitas(m).length, 1);
  }
});

test("a seleção funciona no chat comum, em Ask, Plan, briefing e leitura, sem editar nada", async t => {
  const { skillsVideo } = catalogo(t);
  let feitas = 0;
  const { turno, ads } = montar(async ({ agir, ferramentas, partes }) => {
    assert.ok(ferramentas.includes(selecionar), JSON.stringify(partes.mensagem));
    assert.equal(partes.referencias, "automaticas");
    await lerFicha(agir, "cinetic-studio");
    assert.ok((await agir(selecionar, escolha())).ok);
    feitas++;
  }, { skillsVideo });
  const antes = ads.exportar();
  for (const op of [{}, { modo: "Ask" }, { modo: "Plan" }, { briefing: true }, { selecao: leitura }])
    await turno({ texto: "Consulte", ...op });
  assert.equal(feitas, 5);
  assert.deepEqual(ads.exportar(), antes);
});

test("com uma abertura marcada a seleção segue possível e não amplia o que se pode editar", async t => {
  const { skillsVideo } = catalogo(t);
  const roteiro = { nome: "Teste", hookPhrase1: "Capacete", hookPhrase2: "novo", midLabel1: "Olha", midLabel2: "a oferta", barraTexto: "Veja o grupo" };
  const { conversa, turno, ads } = montar(async ({ agir, partes, ferramentas }) => {
    if (partes.mensagem === "Lote") return agir("criar_roteiros", { roteiros: [roteiro, roteiro] });
    assert.ok(ferramentas.includes(selecionar));
    await lerFicha(agir, "cinetic-studio");
    assert.ok((await agir(selecionar, escolha())).ok);
    assert.equal((await agir("editar_variacao", { id: "ad-07", mudancas: { hookPhrase1: "Outra" } })).ok, false);
  }, { skillsVideo });
  const lote = await turno({ texto: "Lote" });
  const alvo = { id: "ad-06", mensagemId: lote.id, versao: conversa.estado().quadros["ad-06"].versao };
  const antes = ads.exportar();
  const m = await turno({ texto: "Ajuste a abertura", opcao: alvo });
  assert.equal(aceitas(m).length, 1);
  assert.deepEqual(ads.exportar(), antes);
});

test("sem biblioteca a ação não existe e a IA é avisada de que não há referências", async () => {
  let visto;
  const { turno, conversa } = montar(async ({ ferramentas, partes }) => { visto = [ferramentas.includes(selecionar), partes.referencias]; });
  await turno({ texto: "Oi" });
  assert.deepEqual(visto, [false, "sem"]);
  await assert.rejects(conversa.executarAcao("antigo", selecionar, escolha()), status(403));
});

test("a declaração de referências cobre produção, retomada e anexos", async t => {
  const { skillsVideo } = catalogo(t);
  const vistos = [];
  const { conversa, turno } = montar(async ({ agir, partes }) => {
    vistos.push(partes.referencias);
    if (partes.mensagem === "Vinheta") await agir("planejar_producao", pedidoOrbital());
  }, { skillsVideo, recursosProducao: { direcao: true, skills: true } });
  await turno({ texto: "Vinheta", producao: true });
  const { producaoId, revisao } = conversa.lerProducao();
  await turno({ texto: "Ajuste", retomar: { producaoId, revisao } });
  await turno({ texto: "Ajuste", retomar: { producaoId, revisao: conversa.lerProducao().revisao }, skills: [] });
  await turno({ texto: "Ajuste", retomar: { producaoId, revisao: conversa.lerProducao().revisao }, skills: ["cinetic"] });
  assert.deepEqual(vistos, ["automaticas", "automaticas", "sem", "anexadas"]);
});

test("durante uma revisão do rascunho a seleção usa as fichas da biblioteca", async t => {
  const { skillsVideo } = catalogo(t);
  const { turno, ads } = montar(async ({ agir, ferramentas }) => {
    assert.ok(ferramentas.includes(selecionar));
    await lerFicha(agir, "cinetic-studio");
    assert.ok((await agir(selecionar, escolha())).ok);
  }, { skillsVideo });
  const { id, versao, plano, nome } = abrirVideo(ads, "novo");
  const m = await turno({ texto: "Ajuste", edicao: { id, versao, plano: structuredClone(plano), nome } });
  assert.equal(aceitas(m).length, 1);
});

test("um turno cancelado ou antigo não registra seleção", async t => {
  const { skillsVideo } = catalogo(t);
  let token, c;
  const { conversa, turno } = montar(async ({ agir, token: tk }) => {
    token = tk;
    await lerFicha(agir, "cinetic-studio");
    conversa.cancelar();
    await assert.rejects(agir(selecionar, escolha()), status(403));
  }, { skillsVideo });
  c = conversa;
  const m = await turno({ texto: "Vinheta" });
  assert.equal(aceitas(m).length, 0);
  await assert.rejects(c.executarAcao(token, selecionar, escolha()), status(403));
});

test("o recibo persiste e dados ilegíveis saem sem perder a conversa", async t => {
  const { skillsVideo } = catalogo(t);
  const { conversa, turno } = montar(async ({ agir }) => {
    await lerFicha(agir, "cinetic-studio");
    await agir(selecionar, escolha());
  }, { skillsVideo });
  await turno({ texto: "Vinheta" });
  const bom = conversa.exportar();
  const a = bom.mensagens.at(-1).atividades.find(x => x.nome === selecionar && x.ok);
  const valido = a.referencias[0];
  conversa.importar(structuredClone(bom));
  assert.deepEqual(aceitas(conversa.estado().mensagens.at(-1))[0].referencias, a.referencias);
  const ruins = [[{ ...valido, texto: "ficha inteira" }], [{ ...valido, uso: "<b>x</b>" }], [{ ...valido, id: "../x" }],
    [{ ...valido, nome: "<x>" }], [{ ...valido, licenca: 3 }], [valido, valido], Array(4).fill(valido), [], "x", [null], [{ id: valido.id }]];
  for (const referencias of ruins) {
    const d = structuredClone(bom);
    Object.assign(d.mensagens.at(-1).atividades.find(x => x.nome === selecionar), { referencias });
    assert.equal(conversaValida(d), true);
    conversa.importar(d);
    const [voce, ia] = conversa.estado().mensagens;
    assert.equal(voce.texto, "Vinheta");
    const x = ia.atividades.find(y => y.nome === selecionar);
    assert.equal("referencias" in x, false, JSON.stringify(referencias));
    assert.equal("automatica" in x, false);
  }
  const d = structuredClone(bom);
  Object.assign(d.mensagens.at(-1).atividades.find(x => x.nome === selecionar), { automatica: "sim" });
  assert.equal("automatica" in limparAnexos(d.mensagens).mensagens.at(-1).atividades.find(x => x.nome === selecionar), false);
  assert.equal(lerReferencias([valido])?.length, 1);
  assert.equal(lerReferencias([{ ...valido, extra: 1 }]), null);
});

test("o uso rejeita cópia da ficha e aceita uma paráfrase", () => {
  const ficha = "Escolha uma única mudança visível nos dois primeiros segundos e mantenha o mesmo exemplo até o resultado final.";
  assert.equal(usoValido("Escolha uma única mudança visível nos dois primeiros segundos", ficha), false);
  assert.equal(usoValido("Abrir com uma mudança visível logo no início", ficha), true);
  assert.equal(usoValido("Abrir com ênfase e depois seguir o ritmo", ""), true);
});

test("sem contexto de conversa a ação recusa e orienta", async t => {
  const { skillsVideo } = catalogo(t);
  const acoes = criarAcoes({ ads: criarAdsStore(), skillsVideo, emitir: () => {} });
  assert.ok(acoes.lista().some(a => a.nome === selecionar));
  const r = await acoes.executar(selecionar, escolha());
  assert.equal(r.ok, false);
  assert.match(r.erro, /conversa/);
  assert.match((await acoes.executar(selecionar, { escolhas: [] })).erro, /escolhas/);
  assert.equal(acoes.rotulo(selecionar, {}), "Selecionando skills");
  assert.equal(acoes.lista().find(a => a.nome === selecionar).tipo, "leitura");
});

test("a remoção explícita continua valendo ao reabrir o ponto e cede a uma escolha nova", async t => {
  const {skillsVideo} = catalogo(t);
  for(const removerNaCriacao of [false,true]) {
    const recebidas = [];
    const montarChat = () => montar(async ({agir, partes, ferramentas}) => {
      recebidas.push(partes.referencias);
      if(partes.referencias==="sem") {
        for (const nome of ["buscar_skills","ler_skill",selecionar]) {
          assert.ok(!ferramentas.includes(nome),nome);
          await assert.rejects(agir(nome,{}),status(403));
        }
      }
      if (partes.mensagem==="Vinheta") assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);
    },{skillsVideo,recursosProducao:{direcao:true,skills:true}});
    let chat=montarChat();
    function continuar(skills) {
      const {producaoId,revisao} = chat.conversa.lerProducao();
      return chat.turno({texto:"Ajuste",retomar:{producaoId,revisao},skills});
    }
    await chat.turno({texto:"Vinheta",producao:true,skills:removerNaCriacao?[]:["cinetic"]});
    if (!removerNaCriacao) await continuar([]);
    const salvo=structuredClone(chat.conversa.exportar());
    chat=montarChat();
    chat.conversa.importar(salvo);
    await continuar();
    await continuar(["cinetic"]);
    await continuar();
    assert.deepEqual(recebidas,[...(removerNaCriacao?[]:["anexadas"]),"sem","sem","anexadas","anexadas"]);
  }
});

test("a seleção usa a versão efetivamente lida e não a de uma segunda consulta implícita",async t=>{
  const {real}=catalogo(t);
  const original={...real.detalhes("cinetic"),integrado:false};
  let leu=0;
  const skillsVideo={...real,detalhes(id){
    if(id!=="cinetic")return real.detalhes(id);
    leu++;
    return leu===1?original:{...original,texto:"Revisão nova"};
  }};
  const {turno}=montar(async({agir})=>{
    const r=await lerFicha(agir,"cinetic");
    assert.ok(r.ok);
    const tentativa=await agir(selecionar,escolha("cinetic",outro));
    assert.equal(tentativa.ok,false);
    assert.match(tentativa.erro,/mudou/);
    await lerFicha(agir,"cinetic");
    assert.equal((await agir(selecionar,escolha("cinetic",outro))).ok,true);
  },{skillsVideo});
  const m=await turno({texto:"Corte fluido"});
  assert.equal(aceitas(m).length,1);
  assert.equal(leu,4);
});

test("uma repetição só vale para o mesmo pedido completo e a resposta não altera o histórico", async t=>{
  const {skillsVideo}=catalogo(t);
  const {turno}=montar(async({agir})=>{
    await lerFicha(agir,"cinetic-studio");
    const r=await agir(selecionar,escolha());
    assert.ok(r.ok);
    assert.equal((await agir(selecionar,{...escolha(),extra:"x"})).ok,false);
    assert.equal((await agir(selecionar,{escolhas:[{...escolha().escolhas[0],extra:"x"}]})).ok,false);
    r.dados.referencias[0].uso="Alterado";
    const repetida=await agir(selecionar,escolha());
    assert.equal(repetida.dados.referencias[0].uso,uso);
  },{skillsVideo});
  const m=await turno({texto:"Texto"});
  assert.equal(aceitas(m).length,1);
  assert.equal(aceitas(m)[0].referencias[0].uso,uso);
});

test("uma técnica da IA não vira anexo da pessoa ao retomar, nem impede novas consultas", async t => {
  const { skillsVideo } = catalogo(t);
  const recursosProducao = { direcao:true, skills:true };
  const recibo = { id:"novo", skill:"cinetic-studio", operacao:"efeito", cenaId:"c2", efeito:"foco" };
  const chat = montar(async ({agir}) => {
    assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);
    assert.ok((await agir("aplicar_skill",recibo)).ok);
  }, {skillsVideo,recursosProducao});
  await chat.turno({texto:"Nova cena",producao:true});
  const reaberto = montar(async ({agir,partes,ferramentas}) => {
    const livre = partes.mensagem === "Rever";
    assert.equal(partes.referencias,livre ? "automaticas" : "anexadas");
    assert.equal(ferramentas.includes("buscar_skills"),livre);
    assert.equal(ferramentas.includes("aplicar_skill"),true);
    assert.equal(partes.contexto.includes("<skills-anexadas>"),!livre);
    const id = livre ? "cinetic" : "cinetic-studio";
    if (livre) assert.ok((await agir("buscar_skills", {})).ok);
    await lerFicha(agir,id);
    const r = await agir(selecionar,escolha(id,uso));
    assert.equal(r.dados.automatica,livre);
  },{skillsVideo,recursosProducao});
  reaberto.conversa.importar(chat.conversa.exportar());
  const retomar=()=>{const {producaoId,revisao}=reaberto.conversa.lerProducao();return {producaoId,revisao};};
  await reaberto.turno({texto:"Rever",retomar:retomar()});
  assert.equal(reaberto.conversa.estado().mensagens.at(-2).skills,undefined);
  // Anexar de propósito o mesmo kit muda a atribuição, sem alterar o efeito já aplicado.
  await reaberto.turno({texto:"Com o kit",retomar:retomar(),skills:["cinetic-studio"]});
  await reaberto.turno({texto:"Repetir",retomar:retomar()});
  assert.deepEqual(reaberto.conversa.lerProducao().recibos,chat.conversa.lerProducao().recibos);
});

test("restaurar a pesquisa no ponto recupera a consulta sem habilitar o efeito automático", async t => {
  const { skillsVideo } = catalogo(t);
  const {turno,conversa}=montar(async ({agir,partes,ferramentas}) => {
    if (partes.mensagem === "Início") { await agir("planejar_producao",pedidoOrbital()); return; }
    assert.equal(partes.referencias,"automaticas");
    assert.ok(ferramentas.includes("buscar_skills"));
    assert.equal(ferramentas.includes("aplicar_skill"),false);
  },{skillsVideo,recursosProducao:{direcao:true,skills:true}});
  await turno({texto:"Início",producao:true,skills:[]});
  const retomar=()=>{const {producaoId,revisao}=conversa.lerProducao();return {producaoId,revisao};};
  const op={texto:"Rever",restaurarReferencias:true};
  for(const dados of [op,{...op,retomar:retomar(),skills:[]},{...op,retomar:retomar(),restaurarReferencias:"true"}])
    assert.throws(()=>conversa.enviar(dados),status(400));
  await turno({...op,retomar:retomar()});
  await turno({texto:"De novo",retomar:retomar()});
  assert.equal(conversa.lerProducao().referenciasDesligadas,undefined);
});

test("uma barra em texto de direção não autoriza expor caminhos na escolha", () => {
  for (const frase of ["Ritmo 2D/3D na abertura", "Destacar preço e/ou prazo com bandas", "Equilibrar luz/sombra.", "Cortar em 1/2 segundo."])
    assert.equal(usoValido(frase), true, frase);
  for (const frase of ["Em ./a", "Usar ../b", "Usar /tmp", "Ler /home/usuario", "Ver ~/docs", "Ler C:/dados", "Ler pasta/guia.md",
    "Ver docs/estilos/cena", "Abrir www.exemplo.org/x", "Ver exemplo.org/doc", "Veja https://exemplo.org", "Ler C:\\dados", "Abrir //pasta",
    "Com <b>HTML</b>", "Ver /etc/passwd", "Iniciar com file:///teste", "Usar pasta/segredo.json"])
    assert.equal(usoValido(frase), false, frase);
});

for (const ativa of [true, false]) {
  test("reativar pesquisa com técnica automática preserva a origem, operação " + (ativa ? "ativa" : "desligada"), async t => {
    const {skillsVideo} = catalogo(t);
    const origem = montar(async ({agir}) => {
      assert.ok((await agir("planejar_producao", pedidoOrbital())).ok);
      assert.ok((await agir("aplicar_skill", {id:"novo", skill:"cinetic-studio", operacao:"efeito", cenaId:"c2", efeito:"foco"})).ok);
    }, {skillsVideo, recursosProducao:{direcao:true, skills:true}});
    await origem.turno({texto:"Primeiro pedido", producao:true});
    const ponto = origem.conversa.lerProducao();
    assert.equal(ponto.tecnicaAutomatica,true);
    const chat = montar(async ({agir,ferramentas,partes}) => {
      const livre = partes.mensagem !== "Sem consulta";
      assert.equal(partes.referencias, livre ? "automaticas" : "sem");
      assert.equal(ferramentas.includes("buscar_skills"), livre);
      assert.equal(ferramentas.includes("aplicar_skill"), ativa && livre);
      if (livre) {
        assert.equal((await lerFicha(agir,"cinetic")).ok,true);
        assert.equal((await agir(selecionar,escolha("cinetic",outro))).dados.automatica,true);
      }
    }, {skillsVideo,recursosProducao:{direcao:true, skills:ativa}});
    chat.conversa.importar(origem.conversa.exportar());
    const retomar = () => { const {producaoId,revisao} = chat.conversa.lerProducao(); return {producaoId,revisao}; };
    for (const extra of [{}, {restaurarReferencias:true}, {}]) {
      await chat.turno({texto:"Ajustar", retomar:retomar(), ...extra});
      const p = chat.conversa.lerProducao();
      assert.equal(p.tecnicaAutomatica, true);
      assert.deepEqual(p.vinculos,ponto.vinculos);
      assert.deepEqual(p.recibos,ponto.recibos);
      assert.equal(chat.conversa.estado().mensagens.at(-2).skills, undefined);
    }
    await chat.turno({texto:"Sem consulta",retomar:retomar(),skills:[]});
    await chat.turno({texto:"Sem consulta",retomar:retomar()});
    assert.equal(chat.conversa.lerProducao().referenciasDesligadas,true);
    assert.deepEqual(chat.conversa.lerProducao().recibos,ponto.recibos);
  });
}
