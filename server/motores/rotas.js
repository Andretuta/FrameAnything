import express from "express";
import { soSemRede } from "../rede.js";
import { Falha } from "./plano.js";

const base="/ads/gravacoes";
const tratar = (fn,status=200) => async (req,res)=>{
  try {
    const resposta=await fn(req,res);
    if (resposta!==undefined && !res.headersSent) res.status(status).json(resposta);
  } catch (e) {
    if (res.headersSent || res.destroyed) return;
    if (e instanceof Falha) return res.status(e.status).json({erro:e.message});
    const espaco=e.code==="ENOSPC";
    res.status(espaco?507:503).json({erro:espaco?"Libere espaço e tente novamente.":"Não consegui acessar a gravação neste PC."});
  }
};

export function rotasGravacoes(router, fila, aberto, revisando = () => false) {
  const json=express.json({limit:"8kb",inflate:false});
  router.use([base,"/ads/saida","/ads/motores"], soSemRede(aberto),(req,res,next)=>{
    res.set({"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"});
    if ((req.headers.origin && req.headers.origin!=="http://"+req.headers.host) ||
        (req.headers["sec-fetch-site"] && !["same-origin","none"].includes(req.headers["sec-fetch-site"])))
      return res.status(403).json({erro:"Abra a gravação no próprio estúdio."});
    if (req.method!=="POST") return next();
    if (!req.is("application/json")) return res.status(415).json({erro:"Pedido de gravação inválido."});
    json(req,res,e=>e?res.status(400).json({erro:"Dados de gravação inválidos."}):next());
  });
  // Reserve a placa entre a captura e a comparação. Leituras e cancelamentos continuam disponíveis.
  router.post([base, base+"/quadro", base+"/:id/retomar", "/ads/motores/conferir", "/ads/motores/opcionais"], (_req,res,next)=>{
    if (revisando()) return res.status(409).json({code:"OCUPADO",erro:"Aguarde a revisão visual terminar."});
    next();
  });
  router.get("/ads/motores",tratar(()=>fila.descrever()));
  router.post("/ads/motores/conferir",tratar(()=>fila.diagnosticar()));
  router.get(base,tratar(()=>fila.estado()));
  router.get(base+"/discos",tratar(()=>fila.discos()));
  router.get(base+"/ficha/:id",tratar(req=>fila.ficha(req.params.id)));
  router.post(base,tratar(req=>fila.solicitar(req.body),202));
  router.post(base+"/quadro",tratar(async (req,res)=>{
    // Fechar a janela ou cancelar a chamada libera a placa.
    const desistencia=new AbortController();
    res.once("close",()=>desistencia.abort());
    res.type("jpeg").send(await fila.quadro(req.body,desistencia.signal));
  }));
  router.get(base+"/eventos",tratar((req,res)=>{
    // Somente leitura. Abrir a página ou reconectar o SSE nunca cria trabalho.
    const dados=fila.estado();
    res.set({"Content-Type":"text/event-stream; charset=utf-8","Connection":"keep-alive","X-Accel-Buffering":"no"});
    res.flushHeaders();
    const publicar=d=>{
      if (res.writableLength>1_000_000) return res.end();
      res.write("id: "+d.revisao+"\ndata: "+JSON.stringify(d)+"\n\n");
    };
    publicar(dados);
    const pulso=setInterval(()=>res.write(": fila\n\n"),15000).unref();
    const fechar=()=>res.end();
    fila.eventos.on("mudou",publicar).once("fechar",fechar);
    res.once("close",()=>{
      clearInterval(pulso);
      fila.eventos.off("mudou",publicar).off("fechar",fechar);
    });
  }));
  router.get(base+"/:id",tratar(req=>fila.ver(req.params.id)));
  router.put(base+"/:id/midia/:arquivo",tratar(req=>fila.enviar(req.params.id,req.params.arquivo,req)));
  router.post(base+"/:id/retomar",tratar(req=>fila.retomar(req.params.id)));
  router.post(base+"/:id/cancelar",tratar(req=>fila.cancelar(req.params.id)));
  router.get("/ads/saida/:id/:arquivo",tratar(async (req,res)=>{
    const {id,arquivo}=req.params, caminho=await fila.saida(id,arquivo);
    const nome=arquivo==="edit.json" ? arquivo : "cinetic-"+id.slice(0,8)+"-"+arquivo.slice(6);
    res.set("Content-Disposition",(req.query.baixar==="1" || arquivo==="edit.json" ? "attachment" : "inline")+'; filename="'+nome+'"');
    res.sendFile(caminho,{acceptRanges:true,cacheControl:false,dotfiles:"allow"},e=>{
      if (!e || res.headersSent || res.destroyed) return;
      res.status(e.status===416?416:404).end();
    });
  }));
}
