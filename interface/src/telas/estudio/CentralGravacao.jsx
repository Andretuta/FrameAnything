import { tr } from "../../i18n/locale.js";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Film, X } from "lucide-react";
import { abrirGravacao, enviarFontes, etapas, gravarLocal, pedir, prefixo, reduzirFila } from "../../studio/gravacao.js";
import { avisoAtivo, tocarAviso } from "../../studio/sonsEstudio.js";

const Painel = lazy(()=>import("./Gravacoes.jsx"));
const vazio = { revisao:0, trabalhos:[] };
const mensagem = e => e instanceof TypeError ? tr("Lost connection to the studio. Check the queue before retrying.") : e.message;

export default function CentralGravacao() {
  const [estado,definir]=useState(vazio), [janela,mostrar]=useState(null);
  const [rede,conexao]=useState(""), [mensagens,avisar]=useState([]);
  const [envio,etiqueta]=useState(""), [destaque,destacar]=useState("");
  const [dispensado,dispensar]=useState(false);
  const trava=useRef(null), recepcao=useRef(0);
  const [local,habilitar]=useState(false);
  const emCurso=estado.trabalhos.filter(j=>!j.terminou);
  const acompanhar=local && !!(janela || envio || emCurso.length);
  useEffect(()=>{
    let aberta=true;
    function atualizar(inicial=false) {
      const sequencia=recepcao.current;
      pedir(prefixo).then(d=>{
        if (!aberta || sequencia!==recepcao.current) return;
        definir(atual=>d.revisao>=atual.revisao?d:atual);
        if (inicial && d.trabalhos.some(j=>!j.terminou)) destacar(d.trabalhos.find(j=>!j.terminou).trabalhoId);
        conexao("");
        habilitar(true);
      }).catch(e=>{ if(aberta && sequencia===recepcao.current) conexao(mensagem(e)); });
    }
    function exibir({detail}) {
      if (detail.ia && document.querySelector("dialog[open]")) return;
      if (!detail.selecionado) avisar([]);
      mostrar({...detail,chave:++recepcao.current});
      dispensar(false);
      // Recalcula os marcadores de versão anterior mesmo quando não há
      // trabalhos ativos. A resposta antiga nunca desfaz um evento mais novo.
      atualizar();
    }
    window.addEventListener("estudio-gravacao",exibir);
    atualizar(true);
    return ()=>{
      aberta=false;
      window.removeEventListener("estudio-gravacao",exibir);
      trava.current?.controle.abort();
    };
  },[]);
  // Liberar a conexão quando o painel está fechado e a fila vazia. Assim,
  // mesmo com várias abas, o chat e o player têm conexões HTTP disponíveis.
  useEffect(()=>{
    if (!acompanhar) return;
    const fonte=new EventSource(prefixo+"/eventos");
    fonte.onmessage=({data})=>{
      const e=JSON.parse(data);
      conexao("");
      definir(atual=>reduzirFila(atual,e));
      if (e.trabalho?.terminou) {
        destacar(e.trabalho.trabalhoId);
        dispensar(false);
        if (e.trabalho.etapa==="concluido" && avisoAtivo()) tocarAviso();
      }
    };
    fonte.onerror=()=>conexao(tr("Tracking paused. Reconnecting…"));
    return ()=>fonte.close();
  },[acompanhar]);
  async function iniciar(lista,config,retomar) {
    if (trava.current) return;
    const atual={controle:new AbortController()};
    trava.current=atual;
    avisar([]);
    dispensar(false);
    const sinal=atual.controle.signal;
    const atualizar=(texto,j)=>{
      if (j) {
        atual.id=j.trabalhoId;
        destacar(atual.id);
        mostrar(a=>a && ({...a,fila:true,selecionado:atual.id}));
      }
      etiqueta(texto || tr("Preparing files…"));
    };
    try {
      for (const f of lista) {
        atual.id=null;
        try {
          atualizar(tr("Checking ")+f.code+"…");
          if (retomar) {
            const j=await pedir(prefixo+"/"+retomar.trabalhoId+"/retomar",{},sinal);
            atualizar("",j);
            await enviarFontes(j,retomar.pendentes,atualizar,sinal);
          } else {
            await gravarLocal(f,{...config,formatos:config.formatos.length?config.formatos:[f.formato]},atualizar,sinal);
          }
        } catch (e) {
          if (!sinal.aborted && !atual.cancelados?.has(atual.id)) {
            avisar(a=>[...a,f.code+" · "+mensagem(e)]);
            dispensar(false);
          }
        }
        if (sinal.aborted) break;
      }
      const d=await pedir(prefixo);
      definir(a=>d.revisao>=a.revisao?d:a);
    } catch(e) { conexao(mensagem(e)); }
    finally { trava.current=null; etiqueta(""); }
  }
  async function cancelar(id) {
    const atual=trava.current;
    if (atual?.id===id) (atual.cancelados??=new Set()).add(id);
    try {
      await pedir(prefixo+"/"+id+"/cancelar",{});
    } catch (e) { atual?.cancelados?.delete(id); avisar([mensagem(e)]); }
  }
  const atual=emCurso.find(j=>j.etapa!=="na_fila" && j.etapa!=="esperando_midias") ?? emCurso[0] ??
    estado.trabalhos.find(j=>j.trabalhoId===destaque);
  if (!janela) {
    if (dispensado || (!atual && !envio && !mensagens.length)) return null;
    return <div className="st-grv-aviso" role="status">
      <button className="st-btn" type="button" onClick={()=>abrirGravacao(null,{fila:true,selecionado:atual?.trabalhoId})}>
        <Film size={16}/>{mensagens.length ? tr("Review export") : envio || (atual.etapa==="concluido" ? tr("MP4 ready") :
          etapas[atual.etapa]+(atual.progresso?" · "+atual.progresso+"%":""))}
        {emCurso.length>1 && <span>({emCurso.length})</span>}
      </button>
      <button className="st-btn st-btn-ghost" type="button" aria-label={tr("Dismiss export notification")} onClick={()=>dispensar(true)}><X size={15}/></button>
    </div>;
  }
  return <Suspense fallback={<span role="status" className="st-aviso-carga">Abrindo gravador…</span>}>
    <Painel key={janela.chave} {...{estado,janela,mostrar,iniciar,cancelar,envio}}
      mensagens={[rede,estado.aviso,...mensagens].filter(Boolean)}
      retomar={j=>iniciar([j],{},j)} fechar={()=>{ mostrar(null); if (!emCurso.length && !envio) dispensar(true); }}/>
  </Suspense>;
}
