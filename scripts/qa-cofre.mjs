// Executar num desktop descartável. O Linux recebe seu próprio Secret Service no CI.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { pastaTemporaria } from "../server/apoioTeste.js";
import { criarCofre } from "../server/midia/cofre.js";

test("cofre nativo · criar, reabrir, trocar e remover duas credenciais fictícias", { timeout: 90000 }, async t => {
  assert.ok(["win32", "linux"].includes(process.platform));
  if (process.platform === "linux") {
    assert.ok(process.env.DBUS_SESSION_BUS_ADDRESS && process.env.FRAMEANYTHING_TEST_KEYRING === "isolated",
      "Use a sessão D-Bus descartável do CI.");
  }
  const pasta = pastaTemporaria(t);
  const servicos = ["elevenlabs", "higgsfield"];
  const cofre = () => criarCofre(pasta);
  try {
    for (const id of servicos) {
      const falso = { exemplo: randomUUID() };
      assert.equal(await cofre().ler(id), null);
      await cofre().salvar(id, falso);
      assert.deepEqual(await cofre().ler(id), falso);
      const diretorio = join(pasta, "credenciais");
      for (const nome of await readdir(diretorio)) {
        assert.ok(!(await readFile(join(diretorio, nome))).includes(falso.exemplo));
      }
      await cofre().salvar(id, { novo: id });
      assert.deepEqual(await cofre().ler(id), { novo: id });
    }
    await cofre().remover(servicos[0]);
    assert.equal(await cofre().ler(servicos[0]), null);
    assert.deepEqual(await cofre().ler(servicos[1]), { novo: servicos[1] });
  } finally {
    for (const id of servicos) await cofre().remover(id);
  }
  assert.deepEqual(await readdir(join(pasta, "credenciais")), []);
});
