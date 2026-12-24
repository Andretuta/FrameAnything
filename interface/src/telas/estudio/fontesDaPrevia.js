// O CSS declara as fontes locais. O navegador só baixa os pesos em uso na prévia.
import "../../fontes/previa/previa.css";

export function familiaDaPrevia(nome) {
  return '"' + (nome || "Baloo 2") + '", "Plus Jakarta Sans", system-ui, sans-serif';
}
