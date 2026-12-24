import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Repositório público: pasta de usuário, e-mail pessoal e pasta de disco não voltam.
const usuarios = new Set("a about beltrano ciclano fulano jo joao joão maria pessoa privado public usuario".split(" "));
const emails = new Set(["collletttivo@gmail.com", "canal@gmail.com"]);
const pastas = new Set(["D:/PANDORA", "D:/Musicas", "D:/Videos", "D:/Vídeos", "G:/ensaios"]);
const textos = new Set("js jsx mjs cjs ts tsx py md json cs ps1 cmd bat html css yml yaml txt nsi sh rs vtt svg"
  .split(" ").map(e => "." + e).concat(""));

const usuario = /(?:[A-Za-z]:[\\/]+[Uu]sers|\/Users|\/home)[\\/]+([\p{L}\p{N}_][\p{L}\p{N}._-]*)/gu;
const email = /[\w.+-]+@(?:gmail|hotmail|outlook|live|yahoo|icloud|proton|protonmail|uol|bol|terra)\.(?:com|me|ch)(?:\.br)?\b/gi;
const disco = /(?<![\p{L}\p{N}])([D-Z]):[\\/]+([\p{L}\p{N}]{3}[\p{L}\p{N}_-]*)/gu;

function achados(nome, texto) {
  return texto.split("\n").flatMap((linha, i) => [
    ...[...linha.matchAll(usuario)].filter(m => !usuarios.has(m[1].replace(/\.+$/, "").toLowerCase())),
    ...[...linha.matchAll(email)].filter(m => !emails.has(m[0].toLowerCase())),
    ...(nome.endsWith(".test.js") ? [] : [...linha.matchAll(disco)].filter(m => !pastas.has(m[1] + ":/" + m[2]))),
  ].map(m => nome + ":" + (i + 1) + " " + m[0]));
}

test("nenhum dado pessoal volta ao repositório", t => {
  const raiz = fileURLToPath(new URL("../", import.meta.url));
  let lista;
  try {
    lista = execFileSync("git", ["ls-files", "-z"], { cwd: raiz, encoding: "utf8", maxBuffer: 1 << 26,
      stdio: ["ignore", "pipe", "ignore"] }).split("\0").filter(Boolean);
  } catch { /* Sem Git. */ }
  if (!lista?.length) return t.skip("Sem Git ou fora do repositório.");
  const erros = lista.filter(nome => textos.has(extname(nome).toLowerCase()) && !/(^|\/)package-lock\.json$/.test(nome) &&
    existsSync(join(raiz, nome))).flatMap(nome => achados(nome, readFileSync(join(raiz, nome), "utf8")));
  assert.deepEqual(erros, [], "Dados pessoais encontrados:\n" + erros.join("\n"));
});
