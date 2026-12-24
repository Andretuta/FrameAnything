import { tr } from "../../i18n/locale.js";
import { FlaskConical } from "lucide-react";

export default function SeloSimulado() {
  return (
    <span className="st-simulado" title={tr("Demo only. Nothing is generated, downloaded or charged.")}>
      <FlaskConical size={14} aria-hidden="true" /> {tr("Simulation")}
    </span>
  );
}
