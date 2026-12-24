import { activityLabel } from "../../i18n/display.js";
import { tr, regional, studioLabel } from "../../i18n/locale.js";
import { ThoughtChain, ThoughtChainStep, ThoughtChainTrigger, ThoughtChainContent, ThoughtChainItem }
  from "@/components/ui/components-ai-thought-chain";
import { movimentosCinetic } from "../../studio/movimentosCinetic.js";
import { identificarMotor, motorArteDaAtividade } from "../../studio/gravacao.js";
import { BookOpen, Cpu } from "lucide-react";
import { caminhoDe } from "../rotas.js";
const leituras = new Set(["ver_estado", "ver_variacao", "listar_opcoes", "buscar_skills", "ler_skill"]);
function agrupar(atividades) {
  const blocos = [];
  for(const a of atividades) {
    const anterior=blocos.at(-1);
    if (a.ok && !a.erro && leituras.has(a.nome) && anterior?.ok && !anterior.erro &&
        anterior.nome===a.nome && anterior.rotulo===a.rotulo) {
      anterior.itens.push(a);
    } else blocos.push({...a,itens:[a]});
  }
  return blocos;
}
// Usar somente o recibo confirmado pelo servidor. A escolha de uma skill, por
// si só, nunca vira uma alegação de efeito aplicado.
function reciboDaEtapa(a) {
  const t = a.tecnica;
  if (a.nome !== "aplicar_skill" || !a.ok || t?.skillId !== "cinetic-studio" || t.operacao !== "efeito" ||
      typeof t.cenaId !== "string" || typeof t.alterou !== "boolean" || typeof t.licenca !== "string") return null;
  const efeito = movimentosCinetic.find(m => m.id && m.id === t.efeito);
  return efeito ? { ...t, efeito:studioLabel(efeito.nome) } : null;
}

function Tecnica({ recibo:t, abrirSkills }) {
  return <div className="st-trilha-tecnica">
    <span>{t.efeito} · {tr("Scene {0}", t.cenaId)}</span>
    <div>
      <button type="button" className="st-btn st-btn-sm" onClick={()=>abrirSkills({id:t.skillId,nome:t.skillId})}>
        <BookOpen size={14} aria-hidden="true"/> Cinetic Studio
      </button>
      <span>{t.licenca}{t.automatica && " · " + tr("Chosen automatically")}</span>
    </div>
  </div>;
}

// Usar somente o recibo confirmado pelo servidor. Escolher referências para
// orientar a criação nunca vira alegação de efeito aplicado.
function referenciasDaEtapa(a, falha) {
  if (a.nome !== "selecionar_skills" || a.ok !== true || falha || typeof a.automatica !== "boolean" ||
      !Array.isArray(a.referencias) || a.referencias.length < 1 || a.referencias.length > 3) return null;
  const vistos = new Set(), itens = [];
  for (const r of a.referencias) {
    if (!r || typeof r !== "object" ||
        typeof r.id !== "string" || !r.id.trim() ||
        typeof r.nome !== "string" || !r.nome.trim() ||
        typeof r.revisao !== "string" || !r.revisao.trim() ||
        typeof r.licenca !== "string" || !r.licenca.trim() ||
        typeof r.uso !== "string" || !r.uso.trim()) return null;
    const id = r.id.trim();
    if (vistos.has(id)) return null;
    vistos.add(id);
    itens.push({ id, nome: r.nome.trim(), licenca: studioLabel(r.licenca.trim()), uso: r.uso.trim() });
  }
  return { itens, automatica: a.automatica };
}

function Referencias({ recibo: { itens, automatica }, abrirSkills }) {
  const resumo = automatica ? tr("Chosen by AI") : tr("From your attachments");
  return <div className="st-trilha-referencias">
    <span>{resumo}</span>
    <ul>
      {itens.map(r => <li key={r.id} className="st-trilha-referencia">
        <div>
          <button type="button" className="st-btn st-btn-sm" title={r.nome + " · " + r.licenca}
            onClick={() => abrirSkills?.({ id: r.id, nome: r.nome })}>
            <BookOpen size={14} aria-hidden="true"/>
            <span>{r.nome}</span>
          </button>
          <span>{r.licenca}</span>
        </div>
        <p>{r.uso}</p>
      </li>)}
    </ul>
  </div>;
}

