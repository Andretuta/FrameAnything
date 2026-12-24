// Tratamentos do guia references/effects.md de Cinetic Studio (MIT).
// A descrição e o identificador são os mesmos na ficha, nas ferramentas e nas duas prévias.
// Referências que dependem de duas tomadas ou de contornos reais não viram efeitos automáticos.
export const movimentosCinetic = [
  { id:"foco", nome:"Foco na frase", guia:"Focus", segundos:10/60,
    uso:"Dê ênfase à frase com um pequeno deslocamento que termina em foco. Mantenha a linha de leitura estável." },
  { id:"abertura", nome:"Abertura central", guia:"Open a seam", segundos:10/60,
    uso:"Abra espaço no centro e revele o detalhe do produto, mantendo o texto no lugar." },
  { id:"bandas", nome:"Faixas em sequência", guia:"Moving bands", segundos:26/60,
    uso:"Revele a imagem em cinco faixas com entradas sucessivas. Use na mudança entre dois estados da interface." },
  { id:"mascara", nome:"Máscara progressiva", guia:"Advancing matte", segundos:21/60,
    uso:"Use uma borda irregular em movimento para apresentar a cena a partir da esquerda." },
  { id:"contato", nome:"Luz de contato", guia:"Light on contact", segundos:20/60,
    uso:"Marque o ponto de ação com um pulso de luz curto. Posicione o foco sobre o controle ou objeto." },
  { nome:"Corte de resolução", guia:"Resolution cut",
    uso:"Ligue duas vistas de um detalhe por uma passagem de baixa resolução. Planeje a perda de detalhe antes do corte e a recuperação depois." },
  { nome:"Transferência de tinta", guia:"Ink transfer",
    uso:"Use o traço de uma forma como matéria da próxima. Identifique os dois contornos que se conectam." },
  { nome:"Passagem de imagens", guia:"Passing images",
    uso:"Segure a frase no mesmo lugar enquanto uma sequência de exemplos passa pelas bordas. Pare no exemplo escolhido." },
];
const nativos = new Map(movimentosCinetic.filter(m=>m.id).map(m=>[m.id,m]));
export const efeitosCinetic = Object.fromEntries([...nativos].map(([id,m])=>[id,"Cinetic · " + m.nome]));
const limitar = n => Math.min(1, Math.max(0, n));
const suave = p => p*p*(3-2*p);
const pct = n => (n * 100).toFixed(3) + "%";

// Uma função do tempo do plano, sem relógio interno. Arrastar a régua produz o mesmo quadro.
export function quadroCinetic(efeito, t, intensidade = 1, x = 50, y = 50) {
  const m = nativos.get(efeito);
  if (!m || t < 0 || t >= m.segundos || intensidade <= 0) return null;
  const p = t / m.segundos;
  const peso = limitar(intensidade);
  const restante = (1 - suave(p)) * peso;
  switch (efeito) {
    case "foco":
      return { frase: { filter:"blur(" + (1.2 * restante) + "cqw)", transform:"translateY(" + (12 * restante) + "%)" } };
    case "abertura": {
      const borda = pct(.49 * restante);
      return { imagem: { clipPath:"inset(0 " + borda + ")" } };
    }
    case "bandas": {
      const pontos = ["0 0"];
      for (let i=0; i<5; i++) {
        const fim = pct(1 - peso * (1 - suave(limitar((p - i*.08) / .68))));
        pontos.push(fim + " " + i*20 + "%", fim + " " + (i+1)*20 + "%");
      }
      return { imagem: { clipPath:"polygon(" + [...pontos, "0 100%"].join(",") + ")" } };
    }
    case "mascara": {
      const frente = 1 - restante;
      const pontos = [0, .09, .035, .16, .08, .22, .14, .19, .08, .12, .04]
        .map((recuo,i)=>pct(limitar(frente - recuo * peso * Math.sin(p * Math.PI))) + " " + i*10 + "%");
      return { imagem:{ clipPath:"polygon(0 0," + pontos.join(",") + ",0 100%)" } };
    }
    case "contato": {
      const opacidade = p < .2 ? suave(p / .2) : (1 - (p-.2)/.8)**2;
      return { luz:{ position:"absolute", inset:0, pointerEvents:"none", opacity:peso*opacidade,
        background:"radial-gradient(circle at " + x + "% " + y + "%, #fff9, #ffdf994d " +
          (2 + 10*p) + "%, transparent " + (6 + 28*p) + "%)" } };
    }
  }
}
