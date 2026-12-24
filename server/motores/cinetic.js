import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { Falha } from "./plano.js";
import { navegadorLocal } from "../pacote.js";

const motor = fileURLToPath(new URL("./cinetic/gravar.py", import.meta.url));
const raiz = fileURLToPath(new URL("../../",import.meta.url));
const mensagens = {
  MOTOR_CENA:"O motor da cena não entregou a arte esperada. Verifique a instalação e tente novamente.",
  RAEA:"O RAEA não conseguiu renderizar a cena. Verifique a instalação e o suporte a Vulkan.",
  HYPERFRAMES:"O HyperFrames não conseguiu renderizar a cena. Verifique a instalação e o navegador.",
  ISOLAMENTO:"O estúdio não conseguiu isolar o motor desta cena. Verifique a instalação em Configurações → Motores.",
  PASTA:"Não foi possível criar a pasta de saída. Confira as permissões e o espaço no disco.",
  DEPENDENCIAS:"Confira o Python e os módulos do Cinetic neste PC.",
  INTERFACE:"O compositor está ausente. Reinstale a interface do FrameAnything.",
  FFMPEG:"Não encontrei o FFmpeg e o FFprobe no PC.",
  NVENC:"O codificador NVIDIA não iniciou. Confira a placa e o FFmpeg com NVENC.",
  CHROME:"O Chrome não abriu o compositor isolado. Confira a instalação do Chrome.",
  GPU:"O Cinetic precisa da placa NVIDIA com aceleração gráfica ativa.",
  GRAVACAO:"O Cinetic parou de gravar os quadros. Confira o espaço e a aceleração gráfica.",
  COMPOSICAO:"A cena não abriu no compositor. Confira os vídeos e as imagens na prévia.",
  MIDIA:"Não consegui ler um arquivo da montagem. Importe uma cópia válida e tente outra vez.",
  IMAGEM:"Use uma foto estática de até 48 megapixels.",
  DURACAO:"O arquivo não informa uma duração utilizável. Salve uma cópia com a duração definida.",
  HDR:"Este vídeo é HDR. Use uma cópia em SDR para preservar as cores.",
  VIDEO:"Use um vídeo compatível com o Chrome em MP4 ou WebM.",
  AUDIO:"Não consegui ler o áudio. Confira a trilha e o som dos clipes ou escolha gravar sem som.",
  NIVEL:"O áudio final ficou fora do nível seguro. Revise a trilha ou grave sem som.",
  ACABAMENTO:"Não consegui finalizar o vídeo e o áudio juntos. Confira a trilha ou grave sem som.",
  CONFERENCIA:"A conferência do MP4 falhou. O arquivo não foi liberado.",
  SINCRONIA:"O som e a imagem terminaram em tempos diferentes. Revise a trilha.",
  IMAGEM_FINAL:"A imagem final divergiu da composição. O arquivo não foi liberado.",
  SOM_FINAL:"O áudio não passou na conferência. O arquivo não foi liberado.",
  FONTE:"Não consegui carregar uma fonte local usada no vídeo.",
  TEMPO:"Uma mídia demorou demais para abrir. Confira se a prévia toca até o fim.",
  ESPACO:"Faltou espaço para concluir o vídeo. Libere espaço neste disco e tente novamente.",
  MEMORIA:"A memória disponível não comporta esta duração. Feche outros programas ou reduza o vídeo.",
  REVISAO:"O mapa de cortes mudou ao abrir o compositor. Atualize o estúdio e tente novamente.",
  CANCELADO:"Gravação cancelada.",
  OCR_MODELO:"Faltam os arquivos verificados da proteção de telefones. Confira os componentes do Cinetic.",
  OCR_GPU:"A leitura de telefones não conseguiu usar a placa de vídeo. Confira o motor e o driver.",
  OCR_INCERTO:"Não consegui ler o grupo com segurança. Use uma gravação mais nítida e com o texto na horizontal.",
  OCR_RESIDUAL:"Possível telefone no MP4. Use a opção Todo o texto ou acrescente uma faixa de cobertura.",
  PROTECAO:"Não consegui conferir a cobertura em todos os quadros. O vídeo não foi liberado.",
};
const etapas = new Set(["esperando_placa","preparando","protegendo","montando","mixando","gravando","acabamento","conferindo","revisando"]);
export function ambiente(pasta, leituraSequencial) {
  // O navegador e o driver gerenciam o próprio TEMP. Não lhes dê como
  // diretório temporário a raiz que contém as mídias e a entrega.
  const temporarios=mkdtempSync(join(pasta,"exec-"));
  // A primeira preparação da placa pode durar minutos. Limpadores do Windows
  // removem diretórios vazios inclusive durante o uso do programa.
  writeFileSync(join(temporarios,".em-uso"),"AdStudio",{flag:"wx"});
  const filtro = /^(path|pathext|systemroot|comspec|windir|localappdata|appdata|userprofile|home|programfiles(\(x86\))?|programw6432|systemdrive|number_of_processors|processor_architecture|lang|lc_all)$/i;
  const env={ ...Object.fromEntries(Object.entries(process.env).filter(([k])=>filtro.test(k))),
    TEMP:temporarios, TMP:temporarios, TMPDIR:temporarios };
  // Em perfis temporários incompletos a preparação do DirectML pode travar
  // por vários minutos. Recrie apenas a estrutura mínima no trabalho isolado.
  // LOCALAPPDATA continua apontando para a trava compartilhada da placa.
  if (process.platform==="win32" && (!env.USERPROFILE || !existsSync(join(env.USERPROFILE,"AppData","Local")))) {
    env.USERPROFILE=join(temporarios,"perfil");
    mkdirSync(join(env.USERPROFILE,"AppData","Local"),{recursive:true});
  }
  const navegador=navegadorLocal();
  if (navegador) env.ESTUDIO_NAVEGADOR=navegador;
  // Controle negativo para o mesmo ensaio de grupos, sem mover a DLL instalada.
  if (process.env.ESTUDIO_QA_EDICAO === "grupos" && process.env.ESTUDIO_QA_NUMPY === "1" &&
      process.env.ESTUDIO_EMPACOTADO !== "1") env.ESTUDIO_QA_NUMPY="1";
  // A seleção vem do iniciador local, nunca do corpo da gravação ou da IA.
  const ensaio = process.env.ESTUDIO_QA_EDICAO === "grupos" && process.env.ESTUDIO_QA_LEITURA === "1";
  if ((leituraSequencial === true || ensaio) && process.env.ESTUDIO_EMPACOTADO !== "1")
    env.ESTUDIO_LEITURA_GPU="1";
  if (process.platform==="linux") {
    for (const k of ["DISPLAY","WAYLAND_DISPLAY","XAUTHORITY","XDG_RUNTIME_DIR"])
      if(process.env[k]) env[k]=process.env[k];
    if (process.env.ESTUDIO_EMPACOTADO==="1") {
      env.LD_LIBRARY_PATH=[join(raiz,"runtime/cuda"),join(raiz,"runtime/python/lib")].join(":");
    }
  }
  return env;
}

