import { formatarTempo as timecode } from "../studio/montagem.js";
import { locale, studioLabel, tr } from "./locale.js";

// Display helpers stay out of the shared engine. Saving and rendering keep their existing schema.
export const formatarTempo = seconds => locale() === "en" ? timecode(seconds).replace(",", ".") : timecode(seconds);
export const emSegundos = n => (locale() === "en" ? String(n) : String(n).replace(".", ",")) + " s";
export const quantidadeCenas = n => n === 1 ? tr("1 scene") : tr("{0} scenes", n);

// Older chats store server-generated labels in Portuguese. Only match known formats here.
// Never process model replies, free-form answers or titles of the user's project.
const verbs = new Map([
  ["Lendo", "Reading"], ["Editando", "Editing"], ["Excluir", "Delete"],
  ["Conferindo a gravação de", "Checking the export for"], ["Preparando o MP4 de", "Preparing an MP4 for"],
  ["Montando cenas em", "Building scenes in"], ["Ajustando uma cena de", "Adjusting a scene in"],
  ["Ajustando a montagem de", "Adjusting the timeline for"], ["Restaurando o estilo de", "Restoring the style for"],
  ["Corrigindo bloqueios do", "Fixing export issues in"],
]);
const errors = new Map([
  ["Envie camera3d sozinha para ajustar uma cena 3D existente.", "Send camera3d on its own to adjust an existing 3D scene."],
  ["Confira o enquadramento e o percurso da câmera 3D.", "Check the framing and the 3D camera path."],
  ["Confira a cena3d: campos, limites e tempos.", "Check the fields, limits and timing of cena3d."],
  ["Confira a cena3d e a escolha do motor.", "Check the 3D scene and engine choice."],
  ["cena3d só vale com motor raea e um motivo.", "Set motor to raea and include a reason for cena3d."],
  ["Envie cena3d sozinha, sem programa, formas nem edicoes.", "Send cena3d without programa, formas or edicoes."],
  ["Ao escolher o motor, explique o motivo em uma frase curta.", "Give a brief reason for the engine choice."],
  ["Envie motivo só junto com motor.", "Only provide a reason when choosing an engine."],
  ["Confira a escolha do motor.", "Check the engine choice."],
  ["Confira os parâmetros da arte.", "Check the artwork parameters."],
  ["Escolha uma cena de arte sem mídia.", "Choose an artwork scene without media."],
  ["Use apenas arte e respeite o limite de 96 KiB por montagem.", "Use artwork scenes only and stay under 96 KiB per cut."],
  ["Este rascunho não aceita arte programada.", "This draft does not accept programmed artwork."],
  ["Já há uma seleção de skills neste turno. Siga com ela.", "Skills were already selected in this turn. Continue with them."],
  ["Escolha skills diferentes.", "Choose different skills."],
  ["Envie programa ou formas, não os dois.", "Send either programa or formas."],
  ["Envie programa, formas ou edicoes.", "Send programa, formas or edicoes."],
  ["Envie programa, formas, edicoes, cena3d ou só motor e motivo.", "Send programa, formas, edicoes, cena3d or only motor and motivo."],
  ["Esta cena ainda não tem arte programada. Envie programa ou formas antes de editar.", "This scene has no motion artwork yet. Send programa or formas before editing."],
  ["Esta cena ainda não tem arte 2D programada. Envie programa ou formas com o motor.", "This scene has no 2D motion artwork yet. Send programa or formas with the engine."],
  ["A arte atual desta cena é 3D. Envie formas novas, ou cena3d completa com motor raea.", "This scene currently has 3D artwork. Send new shapes, or a full cena3d with motor set to raea."],
  ["Alvo inválido: programar_cena só altera o rascunho com id novo.", "Invalid target: programar_cena only edits the draft with id novo."],
  ["Campo não permitido em programar_cena.", "Field not allowed in programar_cena."],
  ["Formato inválido em programa: envie {v: 1, formas: [...]} sem campos extras.", "Invalid programa format: send {v: 1, formas: [...]} with no extra fields."],
  ["Use programar_cena apenas em montagens só de arte, sem trilha nem mídia.", "Use programar_cena only in artwork-only cuts without audio tracks or media."],
  ["O programa expandido ficou com 0 formas e o mínimo é 1. Mantenha pelo menos uma forma.", "Expanded artwork has 0 shapes. Keep at least 1 shape."],
  ["Não foi possível aplicar a arte desta cena. Confira os parâmetros e tente novamente.", "Could not apply artwork to this scene. Check the parameters and try again."],
  ["O motivo deve ser uma frase curta em texto simples, sem links, caminhos nem código.", "Use a brief plain-text reason without links, paths or code."],
  ["No programa expandido, confira as chaves: a primeira tem t 0 e t só cresce.", "Start the expanded keyframes at t 0 and increase t at every step."],
  ["use t inteiro e crescente nas chaves.", "use increasing integer times for keyframes."],
  ["o intervalo t precisa crescer.", "the end time must follow the start."],
  ["a trajetória usa pontos ou um arco com raio e graus.", "use path points or an arc with a radius and angles."],
  ["aumente o intervalo t ou afaste os pontos da trajetória.", "allow more time or spread the points farther apart."],
  ["use remover sozinho.", "use remover on its own."],
  ["tipo de forma inválido. Use disco, anel, retangulo ou poligono.", "invalid shape type. Use disco, anel, retangulo or poligono."],
  ["cor inválida; use #RRGGBB.", "invalid color; use #RRGGBB."],
  ["campo não permitido na forma.", "field not allowed on shape."],
  ["campo não permitido na chave.", "field not allowed on keyframe."],
  ["chaves deve ser uma lista de 1 a 16 itens.", "keyframes must be a list of 1 to 16 items."],
  ["t precisa ser inteiro de 0 a 1000.", "t must be an integer from 0 to 1000."],
  ["cada forma deve ser um objeto.", "each shape must be an object."],
  ["cada chave deve ser um objeto.", "each keyframe must be an object."],
  ["poligono exige de 3 a 16 pontos.", "poligono requires 3 to 16 points."],
]);
// O teto vem capturado: conversas antigas guardam as mensagens com os limites da época.
const limite = n => Number(n).toLocaleString("en-US");
const counts = new Map([
  ["skills encontradas", "skills found"], ["skill encontrada", "skill found"],
  ["skill selecionada", "skill selected"], ["skills selecionadas", "skills selected"],
  ["referência escolhida", "reference selected"], ["referências escolhidas", "references selected"],
  ["vozes na consulta", "voices found"], ["modelos na consulta", "models found"],
  ["ponto a rever", "item to review"], ["pontos a rever", "items to review"],
]);

