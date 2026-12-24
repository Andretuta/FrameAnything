import { tr } from "../../../i18n/locale.js";
import { useEffect, useState } from "react";
import { abrirMontagem, lerProposta, mensagemDeErro } from "../studioApi.js";
import Monitor from "./Monitor.jsx";
import { Conferencia } from "./Video.jsx";
import "../../../estilo/mesa-chat.css";

export default function PreviaRapida({ alvo, metas, propostaId, entrada, rodar = true }) {
  const [ficha, receber] = useState(null);
  const [erro, falhar] = useState("");
  const [tempo, buscar] = useState(0);
  useEffect(()=>{
    let atual=true;
    falhar(""); receber(null); buscar(0);
    async function carregar() {
      const proposta=entrada ?? (propostaId && await lerProposta(propostaId));
      const origem=proposta || alvo;
      const dados=await abrirMontagem(origem.id);
      if(!atual)return;
      if(dados.versao!==origem.versao)falhar(tr("This option changed. Select it again to review the current version."));
      else receber(proposta ? {...dados,plano:proposta.plano} : dados);
    }
    carregar().catch(e=>{if(atual)falhar(mensagemDeErro(e));});
    return ()=>{atual=false;};
  },[alvo?.id,alvo?.versao,propostaId,entrada]);
  if(erro)return <p role="alert">{erro}</p>;
  if(!ficha)return <p role="status">{tr("Opening preview…")}</p>;
  return <div className="st-previa-resposta">
    <Monitor s={{ficha,plano:ficha.plano,tempo}} posicionar={buscar} compacto rodar={rodar}/>
    <Conferencia plano={ficha.plano} metas={metas}/>
  </div>;
}
