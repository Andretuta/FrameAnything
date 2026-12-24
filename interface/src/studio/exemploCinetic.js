// O ensaio e a gravação compartilham as mesmas cenas. Nenhuma cópia na campanha.
import { visualPadrao } from "./montagem.js";
export const ID_EXEMPLO = "exemplo-cinetic";
export const exemploCinetic = {
  versao: 1, instancia: "3f25229e-c989-436d-9654-628346cf194e", receitaId: ID_EXEMPLO, nome: "Corte o silêncio",
  formato: "9:16", fps: 30, direcao: "", revisao: "", skills: ["cinetic-studio"],
  visual: { ...visualPadrao, fonte:"estúdio", tinta:"#ffac60", fundo:"#15191f", efeitosSonoros:38, alturaLegenda:23 },
  cenas: [
    ["Abertura", "onda", "Corte o silêncio.", 1.5, 0, "foco"],
    ["Seleção", "circulo", "Selecione os intervalos.", 1.6, 15, "bandas"],
    ["Resultado", "onda", "O ritmo volta.", 1.9, 20, "mascara"],
    ["Assinatura", "aviao", "FrameAnything", 1, 0, "abertura"],
  ].map(([nome, desenho, texto, segundos, legendaInicio, efeito], i) =>
    ({ id:"c"+(i+1), nome, fonte:"arte", desenho, texto, segundos, legendaInicio, campo:"livre", efeito, traco:3,
      zoom:1, x:50, y:50, inicio:0, arquivo:null, segundo:null, ajuste:"cobrir", dica:"" })),
};
