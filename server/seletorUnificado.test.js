import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import pt from "../interface/src/i18n/pt-BR.json" with { type: "json" };
import { selecaoValida } from "./ia/contas.js";

// O Node não lê .jsx nem .svg: o teste converte o componente real e renderiza no servidor, sem navegador.
registerHooks({
  load(url, contexto, proximo) {
    if (url.endsWith("/antigravity.svg")) return { format: "module", source: 'export default "antigravity.svg";', shortCircuit: true };
    if (!url.endsWith(".jsx")) return proximo(url, contexto);
    const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
      fileName: fileURLToPath(url),
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});

const base = resolve(import.meta.dirname, "../interface/src");
const { renderToStaticMarkup } = await import("react-dom/server");
const { createElement } = await import("react");
const { default: SeletorModelo } = await import("../interface/src/telas/estudio/SeletorModelo.jsx");
const { setLocale } = await import("../interface/src/i18n/locale.js");
const { ajustarEscolha, chaveModelo, descricaoDaEscolha, escolherModelo, opcoesDeEsforco, opcoesDoChat, rotuloNivel } =
  await import("../interface/src/studio/modelos.js");

const conta = (id, nome, extra = {}) => ({ id, tipo: id.split("~")[0], nome, instalada: true, logada: true, metodo: "assinatura", ...extra });
const contas = {
  config: { ordem: ["codex", "claude", "gemini", "gemini~0000000000000001"], claude: { acesso: "conta" } },
  chaveNoServidor: {},
  ias: [conta("codex", "Codex"), conta("claude", "Claude"), conta("gemini", "Antigravity"),
    conta("gemini~0000000000000001", "Estúdio 2", { cor: "#3b82f6" }), conta("grok", "Grok")],
};
const astra = { id: "gpt-6.3-astra", nome: "GPT-6.3 Astra", esforcos: ["low", "medium", "persistent"], esforcoPadrao: "medium", rapido: true };
const opus = { id: "opus", nome: "Opus 5.5", esforcos: [], revisaoVisual: true };
const neon = { id: "gemini-4-neon", nome: "Gemini 4 Neon", esforcos: ["high"] };
const listas = { codex: [astra], claude: [opus], gemini: [neon], "gemini~0000000000000001": [neon], grok: [{ id: "grok-4", nome: "Grok 4", esforcos: [] }] };
const opcoes = opcoesDoChat(contas, listas);
const item = id => opcoes.find(o => o.modelo === id);

function pagina(escolha, { aberto = false } = {}) {
  const ia = escolha && contas.ias.find(c => c.id === escolha.ia);
  const modelo = escolha && listas[escolha.ia]?.find(m => m.id === escolha.modelo);
  const controle = { escolha, listas, modelo, conta: ia || contas.ias[0], escolher() {}, abrir() {}, recarregar() {} };
  return renderToStaticMarkup(createElement(SeletorModelo, { contas, controle, bloqueado: aberto, abrirIas() {}, adicionar() {} }));
}
const conta1 = { ia: "codex", modelo: "gpt-6.3-astra", esforco: "persistent", velocidade: "fast", permissao: "leitura" };
const contar = (html, trecho) => html.split(trecho).length - 1;
// A ordem dos atributos no HTML não importa: cada marca <input> vira um objeto.
const campos = html => [...html.matchAll(/<input\b([^>]*)>/g)].map(([, a]) => ({
  ...Object.fromEntries([...a.matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]])), checked: /\bchecked=""/.test(a) }));
const secao = (html, inicio, fim) => html.slice(html.indexOf(inicio), fim ? html.indexOf(fim, html.indexOf(inicio)) : undefined);

test("a escolha vai para o servidor só com os campos que ele aceita, mesmo com revisaoVisual no catálogo", () => {
  assert.equal(item("opus").revisaoVisual, true);
  const escolha = escolherModelo(null, item("opus"));
  assert.deepEqual(escolha, { ia: "claude", modelo: "opus", esforco: "" });
  assert.ok(selecaoValida(escolha));
  assert.equal(Object.hasOwn(escolha, "revisaoVisual"), false);
  const completa = ajustarEscolha(ajustarEscolha(ajustarEscolha(escolherModelo(null, item("gpt-6.3-astra")), astra, "esforco", "persistent"),
    astra, "velocidade", "fast"), astra, "permissao", "leitura");
  assert.deepEqual(completa, conta1);
  assert.ok(selecaoValida(completa));
});

