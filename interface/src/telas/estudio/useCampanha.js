import { tr } from "../../i18n/locale.js";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { fetchAdsState } from "./studioApi.js";

// Só a tela aberta consome o lote. Uma ação da conversa invalida os dados,
// sem desmontar o formulário, mudar o foco ou cancelar prévias em andamento.
export function useCampanha(revisao, receber) {
  const [dados, definir] = useState(null);
  const [erro, setErro] = useState("");
  const [tentativa, tentar] = useState(0);
  const ultimaEdicao = useRef(0);
  const setState = useCallback(mudanca => {
    ultimaEdicao.current++;
    definir(mudanca);
  }, []);
  const aplicar = useEffectEvent(proximos => {
    definir(receber?.(proximos, dados) ?? proximos);
  });
  useEffect(() => {
    let vivo = true;
    setErro("");
    async function atualizar() {
      const inicio = ultimaEdicao.current;
      try {
        const novos = await fetchAdsState();
        if (!vivo) return;
        // Uma confirmação manual mais recente pode ter chegado durante o GET.
        if (inicio !== ultimaEdicao.current) return atualizar();
        aplicar(novos);
      } catch (err) {
        if (vivo) setErro(err?.message || tr("Couldn’t refresh this campaign."));
      }
    }
    atualizar();
    return () => { vivo = false; };
  }, [revisao, tentativa]);
  return { state: dados, setState, loadError: erro, loadState: () => tentar(n => n + 1) };
}
