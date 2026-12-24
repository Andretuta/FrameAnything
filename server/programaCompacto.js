// Escrita curta de programar_cena. Só operações genéricas de tempo e geometria:
// nada aqui escolhe desenho, cor ou movimento por assunto. A saída é sempre o
// programa v1 inteiro, validado depois com os limites de sempre.
import { MAX_ARTE_BYTES, MAX_CENA3D_BYTES, MAX_FORMAS, schemaPrograma, tamanhoPrograma }
  from "../interface/src/studio/programaVisual.js";

export const LIMITE_CHAVES = 16;

// Lista fechada para o painel de diagnóstico: nunca contém texto livre, dados privados, geometria ou nomes.
export const MOTIVOS_RECUSA_PROGRAMA = new Set([
  "formato_invalido",
  "cena_alvo",
  "ordem_chaves",
  "quantidade_formas_chaves",
  "tamanho_excedido",
  "motor_invalido",
  "permissao_turno",
  "desconhecido",
]);

export function lerMotivoRecusaPrograma(valor) {
  return typeof valor === "string" && MOTIVOS_RECUSA_PROGRAMA.has(valor) ? valor : "desconhecido";
}

export class ErroPrograma extends Error {
  constructor(motivo, message, proximoPasso) {
    super(message);
    this.motivo = lerMotivoRecusaPrograma(motivo);
    if (proximoPasso) this.proximoPasso = proximoPasso;
  }
}

const tipos = schemaPrograma.properties.formas.items.oneOf;
const porTipo = new Map(tipos.map(s => [s.properties.tipo.const, s]));
const { cor, chaves } = tipos[0].properties;
const CAMPOS = ["x", "y", "graus", "escala", "alpha"];
const INICIAL = { t: -1, x: 0, y: 0, graus: 0, escala: 1, alpha: 1 };
const COR_HEX = /^#[a-fA-F0-9]{6}$/;
const LIMITES_CHAVE = {
  x: [-1000, 1000], y: [-1000, 1000], graus: [-3600, 3600], escala: [0.01, 4], alpha: [0, 1],
};
const LIMITES_MEDIDA = {
  raio: [1, 500], espessura: [1, 100], largura: [1, 1000], altura: [1, 1000],
};
const objetoSimples = v => !!v && typeof v === "object" && !Array.isArray(v);
const numeroNoIntervalo = (v, min, max) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

const obj = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const numero = { type: "number" };
const par = { type: "array", items: numero, minItems: 2, maxItems: 2 };
const instantes = { type: "array", items: { type: "integer", minimum: 0, maximum: 1000 }, minItems: 2, maxItems: 2 };
const medidas = Object.assign({}, ...tipos.map(({ properties: { tipo, cor, chaves, ...m } }) => m));
const campos = {
  cor, ...medidas,
  chaves: { type: "array", minItems: 1, maxItems: 16, items: { oneOf: [
    { type: "array", items: numero, minItems: 1, maxItems: 6 }, obj(chaves.items.properties, ["t"]),
  ] } },
  rotacao: obj({ graus: par, t: instantes }, ["graus"]),
  trajetoria: obj({ pontos: { type: "array", items: par, minItems: 2, maxItems: 16 }, centro: par, raio: numero,
    graus: par, passos: { type: "integer", minimum: 2, maximum: 16 }, t: instantes }),
};
export const schemaFormasCurtas = { type: "array", minItems: 1, maxItems: MAX_FORMAS, items: obj({
  tipo: { type: "string", enum: [...porTipo.keys()] }, ...campos,
  repetir: obj({ n: { type: "integer", minimum: 2, maximum: MAX_FORMAS }, centro: par, passo: numero, orientar: { type: "boolean" } }, ["n"]),
}, ["tipo", "cor"]) };
export const schemaEdicoes = { type: "array", minItems: 1, maxItems: MAX_FORMAS, items: obj({
  formas: { type: "array", items: { type: "integer", minimum: 1, maximum: MAX_FORMAS }, minItems: 1, maxItems: MAX_FORMAS, uniqueItems: true },
  ...campos, mover: par, girar: numero, escalar: { type: "number", exclusiveMinimum: 0, maximum: 4 }, remover: { const: true },
}, ["formas"]) };

