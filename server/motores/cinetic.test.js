// Processo de gravação travado ou derrubado. O cinetic.js é o do produto. Só o
// gravar.py vira um dublê sem placa, que trava ou cai no ponto pedido.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { aoEncerrar, apiTeste, pastaTemporaria } from "../apoioTeste.js";
import { novaCena } from "../../interface/src/studio/revisao.js";
import { ID_EXEMPLO } from "../../interface/src/studio/exemploCinetic.js";

const DUBLE = `
import json, os, subprocess, sys, time
from pathlib import Path
json.loads(sys.stdin.buffer.readline())
modo = Path(__file__).with_name("modo.txt").read_text()
def ev(**d): print(json.dumps(d), flush=True)
neto = subprocess.Popen([sys.executable, "-I", "-c", "import time; time.sleep(300)"],
                        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
Path(__file__).with_name("pids.json").write_text(json.dumps([os.getpid(), neto.pid]))
Path("final").mkdir()
Path("final/video-9x16.mp4").write_bytes(b"parcial sem conferencia")
ev(etapa="gravando" if modo == "gravando" else "protegendo", formato="9:16", quadro=1, quadros=3)
if modo == "queda":
    ev(etapa="gravando", formato="9:16", quadro=1, quadros=3)
    neto.kill()
    os._exit(3)
time.sleep(300)
`;
const real = import.meta.dirname, relogio = globalThis.setTimeout;
const url = arq => JSON.stringify(pathToFileURL(join(real, arq)).href);
const vivo = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function ate(condicao, motivo) {
  for (let i = 0; i < 1000; i++) {
    if (await condicao()) return;
    await new Promise(ok => relogio(ok, 10));
  }
  assert.fail(motivo);
}

async function motorCom(t, modo) {
  const base = pastaTemporaria(t), motores = join(base, "server", "motores"), py = join(motores, "cinetic");
  fs.mkdirSync(py, { recursive: true });
  fs.copyFileSync(join(real, "cinetic.js"), join(motores, "cinetic.js"));
  fs.writeFileSync(join(base, "package.json"), '{"type":"module"}');
  fs.writeFileSync(join(motores, "plano.js"), "export { Falha } from " + url("plano.js"));
  fs.writeFileSync(join(base, "server", "pacote.js"), "export { navegadorLocal } from " + url("../pacote.js"));
  fs.writeFileSync(join(py, "gravar.py"), DUBLE);
  fs.writeFileSync(join(py, "modo.txt"), modo);
  fs.writeFileSync(join(base, "quadro.html"), "");
  const { criarMotor } = await import(pathToFileURL(join(motores, "cinetic.js")).href);
  return { motor: criarMotor({ dist: base }), pids: () => JSON.parse(fs.readFileSync(join(py, "pids.json"), "utf8")) };
}

for (const [modo, limite] of [["protegendo", 15 * 60000], ["gravando", 90000]]) {
  test("uma gravação parada em " + modo + " é encerrada no limite, com os processos filhos", async t => {
    const { motor, pids } = await motorCom(t, modo), pasta = pastaTemporaria(t);
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const etapas = [];
    const fim = motor.executar({ pasta, video: {}, arquivos: [], formatos: ["9:16"], plano: { mapa: [], quadros: 3 },
      sinal: new AbortController().signal, informar: e => etapas.push(e.etapa) }).then(() => null, e => e);
    await ate(() => etapas.includes(modo), "O dublê não começou");
    const processos = pids();
    aoEncerrar(t, () => processos.filter(vivo).forEach(pid => process.kill(pid, "SIGKILL")));
    const parar = join(pasta, ".cancelar");
    t.mock.timers.tick(limite - 1);
    assert.equal(fs.existsSync(parar), false, "parou antes do limite");
    t.mock.timers.tick(1);
    assert.equal(fs.existsSync(parar), true, "não pediu a parada no limite");
    assert.ok(processos.every(vivo));
    t.mock.timers.tick(25000);
    const erro = await fim;
    assert.match(erro?.message, /demorou demais/);
    await ate(() => !processos.some(vivo), "sobrou processo depois do limite");
  });
}

test("a queda do gravador no meio de um grupo não libera nada e mantém o último vídeo aprovado", async t => {
  const pastaDados = pastaTemporaria(t), jpg = Buffer.from([255, 216, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 217]);
  const { motor, pids } = await motorCom(t, "queda");
  let caiu = false;
  const { api } = await apiTeste(t, { pastaDados, motorCinetic: {
    instalado: () => true, diagnosticar: motor.diagnosticar,
    async executar(op) {
      if (op.protecao) { caiu = true; return motor.executar(op); }
      const final = join(op.pasta, "final"), video = Buffer.from("vídeo aprovado");
      fs.mkdirSync(final);
      fs.writeFileSync(join(final, "edit.json"), JSON.stringify(op.plano.mapa));
      fs.writeFileSync(join(final, "video-9x16.mp4"), video);
      fs.writeFileSync(join(final, "capa-9x16.jpg"), jpg);
      return [{ formato: "9:16", largura: 1080, altura: 1920, fps: 30, quadros: op.plano.quadros, amostras: 3,
        segundos: op.plano.quadros / 30, som: false, pico: null, lufs: null, erroMaximo: 0, bytes: video.length }];
    },
  } });
  const ler = async (...a) => { const r = await api(...a); assert.ok(r.ok, a[0] + " · " + r.status); return r.json(); };
  const gravar = async id => ler("gravacoes", { id, revisaoEdicao: (await ler("gravacoes/ficha/" + id)).revisaoEdicao,
    pedidoId: randomUUID(), formatos: ["9:16"] });
  const terminar = async j => {
    let d;
    await ate(async () => (d = await ler("gravacoes/" + j.trabalhoId)).terminou, "A gravação não terminou");
    return d;
  };
  const bom = await terminar(await gravar(ID_EXEMPLO));
  assert.equal(bom.etapa, "concluido", bom.erro);

  const arquivo = { id: randomUUID(), tipo: "imagem", nome: "grupo.jpg" };
  const { id, versao, plano } = await ler("chat/montagens/novo");
  const v = await ler("chat/montagens", { aprovar: false,
    edicao: { id, versao, nome: "Grupo", plano: { ...plano, cenas: [novaCena({ fonte: "grupo", arquivo })] } } });
  const j = await gravar(v.id);
  const envio = await api("gravacoes/" + j.trabalhoId + "/midia/" + arquivo.id);
  assert.equal(envio.ok, false, "a mídia crua não pode ser lida de volta");
  const base = envio.url.split("/api/")[0];
  assert.equal((await fetch(base + "/api/studio/gravacoes/" + j.trabalhoId + "/midia/" + arquivo.id, { method: "PUT",
    headers: { "Content-Type": "application/octet-stream", "X-Gravacao": j.token }, body: jpg })).status, 200);
  const d = await terminar(j);
  assert.ok(caiu);
  assert.equal(pids().length, 2, "o gravador nem chegou a começar");
  assert.deepEqual([d.etapa, d.resultados], ["falhou", []]);
  for (const nome of ["video-9x16.mp4", "capa-9x16.jpg", "edit.json"])
    assert.equal((await api("saida/" + j.trabalhoId + "/" + nome)).status, 404);
  assert.deepEqual(fs.readdirSync(join(pastaDados, "gravacoes", j.trabalhoId)), ["estado.json"]);
  assert.equal(await (await api("saida/" + bom.trabalhoId + "/video-9x16.mp4")).text(), "vídeo aprovado");
});
