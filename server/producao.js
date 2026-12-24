import Ajv from "ajv";
import { randomUUID } from "node:crypto";
import { duracao, montagemValida } from "../interface/src/studio/montagem.js";
import { pontoValido } from "../interface/src/studio/revisao.js";
import { schemaDirecao, temEndereco } from "./direcaoCriativa.js";

// Ponto de recuperação de uma produção por pedido. Funções puras: recebem e
// devolvem cópias, nunca tocam em disco, na campanha nem em uma IA. O registro
// só contém dados públicos do plano, sem caminhos, créditos ou segredos.
export const LIMITE_BYTES = 512 * 1024;
export const MAX_RECIBOS = 32;
export const MAX_VINCULOS = 10;
export const MAX_ANEXOS = 3;

export class ErroProducao extends Error {
  constructor(status, texto) {
    super(texto);
    this.status = status;
  }
}

const texto = (max, extra = {}) => ({ type: "string", minLength: 1, maxLength: max, pattern: "\\S", ...extra });
const ident = max => ({ type: "string", pattern: `^[\\w.-]{1,${max}}$` });
const inteiro = { type: "integer", minimum: 1, maximum: 1000000 };
const uuid = { type: "string", pattern: "^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$" };
const fechado = (properties, required = Object.keys(properties)) =>
  ({ type: "object", properties, required, additionalProperties: false });

const fases = ["rascunho", "aguardando", "previa", "interrompida", "salva", "descartada"];
// Mesmo formato do retorno de criarPrevia2D. Plano e ponto passam depois pelos
// validadores da montagem; aqui só a forma e os limites.
const schemaEntrada = fechado({
  id: { const: "novo" }, versao: { const: "novo" }, nome: texto(200),
  plano: { type: "object" }, tempo: { type: "number", minimum: 0 }, ponto: { type: "object" },
}, ["id", "versao", "nome", "plano", "tempo"]);
// Um vínculo guarda só o que a ficha pública da habilidade já mostra.
const schemaVinculo = fechado({
  id: ident(120), nome: texto(180), licenca: texto(100), revisao: texto(100),
  operacoes: { type: "array", items: ident(60), maxItems: 16, uniqueItems: true },
});
const schemaTecnica = fechado({
  skillId: texto(100), revisao: texto(100), operacao: texto(100),
  cenaId: texto(100), efeito: texto(100), licenca: texto(100),
});
const reciboBase = { tipo: { enum: ["edicao", "tecnica"] }, resumo: texto(240), tecnica: schemaTecnica };
const schemaReciboEvento = fechado(reciboBase, ["tipo", "resumo"]);
const schemaRecibo = fechado({ id: uuid, revisao: inteiro, ...reciboBase }, ["id", "revisao", "tipo", "resumo"]);
const schemaSalvo = fechado({ pedidoId: uuid, producaoId: uuid, revisao: inteiro, id: ident(100), versao: texto(100) });
const historico = {
  referenciasDesligadas: { const: true },
  tecnicaAutomatica: { const: true },
  vinculos: { type: "array", items: schemaVinculo, maxItems: MAX_VINCULOS },
  recibos: { type: "array", items: schemaRecibo, maxItems: MAX_RECIBOS },
};
const schemaProducao = fechado({
  v: { const: 1 }, conversaId: uuid, producaoId: uuid, revisao: inteiro, fase: { enum: fases },
  direcao: schemaDirecao.properties.direcao, formatos: schemaDirecao.properties.formatos,
  entrada: schemaEntrada,
  anterior: fechado({ revisao: inteiro, entrada: schemaEntrada, ...historico }, ["revisao", "entrada"]),
  ...historico,
  vinculoSalvo: schemaSalvo,
  // Fora de anterior: descartar uma correção não devolve cota nem tentativas.
  revisoesVisuais: {type:"array", maxItems:30, items:fechado({
    cenaId:ident(40), total:{type:"integer",minimum:1,maximum:2},
  })},
}, ["v", "conversaId", "producaoId", "revisao", "fase", "direcao", "formatos", "entrada", "vinculos", "recibos"]);

const ajv = new Ajv({ ownProperties: true, multipleOfPrecision: 8 });
const conferirProducao = ajv.compile(schemaProducao);
const conferirEntrada = ajv.compile(schemaEntrada);
const conferirRecibo = ajv.compile(schemaReciboEvento);
const conferirVinculos = ajv.compile({ type: "array", items: schemaVinculo, maxItems: MAX_VINCULOS });
const conferirAnexos = ajv.compile({ type: "array", items: schemaVinculo, maxItems: MAX_ANEXOS });
const conferirSalvo = ajv.compile(fechado({ pedidoId: uuid, id: ident(100), versao: texto(100) }));
const conferirPedidoSalvar = ajv.compile(fechado({ producaoId: uuid, revisao: inteiro, pedidoId: uuid }));

