// Um processo por combinação para não compartilhar o estado de módulos entre
// o teste de direção e a integração. Cada teste tem sua própria pasta e navegador.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const arquivo = fileURLToPath(new URL("./qa-interface.mjs", import.meta.url));
for (const perfil of ["primeiro-uso", "direcao", "sem-direcao", "sem-motion", "sem-skills", "integrado", "producao"]) {
  const filho = spawnSync(process.execPath, ["--test", arquivo], {
    stdio: "inherit", windowsHide: true, env: { ...process.env, ESTUDIO_QA_EDICAO: perfil },
  });
  if (filho.error) throw filho.error;
  if (filho.status !== 0) {
    process.exitCode = filho.status ?? 1;
    break;
  }
}