// Só valores calculados são arredondados; um valor escrito pela IA passa intacto.
const r = v => Math.round(v * 1000) / 1000 || 0;
function trilha(pontos, t) {
  if (t <= pontos[0][0]) return pontos[0][1];
  for (let i = 1; i < pontos.length; i++) {
    const [ta, va] = pontos[i - 1], [tb, vb] = pontos[i];
    if (t === tb) return vb;
    if (t < tb) return r(va + (vb - va) * (t - ta) / (tb - ta));
  }
  return pontos.at(-1)[1];
}

// [t,x,y,graus,escala,alpha] ou {t,...}: o que faltar repete a chave anterior.
function chavesCheias(lista, onde) {
  let antes = INICIAL;
  return lista.map((c, idx) => {
    const parcial = Array.isArray(c) ? Object.fromEntries(c.map((v, i) => [["t", ...CAMPOS][i], v])) : c;
    const k = { ...antes, ...parcial };
    if (!Number.isInteger(k.t) || k.t <= antes.t) {
      const detalhe = idx > 0 && Number.isInteger(k.t) ? " (chave " + (idx + 1) + " tem t " + k.t + " após " + antes.t + ")" : "";
      throw new ErroPrograma("ordem_chaves", onde + ": use t inteiro e crescente nas chaves" + detalhe + ".");
    }
    return antes = k;
  });
}

function intervalo([t0, t1] = [0, 1000], onde) {
  if (t0 >= t1) throw new ErroPrograma("ordem_chaves", onde + ": o intervalo t precisa crescer.");
  return [t0, t1];
}

function caminho({ pontos, centro, raio, graus, passos, t }, onde) {
  const [cx, cy] = centro ?? [0, 0];
  const arco = [centro, raio, graus, passos].some(v => v !== undefined);
  if (pontos ? arco : !(raio > 0 && graus))
    throw new ErroPrograma("formato_invalido", onde + ": a trajetória usa pontos ou um arco com raio e graus.");
  if (!pontos) {
    const [a, b] = graus, n = passos ?? Math.min(16, Math.max(2, Math.ceil(Math.abs(b - a) / 30) + 1));
    // 0 grau fica no alto e o ângulo cresce no sentido horário, como graus das formas.
    pontos = Array.from({ length: n }, (_, i) => {
      const angulo = (a + (b - a) * i / (n - 1)) * Math.PI / 180;
      return [r(cx + raio * Math.sin(angulo)), r(cy - raio * Math.cos(angulo))];
    });
  }
  // Instantes proporcionais à distância: velocidade constante no caminho.
  const [t0, t1] = intervalo(t, onde), acumulado = [0];
  for (let i = 1; i < pontos.length; i++)
    acumulado.push(acumulado[i - 1] + Math.hypot(pontos[i][0] - pontos[i - 1][0], pontos[i][1] - pontos[i - 1][1]));
  const total = acumulado.at(-1);
  const ts = acumulado.map((d, i) => Math.round(t0 + (t1 - t0) * (total ? d / total : i / (pontos.length - 1))));
  if (ts.some((v, i) => i && v <= ts[i - 1]))
    throw new ErroPrograma("ordem_chaves", onde + ": aumente o intervalo t ou afaste os pontos da trajetória.");
  return { x: pontos.map((p, i) => [ts[i], p[0]]), y: pontos.map((p, i) => [ts[i], p[1]]) };
}

function girarEm(forma, passo, cx, cy, orientar) {
  const a = passo * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return { ...forma, chaves: forma.chaves.map(k => ({ ...k,
    x: r(cx + (k.x - cx) * c - (k.y - cy) * s), y: r(cy + (k.x - cx) * s + (k.y - cy) * c),
    graus: orientar ? r(k.graus + passo) : k.graus })) };
}

