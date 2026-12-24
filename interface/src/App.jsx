// PANDORA (versão gratuita) - Copyright (C) 2026 Suavi
// SPDX-License-Identifier: LicenseRef-PANDORA-Gratuito
import { tr, endTour, firstVisit, setLocale } from "./i18n/locale.js";
import { useLocale } from "./i18n/useLocale.js";
import WelcomeTour from "./telas/estudio/WelcomeTour.jsx";
import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { MotionConfig, motion } from "motion/react";
import { TriangleAlert } from "lucide-react";
import StudioTopBar from "./telas/estudio/StudioTopBar.jsx";
import CentralGravacao from "./telas/estudio/CentralGravacao.jsx";
import PainelConversa from "./telas/estudio/PainelConversa.jsx";
import { caminhoDe } from "./telas/rotas.js";
import { ROTAS } from "./telas/indice.js";
import { casar, useRota } from "./rota.js";
import { useMovimento } from "./movimento.js";
import Separador from "./telas/estudio/Separador.jsx";

const BibliotecaSkills = lazy(() => import("./telas/estudio/BibliotecaSkills.jsx"));

function TelaErro({ mensagem, ir }) {
  return (
    <div className="st-page">
      <div className="st-panel-box" role="alert" style={{ alignItems: "flex-start" }}>
        <strong style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <TriangleAlert className="ico-p" style={{ color: "var(--st-block)" }} />
          {tr("This view couldn’t open")}
        </strong>
        <p style={{ color: "var(--st-muted)", fontSize: 13 }}>{mensagem}</p>
        <button type="button" className="st-btn st-btn-primary" onClick={() => ir(caminhoDe("campanhas"))}>
          {tr("Back to Campaigns")}
        </button>
      </div>
    </div>
  );
}

class Guarda extends Component {
  constructor(props) {
    super(props);
    this.state = { erro: null };
  }
  static getDerivedStateFromError(erro) {
    return { erro };
  }
  render() {
    const e = this.state.erro;
    if (e && this.props.falha) return this.props.falha;
    return e ? <TelaErro mensagem={String((e && e.message) || e)} ir={this.props.ir} /> : this.props.children;
  }
}

function conversaInicial(editando) {
  if (window.matchMedia("(max-width: 1099px)").matches) return false;
  try {
    const escolha = localStorage.getItem("estudio.conversa.aberta");
    if (escolha !== null) return escolha === "true";
  } catch { /* A preferência pode estar indisponível. */ }
  return !editando || window.matchMedia("(min-width: 1367px)").matches;
}

