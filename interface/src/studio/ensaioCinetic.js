// Adaptado de Cinetic Studio, review.py (edit_plan e script_windows).
// Copyright 2026 Leonxlnx, MIT. Licença em recursos/cinetic/LICENSE.
import { atrasoLegenda, cenaEm, linhaDoTempo, textoCena } from "./montagem.js";

// O leitor de mapas arredonda empates para o inteiro par (round do Python).
export function quadro(segundos, fps) {
  const n = segundos * fps;
  const piso = Math.floor(n);
  return n - piso === .5 ? piso + (piso % 2) : Math.round(n);
}

// O mesmo corte, inclusive no último instante e nos empates, vale para a
// edição, a comparação e o arquivo. Vídeos legados mantêm o relógio contínuo.
export function instanteDePrevia(linha, instante, fps) {
  if (!linha.some(c => c.composicao)) {
    const cena = cenaEm(linha, instante);
    return { cena, t: instante - cena.de };
  }
  const ultimo = quadro(linha.at(-1).ate, fps) - 1;
  const n = instante * fps;
  const frame = Math.max(0, Math.min(ultimo, Math.floor(n + Number.EPSILON * n)));
  const cena = linha.findLast(c => quadro(c.de, fps) <= frame);
  return { cena, frame, t: Math.max(0, frame / fps - cena.de) };
}

function papel(c, texto) {
  if (/\b(?:logo|marca|assinatura|logotipo)\b/i.test(c.nome)) return "brand";
  if (c.fonte === "produto") return "product";
  if (c.fonte === "tela" || c.fonte === "grupo") return /resultado|depois/i.test(c.nome) ? "result" : "action";
  if (c.fonte === "arte") return texto ? "copy" : "effect";
  return "context";
}

function momento(c, roteiro, fps) {
  const frame = quadro(c.de, fps), fim = quadro(c.ate, fps);
  const texto = textoCena(c, roteiro).replace(/\s+/g, " ").trim();
  const entradaTexto = c.de + atrasoLegenda(c);
  const primeiro = quadro(entradaTexto, fps);
  const palavras = texto ? texto.split(" ").length : 0;
  const visiveis = texto ? Math.max(0, fim - primeiro) : 0;
  const tipo = papel(c, texto);
  const mapa = { frame, kind: tipo, label: c.nome.trim() || "Cena " + (c.indice + 1),
    motion: ({ aproximar: "push", recuar: "pull" })[c.efeito] || c.efeito };
  if (visiveis) Object.assign(mapa, { line: texto, readable: primeiro, read_until: fim });
  const alertas = [];
  if (texto && !visiveis) alertas.push("A legenda entra depois do último quadro. Antecipe a entrada.");
  else if (palavras > 1 && visiveis * 4.5 < fps * palavras) {
    alertas.push("Leitura rápida. Encurte a frase ou reserve " +
      (Math.ceil(palavras / 4.5 * 10) / 10).toLocaleString("pt-BR") + " s para ela.");
  } else if (visiveis && tipo === "copy" && visiveis < .35 * fps) {
    alertas.push("Confira se a palavra fica legível durante o corte.");
  }
  return { mapa, texto, palavras, alertas, inicio: c.de, fim: c.ate, visiveis, primeiro, entradaTexto };
}

// Só usa a montagem e o texto do roteiro. Não examina pixels, arquivos ou áudio.
export function ensaiarPlano(plano, roteiro = {}) {
  const { fps } = plano;
  const cenas = linhaDoTempo(plano.cenas).map(c => momento(c, roteiro, fps));
  const segundos = cenas.at(-1).fim;
  const quadros = quadro(segundos, fps);
  const pausas = [];
  let ate = 0, total = 0;
  const zoom = c => ["push", "pull", "zoom"].includes(c?.mapa.motion);
  for (const [i, c] of cenas.entries()) {
    if (zoom(c) && zoom(cenas[i - 1])) c.alertas.push("Dois movimentos de zoom seguidos. Experimente um corte fixo.");
    if (!c.visiveis) continue;
    if (c.primeiro > ate) pausas.push([ate, c.primeiro]);
    ate = c.mapa.read_until;
    total += c.visiveis;
  }
  if (ate < quadros) pausas.push([ate, quadros]);
  const fim = cenas.at(-1);
  if (fim.mapa.kind === "brand" && quadros - (fim.mapa.readable ?? fim.mapa.frame) < fps) {
    fim.alertas.push("A assinatura fica menos de 1 s na tela. Confira o encerramento.");
  }
  return { fps, segundos, quadros, cenas, pausas, visiveis: total,
    alertas: cenas.reduce((s, c) => s + c.alertas.length, 0) };
}

export function leituraNoQuadro(ensaio, posicao) {
  const q = Math.max(0, Math.min(ensaio.quadros - 1, Math.floor(posicao)));
  const i = ensaio.cenas.findLastIndex(c => c.mapa.frame <= q);
  const c = ensaio.cenas[i];
  return { indice: i, texto: c.visiveis && q >= c.primeiro ? c.texto : "" };
}

export function revisarRitmo(plano, roteiro) {
  const { fps, quadros, alertas, segundos, visiveis, cenas, pausas } = ensaiarPlano(plano, roteiro);
  const tempo = n => Math.round(1000 * n / fps) / 1000;
  return { fps, quadros, segundos, alertas, leitura: tempo(visiveis),
    semTexto: pausas.map(([a,b]) => [tempo(a), tempo(b)]),
    cenas: cenas.map((c, i) => ({ cena:i + 1, inicio:c.inicio, fim:c.fim,
      palavras:c.palavras, leitura:tempo(c.visiveis), alertas:c.alertas })) };
}
