import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { importar } from "../scripts/importar-skills-video.mjs";
import { apiTeste, pastaTemporaria } from "./apoioTeste.js";
import { caminhoDe, destinos, PADROES } from "../interface/src/telas/rotas.js";
import { casar, temTela } from "../interface/src/rota.js";
import { decisaoPendente, comAnexos } from "../interface/src/studio/briefing.js";

test("Conversa, Campanhas e rotas antigas têm destinos sem colisões", () => {
  assert.equal(new Set(PADROES).size, PADROES.length);
  assert.equal(caminhoDe("conversa"), "/");
  assert.equal(caminhoDe("campanhas"), "/campanhas");
  assert.equal(caminhoDe("editor", "ad-02"), "/ads/editor/ad-02");
  assert.throws(() => caminhoDe("constructor"));
  for (const nome of Object.keys(destinos)) assert.ok(temTela(caminhoDe(nome)), nome);
  for (const path of ["/chat", "/editor", "/editor/ad-02", "/estilos?criativo=ad-01", "/ads/conexoes",
    "/conexoes", "/fila", "/configuracoes/instrucoes", "/ads/higgsfield", "/higgsfield"]) {
    assert.ok(temTela(path), path);
  }
  assert.ok(!temTela("/rota-inexistente"));
  assert.equal(casar("/editor/:id", "/editor/%zz"), null);
  assert.deepEqual(casar("/editor/:id?", "/editor"), { id: undefined });
  assert.deepEqual(casar("/editor/:id", "/editor/um%20dois"), { id: "um dois" });
});

test("um cartão só aparece se o último turno da IA concluiu uma chamada de decisão", () => {
  assert.equal(decisaoPendente({ quem: "voce", texto: "Quero um vídeo" }), undefined);
  assert.equal(decisaoPendente({ quem: "ia", texto: "Quer um vídeo?" }), undefined);
  for (const escolha of [{ pergunta: "Som?", opcoes: ["Com", "Sem"] }, { perguntas: [{ pergunta: "Cor?" }] }]) {
    const acao = { id: "q", escolha, ok: true };
    const m = { quem: "ia", atividades: [{ ...acao, ok: false }, acao] };
    assert.equal(decisaoPendente(m), acao);
    for (const chave of ["desfeito", "cancelado", "erro"]) assert.equal(decisaoPendente({ ...m, [chave]: true }), undefined);
  }
});

test("chat tem uma assinatura do fluxo mesmo ao alternar entre modos", () => {
  const nomes = ["PainelConversa.jsx", "useConversa.js", "../../App.jsx", "studioApi.js"];
  const texto = nomes.map(nome => readFileSync(new URL("../interface/src/telas/estudio/" + nome, import.meta.url), "utf8")).join("\n");
  assert.equal(texto.match(/new EventSource\(["']\/api\/studio\/chat\/eventos["']\)/g)?.length, 1);
});

test("rotas de skills limitam a listagem e distinguem detalhes, scripts e arquivo ausente", async t => {
  const habilidades = {
    listar: opts => opts,
    detalhes: id => id === "produto" ? { texto: "Uma instrução." } : null,
    script: (id, nome) => id === "produto" && nome === "ajuste" ? { texto: "Exemplo de script" } : null,
  };
  const { api, url } = await apiTeste(t, { skillsVideo: habilidades });
  const r = await api("skills?busca=anima%C3%A7%C3%A3o&offset=-4&limite=1000");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("cache-control"), /no-store/);
  assert.equal(r.headers.get("cross-origin-resource-policy"), "same-origin");
  assert.deepEqual(await r.json(), { busca: "animação", offset: 0, limite: 50 });
  assert.equal((await (await api("skills/produto")).json()).texto, "Uma instrução.");
  assert.equal((await (await api("skills/produto/scripts/ajuste")).json()).texto, "Exemplo de script");
  assert.equal((await api("skills/sem-item")).status, 404);
  assert.equal((await api("skills/produto/scripts/fora")).status, 404);
  assert.equal((await api("skills/produto/scripts/ajuste", {})).status, 404);
  assert.equal((await fetch(url+"/api/ads/skills/produto")).status, 200);
  assert.equal((await api("chat", {texto:"Teste", modo:"outro"})).status, 400);
  assert.equal((await api("chat", {texto:"Teste", respostaA:"inexistente"})).status, 409);
});

test("a biblioteca e a conversa não são disponibilizadas pelo modo rede", async t => {
  const { api } = await apiTeste(t, { aberto: true });
  for (const p of ["skills","skills/nome","skills/nome/scripts/id","chat"]) assert.equal((await api(p)).status, 403);
});

test("erros de armazenamento não revelam detalhes locais", async t => {
  const { api } = await apiTeste(t, { skillsVideo: { listar() { throw Error("caminho privado"); } } });
  const r = await api("skills");
  assert.equal(r.status, 503);
  assert.doesNotMatch(await r.text(), /privado/);
});

test("anexos usam só texto revisado e nome, na ordem escolhida, sem o caminho nem valores do arquivo", () => {
  assert.equal(comAnexos("  Planeje o vídeo.  ", []), "Planeje o vídeo.");
  const a = [{ nome: "cena.srt", texto: " 00:00:01\nAbertura ", caminho: "/privado" },
    { nome: "produto.txt", texto: "Copo de vidro", arquivo: "não incluir" }];
  assert.equal(comAnexos(" Pedido ", a),
    "Pedido\n\nReferência de texto (“cena.srt”)\n00:00:01\nAbertura\n\nReferência de texto (“produto.txt”)\nCopo de vidro");
});

test("a receita encontra a skill no pacote sem expor instruções mesmo com o disco de origem indisponível", async t => {
  const raiz = pastaTemporaria(t);
  const origem = join(raiz, "origem");
  const pastaSkills = join(raiz, "biblioteca");
  const pasta = join(raiz, "reel-feed-nativo-br");
  mkdirSync(origem);
  mkdirSync(pasta);
  writeFileSync(join(origem, "SKILL.md"), "Guia");
  writeFileSync(join(pasta, "SKILL.md"), "---\nname: reel-feed-nativo-br\n---\nSomente na consulta individual.");
  importar({ origem, destino: pastaSkills, proprias: [{ nome: "reel-feed-nativo-br", bloco: "proprias", pasta }] });
  renameSync(pasta, pasta + "-indisponivel");
  const { api } = await apiTeste(t, { pastaSkills, pastasVideo: { biblioteca: origem, skills: pasta, apoio: pasta } });
  const receita = await (await api("estilos/grupo-pov/receita")).json();
  assert.equal(receita.origem.skills[0].presente, true);
  assert.doesNotMatch(JSON.stringify(receita), /Somente na consulta individual/);
  const d = await (await api("skills/" + receita.origem.skills[0].id)).json();
  assert.match(d.texto, /Somente na consulta individual/);
  assert.ok(d.receitas > 0);
  for (const [uso, n] of [["proprias", 2], ["chat", 2], ["consulta", 0], ["ficha", 0], ["scripts", 0]]) {
    assert.equal((await (await api("skills?uso=" + uso)).json()).encontrados, n);
  }
});
