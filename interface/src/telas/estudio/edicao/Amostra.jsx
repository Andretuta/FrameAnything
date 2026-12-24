import { useId, useState } from "react";
import { Film } from "lucide-react";
import { useReducedMotionConfig } from "motion/react";
import { DESENHOS, FORMATOS } from "../../../studio/montagem.js";
import Desenho from "./Desenho.jsx";
import CapaReceita from "../CapaReceita.jsx";

const iluminacoes = {
  quente:["#f7c17e","#6a301c","#e59757","#fff0c4","#904a25"],
  fria:["#bfd9ed","#222b45","#7187a1","#e2f3ff","#40546e"],
  neutra:["#e6dcc7","#747369","#ada692","#fffbec","#686158"],
  dramatica:["#cc9876","#14121a","#46332e","#ffe5b6","#2e1c21"],
};
// A mesma cena e a mesma câmera deixam a iluminação fácil de comparar.
function Luz({ tipo }) {
  const id=useId();
  const [l,s,t,a,b]=iluminacoes[tipo] ?? iluminacoes.neutra;
  const tinta=n=>"url(#"+id+n+")";
  return <svg aria-hidden="true" viewBox="0 0 200 110" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id={id+"f"} x1="0" y1="0" x2=".82" y2=".35"><stop stopColor={l}/><stop offset="1" stopColor={s}/></linearGradient>
      <linearGradient id={id+"c"}><stop stopColor={l}/><stop offset=".17" stopColor={a}/><stop offset=".69" stopColor={l}/><stop offset="1" stopColor={b}/></linearGradient>
      <radialGradient id={id+"m"} cx=".33" cy=".44" r=".77"><stop stopColor={t}/><stop offset="1" stopColor={s}/></radialGradient>
    </defs>
    <path fill={tinta("f")} d="M0 0h200v110H0Z"/>
    <path fill={tinta("m")} d="M0 72h200v38H0Z"/>
    <g className="st-feixe">
      <path fill={a} opacity=".21" d="M0 8 44 0l97 72H54ZM58 0h19l98 72h-20Z"/>
      <path fill={a} opacity=".3" d="M54 72h87L85 110H0v-8ZM155 72h20l-41 38h-29Z"/>
    </g>
    <ellipse cx="118" cy="87" rx="70" ry="9" opacity=".22"/>
    <ellipse cx="98" cy="84" rx="51" ry="8.8" fill={b}/>
    <ellipse cx="98" cy="82" rx="51" ry="8.8" fill={tinta("c")}/>
    <ellipse cx="98" cy="82" rx="35" ry="5.8" fill={b} opacity=".55"/>
    <path d="M125 54 C156 43 154 74 121 73" stroke={b} strokeWidth="8" fill="none"/>
    <path d="M125 53 C156 42 154 73 121 72" stroke={tinta("c")} strokeWidth="5" fill="none"/>
    <path d="M64 47 Q64 86 96 85 Q128 86 130 47" fill={tinta("c")}/>
    <ellipse cx="97" cy="47" rx="33" ry="7.6" fill={a}/>
    <ellipse cx="97" cy="47" rx="30" ry="6" fill={b}/>
    <ellipse cx="97" cy="48" rx="29" ry="4.8" fill="#4f2b1c"/>
    <path d="M75 47q11 -4 28 -2M99 51q13 0 21 -3" stroke={t} strokeWidth="1.9" fill="none"/>
    <path className="st-vapor" d="M87 36q-7 -8 0 -14t0 -11M99 35q-7 -6 0 -13t0 -14M111 36q-7 -6 0 -10t1 -9"
      stroke={a} strokeLinecap="round" strokeWidth="1.4" fill="none" opacity=".6"/>
  </svg>;
}
function MiniReceita({ tipo, rodar, item }) {
  const base="/api/studio/estilos/"+encodeURIComponent(tipo.slice(8));
  const [falha, falhou] = useState(false);
  if (falha) return <Film size={22}/>;
  return <>
    <CapaReceita src={item?.capa || base+"/capa"} aoFalhar={()=>falhou(true)}/>
    {rodar && <video src={item?.video || base+"/video"} muted playsInline autoPlay onTimeUpdate={e=>{
      if(e.currentTarget.currentTime>=3)e.currentTarget.pause();
    }}/>}
  </>;
}

export default function Amostra({ tipo, ativa, item }) {
  const reduzir=useReducedMotionConfig();
  const rodar=ativa && !reduzir;
  const formato=Object.hasOwn(FORMATOS,tipo);
  return <span className="st-amostra-decisao" data-tipo={tipo} data-rodar={rodar} aria-hidden="true">
    {tipo.startsWith("receita:") ? <MiniReceita tipo={tipo} rodar={rodar} item={item}/> :
      Object.hasOwn(DESENHOS,tipo) ? <Desenho tipo={tipo}/> :
      formato ? <i className="st-limite-formato" style={{aspectRatio:tipo.replace(":","/")}}/> :
      tipo==="grafico" ? <i className="st-barras-amostra"><i/><i/><i/></i> :
      <><Luz tipo={tipo}/>{tipo==="dupla" && <Luz tipo="fria"/>}
        {["elastico","suave","recorte"].includes(tipo) && <b>Aa</b>}</>}
  </span>;
}
