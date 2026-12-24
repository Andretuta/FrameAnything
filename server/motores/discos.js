import fs from "node:fs";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { join, parse, resolve } from "node:path";
import { promisify } from "node:util";
import { gravarJson, lerJson, pastaReal } from "./arquivos.js";
import { Falha, uuid } from "./plano.js";

const livre = pasta => {
  const {bavail,bsize}=fs.statfsSync(pasta);
  return Math.max(0, Math.floor(bavail*bsize/1e6));
};
const recusar = ()=>new Falha(400,"Disco indisponível. Reabra a gravação e escolha outro disco.");

async function fixosWindows() {
  if (process.platform!=="win32") return {};
  // Sem listar arquivos, acessar rede, abrir seletor externo ou receber
  // caminhos da interface. Apenas letras de unidades fixas prontas para uso.
  const exe=join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe");
  const {stdout}=await promisify(execFile)(exe,["-NoLogo","-NoProfile","-NonInteractive","-Command",
    "foreach ($d in [System.IO.DriveInfo]::GetDrives()) { if ($d.DriveType -eq 'Fixed' -and $d.IsReady) { $d.Name[0] } }"],
    {windowsHide:true,timeout:8000,maxBuffer:4096});
  return Object.fromEntries(stdout.split(/\s+/).filter(s=>/^[A-Z]$/.test(s)).map(s=>[s,s+":\\"]));
}

export function criarDiscos(base,raizes) {
  const obter=raizes ? async()=>raizes : fixosWindows;
  let elegiveis, consulta, validade=0;
  const locais=new Map([["local",base]]);
  function anteriores(ler) {
    for (const arquivo of fs.readdirSync(base).filter(n=>/^disco-[A-Z]\.json$/.test(n))) {
      try {
        const letra=arquivo[6], {codigo}=lerJson(base,arquivo);
        if (!uuid(codigo)) throw recusar();
        const raiz=raizes ? raizes[letra] : process.platform==="win32" ? letra+":\\" : null;
        if (!raiz) throw recusar();
        const pasta=pastaReal(join(raiz,"AdStudio-Gravacoes-"+codigo));
        if (lerJson(pasta,"origem.json").codigo!==codigo) throw recusar();
        locais.set(letra,pasta);
        ler(pasta);
      } catch { ler(null); }
    }
  }
  async function listar() {
    if (!elegiveis || Date.now()>validade) {
      consulta??=obter().then(raizes=>{
        elegiveis=new Map(Object.entries(raizes).filter(([letra,raiz])=>/^[A-Z]$/.test(letra) &&
          resolve(raiz)!==parse(base).root));
        validade=Date.now()+60000;
      }).catch(()=>{elegiveis=new Map();}).finally(()=>{consulta=null;});
      await consulta;
    }
    const raiz=parse(base).root;
    const lista=[{id:"local",nome:/^[A-Z]:/i.test(raiz)?"Com o estúdio · "+raiz[0]+":":"Com o estúdio",livre:livre(base)}];
    for (const [id,pasta] of elegiveis) {
      try { lista.push({id,nome:"Disco "+id+":",livre:livre(pasta)}); }
      catch { /* A unidade pode ter sido desconectada. */ }
    }
    return lista;
  }
  function escolher(letra="local") {
    if (letra==="local") return base;
    const raiz=elegiveis?.get(letra);
    if (!raiz || !/^[A-Z]$/.test(letra)) throw recusar();
    if (locais.has(letra)) return pastaReal(locais.get(letra));
    const chave="disco-"+letra+".json";
    if (fs.existsSync(join(base,chave))) throw recusar();
    const codigo=randomUUID(), pasta=join(raiz,"AdStudio-Gravacoes-"+codigo);
    try {
      fs.mkdirSync(pasta,{mode:0o700});
      gravarJson(pastaReal(pasta),"origem.json",{codigo});
      gravarJson(pastaReal(base),chave,{codigo});
      locais.set(letra,pasta);
      return pasta;
    } catch { throw new Falha(507,"Não consegui criar a pasta de gravações nesse disco. Escolha outro destino."); }
  }
  return {anteriores,listar,escolher};
}