function expandirForma({ tipo, cor, chaves = [[0]], rotacao, trajetoria, repetir, ...resto }, onde) {
  const esquema = porTipo.get(tipo);
  for (const k of Object.keys(resto))
    if (!Object.hasOwn(esquema.properties, k))
      throw new ErroPrograma("formato_invalido", onde + ": " + tipo + " não usa " + k + ".");
  const base = chavesCheias(chaves, onde);
  const canais = Object.fromEntries(CAMPOS.map(c => [c, base.map(k => [k.t, k[c]])]));
  if (trajetoria) Object.assign(canais, caminho(trajetoria, onde));
  if (rotacao) canais.graus = intervalo(rotacao.t, onde).map((t, i) => [t, rotacao.graus[i]]);
  const ts = [...new Set([0, ...Object.values(canais).flatMap(l => l.map(([t]) => t))])].sort((a, b) => a - b);
  if (ts.length > LIMITE_CHAVES)
    throw new ErroPrograma("quantidade_formas_chaves", onde + ": o movimento pede " + ts.length + " chaves e o limite é 16.");
  const forma = { tipo, cor, ...resto,
    chaves: ts.map(t => ({ t, ...Object.fromEntries(CAMPOS.map(c => [c, trilha(canais[c], t)])) })) };
  if (!repetir) return [forma];
  const { n, centro: [cx, cy] = [0, 0], passo = 360 / n, orientar = true } = repetir;
  return Array.from({ length: n }, (_, i) => i ? girarEm(forma, passo * i, cx, cy, orientar) : forma);
}

// Índices contam a partir de 1 no programa de partida. Formas não citadas ficam idênticas.
function editarFormas(formas, edicoes) {
  const novas = [...formas], removidas = new Set();
  edicoes.forEach(({ formas: alvos, mover, girar, escalar, remover, ...mudancas }, j) => {
    const onde = "Edição " + (j + 1);
    if (remover && (mover || girar !== undefined || escalar || Object.keys(mudancas).length))
      throw new ErroPrograma("formato_invalido", onde + ": use remover sozinho.");
    for (const n of alvos) {
      if (!novas[n - 1])
        throw new ErroPrograma("cena_alvo", onde + ": não existe a forma " + n + "; o programa tem " + formas.length + ".");
      if (remover) { removidas.add(n); continue; }
      let f = Object.keys(mudancas).length ? expandirForma({ ...novas[n - 1], ...mudancas }, onde + ", forma " + n)[0] : novas[n - 1];
      if (mover || girar !== undefined || escalar) f = { ...f, chaves: f.chaves.map(k => ({ ...k,
        ...(mover && { x: r(k.x + mover[0]), y: r(k.y + mover[1]) }),
        ...(girar !== undefined && { graus: r(k.graus + girar) }),
        ...(escalar && { escala: r(k.escala * escalar) }) })) };
      novas[n - 1] = f;
    }
  });
  return novas.filter((_, i) => !removidas.has(i + 1));
}

// programa (v1 completo) ou formas (escrita curta) ou nada (a arte atual da cena), e então as edições.
export function montarPrograma({ programa, formas, edicoes }, atual) {
  if (programa && formas) throw new ErroPrograma("formato_invalido", "Envie programa ou formas, não os dois.");
  if (!programa && !formas && !edicoes) throw new ErroPrograma("formato_invalido", "Envie programa, formas ou edicoes.");
  let lista = programa?.formas ?? formas?.flatMap((f, i) => expandirForma(f, "Forma " + (i + 1))) ?? atual?.formas;
  if (!lista) throw new ErroPrograma("cena_alvo", "Esta cena ainda não tem arte programada. Envie programa ou formas antes de editar.");
  if (edicoes) lista = editarFormas(lista, edicoes);
  return { v: 1, formas: lista };
}

