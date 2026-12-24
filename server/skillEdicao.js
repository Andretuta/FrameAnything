// Guias distribuídos com o FrameAnything. A lista é fixa e independente das
// pastas de skills do usuário. Os guias são texto, sem operações executáveis.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const fichas = {
  "edit-by-handoff": {
    arquivos: [
      ["SKILL.md", "1f19ce1648dd9e0a05cdda24b13f6138b96627a95e6c4c98daae79c3321e17f2"],
      ["references/brief.md", "423acc7680359e1e845436c0991fc8a3e2352aed9747953173507870b9b5d6b2"],
      ["references/decisoes.md", "0de86fd786ec3d04f506a2886782bb5dd3756c5c5e0c3f7e603ba179fa2f8fc4"],
    ],
    nome: "edit-by-handoff", origem: "FrameAnything", status: "propria", licenca: "Própria",
    descricao: "Planeje o ritmo, os cortes e as pontes sonoras de uma demonstração ou de um filme de lançamento.",
    assuntos: "product launch demo film video ads editing pacing sound bridges match cuts action storytelling",
  },
  "eight-minutes": {
    arquivos: [["SKILL.md", "f7a3313ada9ec397df79ac998b47e8a3f7ee1f740f678e72193259c2b345069c"]],
    nome: "Eight Minutes", origem: "Turner", status: "livre", licenca: "Kit do autor",
    descricao: "Desenhe um curta ilustrado com um herói que brilha num mundo violeta. Traz cores, formas, tempo e movimento.",
    assuntos: "illustrated short character animation flat glow squash stretch storytelling",
  },
};
export const idsGuias = Object.keys(fichas);

export function pacoteGuia(id) {
  const { arquivos, ...dados } = fichas[id];
  const textos = new Map();
  const [ficha, ...guias] = arquivos.map(([nome, sha256]) => {
    const url = new URL("../recursos/skills/" + id + "/" + nome, import.meta.url);
    const texto = readFileSync(url, "utf8").replaceAll("\r\n", "\n");
    if (createHash("sha256").update(texto).digest("hex") !== sha256)
      throw new Error("Falha na integridade do guia " + id + ".");
    textos.set(sha256, texto);
    return { nome, sha256, bytes: Buffer.byteLength(texto), id: "f-" + sha256.slice(0, 16) };
  });
  const item = {
    ...ficha, ...dados, id, fontes: [id + "/SKILL.md"], scripts: [], guias,
  };
  return { item, ler: hash => textos.get(hash) ?? null };
}
