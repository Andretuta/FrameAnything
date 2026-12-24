import { lazy, Suspense } from "react";
import { avaliarPrograma, tempoDoPrograma } from "../../../studio/programaVisual.js";

const Previa3D = lazy(()=>import("./Previa3D.jsx"));

function forma(f) {
  switch (f.tipo) {
    case "disco": return <circle r={f.raio} fill={f.cor}/>;
    case "anel": return <circle r={f.raio} fill="none" stroke={f.cor} strokeWidth={f.espessura}/>;
    case "retangulo":
      return <rect x={-f.largura/2} y={-f.altura/2} width={f.largura} height={f.altura} fill={f.cor}/>;
    case "poligono": return <polygon points={f.pontos.map(p => p.join(",")).join(" ")} fill={f.cor}/>;
  }
}

const caixa = { position:"absolute", top:"40%", left:"50%", transform:"translate(-50%,-50%)",
  width:"min(78cqw,78cqh)", height:"min(78cqw,78cqh)", overflow:"hidden" };

// Uma capa sem relógio usa o meio da cena. O quadro zero de uma entrada
// gradual pode ser transparente. O player sempre informa o quadro, inclusive 0.
export default function ArteProgramada({ programa, frame, inicio = 0, fimExclusivo = 1, fundo, imagem }) {
  const t = frame === undefined ? 500 : tempoDoPrograma(frame, inicio, fimExclusivo);
  const formas = !imagem && programa.v===1 && avaliarPrograma(programa,t);
  return <div style={{ position:"absolute", inset:0, containerType:"size", backgroundColor:fundo, overflow:"hidden" }}>
    {imagem ? <img data-arte="" alt="" src={imagem} style={{...caixa,objectFit:"cover",objectPosition:"left top"}}/> :
    programa.v===2 ? <Suspense fallback={null}>
      <Previa3D cena={programa.cena3d} t={t} style={caixa} fundo={fundo}/>
    </Suspense> :
    <svg aria-hidden="true" className="st-arte-programada" data-frame={frame} viewBox="0 0 1000 1000" style={caixa}>
      {formas.map((f,i) => {
        const { x, y, graus, escala, alpha } = f.transformacao;
        return <g key={i} opacity={alpha}
          transform={"translate("+(500+x)+" "+(500+y)+") rotate("+graus+") scale("+escala+")"}>
          {forma(f)}
        </g>;
      })}
    </svg>}
  </div>;
}
