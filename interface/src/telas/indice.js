import { lazy } from "react";
import { destinos } from "./rotas.js";
import "../estilo/recursos.css";

const contas = lazy(() => import("./estudio/ConexoesIA.jsx"));
const telas = {
  conversa: [null, "st-chat-principal"],
  campanhas: [lazy(() => import("./estudio/CampaignsHome.jsx")), "e-campanhas"],
  editor: [lazy(() => import("./estudio/CampaignEditorPage.jsx")), "e-montagem"],
  estilos: [lazy(() => import("./estudio/MotionEstilosStudio.jsx")), "e-estilos-video"],
  vozes: [lazy(() => import("./estudio/VozesStudio.jsx")), "e-recursos"],
  oraculo: [lazy(() => import("./estudio/OraculoAds.jsx")), "e-recursos"],
  aprendeu: [lazy(() => import("./estudio/AprendeuStudio.jsx")), "e-recursos"],
  higgsfield: [lazy(() => import("./estudio/HiggsfieldStudio.jsx")), "e-recursos"],
  ias: [contas, "st-config-main"], ajustes: [contas, "st-config-main"],
};
export const ROTAS = Object.entries(destinos).flatMap(([nome, padroes]) =>
  padroes.map(padrao => [padrao, ...telas[nome], nome]));