export function proximoPassoRecusa(motivo, atual) {
  const m = lerMotivoRecusaPrograma(motivo);
  if (atual?.v === 1) {
    const n = atual.formas.length;
    const bytes = tamanhoPrograma(atual);
    const base = "A arte anterior desta cena (" + n + (n === 1 ? " forma, " : " formas, ") + bytes + " bytes) foi mantida. ";
    if (m === "tamanho_excedido")
      return base + "Em vez de reenviar tudo, use edicoes para simplificar ou remover formas pesadas, ou reenvie uma versão até " + MAX_ARTE_BYTES + " bytes.";
    if (m === "quantidade_formas_chaves")
      return base + "Ajuste só as formas indicadas com edicoes ou reduza a quantidade dentro de 1 a " + MAX_FORMAS + " formas e 1 a 16 chaves.";
    if (m === "ordem_chaves")
      return base + "Corrija a ordem crescente de t (começando em 0) e envie só a parte alterada com edicoes.";
    if (m === "cena_alvo")
      return base + "Confira id novo, um cenaId de arte sem mídia e índices de 1 a " + n + ".";
    if (m === "motor_invalido")
      return base + "Escolha um motor verificado neste turno com um motivo curto em texto simples, ou omita motor.";
    return base + "Corrija o ponto indicado; para mudar só parte da arte, use edicoes.";
  }
  if (atual?.v === 2) {
    return "A cena 3D anterior foi mantida. Use camera3d para ajustar só a câmera, ou corrija o ponto indicado em cena3d.";
  }
  if (m === "tamanho_excedido")
    return "Reduza o programa expandido para até " + MAX_ARTE_BYTES + " bytes (menos formas, menos chaves ou escrita curta com formas/repetir/rotacao/trajetoria) e tente novamente.";
  if (m === "quantidade_formas_chaves")
    return "Respeite 1 a " + MAX_FORMAS + " formas e 1 a 16 chaves por forma e tente novamente.";
  if (m === "ordem_chaves")
    return "Use inteiros t de 0 a 1000 em ordem estritamente crescente (primeira chave com t 0) e tente novamente.";
  if (m === "cena_alvo")
    return "Confira id novo e um cenaId de arte sem mídia com ver_variacao.";
  if (m === "motor_invalido")
    return "Use apenas um motor verificado neste turno com um motivo curto em texto simples, ou omita motor.";
  return "Corrija o ponto indicado e tente novamente.";
}

function inspecionarFormaCompleta(f, i) {
  const onde = "Forma " + (i + 1);
  if (!objetoSimples(f)) throw new ErroPrograma("formato_invalido", onde + ": cada forma deve ser um objeto.");
  const esquema = porTipo.get(f.tipo);
  if (!esquema) throw new ErroPrograma("formato_invalido", onde + ": tipo de forma inválido. Use disco, anel, retangulo ou poligono.");
  for (const k of Object.keys(f)) {
    if (!Object.hasOwn(esquema.properties, k)) {
      if (Object.hasOwn(medidas, k)) throw new ErroPrograma("formato_invalido", onde + ": " + f.tipo + " não usa " + k + ".");
      throw new ErroPrograma("formato_invalido", onde + ": campo não permitido na forma.");
    }
  }
  for (const k of esquema.required) {
    if (!Object.hasOwn(f, k)) throw new ErroPrograma("formato_invalido", onde + ": falta o campo obrigatório " + k + " para " + f.tipo + ".");
  }
  if (typeof f.cor !== "string" || !COR_HEX.test(f.cor))
    throw new ErroPrograma("formato_invalido", onde + ": cor inválida; use #RRGGBB.");
  if (f.tipo === "poligono") {
    if (!Array.isArray(f.pontos) || f.pontos.length < 3 || f.pontos.length > 16)
      throw new ErroPrograma("formato_invalido", onde + ": poligono exige de 3 a 16 pontos.");
    for (let p = 0; p < f.pontos.length; p++) {
      const parPt = f.pontos[p];
      if (!Array.isArray(parPt) || parPt.length !== 2 || !numeroNoIntervalo(parPt[0], -500, 500) || !numeroNoIntervalo(parPt[1], -500, 500))
        throw new ErroPrograma("formato_invalido", onde + ": campo pontos fora do limite (-500 a 500).");
    }
  } else {
    for (const nome of Object.keys(esquema.properties)) {
      if (!Object.hasOwn(LIMITES_MEDIDA, nome)) continue;
      const [min, max] = LIMITES_MEDIDA[nome];
      if (!numeroNoIntervalo(f[nome], min, max))
        throw new ErroPrograma("formato_invalido", onde + ": campo " + nome + " fora do limite (" + min + " a " + max + ").");
    }
  }
  if (!Array.isArray(f.chaves)) throw new ErroPrograma("formato_invalido", onde + ": chaves deve ser uma lista de 1 a 16 itens.");
  if (f.chaves.length === 0 || f.chaves.length > LIMITE_CHAVES)
    throw new ErroPrograma("quantidade_formas_chaves", onde + ": recebeu " + f.chaves.length + " chaves e o limite é 16 (mínimo 1). Reduza para até 16 chaves.");
  let tAnterior = -1;
  for (let j = 0; j < f.chaves.length; j++) {
    const k = f.chaves[j], ondeChave = onde + ", chave " + (j + 1);
    if (!objetoSimples(k)) throw new ErroPrograma("formato_invalido", ondeChave + ": cada chave deve ser um objeto.");
    for (const prop of Object.keys(k)) {
      if (!Object.hasOwn(chaves.items.properties, prop))
        throw new ErroPrograma("formato_invalido", ondeChave + ": campo não permitido na chave.");
    }
    for (const req of ["t", ...CAMPOS]) {
      if (!Object.hasOwn(k, req))
        throw new ErroPrograma("formato_invalido", ondeChave + ": falta o campo obrigatório " + req + ".");
    }
    if (typeof k.t !== "number" || !Number.isInteger(k.t) || k.t < 0 || k.t > 1000)
      throw new ErroPrograma("ordem_chaves", ondeChave + ": t precisa ser inteiro de 0 a 1000.");
    if (j === 0 && k.t !== 0)
      throw new ErroPrograma("ordem_chaves", ondeChave + ": a primeira chave precisa ter t 0 (recebido " + k.t + ").");
    if (j > 0 && k.t <= tAnterior)
      throw new ErroPrograma("ordem_chaves", ondeChave + ": t (" + k.t + ") precisa ser maior que a chave anterior (" + tAnterior + ").");
    tAnterior = k.t;
    for (const nome of CAMPOS) {
      const [min, max] = LIMITES_CHAVE[nome];
      if (!numeroNoIntervalo(k[nome], min, max))
        throw new ErroPrograma("formato_invalido", ondeChave + ": campo " + nome + " fora do limite (" + min + " a " + max + ").");
    }
  }
}

