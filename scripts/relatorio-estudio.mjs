// Gera um mapa de leitura offline a partir dos relatórios já revisados.
// Não acessa a instalação, as contas ou os arquivos de campanha.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, extname } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const destino = resolve(process.argv[2] || "");
if (extname(destino).toLowerCase() !== ".html") throw Error("Indique o caminho de um novo arquivo .html");
execFileSync(process.execPath, [fileURLToPath(new URL("./mapear-controles.mjs",import.meta.url)), "--conferir"]);
const ler = nome => readFileSync(new URL("../docs/"+nome+".md",import.meta.url),"utf8").replaceAll("\r","");
const mapa = ler("MAPA-ADSTUDIO"), dist = ler("DISTRIBUICAO-ADSTUDIO");
const inventario = ler("CONTROLES-ADSTUDIO");
const esc = s => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const texto = s => esc(s.replace(/\[([^\]]+)\]\([^)]+\)/g,"$1"))
  .replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/`([^`]+)`/g,"<code>$1</code>");
function tabela(doc, titulo, qtd) {
  const secao = doc.split("\n## "+titulo+"\n")[1]?.split("\n## ")[0] || "";
  const linhas = secao.split("\n").filter(s=>s.startsWith("|")).slice(2)
    .map(linha => linha.slice(1,-1).split("|").map(c=>c.trim()));
  if (!linhas.length || linhas.some(l=>l.length!==qtd)) throw Error("Revise a tabela "+titulo);
  return linhas;
}
const secoes = [
  ["abas","Por área",tabela(mapa,"O que cada área faz",3)],
  ["demo","Simulações e limites",tabela(mapa,"Botões de exemplo e respostas antigas",3)],
  ["pistas","Melhorias",tabela(mapa,"Próximas implementações e critérios de aceite",4)],
  ["instalar","Pacotes",tabela(dist,"Evidência desta avaliação",3)],
  ["testes","Testes",tabela(mapa,"Como conferir outra versão",2)]
];
const cabecalhos = {abas:"O que foi conferido",demo:"O que acontece",pistas:"Critério de conclusão",instalar:"O que foi conferido",testes:"O que foi conferido"};
const contagem = inventario.match(/cobre (\d+) declarações .+?button (\d+),/);
const data = mapa.match(/Verificação de (\d{2}\/\d{2}\/\d{4}), versão ([\d.]+)/);
if (!contagem || !data || !mapa.includes(contagem[1]+" declarações") || !mapa.includes(contagem[2]+" botões"))
  throw Error("Atualize o mapa com as contagens e a data desta revisão.");
function ficha(id, campos) {
  const [titulo, fatos, limite] = id==="pistas"?[campos[2],campos[3]]:campos;
  const estado = id==="pistas" ? campos[1] : id==="demo" ? (/Simular |Simulação/.test(titulo)?"Simulação":"Limite")
    : id==="abas" ? fatos.match(/^\*\*(.+?)\.\*\*/)?.[1] : "";
  const tituloLimite = id==="demo"?"Como seguir":id==="instalar"?"O que falta":"Limites";
  return `<details>
    <summary><span>${texto(titulo)}</span>${estado?`<small>${esc(estado)}</small>`:""}</summary>
    <div><h3>${cabecalhos[id]}</h3><p>${texto(id==="abas"?fatos.replace(/^\*\*(.+?)\.\*\* /,""):fatos)}</p>
    ${limite?`<h3>${tituloLimite}</h3><p>${texto(limite)}</p>`:""}</div>
  </details>`;
}
const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>AdStudio · Mapa de funções</title>
<style>
:root{color-scheme:dark;--ink:#f4f3f2;--soft:#b7bbc2;--line:#33373b;--sinal:#ffac64;--paper:#111215;--panel:#191b1e}
*{box-sizing:border-box}body{margin:0;font:16px/1.58 system-ui,sans-serif;color:var(--ink);background:var(--paper)}
main{max-width:920px;margin:auto;padding:clamp(16px,4vw,54px) clamp(16px,3vw,36px);overflow-wrap:anywhere}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
header b{font-size:18px;letter-spacing:-.5px}header b:before{content:"";display:inline-block;width:10px;height:17px;border-radius:3px 5px 1px 1px;background:var(--sinal);transform:skewX(-23deg);margin:0 10px 0 3px}
header span,small,output,footer{font-size:14px;color:var(--soft)}h1{font-size:clamp(28px,5vw,42px);line-height:1.1;margin:1em 0 .35em;letter-spacing:-1.2px}
p{margin:.4em 0 1em}p,footer{max-width:76ch}strong{color:var(--ink)}.guia{border-block:1px solid var(--line);margin:24px 0;padding:14px 0;color:var(--soft)}
.guia b,h3{color:var(--sinal)}code{font-size:.88em;font-family:ui-monospace,monospace;color:var(--soft)}
input,button{color:inherit;background:none;border:1px solid transparent;font:inherit;min-height:44px;border-radius:10px}
input{width:100%;background:var(--panel);border-color:#696d75;padding:10px 13px}input::placeholder{color:#adb1b7}
button{cursor:pointer;padding:6px 10px;color:var(--soft);font-weight:550;font-size:15px}
button:hover,summary:hover{background:var(--panel)}button[aria-pressed=true]{color:var(--sinal);background:#36271c;border-color:#835d39}
nav{display:flex;flex-wrap:wrap;gap:4px;margin:12px 0}output{display:block;min-height:1.6em;font-variant-numeric:tabular-nums}
section{margin:24px 0 32px}h2{font-size:19px;letter-spacing:-.45px;margin:8px 0 12px}
details{border-top:1px solid var(--line)}details:last-child{border-bottom:1px solid var(--line)}summary{list-style:none;display:flex;align-items:center;gap:14px;min-height:58px;cursor:pointer;font-weight:560;padding:12px 8px}
summary::-webkit-details-marker{display:none}summary span{flex:1}summary small{font-weight:450;text-align:right;max-width:36%}
summary:after{content:"+";font:400 21px/1 monospace;color:var(--soft)}details[open] summary:after{content:"−";color:var(--sinal)}
details[open]{background:var(--panel)}details div{padding:0 16px 3px}details p{color:var(--soft)}
h3{font-size:14px;margin:6px 0 0}footer{margin:26px 0} :focus-visible{outline:3px solid var(--sinal);outline-offset:3px}
@media(max-width:500px){summary{gap:8px;font-size:15px;padding-inline:2px}summary small{font-size:13px}nav{gap:0}button{font-size:14px}}
@media print{body{color:#000;background:white}*{color:#000!important;background:white!important}nav,input,output{display:none}details{break-inside:avoid}}
</style></head><body><main>
<header><b>AdStudio</b><span>Prévia ${data[2]} · ${data[1]}</span></header>
<h1>Mapa de funções</h1>
<p>Veja o que foi testado em cada tela, quais ações usam uma conta e quais só mostram exemplos.</p>
<div class="guia"><b>Para salvar um vídeo de grupo</b><br>Em <strong>Editor</strong>, selecione <strong>Grupo</strong> ou a segunda tela de <strong>Dupla</strong>. Em <strong>Gravar MP4</strong>, confira a proteção e o disco. Veja o resultado em <strong>Estúdio → Gravações</strong>. A prévia local pode mostrar o original. Revise o vídeo inteiro antes de enviar.</div>
<div id="filtros" hidden>
<input id="busca" aria-label="Pesquisar em todas as áreas" type="search" placeholder="Pesquisar botão, tela ou assunto" autocomplete="off">
<nav aria-label="Filtrar seção"><button type="button" value="" aria-pressed="true">Tudo</button>
${secoes.map(([id,nome])=>`<button type="button" value="${id}" aria-pressed="false">${nome}</button>`).join("")}</nav>
<output aria-live="polite"></output></div>
${secoes.map(([id,nome,linhas])=>`<section id="${id}"><h2>${nome}</h2>${linhas.map(l=>ficha(id,l)).join("")}</section>`).join("")}
<footer>Foram examinadas ${contagem[1]} declarações de controles, incluindo ${contagem[2]} botões. A leitura do código identifica as ações ligadas aos controles. Os testes individuais cobrem os fluxos descritos em Testes. Este mapa funciona offline e registra a versão acima.</footer>
<script>
const por=s=>document.querySelector(s);
const normal=s=>s.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().trim();
const itens=[...document.querySelectorAll("details")].map(el=>({el,texto:normal(el.textContent)}));
const botoes=[...document.querySelectorAll("nav button")];
function filtrar(){
 const secao=por("button[aria-pressed=true]").value;
 const palavras=normal(por("#busca").value).split(/\\s+/);
 let quantos=0;
 for(const {el,texto} of itens){
   el.hidden=!!(secao && el.parentElement.id!==secao) || !palavras.every(p=>texto.includes(p));
   if(!el.hidden)quantos++;
 }
 for(const s of document.querySelectorAll("section"))s.hidden=!s.querySelector("details:not([hidden])");
 por("output").textContent=quantos===0?"Nenhum resultado. Mude a busca ou escolha Tudo.":quantos===1?"1 resultado":quantos+" resultados";
}
for(const b of botoes)b.addEventListener("click",()=>{
 for(const outro of botoes)outro.setAttribute("aria-pressed",String(b===outro));
 filtrar();
});
por("#busca").addEventListener("input",filtrar);
filtrar();por("#filtros").hidden=false;
</script></main></body></html>`;
writeFileSync(destino,html,{encoding:"utf8",flag:"wx"});
console.log("Mapa gerado com",secoes.reduce((n,[,,l])=>n+l.length,0),"itens.");
