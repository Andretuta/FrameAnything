import test from "node:test";
import assert from "node:assert/strict";
import { criarHiggsfield, adaptarModelo } from "./higgsfield.js";
import { cofreDeTeste, listaDeTeste } from "../../scripts/apoio-midia.mjs";

const pedido = { descricao: "Uma bicicleta azul sob a luz do dia.", modelo: "auto", formato: "9:16", duracao: 5 };

function montar(opcoes = {}) {
  const cofre = opcoes.cofre || cofreDeTeste();
  const registros = [];
  let agora = 1, ativo = true;
  const oauth = {
    token: async renovar => { if (!ativo) throw new Error(); return renovar ? "renovado" : "inicial"; },
    situacao: async () => ({ configurado: ativo }), cancelar() {}, async sair() { ativo = false; },
  };
  const abrir = async token => ({
    ferramentas: new Set(["balance", "models_explore", "estimate_video_cost", "generate_video", "job_status"]),
    fechar() {},
    async chamar(nome, args) {
      registros.push({ nome, args, token });
      if (opcoes[nome]) return opcoes[nome](args, token);
      if (nome === "balance") return { credits: 100 };
      if (nome === "models_explore") return listaDeTeste;
      if (nome === "estimate_video_cost") return {
        quote_ref: "cotacao-privada", cost: { credits: 31, credits_exact: 31.8 },
        adjustments: { "params.model": { used: "oficina" }, "params.duration": { used: 10 }, "params.aspect_ratio": { used: "16:9" } },
      };
      if (nome === "generate_video") return { results: [{ id: "pedido-1", status: "queued" }] };
      if (nome === "job_status") return { generation: { id: args.jobId, status: "completed", results: { rawUrl: "https://cdn.higgsfield.ai/teste.mp4" } } };
      throw new Error("Operação não esperada.");
    },
  });
  const h = criarHiggsfield({ oauth, cofre, abrir, relogio: () => agora });
  return { h, cofre, avancar: ms => { agora += ms; }, chamadas: nome => registros.filter(i => i.nome === nome) };
}

test("opções derivadas do catálogo de cada modelo, sem chaves ou metadados externos", async () => {
  const { h, chamadas } = montar();
  const c = await h.catalogo();
  assert.equal(c.creditos, 100);
  assert.equal(c.permiteGerar, true);
  assert.equal(c.modelos[0].padrao, 5);
  assert.equal(c.modelos[0].duracoes.length, 27);
  assert.deepEqual(c.modelos[1].duracoes, [5,10]);
  assert.deepEqual(chamadas("models_explore")[0].args, { action: "list", type: "video", input: "text", limit: 100 });
  assert.equal(adaptarModelo({ ...listaDeTeste.items[0], output_type: "image" }), undefined);
  assert.equal(adaptarModelo({ id: "sem-opcoes" }), undefined);
  assert.match(adaptarModelo({ ...listaDeTeste.items[0], name: "Exemplo" }).nome, /^Automático · /);
  await h.catalogo();
  assert.equal(chamadas("balance").length, 1);
  await h.catalogo(true);
  assert.equal(chamadas("balance").length, 2);
  await assert.rejects(h.entrar(), { status: 409 });
});

test("sem modelo, texto, formato, duração e preço válidos, não existe autorização para gastar", async () => {
  const { h, chamadas } = montar({ estimate_video_cost: () => ({ cost: { credits: 5 } }) });
  for (const campo of [{ descricao: " " }, { modelo: "invalido" }, { duracao: 3 }, { formato: "1:1" }])
    await assert.rejects(h.cotar({ ...pedido, ...campo }), { status: 400 });
  assert.equal(chamadas("estimate_video_cost").length, 0);
  await assert.rejects(h.cotar(pedido), { status: 422 });
  await assert.rejects(h.gerar({ id: "inexistente", confirmar: true }), { status: 409 });
  assert.equal(chamadas("generate_video").length, 0);
});

