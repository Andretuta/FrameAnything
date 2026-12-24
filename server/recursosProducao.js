import { join } from "node:path";

// As três chaves vêm só da configuração do servidor. Nada vindo do cliente,
// do histórico ou do modelo passa por aqui; qualquer valor que não seja
// exatamente `true` deixa o recurso desligado.
export function recursosProducao(valor) {
  const v = valor && typeof valor === "object" ? valor : {};
  return Object.freeze({ direcao: v.direcao === true, skills: v.skills === true, motion: v.motion === true });
}

// A opção do iniciador local usa a biblioteca do estúdio, mas nunca abre
// a campanha normal, as gravações pessoais ou os dados de uma instalação.
export function configurarPiloto(raiz, opcoes, argv) {
  if (!argv.includes("--pilot")) return null;
  if (opcoes.host !== "127.0.0.1" || opcoes.aberto || !opcoes.prod ||
      argv.includes("--instalado") || argv.includes("--portatil")) {
    throw new Error("O piloto exige a compilação local, fora da instalação e da rede.");
  }
  return {
    leituraSequencial: process.platform === "win32",
    pastaDados: join(raiz, "dados", "one-prompt-pilot"),
    pastasVideo: { motion: join(raiz, "motion_pacotes", "_vitrine") },
    recursosProducao: recursosProducao({ direcao: true, skills: true, motion: true }),
  };
}
