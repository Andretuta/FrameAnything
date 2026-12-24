import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { dirname, join, resolve } from "node:path";
import { EventEmitter } from "node:events";
import { criarMotor } from "./cinetic.js";
import { preparar, validarFicha, decidirMotores, validarPedido, versaoAtual, arquivosDoGrupo, contemMidiaPrivada, Falha, uuid, formatosValidos, motoresValidos } from "./plano.js";
import { marca, prepararProtecao } from "./privacidade.js";
import { criarDiscos } from "./discos.js";
import { pastaReal, lerJson, gravarJson, apagarTemporarios, manifestar, localizar, receber, exigirEspaco } from "./arquivos.js";

const fim = etapa => ["concluido","cancelado","falhou","interrompido"].includes(etapa);
const agora = () => new Date().toISOString();
const publicavel = e => e instanceof Falha ? e.message : "Não consegui concluir a gravação. Confira o espaço e a pasta de dados.";
const esperaEnvio = 30*60*1000;
function processoVivo(pid) {
  if (!Number.isSafeInteger(pid) || pid<=0) return false;
  try { process.kill(pid,0); return true; } catch (e) { return e.code==="EPERM"; }
}

// Uma fila por estúdio, fora de estudio.json. Desfazer ou trocar o chat não
// reconstrói processos, não muda as mídias em voo e não apaga entregas.
export function criarFila(ads, opcoes={}) {
  const motor=opcoes.motorCinetic ?? criarMotor(opcoes);
  const habilitado=!!opcoes.pastaDados && !opcoes.aberto;
  const trabalhos=new Map(), pedidos=new Map(), fila=[], eventos=new EventEmitter();
  const marcas=new Set();
  let ocr, discos, aceleracao, teste;
  let base, carregada=false, fechada=false, ativo, diagnostico, revisao=0, aviso="", ultimaVerificacao;
  eventos.setMaxListeners(0);

  function salvar(j) {
    gravarJson(pastaReal(j.pasta),"estado.json",{ formato:1, chavePedido:j.chavePedido, pedidoId:j.pedidoId,
      marcas:j.marcas, dados:j.d });
  }
  function limpar(j,tentativas=10) {
    clearTimeout(j.prazo);
    if (j.enviando) return;
    try { apagarTemporarios(j.pasta,j.d.trabalhoId); }
    catch {
      // Se o gravador cai, o Chrome e o FFmpeg ainda seguram as cópias por um instante.
      if (tentativas) j.prazo=setTimeout(()=>limpar(j,tentativas-1),1000).unref();
      else aviso="O estúdio vai tentar remover arquivos temporários novamente ao iniciar.";
    }
    j.entrada=undefined;
    j.token=undefined;
    j.recebidos=undefined;
  }
  function restaurar(id,raiz) {
    const pasta=pastaReal(join(raiz,id));
    const { formato, chavePedido, pedidoId, dados:d, marcas:privadas=[] }=lerJson(pasta,"estado.json");
    if (formato!==1 || d.trabalhoId!==id || !uuid(pedidoId) || !formatosValidos(d.formatos) ||
        !Array.isArray(d.pendentes) || typeof d.criadoEm!=="string" || typeof d.id!=="string") throw Error();
    if (d.motoresCena!==undefined && !motoresValidos(d.motoresCena,true)) throw Error();
    if (!Array.isArray(privadas) || privadas.some(h=>typeof h!=="string" || !/^[a-f0-9]{64}$/.test(h))) throw Error();
    privadas.forEach(h=>marcas.add(h));
    const j={ pasta, d, chavePedido, pedidoId, marcas:privadas };
    const tmp=join(pasta,"trabalho");
    if (fs.existsSync(tmp)) {
      const dono=lerJson(pastaReal(tmp),"dono.json");
      if (dono.id!==id || processoVivo(dono.pid) && dono.pid!==process.pid) throw Error();
    }
    if (fs.existsSync(join(pasta,"entrega"))) {
      const destino=pastaReal(join(pasta,"entrega")), m=lerJson(destino,"manifesto.json");
      if (JSON.stringify(d.motoresCena)!==JSON.stringify(m.motoresCena) || m.trabalhoId!==id || m.revisaoEdicao!==d.revisaoEdicao || !Array.isArray(m.resultados) ||
          m.resultados.length!==d.formatos.length) throw Error();
      Object.assign(d,{etapa:"concluido",progresso:100,resultados:m.resultados,pendentes:[],erro:null});
    } else if (!fim(d.etapa) || d.etapa==="concluido") {
      Object.assign(d,{etapa:"interrompido",pendentes:[],erro:"A gravação foi interrompida. Inicie outra tentativa."});
      salvar(j);
    }
    limpar(j);
    trabalhos.set(id,j);
    pedidos.set(pedidoId,j);
  }
  function iniciar() {
    if (!habilitado || fechada) throw new Falha(503,"A gravação só está disponível no estúdio local com uma pasta de dados.");
    if (carregada) return;
    const raiz=resolve(opcoes.pastaDados);
    fs.mkdirSync(raiz,{recursive:true});
    const caminho=join(fs.realpathSync(raiz),"gravacoes");
    if (!fs.existsSync(caminho)) fs.mkdirSync(caminho,{mode:0o700});
    base=pastaReal(caminho);
    discos=criarDiscos(base,opcoes.discosLocais);
    // Um quadro ou diagnóstico interrompido por queda do estúdio não serve mais.
    for (const nome of fs.readdirSync(base).filter(n=>n.startsWith("teste-"))) {
      try { fs.rmSync(pastaReal(join(base,nome)),{ recursive:true,force:true }); }
      catch { aviso="O estúdio vai tentar remover arquivos temporários novamente ao iniciar."; }
    }
    function carregar(destino) {
      if (!destino) { aviso="Um disco de gravações não está disponível. Reconecte-o e reabra o estúdio."; return; }
      for (const id of fs.readdirSync(destino).filter(uuid)) {
        try { restaurar(id,destino); } catch { aviso="Não consegui conferir uma gravação anterior. Os arquivos foram preservados."; }
      }
    }
    carregar(base);
    discos.anteriores(carregar);
    carregada=true;
  }
  function obter(id) {
    iniciar();
    const j=trabalhos.get(id);
    if (!j) throw new Falha(404,"Gravação não encontrada.");
    return j;
  }
  const projetar = j => ({...j.d,anterior:versaoAtual(ads,j.d.id)!==j.d.revisaoEdicao,
    terminou:fim(j.d.etapa)});
  function estado() {
    iniciar();
    return { revisao, aviso, trabalhos:[...trabalhos.values()].sort((a,b)=>b.d.criadoEm.localeCompare(a.d.criadoEm)).map(projetar) };
  }
  function emitir(j) {
    revisao++;
    eventos.emit("mudou",{revisao,trabalho:projetar(j),aviso});
  }
  function atualizar(j,dados) {
    const mudou=j.d.etapa!==dados.etapa;
    Object.assign(j.d,dados,{ atualizadoEm:agora() });
    if (mudou || dados.pendentes) salvar(j);
    emitir(j);
  }
  function terminar(j,etapa,erro=null,resultados=[]) {
    if (fim(j.d.etapa)) return;
    const valores={ etapa, erro, resultados, pendentes:[], progresso:etapa==="concluido"?100:j.d.progresso };
    try { atualizar(j,valores); } catch {
      // A entrega já foi promovida em conjunto. O manifesto é recuperável
      // mesmo se a última gravação do índice ficar sem espaço.
      aviso="A última alteração da fila não foi salva. Confira o espaço no disco.";
      emitir(j);
    }
    limpar(j);
  }
  function avancar(j,e) {
    if (j.controle.signal.aborted) return;
    const d=j.d, formato=e.formato, indice=d.formatos.indexOf(formato);
    const protegida=!!d.privado;
    const parte={montando:.02,mixando:.04,gravando:.06+(protegida ? .56:.82)*(e.quadro||0)/d.quadros,
      acabamento:protegida ? .63:.9,conferindo:protegida ? .65:.96,revisando:.67+.31*(e.quadro||0)/d.quadros};
    const p=indice<0?0:(indice+(parte[e.etapa]||0))/d.formatos.length;
    atualizar(j,{ etapa:e.etapa, formato, quadro:e.quadro, progresso:Math.max(d.progresso,Math.min(98,Math.floor(100*p))) });
  }
  function validar(j) {
    const {ficha}=preparar(ads,j.d.id);
    validarFicha(ficha,j.d);
  }
  function aguardarEnvio(j) {
    clearTimeout(j.prazo);
    j.expira=Date.now()+esperaEnvio;
    j.prazo=setTimeout(()=>{
      if (j.d.etapa!=="esperando_midias") return;
      if (j.enviando) return aguardarEnvio(j);
      terminar(j,"interrompido","O envio ficou parado por 30 minutos. As cópias temporárias foram removidas. Tente novamente.");
    },esperaEnvio).unref();
  }
  function resolverMotores(lista) {
    if (!lista) return {};
    const ativos = opcoes.consultarMotores?.();
    const motoresCena = lista.map(({cena,motor,versao})=>{
      const atual = ativos?.versoes.get(motor);
      if (!atual || (versao && atual!==versao))
        throw new Falha(409,"Verifique o motor escolhido em Configurações antes de gravar.");
      return {cena,motor,versao:atual};
    });
    return { motoresCena, pastaMotores:ativos.pasta };
  }
  async function executar(j) {
    const d=j.d, sinal=j.controle.signal;
    try {
      sinal.throwIfAborted();
      validar(j);
      const pasta=pastaReal(join(j.pasta,"trabalho"));
      const pastaCenas=join(dirname(j.pasta),"cenas");
      exigirEspaco(pasta,0,pastaCenas);
      const { video,plano }=j.entrada;
      const {arquivos,protecao}=prepararProtecao(d,j.entrada,j.recebidos,arquivosDoGrupo(ads),marcas);
      j.marcas=arquivos.map(marca).filter(h=>marcas.has(h));
      d.privado=!!protecao;
      atualizar(j,{etapa:"esperando_placa"});
      const resultados=await motor.executar({ pasta,pastaCenas,video,arquivos,plano,protecao,sinal,formatos:d.formatos,
        ...resolverMotores(d.motoresCena),
        semSom:d.semSom, informar:e=>avancar(j,e) });
      sinal.throwIfAborted();
      atualizar(j,{etapa:"publicando",progresso:99});
      const final=join(pasta,"final");
      const manifesto=await manifestar(final,d,resultados,plano,protecao);
      sinal.throwIfAborted();
      // A edição pode avançar enquanto o vídeo grava. Nunca reutilizar mídia
      // que passou a ser identificada como conversa privada durante o trabalho.
      if (contemMidiaPrivada(ads,arquivos) ||
          arquivos.some(a => !a.protegido && a.tipo !== "audio" && marcas.has(marca(a)))) {
        throw new Falha(422,"A montagem passou a conter dados de grupo. Grave novamente com proteção.");
      }
      fs.renameSync(final,join(pastaReal(j.pasta),"entrega"));
      terminar(j,"concluido",null,manifesto.resultados);
    } catch (e) {
      if (sinal.aborted) terminar(j,"cancelado");
      else terminar(j,"falhou",publicavel(e));
    }
  }
  function proximo() {
    if (ativo || fechada) return;
    let j;
    while ((j=fila.shift())) if (j.d.etapa==="na_fila") break;
    if (!j) return;
    ativo=(j.rodar ? j.rodar() : executar(j)).finally(()=>{ ativo=undefined; proximo(); });
  }
  function enfileirar(j) {
    clearTimeout(j.prazo);
    j.token=undefined;
    atualizar(j,{etapa:"na_fila",pendentes:[]});
    fila.push(j);
    setImmediate(proximo);
  }
  function solicitar(p) {
    iniciar();
    const chavePedido=validarPedido(p), anterior=pedidos.get(p.pedidoId);
    if (anterior) {
      if (anterior.chavePedido!==chavePedido) throw new Falha(409,"O identificador já foi usado em um pedido diferente.");
      return {...projetar(anterior),token:anterior.token};
    }
    if (!motor.instalado()) throw new Falha(503,"O compositor Cinetic não está instalado neste estúdio.");
    const entrada=preparar(ads,p.id);
    const { ficha }=entrada;
    validarFicha(ficha,p);
    const {motoresCena}=resolverMotores(decidirMotores(ficha,p));
    const emCurso=[...trabalhos.values()].filter(j=>!fim(j.d.etapa));
    if (emCurso.length>=32) throw new Falha(429,"Espere a fila avançar antes de incluir mais vídeos.");
    if (emCurso.some(j=>j.d.id===p.id && j.d.revisaoEdicao===p.revisaoEdicao && j.d.semSom===!!p.semSom &&
        p.formatos.some(f=>j.d.formatos.includes(f)))) throw new Falha(409,"Esta versão já está na fila. Confira o andamento em Gravações.");
    const raiz=discos.escolher(p.disco);
    exigirEspaco(raiz,0,join(raiz,"cenas"));
    const trabalhoId=randomUUID(), pasta=join(raiz,trabalhoId), tmp=join(pasta,"trabalho");
    const pendentes=ficha.arquivos.filter(a=>!(p.semSom && a.tipo==="audio"));
    const d={ trabalhoId,...(motoresCena && {motoresCena}),id:p.id,nome:ficha.nome,code:ficha.code,revisaoEdicao:p.revisaoEdicao,fps:ficha.fps,
      quadros:ficha.quadros,formatos:p.formatos,semSom:!!p.semSom,telaConferida:!!p.telaConferida,pendentes,
      protecao:p.protecao,privado:ficha.grupo || !!p.protecao?.todas,disco:p.disco??"local",
      progresso:0,criadoEm:agora(),atualizadoEm:agora(),etapa:pendentes.length?"esperando_midias":"na_fila" };
    const j={ pasta,d,entrada,pedidoId:p.pedidoId,chavePedido,recebidos:new Map(),controle:new AbortController(),
      token:pendentes.length?randomUUID():undefined };
    fs.mkdirSync(pasta,{mode:0o700});
    try {
      salvar(j);
      fs.mkdirSync(tmp,{mode:0o700});
      gravarJson(tmp,"dono.json",{id:trabalhoId,pid:process.pid});
    } catch (e) { limpar(j); throw e; }
    trabalhos.set(trabalhoId,j);
    pedidos.set(p.pedidoId,j);
    if (pendentes.length) { aguardarEnvio(j); emitir(j); }
    else enfileirar(j);
    return {...projetar(j),token:j.token};
  }
  // Um instante desenhado pelo motor da gravação, na mesma fila. A imagem só existe em memória.
  async function quadro(p,desistencia) {
    iniciar();
    const { quadro:n,formato,...resto }=p ?? {};
    validarPedido({ ...resto,formatos:[formato],pedidoId:randomUUID() });
    if (!Number.isSafeInteger(n) || n<0) throw new Falha(400,"Confira o instante escolhido.");
    if (!motor.instalado()) throw new Falha(503,"O compositor Cinetic não está instalado neste estúdio.");
    if (teste && !teste.sinal.aborted) throw new Falha(409,"Espere o quadro anterior terminar.");
    function conferir() {
      const { ficha,video,plano }=preparar(ads,p.id);
      validarFicha(ficha,p);
      const cena=plano.mapa.findLastIndex(c=>c.frame<=n)+1;
      if (n>=plano.quadros || !ficha.artes?.some(a=>a.cena===cena))
        throw new Falha(422,"Escolha um instante de uma cena com arte programada.");
      const lista=decidirMotores(ficha,p)?.filter(m=>m.cena===cena);
      return { video,plano,...resolverMotores(lista?.length ? lista : undefined) };
    }
    conferir();
    const controle=new AbortController(), sinal=AbortSignal.any([controle.signal,desistencia]);
    const atual=teste={ controle,sinal };
    try {
      return await new Promise((ok,falhar)=>{
        async function desenhar() {
          const pasta=fs.mkdtempSync(join(base,"teste-"));
          try {
            sinal.throwIfAborted();
            exigirEspaco(pasta);
            return await motor.quadro({ pasta,quadro:n,formato,sinal,...conferir() });
          } finally { fs.rmSync(pastaReal(pasta),{ recursive:true,force:true,maxRetries:10,retryDelay:200 }); }
        }
        const tarefa={ d:{etapa:"na_fila"},rodar:()=>desenhar().then(ok,falhar) };
        sinal.addEventListener("abort",()=>{
          const i=fila.indexOf(tarefa);
          if (i>=0) { fila.splice(i,1); falhar(new Falha(409,"Quadro cancelado.")); }
        },{ once:true });
        fila.push(tarefa);
        setImmediate(proximo);
      });
    } catch (e) {
      throw e instanceof Falha ? e : new Falha(503,publicavel(e));
    } finally { if (teste===atual) teste=undefined; }
  }
  function retomar(id) {
    const j=obter(id);
    if (j.d.etapa!=="esperando_midias" || j.enviando) throw new Falha(409,"A gravação não está aguardando arquivos.");
    validar(j);
    aguardarEnvio(j);
    j.token=randomUUID();
    return { ...projetar(j),token:j.token };
  }
  async function enviar(id,arquivo,req) {
    const j=obter(id);
    if (!j.token || j.token!==req.headers["x-gravacao"] || Date.now()>=j.expira) throw new Falha(403,"Reabra a gravação e retome o envio.");
    if (j.enviando || j.d.etapa!=="esperando_midias") throw new Falha(409,"A gravação já recebeu os arquivos ou há outro envio em andamento.");
    const anterior=j.recebidos.get(arquivo);
    const arq=j.d.pendentes.find(a=>a.id===arquivo) ?? anterior;
    if (!arq) throw new Falha(404,"Arquivo fora desta gravação.");
    const usados=[...j.recebidos.values()].reduce((s,a)=>s+(a===anterior?0:a.bytes),0);
    j.enviando=true;
    const interromper=()=>req.destroy();
    j.controle.signal.addEventListener("abort",interromper,{once:true});
    try {
      const recebido=await receber(req,pastaReal(join(j.pasta,"trabalho")),arq,usados,anterior,j.controle.signal);
      j.controle.signal.throwIfAborted();
      if (arq.grupo) {
        const h=marca(recebido);
        marcas.add(h);
        j.marcas=[...new Set([...(j.marcas||[]),h])];
      }
      j.recebidos.set(arquivo,recebido);
      const pendentes=j.d.pendentes.filter(a=>a.id!==arquivo);
      if (!pendentes.length) enfileirar(j);
      else { aguardarEnvio(j); atualizar(j,{etapa:"esperando_midias",pendentes}); }
      return projetar(j);
    } finally {
      j.controle.signal.removeEventListener("abort",interromper);
      j.enviando=false;
      if (fim(j.d.etapa)) limpar(j);
    }
  }
  function cancelar(id) {
    const j=obter(id);
    if (fim(j.d.etapa) || j.controle.signal.aborted) return projetar(j);
    j.controle.abort();
    if (["na_fila","esperando_midias"].includes(j.d.etapa)) terminar(j,"cancelado");
    else atualizar(j,{etapa:"cancelando"});
    return projetar(j);
  }
  function descrever() {
    if (habilitado && !fechada) iniciar();
    return { id:"cinetic", nome:"Cinetic Studio", instalado:habilitado && motor.instalado(),
      formatos:["9:16","4:5","16:9"], codec:"H.264 · NVENC", audio:"AAC · 48 kHz", ultimaVerificacao, ocr, aceleracao,
      testado:[...trabalhos.values()].some(j=>j.d.etapa==="concluido") };
  }
  async function diagnosticar() {
    iniciar();
    if (diagnostico) return diagnostico;
    const pasta=fs.mkdtempSync(join(base,"teste-")), controle=new AbortController();
    diagnostico=motor.diagnosticar(pasta,controle.signal).then(d=>{
      ocr=d?.protecao;
      aceleracao=typeof d?.rustRGB === "boolean" && typeof d?.rustRegioes === "boolean"
        ? { pixels:d.rustRGB, regioes:d.rustRegioes,
            ...(typeof d.rustCobertura==="boolean" ? {cobertura:d.rustCobertura} : {}) } : undefined;
      ultimaVerificacao=agora();
      return descrever();
    }).finally(()=>{
      diagnostico=undefined;
      fs.rmSync(pastaReal(pasta),{ recursive:true, force:true, maxRetries:3 });
    });
    return diagnostico;
  }
  return { solicitar, quadro, testando:()=>!!(teste || ativo), estado, retomar, enviar, cancelar, diagnosticar, descrever, eventos,
    discos() { iniciar(); return discos.listar(); },
    ficha(id) { iniciar(); return preparar(ads,id).ficha; },
    ver(id) { return projetar(obter(id)); },
    async saida(id,arquivo) { const j=obter(id); return localizar(j.pasta,j.d,arquivo); },
    fechar() {
      fechada=true;
      teste?.controle.abort();
      for (const j of trabalhos.values()) if (!fim(j.d.etapa)) {
        j.controle.abort();
        if (["na_fila","esperando_midias"].includes(j.d.etapa)) terminar(j,"interrompido","O estúdio foi encerrado. Tente novamente.");
      }
      eventos.emit("fechar");
      return ativo;
    },
  };
}
