import { Clapperboard, Layers, MessageCircle } from "lucide-react";
import { tr } from "../../i18n/locale.js";
import { caminhoDe } from "../rotas.js";

export function CriarNoChat({ir}) {
  return <button type="button" className="st-btn st-btn-primary" onClick={()=>ir(caminhoDe("conversa"))}>
    <MessageCircle size={16} aria-hidden="true"/>{tr("Create in chat")}
  </button>;
}

export default function PrimeiroVideo({ir, editor = false}) {
  return <div className="st-page st-primeiro-video">
    <div>
      <Clapperboard size={32} strokeWidth={1.6} aria-hidden="true"/>
      <h1 className="st-title">{editor ? tr("Your editor is ready") : tr("Create your first video")}</h1>
      <p>{editor ? tr("Describe your idea in chat. Once you save a preview, you can edit its scenes here.")
        : tr("Describe your idea in chat or explore styles for inspiration. Your saved videos will appear here.")}</p>
      <div className="st-actions">
        <CriarNoChat ir={ir}/>
        <button type="button" className="st-btn" onClick={()=>ir(caminhoDe("estilos"))}>
          <Layers size={16} aria-hidden="true"/>{tr("Explore styles")}
        </button>
      </div>
    </div>
  </div>;
}
