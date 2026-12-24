import { useLocale } from "../../i18n/useLocale.js";
import { tr } from "../../i18n/locale.js";
import { lazy, memo, Suspense, useCallback, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Clapperboard, MessageSquareText, Play, SlidersHorizontal, X } from "lucide-react";
import { caminhoDe } from "../rotas.js";
import CartazRascunho, { temCartaz } from "./CartazRascunho.jsx";
import CapaLocal from "./CapaLocal.jsx";
import { CartazDesenho } from "./edicao/Desenho.jsx";
import "../../estilo/folha-contato.css";
const PreviaRapida = lazy(()=>import("./edicao/PreviaRapida.jsx"));

const Miniatura = memo(function Miniatura({ quadro, marcada, ocupado, escolher }) {
  useLocale();
  const { id, gancho, nome, capas, ilustracao } = quadro;
  const codigo = id.toUpperCase();
  return <button type="button" className="st-tomada" aria-pressed={marcada} disabled={ocupado}
    title={nome + (gancho ? " — " + gancho : "")} onClick={() => escolher(marcada ? null : quadro)}>
    <span className="st-so-leitor">{tr("Select")} </span>
    <span className="st-tomada-foto" data-tipografica={!quadro.desenho && !capas.length && !temCartaz(ilustracao)}>
      {capas.length ? <span className="st-tomada-midias">
        {capas.map((idLocal, i) => <CapaLocal key={idLocal + i} id={idLocal}/>)}
      </span> : quadro.desenho ? <CartazDesenho {...quadro.desenho}/> : <CartazRascunho cena={ilustracao}/>}
      <span className="st-tomada-codigo st-mono">{codigo}</span>
      {marcada && <span className="st-tomada-check"><Check size={15} strokeWidth={3}/></span>}
      {gancho ? <span className="st-tomada-gancho">{gancho}</span> :
        !quadro.desenho && <span className="st-tomada-sem-capa">{tr("No cover")}</span>}
    </span>
    <span className="st-tomada-nome">{nome}</span>
  </button>;
});

function medir(faixa) {
  const x = faixa.scrollLeft;
  const largura = faixa.children[1]?.offsetLeft - faixa.children[0]?.offsetLeft;
  const inicio = largura > 0 ? Math.round(x / largura) : 0;
  const visiveis = largura > 0 ? Math.max(1, Math.round(faixa.clientWidth / largura)) : 1;
  return { inicio, visiveis, transborda: faixa.scrollWidth > faixa.clientWidth + 1 };
}

// Os botões e o teclado movem só esta faixa, sem deslocar o histórico.
function mover(faixa, indice, focar = false) {
  const item = faixa.children[Math.min(faixa.children.length - 1, Math.max(0, indice))];
  if (!item) return;
  if (focar) item.focus({ preventScroll:true });
  const x = item.offsetLeft - faixa.children[0].offsetLeft;
  if (!focar || x < faixa.scrollLeft || x + item.offsetWidth + 6 > faixa.scrollLeft + faixa.clientWidth)
    faixa.scrollLeft = x;
}

