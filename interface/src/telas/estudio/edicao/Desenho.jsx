// Cada traço é percorrido pelo relógio da cena. Buscar um instante ou
// comparar duas versões produz o mesmo quadro sem animações independentes.
export const desenhos = {
  xicara: [
    "M16 44 C18 67 24 77 44 77 C62 77 68 67 71 44 C55 39 33 39 16 44 C26 52 62 52 71 44",
    "M70 49 C91 41 90 67 67 65", "M28 46 Q46 42 60 46", "M9 76 Q46 93 85 76",
    "M15 74 Q21 72 25 73", "M63 73 Q72 72 80 74", "M32 34 C41 26 24 23 33 13",
    "M46 35 C57 23 35 21 47 7", "M58 32 C66 26 53 22 60 16",
  ],
  aviao: [
    "M10 42 90 14 65 79 41 57 90 14 32 54 10 42", "M32 54 38 75 41 57", "M38 75 51 66",
    "M10 81 Q18 76 20 68", "M18 87 Q27 82 28 76", "M30 86 33 83",
  ],
  planeta: [
    "M25 61 A27 27 0 1 1 75 39", "M76 46 A27 27 0 0 1 30 68", "M24 48 C-12 80 15 80 56 60 C101 37 101 23 70 32",
    "M25 60 Q51 51 75 37", "M29 42 Q40 38 50 31", "M70 56 Q60 63 43 67",
    "M14 28h8 M18 24v8", "M77 72h9 M81 68v8",
  ],
  onda: [
    "M5 64 C30 61 36 25 61 24 Q87 24 88 43 C73 28 54 55 93 69 C70 61 52 87 32 69 Q18 61 5 64Z",
    "M25 58 Q41 53 51 39", "M39 63 Q47 59 52 53", "M48 70 Q62 72 73 66", "M73 14 77 8 M81 17 89 13",
  ],
  circulo: ["M50 13 a37 37 0 1 1 -.01 0"],
  coracao: ["M50 84 C28 65 8 53 10 31 C12 11 37 9 50 29 C63 9 88 11 90 31 C92 53 72 65 50 84Z"],
};

export function CartazDesenho({ tipo, fundo, tinta, traco }) {
  return <span className="st-cartaz-desenho" style={{backgroundColor:fundo,color:tinta}}>
    <Desenho tipo={tipo} traco={traco}/>
  </span>;
}

export default function Desenho({ tipo, progresso = 1, traco = 2.6, guia = false }) {
  const linhas = desenhos[tipo];
  if (!linhas) return null;
  const revelar = Math.min(1, Math.max(0, progresso) * 1.1);
  const principal = linhas.length === 1 ? 1 : .45;
  return <svg className="st-desenho" aria-hidden="true" viewBox="0 0 100 100" fill="none"
    stroke="currentColor" strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round">
    {guia && revelar < 1 && <g opacity={.22*(1-revelar)}>
      {linhas.map((d,i)=><path key={i} d={d}/>)}
    </g>}
    {linhas.map((d, i) => {
      const parte = i ? (revelar - principal) * (linhas.length - 1) / (1 - principal) - (i - 1) : revelar / principal;
      return <path key={i} d={d} pathLength="1" strokeDasharray="1 1"
        opacity={parte > 0 ? 1 : 0} strokeDashoffset={1 - Math.min(1, Math.max(0, parte))}/>;
    })}
  </svg>;
}
