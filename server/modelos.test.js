import test from "node:test";
import assert from "node:assert/strict";
import { chaveModelo, escolherModelo, opcoesDoChat, resultadosDaBusca } from "../interface/src/studio/modelos.js";

const conta = (id, nome) => ({ id, tipo: id.split("~")[0], nome, instalada: true, logada: true, metodo: "assinatura" });
const contas = {
  config: { claude: { acesso: "conta" } },
  ias: [conta("codex", "Codex"), conta("claude", "Claude"), conta("gemini", "Antigravity"),
    conta("gemini~0000000000000001", "Estúdio 2")],
};
const gemini = [{ id: "gemini-4-neon", nome: "Gemini 4 Neon", esforcos: ["high"] }];
const listas = {
  claude: ["Sonnet 5.5", "Opus 5.5", "Haiku 5.5", "Claude Fable 5.2"].map((nome, i) => ({ id: "modelo-" + i, nome, esforcos: [] })),
  codex: [{ id: "gpt-6.3-astra", nome: "GPT-6.3 Astra", esforcos: ["persistent"], rapido: true }],
  gemini, "gemini~0000000000000001": gemini,
};
const opcoes = opcoesDoChat(contas, listas);
const favoritos = [chaveModelo(opcoes[2]), chaveModelo(opcoes[0])];

test("o seletor conserva os nomes dos modelos e mostra apenas favoritos escolhidos pelo usuário", () => {
  assert.equal(opcoes[0].nome, "GPT-6.3 Astra");
  assert.deepEqual(resultadosDaBusca(opcoes, favoritos, "favoritos", "").map(o => o.nome),
    ["Claude Opus 5.5", "GPT-6.3 Astra"]);
  assert.deepEqual(resultadosDaBusca(opcoes, [], "favoritos", ""), []);
  assert.deepEqual(resultadosDaBusca(opcoes, [], "todos", ""), opcoes);
});

test("a busca atravessa provedores, distingue dois perfis da mesma família e ignora acentos", () => {
  const itens = resultadosDaBusca(opcoes, favoritos, "todos", "estudio 2 neon");
  assert.equal(itens.length, 1);
  assert.equal(itens[0].ia, "gemini~0000000000000001");
  assert.equal(resultadosDaBusca(opcoes, favoritos, "todos", "Gemini").length, 2);
  assert.equal(resultadosDaBusca(opcoes, favoritos, "favoritos", "Gemini").length, 0);
  assert.equal(resultadosDaBusca(opcoes, favoritos, "gemini", "neon").length, 1);
  assert.equal(resultadosDaBusca(opcoes, favoritos, "gemini", "")[0].ia, "gemini");
});

test("trocar de conta mantém somente leitura e descarta Fast e raciocínio incompatível", () => {
  const atual = { ia: "codex", modelo: "gpt-6.3-astra", esforco: "persistent", velocidade: "fast", permissao: "leitura" };
  assert.deepEqual(escolherModelo(atual, opcoes[0]), atual);
  assert.deepEqual(escolherModelo(atual, opcoes.at(-1)),
    { ia: "gemini~0000000000000001", modelo: "gemini-4-neon", esforco: "", permissao: "leitura" });
});

test("não exibe modelos de contas desligadas, desconectadas ou trocando de login", () => {
  const indisponiveis = structuredClone(contas);
  indisponiveis.ias[0].ativo = false;
  indisponiveis.ias[1].desconectada = true;
  indisponiveis.login = "gemini";
  const visiveis = opcoesDoChat(indisponiveis, listas);
  assert.deepEqual(visiveis.map(v => v.ia), ["gemini~0000000000000001"]);
  assert.deepEqual(resultadosDaBusca(visiveis, favoritos, "favoritos", ""), []);
});
