import { execFile } from "node:child_process";
import { availableParallelism, totalmem } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

export function lerPlaca(texto) {
  const m=/^\s*([^,\r\n]{1,96}),\s*(\d{1,7})\s*,\s*(\d{1,7})\s*,\s*([\d.]{1,24})\s*$/.exec(texto);
  if (!m || +m[2]<=0 || +m[3]>+m[2]) return {};
  return {gpu_nome:m[1].trim(),vram_mb:+m[2],vram_livre_mb:+m[3],driver:m[4]};
}

async function placa() {
  const comando=process.platform==="win32" ? join(process.env.SystemRoot,"System32","nvidia-smi.exe") : "/usr/bin/nvidia-smi";
  const {stdout}=await promisify(execFile)(comando,["-i","0","--query-gpu=name,memory.total,memory.free,driver_version",
    "--format=csv,noheader,nounits"],{windowsHide:true,timeout:3500,maxBuffer:4096});
  return lerPlaca(stdout);
}

export function criarLeituraDeMaquina(consultar=placa) {
  let atual, validoAte=0;
  return () => {
    if (!atual || Date.now()>=validoAte) {
      validoAte=Date.now()+30000;
      atual=Promise.resolve().then(consultar).catch(()=>({})).then(dados=>({
        ram_gb:Math.round(totalmem()/1024**3),cpu_nucleos:availableParallelism(), ...dados,
      }));
    }
    return atual;
  };
}
