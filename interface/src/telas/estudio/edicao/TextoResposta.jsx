import { tr } from "../../../i18n/locale.js";
import { memo } from "react";

// Renderiza somente o subconjunto usado pelo estúdio. HTML, URLs e nomes
// citados em texto livre não disparam comandos nem carregam conteúdo remoto.
function linha(texto) {
  const partes=texto.split(/(\*\*[^\n*]{1,1400}\*\*|`[^`\n]{1,1400}`|\bAD-\d+\b)/gi);
  return partes.map((s,i)=>{
    if(i%2===0)return s;
    if(s.startsWith("**"))return <strong key={i}>{s.slice(2,-2)}</strong>;
    if(s.startsWith("`"))return <code key={i}>{s.slice(1,-1)}</code>;
    return <span key={i} className="st-referencia-video">{s}</span>;
  });
}
const lista=/^\s{0,4}([-+*]|\d{1,3}[.)])\s+(.+)$/;
const titulo=/^#{1,5}\s+(.+)/;
const citacao=/^>\s?/;
const colunas=s=>s.trim().replace(/^\||\|$/g,"").split("|").map(c=>c.trim());
function tabela(textos,i) {
  if(!textos[i]?.includes("|") || !textos[i+1]?.includes("|"))return false;
  const cabecalho=colunas(textos[i]), tracos=colunas(textos[i+1]);
  return tracos.length>1 && tracos.length===cabecalho.length && tracos.every(s=>/^:?-{2,}:?$/.test(s));
}
export default memo(function TextoResposta({ texto }) {
  const linhas=texto.split(/\r?\n/);
  const blocos=[];
  for(let i=0;i<linhas.length;){
    const chave=i, atual=linhas[i];
    if(!atual.trim()){i++;continue;}
    if(atual.startsWith("```")){
      const codigo=[];
      i++;
      while(i<linhas.length && !linhas[i].startsWith("```"))codigo.push(linhas[i++]);
      i++;
      blocos.push(<pre key={chave} tabIndex={0}><code>{codigo.join("\n")}</code></pre>);
    }else if(tabela(linhas,i)){
      const titulos=colunas(atual), linhasCorpo=[];
      i+=2;
      while(linhas[i]?.includes("|"))linhasCorpo.push(colunas(linhas[i++]));
      blocos.push(<div key={chave} role="region" aria-label={tr("Reply table")} className="st-rolar-tabela" tabIndex={0}>
        <table><thead><tr>{titulos.map((s,j)=><th key={j} scope="col">{linha(s)}</th>)}</tr></thead>
          <tbody>{linhasCorpo.map((itens,j)=><tr key={j}>{itens.map((s,k)=><td key={k}>{linha(s)}</td>)}</tr>)}</tbody>
        </table></div>);
    }else if(lista.test(atual)){
      const numerada=/^\s*\d/.test(atual), Tag=numerada?"ol":"ul", itens=[];
      while(i<linhas.length && lista.test(linhas[i]) && /^\s*\d/.test(linhas[i])===numerada)itens.push(lista.exec(linhas[i++])[2]);
      blocos.push(<Tag key={chave} start={numerada?parseInt(atual,10):undefined}>{itens.map((s,k)=><li key={k}>{linha(s)}</li>)}</Tag>);
    }else if(titulo.test(atual)){
      blocos.push(<h3 key={chave}>{linha(titulo.exec(atual)[1])}</h3>);i++;
    }else if(citacao.test(atual)){
      blocos.push(<blockquote key={chave}>{linha(atual.replace(citacao,""))}</blockquote>);i++;
    }else{
      const frases=[atual];
      i++;
      while(linhas[i]?.trim() && !linhas[i].startsWith("```") && !lista.test(linhas[i]) &&
        !titulo.test(linhas[i]) && !citacao.test(linhas[i]) && !tabela(linhas,i))frases.push(linhas[i++]);
      blocos.push(<p key={chave}>{linha(frases.join("\n"))}</p>);
    }
  }
  return <div className="st-conv-texto st-texto-formatado">{blocos}</div>;
});