export function pythonLocal() {
  const win = process.platform==="win32";
  return process.env.ESTUDIO_EMPACOTADO==="1"
    ? join(raiz,"runtime/python",win?"python.exe":"bin/python3.13") : (win?"python.exe":"python3");
}

// O comando é invariável. Cenas, rótulos e nomes de mídia não viram argumentos.
function processo(pasta, corpo, sinal, informar, leituraSequencial = false) {
  return new Promise((ok, falhar)=>{
    sinal.throwIfAborted();
    const filho = spawn(pythonLocal(),
      ["-I","-B","-X","utf8","-u",motor], {
        windowsHide:true, cwd:pasta, env:ambiente(pasta, leituraSequencial), stdio:["pipe","pipe","ignore"],
        detached:process.platform!=="win32", // Grupo próprio, para encerrar também os filhos.
      });
    let resposta, codigo, fase, limite, forcar, quadro, pulso, encerrado = false;
    const encerrar = () => {
      if (encerrado || forcar) return;
      try { writeFileSync(join(pasta,".cancelar"),"",{ flag:"wx" }); } catch { /* Mesmo sem espaço, o limite a seguir encerra o processo. */ }
      forcar = setTimeout(()=>{
        if (encerrado || !filho.pid) return;
        if (process.platform==="win32") {
          const matar = spawn(join(process.env.SystemRoot,"System32","taskkill.exe"), ["/PID",String(filho.pid),"/T","/F"],
            { windowsHide:true,stdio:"ignore" });
          matar.on("error",()=>{ if (!encerrado) filho.kill(); });
        } else try { process.kill(-filho.pid,"SIGKILL"); } catch { /* O grupo já saiu. */ }
      }, fase==="esperando_placa" ? 2000 : 25000).unref();
    };
    const renovar = () => {
      clearTimeout(limite);
      limite = setTimeout(()=>{
        codigo = "TEMPO";
        encerrar();
      }, fase === "esperando_placa" ? 6*3600000 : fase === "gravando" || pulso ? 90000 : 15*60000).unref();
    };
    renovar();
    sinal.addEventListener("abort",encerrar,{ once:true });
    filho.stdin.on("error",()=>{}); // EPIPE pode anteceder o evento de saída.
    filho.on("error",()=>{ codigo = "DEPENDENCIAS"; });
    const leitor = createInterface({ input:filho.stdout, crlfDelay:Infinity });
    leitor.on("line", linha=>{
      if (encerrado || codigo || !linha.startsWith("{") || linha.length > 10000) return;
      let e;
      try { e = JSON.parse(linha); } catch { return; }
      fase = e?.etapa;
      pulso = e?.pulso === true; // O motor da cena já entrega quadros: 90 s sem outro é travamento.
      renovar();
      if (fase==="erro") { codigo = e.codigo; quadro=e.quadro; }
      if (fase==="verificado" || fase==="presente") resposta=e;
      if (etapas.has(fase)) {
        try { informar(e); }
        catch { codigo = "ESPACO"; encerrar(); }
      }
    });
    filho.on("close",status=>{
      encerrado=true;
      sinal.removeEventListener("abort",encerrar);
      clearTimeout(forcar);
      clearTimeout(limite);
      if (sinal.aborted) codigo="CANCELADO";
      if (!codigo && status===0 && resposta?.etapa===(corpo.diagnostico ? "presente" : "verificado")) return ok(resposta);
      if (codigo==="OCR_RESIDUAL" && Number.isSafeInteger(quadro) && quadro>=0 && quadro<corpo.plano?.quadros) {
        const cena=corpo.plano.mapa.findLastIndex(c=>c.frame<=quadro)+1;
        const segundo=(quadro/corpo.video.montagem.fps).toFixed(2).replace(".",",");
        return falhar(new Falha(422,"Cena "+cena+" · "+segundo+" s · "+mensagens[codigo]));
      }
      falhar(new Falha(503,Object.hasOwn(mensagens,codigo) ? mensagens[codigo] :
        mensagens[fase==="conferindo"?"CONFERENCIA":"GRAVACAO"]));
    });
    filho.stdin.end(JSON.stringify(corpo)+"\n");
  });
}

