import { tr } from "../../i18n/locale.js";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Eye, LayoutGrid, ListOrdered, Plus, Search, Settings, Shield, Star, Zap } from "lucide-react";
import { contaPronta, primeiraIa } from "../../studio/conversaEstado.js";
import { editaCampanha } from "../../studio/provedores.js";
import { ajustarEscolha, chaveModelo, descricaoDaEscolha, escolherModelo, guardarPreferencia, lerPreferencia,
  nomeModelo, opcoesDeEsforco, opcoesDoChat, resultadosDaBusca, rotuloNivel } from "../../studio/modelos.js";
import { lerModelos } from "./studioApi.js";
import MarcaIA from "./MarcaIA.jsx";

export function useModelo(contas, aberto) {
  const [escolha, setEscolha] = useState(() => {
    const e = lerPreferencia("modelo", null);
    return e && typeof e.ia === "string" && typeof e.modelo === "string" && typeof e.esforco === "string" ? e : null;
  });
  // O modo Automático funciona sem abrir todos os catálogos locais.
  // Preservar a consulta ao recolher o painel evita reiniciar as CLIs.
  const [explorou, explorar] = useState(false);
  const [tentativa, repetir] = useState(0);
  const consultas = useMemo(() => new Map(), [contas, tentativa]);
  const [resultado, receber] = useState({});
  const listas = resultado.consultas === consultas ? resultado.listas : {};
  const filtro = explorou ? "*" : escolha?.ia;
  useEffect(() => {
    if (!aberto || !contas || !filtro) return;
    let ativo = true;
    for (const { id } of contas.ias) {
      if ((filtro !== "*" && id !== filtro) || !contaPronta(contas, id)) continue;
      if (!consultas.has(id)) {
        consultas.set(id, lerModelos(id).then(r => Array.isArray(r.modelos) ? r.modelos : []).catch(() => []));
      }
      consultas.get(id).then(modelos => {
        if (!ativo) return;
        receber(atual => {
          const antes = atual.consultas === consultas ? atual.listas : {};
          return antes[id] === modelos ? atual : { consultas, listas: { ...antes, [id]: modelos } };
        });
      });
    }
    return () => { ativo = false; };
  }, [contas, aberto, consultas, filtro]);
  const conta = escolha ? contaPronta(contas, escolha.ia) : primeiraIa(contas);
  const modelo = conta && escolha && listas[escolha.ia]?.find(m => m.id === escolha.modelo);
  const carregando = !!(conta && escolha?.modelo && !listas[escolha.ia]);
  const invalida = !!(escolha?.modelo && !carregando && (!modelo ||
    (escolha.esforco && !modelo.esforcos.includes(escolha.esforco)) ||
    (escolha.velocidade && !modelo.rapido)));
  function escolher(proxima) {
    setEscolha(proxima);
    guardarPreferencia("modelo", proxima);
  }
  return { conta, escolha, listas, modelo, escolher, carregando, invalida, abrir: () => explorar(true), recarregar: () => repetir(n => n + 1),
    disponivel: !!conta && !invalida && !carregando && !contas?.login };
}

// A janela acompanha o campo de mensagem. Com 560 px ou mais ela abre em três colunas
// (marcas, modelos, esforço); abaixo disso o esforço fica embaixo da lista.
function useJanela(bloqueado) {
  const painel = useRef(null);
  const botao = useRef(null);
  function fechar() {
    painel.current?.hidePopover();
    botao.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    const p = painel.current;
    const posicionar = () => {
      if (!p.matches(":popover-open")) return;
      const ancora = botao.current.closest(".st-conv-form").getBoundingClientRect();
      const largura = Math.min(innerWidth - 16, 640);
      // No telefone, o teclado pode reduzir apenas a área visível. Reserve a altura dela para o menu.
      const visivel = window.visualViewport;
      const altura = Math.min(innerHeight, visivel?.height ?? innerHeight);
      const teclado = Math.max(0, innerHeight - altura - (visivel?.offsetTop ?? 0));
      const fundo = largura < 560 ? teclado + 8 : Math.max(8, Math.min(innerHeight - 195, innerHeight - ancora.top + 8));
      p.dataset.layout = largura >= 560 ? "lado" : "pilha";
      p.style.width = largura + "px";
      p.style.left = Math.max(8, Math.min(innerWidth - largura - 8, botao.current.getBoundingClientRect().left)) + "px";
      p.style.bottom = fundo + "px";
      p.style.maxHeight = Math.max(100, Math.min(altura - 16, innerHeight - fundo - 8)) + "px";
    };
    const abrir = () => {
      if (!p.matches(":popover-open")) return;
      posicionar();
      p.querySelector("[data-inicial]")?.focus({ preventScroll: true });
    };
    p.addEventListener("toggle", abrir);
    window.addEventListener("resize", posicionar);
    window.visualViewport?.addEventListener("resize", posicionar);
    return () => {
      p.removeEventListener("toggle", abrir);
      window.removeEventListener("resize", posicionar);
      window.visualViewport?.removeEventListener("resize", posicionar);
    };
  }, []);
  useEffect(() => {
    if (bloqueado && painel.current?.matches(":popover-open")) painel.current.hidePopover();
  }, [bloqueado]);
  return { painel, botao, fechar };
}

