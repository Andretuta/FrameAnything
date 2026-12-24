export function juntarMudancas(a, b) {
  const resultado = { ...a, ...b };
  for (const grupo of ["typography", "layout", "voice", "audio"]) {
    if (b?.[grupo]) resultado[grupo] = { ...a?.[grupo], ...b[grupo] };
  }
  return resultado;
}

// A fila vive além da tela. Mudar de variação não mistura os envios nem descarta uma falha.
export function criarFilaEdicao(salvar, espera = 220) {
  const filas = new Map();
  const ouvintes = new Map();
  const avisar = (id, evento) => ouvintes.get(id)?.(evento);
  function pendente(id) {
    const f = filas.get(id);
    return f ? juntarMudancas(f.enviado, f.pendente) : null;
  }
  function assinar(id, fn) {
    ouvintes.set(id, fn);
    const f = filas.get(id);
    fn({ salvando: !!f && !f.erro, erro: !!f?.erro });
    return () => { if (ouvintes.get(id) === fn) ouvintes.delete(id); };
  }
  function editar(id, mudancas) {
    const f = filas.get(id) ?? {};
    filas.set(id, f);
    f.erro = false;
    f.pendente = juntarMudancas(f.pendente, mudancas);
    clearTimeout(f.timer);
    f.timer = setTimeout(() => enviar(id), espera);
    avisar(id, { salvando: true });
  }
  async function esvaziar(id, f) {
    let resultado;
    while (f.pendente) {
      clearTimeout(f.timer);
      f.enviado = f.pendente;
      f.pendente = null;
      try {
        resultado = await salvar(id, f.enviado);
      } catch {
        clearTimeout(f.timer);
        f.pendente = juntarMudancas(f.enviado, f.pendente);
        f.enviado = null;
        f.erro = f.falhou = true;
        avisar(id, { salvando: false, erro: true });
        return false;
      }
      f.enviado = null;
    }
    filas.delete(id);
    avisar(id, { salvando: false, state: resultado?.state });
    return true;
  }
  function enviar(id) {
    const f = filas.get(id);
    if (!f) return Promise.resolve(true);
    if (f.emCurso) return f.emCurso;
    avisar(id, { salvando: true });
    f.emCurso = esvaziar(id, f).finally(() => { f.emCurso = null; });
    return f.emCurso;
  }
  async function enviarTudo() {
    const resultados = await Promise.all([...filas.keys()].map(enviar));
    if (resultados.includes(false)) throw new Error("Há edições que ainda não consegui salvar. Tente de novo no editor.");
  }
  // Editar de novo apaga "erro", mas a edição que falhou só está salva quando a fila esvazia.
  const temErro = () => [...filas.values()].some(f => f.falhou);
  return { editar, enviar, enviarTudo, pendente, assinar, temErro };
}
