import { buscarMidia } from "./midiaCenas.js";

export const abrirGravacao = (id, opcoes={}) => window.dispatchEvent(new CustomEvent("estudio-gravacao",
  { detail:{ ...opcoes, ids:id ? (Array.isArray(id)?id:[id]) : [] } }));
export const prefixo = "/api/studio/gravacoes";
export const MOTORES_ARTE = ["cinetic", "hyperframes", "raea"];
export const MOTORES_OPCIONAIS = ["hyperframes", "raea"];
export const NOMES_MOTORES = { cinetic: "Cinetic", hyperframes: "HyperFrames", raea: "RAEA" };
export const linkSaida = (j,arquivo) => "/api/studio/saida/"+encodeURIComponent(j.trabalhoId)+"/"+encodeURIComponent(arquivo);
export const normalizarVersao = v => (typeof v === "string" ? v.trim().replace(/^v/i, "") : "");
function normalizarEscolhaArte(escolha) {
  if (!escolha || typeof escolha !== "object") return null;
  const motor = typeof escolha.motor === "string" ? escolha.motor.trim() : "";
  if (!MOTORES_ARTE.includes(motor)) return null;
  const versao = typeof escolha.versao === "string" ? escolha.versao.trim() : "";
  const motivo = typeof escolha.motivo === "string" ? escolha.motivo.trim() : "";
  return {
    motor,
    ...(versao ? { versao } : {}),
    ...(motivo ? { motivo } : {}),
  };
}
export function artesElegiveis(ficha) {
  if (!Array.isArray(ficha?.artes)) return [];
  const vistas = new Map();
  for (const item of ficha.artes) {
    if (!item || !Number.isInteger(item.cena) || item.cena < 1 || vistas.has(item.cena)) continue;
    const escolha = normalizarEscolhaArte(item.escolha);
    vistas.set(item.cena, {
      cena: item.cena,
      ...(Number.isInteger(item.quadros) && item.quadros > 0 ? { quadros: item.quadros } : {}),
      ...(Number.isInteger(item.inicio) && item.inicio >= 0 ? { inicio: item.inicio } : {}),
      ...(escolha ? { escolha } : {}),
      ...(item.tridimensional === true ? { tridimensional: true } : {}),
    });
  }
  return [...vistas.values()].sort((a, b) => a.cena - b.cena);
}
export const temArtesElegiveis = fichas => Array.isArray(fichas) && fichas.some(f => artesElegiveis(f).length > 0);
export const infoMotorOpcional = (estadoMotores, id) =>
  Array.isArray(estadoMotores?.motores) ? estadoMotores.motores.find(m => m?.id === id) || null : null;
