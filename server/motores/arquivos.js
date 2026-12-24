import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { join, resolve } from "node:path";
import { once } from "node:events";
import { finished } from "node:stream/promises";
import { FORMATOS } from "../../interface/src/studio/montagem.js";
import { Falha, uuid } from "./plano.js";
import { conferirProtecao } from "./privacidade.js";

const GiB = 1024**3;
const falhaDados = () => new Falha(409,"O arquivo não passou na verificação. Faça uma nova gravação.");
export function exigirEspaco(pasta, bytes=0, cenas) {
  const falta = () => {
    const { bavail, bsize } = fs.statfsSync(pasta);
    return bavail*bsize < bytes+400_000_000;
  };
  if (!falta()) return;
  // Quadros guardados são refazíveis: saem antes de recusar. pastaReal impede seguir uma junção.
  if (cenas) try { fs.rmSync(pastaReal(cenas),{ recursive:true, force:true, maxRetries:3 }); } catch { /* A nova medição decide. */ }
  if (falta()) throw new Falha(507,"Libere espaço no disco antes de gravar. Reserve pelo menos 400 MB além das mídias.");
}
export function pastaReal(pasta) {
  if (!fs.lstatSync(pasta).isDirectory() || fs.realpathSync(pasta)!==resolve(pasta)) throw falhaDados();
  return pasta;
}
export function gravarJson(pasta, nome, conteudo) {
  const tmp = join(pasta,nome+"."+randomUUID()+".tmp");
  try {
    fs.writeFileSync(tmp,JSON.stringify(conteudo),{ flag:"wx", mode:0o600, flush:true });
    fs.renameSync(tmp,join(pasta,nome));
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}
export function lerJson(pasta,nome) {
  const arq=join(pasta,nome), s=fs.lstatSync(arq);
  if (!s.isFile() || s.size>1_000_000) throw falhaDados();
  return JSON.parse(fs.readFileSync(arq,"utf8"));
}
export function apagarTemporarios(pasta,id) {
  if (!uuid(id) || !fs.existsSync(pasta)) return;
  const tmp = join(pastaReal(pasta),"trabalho");
  if (!fs.existsSync(tmp)) return;
  // A marca deve pertencer exatamente a este trabalho. Nunca apagar a pasta
  // recebida de um pedido, o diretório de entrega ou uma junção.
  if (lerJson(pastaReal(tmp),"dono.json").id===id) {
    const opcoes={ recursive:true, force:true, maxRetries:3, retryDelay:100 };
    // A marca sai por último: se algo estiver preso, a próxima tentativa ainda reconhece a sobra.
    for (const nome of fs.readdirSync(tmp)) if (nome!=="dono.json") fs.rmSync(join(tmp,nome),opcoes);
    fs.rmSync(tmp,opcoes);
  }
}

export function extensao(cab, tipo) {
  const consta = (assinatura,i=0) => cab.toString("ascii",i,i+assinatura.length)===assinatura;
  const bytes = (...lista) => lista.every((v,i)=>cab[i]===v);
  if (tipo==="imagem") {
    if (bytes(137,80,78,71,13,10,26,10)) return "png";
    if (bytes(255,216,255)) return "jpg";
    if (consta("RIFF") && consta("WEBP",8)) return "webp";
  } else {
    if (consta("ftyp",4)) return tipo==="audio" ? "m4a" : "mp4";
    if (bytes(26,69,223,163)) return "webm";
    if (tipo==="audio") {
      if ((consta("RIFF") || consta("RF64")) && consta("WAVE",8)) return "wav";
      if (consta("OggS")) return "ogg";
      if (consta("fLaC")) return "flac";
      if (cab[0]===255 && (cab[1] & 246)===240) return "aac";
      if (consta("ID3") || cab[0]===255 && (cab[1]&224)===224) return "mp3";
    }
  }
  throw new Falha(415,"O conteúdo não corresponde ao tipo de mídia esperado.");
}

// Um só envio por trabalho de cada vez. Nada é convertido em base64 ou gravado no estado.
export async function receber(req, pasta, arq, usados, anterior, sinal) {
  const tamanho=Number(req.headers["content-length"]);
  if (req.headers["content-type"]!=="application/octet-stream" || req.headers["content-encoding"])
    throw new Falha(415,"Envie o arquivo local sem compactar.");
  if (!Number.isSafeInteger(tamanho) || tamanho<12) throw new Falha(400,"Confira o tamanho do arquivo.");
  if (tamanho>GiB || usados+tamanho>3*GiB) throw new Falha(413,"Use até 1 GB por arquivo e 3 GB por gravação.");
  const cenas=join(pasta,"..","..","cenas"); // pasta é <gravações>/<id>/trabalho
  exigirEspaco(pasta,tamanho,cenas);
  const parcial=join(pasta,randomUUID()+".parte");
  const hash=createHash("sha256");
  let inicio=Buffer.alloc(0), recebidos=0, proxima=16*1024*1024;
  const saida=fs.createWriteStream(parcial,{ flags:"wx", mode:0o600, signal:sinal });
  const fim=finished(saida);
  fim.catch(()=>{});
  try {
    for await (const bloco of req) {
      sinal.throwIfAborted();
      if (saida.errored) throw saida.errored;
      recebidos+=bloco.length;
      if (recebidos>tamanho) throw new Falha(413,"O envio passou do tamanho informado.");
      if (recebidos>proxima) {
        exigirEspaco(pasta,tamanho-recebidos,cenas);
        proxima+=16*1024*1024;
      }
      if (inicio.length<16) inicio=Buffer.concat([inicio,bloco.subarray(0,16-inicio.length)]);
      hash.update(bloco);
      if (!saida.write(bloco)) await once(saida,"drain",{ signal:sinal });
    }
    saida.end();
    await fim;
    sinal.throwIfAborted();
    if (recebidos!==tamanho) throw new Falha(400,"O envio ficou incompleto. Tente outra vez.");
    const sha256=hash.digest("hex");
    if (anterior) {
      if (sha256!==anterior.sha256) throw new Falha(409,"Este ID já recebeu outro conteúdo. Confira a mídia no editor.");
      return anterior;
    }
    const nome=arq.id+"."+extensao(inicio,arq.tipo);
    fs.renameSync(parcial,join(pasta,nome));
    return { id:arq.id, tipo:arq.tipo, nome, bytes:tamanho, sha256 };
  } finally {
    if (!saida.closed) saida.destroy();
    await fim.catch(()=>{});
    if (fs.existsSync(parcial)) fs.unlinkSync(parcial);
  }
}

export const nomeVideo = formato => "video-"+formato.replace(":","x")+".mp4";
const nomeCapa = formato => "capa-"+formato.replace(":","x")+".jpg";
export async function integridade(caminho) {
  const s=fs.lstatSync(caminho);
  if (!s.isFile() || s.nlink!==1 || s.size<=0) throw falhaDados();
  const hash=createHash("sha256");
  for await (const buf of fs.createReadStream(caminho)) hash.update(buf);
  return { bytes:s.size, sha256:hash.digest("hex") };
}
export async function manifestar(pasta, dados, resultados, plano, protecao) {
  pastaReal(pasta);
  if (!Array.isArray(resultados) || resultados.length!==dados.formatos.length ||
      JSON.stringify(lerJson(pasta,"edit.json"))!==JSON.stringify(plano.mapa)) throw falhaDados();
  const videos = [];
  const arquivos = { "edit.json":await integridade(join(pasta,"edit.json")) };
  for (const [i,formato] of dados.formatos.entries()) {
    const r=resultados[i], [largura,altura]=FORMATOS[formato];
    if (!!dados.privado!==!!protecao || !conferirProtecao(r?.protecao,protecao,plano.quadros))
      throw new Falha(422,"A proteção de telefones não foi comprovada em todos os quadros. O MP4 não foi liberado.");
    const nome=nomeVideo(formato);
    const info=await integridade(join(pasta,nome));
    if (r.formato!==formato || r.bytes!==info.bytes || r.largura!==largura || r.altura!==altura ||
        r.fps!==dados.fps || r.quadros!==plano.quadros || r.segundos!==r.quadros/r.fps ||
        !Number.isInteger(r.amostras) || r.amostras<1 || !Number.isFinite(r.erroMaximo) || r.erroMaximo>9 ||
        typeof r.som!=="boolean" || dados.semSom && r.som ||
        (r.som ? (!Number.isFinite(r.lufs) || Math.abs(r.lufs+14)>.5 || !Number.isFinite(r.pico) || r.pico>=-1)
          : r.pico!==null || r.lufs!==null)) throw falhaDados();
    arquivos[nome]=info;
    const capa=nomeCapa(formato);
    arquivos[capa]=await integridade(join(pasta,capa));
    const publicado={ ...r, arquivo:nome, capa, sha256:info.sha256 };
    if (protecao) {
      const {versao,modo,origens,analisados,cobertos,integrais,conferidos}=r.protecao;
      publicado.protecao={versao,modo,origens,analisados,cobertos,integrais,conferidos};
      if (r.protecao.sequenciais) publicado.protecao.sequenciais=r.protecao.sequenciais;
    }
    videos.push(publicado);
  }
  const manifesto={ ...(dados.motoresCena && {motoresCena:dados.motoresCena}), trabalhoId:dados.trabalhoId, revisaoEdicao:dados.revisaoEdicao, arquivos, resultados:videos };
  gravarJson(pasta,"manifesto.json",manifesto);
  return manifesto;
}

const conferidos = new WeakMap();
export async function localizar(pasta,dados,arquivo) {
  if (dados.etapa!=="concluido" || !["edit.json", ...dados.formatos.map(nomeVideo), ...dados.formatos.map(nomeCapa)].includes(arquivo))
    throw new Falha(404,"Arquivo de entrega indisponível.");
  const destino=pastaReal(join(pastaReal(pasta),"entrega"));
  const manifesto=lerJson(destino,"manifesto.json");
  if (manifesto.trabalhoId!==dados.trabalhoId || manifesto.revisaoEdicao!==dados.revisaoEdicao) throw falhaDados();
  const caminho=join(destino,arquivo);
  const esperado=manifesto.arquivos[arquivo];
  if (!esperado) throw new Falha(404,"Arquivo de entrega indisponível.");
  // O player faz vários pedidos parciais para o mesmo MP4. Recalcular o hash
  // apenas se o arquivo ou a assinatura esperada mudarem entre essas leituras.
  const st=fs.lstatSync(caminho,{bigint:true});
  if (!st.isFile() || st.nlink!==1n) throw falhaDados();
  const selo=[st.ino,st.dev,st.mtimeNs,st.ctimeNs,st.size,esperado.bytes,esperado.sha256].join(":");
  if (!conferidos.has(dados)) conferidos.set(dados,new Map());
  const previos=conferidos.get(dados);
  if (previos.get(arquivo)===selo) return caminho;
  const atual=await integridade(caminho);
  if (atual.bytes!==esperado?.bytes || atual.sha256!==esperado.sha256) throw falhaDados();
  previos.set(arquivo,selo);
  return caminho;
}