// Coluna da direita: tudo o que a escolha leva além do modelo. Nada aqui fecha o seletor.
function Ajustes({ escolha, modelo, conta, ajustar }) {
  const titulo = useId();
  if (!modelo) return <p className="st-ajustes-vazio">{tr("Select a model to adjust its reasoning. Automatic mode uses the account default.")}</p>;
  const niveis = opcoesDeEsforco(modelo);
  const leitura = escolha.permissao === "leitura";
  return <>
    <header className="st-ajustes-modelo">
      <MarcaIA conta={conta} size={19} /><strong>{nomeModelo(conta.tipo, modelo.nome)}</strong>
      {modelo.revisaoVisual === true && <span className="st-selo-visual" data-revisao-visual="true"><Eye size={12} />{tr("Visual review")}</span>}
    </header>
    {niveis.length > 0 ? <div className="st-ajustes-grupo">
      <h3 id={titulo}>{tr("Reasoning")}</h3>
      <div className="st-niveis" role="radiogroup" aria-labelledby={titulo}>
        {niveis.map(n => <label key={n.valor || "padrao"} className="st-nivel">
          <input type="radio" name="st-esforco" value={n.valor} checked={(escolha.esforco || "") === n.valor}
            aria-label={n.detalhe ? n.rotulo + " · " + n.detalhe : n.rotulo} onChange={() => ajustar("esforco", n.valor)} />
          <span>{n.rotulo}{n.detalhe && <small>{n.detalhe}</small>}</span>
          <Check size={15} />
        </label>)}
      </div>
    </div> : <p className="st-ajustes-vazio">{tr("This model has no reasoning levels. The account default applies.")}</p>}
    {modelo.rapido && <label className="st-conta-check st-ajustes-rapido">
      <input type="checkbox" checked={escolha.velocidade === "fast"} onChange={e => ajustar("velocidade", e.target.checked ? "fast" : undefined)} />
      <span>{tr("Fast mode")}<small>{tr("Uses more of your subscription quota.")}</small></span>
    </label>}
    {editaCampanha(conta.tipo) && <div className="st-ajustes-grupo st-resposta-permissao">
      <span>{tr("Studio permissions")}</span>
      <div className="st-segmented" role="group" aria-label={tr("Studio permissions")}>
        <button type="button" aria-pressed={!leitura} onClick={() => ajustar("permissao", undefined)}>{tr("Edit campaign")}</button>
        <button type="button" aria-pressed={leitura} onClick={() => ajustar("permissao", "leitura")}>{tr("Read only")}</button>
      </div>
      <small>{leitura ? tr("The assistant can review data and suggest changes.") :
        tr("The assistant can change scripts and settings. Deleting a variation requires your approval.")}</small>
    </div>}
  </>;
}

