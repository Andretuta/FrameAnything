import { createHash } from "node:crypto";

// O pedido pode ampliar a protecao. Nenhuma opção desliga a proteção obrigatória.
export function opcoesValidas(p) {
  if (p === undefined) return true;
  return p !== null && typeof p === "object" && !Array.isArray(p) &&
    Object.keys(p).every(k=>["modo","todas","faixa"].includes(k)) &&
    ["numeros","texto"].includes(p.modo) && typeof p.todas === "boolean" &&
    (p.faixa === undefined || Array.isArray(p.faixa) && p.faixa.length===2 &&
      p.faixa.every(n=>Number.isInteger(n) && n>=0 && n<=100) &&
      p.faixa[1]>p.faixa[0] && p.faixa[1]-p.faixa[0]<=90);
}

export const numeroVisivel = s => typeof s === "string" &&
  /(?:\p{Nd}[\p{Cf}\p{Pd}\s.:_()+/\[\]]*){7}\p{Nd}/u.test(s.normalize("NFKC"));

const resumo = dados => createHash("sha256").update(JSON.stringify(dados)).digest("hex");
// Marcas locais para impedir que uma cópia com outro nome/ID contorne a regra.
// Nem o original, nem um texto reconhecido, nem estas marcas vão para a IA.
export const marca = a => resumo(["grupo",a.sha256]);
export function prepararProtecao(d,entrada,recebidos,privados,marcas) {
  const {modo="numeros",todas=false,faixa}=d.protecao ?? {};
  const lista=[...recebidos.values()];
  const conhecidos=new Set(entrada.ficha.arquivos.filter(a=>a.grupo).map(a=>a.id));
  for (const a of lista) if (a.tipo!=="audio" && (privados.has(a.id) || conhecidos.has(a.id))) marcas.add(marca(a));
  const origens=new Set();
  const arquivos=lista.map(({id,nome,tipo,sha256})=>{
    const protegido=tipo!=="audio" && (todas || marcas.has(marca({sha256})));
    if (protegido) origens.add(id);
    return {id,nome,tipo,sha256,protegido};
  });
  if (!origens.size) return {arquivos};
  const {plano,video}=entrada;
  const analisados=video.montagem.cenas.reduce((n,c,i)=>{
    const q=(plano.mapa[i+1]?.frame ?? plano.quadros)-plano.mapa[i].frame;
    const usadas=[c.arquivo, c.segundo].filter(a=>a && origens.has(a.id)).length;
    return n+q*usadas;
  },0);
  const lacre=resumo([1,d.trabalhoId,d.revisaoEdicao,d.formatos,modo,faixa,arquivos]);
  return {arquivos,protecao:{modo,faixa,lacre,analisados,origens:origens.size}};
}

export function conferirProtecao(r,protecao,quadros) {
  if (!protecao) return r===undefined;
  return r?.versao===1 && r.lacre===protecao.lacre && r.modo===protecao.modo &&
    r.origens===protecao.origens && r.analisados>0 && r.analisados===protecao.analisados &&
    (r.sequenciais===undefined || (Number.isSafeInteger(r.sequenciais) && r.sequenciais>=0 && r.sequenciais<=r.analisados)) &&
    r.conferidos===quadros && Number.isSafeInteger(r.cobertos) && r.cobertos>=0 && r.cobertos<=r.analisados &&
    Number.isSafeInteger(r.integrais) && r.integrais>=0 && r.integrais<=r.cobertos && r.integrais<r.analisados;
}