export function inspecionarEntradaProgramarCena(args, { atual, montagem, propriedades } = {}) {
  if (!objetoSimples(args) || !Object.hasOwn(args, "id") || !Object.hasOwn(args, "cenaId"))
    throw new ErroPrograma("formato_invalido", "Confira os campos obrigatórios: id, cenaId.");
  for (const k of Object.keys(args)) {
    if (propriedades && !Object.hasOwn(propriedades, k))
      throw new ErroPrograma("formato_invalido", "Campo não permitido em programar_cena.");
  }
  if (typeof args.id !== "string" || !args.id.trim() || args.id.length > 100)
    throw new ErroPrograma("cena_alvo", "Texto inválido no campo id. Use id novo.");
  if (args.id !== "novo")
    throw new ErroPrograma("cena_alvo", "Alvo inválido: programar_cena só altera o rascunho com id novo.");
  if (typeof args.cenaId !== "string" || !args.cenaId.trim() || args.cenaId.length > 40)
    throw new ErroPrograma("cena_alvo", "Texto inválido no campo cenaId.");
  if (montagem?.cenas) {
    const alvo = montagem.cenas.find(c => c.id === args.cenaId);
    if (!alvo) {
      const cenaSegura = /^[\w-]{1,40}$/.test(args.cenaId) ? args.cenaId : "(inválido)";
      const idsArte = montagem.cenas.filter(c => c.fonte === "arte" && !c.arquivo && !c.segundo).map(c => c.id);
      const idsTodos = montagem.cenas.map(c => c.id);
      const lista = idsArte.length ? "Cenas de arte disponíveis: " + idsArte.join(", ") + "."
        : "Cenas do rascunho: " + idsTodos.join(", ") + ".";
      throw new ErroPrograma("cena_alvo", "Cena " + cenaSegura + " não encontrada no rascunho. " + lista);
    }
    if (alvo.fonte !== "arte" || alvo.arquivo || alvo.segundo)
      throw new ErroPrograma("cena_alvo", "A cena " + alvo.id + " não aceita arte programada (precisa ser cena de arte sem mídia).");
    if (montagem.trilha || montagem.cenas.some(c => c.fonte !== "arte" || c.arquivo || c.segundo))
      throw new ErroPrograma("cena_alvo", "Use programar_cena apenas em montagens só de arte, sem trilha nem mídia.");
  }
  if (args.programa !== undefined) {
    const p = args.programa;
    if (!objetoSimples(p) || p.v !== 1 || !Array.isArray(p.formas) || Object.keys(p).some(k => k !== "v" && k !== "formas"))
      throw new ErroPrograma("formato_invalido", "Formato inválido em programa: envie {v: 1, formas: [...]} sem campos extras.");
    if (p.formas.length === 0)
      throw new ErroPrograma("quantidade_formas_chaves", "O programa precisa de 1 a " + MAX_FORMAS + " formas; recebeu 0 formas.");
    if (p.formas.length > MAX_FORMAS)
      throw new ErroPrograma("quantidade_formas_chaves", "O programa tem " + p.formas.length + " formas e o limite é " + MAX_FORMAS + " (excesso de " + (p.formas.length - MAX_FORMAS) + "). Reduza a quantidade de formas.");
    for (let i = 0; i < p.formas.length; i++) inspecionarFormaCompleta(p.formas[i], i);
  }
  if (args.formas !== undefined) {
    if (!Array.isArray(args.formas))
      throw new ErroPrograma("formato_invalido", "formas deve ser uma lista de 1 a " + MAX_FORMAS + " itens.");
    if (args.formas.length === 0 || args.formas.length > MAX_FORMAS)
      throw new ErroPrograma("quantidade_formas_chaves", "O programa tem " + args.formas.length + " formas e o limite é " + MAX_FORMAS +
        (args.formas.length > MAX_FORMAS ? " (excesso de " + (args.formas.length - MAX_FORMAS) + "). Reduza a quantidade de formas." : "; envie pelo menos 1 forma."));
    args.formas.forEach((f, i) => {
      if (Array.isArray(f?.chaves) && (f.chaves.length === 0 || f.chaves.length > LIMITE_CHAVES))
        throw new ErroPrograma("quantidade_formas_chaves", "Forma " + (i + 1) + ": recebeu " + f.chaves.length + " chaves e o limite é 16 (mínimo 1). Reduza para até 16 chaves.");
      if (f?.repetir?.n !== undefined && (!Number.isInteger(f.repetir.n) || f.repetir.n < 2 || f.repetir.n > MAX_FORMAS))
        throw new ErroPrograma("quantidade_formas_chaves", "Forma " + (i + 1) + ": repetir.n precisa ser inteiro de 2 a " + MAX_FORMAS + ".");
    });
  }
  if (args.edicoes !== undefined) {
    if (!Array.isArray(args.edicoes))
      throw new ErroPrograma("formato_invalido", "edicoes deve ser uma lista de 1 a " + MAX_FORMAS + " itens.");
    if (args.edicoes.length === 0 || args.edicoes.length > MAX_FORMAS)
      throw new ErroPrograma("quantidade_formas_chaves", "edicoes tem " + args.edicoes.length + " itens e o limite é de 1 a " + MAX_FORMAS + ".");
    args.edicoes.forEach((ed, j) => {
      const onde = "Edição " + (j + 1);
      if (Array.isArray(ed?.chaves) && (ed.chaves.length === 0 || ed.chaves.length > LIMITE_CHAVES))
        throw new ErroPrograma("quantidade_formas_chaves", onde + ": recebeu " + ed.chaves.length + " chaves e o limite é 16 (mínimo 1). Reduza para até 16 chaves.");
      if (Array.isArray(ed?.formas)) {
        if (ed.formas.length === 0 || ed.formas.length > MAX_FORMAS)
          throw new ErroPrograma("quantidade_formas_chaves", onde + ": indique de 1 a " + MAX_FORMAS + " índices em formas.");
        if (atual?.v === 1) {
          for (const n of ed.formas) {
            if (Number.isInteger(n) && (n < 1 || n > atual.formas.length))
              throw new ErroPrograma("cena_alvo", onde + ": não existe a forma " + n + "; o programa tem " + atual.formas.length + ".");
          }
        }
      }
    });
  }
  if (args.cena3d !== undefined && objetoSimples(args.cena3d)) {
    const c = args.cena3d;
    if (Array.isArray(c.objetos) && (c.objetos.length === 0 || c.objetos.length > 48))
      throw new ErroPrograma("quantidade_formas_chaves", "cena3d tem " + c.objetos.length + " objetos e o limite é de 1 a 48.");
    if (Array.isArray(c.luzes) && (c.luzes.length === 0 || c.luzes.length > 5))
      throw new ErroPrograma("quantidade_formas_chaves", "cena3d tem " + c.luzes.length + " luzes e o limite é de 1 a 5.");
    if (Array.isArray(c.objetos)) {
      const pecas = c.objetos.reduce((s, o) => s + (Number.isInteger(o?.repetir) && o.repetir > 0 ? o.repetir : 1), 0);
      if (pecas > 160)
        throw new ErroPrograma("quantidade_formas_chaves", "cena3d soma " + pecas + " peças com repetir e o limite é 160.");
    }
  }
}

