import { randomUUID } from "node:crypto";

export class FalhaMidia extends Error {
  constructor(status, mensagem) { super(mensagem); this.status = status; }
}

export function requisicaoSegura(rede, ms = 15_000) {
  return (url, init = {}) => {
    const fim = AbortSignal.timeout(ms);
    return rede(url, { ...init, redirect: "error", signal: init.signal ? AbortSignal.any([init.signal, fim]) : fim });
  };
}

export function contaPendente() {
  return new FalhaMidia(401, "Conecte sua conta do Higgsfield para continuar.");
}

// As confirmações pertencem à tela local. A IA não tem uma ferramenta para
// enviar uma confirmação nem pode trocar o texto depois de mostrar o preço.
export function criarConfirmacoes(agora = Date.now) {
  const itens = new Map();
  return {
    reservar(valor) {
      for (const [id, item] of itens) if (item.fim <= agora()) itens.delete(id);
      if (itens.size >= 20) itens.delete(itens.keys().next().value);
      const id = randomUUID();
      itens.set(id, { fim: agora() + 180_000, valor });
      return id;
    },
    consumir({ id, confirmar } = {}) {
      const item = itens.get(id);
      if (!item || confirmar !== true || item.fim <= agora()) {
        throw new FalhaMidia(409, "Peça uma nova prévia antes de confirmar. Esta autorização não está mais disponível.");
      }
      itens.delete(id);
      return item.valor;
    },
    limpar() { itens.clear(); },
  };
}