test("cotação mostra ajustes e usa a referência exata sem aceitar edição ou cobrança duplicada", async () => {
  const { h, chamadas, cofre } = montar();
  const c = await h.cotar(pedido);
  assert.equal(c.creditos, 31);
  assert.equal(c.creditosExatos, 31.8);
  assert.equal(c.modelo, "Estúdio de teste");
  assert.equal(c.duracao, 10);
  assert.equal(c.formato, "16:9");
  assert.doesNotMatch(JSON.stringify(c), /cotacao-privada/);
  assert.equal(chamadas("estimate_video_cost")[0].args.params.count, 1);
  await assert.rejects(h.gerar({ id: c.id, confirmar: false }), { status: 409 });
  const p = { id: c.id, confirmar: true, ref: "trocar", count: 2 };
  const todos = await Promise.allSettled([h.gerar(p), h.gerar(p)]);
  assert.equal(todos.filter(i => i.status === "fulfilled").length, 1);
  assert.equal(todos.find(i => i.status === "rejected").reason.status, 409);
  assert.deepEqual(chamadas("generate_video").map(t => t.args), [{ params: { ref: "cotacao-privada" } }]);
  await assert.rejects(h.gerar(p), { status: 409 });
  const outro = montar({ cofre }).h;
  const historico = await outro.historico();
  assert.equal(historico[0].id, "pedido-1");
  assert.doesNotMatch(JSON.stringify(historico), /bicicleta|cotacao-privada|cdn|inicial/);
  await assert.rejects(outro.consultar("nao-pertence"), { status: 404 });
  assert.equal((await outro.consultar("pedido-1")).url, "https://cdn.higgsfield.ai/teste.mp4");
  await outro.sair();
  assert.deepEqual(await outro.historico(), []);
  assert.equal(await cofre.ler("pedidos-higgsfield"), null);
});

test("autorizações expiram, ficam vinculadas ao canal de consulta e desaparecem ao sair", async () => {
  const { h, avancar, chamadas } = montar();
  const a = await h.cotar(pedido);
  avancar(181_000);
  await assert.rejects(h.gerar({ id: a.id, confirmar: true }), { status: 409 });
  const b = await h.cotar(pedido);
  await h.sair();
  await assert.rejects(h.gerar({ id: b.id, confirmar: true }), { status: 409 });
  assert.equal(chamadas("generate_video").length, 0);
});

test("a leitura pode renovar após erro de sessão, o pedido de clipe nunca é repetido", async () => {
  const falha = () => { throw Object.assign(new Error("texto-privado"), { code: 401 }); };
  const consulta = montar({ balance: (_, t) => t === "renovado" ? { credits: 5 } : falha() });
  assert.equal((await consulta.h.catalogo()).creditos, 5);
  assert.equal(consulta.chamadas("balance").length, 2);
  const { h, chamadas } = montar({ generate_video: falha });
  const p = { id: (await h.cotar(pedido)).id, confirmar: true };
  await assert.rejects(h.gerar(p), e => e.status === 502 && !e.message.includes("privado"));
  await assert.rejects(h.gerar(p), { status: 409 });
  assert.equal(chamadas("generate_video").length, 1);
});

test("resultado não aceita origem estranha, URL de entrada ou um ID de outro pedido", async () => {
  let resultados = { rawUrl: "https://cdn.higgsfield.ai.example.org/clipe" };
  let id = "pedido-1";
  const { h } = montar({ job_status: () => ({ generation: { id, status: "completed", results: resultados } }) });
  await h.gerar({ id: (await h.cotar(pedido)).id, confirmar: true });
  assert.equal((await h.consultar(id)).url, undefined);
  resultados = { rawUrl: "https://cdn.higgsfield.ai/arquivo", previewSource: "input" };
  assert.equal((await h.consultar(id)).url, undefined);
  id = "pedido-2";
  await assert.rejects(h.consultar("pedido-1"), { status: 502 });
});
