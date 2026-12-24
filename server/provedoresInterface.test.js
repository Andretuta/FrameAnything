import test from "node:test";
import assert from "node:assert/strict";
import { camposDoPerfil, destinoDaConta, editaCampanha, estadoPerfil, mudancasNoPerfil, origemPerfil } from "../interface/src/studio/provedores.js";
import { contaPronta } from "../interface/src/studio/conversaEstado.js";
import { apiTeste, pastaTemporaria } from "./apoioTeste.js";

const codex = {
  id: "codex", tipo: "codex", instalada: true, logada: true, metodo: "assinatura", plano: "Pro 100",
  nome: "Codex", ativo: true, uso: true, cor: "", binario: "",
};
function dados(...outros) {
  return {
    ias: [{ ...codex }, ...outros],
    catalogo: [
      { id: "codex", nome: "Codex", multiplo: true },
      { id: "opencode", nome: "OpenCode", multiplo: false },
    ],
    config: { claude: { acesso: "conta" } }, chaveNoServidor: { claude: false },
  };
}

test("a bancada agrupa perfis pelo acesso real às ferramentas de campanha", () => {
  assert.deepEqual(["claude", "codex", "gemini", "opencode", "kiro", "muse", "pi", "grok"].filter(editaCampanha),
    ["claude", "codex", "gemini"]);
  assert.equal(origemPerfil(codex), "ChatGPT Pro 100");
  assert.equal(origemPerfil({ tipo: "gemini" }), "Gemini · Google");
});

test("o status da linha acompanha a permissão de escolher a conta na conversa", () => {
  const d = dados();
  for (const [campos, mensagem] of [
    [{}, "Conectado"], [{ ativo: false }, "Pausado"], [{ desconectada: true }, "Desconectado"],
    [{ instalada: false }, "Não instalado"], [{ logada: false }, "Sem login"], [{ metodo: "chave" }, "Usa uma chave"],
  ]) {
    d.ias[0] = { ...codex, ...campos };
    assert.equal(estadoPerfil(d, d.ias[0]).texto, mensagem);
    assert.equal(!!contaPronta(d, "codex"), mensagem === "Conectado");
  }
  d.login = "codex";
  assert.equal(estadoPerfil(d, d.ias[0]).texto, "Aguardando login");
  assert.equal(contaPronta(d, "codex"), null);
});

test("outra conta é isolada mesmo quando o perfil principal está desligado", () => {
  const d = dados({ id: "codex~0000000000000001", nome: "Codex 2" });
  assert.equal(destinoDaConta(d, "codex").nome, "Codex 3");
  d.ias[0].desconectada = true;
  assert.equal(destinoDaConta(d, "codex").existente.id, "codex");
  assert.equal(destinoDaConta(d, "codex", true).isolado, true);
  assert.equal(destinoDaConta(d, "codex", true).existente, null);
  assert.equal(destinoDaConta(d, "opencode").isolado, false);
  d.ias.push({ ...codex, id: "opencode", nome: "OpenCode", tipo: "opencode" });
  assert.equal(destinoDaConta(d, "opencode", true).existente.id, "opencode");
});

test("mudar a identificação não envia o executável nem derruba a sessão do chat", async t => {
  const novo = { ...camposDoPerfil(codex), nome: "  Equipe 1 ", cor: "#ef4444" };
  assert.deepEqual(mudancasNoPerfil(novo, codex), { nome: "Equipe 1", cor: "#ef4444" });
  assert.deepEqual(mudancasNoPerfil({ ...camposDoPerfil(codex), binario: "codex" }, { ...codex, comando: "codex" }), {});
  const sessoes = [];
  const { api } = await apiTeste(t, { pastaDados: pastaTemporaria(t), adaptadores: {
    codex: {
      estado: async () => codex, modelos: async () => [{ id: "teste", nome: "Teste" }],
      rodar: async ({ sessaoId }) => { sessoes.push(sessaoId); return { texto: "ok", sessaoId: "sessao1" }; },
    },
  } });
  const enviar = () => api("chat", { texto: "exemplo", selecao: { ia: "codex", modelo: "teste", esforco: "" } });
  assert.equal((await enviar()).status, 202);
  // Um cliente antigo também pode mandar o formulário inteiro sem trocar o programa.
  assert.ok((await api("ias/perfis", { acao: "editar", id: "codex", campos: novo })).ok);
  assert.equal((await enviar()).status, 202);
  assert.deepEqual(sessoes, [undefined, "sessao1"]);
});

test("salvar sem conectar não adota um login do programa nem depois de reiniciar", async t => {
  const opcoes = { pastaDados: pastaTemporaria(t), adaptadores: {
    codex: { estado: async () => codex, modelos: async () => [{ id: "teste", nome: "Teste" }] },
  } };
  const a = await apiTeste(t, opcoes);
  const criacao = await a.api("ias/perfis", { acao: "criar", id: "codex", campos: { nome: "Equipe" }, conectar: false });
  assert.ok(criacao.ok);
  const { id } = await criacao.json();
  const contas = async atual => (await atual.api("ias")).json();
  const dados = await contas(a);
  assert.ok(contaPronta(dados, "codex"));
  assert.equal(contaPronta(dados, id), null);
  assert.equal(dados.ias.find(p => p.id === id).desconectada, true);
  a.router.fechar();
  const b = await apiTeste(t, opcoes);
  assert.equal(contaPronta(await contas(b), id), null);
  assert.deepEqual((await (await b.api("ias/" + id + "/modelos")).json()).modelos, []);
  assert.ok((await b.api("ias/" + id + "/entrar", {})).ok);
  assert.ok(contaPronta(await contas(b), id));
});
