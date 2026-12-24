import test from "node:test";
import assert from "node:assert/strict";
import { criarLeituraDeMaquina,lerPlaca } from "./maquina.js";

test("placa vem da medição válida sem inventar memória ou versão",async()=>{
  assert.deepEqual(lerPlaca(" NVIDIA GeForce RTX 3060, 12288, 8760, 600.13\r\n"),{
    gpu_nome:"NVIDIA GeForce RTX 3060",vram_mb:12288,vram_livre_mb:8760,driver:"600.13",
  });
  for (const s of ["", "GPU, 128, 130, 12","GPU, N/A, N/A, 12","GPU, 32, 12, 1\nGPU, 64, 1, 12"]) {
    assert.deepEqual(lerPlaca(s),{});
  }
  let n=0;
  const ler=criarLeituraDeMaquina(async()=>{n++;throw Error();});
  const r=await Promise.all([ler(),ler()]);
  assert.equal(n,1);
  assert.ok(r[0].ram_gb>0 && r[0].cpu_nucleos>0);
  assert.equal(r[0].gpu_nome,undefined);
});
