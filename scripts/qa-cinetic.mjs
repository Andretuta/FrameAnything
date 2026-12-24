// Só por solicitação explícita. Usa a GPU e dados descartáveis do teste de interface.
import test from "node:test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

process.env.ESTUDIO_QA_EDICAO = "gravacao";
await import("./qa-interface.mjs");

test("Cinetic · volume do efeito isolado, do pulso e do silêncio digital", {timeout:60000}, async t=>{
  await promisify(execFile)(process.env.PYTHON || "python",
    ["-B","-I","-X","utf8","scripts/qa-som-cinetic.py"], {windowsHide:true,signal:t.signal});
});
