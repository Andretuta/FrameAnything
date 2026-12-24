// Os dois kits do Cinetic entram como dados inertes. Nenhum caminho, import,
// comando ou trecho HTML vem de uma solicitação do navegador ou do modelo.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { movimentosCinetic } from "../interface/src/studio/movimentosCinetic.js";

export const revisaoCinetic = "ba59853731b5c1a8053fcdc979120f62921ce040";
// Termos das seções dos guias. A busca pode localizar vários kits para a
// mesma técnica. Nenhum termo seleciona uma referência ou libera uma ação.
const efeitos = movimentosCinetic.flatMap(m => [m.nome, m.guia]).join(" ");
const fontes = [
  ["cinetic-studio", "9f51eeffed56d970c67a07ef3d8e52e8d78e2c90ce59d6aa5efd3f46d0b44572",
    "Dirija um lançamento, uma atualização ou uma demonstração. Ensaie as frases em cena, confira o ritmo, a tipografia e o som.",
    "vídeo 2D vetor SVG motion tipografia cinética legendas efeitos foco ritmo interface " + efeitos],
  ["cinetic", "d482d23990b330fe547c2664989d92bbae6ee9c298bc6812946d72677579fa25",
    "Consulte o kit Cinetic 2 para React e Remotion. Explore a câmera, os componentes, o movimento das letras e os exemplos em código.",
    "vídeo 2D vetor SVG motion tipografia legendas efeitos som interface"],
];
export const nomesCinetic = fontes.map(([nome]) => nome);
const sha = dados => createHash("sha256").update(dados).digest("hex");

let cache;
export function pacoteCinetic() {
  if (cache) return cache;
  const textos = new Map(), itens = [], ausentes = [];
  function registrar(nome, conteudo) {
    const sha256 = sha(conteudo);
    textos.set(sha256, conteudo);
    return { id: "f-" + sha(nome).slice(0, 16), nome, sha256, bytes: Buffer.byteLength(conteudo) };
  }
  for (const [nome, assinatura, descricao, assuntos] of fontes) {
    try {
      const arquivo = readFileSync(new URL("../recursos/cinetic/" + nome + ".json.gz", import.meta.url));
      if (sha(arquivo) !== assinatura) throw new Error("Integridade");
      const grupo = JSON.parse(gunzipSync(arquivo, { maxOutputLength: 8 * 1024 * 1024 }));
      const instrucao = registrar("SKILL.md", grupo["SKILL.md"]);
      const scripts = [], guias = [];
      for (const [caminho, texto] of Object.entries(grupo)) {
        if (caminho === "SKILL.md") continue;
        (/\.(?:[mt]?js|tsx?|py)$/.test(caminho) ? scripts : guias).push(registrar(caminho, texto));
      }
      itens.push({ ...instrucao, id: nome, nome, descricao, assuntos, origem: "Leonxlnx/cinetic",
        github: "Leonxlnx/cinetic", licenca: "MIT", status: "livre", scripts, guias,
        fontes: ["skills/" + nome + "/SKILL.md"] });
    } catch {
      // A ausência de um kit não bloqueia os outros acervos.
      ausentes.push(nome);
    }
  }
  cache = { itens, ausentes, ler: hash => textos.get(hash) ?? null };
  return cache;
}
