// Entrada isolada do gravador. Um relógio inteiro, nenhuma conexão com a campanha,
// com o chat ou com o armazenamento da aba que iniciou o trabalho.
import { createRoot } from "react-dom/client";
import { posicionar } from "./studio/posicionarMidia.js";
import { flushSync } from "react-dom";
import { Quadro } from "./telas/estudio/PalcoMontagem.jsx";
import { linhaDoTempo, FORMATOS, faltaMidia } from "./studio/montagem.js";
import { ensaiarPlano } from "./studio/ensaioCinetic.js";
import "./estilo/base-v2.css";
import "./estilo/studio-theme.css";
import "./estilo/montagem.css";

const visor = document.getElementById("quadro");
const raiz = createRoot(visor, { onUncaughtError: () => { falhou = true; } });
const fontes = new Map();
const protegidas = new Set(), preparadas = new Map();
let v, linha, plano, falhou = false, revisao = false;
// Revisão: a prévia WebGL2 do editor desenha o 3D. Só se liga por revisar(),
// numa página que nunca chamou preparar(). A gravação continua exigindo a arte real.
async function previa3D() {
  for (let n = 0; n < 250; n++) {
    if (visor.querySelector("span[role=status]")) throw Error("WEBGL");
    const tela = visor.querySelector("canvas[data-arte-3d]");
    if (tela?.width) {
      if (tela.getContext("2d").getImageData(tela.width >> 1, tela.height >> 1, 1, 1).data[3] !== 255) throw Error("WEBGL");
      return;
    }
    await new Promise(ok => setTimeout(ok, 20));
  }
  throw Error("WEBGL");
}
function midiaFinal(arquivo, cena) {
  const src = fontes.get(arquivo?.id);
  if (!src) throw Error("MIDIA");
  const estilo = { objectFit: cena.ajuste === "conter" ? "contain" : "cover", objectPosition: cena.x + "% " + cena.y + "%" };
  // A imagem original do grupo nunca é montada no palco. O canvas recebe
  // somente o quadro já coberto, inclusive no primeiro frame e na tela dupla.
  if (protegidas.has(arquivo.id)) return <canvas key={arquivo.id} data-origem={arquivo.id}
    className="st-cena-midia" style={estilo} />;
  return arquivo.tipo === "imagem"
    ? <img key={arquivo.id} className="st-cena-midia" alt="" src={src} style={estilo} />
    : <video key={arquivo.id} className="st-cena-midia" muted playsInline preload="auto" src={src} style={estilo} />;
}
async function prepararProtecao(frame, tempo) {
  const paraLer = [];
  for (const alvo of visor.querySelectorAll("canvas[data-origem]")) {
    const id = alvo.dataset.origem;
    const info = fontes.get(id);
    if (!protegidas.has(id) || !info) throw Error("PROTECAO");
    if (info.sequencial) {
      preparadas.set(paraLer.length, {frame,id,alvo,sequencial:true});
      paraLer.push({id,tempo});
      continue;
    }
    if (!info.el) {
      const el = document.createElement(info.tipo === "video" ? "video" : "img");
      if (el.tagName === "VIDEO") {
        el.muted = true;
        el.preload = "auto";
      }
      el.src = info.src;
      info.el = el;
    }
    // Usa o mesmo relógio e a orientação normalizada pelo próprio decodificador.
    await posicionar(info.el, tempo);
    const w = info.el.videoWidth || info.el.naturalWidth;
    const h = info.el.videoHeight || info.el.naturalHeight;
    if (!w || !h) throw Error("MIDIA");
    const fator = Math.min(1, 2160 / Math.max(w,h));
    const tela = document.createElement("canvas");
    tela.width = Math.round(w*fator);
    tela.height = Math.round(h*fator);
    const ctx = tela.getContext("2d", {alpha:false,willReadFrequently:true});
    ctx.drawImage(info.el, 0, 0, tela.width, tela.height);
    const ordem = paraLer.length;
    preparadas.set(ordem, {frame,id,ctx,tela,alvo});
    paraLer.push({id, png:tela.toDataURL("image/png").slice("data:image/png;base64,".length)});
  }
  return paraLer;
}
async function cobrir(frame, protecoes) {
  if (!preparadas.size || preparadas.size !== protecoes.length) throw Error("PROTECAO");
  for (const [i, {id, faixas, png}] of protecoes.entries()) {
    const p = preparadas.get(i);
    if (!p || p.frame !== frame || p.id !== id || !Array.isArray(faixas)) throw Error("PROTECAO");
    const {alvo} = p;
    let {ctx,tela} = p;
    if (p.sequencial) {
      if (typeof png !== "string" || !png) throw Error("PROTECAO");
      const foto = new Image();
      foto.src = "data:image/png;base64," + png;
      await foto.decode();
      if (!foto.width || !foto.height || Math.max(foto.width,foto.height)>2160) throw Error("PROTECAO");
      tela = alvo;
      tela.width = foto.width;
      tela.height = foto.height;
      ctx = tela.getContext("2d", {alpha:false,willReadFrequently:true});
      ctx.drawImage(foto,0,0);
    } else if (png !== undefined) throw Error("PROTECAO");
    ctx.fillStyle = "#22292f";
    for (const [de,ate] of faixas) {
      if (!Number.isInteger(de) || !Number.isInteger(ate) || de < 0 || ate > tela.height || de >= ate) throw Error("PROTECAO");
      if (!p.sequencial) ctx.fillRect(0, de, tela.width, ate-de);
      // Testemunha da pintura opaca, antes de recorte, zoom, rotação e filtros.
      const [r,g,b,a] = ctx.getImageData(tela.width>>1, de, 1, 1).data;
      if (r !== 34 || g !== 41 || b !== 47 || a !== 255) throw Error("PROTECAO");
    }
    if (p.sequencial) continue;
    alvo.width = tela.width;
    alvo.height = tela.height;
    alvo.getContext("2d", {alpha:false}).drawImage(tela, 0, 0);
  }
  preparadas.clear();
  return frame;
}
async function desenhar(frame, arte) {
  if (preparadas.size) throw Error("PROTECAO");
  if (!Number.isInteger(frame) || frame < 0 || frame >= plano.quadros) throw Error("QUADRO");
  const indice = plano.cenas.findLastIndex(c => c.mapa.frame <= frame);
  const cena = linha[indice], t = Math.max(0, frame / plano.fps - cena.de);
  if (cena.composicao?.v===2 && !arte && !revisao) throw Error("CENA");
  if (arte && (!cena.composicao || typeof arte!=="string" || !arte.startsWith("data:image/png;base64,"))) throw Error("CENA");
  flushSync(() => raiz.render(<Quadro arte={arte} v={v} cena={cena} t={t} frame={frame} midiaFinal={midiaFinal} />));
  if (falhou || !visor.querySelector(".st-cena-fundo")) throw Error("CENA");
  await Promise.all([...visor.querySelectorAll("img,video")].map(el => posicionar(el, cena.inicio + t)));
  if (arte && visor.querySelector("img[data-arte]")?.naturalWidth!==1000) throw Error("CENA");
  if (revisao && cena.composicao?.v===2) await previa3D();
  // A fonte pode mudar no primeiro quadro que contém uma legenda atrasada.
  visor.getBoundingClientRect();
  await document.fonts.ready;
  if ([...document.fonts].some(f => f.status === "error")) throw Error("FONTE");
  if (visor.offsetWidth !== innerWidth || visor.offsetHeight !== innerHeight) throw Error("TAMANHO");
  return protegidas.size ? prepararProtecao(frame, cena.inicio + t) : [];
}
window.composicao = {
  cobrir,
  revisar(variacao) {
    const p = this.preparar(variacao, [], {}, []);
    revisao = true;
    return p;
  },
  preparar(variacao, ids, privadas, sequenciais = []) {
    if (v) throw Error("REVISAO");
    const entradas = document.getElementById("fontes").files;
    if (ids.length !== entradas.length) throw Error("MIDIA");
    ids.forEach((id, i) => {
      const src = URL.createObjectURL(entradas[i]);
      if (Object.hasOwn(privadas,id)) {
        protegidas.add(id);
        fontes.set(id,{src,tipo:privadas[id]});
      } else fontes.set(id,src);
    });
    for (const id of sequenciais) {
      if (fontes.has(id) || !Object.hasOwn(privadas,id) || privadas[id]!=="video") throw Error("PROTECAO");
      protegidas.add(id);
      fontes.set(id,{tipo:"video",sequencial:true});
    }
    v = variacao;
    linha = linhaDoTempo(v.montagem.cenas);
    if (linha.some(faltaMidia)) throw Error("ESBOCO");
    const [w,h] = FORMATOS[v.montagem.formato];
    if (w !== innerWidth || h !== innerHeight) throw Error("TAMANHO");
    visor.style.setProperty("--st-cor-montagem", v.typography.highlightColor);
    visor.dataset.formato = v.montagem.formato;
    plano = ensaiarPlano(v.montagem, v);
    return { quadros: plano.quadros, mapa: plano.cenas.map(c => c.mapa) };
  },
  async mostrar(frame, arte) {
    let timer;
    try {
      return await Promise.race([desenhar(frame, arte), new Promise((_, erro) => {
        timer = setTimeout(() => erro(Error("TEMPO")), 15000);
      })]);
    } finally { clearTimeout(timer); }
  }
};
