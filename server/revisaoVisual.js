import { entradaVisual } from "./ia/revisaoVisual.js";
import { capturarQuadros, jpegValido } from "./motores/capturaVisual.js";
import { isDeepStrictEqual } from "node:util";
import { programarCena } from "./montagem.js";
import { formasComRecorte } from "../interface/src/studio/programaVisual.js";
import { inspecionarCena3d } from "../interface/src/studio/cena3d.js";
import { montarPrograma } from "./programaCompacto.js";
import { randomUUID } from "node:crypto";
import { abrirVideo } from "./revisaoVideo.js";
import { preparar } from "./motores/plano.js";
import { numeroVisivel } from "./motores/privacidade.js";
import { temEndereco } from "./direcaoCriativa.js";

const erros = {
  PEDIDO:[400,"Confira os dados da revisão."],
  SEM_VISAO:[403,"Escolha um modelo compatível com a revisão visual."],
  MIDIA_PRIVADA:[422,"A revisão só aceita arte gerada no estúdio, sem arquivos, contatos ou mídia privada."],
  OCUPADO:[409,"Aguarde o estúdio terminar a operação atual."],
  DESATUALIZADA:[409,"A prévia mudou ou a autorização expirou. Prepare os quadros novamente."],
  LIMITE:[409,"Esta cena já recebeu duas tentativas de revisão visual."],
  CAPTURA:[503,"A prévia local não ficou pronta. O rascunho foi preservado."],
  CONECTOR:[503,"O modelo não concluiu a revisão. O rascunho foi preservado."],
  RESPOSTA:[422,"O modelo não devolveu uma análise válida. Mantive a prévia."],
  CANCELADO:[409,"Revisão cancelada."],
  DISCO:[503,"Não consegui registrar a revisão no disco."],
};
class Recusa extends Error {
  constructor(code) { super(erros[code][1]); this.code=code; this.status=erros[code][0]; }
}
const recusar = code => { throw new Recusa(code); };
const objeto = x => x && typeof x==="object" && !Array.isArray(x);
const somente = (x,chaves) => objeto(x) && Object.keys(x).every(k=>chaves.includes(k));
const conferir = (x,campos) => {
  const chaves=["conversaId",...campos];
  if (!somente(x,chaves) || Object.keys(x).length!==chaves.length || typeof x.conversaId!=="string") recusar("PEDIDO");
};

function projetar(entrada,cenaId,formato) {
  // O rascunho tem roteiro próprio. Nunca consulte os vídeos da campanha,
  // mídia local ou a biblioteca do navegador para compor uma imagem.
  const m={...entrada.plano,formato:formato ?? entrada.plano.formato};
  const i=m.cenas.findIndex(c=>c.id===cenaId);
  if (i<0 || !m.cenas[i].composicao) recusar("PEDIDO");
  const privado = s => numeroVisivel(s) || temEndereco(s) || /(?:@|www\.|[\\/][\w.-]+[\\/]|(?:sk-|token[=:])\S{8,})/i.test(s);
  if (m.trilha || m.cenas.some(c=>c.fonte!=="arte" || c.arquivo || c.segundo || c.trilha ||
    [c.texto,c.nome].some(privado))) recusar("MIDIA_PRIVADA");
  const isolado={clipLibrary:[],proofRecordings:[]};
  const {roteiro}=abrirVideo(isolado,"novo");
  const v={...roteiro,montagem:m,nome:entrada.nome};
  const {ficha,video,plano}=preparar({...isolado,variations:new Map([["novo",v]])},"novo");
  if (ficha.bloqueios.length || ficha.arquivos.length || !video) recusar("MIDIA_PRIVADA");
  const inicio=plano.mapa[i].frame;
  const fim=(plano.mapa[i+1]?.frame ?? plano.quadros)-1;
  const frames=[...new Set([inicio-1,inicio,Math.floor((inicio+fim)/2),fim,fim+1])]
    .filter(n=>n>=0 && n<plano.quadros);
  return {video,frames,inicio,fim};
}

