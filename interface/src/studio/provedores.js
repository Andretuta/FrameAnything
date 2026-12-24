import { contaPronta } from "./conversaEstado.js";

// Apenas estas integrações recebem as ferramentas de edição do estúdio.
export const editaCampanha = tipo => ["codex", "claude", "gemini"].includes(tipo);

export function camposDoPerfil(perfil) {
  const { nome, binario = "", cor = "", uso = true } = perfil;
  return { nome, binario, cor, uso };
}

// O servidor desvincula a sessão se o executável mudar. Renomear uma conta
// deve manter a conversa, por isso enviamos apenas o que foi alterado.
export function mudancasNoPerfil(campos, anterior = {}) {
  const dados = { ...campos, nome: campos.nome.trim(), binario: campos.binario.trim() };
  if (dados.binario === anterior.comando) dados.binario = "";
  return Object.fromEntries(Object.entries(dados).filter(([k, valor]) => valor !== anterior[k]));
}

export function estadoPerfil(dados, perfil) {
  const { id, ativo, desconectada, pendencia, instalada, metodo } = perfil;
  if (dados.login === id) return { texto: "Aguardando login", tom: "warn" };
  if (desconectada) return { texto: "Desconectado", tom: "neutral" };
  if (ativo === false) return { texto: "Pausado", tom: "neutral" };
  if (pendencia) return { texto: "Verificar conta", tom: "warn" };
  if (instalada === false) return { texto: "Não instalado", tom: "neutral" };
  const conta = contaPronta(dados, id);
  if (conta) return conta.metodo === "chave"
    ? { texto: "Chave paga", tom: "warn" }
    : { texto: "Conectado", tom: "pass" };
  if (metodo === "chave") return { texto: "Usa uma chave", tom: "warn" };
  return { texto: "Sem login", tom: "neutral" };
}

export function origemPerfil(perfil) {
  const { tipo, plano } = perfil;
  const nome = { codex: "ChatGPT", claude: "Claude Code", gemini: "Gemini · Google",
    opencode: "OpenCode", kiro: "Kiro", pi: "Pi", grok: "Grok Build", muse: "Muse Code" }[tipo];
  const nivel = plano && plano[0].toUpperCase() + plano.slice(1);
  return nivel ? nome + " " + nivel : nome;
}

// Se a conta padrão já está conectada, outro login precisa de uma pasta própria.
// Quando está desligada, o usuário escolhe entre reconectá-la e criar outra.
export function destinoDaConta(dados, tipo, separada) {
  const programa = dados.catalogo.find(p => p.id === tipo);
  const principal = dados.ias.find(p => p.id === tipo);
  const podeSeparar = !!(principal && programa.multiplo);
  const isolado = podeSeparar && (separada ?? !!contaPronta(dados, tipo));
  const existente = isolado ? null : principal;
  let nome = existente?.nome || programa.nome;
  if (isolado) {
    let n = 2;
    while (dados.ias.some(p => p.nome === nome + " " + n || p.nome === nome + n)) n++;
    nome += " " + n;
  }
  return { programa, podeSeparar, isolado, existente, nome };
}
