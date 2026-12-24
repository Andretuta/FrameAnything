// O provedor escolhe o conteúdo. A mesma validação vale para a ponte, o histórico e a resposta.
const maxPerguntas = 6;
const maxOpcoes = 5;
const texto = maxLength => ({ type: "string", minLength: 1, maxLength });
const objeto = (properties, required) => ({ type: "object", properties, required, additionalProperties: false });
const opcoes = { type: "array", items: texto(100), maxItems: maxOpcoes, uniqueItems: true };
const pergunta = texto(200);
// Somente exemplos conhecidos e IDs locais do catálogo. A IA não tem como enviar HTML ou URLs.
const exemplos = ["xicara","aviao","planeta","onda","circulo","coracao","quente","fria","neutra","dramatica",
  "panorama","aproximar","elastico","suave","recorte","dupla","produto","grafico","9:16","4:5","16:9"];
const amostras = { type:"array", minItems:2, maxItems:maxOpcoes,
  items:{ type:"string", maxLength:110, pattern:"^(?:" + exemplos.join("|") + "|receita:[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,99})$" },
  description:"Opcional. Uma miniatura para cada alternativa, na mesma ordem. Use receita:ID de listar_opcoes ou um destes exemplos: " + exemplos.join(", ") + "." };
const amostraValida = new RegExp(amostras.items.pattern);
const item = objeto({
  pergunta,
  amostras,
  opcoes: { ...opcoes, description: "Sugira de 2 a 5 alternativas pertinentes ou omita para texto livre." },
  multipla: { type: "boolean", description: "Permita marcar mais de uma alternativa quando forem combináveis." },
}, ["pergunta"]);
const entrada = objeto({
  titulo: { ...texto(80), description: "Resumo breve do que já foi definido pela pessoa." },
  perguntas: { type: "array", minItems: 1, maxItems: maxPerguntas, items: item },
}, ["perguntas"]);

const campos = (v, esquema) => v && typeof v === "object" && !Array.isArray(v) &&
  Object.keys(v).every(k => Object.hasOwn(esquema.properties, k));
const curto = (v, max) => typeof v === "string" && !!v.trim() && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v);
const chave = v => v.trim().replace(/\s+/g, " ").normalize("NFC").toLowerCase();

function normalizarItem(v, avulsa = false) {
  if (!campos(v, item) || !curto(v.pergunta, pergunta.maxLength) ||
    (v.multipla !== undefined && (avulsa || typeof v.multipla !== "boolean"))) {
    throw new Error("Escreva cada pergunta em uma linha de até 200 caracteres.");
  }
  const lista = v.opcoes === undefined ? [] : v.opcoes;
  if (!Array.isArray(lista) || lista.length > maxOpcoes || lista.length === 1 ||
    (!lista.length && (avulsa || v.multipla)) || !lista.every(x => curto(x, opcoes.items.maxLength)) ||
    new Set(lista.map(chave)).size !== lista.length) {
    throw new Error("Ofereça de duas a cinco opções diferentes ou use texto livre no briefing.");
  }
  if(v.amostras!==undefined && (!Array.isArray(v.amostras) || !lista.length || v.amostras.length!==lista.length ||
      !v.amostras.every(a=>curto(a,110) && amostraValida.test(a)))) {
    throw new Error("Envie uma amostra visual válida por alternativa, em ordem, ou omita as amostras.");
  }
  return { pergunta: v.pergunta.trim(), opcoes: lista.map(x => x.trim()), ...(v.multipla && { multipla: true }),
    ...(v.amostras && {amostras:[...v.amostras]}) };
}

function normalizarBriefing(v) {
  if (!campos(v, entrada) || (v.titulo !== undefined && !curto(v.titulo, entrada.properties.titulo.maxLength)) ||
    !Array.isArray(v.perguntas) || !v.perguntas.length || v.perguntas.length > maxPerguntas) {
    throw new Error("Envie de 1 a 6 perguntas e, se útil, um título com até 80 caracteres.");
  }
  const perguntas = v.perguntas.map(p => normalizarItem(p));
  if (new Set(perguntas.map(p => chave(p.pergunta))).size !== perguntas.length) {
    throw new Error("Remova perguntas repetidas.");
  }
  return { ...(v.titulo && { titulo: v.titulo.trim() }), perguntas };
}

const mostrar = dados => ({ ok: true, dados, proximo_passo:
  "Cartão exibido. Encerre o turno sem repetir as perguntas. Aguarde a resposta antes de editar." });
export const acoesDeDecisao = [
  {
    nome: "perguntar", tipo: "leitura",
    descricao: "Peça uma decisão isolada com 2 a 5 alternativas. Para orientar um pedido, prefira solicitar_briefing.",
    entrada: objeto({ pergunta, opcoes: { ...opcoes, minItems: 2 }, amostras }, ["pergunta", "opcoes"]),
    rotulo: () => "Pedindo uma escolha",
    executar: v => mostrar(normalizarItem(v, true)),
  },
  {
    nome: "solicitar_briefing", tipo: "leitura", entrada,
    descricao: "Mostre no chat de 1 a 6 perguntas curtas criadas para o pedido atual. Pergunte só o que falta e muda o resultado. Use as referências e o histórico. Ofereça alternativas específicas ou texto livre. Pare e aguarde as respostas em conjunto.",
    rotulo: () => "Preparando o briefing",
    executar: v => mostrar(normalizarBriefing(v)),
  },
];

export const eDecisao = nome => acoesDeDecisao.some(a => a.nome === nome);
export function escolhaValida(nome, escolha) {
  try {
    if (nome === "perguntar") normalizarItem(escolha, true);
    else if (nome === "solicitar_briefing") normalizarBriefing(escolha);
    else return false;
    return true;
  } catch { return false; }
}

// O navegador devolve só as respostas. Perguntas e ordem são as que o servidor publicou.
export function comporRespostas({ perguntas }, respostas) {
  if (!Array.isArray(respostas) || respostas.length !== perguntas.length) return null;
  const linhas = [];
  for (const [i, p] of perguntas.entries()) {
    const r = respostas[i];
    let valor;
    if (r === null) valor = "Deixo a critério da IA";
    else if (curto(r, 280)) valor = r.trim();
    else if (p.multipla && Array.isArray(r) && r.length && r.length <= p.opcoes.length &&
      new Set(r).size === r.length && r.every(v => p.opcoes.includes(v))) valor = r.join(", ");
    else return null;
    linhas.push(p.pergunta + " — " + valor);
  }
  return linhas.join("\n");
}

export function orientacaoDoCartao(briefing, escolha) {
  if (escolha) return [
    ...(escolha.pergunta ? ["Escolha solicitada: " + escolha.pergunta] : []),
    "Retome o pedido original com as respostas da pessoa. Não repita perguntas. Nos itens pulados, proponha uma solução. Nenhuma resposta equivale a aprovar uma ação protegida.",
  ];
  return [
    "Considere o pedido atual, o histórico e os anexos. Use solicitar_briefing para decisões que ainda mudem o resultado. Adapte as perguntas e alternativas ao que a pessoa escreveu. Preserve detalhes já definidos, inclusive técnica, duração e finalidade. Se o pedido bastar ou a pessoa pedir execução direta, prossiga sem cartão.",
    ...(briefing ? ["A pessoa pediu um briefing. Neste turno, use solicitar_briefing para reunir as dúvidas relevantes antes de criar. Se tudo já estiver definido, resuma o combinado. Não edite o projeto agora."] : []),
  ];
}