export function verificarTamanhoPrograma(programa, atual) {
  const bytes = tamanhoPrograma(programa);
  const limite = programa.v === 2 ? MAX_CENA3D_BYTES : MAX_ARTE_BYTES;
  if (bytes <= limite) return;
  const excesso = bytes - limite;
  if (programa.v === 2) {
    const objetos = Array.isArray(programa.cena3d?.objetos) ? programa.cena3d.objetos.length : 0;
    const dica = atual?.v === 2
      ? " A cena 3D anterior foi mantida; use camera3d para ajustar só a câmera ou simplifique os objetos."
      : " Reduza objetos ou propriedades.";
    throw new ErroPrograma("tamanho_excedido",
      "A cena 3D tem " + bytes + " bytes e o limite é " + limite + " (excesso de " + excesso + " bytes; " + objetos + " objetos)." + dica,
      // O próximo passo genérico fala do teto 2D; só serve aqui quando a arte atual já é 3D.
      atual?.v === 2 ? proximoPassoRecusa("tamanho_excedido", atual)
        : (atual ? "A arte anterior foi mantida. " : "") + "Reduza a cena 3D para até " + limite + " bytes, com menos objetos ou propriedades, e tente novamente.");
  }
  const formas = programa.formas;
  let totalChaves = 0;
  let maior = { indice: 1, bytes: 0, chaves: 0 };
  for (let i = 0; i < formas.length; i++) {
    const f = formas[i];
    const b = tamanhoPrograma(f);
    const c = Array.isArray(f.chaves) ? f.chaves.length : 0;
    totalChaves += c;
    if (b > maior.bytes) maior = { indice: i + 1, bytes: b, chaves: c };
  }
  const dica = atual?.v === 1
    ? " A arte anterior foi mantida; corrija só parte dela com edicoes ou reduza formas e chaves."
    : " Reduza formas ou chaves.";
  throw new ErroPrograma("tamanho_excedido",
    "O programa expandido tem " + bytes + " bytes e o limite é " + limite + " (excesso de " + excesso + " bytes; " +
      formas.length + " formas, " + totalChaves + " chaves; maior peso na forma " + maior.indice +
      " com " + maior.bytes + " bytes e " + maior.chaves + " chaves)." + dica,
    proximoPassoRecusa("tamanho_excedido", atual));
}