// A cópia por JSON descarta funções, ciclos e protótipos e mede os bytes reais.
function copiar(valor) {
  try {
    const json = JSON.stringify(valor);
    return typeof json === "string" && Buffer.byteLength(json) <= LIMITE_BYTES ? JSON.parse(json) : null;
  } catch {
    return null;
  }
}
function entradaValida(e, edicao = false) {
  if (!conferirEntrada(e) || !montagemValida(e.plano)) return false;
  if ([e.nome, e.plano.direcao, ...e.plano.cenas.flatMap(c => [c.texto, c.nota])].some(temEndereco)) {
    if (edicao) throw new ErroProducao(400, "Descreva a cena sem endereços ou caminhos de arquivos.");
    return false;
  }
  return e.tempo <= duracao(e.plano.cenas) && (e.ponto === undefined || pontoValido(e.ponto, e.plano));
}
const unicos = (lista, chave) => new Set(lista.map(chave)).size === lista.length;
// Descritores de skill de uma mensagem ou de um cartão: cópia validada ou null. Só metadados públicos,
// nunca texto, arquivo ou script da skill.
export function lerVinculos(valor) {
  const v = copiar(valor);
  return v && conferirAnexos(v) && unicos(v, x => x.id) ? v : null;
}
const reciboCoerente = r => (r.tipo === "tecnica") === (r.tecnica !== undefined);

const historicoValido = ({ recibos = [], vinculos = [], revisao, referenciasDesligadas, tecnicaAutomatica }) =>
  (!tecnicaAutomatica || (vinculos.length === 1 && vinculos[0].id === "cinetic-studio" && vinculos[0].operacoes.includes("efeito"))) &&
  (!referenciasDesligadas || !vinculos.length) &&
  unicos(vinculos, v => v.id) && unicos(recibos, r => r.id) &&
  recibos.every(r => r.revisao <= revisao && reciboCoerente(r));

function registroValido(p) {
  if (!conferirProducao(p) || !entradaValida(p.entrada)) return false;
  if (!unicos(p.revisoesVisuais ?? [], r=>r.cenaId)) return false;
  const { fase, revisao, anterior, vinculoSalvo } = p;
  return (fase === "salva") === (vinculoSalvo !== undefined) &&
    (!vinculoSalvo || (vinculoSalvo.producaoId === p.producaoId && vinculoSalvo.revisao < revisao)) &&
    (!anterior || (anterior.revisao < revisao && entradaValida(anterior.entrada) &&
      anterior.entrada.id === p.entrada.id && anterior.entrada.plano.instancia === p.entrada.plano.instancia &&
      (anterior.vinculos === undefined) === (anterior.recibos === undefined) && historicoValido(anterior))) &&
    historicoValido(p);
}

// Devolve uma cópia validada ou null. Um registro lido do disco no meio de um
// rascunho significa que a gravação foi interrompida: vira "interrompida" sem
// mexer na revisão, porque ler não é uma alteração.
export function lerProducao(valor, conversaId) {
  const p = copiar(valor);
  if (!p || typeof p !== "object" || p.conversaId !== conversaId || !registroValido(p)) return null;
  if (p.fase === "rascunho") p.fase = "interrompida";
  return p;
}

export function iniciarProducao(conversaId, respostaId, dados) {
  const p = copiar({
    v: 1, conversaId, producaoId: respostaId, revisao: 1, fase: "rascunho",
    direcao: dados?.direcao, formatos: dados?.formatos, entrada: dados?.entrada,
    vinculos: dados?.vinculos ?? [], recibos: [],
    ...(dados?.referenciasDesligadas === true && { referenciasDesligadas: true }),
  });
  if (!p || !registroValido(p)) throw new ErroProducao(400, "Confira a direção, os formatos e o plano da produção.");
  return p;
}

const vivas = ["rascunho", "aguardando", "previa", "interrompida"];
// tipo -> de que fases sai e para qual vai. `editar` volta ao rascunho, `descartar` e `salvar` são especiais.
const transicoes = {
  perguntar: { de: ["rascunho", "previa"], para: "aguardando" },
  editar: { de: ["rascunho", "aguardando", "previa"], para: "rascunho" },
  prever: { de: ["rascunho", "aguardando"], para: "previa" },
  interromper: { de: ["rascunho", "aguardando"], para: "interrompida" },
  retomar: { de: ["interrompida", "aguardando"], para: "rascunho" },
  // Troca só a lista de skills ligadas. A fase, o plano e os recibos (a autoria de cada técnica) ficam como estão.
  vincular: { de: vivas, para: null },
  descartar: { de: vivas, para: "previa" },
  salvar: { de: ["previa"], para: "salva" },
};
const conflito = () => new ErroProducao(409, "A produção mudou. Confira a revisão atual antes de continuar.");