test("o seletor combina modelo, esforço, velocidade e permissão e só aceita o que o modelo oferece", () => {
  const s = escolherModelo(null, item("gpt-6.3-astra"));
  assert.equal(ajustarEscolha(s, astra, "esforco", "high"), s);
  assert.equal(ajustarEscolha(s, neon, "velocidade", "fast"), s);
  assert.equal(ajustarEscolha(s, astra, "permissao", "total"), s);
  assert.equal(ajustarEscolha(null, astra, "esforco", "low"), null);
  const medio = ajustarEscolha(s, astra, "esforco", "medium");
  assert.equal(medio.esforco, "medium");
  assert.equal(ajustarEscolha(medio, astra, "esforco", "").esforco, "");
  const rapido = ajustarEscolha(medio, astra, "velocidade", "fast");
  assert.deepEqual(Object.keys(ajustarEscolha(rapido, astra, "velocidade", undefined)).sort(), ["esforco", "ia", "modelo"]);
  // Trocar de modelo mantém a permissão de leitura e limpa o que não serve ao novo modelo.
  assert.deepEqual(escolherModelo(conta1, item("gemini-4-neon")), { ia: "gemini", modelo: "gemini-4-neon", esforco: "", permissao: "leitura" });
  assert.deepEqual(escolherModelo(conta1, item("gpt-6.3-astra")), conta1);
});

test("as opções de esforço mostram só níveis suportados e o padrão da conta, nos dois idiomas", () => {
  setLocale("en");
  assert.deepEqual(opcoesDeEsforco(astra).map(o => o.valor), ["", "low", "medium", "persistent"]);
  assert.deepEqual(opcoesDeEsforco(astra)[0], { valor: "", rotulo: "Default", detalhe: "Medium" });
  assert.deepEqual(opcoesDeEsforco(opus), []);
  assert.deepEqual(opcoesDeEsforco(undefined), []);
  assert.equal(rotuloNivel("xhigh"), "Extra high");
  assert.equal(rotuloNivel("inexistente"), "inexistente");
  assert.deepEqual(descricaoDaEscolha(conta1), ["Persistent", "Fast mode", "Read only"]);
  assert.deepEqual(descricaoDaEscolha(null), []);
  setLocale("pt-BR");
  try {
    assert.equal(opcoesDeEsforco(astra)[0].rotulo, "Padrão");
    assert.deepEqual(descricaoDaEscolha({ ia: "codex", modelo: "x", esforco: "", permissao: "leitura" }), ["Somente leitura"]);
  } finally { setLocale("en"); }
});

test("há um só botão para abrir o seletor e o esforço fica dentro dele", () => {
  const html = pagina(conta1);
  assert.equal(contar(html.toLowerCase(), "popovertarget="), 1);
  assert.equal(contar(html, 'popover="auto"'), 1);
  assert.doesNotMatch(html, /st-resposta-gatilho|st-ajustes-resposta|<select/);
  const gatilho = /<button[^>]*class="st-modelo-gatilho"[^>]*>/.exec(html)[0];
  assert.match(gatilho, /aria-label="Choose model, current GPT-6\.3 Astra · Persistent · Fast mode · Read only"/);
  assert.match(html, /role="dialog" aria-label="Model and reasoning"/);
  // O botão de abrir vem antes da janela e esta contém as três colunas.
  const janela = html.slice(html.indexOf('id="st-lista-modelos"'));
  for (const coluna of ["st-marcas", "st-seletor-modelos", "st-seletor-ajustes"]) assert.ok(janela.includes(coluna), coluna);
  assert.match(janela, /<footer><button[^>]*>Done<\/button><\/footer>/);
});

