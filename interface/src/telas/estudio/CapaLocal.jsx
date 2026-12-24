import { memo, useEffect, useState } from "react";
import { buscarMidia } from "../../studio/midiaCenas.js";

// A importação já guarda um quadro pequeno junto ao arquivo no navegador.
// Mostre só esse quadro, inclusive em linhas do tempo com vários trechos.
export default memo(function CapaLocal({ id }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let vivo = true, src;
    setUrl("");
    buscarMidia("capa:" + id).then(blob => {
      if (!vivo || !blob) return;
      src = URL.createObjectURL(blob);
      setUrl(src);
    }).catch(() => {}); // Sem capa neste navegador, permanece o texto da cena.
    return () => { vivo = false; if (src) URL.revokeObjectURL(src); };
  }, [id]);
  return url ? <img src={url} alt="" draggable={false} decoding="async" /> : null;
});
