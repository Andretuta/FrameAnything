// Cobre a exportação real com a mesma infraestrutura isolada do estúdio.
// Opcional (FA-22): ESTUDIO_QA_MOTOR_GRUPO=hyperframes|raea com ESTUDIO_QA_PASTA_MOTORES
// apontando para a pasta de motores já instalados. Sem as duas, o ensaio padrão não muda.
import { existsSync } from "node:fs";
import { join } from "node:path";

const motor = process.env.ESTUDIO_QA_MOTOR_GRUPO, pasta = process.env.ESTUDIO_QA_PASTA_MOTORES;
if (motor || pasta) {
  if (!["hyperframes", "raea"].includes(motor) || !pasta || !existsSync(join(pasta, motor, "ativa.json")))
    throw new Error("Use ESTUDIO_QA_MOTOR_GRUPO=hyperframes|raea e ESTUDIO_QA_PASTA_MOTORES com esse motor já instalado.");
  if (process.env.ESTUDIO_MEDIR_GRUPO) throw new Error("O ensaio com motor não combina com ESTUDIO_MEDIR_GRUPO.");
}
process.env.ESTUDIO_QA_EDICAO = "grupos";
await import("./qa-interface.mjs");
