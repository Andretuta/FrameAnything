import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { createInterface } from "node:readline";
import { setTimeout as esperar } from "node:timers/promises";
import { hostPermitido } from "../../server/rede.js";
import { criarRegistro } from "./registro.mjs";

const host = "127.0.0.1";
const arquivos = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/estilo.css", ["estilo.css", "text/css; charset=utf-8"]],
  ["/painel.js", ["painel.js", "text/javascript; charset=utf-8"]],
  ["/marca.svg", ["../../interface/src/estilo/marca.svg", "image/svg+xml"]],
  ["/jakarta.ttf", ["../../oraculo/web/PlusJakartaSans.ttf", "font/ttf"]],
  ["/mono.ttf", ["../../motion_pacotes/code2mp4.cinematic/assets/JetBrainsMono-400.ttf", "font/ttf"]],
]);

// Somente assinaturas locais de leitura. Os dois fluxos já enviam pings
// a cada 25 e 15 segundos. Eles não entram nos relógios do pedido.
async function acompanhar(canal, porta, registro, sinal) {
  const url = "http://" + host + ":" + porta + "/api/studio/" + (canal === "chat" ? "chat" : "gravacoes");
  while (!sinal.aborted) {
    const controle = new AbortController();
    const signal = AbortSignal.any([sinal,controle.signal]);
    const vigia = setTimeout(() => controle.abort(), 45000);
    try {
      const fluxo = await fetch(url + "/eventos", {signal, redirect:"error"});
      if (!fluxo.ok || !fluxo.headers.get("content-type")?.startsWith("text/event-stream")) throw Error();
      const linhas = createInterface({input:Readable.fromWeb(fluxo.body), crlfDelay:Infinity});
      let eventos = 0;
      // Não importar mensagens anteriores. Se uma ação chegar durante a leitura
      // do estado, o fluxo mais novo tem precedência sobre aquela fotografia.
      if (canal === "chat") {
        fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(5000)]),redirect:"error"})
          .then(r => r.ok ? r.json() : null)
          .then(estado => {
            if (!signal.aborted && estado && !eventos) registro.sincronizar(estado);
          }).catch(() => {});
      }
      registro.canal(canal,true);
      for await (const linha of linhas) {
        vigia.refresh();
        if (!linha.startsWith("data:")) continue;
        const evento = JSON.parse(linha.slice(5));
        if (canal === "chat" && ["turno","mensagem","sincronizar"].includes(evento.tipo)) eventos++;
        registro[canal](evento);
      }
    } catch { /* Sem dados brutos do estúdio nos erros da página. */ }
    finally {
      clearTimeout(vigia);
      controle.abort();
      registro.canal(canal,false);
    }
    if (!sinal.aborted) await esperar(2000, null, {signal:sinal}).catch(()=>{});
  }
}

export function criarPainel({portaEstudio=31727}={}) {
  const registro = criarRegistro();
  const clientes = new Map();
  let controle, intervalo, desligar;
  function publicar() {
    registro.conferirSilencio();
    const estado = registro.resumo();
    const chave = JSON.stringify(estado);
    for (const [res, cliente] of clientes) {
      if (res.writableLength > 512_000) { res.destroy(); continue; }
      if (cliente.estado !== chave) {
        res.write("data: " + JSON.stringify({estado, linhas:registro.desde(cliente.ultimo)}) + "\n\n");
        cliente.ultimo = estado.ultimo;
        cliente.estado = chave;
        cliente.ping = Date.now();
      } else if (Date.now()-cliente.ping > 12_000) {
        res.write(": ativo\n\n");
        cliente.ping = Date.now();
      }
    }
  }
  function parar() {
    clearInterval(intervalo);
    clearTimeout(desligar);
    controle?.abort();
    controle = null;
  }
  const servidor = createServer(async (req,res) => {
    const porta = servidor.address().port;
    const {origin,host:destino} = req.headers;
    res.setHeader("Cache-Control","no-store");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Content-Security-Policy","default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'");
    res.setHeader("Cross-Origin-Resource-Policy","same-origin");
    if (!hostPermitido(destino,porta) || (origin !== undefined && origin !== "http://"+destino) ||
        (["/eventos", "/relatorio.json"].includes(req.url) && ["cross-site","same-site"].includes(req.headers["sec-fetch-site"]))) {
      res.writeHead(403).end(); return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405).end(); return; }
    if (req.url === "/relatorio.json") {
      const dados = Buffer.from(JSON.stringify(registro.relatorio(), null, 2));
      res.writeHead(200,{"Content-Type":"application/json; charset=utf-8","Content-Length":dados.length});
      res.end(req.method === "HEAD" ? undefined : dados);
      return;
    }
    if (req.url === "/eventos" && req.method === "GET") {
      res.writeHead(200,{"Content-Type":"text/event-stream; charset=utf-8","X-Accel-Buffering":"no"});
      res.write("retry: 2000\n\n");
      clientes.set(res,{ultimo:0});
      clearTimeout(desligar);
      if (!controle) {
        controle = new AbortController();
        for (const canal of ["chat","video"]) void acompanhar(canal,portaEstudio,registro,controle.signal);
        intervalo = setInterval(publicar,250);
      }
      publicar();
      res.on("close",()=>{
        clientes.delete(res);
        if (!clientes.size && controle) desligar = setTimeout(parar,3000).unref();
      });
      return;
    }
    const arquivo = arquivos.get(req.url);
    if (!arquivo) { res.writeHead(404).end(); return; }
    try {
      const dados = await readFile(new URL(arquivo[0],import.meta.url));
      res.writeHead(200,{"Content-Type":arquivo[1],"Content-Length":dados.length}).end(dados);
    } catch { res.writeHead(500).end(); }
  });
  function fechar() {
    parar();
    for (const res of clientes.keys()) res.end();
    servidor.close();
    servidor.closeAllConnections();
  }
  return { servidor, fechar };
}

if (import.meta.main) {
  const { servidor, fechar } = criarPainel();
  servidor.once("error", e => {
    console.error(e.code === "EADDRINUSE" ? "A porta 31728 já está em uso." : "O monitor local não pôde iniciar.");
    process.exitCode=1;
  });
  servidor.listen(31728,host,()=>console.log("FrameAnything · Diagnóstico em http://127.0.0.1:31728/"));
  process.once("SIGINT",fechar);
  process.once("SIGTERM",fechar);
}