export function activityLabel(value) {
  if (locale() !== "en" || !value || typeof value !== "string") return value;
  let m;
  if (errors.has(value)) return errors.get(value);
  if ((m = /^(Edição|Forma) (\d+)(?:, (forma|chave) (\d+))?: (.+)$/.exec(value)))
    return (m[1] === "Forma" ? "Shape " : "Edit ") + m[2] +
      (m[3] ? (m[3] === "forma" ? ", shape " : ", keyframe ") + m[4] : "") + " · " + activityLabel(m[5]);
  if ((m = /^No programa expandido: (.+)$/.exec(value))) return "Expanded artwork · " + activityLabel(m[1]);
  if ((m = /^O programa expandido tem (\d+) bytes e o limite é (\d+) \(excesso de (\d+) bytes; (\d+) formas, (\d+) chaves; maior peso na forma (\d+) com (\d+) bytes e (\d+) chaves\)\.(.*)$/.exec(value)))
    return "Expanded artwork is " + m[1] + " bytes (limit " + limite(m[2]) + "; " + m[3] + " bytes over; " + m[4] + " shapes, " + m[5] +
      " keyframes; heaviest is shape " + m[6] + " with " + m[7] + " bytes and " + m[8] + " keyframes)." +
      (m[9].includes("edicoes") ? " Previous artwork was kept; adjust part of it with edicoes or reduce shapes and keyframes." : " Reduce shapes or keyframes.");
  if ((m = /^O programa expandido tem (\d+) bytes e o limite é (\d+)\./.exec(value)))
    return "Expanded artwork is " + m[1] + " bytes. Use fewer shapes or keyframes to fit in " + limite(m[2]) + " bytes.";
  if ((m = /^A cena 3D tem (\d+) bytes e o limite é (\d+) \(excesso de (\d+) bytes; (\d+) objetos\)\.(.*)$/.exec(value)))
    return "The 3D scene is " + m[1] + " bytes (limit " + limite(m[2]) + "; " + m[3] + " bytes over; " + m[4] + " objects)." +
      (m[5].includes("camera3d") ? " Previous 3D scene was kept; use camera3d or simplify objects." : " Reduce objects or properties.");
  if ((m = /^A montagem expandida soma (\d+) bytes e o limite é (\d+) \((\d+) KiB; excesso de (\d+) bytes; esta cena tem (\d+) bytes\)\.(.*)$/.exec(value)))
    return "The expanded cut totals " + m[1] + " bytes (limit " + limite(m[2]) + " / " + m[3] + " KiB; " + m[4] + " bytes over; this scene is " + m[5] + " bytes)." +
      (m[6].includes("edicoes") ? " Previous artwork was kept; simplify with edicoes or reduce shapes and keyframes." : " Reduce shapes or keyframes.");
  if ((m = /^O programa(?: expandido)? tem (\d+) formas e o limite é (\d+) \(excesso de (\d+)\)\./.exec(value)))
    return "Artwork has " + m[1] + " shapes (limit " + m[2] + "; " + m[3] + " over). Reduce the number of shapes.";
  if ((m = /^O programa precisa de 1 a (\d+) formas; recebeu 0 formas\.$/.exec(value)))
    return "The artwork needs 1 to " + m[1] + " shapes; received 0 shapes.";
  if ((m = /^(formas|edicoes) deve ser uma lista de 1 a (\d+) itens\.$/.exec(value))) return m[1] + " must be a list of 1 to " + m[2] + " items.";
  if ((m = /^repetir\.n precisa ser inteiro de 2 a (\d+)\.$/.exec(value))) return "repetir.n must be an integer from 2 to " + m[1] + ".";
  if ((m = /^indique de 1 a (\d+) índices em formas\.$/.exec(value))) return "provide 1 to " + m[1] + " indices in formas.";
  if ((m = /^recebeu (\d+) chaves e o limite é 16 \(mínimo 1\)\./.exec(value)))
    return "received " + m[1] + " keyframes (limit 16, minimum 1).";
  if ((m = /^use t inteiro e crescente nas chaves \(chave (\d+) tem t (-?\d+) após (-?\d+)\)\.$/.exec(value)))
    return "use increasing integer times for keyframes (keyframe " + m[1] + " has t " + m[2] + " after " + m[3] + ").";
  if ((m = /^a primeira chave precisa ter t 0 \(recebido (-?\d+)\)\.$/.exec(value)))
    return "the first keyframe must have t 0 (received " + m[1] + ").";
  if ((m = /^t \((-?\d+)\) precisa ser maior que a chave anterior \((-?\d+)\)\.$/.exec(value)))
    return "t (" + m[1] + ") must be greater than the previous keyframe (" + m[2] + ").";
  if ((m = /^falta o campo obrigatório (\w+)(?: para (\w+))?\.$/.exec(value)))
    return "missing required field " + m[1] + (m[2] ? " for " + m[2] : "") + ".";
  if ((m = /^campo (\w+) fora do limite \(([^)]+)\)\.$/.exec(value)))
    return "field " + m[1] + " out of range (" + m[2].replace(" a ", " to ") + ").";
  if ((m = /^Cena ([\w()-]+) não encontrada no rascunho\. Cenas (de arte disponíveis|do rascunho): ([\w, -]+)\.$/.exec(value)))
    return "Scene " + m[1] + " was not found in the draft. " +
      (m[2] === "de arte disponíveis" ? "Available artwork scenes: " : "Draft scenes: ") + m[3] + ".";
  if ((m = /^A cena ([\w-]+) não aceita arte programada \(precisa ser cena de arte sem mídia\)\.$/.exec(value)))
    return "Scene " + m[1] + " does not accept programmed artwork (must be an artwork scene without media).";
  if ((m = /^(\w+) não usa (\w+)\.$/.exec(value))) return m[1] + " does not support " + m[2] + ".";
  if ((m = /^o movimento pede (\d+) chaves e o limite é 16\.$/.exec(value))) return "this move needs " + m[1] + " keyframes. The limit is 16.";
  if ((m = /^não existe a forma (\d+); o programa tem (\d+)\.$/.exec(value)))
    return "shape " + m[1] + " is missing. Shape count is " + m[2] + ".";
  if ((m = /^A skill «(.+)» saiu da biblioteca ou mudou\. Peça à pessoa para anexá-la de novo\.$/.exec(value)))
    return "The skill “" + m[1] + "” changed or is missing. Attach it again to continue.";
  if ((m = /^A skill «(.+)» saiu da biblioteca ou mudou depois da leitura\. Leia a ficha de novo\.$/.exec(value)))
    return "The skill “" + m[1] + "” changed or left the library after being read. Read it again.";
  if ((m = /^Leia a ficha «(.+)» com ler_skill, sem arquivo e a partir do início, neste turno, antes de selecioná-la\.$/.exec(value)))
    return "Read “" + m[1] + "” from the start with ler_skill in this turn before selecting it.";
  if ((m = /^O uso de «(.+)» deve ser uma frase de até 160 caracteres, em texto simples, sem links, caminhos, quebras de linha nem trechos da skill\.$/.exec(value)))
    return "The usage note for “" + m[1] + "” must be a plain-text sentence of up to 160 characters without links, paths, line breaks or skill excerpts.";
  if ((m = /^Escolha apenas entre as skills anexadas pela pessoa: ([a-z0-9, -]+)\.$/.exec(value)))
    return "Choose only from the attached skills (" + m[1] + ").";
  if ((m = /^Use só a skill escolhida pela pessoa: ([a-z0-9, -]+)\.$/.exec(value))) return "Use only the selected skills (" + m[1] + ").";
  m = /^([^0-9]+) (AD-\d+|variação)$/.exec(value);
  if (m && verbs.has(m[1])) return verbs.get(m[1]) + " " + (m[2] === "variação" ? "the cut" : m[2]);
  if ((m = /^Confira o campo ([\w.]+) e os limites (?:do pedido|indicados na ferramenta)\.$/.exec(value))) return "Check the " + m[1] + " field and request limits.";
  if ((m = /^Escrevendo (\d+) roteiros?$/.exec(value))) return "Writing " + m[1] + (m[1] === "1" ? " script" : " scripts");
  if ((m = /^Variações consultadas: (\d+)$/.exec(value))) return "Cuts checked: " + m[1];
  if ((m = /^Receitas disponíveis: (\d+)$/.exec(value))) return "Recipes available: " + m[1];
  if ((m = /^Tela aberta em (\/\S*)$/.exec(value))) return "Opened " + m[1];
  if ((m = /^Cena (\S+) · (\d+) formas?(?: · (Cinetic|HyperFrames|RAEA))?$/.exec(value)))
    return "Scene " + m[1] + " · " + m[2] + (m[2] === "1" ? " shape" : " shapes") + (m[3] ? " · " + m[3] : "");
  if ((m = /^Cena (\S+) · (\d+) objetos?( 3D)?(?: · (Cinetic|HyperFrames|RAEA))?$/.exec(value)))
    return "Scene " + m[1] + " · " + m[2] + (m[3] ? " 3D" : "") + (m[2] === "1" ? " object" : " objects") + (m[4] ? " · " + m[4] : "");
  if ((m = /^Cena (\S+) · (?:cena )?3D(?: · (RAEA))?$/.exec(value)))
    return "Scene " + m[1] + " · 3D" + (m[2] ? " · " + m[2] : "");
  if ((m = /^(\d+) cenas? · (.+)$/.exec(value))) {
    const count = /^(\d+) (.+)$/.exec(m[2]);
    const rest = count && counts.has(count[2]) ? count[1] + " " + counts.get(count[2]) : studioLabel(m[2]);
    return quantidadeCenas(+m[1]) + " · " + rest;
  }
  if ((m = /^(\d+) (.+)$/.exec(value)) && counts.has(m[2])) return m[1] + " " + counts.get(m[2]);
  return studioLabel(value);
}