test("a coluna das marcas lista Todas, Favoritos e cada conta pronta, com nome acessível", () => {
  const html = pagina(null);
  const grupo = secao(html, 'role="radiogroup" aria-label="Filter by account"', 'class="st-marcas-acoes"');
  const radios = campos(grupo);
  assert.deepEqual(radios.map(r => r["aria-label"]), ["All accounts", "Favorites", "Codex", "Claude", "Antigravity", "Estúdio 2", "Grok"]);
  assert.deepEqual(radios.filter(r => r.checked).map(r => r.value), ["todos"]);
  assert.ok(radios.every(r => r.name === "st-filtro-conta"));
  // Marcas locais: SVG embutido, ou o arquivo local do Antigravity. Nunca endereço remoto.
  assert.equal(contar(grupo, "<svg") + contar(grupo, "<img"), 7);
  assert.match(grupo, /src="antigravity\.svg"/);
  assert.doesNotMatch(html.replaceAll('xmlns="http://www.w3.org/2000/svg"', ""), /https?:\/\//); // só o namespace do SVG
  assert.match(html, /aria-label="Providers"/);
  assert.match(html, /aria-label="Add account"/);
});

test("a lista conserva busca, favoritos, atalhos Ctrl+número e o modo Automático", () => {
  const html = pagina(null);
  assert.match(html, /role="combobox"[^>]*aria-label="Search models"|aria-label="Search models"[^>]*role="combobox"/);
  assert.match(html, /data-inicial/);
  assert.match(html, /class="st-modelo-auto" aria-pressed="true"/);
  assert.equal(contar(html, 'class="st-opcao-modelo"'), 5);
  assert.equal(contar(html, 'class="st-modelo-favorito"'), 5);
  assert.match(html, /<kbd>Ctrl\+1<\/kbd>/);
  assert.match(html, /aria-label="Favorite GPT-6\.3 Astra in Codex"/);
  assert.match(html, /Grok<!-- --> · Text only|Grok · Text only/);
  const marcado = pagina(conta1);
  assert.match(marcado, /class="st-opcao-modelo" aria-pressed="true"/);
});

test("com um modelo marcado, o esforço aparece à direita só com os níveis dele e a escolha atual marcada", () => {
  const html = pagina({ ia: "codex", modelo: "gpt-6.3-astra", esforco: "low" });
  const ajustes = secao(html, 'class="st-seletor-ajustes"', "<footer>");
  const radios = campos(ajustes).filter(c => c.name === "st-esforco");
  assert.deepEqual(radios.map(r => r.value), ["", "low", "medium", "persistent"]);
  assert.deepEqual(radios.filter(r => r.checked).map(r => r.value), ["low"]);
  assert.match(ajustes, /aria-label="Default · Medium"/);
  assert.match(ajustes, /role="radiogroup" aria-labelledby=/);
  assert.match(ajustes, /<h3[^>]*>Reasoning<\/h3>/);
  assert.match(ajustes, /type="checkbox"/); // Fast, porque o modelo oferece
  assert.match(ajustes, /aria-label="Studio permissions"/);
  assert.match(ajustes, /aria-pressed="false">Read only|aria-pressed="false"[^>]*>Read only/);
  // Sem valor guardado, vale o padrão da conta.
  const padrao = pagina({ ia: "codex", modelo: "gpt-6.3-astra", esforco: "" });
  assert.deepEqual(campos(padrao).filter(c => c.name === "st-esforco" && c.checked).map(c => c.value), [""]);
});

test("modelo sem níveis explica o padrão da conta, sem Fast, e a permissão de leitura continua", () => {
  const html = pagina({ ia: "claude", modelo: "opus", esforco: "", permissao: "leitura" });
  const ajustes = secao(html, 'class="st-seletor-ajustes"', "<footer>");
  assert.equal(contar(ajustes, 'name="st-esforco"'), 0);
  assert.match(ajustes, /This model has no reasoning levels\. The account default applies\./);
  assert.doesNotMatch(ajustes, /type="checkbox"/);
  assert.match(ajustes, /aria-pressed="true">Read only/);
  // O Automático não tem modelo: nada de controles soltos.
  const auto = secao(pagina(null), 'class="st-seletor-ajustes"', "<footer>");
  assert.match(auto, /Select a model to adjust its reasoning/);
  assert.doesNotMatch(auto, /<input|<button/);
  // Provedor só de texto não recebe permissão de edição.
  const texto = pagina({ ia: "grok", modelo: "grok-4", esforco: "" });
  assert.doesNotMatch(secao(texto, 'class="st-seletor-ajustes"', "<footer>"), /Studio permissions/);
});

test("revisaoVisual do catálogo aparece no modelo, nunca na escolha enviada", () => {
  const html = pagina({ ia: "claude", modelo: "opus", esforco: "" });
  assert.match(html, /data-revisao-visual="true"/);
  assert.match(html, /class="st-selo-visual" data-revisao-visual="true"/);
  assert.match(html, /Claude<!-- --> · <!-- -->Visual review|Claude · Visual review/);
  assert.equal(contar(pagina({ ia: "codex", modelo: "gpt-6.3-astra", esforco: "" }), "st-selo-visual"), 0);
});

test("a escolha não fecha a janela; só Concluir, Escape e as ações de contas fecham", () => {
  const fonte = readFileSync(resolve(base, "telas/estudio/SeletorModelo.jsx"), "utf8");
  const corpo = nome => new RegExp("function " + nome + "\\([^)]*\\) \\{[^\\n]*(?:\\n(?!  (?:function|return)\\b)[^\\n]*)*").exec(fonte)[0];
  for (const nome of ["selecionar", "ajustar", "filtrar", "favoritar"]) assert.doesNotMatch(corpo(nome), /fechar\(/, nome);
  assert.match(fonte, /onClick=\{fechar\}>\{tr\("Done"\)\}/);
  assert.equal(contar(fonte, "fechar();"), 2); // Provedores e Adicionar conta
  assert.match(fonte, /e\.key === "Escape"\) \{ e\.stopPropagation\(\); return; \}/);
  assert.match(fonte, /p\.querySelector\("\[data-inicial\]"\)/);
});

test("o estilo cobre 320, 390 e 1280 px sem rolagem horizontal da página e com alvos de toque do app", () => {
  const css = readFileSync(resolve(base, "estilo/seletor.css"), "utf8");
  const fonte = readFileSync(resolve(base, "telas/estudio/SeletorModelo.jsx"), "utf8");
  assert.match(fonte, /Math\.min\(innerWidth - 16, 640\)/);
  assert.match(fonte, /largura >= 560 \? "lado" : "pilha"/);
  assert.match(css, /\.st-modelos\[data-layout=lado\] \.st-seletor-corpo \{ grid-template-columns: 56px minmax\(0, 1fr\) 212px/);
  assert.match(css, /max-width: calc\(100vw - 16px\)/);
  assert.match(css, /overflow: hidden auto/);
  const toque = /@media \(max-width: 600px\), \(pointer: coarse\) \{([^@]*)\}/.exec(css)[1];
  for (const alvo of [".st-marca", ".st-nivel", ".st-modelo-favorito", ".st-marcas-acoes .st-btn"]) assert.ok(toque.includes(alvo), alvo);
  assert.equal([...toque.matchAll(/(?:width|height): 44px|min-(?:width|height): 44px/g)].length >= 5, true);
  assert.match(css, /\.st-marca:has\(input:focus-visible\), \.st-nivel:has\(input:focus-visible\) \{ outline: 2px solid var\(--st-accent\)/);
  assert.doesNotMatch(css, /st-resposta-gatilho|st-resposta \{|st-modelo-filtros/);
});

test("as chaves novas do seletor existem em português", () => {
  const chaves = new Set();
  const visitar = (n, arquivo) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "tr" && n.arguments.length &&
        ts.isStringLiteralLike(n.arguments[0])) chaves.add(n.arguments[0].text);
    ts.forEachChild(n, filho => visitar(filho, arquivo));
  };
  for (const arquivo of ["telas/estudio/SeletorModelo.jsx", "telas/estudio/MarcaIA.jsx", "studio/modelos.js"]) {
    visitar(ts.createSourceFile(arquivo, readFileSync(resolve(base, arquivo), "utf8"), ts.ScriptTarget.Latest, true,
      arquivo.endsWith("x") ? ts.ScriptKind.JSX : ts.ScriptKind.JS), arquivo);
  }
  assert.ok(chaves.size >= 20);
  assert.deepEqual([...chaves].filter(k => !Object.hasOwn(pt, k)), []);
});