// O comando de salvar tem exatamente três campos. O plano, a aprovação e a mídia vêm sempre do servidor.
export function lerPedidoSalvar(corpo) {
  if (!conferirPedidoSalvar(corpo)) throw new ErroProducao(400, "Confira a produção, a revisão e o pedido de salvamento.");
  const { producaoId, revisao, pedidoId } = corpo;
  return { producaoId, revisao, pedidoId };
}
// Só a repetição exata do salvamento já feito devolve o mesmo recibo. Outro pedido ou outra revisão é conflito.
export function reciboSalvo(p, { producaoId, revisao, pedidoId }) {
  const s = p.vinculoSalvo;
  if (!s || s.pedidoId !== pedidoId || s.producaoId !== producaoId || s.revisao !== revisao) throw conflito();
  return { id: s.id, versao: s.versao };
}

// Aplica um evento a uma cópia. Lança sem alterar o original: 400 para dados
// fora do contrato, 409 para revisão antiga ou transição que o estado não permite.
export function passo(p, evento) {
  const atual = copiar(p);
  if (!atual || !registroValido(atual)) throw new ErroProducao(400, "O registro da produção está ilegível.");
  const regra = typeof evento?.tipo === "string" && Object.hasOwn(transicoes, evento.tipo) ? transicoes[evento.tipo] : null;
  if (!regra || !Number.isSafeInteger(evento.revisao)) throw new ErroProducao(400, "Evento de produção inválido.");
  if (evento.revisao !== atual.revisao || !regra.de.includes(atual.fase)) throw conflito();
  const proximo = { ...atual, fase: regra.para ?? atual.fase, revisao: atual.revisao + 1 };
  if (atual.fase === "previa" && (evento.tipo === "editar" || evento.tipo === "perguntar")) {
    // A comparação inclui a autoria das técnicas, mesmo se o histórico atual atingir o limite.
    proximo.anterior = {
      revisao: atual.revisao, entrada: atual.entrada, vinculos: atual.vinculos, recibos: atual.recibos,
      ...(atual.referenciasDesligadas && { referenciasDesligadas: true }),
      ...(atual.tecnicaAutomatica && { tecnicaAutomatica: true }),
    };
  }
  if (evento.tipo === "editar") {
    const entrada = copiar(evento.entrada), recibo = copiar(evento.recibo);
    const vinculos = evento.vinculos === undefined ? atual.vinculos : copiar(evento.vinculos);
    if (!entrada || !entradaValida(entrada, true) || entrada.id !== atual.entrada.id ||
        entrada.plano.instancia !== atual.entrada.plano.instancia) {
      throw new ErroProducao(400, "A edição não corresponde ao vídeo desta produção.");
    }
    if (!recibo || !conferirRecibo(recibo) || !reciboCoerente(recibo)) throw new ErroProducao(400, "Recibo de edição inválido.");
    if (!vinculos || !conferirVinculos(vinculos) || !unicos(vinculos, v => v.id)) throw new ErroProducao(400, "Vínculos inválidos.");
    if (evento.tecnicaAutomatica === true && recibo.tipo === "tecnica") proximo.tecnicaAutomatica = true;
    Object.assign(proximo, { entrada, vinculos,
      recibos: [...atual.recibos, { id: randomUUID(), revisao: proximo.revisao, ...recibo }].slice(-MAX_RECIBOS) });
  } else if (evento.tipo === "vincular") {
    const vinculos = lerVinculos(evento.vinculos);
    if (!vinculos) throw new ErroProducao(400, "Vínculos inválidos.");
    proximo.vinculos = vinculos;
    delete proximo.tecnicaAutomatica;
    if (evento.referenciasDesligadas === true) proximo.referenciasDesligadas = true;
    else delete proximo.referenciasDesligadas;
  } else if (evento.tipo === "descartar") {
    if (atual.anterior) {
      const { entrada, vinculos, recibos, revisao } = atual.anterior;
      proximo.entrada = entrada;
      // As primeiras prévias não guardavam os vínculos anteriores. Não atribuir os atuais.
      proximo.vinculos = vinculos ?? [];
      if (atual.anterior.tecnicaAutomatica) proximo.tecnicaAutomatica = true;
      else delete proximo.tecnicaAutomatica;
      if (atual.anterior.referenciasDesligadas) proximo.referenciasDesligadas = true;
      else delete proximo.referenciasDesligadas;
      proximo.recibos = recibos ?? atual.recibos.filter(r => r.revisao <= revisao);
      delete proximo.anterior;
    } else proximo.fase = "descartada";
  } else if (evento.tipo === "salvar") {
    const vinculo = copiar(evento.vinculo);
    if (!vinculo || !conferirSalvo(vinculo)) throw new ErroProducao(400, "Vínculo de salvamento inválido.");
    proximo.vinculoSalvo = { ...vinculo, producaoId: atual.producaoId, revisao: atual.revisao };
  }
  const resultado = copiar(proximo);
  if (!resultado) throw new ErroProducao(413, "A produção passou do limite de tamanho.");
  if (!registroValido(resultado)) throw new ErroProducao(400, "Confira os dados da produção.");
  return resultado;
}