export default memo(function FolhaContato({ mensagemId, ids, quadros, opcao, marcar, navegar, ocupado, caixa, edicao, metas }) {
  useLocale();
  const disponiveis = ids.map(id => quadros[id]).filter(Boolean);
  const total = disponiveis.length;
  const [formato, setFormato] = useState(() => total && disponiveis.every(q => q.formato === "4:5") ? "4:5" : "9:16");
  const faixa = useRef(null);
  const [posicao, setPosicao] = useState({ inicio: 0, visiveis: 3 });
  const atual = opcao && quadros[opcao.id];
  const escolhida = atual && atual.versao === opcao.versao ? atual : null;
  const detalhe = escolhida || (total === 1 ? disponiveis[0] : null);
  const chavePrevia = detalhe && mensagemId + "-" + detalhe.versao;
  const previa = detalhe && edicao.previa===chavePrevia;
  const escolher = useCallback(quadro => marcar(quadro ? { mensagemId, id: quadro.id, versao: quadro.versao } : null),
    [marcar, mensagemId]);
  const { inicio, visiveis, transborda } = posicao;
  useLayoutEffect(() => {
    const el = faixa.current;
    if (!el) return;
    const aoMedir = () => setPosicao(medir(el));
    const tamanho = new ResizeObserver(aoMedir);
    tamanho.observe(el);
    aoMedir();
    return () => tamanho.disconnect();
  }, [total]);
  if (!total) return <p className="st-conv-aviso">{tr("The options in this reply are no longer in the campaign.")}</p>;
  const titulo = total === 1 ? tr("Opening") : tr("Video options");
  const ultima = Math.min(inicio + visiveis, total);
  return <div className="e-folha-contato"><section className="st-folha" aria-label={titulo} data-formato={formato} data-total={total}>
    <div className="st-folha-topo">
      <h3>{titulo}</h3>
      {transborda && <div className="st-folha-paginas">
        <button type="button" aria-label={tr("Previous options")} disabled={!inicio}
          onClick={() => mover(faixa.current, inicio - visiveis)}><ChevronLeft size={17}/></button>
        <span className="st-mono" role="status">{inicio + 1}–{ultima} {tr("of")} {total}</span>
        <button type="button" aria-label={tr("Next options")} disabled={ultima === total}
          onClick={() => mover(faixa.current, inicio + visiveis)}><ChevronRight size={17}/></button>
      </div>}
      <div className="st-folha-proporcao" role="group" aria-label={tr("Preview aspect ratio")}>
        {["9:16", "4:5"].map(f => <button key={f} type="button" aria-pressed={formato === f}
          title={tr("Preview ") + f + tr(" without changing the edit")} onClick={() => setFormato(f)}>{f}</button>)}
      </div>
    </div>
    <div className="st-folha-faixa" ref={faixa} role="group" aria-label={tr("Choose an opening")}
      onScroll={e => setPosicao(medir(e.currentTarget))}
      onKeyDown={e => {
        if (e.altKey || e.metaKey || e.ctrlKey) return;
        const indice = Array.prototype.indexOf.call(faixa.current.children, e.target);
        const ir = { ArrowRight: indice + 1, ArrowLeft: indice - 1, Home: 0, End: total - 1 };
        if (indice < 0 || !Object.hasOwn(ir, e.key)) return;
        e.preventDefault();
        mover(faixa.current, ir[e.key], true);
      }}>
      {disponiveis.map(q => <Miniatura key={q.id} quadro={q} ocupado={ocupado}
        marcada={escolhida?.id === q.id} escolher={escolher} />)}
    </div>
    {detalhe ? <div className="st-folha-escolha">
      <div className="st-folha-detalhe">
        <span className="st-folha-rotulo st-mono">{detalhe.id.toUpperCase()} · {detalhe.nome}</span>
        <strong>{detalhe.gancho || detalhe.nome}</strong>
        {detalhe.apoio && <span>{detalhe.apoio}</span>}
      </div>
      <div className="st-folha-acoes">
        <button className="st-btn" type="button" aria-expanded={!!previa} onClick={()=>edicao.exibir(previa ? null : chavePrevia)}>
          {previa ? <X size={14}/> : <Play size={14}/>}{previa ? tr("Close preview") : tr("Play")}</button>
        <button className="st-btn st-editar-aqui" type="button" disabled={ocupado}
          onClick={()=>edicao.abrir(detalhe.id,metas,detalhe.versao)}><Clapperboard size={15}/>{tr("Edit in chat")}</button>
        <button className="st-btn" type="button" aria-label={tr("Open in editor · ") + detalhe.id.toUpperCase()}
          onClick={() => navegar(caminhoDe("editor", detalhe.id))}><SlidersHorizontal size={15}/>
          <span>{tr("Open in editor")}</span><span className="st-editor-curto">Editor</span>
        </button>
        {!edicao.editando && <button className="st-btn st-btn-ghost" type="button" disabled={ocupado}
          onClick={() => { escolher(detalhe); requestAnimationFrame(() => caixa.current?.focus()); }}>
          <MessageSquareText size={15}/>{escolhida ? tr("Write request") : tr("Select in chat")}</button>}
      </div>
    </div> : <p className="st-folha-hint">{tr("Choose an opening to adjust.")}</p>}
    {total < ids.length && <p className="st-folha-hint">{ids.length - total === 1 ?
      tr("One option left the campaign.") : (ids.length - total) + tr(" options left the campaign.")}</p>}
  </section>
    {previa && <Suspense fallback={<p role="status">Carregando a prévia…</p>}>
      <PreviaRapida key={chavePrevia} alvo={detalhe} metas={metas}/>
    </Suspense>}
  </div>;
});
