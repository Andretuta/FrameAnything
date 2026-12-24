import { combinarReferencias, medirQuadro, sintetizarReferencia } from "./perfilReferencia.js";
import { ehMidia } from "./midiaCenas.js";
import { medirFaixa, pulsacao } from "./sinaisReferencia.js";

// A decodificação do navegador lê o arquivo inteiro. Só abra o áudio
// de clipes curtos, limitando também o volume de bytes e o trabalho por vez.
async function medirAudio(arquivo, duracao, signal) {
  if(duracao<3 || duracao>30 || arquivo.size>16*1024*1024 || !globalThis.OfflineAudioContext)return null;
  try {
    const audio=new OfflineAudioContext(1,1,12000);
    const bytes=await arquivo.arrayBuffer();
    signal.throwIfAborted();
    const dados=await audio.decodeAudioData(bytes);
    signal.throwIfAborted();
    return pulsacao(dados.getChannelData(0),dados.sampleRate);
  } catch {
    signal.throwIfAborted();
    return null; // Referência sem trilha ou sem decodificador compatível.
  }
}

function aguardar(el, evento, signal) {
  return new Promise((resolve,reject)=>{
    const encerrar = erro=>{
      clearTimeout(limite);
      el.removeEventListener(evento,ok);
      el.removeEventListener("error",falhar);
      signal.removeEventListener("abort",cancelar);
      if(erro)reject(erro);else resolve();
    };
    const falhar = ()=>encerrar(new Error("Não consegui abrir a referência. Use uma imagem ou um vídeo compatível com este navegador."));
    const ok=()=>encerrar();
    const cancelar=()=>encerrar(signal.reason);
    const limite=setTimeout(falhar,6000);
    el.addEventListener(evento,ok);
    el.addEventListener("error",falhar);
    signal.addEventListener("abort",cancelar);
    if(signal.aborted)cancelar();
  });
}

async function medir(arquivo,signal,progresso) {
  const video=arquivo.type.startsWith("video/");
  const el=document.createElement(video ? "video" : "img");
  const url=URL.createObjectURL(arquivo);
  const canvas=document.createElement("canvas");
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  try{
    if(!ctx)throw new Error("A leitura de cores não está disponível neste navegador.");
    if(video){el.muted=true;el.playsInline=true;el.preload="auto";}
    const pronto=aguardar(el,video ? "loadeddata" : "load",signal);
    el.src=url;
    await pronto;
    signal.throwIfAborted();
    const w=el.videoWidth || el.naturalWidth, h=el.videoHeight || el.naturalHeight;
    const segundos=video ? Math.min(15,el.duration) : 0;
    if(!w || !h || (video && !Number.isFinite(segundos)))throw new Error("Não encontrei a duração ou o tamanho do arquivo.");
    const n=video ? Math.min(46,Math.max(2,1+Math.floor(segundos*3))) : 1;
    canvas.width=w>h ? 64 : 36;
    canvas.height=w>h ? 36 : 64;
    const quadros=[], faixas=[];
    const detalhe=document.createElement("canvas");
    detalhe.width=Math.round(w*320/Math.max(w,h)) || 1;
    detalhe.height=Math.round(h*320/Math.max(w,h)) || 1;
    const ctxDetalhe=detalhe.getContext("2d",{willReadFrequently:true});
    for(let i=0;i<n;i++) {
      signal.throwIfAborted();
      if(video && i>0 && segundos>.01) {
        const quadro=aguardar(el,"seeked",signal);
        el.currentTime=i*(segundos-.01)/(n-1);
        await quadro;
      }
      ctx.drawImage(el,0,0,canvas.width,canvas.height);
      quadros.push(medirQuadro(ctx.getImageData(0,0,canvas.width,canvas.height)));
      if(ctxDetalhe && i%Math.ceil(n/8)===0) {
        ctxDetalhe.drawImage(el,0,0,detalhe.width,detalhe.height);
        faixas.push(medirFaixa(ctxDetalhe.getImageData(0,0,detalhe.width,detalhe.height)));
      }
      progresso(.92*(i+1)/n);
    }
    const bpm=video ? await medirAudio(arquivo,el.duration,signal) : null;
    progresso(1);
    return {...sintetizarReferencia(quadros,segundos),bpm,faixas};
  }finally{
    el.removeAttribute("src");
    if(video)el.load();
    URL.revokeObjectURL(url);
  }
}

export async function analisarReferencias(arquivos, signal, atualizar) {
  if(!arquivos.length || arquivos.length>3)throw new Error("Escolha entre um e três arquivos.");
  if(arquivos.some(f=>!f.size || !ehMidia(f) || f.type.startsWith("audio/"))) throw new Error("Use fotos JPEG, PNG, WebP ou vídeos MP4 e WebM.");
  const medidas=[];
  for (const arquivo of arquivos) {
    signal.throwIfAborted();
    medidas.push(await medir(arquivo,signal,p=>atualizar(Math.round(100*(medidas.length+p)/arquivos.length))));
  }
  return combinarReferencias(medidas);
}
