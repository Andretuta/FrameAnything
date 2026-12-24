// FA-18, etapa 1 (laboratório): proposta opcional de esforço e comparação pareada.
// Não está ligado a tela, pacote ou padrão. Sem rede, sem texto do pedido, sem histórico.

// Só dois atributos estruturais contam: ajusteConhecido (boolean) e partes (inteiro >= 1).
// ponytail: regra fixa de dois degraus; trocar por tabela quando houver medição real.
const NIVEL = { simples: "low", complexo: "high" };
const MINIMO_RODADAS = 5;

const texto = v => typeof v === "string" && v.length > 0;
const recusar = m => { throw new Error("recusado: " + m); };
const exigir = (c, m) => { if (!c) recusar(m); };

function complexidade(t) {
  if (!t || typeof t.ajusteConhecido !== "boolean" || !Number.isInteger(t.partes) || t.partes < 1) return null;
  if (t.ajusteConhecido && t.partes === 1) return "simples";
  if (!t.ajusteConhecido && t.partes > 1) return "complexo";
  return null; // atributos contraditórios: sem indicação
}

// Propõe antes do envio. Só devolve a proposta; não altera a escolha real.
export function proporEsforco({ optIn, escolha, modelo, trabalho } = {}) {
  exigir(texto(escolha?.ia) && texto(escolha?.modelo), "escolha sem IA/modelo explícitos");
  exigir(!modelo || (modelo.ia === escolha.ia && modelo.modelo === escolha.modelo), "catálogo de outro modelo");
  const { ia, modelo: nome } = escolha;
  const saida = (esforco, origem) => Object.freeze({ ia, modelo: nome, esforco, origem });
  const atual = escolha.esforco ?? "";
  if (optIn !== true) return saida(atual, "desativado");
  if (atual) return saida(atual, "manual");
  const alvo = NIVEL[complexidade(trabalho)];
  if (!alvo || !Array.isArray(modelo?.esforcos) || !modelo.esforcos.includes(alvo)) return saida("", "padrao");
  return saida(alvo, "adaptativo");
}

// Congela a proposta na escolha: muda só `esforco`; modelo, perfil e permissão ficam como estão.
export function congelarEscolha(escolha, proposta) {
  exigir(proposta?.ia === escolha?.ia && proposta?.modelo === escolha?.modelo, "proposta de outro modelo");
  if (proposta.origem !== "adaptativo" || escolha.esforco) return escolha;
  exigir("esforco" in escolha, "a escolha não tem o campo esforco");
  return Object.freeze({ ...escolha, esforco: proposta.esforco });
}

const mediana = v => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

function conferirBraco(b, onde) {
  exigir(b && Number.isFinite(b.ttfpMs) && b.ttfpMs > 0, `${onde}: tempo até a primeira prévia inválido`);
  exigir(Number.isInteger(b.nota) && b.nota >= 1 && b.nota <= 5, `${onde}: nota de 1 a 5 ausente`);
  exigir(texto(b.verificadaPor), `${onde}: qualidade sem quem verificou`);
}

// Rodadas: { rodada, cenario, conta, modelo, origem, padrao:{ttfpMs,nota,verificadaPor}, adaptativo:{...} }.
// Mesmo cenário anônimo, conta fictícia e modelo em todas. Dado incompleto ou misto lança erro.
// Simulação nunca vira ganho. ponytail: mediana simples, sem teste estatístico; juntar quando houver dados reais.
export function compararRodadas(rodadas) {
  exigir(Array.isArray(rodadas) && rodadas.length >= MINIMO_RODADAS, `mínimo de ${MINIMO_RODADAS} rodadas`);
  const ids = new Set();
  for (const r of rodadas) {
    exigir(r && Number.isInteger(r.rodada) && !ids.has(r.rodada), "rodada sem número único");
    ids.add(r.rodada);
    exigir(/^[a-z0-9-]{1,40}$/.test(r.cenario), "cenário não anônimo");
    exigir(/^ficticia-[a-z0-9-]{1,30}$/.test(r.conta), "conta não fictícia");
    exigir(texto(r.modelo), "rodada sem modelo");
    exigir(["real", "simulada"].includes(r.origem), "origem desconhecida");
    exigir(r.cenario === rodadas[0].cenario && r.conta === rodadas[0].conta && r.modelo === rodadas[0].modelo,
      "rodadas de cenário, conta ou modelo diferentes");
    conferirBraco(r.padrao, `rodada ${r.rodada} padrão`);
    conferirBraco(r.adaptativo, `rodada ${r.rodada} adaptativo`);
  }
  if (rodadas.some(r => r.origem === "simulada"))
    return Object.freeze({ conclusivo: false, motivo: "simulacao", ganho: false });
  const dTempo = rodadas.map(r => r.adaptativo.ttfpMs - r.padrao.ttfpMs);
  const dNota = rodadas.map(r => r.adaptativo.nota - r.padrao.nota);
  const medianaTempoMs = mediana(dTempo), medianaNota = mediana(dNota);
  const maisRapidas = dTempo.filter(d => d < 0).length;
  return Object.freeze({ conclusivo: true, rodadas: rodadas.length, medianaTempoMs, medianaNota, maisRapidas,
    ganho: medianaTempoMs < 0 && medianaNota >= 0 && maisRapidas * 2 > rodadas.length });
}
