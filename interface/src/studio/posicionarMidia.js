// Mesmo relógio do compositor e do ensaio sequencial com mídia sintética.
function pronto(el, evento) {
  return new Promise((ok, falhar) => {
    const fim = e => {
      el.removeEventListener(evento, fim);
      el.removeEventListener("error", fim);
      e.type === "error" ? falhar(Error("MIDIA")) : ok();
    };
    el.addEventListener(evento, fim);
    el.addEventListener("error", fim);
  });
}
export async function posicionar(el, inicio) {
  if (el.tagName === "IMG") return el.decode();
  if (el.error) throw Error("MIDIA");
  if (el.readyState < 2) await pronto(el, "loadeddata");
  if (!Number.isFinite(el.duration) || !el.duration) throw Error("MIDIA");
  // Chromium arredonda o tempo para microssegundos. Na fronteira exata
  // (1/24, por exemplo), o seek podia repetir o quadro anterior e pular
  // um quadro de rolagem. Avance 0,5 ms sem atravessar o fim do clipe.
  const alvo = Math.min(inicio % el.duration + .0005, Math.max(0, el.duration - .000001));
  if (Math.abs(el.currentTime - alvo) > .00001) {
    const acabou = pronto(el, "seeked");
    el.currentTime = alvo;
    await acabou;
  }
  if (el.readyState < 2 || !el.videoWidth || el.error) throw Error("MIDIA");
}
