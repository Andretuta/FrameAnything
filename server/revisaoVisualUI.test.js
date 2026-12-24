import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setLocale } from "../interface/src/i18n/locale.js";

// O Node não lê JSX. O componente é compilado em memória e cada importação
// aponta para o arquivo real, sem navegador, rede, IA ou arquivo temporário.
const arquivo = resolve(import.meta.dirname, "../interface/src/telas/estudio/RevisaoVisual.jsx");
const fonte = readFileSync(arquivo, "utf8");
const js = ts.transpileModule(fonte, { compilerOptions: {
  jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext,
} }).outputText.replace(/from "([^"]+)"/g, (_, alvo) => 'from "' + (alvo.startsWith(".")
  ? pathToFileURL(resolve(dirname(arquivo), alvo)).href : import.meta.resolve(alvo)) + '"');
const importar = codigo => import("data:text/javascript;base64," + Buffer.from(codigo).toString("base64"));
const { default: RevisaoVisual, motivoSemRevisaoVisual, rotuloSeguro, erroRevisaoVisual } = await importar(js);
// A montagem estática só alcança o estado inicial. Esta cópia em memória abre o cartão com uma amostra.
const { default: RevisaoDeAmostra } = await importar(
  js.replace(/(const \[(etapa|preparo|analise), \w+\] = useState\()/g, "$1globalThis.amostraRevisao.$2 ?? "));

const conta = (id, tipo, nome, extra = {}) => ({ id, tipo, nome, metodo: "assinatura", logada: true, instalada: true, ...extra });
const modelo = (id, nome, extra = {}) => ({ id, nome, esforcos: ["medium"], padrao: false, ...extra });
const casos = [
  [conta("claude", "claude", "Claude"), modelo("opus", "Opus 5.5", { revisaoVisual: true })],
  [conta("codex~trabalho", "codex", "Codex Trabalho"), modelo("gpt-6.3-astra", "GPT-6.3 Astra", { revisaoVisual: true })],
  [conta("gemini", "gemini", "Antigravity"), modelo("gemini-4-pro", "Gemini 4 Pro", { revisaoVisual: true })],
];
const selecaoDe = (c, m, extra = {}) => ({ ia: c.id, modelo: m.id, esforco: "", ...extra });

test("o marcador do modelo da conta escolhida libera a revisão em Claude, Codex e Gemini", () => {
  for (const [c, m] of casos) {
    const base = { selecao: selecaoDe(c, m), conta: c, modelo: m, modo: "Build" };
    assert.equal(motivoSemRevisaoVisual(base), "", c.id);
    assert.equal(motivoSemRevisaoVisual({ ...base, modo: "Plan" }), "modo");
    assert.equal(motivoSemRevisaoVisual({ ...base, selecao: selecaoDe(c, m, { permissao: "leitura" }) }), "leitura");
    // Automático, ou conta sem modelo escolhido, nunca envia imagens.
    assert.equal(motivoSemRevisaoVisual({ ...base, selecao: null }), "automatico");
    assert.equal(motivoSemRevisaoVisual({ ...base, selecao: selecaoDe(c, { id: "" }) }), "automatico");
    assert.equal(motivoSemRevisaoVisual({ ...base, conta: { ...c, metodo: "chave" } }), "assinatura");
    assert.equal(motivoSemRevisaoVisual({ ...base, conta: { ...c, id: c.id + "~outro" } }), "assinatura");
    assert.equal(motivoSemRevisaoVisual({ ...base, conta: null }), "assinatura");
    for (const semMarca of [modelo(m.id, m.nome), modelo(m.id, m.nome, { revisaoVisual: "true" }),
      modelo("outro", m.nome, { revisaoVisual: true }), undefined]) {
      assert.equal(motivoSemRevisaoVisual({ ...base, modelo: semMarca }), "sem_suporte");
    }
  }
  // Nenhum provedor ou nome de modelo é fixo na tela.
  assert.doesNotMatch(fonte, /opus|claude|codex|gemini/i);
});

test("a confirmação mostra só nomes de perfil e de modelo", () => {
  assert.equal(rotuloSeguro("  Codex Trabalho "), "Codex Trabalho");
  assert.equal(rotuloSeguro("Claude Opus 5.5"), "Claude Opus 5.5");
  for (const ruim of ["a••••••••@e•••••.com", "pessoa@exemplo.com", "https://exemplo.test/x", "sk-abcdefgh12345678",
    "token=abcdefgh1234", "<b>x</b>", "x".repeat(121), "", "   ", null, 7]) {
    assert.equal(rotuloSeguro(ruim), "", String(ruim));
  }
});

const cenas = [{ id: "c1", indice: 0, nome: "Abertura", de: 0, ate: 3, composicao: { v: 1, formas: [] } }];
function tela(c, m, extra = {}, componente = RevisaoVisual) {
  return renderToStaticMarkup(createElement(componente, {
    conversaId: "conv", producaoId: "prod", revisao: 3, cenas, fps: 30, formato: "9:16",
    selecao: selecaoDe(c, m), contaSelecionada: c, modeloSelecionado: m, modeloPronto: true,
    modeloCarregando: false, modeloInvalida: false, modo: "Build", ocupado: false, chatOcupado: false,
    emTurno: false, emCurso: false, ...extra,
  }));
}

test("sem suporte a tela fica só na conferência estrutural, em inglês e em português", t => {
  t.after(() => setLocale("en"));
  const [c] = casos[1];
  const m = modelo("gpt-6.3-mini", "GPT-6.3 Mini");
  const textos = {
    en: ["Structural check only", "Codex Trabalho · GPT-6.3 Mini doesn’t offer visual review.", "no images are sent"],
    "pt-BR": ["Só conferência estrutural", "Codex Trabalho · GPT-6.3 Mini não oferece revisão visual.", "nenhuma imagem é enviada"],
  };
  for (const [idioma, esperados] of Object.entries(textos)) {
    setLocale(idioma);
    const html = tela(c, m);
    assert.match(html, /data-elegivel="false"/);
    assert.match(html, /data-motivo="sem_suporte"/);
    for (const texto of esperados) assert.ok(html.includes(texto), idioma + " · " + texto);
    assert.doesNotMatch(html, /data-acao=|<select|<button/);
  }
  setLocale("en");
  for (const [extra, motivo] of [[{ modo: "Plan" }, "modo"], [{ selecao: null }, "automatico"],
    [{ selecao: selecaoDe(c, m, { permissao: "leitura" }) }, "leitura"], [{ modeloInvalida: true }, "indisponivel"],
    [{ contaSelecionada: { ...c, metodo: "chave" } }, "assinatura"]]) {
    const html = tela(c, modelo(m.id, m.nome, { revisaoVisual: true }), extra);
    assert.match(html, new RegExp('data-motivo="' + motivo + '"'));
    assert.ok(html.includes("no images are sent"), motivo);
    assert.doesNotMatch(html, /data-acao="preparar"/);
  }
  assert.match(tela(c, m, { modeloCarregando: true }), /data-motivo="carregando"/);
  assert.doesNotMatch(tela(c, m, { modeloCarregando: true }), /Structural check only|data-acao="preparar"/);
});

test("com suporte a tela nomeia a conta e o modelo antes de qualquer envio, sem dados da conta", t => {
  t.after(() => setLocale("en"));
  for (const [c, m] of casos) {
    const comEmail = { ...c, conta: "p••••••••@e•••••.com", plano: "Pro" };
    setLocale("en");
    let html = tela(comEmail, m);
    assert.match(html, /data-elegivel="true"/);
    assert.doesNotMatch(html, /data-motivo=/);
    assert.match(html, /data-acao="preparar"/);
    assert.ok(html.includes("Frames go to " + c.nome + " · "), c.id);
    assert.ok(html.includes(m.nome + " only after you confirm. Up to two reviews per scene."), c.id);
    assert.match(html, /<li aria-current="step">Prepare<\/li><li>Confirm sending<\/li><li>Compare<\/li>/);
    assert.doesNotMatch(html, /@|••|Pro<|data-acao="analisar"/);
    setLocale("pt-BR");
    html = tela(comEmail, m);
    assert.ok(html.includes("Os quadros só vão para " + c.nome + " · "), c.id);
    assert.match(html, /Preparar quadros/);
    assert.match(html, /<li aria-current="step">Preparar<\/li><li>Confirmar envio<\/li><li>Comparar<\/li>/);
  }
});

test("o parecer lista os quadros que a IA recebeu e pede a prévia para conferir a fluidez", t => {
  t.after(() => { setLocale("en"); delete globalThis.amostraRevisao; });
  const fotos = numeros => numeros.map(quadro => ({ quadro, imagem: "data:image/jpeg;base64,/9j/" }));
  const abrir = (numeros, analise, etapa = "analisado") => {
    globalThis.amostraRevisao = { etapa, analise, preparo: { chave: "k", modelo: "M", tentativa: 1, quadros: fotos(numeros) } };
    return tela(...casos[0], {}, RevisaoDeAmostra);
  };
  // De um a cinco quadros, com o zero e com os vizinhos dos cortes.
  const amostras = [[[0], "#0"], [[0, 1], "#0, #1"], [[0, 74, 149], "#0, #74, #149"],
    [[0, 44, 89, 90], "#0, #44, #89, #90"], [[74, 75, 157, 239, 240], "#74, #75, #157, #239, #240"]];
  const frases = {
    en: lista => `Frames reviewed · ${lista}. To check motion, play the preview.`,
    "pt-BR": lista => `Quadros analisados · ${lista}. Para conferir a fluidez, reproduza a prévia.`,
  };
  for (const [idioma, frase] of Object.entries(frases)) {
    setLocale(idioma);
    for (const [numeros, lista] of amostras) {
      const proposta = { parecer: "Ajuste pontual.", alterou: true, tentativa: 1, quadros: fotos(numeros), alertasAntes: 1, alertasDepois: 0 };
      // Sem proposta, a resposta volta sem quadros. A segunda revisão recebe os mesmos números e não repete a linha.
      for (const analise of [{ parecer: "Tudo legível.", alterou: false, quadros: [] }, proposta,
        { ...proposta, tentativa: 2, segunda: "Sem cortes.", mantida: true }, { ...proposta, tentativa: 2, falhou: true }]) {
        assert.deepEqual(abrir(numeros, analise).match(/(?:Frames reviewed|Quadros analisados)[^<]*/g), [frase(lista)]);
      }
    }
    // Antes do parecer, a tela não diz que algum quadro foi analisado.
    for (const etapa of ["preparado", "analisando"]) {
      const html = abrir([0, 74, 149], null, etapa);
      assert.match(html, /class="st-rv-quadros"/);
      assert.doesNotMatch(html, /Frames reviewed|Quadros analisados/);
    }
  }
});

test("recusa não tenta outra conta e cada envio depende do destino confirmado", t => {
  t.after(() => setLocale("en"));
  setLocale("en");
  const recusa = erroRevisaoVisual({ code: "SEM_VISAO" });
  assert.equal(recusa.podeTentar, false);
  assert.equal(recusa.invalidaChave, true);
  assert.match(recusa.mensagem, /No frames were sent and no other account or model was used\.$/);
  setLocale("pt-BR");
  assert.match(erroRevisaoVisual({ code: "SEM_VISAO" }).mensagem, /Nenhum quadro foi enviado e nenhuma outra conta ou modelo foi usado\.$/);
  assert.equal(erroRevisaoVisual({ code: "LIMITE" }).podeTentar, false);
  assert.equal(erroRevisaoVisual({ code: "CONECTOR" }).podeTentar, true);

  // A autorização só existe dentro do envio pedido pela pessoa, com o destino na tela.
  assert.equal(fonte.match(/autorizar: true/g).length, 1);
  const envio = fonte.slice(fonte.indexOf("async function analisar"), fonte.indexOf("async function aceitar"));
  assert.match(envio, /autorizar: true/);
  assert.match(envio, /!contaNome \|\| !modeloNome\) return;/);
  assert.ok(fonte.indexOf("{destinoEnvio}") > 0 && fonte.indexOf("{destinoEnvio}") < fonte.indexOf('data-acao="analisar"'));
  assert.match(fonte, /disabled=\{bloqueado \|\| emAndamento \|\| !contaNome \|\| !modeloNome\}/);
  // Conta, modelo, esforço, velocidade, permissão e modo fazem parte do contexto que descarta a sessão.
  const contexto = fonte.slice(fonte.indexOf("const contexto = JSON.stringify(["), fonte.indexOf("function cancelarServidor"));
  for (const campo of ["selecao?.ia", "selecao?.modelo", "selecao?.esforco", "selecao?.velocidade", "selecao?.permissao", "modo", "motivo", "revisao"]) {
    assert.ok(contexto.includes(campo), campo);
  }
});