export const motorOpcionalPronto = (estadoMotores, id) => infoMotorOpcional(estadoMotores, id)?.pronto === true;
export const nomeMotor = id => (typeof id === "string" && Object.hasOwn(NOMES_MOTORES, id) ? NOMES_MOTORES[id] : String(id || ""));
export function identificarMotor(item) {
  const nome = nomeMotor(item?.motor);
  if (!nome) return "";
  const v = normalizarVersao(item?.versao);
  return v ? `${nome} v${v}` : nome;
}
export function motorArteDaAtividade(a, falha = false) {
  if (!a || a.nome !== "programar_cena" || a.ok !== true || falha) return null;
  const m = a.motorArte;
  if (!m || typeof m !== "object") return null;
  const motor = typeof m.motor === "string" ? m.motor.trim() : "";
  if (!MOTORES_ARTE.includes(motor)) return null;
  if (m.versao !== undefined && typeof m.versao !== "string") return null;
  const versao = typeof m.versao === "string" ? m.versao.trim() : "";
  if (typeof m.motivo !== "string" || !m.motivo.trim()) return null;
  const cenaId = typeof m.cenaId === "string"
    ? m.cenaId.trim()
    : (Number.isInteger(m.cenaId) && m.cenaId > 0 ? String(m.cenaId) : "");
  if (!cenaId) return null;
  return {
    motor,
    ...(versao ? { versao } : {}),
    motivo: m.motivo.trim(),
    cenaId,
  };
}
export function motoresTrabalho(trabalho) {
  if (!Array.isArray(trabalho?.motoresCena)) return [];
  const itens = new Map();
  for (const item of trabalho.motoresCena) {
    if (!item || !Number.isInteger(item.cena) || item.cena < 1 || typeof item.motor !== "string" || !item.motor.trim()) continue;
    const versao = typeof item.versao === "string" ? item.versao.trim() : "";
    itens.set(item.cena, { cena: item.cena, motor: item.motor.trim(), ...(versao ? { versao } : {}) });
  }
  return [...itens.values()].sort((a, b) => a.cena - b.cena);
}
export function resumoMotoresTrabalho(trabalho) {
  const vistos = new Set();
  const lista = [];
  for (const item of motoresTrabalho(trabalho)) {
    const rotulo = identificarMotor(item);
    if (!rotulo || vistos.has(rotulo)) continue;
    vistos.add(rotulo);
    lista.push(rotulo);
  }
  return lista;
}
function mapaEscolhas(escolhas) {
  const mapa = new Map();
  if (!escolhas) return mapa;
  const entradas = Array.isArray(escolhas)
    ? escolhas.map(item => [item?.cena, item?.motor])
    : typeof escolhas === "object"
      ? Object.entries(escolhas).map(([cena, motor]) => [Number(cena), motor])
      : [];
  for (const [cena, motor] of entradas) {
    if (Number.isInteger(cena) && cena >= 1 && typeof motor === "string" && motor.trim()) {
      mapa.set(cena, motor.trim());
    }
  }
  return mapa;
}
export function avaliarMotorCena(arte, escolhaManual, estadoMotores, opcoes = {}) {
  const tridimensional = arte?.tridimensional === true;
  const escolhaIA = normalizarEscolhaArte(arte?.escolha);
  const motorIA = tridimensional ? "raea" : (escolhaIA?.motor || null);
  const motorBase = motorIA || "cinetic";
  const versaoEsperada = normalizarVersao(escolhaIA?.versao);
  const manualPedido = !tridimensional && typeof escolhaManual === "string" ? escolhaManual.trim() : "";
  const manualOutro = MOTORES_ARTE.includes(manualPedido) && manualPedido !== motorBase;
  const manualPronto = manualOutro && (
    manualPedido === "cinetic" ||
    !estadoMotores ||
    motorOpcionalPronto(estadoMotores, manualPedido)
  );
  const manualAtivo = manualOutro && manualPronto;
  const motor = manualAtivo ? manualPedido : motorBase;
  let bloqueio = null;
  let versaoInstalada = "";
  if (!manualAtivo && MOTORES_OPCIONAIS.includes(motor)) {
    if (opcoes.erro) {
      bloqueio = "indisponivel";
    } else if (opcoes.carregando || !estadoMotores) {
      bloqueio = "carregando";
    } else if (estadoMotores.compativel === false) {
      bloqueio = "incompativel";
    } else {
      const info = infoMotorOpcional(estadoMotores, motor);
      versaoInstalada = normalizarVersao(info?.instalada || info?.versao);
      if (!info || (!info.instalada && info.pronto !== true)) {
        bloqueio = "ausente";
      } else if (info.pronto !== true) {
        bloqueio = "nao_verificado";
      } else if (versaoEsperada && versaoInstalada !== versaoEsperada) {
        bloqueio = "versao_diferente";
      }
    }
  }
  return {
    cena: arte?.cena,
    tridimensional,
    escolhaIA,
    motorIA,
    motorBase,
    motor,
    manualAtivo,
    bloqueio,
    versaoEsperada,
    versaoInstalada,
  };
}
export function bloqueiosMotoresFicha(ficha, escolhas, estadoMotores, opcoes = {}) {
  const escolhidas = mapaEscolhas(escolhas);
  const bloqueios = [];
  for (const arte of artesElegiveis(ficha)) {
    const estado = avaliarMotorCena(arte, escolhidas.get(arte.cena), estadoMotores, opcoes);
    if (estado.bloqueio) bloqueios.push(estado);
  }
  return bloqueios;
}
export function voltarAoCinetic(fichas, escolhasAtuais = {}) {
  const proximo = { ...(escolhasAtuais || {}) };
  for (const ficha of Array.isArray(fichas) ? fichas : []) {
    const daFicha = { ...(proximo[ficha.id] || {}) };
    for (const arte of artesElegiveis(ficha)) {
      if (arte.tridimensional) {
        delete daFicha[arte.cena];
        continue;
      }
      const motorIA = arte.escolha?.motor;
      if (motorIA && MOTORES_OPCIONAIS.includes(motorIA)) {
        daFicha[arte.cena] = "cinetic";
      } else {
        delete daFicha[arte.cena];
      }
    }
    if (Object.keys(daFicha).length) proximo[ficha.id] = daFicha;
    else delete proximo[ficha.id];
  }
  return proximo;
}
export function motoresCenaParaFicha(ficha, escolhas, estadoMotores) {
  const artes = artesElegiveis(ficha);
  if (!artes.length || !escolhas) return [];
  const porCena = new Map(artes.map(a => [a.cena, a]));
  const escolhidas = mapaEscolhas(escolhas);
  const mapa = new Map();
  for (const [cena, motor] of escolhidas) {
    const arte = porCena.get(cena);
    if (!arte || arte.tridimensional) continue;
    if (!MOTORES_ARTE.includes(motor)) continue;
    const motorIA = arte.escolha?.motor || null;
    if (motor === "cinetic") {
      if (motorIA && MOTORES_OPCIONAIS.includes(motorIA)) mapa.set(cena, "cinetic");
      continue;
    }
    if (!MOTORES_OPCIONAIS.includes(motor)) continue;
    if (motorIA === motor) continue;
    if (estadoMotores && !motorOpcionalPronto(estadoMotores, motor)) continue;
    mapa.set(cena, motor);
  }
  return [...mapa.entries()].sort((a, b) => a[0] - b[0]).map(([cena, motor]) => ({ cena, motor }));
}
export function montarPedidoGravacao(ficha, p, pedidoId = crypto.randomUUID()) {
  const { motoresPorFicha, motoresCena, ...resto } = p || {};
  const origem = motoresPorFicha && typeof motoresPorFicha === "object"
    ? (Object.hasOwn(motoresPorFicha, ficha.id) ? motoresPorFicha[ficha.id] : undefined)
    : motoresCena;
  const overrides = motoresCenaParaFicha(ficha, origem);
  const corpo = { ...resto, id: ficha.id, revisaoEdicao: ficha.revisaoEdicao, pedidoId };
  if (overrides.length) corpo.motoresCena = overrides;
  return corpo;
}
// Imagem desenhada pelo motor da gravação. Fica só nesta janela.
export async function quadroReal(ficha, quadro, escolhas, estadoMotores, sinal) {
  const motoresCena = motoresCenaParaFicha(ficha, escolhas, estadoMotores);
  const r = await fetch(prefixo+"/quadro",{ method:"POST",signal:sinal,cache:"no-store",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({ id:ficha.id,revisaoEdicao:ficha.revisaoEdicao,formato:ficha.formato,quadro,
      ...(motoresCena.length && { motoresCena }) }) });
  if (!r.ok) throw new Error((await r.json().catch(()=>null))?.erro || "O gravador não respondeu. Confira a conexão com o estúdio.");
  return r.blob();
}
export const etapas = {
  esperando_midias:"Recebendo arquivos",na_fila:"Na fila",esperando_placa:"Aguardando a placa de vídeo",
  preparando:"Conferindo mídias",montando:"Montando a cena",mixando:"Mixando o áudio",gravando:"Gravando",
  protegendo:"Preparando a proteção local",revisando:"Revendo telefones no MP4",
  acabamento:"Finalizando o MP4",conferindo:"Conferindo imagem e áudio",publicando:"Salvando a entrega",
  concluido:"Concluído",cancelando:"Cancelando",cancelado:"Cancelado",interrompido:"Interrompido",falhou:"Não concluído",
};
export async function pedir(caminho, corpo, sinal) {
  const r=await fetch(caminho,{signal:sinal,cache:"no-store", ...(corpo!==undefined && {
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(corpo),
  })});
  const d=await r.json().catch(()=>null);
  if (!r.ok || !d) throw new Error(d?.erro || "O gravador não respondeu. Confira a conexão com o estúdio.");
  return d;
}
export async function carregarFichas(ids,sinal) {
  const fichas=[];
  for (let i=0; i<ids.length; i+=4) {
    const lote=await Promise.all(ids.slice(i,i+4).map(async id=>{
      try { return await pedir(prefixo+"/ficha/"+encodeURIComponent(id),undefined,sinal); }
      catch (e) { sinal.throwIfAborted(); return {id,code:id,nome:"Indisponível",bloqueios:[e.message],avisos:[]}; }
    }));
    fichas.push(...lote);
  }
  return fichas;
}
export const arquivosPara = (f,semSom) => (f.arquivos ?? []).filter(a=>!(semSom && a.tipo==="audio"));
async function lerLocal(a) {
  const blob=await buscarMidia(a.id).catch(()=>null);
  if (!(blob instanceof Blob) || !blob.size) {
    throw new Error((a.cena?"A mídia da cena "+a.cena:"A trilha")+" não está neste navegador. Abra o perfil usado na edição ou vincule o arquivo de novo.");
  }
  if (blob.size>1024**3) throw new Error("O arquivo excede 1 GB. Use um trecho mais curto.");
  return blob;
}

