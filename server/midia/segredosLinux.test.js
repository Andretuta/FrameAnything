import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { readFileSync, readdirSync } from "node:fs";
import { pastaTemporaria } from "../apoioTeste.js";
import { cofreLinux } from "./segredosLinux.js";

test("o cofre Linux serializa atualizações, lê após reiniciar e só grava o ID do item", async t => {
  const pasta = pastaTemporaria(t);
  const sistema = new Map();
  let falhar = false;
  async function comando(op, id, valor) {
    if (falhar) throw new Error("Sessão bloqueada.");
    if (op === "lookup") return sistema.get(id);
    if (op === "store") sistema.set(id, valor);
    if (op === "clear") sistema.delete(id);
  }
  const a = cofreLinux(pasta, comando);
  assert.equal(await a.ler("elevenlabs"), null);
  await assert.rejects(a.ler("../exemplo"));
  await Promise.all([a.salvar("elevenlabs", "um"), a.salvar("elevenlabs", "dois")]);
  assert.equal(sistema.size, 1);
  assert.equal(readFileSync(join(pasta, "credenciais", "elevenlabs.servico"), "utf8"), [...sistema.keys()][0]);
  const b = cofreLinux(pasta, comando);
  assert.equal(await b.ler("elevenlabs"), "dois");
  falhar = true;
  await assert.rejects(b.salvar("elevenlabs", "três"));
  assert.equal(await b.ler("elevenlabs"), "dois");
  await assert.rejects(cofreLinux(pasta, comando).ler("elevenlabs"));
  falhar = false;
  await b.remover("elevenlabs");
  assert.equal(sistema.size, 0);
  assert.equal(await a.ler("elevenlabs"), null);
  assert.deepEqual(readdirSync(join(pasta, "credenciais")), []);
});
