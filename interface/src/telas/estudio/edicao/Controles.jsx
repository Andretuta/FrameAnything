import { tr, studioLabel } from "../../../i18n/locale.js";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { X, Paperclip, Music2 } from "lucide-react";
import { aceitarMidia, aceitarSom, aceitarVisual } from "../../../studio/midiaCenas.js";

export function Icone({ titulo, children, ...props }) {
  return <button type="button" className="st-icone-chat" title={titulo} aria-label={titulo} {...props}>{children}</button>;
}

export function Dialogo({ titulo, fechar, children, classe="" }) {
  const ref = useRef(null);
  const id = useId();
  useLayoutEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog className={"st-dialog st-escolher-chat " + classe} aria-labelledby={id} ref={ref}
    onCancel={e=>{ e.preventDefault(); fechar(); }}
    onClick={e=>{
      const rect = e.currentTarget.getBoundingClientRect();
      if (e.target === ref.current && (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)) fechar();
    }}>
    <header className="st-dialog-head"><h2 id={id} className="st-dialog-title">{titulo}</h2>
      <Icone titulo={tr("Close dialog")} onClick={fechar}><X size={17}/></Icone>
    </header>
    {children}
  </dialog>;
}

export function Escolha({ rotulo, valor, aoMudar, itens }) {
  return <label className="st-atributo">{rotulo}
    <select value={valor} onChange={e=>aoMudar(e.target.value)}>
      {Object.entries(itens).map(([id,nome])=><option key={id} value={id}>{studioLabel(nome)}</option>)}
    </select>
  </label>;
}

export function Tempo({ rotulo, valor, aoMudar, min=.5, max=180 }) {
  const [texto, editar] = useState(String(valor));
  const [erro, falhar] = useState(false);
  const aviso = useId();
  useEffect(()=>{editar(String(valor));falhar(false);},[valor]);
  function confirmar(e) {
    const n = +texto.replace(",",".");
    if (!texto.trim() || !Number.isFinite(n) || n<min || n>max || Math.round(n*100)/100 !== n) {
      falhar(true);
      return;
    }
    falhar(false); editar(String(n));
    if (n!==valor) aoMudar(n, e);
  }
  return <label className="st-atributo">{rotulo}
    <span className="st-campo-segundos"><input type="text" inputMode="decimal" aria-label={rotulo+tr(" in seconds")} aria-invalid={erro} aria-describedby={erro ? aviso : undefined}
      value={texto} maxLength={9} onChange={e=>{editar(e.target.value);falhar(false);}}
      onBlur={confirmar} onKeyDown={e=>{
        if(e.key==="Enter"){e.preventDefault();confirmar(e);}
        if(e.key==="Escape"){e.stopPropagation();editar(String(valor));falhar(false);}
      }}/><span aria-hidden="true">s</span></span>
    {erro && <small id={aviso} role="alert">{tr("Enter a value from")} {String(min).replace(".",",")} {tr("to")} {max} {tr("s, up to two decimal places. Still set to")} {valor} s.</small>}
  </label>;
}

export function Controle({ rotulo, valor, aoMudar, min=0, max=100, passo=1, unidade="%", disabled=false, controle }) {
  const limitado = Math.max(min, Math.min(max, valor));
  const leitura = String(+limitado.toFixed(2)).replace(".",",") + unidade;
  return <label className="st-controle-nivel"><span>{rotulo}</span><b aria-hidden="true">{leitura}</b>
    <input type="range" aria-label={rotulo} min={min} max={max} step={passo} value={limitado} aria-valuetext={leitura}
      disabled={disabled} data-controle={controle}
      style={{"--st-nivel": (limitado-min)*100/(max-min)+"%"}} onChange={e=>aoMudar(+e.target.value)}/>
  </label>;
}

export function Arquivo({ nome, arquivo, modo, aoAbrir, remover, desativado=false }) {
  const ref = useRef(null);
  const aceita = modo==="som" ? aceitarSom : modo==="visual" ? aceitarVisual : aceitarMidia;
  return <div className="st-anexo-mesa">
    <input type="file" hidden ref={ref} accept={aceita} multiple={!modo} aria-label={nome}
      onChange={e=>{const arquivos = Array.from(e.target.files);e.target.value=""; if(arquivos.length) aoAbrir(arquivos);}}/>
    <button type="button" className="st-btn st-btn-sm" onClick={()=>ref.current.click()} disabled={desativado}
      title={arquivo ? tr("Change ") + arquivo.nome : nome} aria-label={arquivo ? tr("Change ") + nome.toLowerCase() + " · " + arquivo.nome : nome}>
      {modo==="som" ? <Music2 size={15}/> : <Paperclip size={15}/>}<span>{arquivo?.nome ?? nome}</span>
    </button>
    {arquivo && <Icone titulo={tr("Detach ") + nome.toLowerCase()} onClick={remover}><X size={15}/></Icone>}
  </div>;
}
