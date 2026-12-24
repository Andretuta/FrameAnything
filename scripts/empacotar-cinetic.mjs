// Empacota apenas fontes verificadas. O Git lê o commit, sem executar código do projeto.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

const commit = "ba59853731b5c1a8053fcdc979120f62921ce040";
const diretorio = process.argv[2];
if (!diretorio) throw Error("Informe a cópia do repositório Leonxlnx/cinetic.");
const saida = path.resolve(import.meta.dirname, "../recursos/cinetic");
const git = (args, input) => execFileSync("git", ["-C", diretorio, ...args], {
  input, maxBuffer: 12 * 1024 * 1024, windowsHide: true,
});
const arquivos = git(["ls-tree", "-r", commit, "--", "skills", "docs/studio.md", "LICENSE"]).toString().trim().split("\n")
  .map(linha => {
    const [metadados, nome] = linha.split("\t");
    if (!/^100(644|755) blob /.test(metadados) || !nome || nome.includes("..")) throw Error("Tipo de arquivo inesperado.");
    return { nome, hash: metadados.split(" ")[2] };
  })
  // O kit de marcas, mídias e dependências de terceiros não faz parte da biblioteca.
  .filter(({ nome }) => !nome.includes("/public/") && !/\/(?:\.gitignore|package-lock\.json)$/.test(nome));
const lote = git(["cat-file", "--batch"], arquivos.map(a => a.hash + "\n").join(""));
let pos = 0;
const pacote = { "cinetic-studio": {}, cinetic: {} };
let licenca;
for (const { nome, hash } of arquivos) {
  const fim = lote.indexOf(10, pos);
  const [id, tipo, tamanho] = lote.toString("utf8", pos, fim).split(" ");
  if (id !== hash || tipo !== "blob" || !(+tamanho <= 1024 * 1024)) throw Error("Fonte incompleta.");
  const texto = new TextDecoder("utf-8", { fatal: true }).decode(lote.subarray(fim + 1, fim + 1 + Number(tamanho)));
  pos = fim + 2 + Number(tamanho);
  if (nome === "LICENSE") { licenca = texto; continue; }
  if (nome === "docs/studio.md") { pacote["cinetic-studio"][nome] = texto; continue; }
  const [, skill, ...partes] = nome.split("/");
  if (!Object.hasOwn(pacote, skill) || !/\.(?:py|md|txt|yaml|json|html|tsx?|mjs)$/.test(nome)) throw Error(nome);
  pacote[skill][partes.join("/")] = texto;
}
if (!licenca?.startsWith("MIT License")) throw Error("Confira a licença antes de atualizar.");
fs.mkdirSync(saida, { recursive: true });
fs.writeFileSync(path.join(saida, "LICENSE"), licenca);
for (const [nome, bundle] of Object.entries(pacote)) {
  if (!bundle["SKILL.md"]?.includes("name: " + nome + "\n")) throw Error(nome);
  const dados = gzipSync(JSON.stringify(bundle), { level: 9 });
  fs.writeFileSync(path.join(saida, nome + ".json.gz"), dados);
  console.log(nome, Object.keys(bundle).length, "fontes", dados.length, "bytes", createHash("sha256").update(dados).digest("hex"));
}