export function verificarLimiteMontagem(montagem, cenaId, programa, atual) {
  if (!montagem?.cenas) return;
  const bytesCena = tamanhoPrograma(programa);
  const outrosBytes = montagem.cenas.reduce((s, c) => s + (c.id !== cenaId && c.composicao ? tamanhoPrograma(c.composicao) : 0), 0);
  const total = outrosBytes + bytesCena;
  if (total <= MAX_ARTE_BYTES) return;
  const excesso = total - MAX_ARTE_BYTES;
  const dica = atual
    ? " A arte anterior desta cena foi mantida; simplifique com edicoes ou reduza formas e chaves."
    : " Reduza formas ou chaves nesta ou em outra cena.";
  throw new ErroPrograma("tamanho_excedido",
    "A montagem expandida soma " + total + " bytes e o limite é " + MAX_ARTE_BYTES + " (" + MAX_ARTE_BYTES / 1024 + " KiB; excesso de " + excesso +
      " bytes; esta cena tem " + bytesCena + " bytes)." + dica,
    // O teto de uma cena enganaria aqui: cabe só o que as outras cenas deixam.
    "As outras cenas já somam " + outrosBytes + " bytes: esta cabe em até " + (MAX_ARTE_BYTES - outrosBytes) + " bytes." + dica);
}