export function criarMotor({ dist = join(raiz,"dist"), desenvolvimento = false, leituraSequencial = false }={}) {
  async function compilar(pasta) {
    if (!desenvolvimento) return resolve(dist);
    // Dev também usa o compositor empacotado, com CSS e fontes locais, sem
    // abrir URL do servidor no Chrome nem depender do último build de produção.
    const { build } = await import("vite");
    const destino = join(pasta,"interface");
    await build({ configFile:join(raiz,"interface","vite.config.js"), logLevel:"error",
      build:{ outDir:destino, emptyOutDir:false, rollupOptions:{ input:{ quadro:join(raiz,"interface","quadro.html") } } } });
    return destino;
  }
  return {
    instalado:()=> existsSync(motor) && (desenvolvimento || existsSync(join(dist,"quadro.html"))),
    async executar({ pasta, video, arquivos, formatos, semSom, plano, protecao, sinal, informar, motoresCena, pastaMotores, pastaCenas }) {
      const compilado=await compilar(pasta);
      const e = await processo(pasta,{ dist:compilado,video,plano,protecao,arquivos,formatos,semSom,
        ...(motoresCena && {motoresCena,pastaMotores,pastaCenas}) },sinal,informar,leituraSequencial);
      return e.resultados;
    },
    async quadro({ pasta, video, plano, quadro, formato, sinal, motoresCena, pastaMotores }) {
      const compilado=await compilar(pasta);
      await processo(pasta,{ dist:compilado,video,plano,quadro,arquivos:[],formatos:[formato],
        ...(motoresCena && {motoresCena,pastaMotores}) },sinal,()=>{});
      return readFileSync(join(pasta,"quadro.jpg"));
    },
    async diagnosticar(pasta,sinal) {
      const compilado=await compilar(pasta);
      return processo(pasta,{dist:compilado,diagnostico:true},sinal,()=>{});
    },
  };
}
