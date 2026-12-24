import test from "node:test";
import assert from "node:assert/strict";
import { cofreDeTeste } from "../../scripts/apoio-midia.mjs";
import { conferirChave, criarElevenLabs } from "./elevenlabs.js";

const mp3 = Buffer.from("ID3" + "0".repeat(31));
const dados = { voz: "teste", modelo: "portugues", texto: "Uma pausa para o café." };
test("troca serializada, cofre indisponível e desconexão com variável de ambiente", async () => {
  const cofre = cofreDeTeste();
  const deps = { cofre, chaveAmbiente: "substituta-de-teste", rede: async () => Response.json({ voices: [] }) };
  const e = criarElevenLabs(deps);
  const troca = e.conectar("segunda-chave-de-teste");
  await assert.rejects(e.remover(), { status: 409 });
  await troca;
  const salvar = cofre.salvar;
  cofre.salvar = async () => { throw new Error("erro interno"); };
  await assert.rejects(e.conectar("uma-outra-chave"), { status: 503 });
  assert.equal((await cofre.ler("elevenlabs")).chave, "segunda-chave-de-teste");
  cofre.salvar = salvar;
  await e.remover();
  assert.equal((await criarElevenLabs(deps).situacao()).configurado, false);
  assert.equal((await e.conectar("exemplo-chave-de-teste")).configurado, true);
});
function montar({ resposta, previa } = {}) {
  const cofre = cofreDeTeste();
  const registros = [];
  let agora = 100;
  const rede = async (url, init) => {
    const u = new URL(url);
    assert.equal(init.redirect, "error");
    assert.ok(init.signal);
    registros.push([u.pathname, init.headers?.["xi-api-key"], init.body]);
    if (u.hostname === "storage.googleapis.com") {
      assert.equal(init.headers?.["xi-api-key"], undefined);
      return new Response(previa ?? mp3, { headers: { "content-type": "text/plain" } });
    }
    assert.equal(u.hostname, "api.elevenlabs.io");
    assert.ok(init.headers["xi-api-key"]);
    if (u.pathname === "/v2/voices") {
      if (u.searchParams.has("next_page_token")) {
        assert.equal(u.searchParams.get("next_page_token"), "página 2");
        return Response.json({ voices: [
          { voice_id: "sem", preview_url: "http://127.0.0.1/privado" },
          { voice_id: "externa", preview_url: "https://elevenlabs.io.example.org/demo" },
          { voice_id: "../invalido" },
        ] });
      }
      return Response.json({
        voices: [{ voice_id: "teste", name: "Voz da conta", labels: { language: "pt-BR" },
          preview_url: "https://storage.googleapis.com/eleven-public/audio.mp3", email: "privado" }],
        has_more: true, next_page_token: "página 2",
      });
    }
    if (u.pathname === "/v1/models") return Response.json([
      { model_id: "portugues", can_do_text_to_speech: true, languages: [{ language_id: "pt-BR" }] },
      { model_id: "ingles", can_do_text_to_speech: true, languages: [{ language_id: "en" }] },
      { model_id: "transcrever", can_do_text_to_speech: false },
    ]);
    if (u.pathname === "/v1/text-to-speech/teste") {
      assert.equal(init.method, "POST");
      assert.equal(u.searchParams.get("output_format"), "mp3_44100_128");
      if (resposta) return resposta();
      return new Response(mp3);
    }
    throw new Error("Caminho inesperado.");
  };
  const e = criarElevenLabs({ cofre, rede, relogio: () => agora });
  return { e, registros, cofre, avancar: ms => { agora += ms; }, envios: () => registros.filter(([p]) => p.includes("text-to-speech")) };
}

test("validação exige leitura de vozes, aceita chave com perfil restrito e rejeita chave incorreta", async () => {
  const chave = "exemplo-de-teste";
  const r = await conferirChave(chave, async url => url.endsWith("user") ?
    Response.json({ detail: { status: "missing_permissions" } }, { status: 401 }) : Response.json({ voices: [] }));
  assert.deepEqual(r, { usuario: false, vozes: true });
  await assert.rejects(conferirChave(chave, async () => Response.json({ detail: { message: chave } }, { status: 401 })),
    e => e.status === 401 && !e.message.includes(chave));
  await assert.rejects(conferirChave("curta", async () => assert.fail()), { status: 401 });
  await assert.rejects(conferirChave(chave, async () => Response.json({}, { status: 403 })), /leitura de vozes/);
});