export default function App() {
  const language = useLocale();
  const [tour, showTour] = useState(firstVisit);
  const tourTrigger = useRef(null);
  const { rota, caminho, query, ir, abrindoTela } = useRota();
  const replayTour = () => {
    tourTrigger.current = document.activeElement;
    showTour(true);
  };
  const closeTour = action => {
    endTour();
    showTour(false);
    if (action === "providers") ir(caminhoDe("ias"));
    else requestAnimationFrame(() => {
      const origin = tourTrigger.current;
      tourTrigger.current = null;
      const focus = origin?.isConnected ? origin : document.querySelector(".st-conversa:not([hidden]) form textarea:not(:disabled), .studio-main h1");
      (focus?.tabIndex >= 0 ? focus : document.querySelector(".studio-brand"))?.focus({ preventScroll: true });
    });
  };
  const mov = useMovimento();
  const resolved = useMemo(() => {
    for (const [padrao, T, c, nome] of ROTAS) {
      const params = casar(padrao, caminho);
      if (params) return { Tela: T, params, cerca: c, nome, matched: true };
    }
    const home = ROTAS[0];
    return { Tela: home[1], params: {}, cerca: home[2], nome: home[3], matched: false };
  }, [caminho]);

  const editando = resolved.nome === "editor";
  const [aberto, setAberto] = useState(() => conversaInicial(editando));
  const [chatAjustes, setChatAjustes] = useState(false);
  const [telaDaIA, setTelaDaIA] = useState(null);
  const [estreito, setEstreito] = useState(() => window.matchMedia("(max-width: 1099px)").matches);
  const [revisao, setRevisao] = useState(0);
  const [skills, setSkills] = useState(false);
  const [abrindoSkills, iniciarAbertura] = useTransition();
  const abrirSkills = useCallback(origem => {
    const inicial = typeof origem?.nome === "string" ? origem : {};
    iniciarAbertura(() => setSkills(inicial));
  }, [iniciarAbertura]);
  const [pedidoEstilo, setPedidoEstilo] = useState(null);
  const [pedidoMontagem, setPedidoMontagem] = useState(null);
  const editarNoChat = useCallback(id => {
    setPedidoMontagem({ id });
    ir(caminhoDe("conversa"));
  }, [ir]);
  const mostrarConversa = useCallback(valor => {
    setAberto(valor);
    if (window.matchMedia("(max-width: 1099px)").matches) return;
    try { localStorage.setItem("estudio.conversa.aberta", String(valor)); }
    catch { /* O navegador não permite guardar preferências neste modo. */ }
  }, []);
  const fecharLateral = useCallback(() => mostrarConversa(false), [mostrarConversa]);
  useEffect(() => {
    const estreita = window.matchMedia("(max-width: 1099px)");
    const media = window.matchMedia("(max-width: 1366px)");
    const ajustar = () => {
      setEstreito(estreita.matches);
      setAberto(conversaInicial(editando));
    };
    ajustar();
    estreita.addEventListener("change", ajustar);
    media.addEventListener("change", ajustar);
    return () => {
      estreita.removeEventListener("change", ajustar);
      media.removeEventListener("change", ajustar);
    };
  }, [editando]);
  const pedirEstilo = useCallback((item, alvo) => {
    setPedidoEstilo(item.texto ? { texto: item.texto } : { nome: item.nome, id: item.id, codigo: alvo.code, aplicado: alvo.receitaId === item.id,
      formato: item.formato === "4:5" ? item.formato : null });
    mostrarConversa(true);
  }, [mostrarConversa]);
  const navegarPelaBarra = useCallback(destino => {
    ir(destino);
    if (window.matchMedia("(max-width: 1099px)").matches) {
      setChatAjustes(false);
      if (!destino.startsWith("/configuracoes")) fecharLateral();
    }
  }, [ir, fecharLateral]);
  const atualizar = useCallback(() => setRevisao(n => n + 1), []);

  useEffect(() => {
    if (!resolved.matched && caminho !== "/") {
      try {
        history.replaceState(null, "", "#/");
      } catch {
        // Ignore restricted history state in sandboxed frames.
      }
    }
  }, [resolved.matched, caminho]);

  const { Tela, params, cerca } = resolved;
  const principal = resolved.nome === "conversa";
  const configurando = resolved.nome === "ias" || resolved.nome === "ajustes";
  const anterior = useRef("/");
  useEffect(() => {
    if (!configurando && resolved.matched) {
      anterior.current = rota;
      setChatAjustes(false);
    }
  }, [configurando, rota, resolved.matched]);
  const voltar = useCallback(() => ir(anterior.current), [ir]);
  // Uma navegação da IA vale só para aquela tela. Em telas estreitas, mostre
  // o destino primeiro e volte ao chat quando houver uma decisão pendente.
  const acompanhando = telaDaIA?.caminho === caminho;
  const lateral = !principal && ((acompanhando && (!estreito || telaDaIA.decisao)) ||
    (configurando ? chatAjustes : aberto));
  const navegarPelaIA = (destino, preparo) => {
    setTelaDaIA(principal || lateral || acompanhando || preparo ? { caminho: destino, decisao: false, preparo } : null);
    ir(destino);
  };
  const aoPedirDecisao = useCallback(() => {
    setTelaDaIA(tela => tela && !tela.decisao ? { ...tela, decisao: true } : tela);
  }, []);
  useEffect(() => {
    setTelaDaIA(tela => tela?.caminho === caminho ? tela : null);
  }, [caminho]);
  const ajustarLateral = valor => {
    setTelaDaIA(null);
    if (configurando) setChatAjustes(valor);
    else mostrarConversa(valor);
  };
  const alternar = () => ajustarLateral(!lateral);
  const fechar = () => ajustarLateral(false);
  const abrirChat = () => {
    if (!lateral) alternar();
    requestAnimationFrame(() => document.querySelector(".st-conv-form textarea")?.focus());
  };

  return (
    <MotionConfig reducedMotion={mov.modo === "sempre" ? "never" : mov.modo === "nunca" ? "always" : "user"}>
      <div className="studio-shell e-mesa-chat">
        {tour && <WelcomeTour locale={language} onLocaleChange={setLocale} onEnd={closeTour} />}
        <CentralGravacao/>
        <StudioTopBar destino={resolved.nome} ir={navegarPelaBarra} aberto={lateral}
          principal={principal} configurando={configurando} alternar={alternar} />
        <div className="st-bancada">
        <Suspense fallback={<div className="studio-main st-page" role="status">{configurando ? tr("Opening settings…") : tr("Opening studio…")}</div>}>
          {!principal && <motion.main
            key={resolved.matched ? caminho : "/"}
            className={`studio-main ${cerca}`}
            inert={lateral && estreito}
            initial={mov.parado ? false : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: mov.parado ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <Guarda ir={ir}>
              <Tela revisaoLote={revisao} params={params} query={query} ir={ir} caminho={caminho} voltar={voltar} abrirChat={abrirChat} replayTour={replayTour}
                preparo={acompanhando ? telaDaIA.preparo : undefined}
                movimento={mov} pedirEstilo={pedirEstilo} abrirSkills={abrirSkills} editarNoChat={editarNoChat} />
            </Guarda>
          </motion.main>}
        </Suspense>
        {lateral && !estreito && <Separador nome={tr("Chat width")} chave="estudio.conversa.largura"
          variavel="--st-largura-conversa" painel=".st-conversa" min={300} max={460} direita />}
        {(abrindoSkills || abrindoTela) && <span className="st-aviso-carga" role="status">
          {abrindoSkills ? tr("Opening library…") : tr("Opening workspace…")}
        </span>}
        <PainelConversa abrirSkills={abrirSkills} principal={principal} caminho={caminho} ir={ir} aoMudar={atualizar}
          navegarPelaIA={navegarPelaIA} aoPedirDecisao={aoPedirDecisao}
          aberto={principal || lateral} aoAbrir={abrirChat} aoFechar={fechar} pedidoEstilo={pedidoEstilo}
          pedidoMontagem={pedidoMontagem}>
          {skills && (({ selecionadas, aoAnexar, pesquisa, somenteTexto }) => <Suspense fallback={null}>
            <Guarda falha={
              <div className="st-aviso-carga" role="alert">
                <p>{tr("Couldn’t open the library. Save your draft and reload to try again.")}</p>
                <button className="st-btn" type="button" onClick={() => setSkills(false)}>{tr("Dismiss notice")}</button>
              </div>
            }>
              <BibliotecaSkills inicial={skills} fechar={() => setSkills(false)}
                somenteTexto={somenteTexto} pesquisa={pesquisa} selecionadas={selecionadas} aoAnexar={aoAnexar && (item => {
                  aoAnexar(item);
                  setSkills(false);
                  if (!principal && !lateral) abrirChat();
                })}
                verEstilos={nome => { setSkills(false); ir(caminhoDe("estilos") + "?skill=" + encodeURIComponent(nome)); }}
                usar={texto => {
                  setSkills(false);
                  setPedidoEstilo({ texto });
                  if (!principal && !lateral) abrirChat();
                }} />
            </Guarda>
          </Suspense>)}
        </PainelConversa>
        </div>
      </div>
    </MotionConfig>
  );
}
