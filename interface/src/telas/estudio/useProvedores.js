import { tr } from "../../i18n/locale.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { alterarPerfil, atualizarPrograma, cancelarLogin, desconectarIa, entrarNaIa, lerIas, mensagemDeErro, salvarConfigIas } from "./studioApi.js";
import { contaPronta } from "../../studio/conversaEstado.js";

export function useProvedores() {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");
  const [aviso, avisar] = useState("");
  const [espera, aguardar] = useState(null);
  const [ocupado, ocupar] = useState(false);
  const trava = useRef(false);
  const revisao = useRef(0);
  const carregar = useCallback(async (forcar = false) => {
    const n = ++revisao.current;
    const r = await lerIas(forcar);
    if (n === revisao.current) setDados(r);
    return r;
  }, []);
  useEffect(() => {
    let ativa = true;
    carregar().then(r => { if (ativa && r.login) aguardar({ id: r.login }); })
      .catch(e => { if (ativa) setErro(mensagemDeErro(e)); });
    return () => { ativa = false; revisao.current++; };
  }, [carregar]);
  useEffect(() => {
    if (!espera) return;
    let ativa = true, timer, n = 0;
    const verificar = async () => {
      try {
        const r = await lerIas(espera.manual ? espera.id : false);
        if (!ativa) return;
        if (r.login === espera.id || (espera.manual && !contaPronta(r, espera.id) && n++ < 60)) {
          timer = setTimeout(verificar, 1800);
          return;
        }
        aguardar(null);
        setDados(r);
        if (r.ultimoLogin?.id === espera.id && !r.ultimoLogin.ok) setErro(tr("Sign-in incomplete. Check the account before trying again."));
        else if (contaPronta(r, espera.id)) avisar(tr("Account connected."));
        else setErro(tr("The app hasn’t confirmed the account yet. Refresh after signing in."));
        window.dispatchEvent(new Event("estudio-contas"));
      } catch (e) {
        if (ativa) { setErro(mensagemDeErro(e)); aguardar(null); }
      }
    };
    timer = setTimeout(verificar, 1200);
    return () => { ativa = false; clearTimeout(timer); };
  }, [espera]);
  useEffect(() => {
    if (!aviso) return;
    const timer = setTimeout(() => avisar(""), 4200);
    return () => clearTimeout(timer);
  }, [aviso]);

  async function executar(acao) {
    if (trava.current) return false;
    trava.current = true;
    ocupar(true);
    setErro("");
    avisar("");
    try { await acao(); return true; }
    catch (e) { setErro(mensagemDeErro(e)); return false; }
    finally { trava.current = false; ocupar(false); }
  }
  const atualizar = (alvo = true) => executar(async () => {
    const r = await carregar(alvo);
    if (r.login) aguardar({ id: r.login });
    else avisar(alvo === true ? tr("Connections checked.") : tr("Account verified."));
    window.dispatchEvent(new Event("estudio-contas"));
  });
  const atualizarRuntime = p => executar(async () => {
    try {
      const { antes, depois } = await atualizarPrograma(p.id, p.versao);
      avisar(antes === depois ? tr("The app kept version ") + depois + "." : tr("Updated to version ") + depois + ".");
    } finally { await carregar(p.id); }
  });
  const salvar = campos => executar(async () => {
    const { config, defaultEnglish } = await salvarConfigIas(campos);
    setDados(d => ({ ...d, config, defaultEnglish }));
    avisar(tr("Settings saved."));
  });
  const editar = (id, campos) => executar(async () => {
    await alterarPerfil("editar", id, campos);
    await carregar();
    avisar(campos.ativo === false ? tr("Profile paused.") : campos.ativo ? tr("Profile resumed.") : tr("Profile saved."));
  });
  async function login(id, trocar = false, dispositivo = false) {
    const r = await entrarNaIa(id, trocar, dispositivo);
    if (r.aguardando) aguardar({ ...r, id });
    else {
      const estado = await carregar();
      if (!contaPronta(estado, id)) throw new Error(tr("Account unconfirmed. Check the connection."));
      avisar(tr("Account connected."));
    }
  }
  const conectar = (id, trocar, dispositivo) => executar(() => login(id, trocar, dispositivo));
  const interromper = () => executar(async () => {
    if (!espera.manual) await cancelarLogin(espera.id);
    aguardar(null);
    await carregar();
  });
  const adicionar = (op, fechar) => executar(async () => {
    let id = op.id;
    if (!id) id = (await alterarPerfil("criar", op.tipo, op.campos, op.conectar)).id;
    else if (Object.keys(op.campos).length) await alterarPerfil("editar", id, op.campos);
    fechar();
    const r = await carregar();
    const novo = r.ias.find(p => p.id === id);
    if (!op.conectar || contaPronta(r, id)) { avisar(op.conectar ? tr("Account connected.") : tr("Profile saved.")); return; }
    if (novo?.instalada === false) { avisar(tr("Profile saved. Install the official app to connect.")); return; }
    await login(id, false, op.dispositivo);
  });
  const desligar = (id, global) => executar(async () => {
    try { await desconectarIa(id, global); avisar(global ? tr("Signed out of the app.") : tr("Account disconnected from FrameAnything.")); }
    finally { await carregar(); }
  });
  const remover = id => executar(async () => {
    await alterarPerfil("remover", id);
    await carregar();
    avisar(tr("Profile removed from the studio."));
  });
  return { dados, erro, setErro, aviso, espera, ocupado, bloqueado: ocupado || !!espera,
    atualizar, atualizarRuntime, salvar, editar, conectar, interromper, adicionar, desligar, remover };
}