export function verificarContagemExpandida(base, atual) {
  if (!Array.isArray(base?.formas)) return;
  const n = base.formas.length;
  if (n === 0)
    throw new ErroPrograma("quantidade_formas_chaves",
      "O programa expandido ficou com 0 formas e o mínimo é 1. Mantenha pelo menos uma forma.",
      proximoPassoRecusa("quantidade_formas_chaves", atual));
  if (n > MAX_FORMAS)
    throw new ErroPrograma("quantidade_formas_chaves",
      "O programa expandido tem " + n + " formas e o limite é " + MAX_FORMAS + " (excesso de " + (n - MAX_FORMAS) + "). Reduza repetir ou a quantidade de formas.",
      proximoPassoRecusa("quantidade_formas_chaves", atual));
}

export function localizarFalhaChaves(programa) {
  if (programa?.v !== 1 || !Array.isArray(programa.formas)) return null;
  for (let i = 0; i < programa.formas.length; i++) {
    const chavesForma = programa.formas[i]?.chaves;
    if (!Array.isArray(chavesForma) || !chavesForma.length) continue;
    if (chavesForma[0].t !== 0)
      return "Forma " + (i + 1) + ", chave 1: a primeira chave precisa ter t 0 (recebido " + chavesForma[0].t + ").";
    for (let j = 1; j < chavesForma.length; j++) {
      if (!Number.isInteger(chavesForma[j].t) || chavesForma[j].t <= chavesForma[j - 1].t)
        return "Forma " + (i + 1) + ", chave " + (j + 1) + ": t (" + chavesForma[j].t + ") precisa ser maior que a chave anterior (" + chavesForma[j - 1].t + ").";
    }
  }
  return null;
}

const ERRO_SENSIVEL = /[A-Za-z]:\\|\/(?:Users|home|tmp|var|etc|root)\/|https?:\/\/|file:\/\/|(?:sk|ghp|gho|Bearer)[_ -][A-Za-z0-9_-]{6,}|(?:token|secret|password|senha|api[_-]?key)\s*[=:]|[\u0000-\u001f\u007f]|\bat\s+\S+:\d+/i;

export function formatarRecusaPrograma(erro, atual) {
  if (erro instanceof ErroPrograma) {
    return {
      ok: false,
      erro: erro.message,
      proximo_passo: erro.proximoPasso ?? proximoPassoRecusa(erro.motivo, atual),
      motivoRecusa: erro.motivo,
    };
  }
  const texto = typeof erro?.message === "string" ? erro.message.trim() : "";
  if (!texto || texto.length > 280 || ERRO_SENSIVEL.test(texto)) {
    return {
      ok: false,
      erro: "Não foi possível aplicar a arte desta cena. Confira os parâmetros e tente novamente.",
      proximo_passo: proximoPassoRecusa("desconhecido", atual),
      motivoRecusa: "desconhecido",
    };
  }
  let motivo = "formato_invalido";
  if (/96 KiB|98304|16384|bytes/i.test(texto)) motivo = "tamanho_excedido";
  else if (/cena|rascunho|alvo|mídia|midia|indisponível|indisponivel/i.test(texto)) motivo = "cena_alvo";
  else if (/chave|cresce|intervalo t/i.test(texto)) motivo = "ordem_chaves";
  else if (/motor/i.test(texto)) motivo = "motor_invalido";
  else if (/turno|leitura|permiss/i.test(texto)) motivo = "permissao_turno";
  return {
    ok: false,
    erro: texto,
    proximo_passo: proximoPassoRecusa(motivo, atual),
    motivoRecusa: motivo,
  };
}
