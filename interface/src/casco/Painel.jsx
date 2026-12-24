// PANDORA (versão gratuita) - Copyright (C) 2026 Suavi
// SPDX-License-Identifier: LicenseRef-PANDORA-Gratuito
import { useLayoutEffect, useRef, useState } from "react";
import { Eye, House, Layers, ListTodo, Mic, PanelLeftClose, PanelLeftOpen, Search, SlidersHorizontal, Sparkles, Video, Wrench, Zap } from "lucide-react";
import { estaFora, foraRespondeu } from "../dados.js";
import PainelListas from "./PainelListas.jsx";
import { hrefDe } from "../rota.js";

const CHAVE = "pandora.painel";
const lerJeito = () => { try { return localStorage.getItem(CHAVE) === "inteiro" ? "inteiro" : "compacto"; } catch { return "compacto"; } };

export default function Painel({ fila, rota }) {
  const [jeito, setJeito] = useState(lerJeito);
  const ref = useRef(null);
  const primeira = useRef(true);
  const inteiro = jeito === "inteiro";
  const temMimico = foraRespondeu() && !estaFora("mimico");
  const em = (...ps) => ps.some(x => rota === x || rota.startsWith(x + "/"));
  const item = (...ps) => ({ className: em(...ps) ? "menu-item ativo" : "menu-item", "aria-current": em(...ps) ? "page" : undefined });

  useLayoutEffect(() => {
    const p = ref.current;
    if (primeira.current && p) p.style.transition = "none";
    document.body.classList.toggle("painel-inteiro", inteiro);
    document.body.classList.toggle("painel-compacto", !inteiro);
    if (primeira.current && p) { void p.offsetHeight; p.style.transition = ""; }
    primeira.current = false;
  }, [inteiro]);

  const trocar = () => {
    const novo = inteiro ? "compacto" : "inteiro";
    setJeito(novo);
    try { localStorage.setItem(CHAVE, novo); } catch { /* sem localStorage */ }
  };

  const f = fila.dados;
  const nFila = f ? (f.projetos || []).filter(p => p.estado === "rodando").length + (f.tarefas || []).length + (f.mimico || []).length : 0;

  return (
    <aside className="painel" aria-label="Navegação da bancada" ref={ref}>
      <a href="#/" className="marca" title="AdStudio Local · Campanhas em Lote" data-fn="barra_marca">
        <span className="marca-p" aria-hidden="true">AD</span>
        <span className="marca-nome">AdStudio Local</span>
      </a>

      <button
        type="button"
        className="bt-painel"
        onClick={trocar}
        aria-expanded={inteiro}
        aria-label={inteiro ? "Recolher o painel" : "Expandir o painel"}
        title={inteiro ? "Recolher a barra" : "Abrir a barra"}
        data-fn="barra_recolher"
      >
        {inteiro ? <PanelLeftClose className="ico" /> : <PanelLeftOpen className="ico" />}
      </button>

      <nav className="menu" aria-label="Bancada de Anúncios">
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--texto-3)", padding: "2px 10px 4px" }}>
          Produção de Ads
        </span>
        <a
          href="#/"
          className={rota === "/" ? "menu-item ativo" : "menu-item"}
          aria-current={rota === "/" ? "page" : undefined}
          title="Campanhas em Lote Andromeda"
        >
          <Video className="ico" />
          Campanhas / Lote
        </a>
        <a
          href="#/ads/editor/ad-02"
          {...item("/ads/editor")}
          title="Editor ao Vivo 9:16 + 4:5 e Inspetor"
        >
          <SlidersHorizontal className="ico" />
          Editor ao Vivo
        </a>
        <a
          href="#/ads/higgsfield"
          {...item("/ads/higgsfield")}
          title="Higgsfield MCP · Nível 5 Cinema IA"
        >
          <Sparkles className="ico" />
          Higgsfield MCP
        </a>
        <a
          href="#/ads/conexoes"
          {...item("/ads/conexoes")}
          title="Motores de IA, 9Router OAuth e GPU Local"
        >
          <Zap className="ico" />
          Conexões 9Router
        </a>
      </nav>

      <nav className="menu" aria-label="Ferramentas Pandora" style={{ paddingTop: 10, borderTop: "1px solid var(--borda)" }}>
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--texto-3)", padding: "2px 10px 4px" }}>
          Estúdio Pandora
        </span>
        <a href={hrefDe("/projetos")} {...item("/projetos")} title="Projetos longos e pastas">
          <House className="ico" />
          Projetos
        </a>
        <a href="#/estilos" {...item("/estilos", "/bibliotecas/motion")} title="Bibliotecas de motion">
          <Layers className="ico" />
          Estilos Motion
        </a>
        <a href={hrefDe("/oraculo")} {...item("/oraculo")} title="Oráculo de canais">
          <Eye className="ico" />
          Oráculo
        </a>
        <a href={hrefDe("/voz")} {...item("/voz")} title="Vozes locais">
          <Mic className="ico" />
          Vozes
        </a>
        <button
          type="button"
          className="menu-item"
          onClick={() => window.dispatchEvent(new Event("pandora:procurar"))}
          title="Procurar (Ctrl K)"
        >
          <Search className="ico" />
          Procurar
        </button>
      </nav>

      {inteiro && <PainelListas fila={fila} temMimico={temMimico} />}

      <div className="painel-pe">
        <a href={hrefDe("/fila")} {...item("/fila")} title="Fila de renderização">
          <ListTodo className="ico" />
          Fila{nFila ? <span className="conta">{nFila}</span> : null}
        </a>
        <a href={hrefDe("/ajustes")} {...item("/ajustes")} title="Ajustes do sistema">
          <Wrench className="ico" />
          Ajustes
        </a>
      </div>
    </aside>
  );
}