test("catálogo real pagina, filtra dados e nunca entrega a chave à amostra", async () => {
  const { e, registros, avancar } = montar();
  assert.equal((await e.situacao()).verificado, false);
  const lista = await e.vozes();
  assert.deepEqual(lista.vozes.map(v => [v.id, v.amostra]), [["teste",true],["sem",false],["externa",false]]);
  assert.doesNotMatch(JSON.stringify(lista), /privado|googleapis|chave-de-teste/);
  assert.equal((await e.situacao()).verificado, true);
  assert.equal((await e.vozes()).vozes.length, 3);
  assert.equal(registros.length, 2);
  assert.deepEqual(await e.amostra("teste"), { tipo: "audio/mpeg", bytes: mp3 });
  await assert.rejects(e.amostra("externa"), { status: 404 });
  await assert.rejects(e.amostra("sem"), { status: 404 });
  assert.deepEqual((await e.modelos()).map(m => m.id), ["portugues"]);
  avancar(301000);
  assert.equal((await e.situacao()).verificado, false);
  await assert.rejects(montar({ previa: "<html>não é áudio</html>" }).e.amostra("teste"), { status: 502 });
});

test("narração cobra somente após confirmação e usa voz e texto reservados uma só vez", async () => {
  const { e, envios } = montar();
  const p = await e.preparar(dados);
  assert.equal(p.caracteres, Array.from(dados.texto).length);
  assert.equal(envios().length, 0);
  await assert.rejects(e.narrar({ id: p.id, confirmar: "true" }), { status: 409 });
  const pedido = { id: p.id, confirmar: true, texto: "outra fala" };
  const duplo = await Promise.allSettled([e.narrar(pedido),e.narrar(pedido)]);
  assert.equal(duplo[0].value.tipo, "audio/mpeg");
  assert.equal(duplo[1].reason.status, 409);
  await assert.rejects(e.narrar(pedido), { status: 409 });
  assert.equal(envios().length, 1);
  assert.deepEqual(JSON.parse(envios()[0][2]), { text: dados.texto, model_id: dados.modelo });
});

test("trocar a chave, expirar a confirmação, remover a conta ou passar ID desconhecido impede a síntese", async () => {
  const { e, cofre, avancar, envios } = montar();
  await assert.rejects(e.preparar({ ...dados, voz: "outra" }), { status: 400 });
  await assert.rejects(e.preparar({ ...dados, texto: "a".repeat(2501) }), { status: 400 });
  await assert.rejects(e.preparar({ ...dados, modelo: "ingles" }), { status: 400 });
  const p = await e.preparar(dados);
  await cofre.salvar("elevenlabs", { chave: "chave-alternativa" });
  await assert.rejects(e.narrar({ id: p.id, confirmar: true }), /conta mudou/);
  const nova = await e.preparar(dados);
  avancar(180_001);
  await assert.rejects(e.narrar({ id: nova.id, confirmar: true }), { status: 409 });
  const ultima = await e.preparar(dados);
  assert.equal((await e.remover()).configurado, false);
  await assert.rejects(e.narrar({ id: ultima.id, confirmar: true }), { status: 409 });
  await assert.rejects(e.vozes(), { status: 401 });
  assert.equal(envios().length, 0);
});

test("falha no envio não é repetida e a mensagem não inclui dados do provedor", async () => {
  for (const codigo of [402,403,429,502]) {
    const { e, envios } = montar({ resposta: () => Response.json({ detail: "privado" }, { status: codigo }) });
    const p = { ...await e.preparar(dados), confirmar: true };
    await assert.rejects(e.narrar(p), erro => erro.status === codigo && !erro.message.includes("privado"));
    await assert.rejects(e.narrar(p), { status: 409 });
    assert.equal(envios().length, 1);
  }
});