function MotorArte({ recibo: m, resumo }) {
  return <div className="st-trilha-motor" data-motor={m.motor} data-cena={m.cenaId} aria-label={tr("Engine chosen by AI")}>
    <div className="st-trilha-motor-topo">
      <span className="st-trilha-motor-origem">
        <Cpu size={14} aria-hidden="true"/>
        {tr("Chosen by AI")}
      </span>
      <span className="st-trilha-motor-cena">{tr("Scene {0}", m.cenaId)}</span>
      <span className="st-mono st-trilha-motor-id">{identificarMotor(m)}</span>
    </div>
    <p className="st-trilha-motor-motivo">{m.motivo}</p>
    {resumo && <span className="st-trilha-motor-resumo">{activityLabel(resumo)}</span>}
  </div>;
}

export function TrilhaConversa({ atividades, pedidos, escrevendo, folha = [], desfeito, abrirSkills }) {
  return <ThoughtChain>{agrupar(atividades).map(a => {
    const pedido = pedidos.find(p => p.id === a.id);
    const falha = a.erro || pedido?.resultado?.erro;
    const aguardando = pedido?.estado === "pendente";
    const status = falha || a.ok === false ? "error" : aguardando ? "waiting" :
      a.ok === true ? "done" : escrevendo ? "active" : "pending";
    const perguntas = a.escolha?.perguntas;
    const recibo = reciboDaEtapa(a);
    const referencias = referenciasDaEtapa(a, falha);
    const motorArte = motorArteDaAtividade(a, falha);
    const busca = a.nome === "buscar_skills" && status === "done";
    const hora = a.itens.at(-1).quando;
    const rotulo = busca ? (a.itens.length === 1 ? tr("Skill search complete") : tr("{0} skill searches", a.itens.length))
      : recibo ? (recibo.alterou ? tr("Effect applied") : tr("Already applied"))
      : a.nome === "aplicar_skill" && status === "error" ? tr("Effect not applied")
      : referencias ? (referencias.itens.length === 1 ? tr("Reference selected") : tr("{0} references selected", referencias.itens.length))
      : a.nome === "selecionar_skills" && status === "error" ? tr("References not selected")
      : a.nome === "ler_skill" && status === "done" ? (a.itens.length > 1 ? tr("{0} skill lookups", a.itens.length) : tr("Skill consulted"))
      : a.nome === "programar_cena" && (status === "error" || status === "done") ? tr(status === "done" ? "Art drawn" : "Art not drawn")
      : perguntas ? (perguntas.length === 1 ? tr("Brief · 1 question") : tr("Brief · ") + perguntas.length + tr(" questions")) : activityLabel(a.rotulo);
    const atalhos = !desfeito && a.alvos?.filter(id => !folha.includes(id));
    return <ThoughtChainStep status={status} key={a.id} defaultOpen={a.nome === "aplicar_skill" || a.nome === "selecionar_skills" || a.nome === "programar_cena" || !!falha || aguardando || !!atalhos?.length}>
      <ThoughtChainTrigger>{a.itens.length>1 && !busca && a.nome !== "ler_skill" ? rotulo + " · " + a.itens.length + tr(" lookups") : rotulo}</ThoughtChainTrigger>
      <ThoughtChainContent>
        {recibo ? <Tecnica recibo={recibo} abrirSkills={abrirSkills}/>
          : referencias ? <Referencias recibo={referencias} abrirSkills={abrirSkills}/>
          : motorArte ? <MotorArte recibo={motorArte} resumo={a.resumo}/>
          : a.itens.length>1 ? a.itens.map((item,i)=><ThoughtChainItem key={item.id}>{i+1} · {activityLabel(item.resumo) || tr("Lookup complete")}</ThoughtChainItem>)
          : perguntas && !falha ? perguntas.map(p => <ThoughtChainItem key={p.pergunta}>{p.pergunta}</ThoughtChainItem>)
          : <ThoughtChainItem>{activityLabel(falha) || (pedido ? (aguardando ? tr("Waiting for approval") : tr("Request ") + activityLabel(pedido.estado))
            : a.escolha?.pergunta || activityLabel(a.resumo) || ({active:tr("In progress"),done:tr("Action complete"),error:tr("Action failed"),pending:tr("Interrupted")})[status])}</ThoughtChainItem>}
        {hora && Number.isFinite(Date.parse(hora)) && <time className="st-mono" dateTime={hora}>
          {tr("Finished at {0}", new Date(hora).toLocaleTimeString(regional(), { hour:"2-digit", minute:"2-digit", second:"2-digit" }))}
        </time>}
        {!!atalhos?.length && <div className="st-trilha-alvos">
          {atalhos.map(id => <a key={id} href={"#" + caminhoDe("editor", id)}>{tr("Open")} {id.toUpperCase()}</a>)}
        </div>}
      </ThoughtChainContent>
    </ThoughtChainStep>;
  })}</ThoughtChain>;
}
