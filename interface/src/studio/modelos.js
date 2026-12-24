import { contaPronta } from "./conversaEstado.js";
import { tr } from "../i18n/locale.js";

// Os rótulos passam por tr() a cada leitura para acompanhar o idioma escolhido.
export const rotuloNivel = n => ({ none: tr("No reasoning"), minimal: tr("Minimal"), low: tr("Low"), medium: tr("Medium"),
  high: tr("High"), xhigh: tr("Extra high"), max: tr("Max"), ultra: tr("Ultra"), persistent: tr("Persistent") })[n] || n;
export const chaveModelo = item => item.ia + "/" + item.modelo;

export function lerPreferencia(chave, padrao) {
  try { return JSON.parse(localStorage.getItem("estudio.chat." + chave)) ?? padrao; }
  catch { return padrao; }
}
export function guardarPreferencia(chave, valor) {
  try { localStorage.setItem("estudio.chat." + chave, JSON.stringify(valor)); }
  catch { /* A sessão continua disponível em modo privado. */ }
}

export function nomeModelo(tipo, nome) {
  if (tipo === "claude") return nome.startsWith("Claude ") ? nome : "Claude " + nome;
  return nome;
}

export function opcoesDoChat(contas, listas) {
  return contas.ias.filter(c => contaPronta(contas, c.id)).flatMap(conta =>
    (listas[conta.id] || []).map(m => ({ ...m, ia: conta.id, modelo: m.id, conta,
      nome: nomeModelo(conta.tipo, m.nome) })));
}

const normalizar = texto => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function resultadosDaBusca(opcoes, favoritos, grupo, busca) {
  const porChave = new Map(opcoes.map(o => [chaveModelo(o), o]));
  const modelos = grupo === "favoritos" ? favoritos.map(k => porChave.get(k)).filter(Boolean) :
    grupo === "todos" ? opcoes : opcoes.filter(o => o.ia === grupo);
  if (!busca.trim()) return modelos;
  const termos = normalizar(busca.trim()).split(/\s+/);
  return modelos.filter(o => {
    const texto = normalizar([o.conta.nome, o.nome, o.modelo, o.conta.tipo].join(" "));
    return termos.every(t => texto.includes(t));
  });
}

// Não transferir Fast ou o esforço para outro modelo. Permissões de leitura
// continuam valendo mesmo quando a pessoa troca de provedor.
export function escolherModelo(atual, item) {
  const igual = atual && chaveModelo(atual) === chaveModelo(item);
  return { ia: item.ia, modelo: item.modelo, esforco: igual && item.esforcos.includes(atual.esforco) ? atual.esforco : "",
    ...(igual && item.rapido && atual.velocidade === "fast" ? { velocidade: "fast" } : {}),
    ...(atual?.permissao === "leitura" ? { permissao: "leitura" } : {}) };
}

// Linhas do esforço: só níveis que o modelo oferece. A linha vazia é o padrão da conta.
export const opcoesDeEsforco = modelo => modelo?.esforcos?.length ? [
  { valor: "", rotulo: tr("Default"), detalhe: modelo.esforcoPadrao ? rotuloNivel(modelo.esforcoPadrao) : "" },
  ...modelo.esforcos.map(valor => ({ valor, rotulo: rotuloNivel(valor), detalhe: "" })),
] : [];

// Muda um campo da escolha sem trocar de modelo. Valor que o modelo não aceita deixa tudo como está.
// A escolha enviada ao servidor só tem ia, modelo, esforco, velocidade e permissao: campos do
// catálogo, como revisaoVisual, ficam no modelo e nunca entram nela.
export function ajustarEscolha(escolha, modelo, campo, valor) {
  if (!escolha || !modelo || (valor && (campo === "esforco" ? !modelo.esforcos.includes(valor) :
    campo === "velocidade" ? valor !== "fast" || !modelo.rapido : campo === "permissao" && valor !== "leitura"))) return escolha;
  const proxima = { ...escolha, [campo]: valor };
  if (!valor && campo !== "esforco") delete proxima[campo];
  return proxima;
}

// Texto curto do que vale além do modelo, para o botão e para o nome acessível dele.
export const descricaoDaEscolha = escolha => [escolha?.esforco && rotuloNivel(escolha.esforco),
  escolha?.velocidade === "fast" && tr("Fast mode"), escolha?.permissao === "leitura" && tr("Read only")].filter(Boolean);
