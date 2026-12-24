// PANDORA (versão gratuita) - Copyright (C) 2026 Suavi
// SPDX-License-Identifier: LicenseRef-PANDORA-Gratuito
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./components/ui/utilidades.css";
import "./estilo/base-v2.css";
import "./estilo/studio-theme.css";
import "./estilo/contas.css";
import "./estilo/seletor.css";
import "./estilo/conversa.css";
import "./estilo/acabamento.css";
import App from "./App.jsx";
import "./estilo/integracoes.css";
import "./estilo/historico.css";
import "./estilo/materiais.css";
import "./estilo/preferences.css";

createRoot(document.getElementById("raiz")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