function lerParecer(texto) {
  let r;
  try {
    if (typeof texto!=="string" || texto.length>2200) recusar("RESPOSTA");
    r=JSON.parse(texto.trim().replace(/^`{3}(?:json)?\s*([\s\S]*?)\s*`{3}$/i,"$1"));
  } catch { recusar("RESPOSTA"); }
  if (!somente(r,["parecer","ajuste"]) || typeof r.parecer!=="string" || !r.parecer.trim() || r.parecer.length>400 ||
      /[<>\p{Cc}\p{Cf}]/u.test(r.parecer) || temEndereco(r.parecer) || numeroVisivel(r.parecer)) recusar("RESPOSTA");
  return r;
}

const entre = (n,a,b) => Number.isFinite(n) && n>=a && n<=b;
function corrigir(entrada,cenaId,programa,ajuste) {
  if (ajuste===undefined) return null;
  const novo=structuredClone(programa);
  if (programa.v===2) {
    if (!somente(ajuste,["fov","orbita"]) || !Object.keys(ajuste).length ||
        ("fov" in ajuste && !entre(ajuste.fov,12,100)) ||
        ("orbita" in ajuste && !entre(ajuste.orbita,-720,720))) recusar("RESPOSTA");
    Object.assign(novo.cena3d.camera,ajuste);
  } else {
    if (!somente(ajuste,["forma","mover","escalar","cor"])) recusar("RESPOSTA");
    const {forma,mover,escalar,cor}=ajuste;
    if (!Number.isInteger(forma) || forma<1 || forma>programa.formas.length || Object.keys(ajuste).length<2 ||
        (mover!==undefined && (!Array.isArray(mover) || mover.length!==2 || !mover.every(n=>entre(n,-500,500)))) ||
        (escalar!==undefined && !entre(escalar,.25,2)) ||
        (cor!==undefined && (typeof cor!=="string" || !/^#[a-f\d]{6}$/i.test(cor)))) recusar("RESPOSTA");
    const {forma:_,...mudancas}=ajuste;
    try { novo.formas=montarPrograma({edicoes:[{formas:[forma],...mudancas}]},programa).formas; }
    catch { recusar("RESPOSTA"); }
  }
  if (isDeepStrictEqual(programa,novo)) return null;
  try { return {...entrada,plano:programarCena(entrada.plano,cenaId,novo)}; }
  catch { recusar("RESPOSTA"); }
}

const totalAlertas = programa => programa.v===2
  ? Object.values(inspecionarCena3d(programa.cena3d)).flat().length
  : formasComRecorte(programa).length;
const arte = (entrada,s) => entrada.plano.cenas.find(c=>c.id===s.cenaId).composicao;

// Uma sessão curta por estúdio. A chave só pode ser usada na
// mesma conversa, produção, revisão e conta. Nunca entra no histórico.
export function montarRevisaoVisual(router,{conversa,ia,recursos,indisponivel,capturar=capturarQuadros}) {
  let sessao, relogio, ultimoAceite;
  function liberar(s) {
    if (!s || s!==sessao) return;
    clearTimeout(relogio);
    sessao=null;
    s.controle.abort();
  }
  function aguardarPessoa(s) {
    clearTimeout(relogio);
    s.ocupada=false;
    relogio=setTimeout(()=>liberar(s),10*60_000).unref();
  }
  function ponto(s) {
    if (s.controle?.signal.aborted) recusar("CANCELADO");
    if (indisponivel()) recusar("OCUPADO");
    const p=conversa.lerProducao();
    if (!p || p.fase!=="previa" || p.conversaId!==s.conversaId || p.producaoId!==s.producaoId ||
      p.revisao!==s.revisao) recusar("DESATUALIZADA");
    return p;
  }
  async function imagens(s,entrada) {
    const {frames,video,inicio,fim}=projetar(entrada,s.cenaId,s.formato);
    s.inicio=inicio;
    s.fim=fim;
    // Antes/depois diferem numa única camada. As bordas dos cortes vizinhos
    // reaproveitam exatamente as imagens que a pessoa já conferiu.
    const novos=s.quadros ? frames.filter(n=>n>=inicio && n<=fim) : frames;
    const fotos=await capturar({frames:novos,video,sinal:s.controle.signal}).catch(()=>null);
    ponto(s);
    if (!Array.isArray(fotos) || fotos.length!==novos.length || fotos.some(f=>!jpegValido(f))) recusar("CAPTURA");
    return frames.map((quadro,i)=>{
      const j=novos.indexOf(quadro);
      return j<0 ? s.quadros[i] : {quadro,imagem:"data:image/jpeg;base64,"+fotos[j]};
    });
  }

  async function iniciar(b,sinal) {
    conferir(b,["producaoId","revisao","cenaId","selecao",...(b.formato!==undefined?["formato"]:[])]);
    if (sessao?.ocupada) recusar("OCUPADO");
    const p=ponto(b);
    if (b.formato!==undefined && !p.formatos.includes(b.formato)) recusar("PEDIDO");
    const tentativa=(p.revisoesVisuais?.find(x=>x.cenaId===b.cenaId)?.total ?? 0)+1;
    if (tentativa>2) recusar("LIMITE");
    liberar(sessao);
    const s=sessao={...b,chave:randomUUID(),controle:new AbortController(),ocupada:true,tentativa};
    const parar=()=>liberar(s);
    sinal.addEventListener("abort",parar,{once:true});
    try {
      s.modelo=await ia.modeloVisual(s.selecao,s.controle.signal);
      ponto(s);
      if (!s.modelo) recusar("SEM_VISAO");
      s.quadros=await imagens(s,p.entrada);
      aguardarPessoa(s);
      return {chave:s.chave,quadros:s.quadros,modelo:s.modelo,tentativa};
    } catch (e) { liberar(s); throw e; }
    finally { sinal.removeEventListener("abort",parar); }
  }

  function registrar(s,entrada) {
    ponto(s);
    try { return conversa.revisaoVisual(s,entrada); }
    catch(e) { recusar(e.status===503 ? "DISCO" : "DESATUALIZADA"); }
  }

  async function analisar(s,sinal,idioma,refinar) {
    let p;
    try { p=ponto(s); }
    catch(e) {
      // Nada foi enviado: a primeira proposta continua com a pessoa.
      if (refinar && s.candidato && !s.refinou && e.code==="OCUPADO") return {...s.resultado,falhou:true};
      throw e;
    }
    if (!refinar && s.resultado) return s.resultado;
    if (refinar) {
      if (!s.candidato || !s.resultado?.alterou) recusar("DESATUALIZADA");
      if (s.refinou) return s.resultado;
      if (s.tentativa!==1) recusar("LIMITE");
    }
    s.ocupada=true;
    clearTimeout(relogio);
    const parar=()=>liberar(s);
    sinal.addEventListener("abort",parar,{once:true});
    try {
      const entrada=refinar ? s.candidato : p.entrada;
      const programa=arte(entrada,s);
      const dados=entradaVisual({
        quadros:refinar ? s.resultado.quadros : s.quadros, inicio:s.inicio, fim:s.fim,
        programa,idioma,refinar,forma:s.resultado?.ajuste?.forma,
      });
      const tentativa=refinar ? 2 : s.tentativa;
      const texto=await ia.revisarVisual(s.selecao,dados,s.controle.signal,destino=>{
        ponto(s);
        if (!destino || destino!==s.modelo) recusar("SEM_VISAO");
        registrar({...s,tentativa});
        s.tentativa=tentativa;
        s.refinou=refinar;
      });
      ponto(s);
      const {parecer,ajuste}=lerParecer(texto);
      if (refinar && ajuste && ajuste.forma!==s.resultado.ajuste.forma) recusar("RESPOSTA");
      const candidato=corrigir(entrada,s.cenaId,programa,ajuste);
      const anterior=totalAlertas(programa);
      const depois=candidato ? totalAlertas(arte(candidato,s)) : anterior;
      if (refinar && (!candidato || depois>anterior)) {
        // A primeira proposta continua disponível se o novo enquadramento piorou.
        s.resultado={...s.resultado,tentativa,segunda:parecer,mantida:!!candidato};
      } else {
        const quadros=candidato ? await imagens(s,candidato) : [];
        ponto(s);
        const mudanca=candidato ? {tentativa,ajuste,alertasAntes:totalAlertas(arte(p.entrada,s)),alertasDepois:depois} : {};
        s.candidato=candidato;
        s.resultado={parecer,alterou:!!candidato,quadros,...mudanca};
      }
      aguardarPessoa(s);
      return s.resultado;
    } catch(e) {
      if (refinar && !s.controle.signal.aborted) {
        if (s.refinou) {
          s.resultado={...s.resultado,tentativa:2,falhou:true};
          aguardarPessoa(s);
          return s.resultado;
        }
        // Se a conexão falhou antes do envio, a primeira proposta continua disponível.
        // Uma nova tentativa exige outra confirmação e uma nova checagem do destino.
        if ((!(e instanceof Recusa) && e?.motivo!=="sem_visao") || e?.code==="OCUPADO" || e?.code==="DISCO") {
          aguardarPessoa(s);
          return {...s.resultado,falhou:true};
        }
      }
      const cancelada=s.controle.signal.aborted;
      liberar(s);
      if (cancelada) recusar("CANCELADO");
      if (e?.motivo==="sem_visao") recusar("SEM_VISAO");
      throw e;
    } finally { sinal.removeEventListener("abort",parar); }
  }

  function executar(acao,b,sinal,idioma) {
    if (acao==="preparar") return iniciar(b,sinal);
    if (!["analisar","refinar","cancelar","aceitar"].includes(acao)) recusar("PEDIDO");
    const envia=acao==="analisar" || acao==="refinar";
    conferir(b,envia?["chave","autorizar"]:["chave"]);
    if (envia && b.autorizar!==true) recusar("PEDIDO");
    if (acao==="aceitar" && ultimoAceite && ultimoAceite.chave===b.chave &&
        ultimoAceite.conversaId===b.conversaId) return ultimoAceite.recibo;
    const s=sessao;
    const mesma=s && s.chave===b.chave && s.conversaId===b.conversaId;
    if (acao==="cancelar") {
      // A aba pode fechar após um aceite, expiração ou interrupção de rede.
      // Uma chave antiga jamais cancela uma revisão mais nova.
      if (typeof b.chave!=="string" || !b.chave) recusar("PEDIDO");
      if (mesma) liberar(s);
      return {ok:true};
    }
    if (!mesma) recusar("DESATUALIZADA");
    if (s.ocupada) recusar("OCUPADO");
    if (acao==="aceitar") {
      if (!s.candidato) recusar("DESATUALIZADA");
      const recibo=registrar(s,s.candidato);
      ultimoAceite={chave:s.chave,conversaId:s.conversaId,recibo};
      liberar(s);
      return recibo;
    }
    return analisar(s,sinal,idioma,acao==="refinar");
  }

  const rota="/ads/chat/revisao-visual";
  router.post(rota+"/:acao",async (req,res)=>{
    const controle=new AbortController();
    const parar=()=>controle.abort();
    res.once("close",parar);
    try {
      if (!recursos.direcao || !recursos.motion || req.headers.origin!=="http://"+req.headers.host ||
          req.headers["sec-fetch-site"]!=="same-origin" || !req.is("application/json")) recusar("SEM_VISAO");
      const idioma=req.headers["accept-language"]?.startsWith("en") ? "en" : "pt-BR";
      const dados=await executar(req.params.acao,req.body,controle.signal,idioma);
      if (!res.destroyed) res.json(dados);
    } catch (e) {
      const falha=e instanceof Recusa ? e : new Recusa("CONECTOR");
      if (!res.destroyed) res.status(falha.status).json({erro:falha.message,code:falha.code});
    } finally { res.off("close",parar); }
  });
  return {ocupada:()=>!!sessao?.ocupada,fechar:()=>liberar(sessao)};
}
