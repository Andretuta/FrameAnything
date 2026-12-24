import { cenaEm, duracao, linhaDoTempo, quantidadeCenas, temDesenho, temComposicao } from "./montagem.js";

export const emSegundos = n => String(n).replace(".", ",") + " s";
export function novaCena(dados = {}) {
  return { id: crypto.randomUUID(), nome: "Nova cena", segundos: 3, inicio: 0, fonte: "video", efeito: "corte",
    zoom: 1, x: 50, y: 50, campo: "livre", texto: "", nota: "", dica: "", volume: 100, som: "principal",
    arquivo: null, segundo: null, ajuste: "cobrir", ...dados };
}

// Repartição proporcional com pisos, tetos e maiores restos. Trabalhar em
// centésimos evita que a soma de 30 arredondamentos altere o último corte.
export function ajustarDuracao(montagem, segundos) {
  const cenas = montagem.cenas;
  const total = Math.round(segundos * 100);
  if (!Number.isFinite(segundos) || total / 100 !== segundos || total < cenas.length * 50 || total > cenas.length * 18000) {
    throw new Error("Para " + quantidadeCenas(cenas.length) + ", use de " + emSegundos(cenas.length / 2) + " a " +
      emSegundos(cenas.length * 180) + ", com até duas casas decimais.");
  }
  const tempos = cenas.map(c => c.segundos * 100);
  const limitar = n => Math.max(50, Math.min(18000, n));
  let min = 0, max = 360;
  for (let i = 0; i < 48; i++) {
    const meio = (min + max) / 2;
    if (tempos.reduce((s, n) => s + limitar(n * meio), 0) < total) min = meio;
    else max = meio;
  }
  const exatos = tempos.map(n => limitar(n * min));
  const partes = exatos.map(Math.floor);
  let falta = total - partes.reduce((a, b) => a + b, 0);
  const restos = exatos.map((v, i) => ({ i, resto: v - partes[i] })).sort((a, b) => b.resto - a.resto);
  for (const { i } of restos) if (falta && partes[i] < 18000) { partes[i]++; falta--; }
  return { ...montagem, cenas: cenas.map((c, i) => ({ ...c, segundos: partes[i] / 100 })) };
}

function eTempoTotal(texto, de, ate) {
  const antes = texto.slice(0, de).toLowerCase().split(/[!?\n.;]/).at(-1).trimEnd();
  const depois = texto.slice(ate).toLowerCase();
  if (/\b(at|after|before|between|from|until|first|last|final|remaining|less|more|remove|add|cut|trim|extend by|shorten by|aos?|nos?|ap[oó]s|entre|desde|at[eé]|primeiros?|[uú]ltimos?|restantes?|menos|mais|cortar|remova|remover|adicione|adicionar|em)$/.test(antes) ||
      /^\s*(?:before|after|per scene|each|of silence|pause|longer|shorter|finais|iniciais|antes|depois|por cena|cada|de pausa|de sil[eê]ncio|a mais|a menos)\b/.test(depois)) return false;
  if (/\b(scene|segment|start|end|caption|effect|pause|intro|transition|cut|interval|hook|audio|cena|trecho|in[íi]cio|fim|legenda|efeito|pausa|introdu[çc][ãa]o|transi[çc][ãa]o|corte|intervalo|gancho|[aá]udio)\b(?!.*\b(v[ií]deo|total|montagem|edit|duration)\b)/.test(antes)) return false;
  return true;
}

// Somente indicações explícitas e únicas do pedido. As citações e os anexos
// são referência, e uma duração ambígua continua a cargo do briefing.
export function lerPedido(texto = "") {
  const livre = texto.split(/\n\n(?:Referência de texto|Text reference) \(/)[0].replace(/^>.*$/gm, s => " ".repeat(s.length));
  const campos = [], metas = {};
  function adicionar(chave, achado, valor) {
    const de = achado.index;
    campos.push({ chave, texto: achado[0], de, ate: de + achado[0].length });
    metas[chave] = valor;
  }
  const tempos = [...livre.matchAll(/(?<![\w:.,/-])(\d{1,4}(?:[,.]\d{1,2})?)(?:\s*-\s*|\s*)(?:seconds?|secs?|segundos?|segs?|s)\b/gi)];
  const duracoes = tempos.filter(t => !/\b(?:at|aos?|no instante de|no segundo)\s*$/i.test(livre.slice(Math.max(0,t.index-20),t.index)));
  if (duracoes.length === 1) {
    const t = duracoes[0], n = Number(t[1].replace(",", "."));
    if (n >= .5 && n <= 5400 && eTempoTotal(livre, t.index, t.index + t[0].length)) adicionar("segundos", t, n);
  }
  const formatos = [...livre.matchAll(/(?<![\d:])(?:9:16|4:5|16:9)(?![\d:])/g)];
  if (formatos.length === 1) adicionar("formato", formatos[0], formatos[0][0]);
  const tecnicas = [...livre.matchAll(/\b[23]D\b/gi)];
  if (tecnicas.length === 1) adicionar("tecnica", tecnicas[0], tecnicas[0][0].toUpperCase());
  return { metas, campos: campos.sort((a, b) => a.de - b.de) };
}

// As conversas anteriores não gravavam as metas. Exiba a conferência
// sem reescrever as mensagens e sem inferir um pedido a partir da resposta.
export function metasDoTurno(resposta, pedido) {
  if (resposta?.metas) return resposta.metas;
  if (resposta?.quem !== "ia" || pedido?.quem !== "voce" || !pedido.turnoId ||
      pedido.turnoId !== resposta.turnoId || pedido.respostaA) return undefined;
  return lerPedido(pedido.texto).metas;
}

export function conferirPedido(metas, plano) {
  const itens = [];
  if (metas?.segundos) {
    const tempo = plano && duracao(plano.cenas);
    itens.push({ campo: "segundos", pedido: emSegundos(metas.segundos), atual: tempo ? emSegundos(tempo) : "Sem montagem",
      ok: tempo === metas.segundos, ajustavel: true });
  }
  if (metas?.formato) itens.push({ campo: "formato", pedido: metas.formato, atual: plano?.formato || "Sem montagem",
    ok: plano?.formato === metas.formato, ajustavel: true });
  if(metas?.receitaId) itens.push({campo:"estilo",pedido:metas.estilo,atual:plano?.nome || "Sem estilo",
    ok:plano?.receitaId===metas.receitaId,ajustavel:true});
  if (metas?.tecnica) {
    const desenho = metas.tecnica === "2D" && plano?.cenas.every(c => temDesenho(c) || temComposicao(c));
    itens.push({ campo: "tecnica", pedido: metas.tecnica, atual: desenho ? "Desenho 2D" : "Conferir na prévia",
      ok: !!desenho, ajustavel: false });
  }
  return itens;
}

export function pontoValido(ponto, plano) {
  if (!ponto || typeof ponto !== "object" || Object.keys(ponto).length !== 6) return false;
  const { x, y, largura, altura, tempo, cenaId } = ponto;
  const linha = linhaDoTempo(plano.cenas);
  return [x, y, largura, altura, tempo].every(Number.isFinite) && tempo >= 0 && tempo <= linha.at(-1).ate &&
    cenaEm(linha, tempo).id === cenaId &&
    largura >= 0 && altura >= 0 && x - largura / 2 >= 0 && x + largura / 2 <= 100 &&
    y - altura / 2 >= 0 && y + altura / 2 <= 100;
}
