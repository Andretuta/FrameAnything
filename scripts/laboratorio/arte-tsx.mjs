// Laboratório local. TypeScript só produz a árvore de sintaxe, sem emissão ou carregamento de código.
import ts from "typescript";
import { programaValido } from "../../interface/src/studio/programaVisual.js";

const limite = 65_536;
const tags = new Map([["Disco","disco"],["Anel","anel"],["Retangulo","retangulo"],["Poligono","poligono"]]);
const dimensoes = { disco:["raio"], anel:["raio","espessura"], retangulo:["largura","altura"], poligono:["pontos"] };
const camposChave = ["t","x","y","graus","escala","alpha"];
const recusar = () => { throw new SyntaxError("Use apenas uma cena de formas, cores hexadecimais e chaves numéricas válidas."); };

function numero(no) {
  if (!ts.isNumericLiteral(no) && !(ts.isPrefixUnaryExpression(no) &&
      no.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(no.operand))) recusar();
  const literal = no.getText();
  if (!/^-?(?:(?:0|[1-9]\d*)(?:\.\d+)?|\.\d+)$/.test(literal)) recusar();
  const n = Number(literal);
  if (!Number.isFinite(n)) recusar();
  return n;
}

function pontos(no) {
  if (!ts.isArrayLiteralExpression(no) || no.elements.hasTrailingComma || no.elements.length > 16) recusar();
  return no.elements.map(par => {
    if (!ts.isArrayLiteralExpression(par) || par.elements.hasTrailingComma || par.elements.length !== 2) recusar();
    return par.elements.map(numero);
  });
}

function atributos(tag, nomes) {
  if (!ts.isIdentifier(tag.tagName) || tag.typeArguments || tag.attributes.properties.length !== nomes.length) recusar();
  const saida = {};
  for (const atributo of tag.attributes.properties) {
    if (!ts.isJsxAttribute(atributo) || !ts.isIdentifier(atributo.name) || !atributo.initializer) recusar();
    const nome = atributo.name.getText(), valor = atributo.initializer;
    if (!nomes.includes(nome) || Object.hasOwn(saida,nome)) recusar();
    if (nome === "cor") {
      if (!ts.isStringLiteral(valor) || !/^(['"])#[0-9A-Fa-f]{6}\1$/.test(valor.getText())) recusar();
      saida.cor = valor.text;
    } else {
      if (!ts.isJsxExpression(valor) || !valor.expression || valor.dotDotDotToken) recusar();
      saida[nome] = nome === "pontos" ? pontos(valor.expression) : numero(valor.expression);
    }
  }
  return saida;
}

const filhos = no => no.children.filter(c => !(ts.isJsxText(c) && !c.text.trim()));
function forma(no) {
  if (!ts.isJsxElement(no)) recusar();
  const tag = no.openingElement;
  const tipo = tags.get(tag.tagName.getText());
  if (!tipo) recusar();
  const dados = atributos(tag, [...dimensoes[tipo], "cor"]);
  const chaves = filhos(no).map(filho => {
    if (!ts.isJsxSelfClosingElement(filho) || filho.tagName.getText() !== "Chave") recusar();
    return atributos(filho, camposChave);
  });
  return { tipo, ...dados, chaves };
}

export function compilarArteTsx(fonte) {
  if (typeof fonte !== "string" || Buffer.byteLength(fonte) > limite || /\/\/|\/\*|<!--/.test(fonte)) recusar();
  try {
    const arquivo = ts.createSourceFile("arte.tsx", fonte, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const [expressao] = arquivo.statements;
    // A versão de TypeScript do lockfile expõe os erros de leitura sem criar um programa.
    // Se essa propriedade interna mudar, rejeite a entrada até conferir o parser novo.
    if (!Array.isArray(arquivo.parseDiagnostics) || arquivo.parseDiagnostics.length || arquivo.statements.length !== 1 || !ts.isExpressionStatement(expressao)) recusar();
    const raiz = expressao.expression;
    if (!ts.isJsxElement(raiz) || raiz.getText() !== fonte.trim() || raiz.openingElement.tagName.getText() !== "Cena") recusar();
    atributos(raiz.openingElement, []);
    const programa = { v:1, formas:filhos(raiz).map(forma) };
    if (!programaValido(programa)) recusar();
    return programa;
  } catch {
    // Inclusive profundidade excessiva no parser. Não reproduzir texto da entrada.
    recusar();
  }
}

// O intervalo dos números do programa é pequeno, mas subpixels podem usar
// expoente negativo na saída de String. O formato de autoria só usa decimais.
function decimal(numero) {
  if (Object.is(numero, -0)) return "-0";
  const [base, expoente] = String(Math.abs(numero)).split("e-");
  if (!expoente) return String(numero);
  return (numero < 0 ? "-" : "") + "0." + "0".repeat(Number(expoente)-1) + base.replace(".","");
}

const valor = dado => Array.isArray(dado) ? "[" + dado.map(valor).join(",") + "]" : decimal(dado);
const campos = (nomes,dados) => nomes.map(k => k + "={" + valor(dados[k]) + "}").join(" ");

export function exportarArteTsx(programa) {
  if (!programaValido(programa)) throw new TypeError("Confira o desenho antes de exportar a cena.");
  const linhas = ["<Cena>"];
  for (const f of programa.formas) {
    const tag = f.tipo[0].toUpperCase() + f.tipo.slice(1);
    linhas.push("  <"+tag+" "+campos(dimensoes[f.tipo],f)+' cor="'+f.cor+'">');
    for (const k of f.chaves) linhas.push("    <Chave "+campos(camposChave,k)+"/>");
    linhas.push("  </"+tag+">");
  }
  const resultado = [...linhas, "</Cena>"].join("\n");
  if (Buffer.byteLength(resultado) > limite) throw new RangeError("A cena exportada excede 64 KiB. Simplifique os pontos ou as chaves.");
  return resultado;
}
