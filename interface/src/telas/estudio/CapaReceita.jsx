import { useEffect, useRef } from "react";

// A primeira leitura de uma capa pode aguardar o extrator do servidor.
// Reservar só duas requisições mantém a conversa e a revisão responsivas.
const fila = new Set();
let emUso = 0;
function proxima(){
  while(emUso<2 && fila.size){
    const tarefa=fila.values().next().value;
    fila.delete(tarefa);
    emUso++;
    tarefa();
  }
}

export default function CapaReceita({ src, aoFalhar }) {
  const ref=useRef(null);
  const erro=useRef(aoFalhar);
  erro.current=aoFalhar;
  useEffect(()=>{
    const el=ref.current;
    let ocupada=false, terminou=false;
    const liberar=()=>{
      if(ocupada){ocupada=false;emUso--;}
      fila.delete(pedir);
      queueMicrotask(proxima);
    };
    function pedir(){
      ocupada=true;
      el.src=src;
    }
    function finalizar(evento){
      if(!ocupada || terminou)return;
      terminou=true;
      vigia.disconnect();
      liberar();
      if(evento.type==="error")erro.current?.();
      else el.dataset.pronta="sim";
    }
    // Com a página ocupada, "saiu" e "voltou" chegam juntos, do mais antigo ao mais novo.
    const vigia=new IntersectionObserver(avisos=>{
      if(terminou || ocupada)return;
      if(avisos.at(-1).isIntersecting){fila.add(pedir);proxima();}
      else fila.delete(pedir);
    },{rootMargin:"60px"});
    vigia.observe(el);
    el.addEventListener("error",finalizar);
    el.addEventListener("load",finalizar);
    return ()=>{
      terminou=true;
      vigia.disconnect();
      el.removeEventListener("error",finalizar);
      el.removeEventListener("load",finalizar);
      el.removeAttribute("src");
      delete el.dataset.pronta;
      liberar();
    };
  },[src]);
  return <img ref={ref} className="st-capa-receita" decoding="async" alt=""/>;
}
