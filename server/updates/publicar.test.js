import test from "node:test";
import assert from "node:assert/strict";
import { planejar } from "../../scripts/distribuicao/publicar.mjs";

test("a atualização pequena só vale quando a parte fixa é igual à que já está publicada", () => {
  const publicado = { version: "1.1.1", base: "1.1.0", runtime: "a" };
  assert.deepEqual(planejar({ version: "1.1.2", publicado, runtime: "a" }), { leve: true, base: "1.1.0" });
  assert.deepEqual(planejar({ version: "1.2.0", publicado, runtime: "b" }), { leve: false, base: "1.2.0" });
  assert.deepEqual(planejar({ version: "1.2.0", publicado, runtime: "a", completa: true }), { leve: false, base: "1.2.0" });
  assert.deepEqual(planejar({ version: "1.1.0", publicado: null, runtime: "a" }), { leve: false, base: "1.1.0" });
  for (const version of ["1.1.1", "1.0.9"]) assert.throws(() => planejar({ version, publicado, runtime: "a" }), /1\.1\.1/);
});
