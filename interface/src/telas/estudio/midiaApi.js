import { studioLabel, tr } from "../../i18n/locale.js";
const base = "/api/studio/midia";
const mensagemFalha = () => (tr("The media server didn’t respond. Make sure the studio is running on this computer."));

export async function requisitarMidia(caminho = "", dados, audio = false) {
  const envio = dados !== undefined;
  const podeGastar = caminho.endsWith("/gerar") || caminho.endsWith("/narrar");
  let resposta;
  try {
    resposta = await fetch(base + caminho, {
      method: envio ? "POST" : "GET", redirect: "error", cache: "no-store", credentials: "same-origin",
      headers: { "X-Estudio-Midia": "1", ...(envio && { "Content-Type": "application/json" }) },
      body: envio ? JSON.stringify(dados) : undefined,
      signal: AbortSignal.timeout(podeGastar ? 125000 : 55000),
    });
    if (resposta.ok) {
      if (!audio) return await resposta.json();
      if (!resposta.headers.get("content-type")?.startsWith("audio/")) throw new Error();
      const arquivo = await resposta.blob();
      if (!arquivo.size) throw new Error();
      return arquivo;
    }
  } catch {
    throw new Error(podeGastar ?
      tr("No confirmation received. Check your provider history before generating again.") : mensagemFalha());
  }
  const erro = await resposta.json().catch(() => null);
  throw new Error(studioLabel(erro?.erro) || (podeGastar ? tr("Check account activity before generating again.") : mensagemFalha()));
}

export const amostraElevenLabs = id => base + "/elevenlabs/amostra/" + encodeURIComponent(id);
export const lerConta = async servico => (await requisitarMidia())[servico];
export const consultarConta = (servico, atualizar) => requisitarMidia("/" + servico + "/conferir", { atualizar });
