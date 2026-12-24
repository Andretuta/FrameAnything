import { tr } from "../../i18n/locale.js";
import { useRef } from "react";
import { LanguageMenu } from "./Language.jsx";
import Wordmark from "./Wordmark.jsx";
import { abrirGravacao } from "../../studio/gravacao.js";
import { ListVideo } from "lucide-react";
import { LayoutGroup, motion } from "motion/react";
import marca from "../../estilo/marca.svg";
import {
  BookMarked,
  ChevronDown,
  Compass,
  Film,
  Layers,
  Mic,
  PanelRight,
  Settings,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { caminhoDe } from "../rotas.js";
import { navigateTransition } from "./studioApi.js";

const PRIMARY_NAV = () => ([
  { id: "campanhas", label: tr("Campaigns"), Icon: Film },
  { id: "editor", label: "Editor", Icon: SlidersHorizontal },
  { id: "estilos", label: tr("Styles"), Icon: Layers },
  { id: "vozes", label: tr("Voices"), Icon: Mic },
  { id: "oraculo", label: tr("Reference hub"), Icon: Compass },
]);

const SECONDARY_TOOLS = () => ([
  {
    id: "higgsfield",
    label: "Higgsfield MCP",
    desc: tr("Generate a clip with your account or test a description"),
    Icon: Sparkles,
  },
  {
    id: "aprendeu",
    label: tr("Studio rules and memory"),
    desc: tr("Script, visual and audio instructions"),
    Icon: BookMarked,
  },
]);

export default function StudioTopBar({ destino, ir, aberto, alternar, configurando, principal }) {
  const menuRef = useRef(null);
  const activeTool = !configurando && SECONDARY_TOOLS().find(t => t.id === destino);

  const openRoute = nome => {
    let path = caminhoDe(nome);
    if (nome === "editor") {
      try {
        const id = sessionStorage.getItem("estudio.estilos.destino");
        if (/^ad-\d+$/.test(id)) path = caminhoDe("editor", id);
      } catch { /* modo privado */ }
    }
    try {
      menuRef.current?.hidePopover?.();
    } catch {
      // Ignore if popover is already closed.
    }
    navigateTransition(ir, path);
  };

  return (
    <header className="studio-topbar" aria-label={tr("FrameAnything main toolbar")}>
      <div className="studio-brand-wrap">
        <a
          href={`#${caminhoDe("conversa")}`}
          className="studio-brand" aria-label={tr("FrameAnything · Home chat")} aria-current={principal ? "page" : undefined}
          onClick={e => {
            e.preventDefault();
            openRoute("conversa");
          }}
        >
          <img className="studio-brand-mark" width="33" height="32" src={marca} alt="" />
          <Wordmark className="studio-brand-name" />
        </a>
      </div>

      <LayoutGroup id="studio-top-nav">
        <nav className="studio-nav" aria-label={tr("Main studio sections")}>
          {PRIMARY_NAV().map(({ id, label, Icon }) => {
            const active = id === destino;
            return (
              <a
                key={id}
                href={`#${caminhoDe(id)}`}
                className="studio-nav-link"
                aria-current={active ? "page" : undefined}
                data-active={active ? "true" : "false"}
                onClick={e => {
                  e.preventDefault();
                  openRoute(id);
                }}
              >
                {active && (
                  <motion.span
                    layoutId="studio-nav-pill"
                    className="studio-nav-bg"
                    transition={{ type: "spring", stiffness: 520, damping: 38 }}
                  />
                )}
                <span className="studio-nav-inner">
                  <Icon className="ico-p" />
                  <span>{label}</span>
                </span>
              </a>
            );
          })}
        </nav>
      </LayoutGroup>

      <div className="studio-topbar-right">
        <button
          type="button"
          className={`st-btn st-btn-sm ${activeTool ? "st-btn-primary" : ""}`}
          popoverTarget="studio-tools-popover"
          aria-label={activeTool ? activeTool.label + tr(" · studio tools") : tr("Studio · open tools")}
        >
          <span>{activeTool ? activeTool.label : tr("Studio")}</span>
          <ChevronDown className="ico-p" />
        </button>

        <LanguageMenu />
        <a className="st-btn st-btn-sm st-config-atalho" href={`#${caminhoDe("ias")}`} title={tr("Settings")}
          aria-label={tr("Settings")} aria-current={configurando ? "page" : undefined}
          onClick={e => { e.preventDefault(); openRoute("ias"); }}>
          <Settings size={16} />
        </a>
        {!principal && <button type="button" className="st-btn st-btn-sm st-conv-alternar" aria-expanded={aberto}
          aria-controls="st-conversa" aria-label={aberto ? tr("Close AI chat") : tr("Open AI chat")}
          title={aberto ? tr("Close chat") : tr("Open chat")} onClick={alternar}>
          <PanelRight className="ico-p" /><span>{tr("AI")}</span>
        </button>}
        <div ref={menuRef} id="studio-tools-popover" popover="auto" className="st-popover st-studio-menu">
          <div className="st-studio-menu-list" role="group" aria-label={tr("Studio tools")}>
            <button className="st-studio-menu-item st-abrir-gravacoes" type="button"
              onClick={()=>{menuRef.current?.hidePopover();abrirGravacao();}}>
              <ListVideo className="ico-p"/>
              <span><strong>{tr("Exports")}</strong><small>{tr("Cinetic queue and MP4 files")}</small></span>
            </button>
            {SECONDARY_TOOLS().map(({ id, label, desc, Icon }) => {
              const isCurrent = id === destino;
              return (
                <a
                  key={id}
                  href={`#${caminhoDe(id)}`}
                  className="st-studio-menu-item"
                  data-active={isCurrent ? "true" : "false"}
                  aria-current={isCurrent ? "page" : undefined}
                  onClick={e => {
                    e.preventDefault();
                    openRoute(id);
                  }}
                >
                  <Icon className="ico-p" style={{ color: isCurrent ? "var(--st-accent)" : "var(--st-muted)", flexShrink: 0 }} />
                  <span style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
                    <strong style={{ fontSize: 13, color: "var(--st-text)", fontWeight: 600 }}>{label}</strong>
                    <span style={{ fontSize: 11, color: "var(--st-subtle)" }}>{desc}</span>
                  </span>
                </a>
              );
            })}
          </div>
          <div className="st-studio-menu-spec st-mono">
            {tr("9:16 · 4:5 · 16:9 · Audio at −14 LUFS")}
          </div>
        </div>
      </div>
    </header>
  );
}