export default function SeletorModelo({ contas, controle, bloqueado, abrirIas, adicionar }) {
  const { escolha, listas, modelo, escolher, conta } = controle;
  const { painel, botao, fechar } = useJanela(bloqueado);
  const campo = useRef(null);
  const [busca, setBusca] = useState("");
  const [grupo, setGrupo] = useState("todos");
  const [indice, destacar] = useState(0);
  const [favoritos, fixar] = useState(() => {
    const salvos = lerPreferencia("favoritos", []);
    return Array.isArray(salvos) ? salvos.filter(x => typeof x === "string") : [];
  });
  const conectadas = contas.ias.filter(c => contaPronta(contas, c.id));
  const automaticas = contas.config.ordem.map(id => contaPronta(contas, id)).filter(Boolean);
  const opcoes = opcoesDoChat(contas, listas);
  const resultados = resultadosDaBusca(opcoes, favoritos, grupo, busca);
  const noFiltro = conectadas.filter(c => grupo === "todos" || grupo === "favoritos" || grupo === c.id);
  const carregando = noFiltro.some(c => !listas[c.id]);
  const semCatalogo = noFiltro.filter(c => listas[c.id]?.length === 0);
  const nome = modelo ? nomeModelo(conta.tipo, modelo.nome) :
    escolha && conta ? (escolha.modelo || conta.nome) : !escolha && conta ? tr("Automatic") : tr("Choose model");
  const extras = descricaoDaEscolha(escolha);
  const resumo = [nome, ...extras].join(" · ");
  const marcas = [["todos", tr("All accounts"), <LayoutGrid size={18} />], ["favoritos", tr("Favorites"), <Star size={18} />],
    ...conectadas.map(c => [c.id, c.nome, <MarcaIA conta={c} size={20} />])];
  function favoritar(item) {
    const k = chaveModelo(item);
    const nova = favoritos.includes(k) ? favoritos.filter(x => x !== k) : [...favoritos, k];
    fixar(nova);
    guardarPreferencia("favoritos", nova);
    if (grupo === "favoritos") filtrar(grupo);
  }
  // O seletor continua aberto: modelo, esforço, velocidade e permissão se combinam e a pessoa conclui em Concluir.
  function selecionar(item) { escolher(item ? escolherModelo(escolha, item) : null); }
  function ajustar(campoDaEscolha, valor) {
    const proxima = ajustarEscolha(escolha, modelo, campoDaEscolha, valor);
    if (proxima !== escolha) escolher(proxima);
  }
  // As marcas são botões de opção: as setas trocam o filtro e o foco fica nelas.
  function filtrar(valor, focar = true) {
    setGrupo(valor);
    destacar(0);
    if (focar) campo.current.focus({ preventScroll: true });
  }
  function navegar(e) {
    if (e.key === "Escape") { e.stopPropagation(); return; }
    if ((e.ctrlKey || e.metaKey) && /^[1-9]$/.test(e.key)) {
      e.preventDefault();
      const item = resultados[Number(e.key) - 1];
      if (item) selecionar(item);
    } else if (e.target.closest("[role=gridcell]") && e.key.startsWith("Arrow")) {
      e.preventDefault();
      const botoes = [...painel.current.querySelectorAll("[role=gridcell] button")];
      const i = botoes.indexOf(e.target);
      const coluna = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? 0 : i % 2;
      const linha = Math.floor(i / 2) + (e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0);
      botoes[(linha * 2 + coluna + botoes.length) % botoes.length]?.focus();
    } else if (e.target === campo.current) {
      if (e.key === "Enter") {
        e.preventDefault();
        if (!e.nativeEvent.isComposing && resultados[indice]) selecionar(resultados[indice]);
      }
      if (["ArrowDown", "ArrowUp"].includes(e.key) && resultados.length) {
        e.preventDefault();
        const prox = (indice + (e.key === "ArrowDown" ? 1 : -1) + resultados.length) % resultados.length;
        destacar(prox);
        painel.current.querySelectorAll("[role=row]")[prox]?.scrollIntoView({ block: "nearest" });
      }
    }
  }
  return <>
    <button ref={botao} type="button" className="st-modelo-gatilho" popoverTarget="st-lista-modelos"
      aria-label={tr("Choose model, current ") + resumo} disabled={bloqueado} title={resumo}>
      {escolha && conta ? <MarcaIA conta={conta} size={16} /> : <ListOrdered size={16} />}
      <span className="st-gatilho-nome">{nome}</span>
      <span className="st-gatilho-extras" aria-hidden="true">
        {escolha?.esforco && <span className="st-gatilho-esforco"> · {rotuloNivel(escolha.esforco)}</span>}
        {escolha?.velocidade === "fast" && <Zap size={13} />}
        {escolha?.permissao === "leitura" && <Shield size={13} />}
      </span>
      <ChevronDown size={14} />
    </button>
    <div popover="auto" ref={painel} id="st-lista-modelos" className="st-popover st-modelos" data-layout="pilha"
      role="dialog" aria-label={tr("Model and reasoning")} onKeyDown={navegar} onBeforeToggle={e => {
        if (e.newState === "open") { controle.abrir(); setBusca(""); setGrupo("todos"); destacar(0); }
      }}>
      <div className="st-seletor-corpo">
        <div className="st-marcas">
          <div className="st-marcas-lista" role="radiogroup" aria-label={tr("Filter by account")}>
            {marcas.map(([id, rotulo, icone]) => <label key={id} className="st-marca" title={rotulo}>
              <input type="radio" name="st-filtro-conta" value={id} checked={grupo === id} aria-label={rotulo}
                onChange={() => filtrar(id, false)} />
              {icone}
            </label>)}
          </div>
          <div className="st-marcas-acoes">
            <button type="button" className="st-btn st-btn-ghost" aria-label={tr("Providers")} title={tr("Providers")}
              onClick={() => { fechar(); abrirIas(); }}><Settings size={16} /></button>
            <button type="button" className="st-btn st-btn-ghost" aria-label={tr("Add account")} title={tr("Add account")}
              onClick={() => { fechar(); adicionar(); }}><Plus size={16} /></button>
          </div>
        </div>
        <div className="st-seletor-modelos">
          <label className="st-modelo-busca"><Search size={15} />
            <input ref={campo} data-inicial aria-label={tr("Search models")} placeholder={tr("Search model or account")} autoComplete="off"
              value={busca} onChange={e => { setBusca(e.target.value); destacar(0); }}
              role="combobox" aria-haspopup="grid" aria-autocomplete="list" aria-expanded="true" aria-controls="st-resultados-ia"
              aria-activedescendant={resultados[indice] ? "st-modelo-" + indice : undefined} />
          </label>
          <div key={grupo + busca} className="st-modelos-rolagem">
            {semCatalogo.length > 0 && <div className="st-modelos-pendentes" role="status">
              <span>{tr("No model list from")} {semCatalogo.map(c => c.nome).join(", ")}.</span>
              <button className="st-btn st-btn-sm" type="button" onClick={() => {
                campo.current.focus({ preventScroll: true });
                destacar(0);
                controle.recarregar();
              }}>{tr("Try again")}</button>
            </div>}
            {grupo === "todos" && !busca && automaticas.length > 0 && escolha?.permissao !== "leitura" &&
              <button type="button" className="st-modelo-auto" aria-pressed={!escolha} onClick={() => selecionar(null)}>
                <ListOrdered size={17} /><span>{tr("Automatic")}<small>{automaticas.map(p => p.nome).join(" → ")}</small></span>
                {!escolha && <Check size={15} />}
              </button>}
            <div id="st-resultados-ia" role="grid" aria-label={tr("Available models")} aria-busy={carregando}>
              {resultados.map((item, i) => {
                const chave = chaveModelo(item);
                const marcado = favoritos.includes(chave);
                const atual = !!escolha && chaveModelo(escolha) === chave;
                return <div role="row" key={chave} className="st-modelo-linha" data-foco={indice === i}
                  onMouseMove={() => destacar(i)} onFocus={() => destacar(i)}>
                  <div id={"st-modelo-" + i} role="gridcell" aria-selected={atual}>
                  <button type="button" className="st-opcao-modelo" aria-pressed={atual} data-revisao-visual={item.revisaoVisual === true || undefined}
                    title={item.conta.nome + " · " + item.nome} onClick={() => selecionar(item)}>
                    <MarcaIA conta={item.conta} size={17} />
                    <span>{item.nome}<small>{item.conta.nome}{!editaCampanha(item.conta.tipo) && tr(" · Text only")}
                      {item.revisaoVisual === true && " · " + tr("Visual review")}</small></span>
                    {atual ? <Check size={15} /> : i < 9 && <kbd>Ctrl+{i + 1}</kbd>}
                  </button>
                  </div>
                  <div role="gridcell">
                  <button type="button" className="st-modelo-favorito" aria-pressed={marcado} onClick={() => favoritar(item)}
                    aria-label={(marcado ? tr("Remove from favorites ") : tr("Favorite ")) + item.nome + tr(" in ") + item.conta.nome}>
                    <Star size={14} fill={marcado ? "currentColor" : "none"} />
                  </button>
                  </div>
                </div>;
              })}
            </div>
            {!resultados.length && (!semCatalogo.length || carregando) && <p className="st-modelos-vazio" role="status">
              {carregando ? tr("Checking installed apps…") : !conectadas.length ? tr("Connect an account to use AI.") :
                busca ? tr("No results for this filter.") : grupo === "favoritos" ? tr("Select the star next to a model to add it here.") :
                  tr("No models available. Check your account connection.")}
            </p>}
          </div>
        </div>
        <section className="st-seletor-ajustes" aria-label={tr("Response settings")}>
          <Ajustes escolha={escolha} modelo={modelo} conta={conta} ajustar={ajustar} />
        </section>
      </div>
      <footer>
        <button type="button" className="st-btn st-btn-sm st-btn-primary" onClick={fechar}>{tr("Done")}</button>
      </footer>
    </div>
  </>;
}