export async function enviarFontes(j,esperados,atualizar,sinal) {
  for (const a of j.pendentes) {
    sinal.throwIfAborted();
    if (!esperados.some(e=>e.id===a.id && e.tipo===a.tipo)) throw new Error("A montagem mudou. Confira os arquivos antes de gravar.");
    const body=await lerLocal(a);
    atualizar(a.cena?"Enviando a mídia da cena "+a.cena:"Enviando a trilha");
    const r=await fetch(prefixo+"/"+j.trabalhoId+"/midia/"+a.id,{
      method:"PUT",headers:{"Content-Type":"application/octet-stream","X-Gravacao":j.token},body,signal:sinal,
    });
    if (!r.ok) throw new Error((await r.json().catch(()=>null))?.erro || "O envio parou. Retome em Gravações.");
  }
}
export async function gravarLocal(f,p,atualizar,sinal) {
  const arquivos=arquivosPara(f,p.semSom);
  let tamanho=0;
  for (const a of arquivos) {
    sinal.throwIfAborted();
    tamanho+=(await lerLocal(a)).size;
  }
  if (tamanho>3*1024**3) throw new Error("As mídias desta montagem excedem o limite de 3 GB.");
  const j=await pedir(prefixo,montarPedidoGravacao(f,p),sinal);
  atualizar("",j);
  await enviarFontes(j,arquivos,atualizar,sinal);
  return j.trabalhoId;
}

export function reduzirFila(estado,dados) {
  if (dados.trabalhos) return dados;
  if (!dados.trabalho || dados.revisao<=estado.revisao) return estado;
  const trabalhos=estado.trabalhos.slice();
  const i=trabalhos.findIndex(j=>j.trabalhoId===dados.trabalho.trabalhoId);
  if (i<0) trabalhos.unshift(dados.trabalho);
  else trabalhos[i]=dados.trabalho;
  return { trabalhos,revisao:dados.revisao,aviso:dados.aviso };
}
