// Analisa o código alcançável pela entrada React, sem importar telas ou dados.
import ts from "typescript";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz=fileURLToPath(new URL("../",import.meta.url));
const src=join(raiz,"interface","src"), vistos=new Set(), lista=[];
const pasta=join(raiz,"docs","CONTROLES-ADSTUDIO.md");
const localizar=(arquivo,ref)=>{
  const alvo=ref.startsWith("@/")?join(src,ref.slice(2)):ref.startsWith(".")?resolve(dirname(arquivo),ref):null;
  if (!alvo || !alvo.startsWith(src)) return;
  const exts=[".jsx",".tsx",".js",".ts"];
  if (extname(alvo)) return exts.includes(extname(alvo))?alvo:null;
  return exts.flatMap(ext=>[alvo+ext,join(alvo,"index"+ext)]).find(existsSync);
};
const reduzir=s=>s?.replace(/\s+/g," ").replaceAll("|","\\|").replaceAll("<","&lt;").trim().slice(0,102);
function inspecionar(arquivo) {
  if (!arquivo || vistos.has(arquivo)) return;
  vistos.add(arquivo);
  const dados=readFileSync(arquivo,"utf8");
  const f=ts.createSourceFile(arquivo,dados,ts.ScriptTarget.Latest,true);
  const caminho=relative(raiz,arquivo).replaceAll("\\","/");
  const importar=ref=>inspecionar(localizar(arquivo,ref));
  function ler(n) {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier) importar(n.moduleSpecifier.text);
    if (ts.isCallExpression(n) && n.expression.kind===ts.SyntaxKind.ImportKeyword && ts.isStringLiteral(n.arguments[0])) importar(n.arguments[0].text);
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      let tag=n.tagName.getText(f).replace(/^motion\./,"");
      const itens=n.attributes.properties;
      const props=Object.fromEntries(itens.filter(ts.isJsxAttribute).map(a=>[a.name.getText(f),a.initializer?.getText(f)??"true"]));
      const pai=n.parent;
      const tipo=props.type?.replaceAll('"',"");
      if (tag==="input" && ["button","submit"].includes(tipo)) tag="button";
      if (["button","a","input","select","textarea","summary"].includes(tag) || props.role==='"button"') {
        const linha=f.getLineAndCharacterOfPosition(n.getStart(f)).line+1;
        const texto=ts.isJsxOpeningElement(n) && ts.isJsxElement(pai)?pai.children.filter(c=>ts.isJsxText(c)||ts.isJsxExpression(c)).map(c=>c.getText(f)).join(" "):"";
        const rotulo=props["aria-label"]||props.title||texto.trim()||props.placeholder||props.name||props.id||props.type||"Ver contexto";
        let evento=Object.keys(props).find(s=>/^(onClick|onChange|onInput|onPointerDown|onMouseDown|onSelect|onKeyDown|popoverTarget|formAction|href|commandFor)$/.test(s));
        let esperado;
        for(let a=n.parent;a;a=a.parent) {
          if (!ts.isJsxElement(a)) continue;
          const p=a.openingElement;
          if (p.tagName.getText(f)==="form" && tipo!=="button") esperado="formulário";
          if (p.attributes.properties.some(q=>q.name?.getText(f)==="onClick")) esperado??="evento no pai";
        }
        const vazio=evento && /^(?:\{\s*(?:\(\s*\)\s*=>\s*(?:\{\s*\}|null|undefined)|null|undefined)\s*\}|"#")$/.test(props[evento]);
        const valor=tag==="button" && ts.isJsxElement(pai) && pai.children.some(c=>ts.isJsxSelfClosingElement(c) && c.tagName.getText(f)==="selectedcontent");
        const via=vazio?"Revisar":evento || (tag==="summary"?"details":itens.some(ts.isJsxSpreadAttribute)?"propriedades":
          valor?"valor nativo do seletor":props.readOnly?"leitura":esperado ?? (props.disabled?"desabilitado":"Revisar"));
        lista.push({caminho,linha,tag,rotulo:reduzir(rotulo),via,acao:reduzir(props[evento]||props.disabled||"")});
      }
    }
    ts.forEachChild(n,ler);
  }
  ler(f);
}
inspecionar(join(src,"main.jsx"));
lista.sort((a,b)=>a.caminho.localeCompare(b.caminho,"en") || a.linha-b.linha);
const contar=chave=>Object.entries(Object.groupBy(lista,i=>i[chave])).map(([n,l])=>n+" "+l.length).join(", ");
const alertas=lista.filter(i=>i.via==="Revisar");
const md=[
  "# Inventário dos controles do FrameAnything","",
  "O inventário cobre "+lista.length+" declarações em "+new Set(lista.map(i=>i.caminho)).size+" arquivos alcançáveis a partir da entrada do aplicativo. "+contar("tag")+".","",
  "Cada linha aponta para o código. Uma declaração pode criar vários controles na tela. A existência de um evento não comprova a entrega final. Veja os fluxos testados e limitações no [mapa funcional](MAPA-ADSTUDIO.md).","",
  "O comando `npm run mapa` atualiza este arquivo. Foram encontrados "+alertas.length+" itens sem ação aparente. Vínculos por propriedade, formulário ou evento no pai exigem leitura do componente.","",
];
for(const [arquivo,grupo] of Object.entries(Object.groupBy(lista,i=>i.caminho))) {
  md.push("## "+arquivo.slice(14),"","| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |","|---|---|---|---|---|");
  for(const i of grupo) md.push("| ["+i.linha+"](../"+arquivo+"#L"+i.linha+") | "+i.tag+" | "+i.rotulo+" | "+i.via+" | "+i.acao+" |");
  md.push("");
}
const corpo=md.join("\n").replace(/\r/g,"");
if (process.argv.includes("--conferir")) {
  if (readFileSync(pasta,"utf8").replaceAll("\r\n","\n")!==corpo) throw Error("Atualize o inventário com npm run mapa.");
} else writeFileSync(pasta,corpo);
console.log(lista.length+" controles em "+vistos.size+" módulos · "+contar("tag"));
console.log(contar("via"));
for(const i of alertas) console.log(i.caminho+":"+i.linha,i.rotulo);
