// Durante a edição o servidor recebe só a referência opaca. Na confirmação
// de Gravar MP4, gravacao.js envia cópias temporárias ao compositor local.
const formatos = new Set(["video/mp4", "video/webm", "image/png", "image/jpeg", "image/webp"]);
const sons = new Set(["audio/mpeg", "audio/mp4", "audio/wav", "audio/x-wav", "audio/ogg", "audio/webm", "audio/aac", "audio/flac"]);
export const ehMidia = f => formatos.has(f.type) || sons.has(f.type);
export const aceitarSom = [...sons].join(",");
export const aceitarVisual = [...formatos].join(",");
export const aceitarMidia = aceitarVisual + "," + aceitarSom;
let banco;
function abrir() {
  if (!banco) banco = new Promise((resolve, reject) => {
    const pedido = indexedDB.open("estudio.midia.v1", 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore("arquivos");
    pedido.onsuccess = () => {
      pedido.result.onversionchange = () => { pedido.result.close(); banco = null; };
      resolve(pedido.result);
    };
    pedido.onerror = () => reject(pedido.error);
  }).catch(e => { banco = null; throw e; });
  return banco;
}

async function validar(arquivo, tipo) {
  const url = URL.createObjectURL(arquivo);
  const el = document.createElement(tipo === "imagem" ? "img" : tipo);
  try {
    await new Promise((resolve, reject) => {
      const falha = () => { clearTimeout(limite); reject(new Error("O navegador não conseguiu abrir este " +
        (tipo === "audio" ? "áudio." : "arquivo. Use MP4, WebM, JPEG, PNG ou WebP."))); };
      const limite = setTimeout(falha, 12000);
      const pronto = () => { clearTimeout(limite); resolve(); };
      el.onerror = () => { clearTimeout(limite); falha(); };
      if (tipo === "imagem") el.onload = pronto;
      else {
        el.muted = true;
        el.preload = "auto";
        el.onloadeddata = () => (tipo === "audio" || el.videoWidth) && Number.isFinite(el.duration) ? pronto() : el.onerror();
      }
      el.src = url;
    });
    if (tipo === "audio") return { segundos: el.duration };
    // Uma capa pequena por arquivo importado. A grade de campanhas não precisa
    // abrir um reprodutor nem carregar o vídeo inteiro para cada variação.
    const w = el.videoWidth || el.naturalWidth, h = el.videoHeight || el.naturalHeight;
    const fator = Math.min(1, 480 / Math.max(w, h));
    const quadro = document.createElement("canvas");
    quadro.width = Math.max(1, Math.round(w * fator));
    quadro.height = Math.max(1, Math.round(h * fator));
    const ctx = quadro.getContext("2d");
    ctx?.drawImage(el, 0, 0, quadro.width, quadro.height);
    const capa = ctx && await new Promise(resolve => quadro.toBlob(resolve, "image/jpeg", .8));
    return { capa, segundos: el.duration };
  } finally {
    el.onerror = null;
    el.removeAttribute("src");
    if (tipo !== "imagem") el.load();
    URL.revokeObjectURL(url);
  }
}

export async function guardarMidia(arquivo, sinal) {
  if (!arquivo.size || !formatos.has(arquivo.type)) throw new Error("Escolha um vídeo MP4 ou WebM ou uma imagem JPEG, PNG ou WebP.");
  return (await importarMidia(arquivo, sinal)).arquivo;
}

export async function importarMidia(arquivo, sinal) {
  if (!arquivo.size || !ehMidia(arquivo)) throw new Error("Use uma foto, um vídeo MP4 ou WebM, ou um áudio como MP3 ou WAV.");
  const tipo = sons.has(arquivo.type) ? "audio" : arquivo.type.startsWith("image") ? "imagem" : "video";
  const { capa, segundos } = await validar(arquivo, tipo);
  sinal?.throwIfAborted();
  const id = crypto.randomUUID();
  try {
    const db = await abrir();
    sinal?.throwIfAborted();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("arquivos", "readwrite");
      const cancelar = () => { try { tx.abort(); } catch { /* A transação terminou. */ } };
      sinal?.addEventListener("abort", cancelar, { once: true });
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      const arquivos = tx.objectStore("arquivos");
      arquivos.put(arquivo, id);
      if (capa) arquivos.put(capa, "capa:" + id);
    });
  } catch {
    throw new Error("Não consegui guardar o arquivo neste navegador. Confira o espaço em disco e as permissões.");
  }
  return { arquivo: { id, tipo, nome: arquivo.name.replace(/[\\/\x00-\x1f]/g, "").slice(0, 240) }, segundos };
}

// Usado somente em importações interrompidas, antes que o plano referencie os arquivos.
export async function cancelarImportacao(itens) {
  if (!itens.length) return;
  const db = await abrir();
  const tx = db.transaction("arquivos", "readwrite");
  const arquivos = tx.objectStore("arquivos");
  for (const { arquivo: { id } } of itens) { arquivos.delete(id); arquivos.delete("capa:" + id); }
  await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error); });
}

export async function buscarMidia(id) {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const pedido = db.transaction("arquivos").objectStore("arquivos").get(id);
    pedido.onsuccess = () => resolve(pedido.result);
    pedido.onerror = () => reject(pedido.error);
  });
}
