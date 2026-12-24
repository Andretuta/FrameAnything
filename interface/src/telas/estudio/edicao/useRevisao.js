import { tr } from "../../../i18n/locale.js";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { abrirMontagem, aplicarMontagem, lerProposta, mensagemDeErro, preverEstilo } from "../studioApi.js";
import { duracao, montagemValida, MAX_CENAS, textoCena } from "../../../studio/montagem.js";
import { ajustarDuracao, novaCena, pontoValido } from "../../../studio/revisao.js";
import { cancelarImportacao, ehMidia, importarMidia } from "../../../studio/midiaCenas.js";

const chaveLegada = "estudio.montagem.rascunho.v1";
const titulo = f => f.tipo==="imagem" ? tr("Image") : tr("Video");
const posicao = (plano, t) => {
  if (!Number.isFinite(t)) return 0;
  const valor = plano.cenas.some(c => c.composicao) ? t : Number(t.toFixed(2));
  return Math.max(0, Math.min(duracao(plano.cenas), valor));
};
function composicaoMudou(antes, depois) {
  if (!antes || !depois || antes === depois) return false;
  const originais = new Map(antes.cenas.map(c => [c.id, c.composicao]));
  return depois.cenas.some(c => c.composicao && JSON.stringify(c.composicao) !== JSON.stringify(originais.get(c.id)));
}
const momento = s => ({ plano:s.plano, nome:s.nome, tempo:s.tempo, ponto:s.ponto, metas:s.metas });
const aberta = (ficha, metas) => ({ ficha, nome:ficha.nome, plano:ficha.plano, tempo:0, ponto:null,
  metas, antes:[], depois:[], comparar:false, referencia:null });
const alterado = s => !!s && ((s.ficha.id === "novo" && !s.ficha.producaoId) || s.ficha.nome !== s.nome || s.ficha.plano !== s.plano);
// Todos os vídeos ainda sem ID usam "novo". A comparação precisa também
// reconhecer o conteúdo, para não sobrepor um rascunho sem relação.
function mesmaEdicao(a, b) {
  return a.nome.trim() === b.nome && ["receitaId","formato","cenas","visual","trilha","volumeTrilha"]
    .every(k => JSON.stringify(a.plano[k]) === JSON.stringify(b.plano[k]));
}
function lerLocal(chave) {
  if (!chave) return null;
  try {
    if (!sessionStorage.getItem(chave) && sessionStorage.getItem(chaveLegada)) {
      sessionStorage.setItem(chave, sessionStorage.getItem(chaveLegada));
      sessionStorage.removeItem(chaveLegada);
    }
    const s = JSON.parse(sessionStorage.getItem(chave));
    if (!s?.ficha?.versao || !s.ficha.roteiro?.typography || !s.ficha.roteiro?.layout ||
        !Array.isArray(s.ficha.historico) || typeof s.nome!=="string" || !Number.isFinite(s.tempo) ||
        !montagemValida(s.plano) || !montagemValida(s.ficha.plano)) return null;
    const plano = JSON.stringify(s.ficha.plano) === JSON.stringify(s.plano) ? s.ficha.plano : s.plano;
    return { ...aberta(s.ficha,s.metas), plano, nome:s.nome, tempo:posicao(s.plano,s.tempo),
      ponto:pontoValido(s.ponto,s.plano) ? s.ponto : null };
  } catch { /* Sem armazenamento da sessão. */ }
  return null;
}
function guardarLocal(s, chave) {
  if (!chave) return false;
  try {
    if (!alterado(s)) sessionStorage.removeItem(chave);
    else sessionStorage.setItem(chave, JSON.stringify({ ficha:s.ficha, ...momento(s) }));
    return true;
  } catch { return false; }
}
function revisar(s, patch, agrupar) {
  const plano = patch.plano ?? s.plano;
  const tempo = posicao(plano, patch.tempo ?? s.tempo);
  const ponto = Object.hasOwn(patch,"ponto") ? patch.ponto : s.ponto;
  return { ...s, ...patch, tempo, ponto: pontoValido(ponto, plano) ? ponto : null,
    antes:agrupar ? s.antes : [...s.antes.slice(-39), momento(s)], depois:[] };
}

// Uma alteração de slider ou um bloco de digitação ocupa um único passo.
// Navegar, buscar um instante ou mover o divisor não produz versões.
export function useRevisao({ bloqueado, aoAbrir, caixa, conversaId, somenteLeitura = false, readOnly = false, motion, recursosProducao }) {
  const chave = conversaId ? chaveLegada + "." + conversaId : null;
  const [s, set] = useState(null);
  const [restaurada, registrar] = useState(null);
  const [ocupado, ocupar] = useState(false);
  const [erro, falhar] = useState("");
  const [aviso, avisar] = useState("");
  const [lista, listar] = useState(false);
  const [compacta, alternar] = useState("mesa");
  const [conflito, conflitoEm] = useState(false);
  const [confirmacao, confirmar] = useState(null);
  const [temporario, temporaria] = useState(false);
  const controle = useRef(null);
  const ultimo = useRef({});
  const leitura = Boolean(somenteLeitura || readOnly);
  const motionAtivo = motion !== undefined ? motion : recursosProducao?.motion;
  const bloqueio = bloqueado || ocupado;
  const sujo = alterado(s);

  useEffect(() => () => controle.current?.abort(), []);
  // Na primeira abertura o id chega depois do campo de mensagem. Restaure a
  // montagem antes de gravar, para não apagar a cópia da sessão com um vazio.
  useLayoutEffect(() => {
    if (!chave) return;
    const salva = lerLocal(chave);
    if (salva) {
      set(atual => atual ?? salva);
      if (caixa.current && document.activeElement === caixa.current) alternar("chat");
    }
    registrar(chave);
  }, [chave, caixa]);
  useEffect(() => {
    if (chave !== restaurada) return;
    temporaria(!guardarLocal(s, chave) && sujo);
    if (!sujo) return;
    const aoSair = e => {
      if (!guardarLocal(s, chave)) { e.preventDefault(); e.returnValue = ""; }
    };
    window.addEventListener("pagehide", aoSair);
    window.addEventListener("beforeunload", aoSair);
    return () => { window.removeEventListener("pagehide", aoSair); window.removeEventListener("beforeunload", aoSair); };
  }, [s, sujo, chave, restaurada]);

  function mudar(patch, grupo) {
    if (bloqueio || leitura) return;
    const agora = Date.now();
    const junto = grupo && grupo === ultimo.current.grupo && agora - ultimo.current.quando < 650;
    ultimo.current = { grupo, quando: agora };
    avisar(""); falhar("");
    set(anterior => {
      if (!anterior) return anterior;
      if (motionAtivo === false && patch.plano && composicaoMudou(anterior.plano, patch.plano)) return anterior;
      return revisar(anterior, patch, junto);
    });
  }
  function voltar(refazer = false) {
    if (bloqueio || leitura) return;
    ultimo.current = {};
    set(a => {
      const [de, para] = refazer ? ["depois","antes"] : ["antes","depois"];
      if (!a[de].length) return a;
      return { ...a, ...a[de].at(-1), [de]:a[de].slice(0,-1), [para]:[...a[para], momento(a)], comparar:false, referencia:null };
    });
    avisar(""); falhar("");
  }
  function posicionar(tempo, ponto = null) {
    ultimo.current = {};
    set(a => a && ({ ...a, tempo:posicao(a.plano,tempo), ponto }));
  }
  function conversa() {
    alternar("chat");
    requestAnimationFrame(() => caixa.current?.focus());
  }
  async function executar(fn, salvando = false) {
    if (controle.current || bloqueado) return;
    const c = new AbortController();
    controle.current = c;
    ocupar(true); falhar(""); avisar("");
    try { await fn(c.signal); }
    catch (erro) {
      if (!c.signal.aborted) {
        falhar(mensagemDeErro(erro));
        if (salvando && erro.code === "EDIT_CONFLICT") conflitoEm(true);
      }
    } finally { ocupar(false); controle.current = null; }
  }
  function iniciar(proxima) {
    ultimo.current = {};
    aoAbrir(); set(proxima); listar(false); alternar("mesa"); conflitoEm(false);
  }
  function substituir(acao) {
    if (sujo) confirmar({ acao });
    else acao();
  }
  function fechar() {
    substituir(() => { set(null); falhar(""); avisar(""); conflitoEm(false); conversa(); });
  }
  function abrir(id, metas, versao) {
    if (sujo && s?.ficha.id === id && id !== "novo" && !conflito) { listar(false); alternar("mesa"); return; }
    listar(false);
    substituir(() => executar(async () => {
      const ficha = await abrirMontagem(id);
      if (versao && ficha.versao !== versao) throw new Error(tr("This option changed. Select the current version."));
      const nova = aberta(ficha, metas);
      if (id === "novo") {
        nova.nome = tr("2D animation");
        const segundos = metas?.segundos <= 180 ? metas.segundos : 5;
        nova.plano = { ...nova.plano, formato:metas?.formato || nova.plano.formato,
          cenas:[novaCena({ id:"c1", nome:tr("Drawing"), fonte:"arte", desenho:"xicara", segundos })] };
        nova.ficha = { ...ficha, plano:nova.plano, nome:nova.nome };
      }
      iniciar(nova);
    }));
  }
  function dados() {
    return { id:s.ficha.id, versao:s.ficha.versao, plano:s.plano, nome:s.nome.trim() || s.ficha.nome,
      tempo:s.tempo, ponto:s.ponto };
  }
  function aplicar(aprovar, copia = false, depois) {
    if (leitura) return;
    return executar(async () => {
      const entrada = dados();
      if (copia) {
        const nova = await abrirMontagem("novo");
        const cenas = s.plano.cenas.map(c => ({ ...c, texto:textoCena(c, s.ficha.roteiro).slice(0,350), campo:"livre" }));
        Object.assign(entrada, { id:nova.id, versao:nova.versao, plano:{ ...s.plano, cenas, instancia:nova.plano.instancia },
          nome:(entrada.nome.slice(0,188) + tr(" · Copy")) });
      }
      const { producaoId, revisao } = s.ficha;
      const origem = producaoId && !copia ? { conversaId, producao: { producaoId, revisao } } : undefined;
      const ficha = await aplicarMontagem(entrada, aprovar, origem);
      iniciar({ ...aberta(ficha,s.metas), tempo:s.tempo });
      avisar(ficha.roteiro.code + (aprovar ? tr(" approved in the campaign.") : tr(" saved in the campaign.")));
      depois?.(ficha);
    },true);
  }
  // Uma prévia da produção pode sair da lista de propostas curtas. Ela tem
  // revisão própria e nunca usa o atalho de salvar uma edição manual.
  function abrirProducao(registro, copiaManual = false) {
    substituir(() => executar(async () => {
      const { entrada, anterior, producaoId, revisao } = registro;
      const nova = await abrirMontagem("novo");
      if (entrada.id !== "novo" || entrada.versao !== nova.versao) throw new Error(tr("This edit changed. Request the adjustment again on the current version."));
      const dados = aberta({ ...nova, plano:entrada.plano, nome:entrada.nome, producaoId, revisao, copiaManual }, {});
      if (anterior) {
        const antiga = anterior.entrada.plano;
        // Abrir no centro da primeira cena que mudou torna o corte comparável de imediato.
        const indice = entrada.plano.cenas.findIndex((c,i) => JSON.stringify(c) !== JSON.stringify(antiga.cenas[i]));
        if (indice >= 0) dados.tempo = duracao(entrada.plano.cenas.slice(0,indice)) + entrada.plano.cenas[indice].segundos / 2;
        Object.assign(dados, { referencia:antiga, original:momento(anterior.entrada), comparar:true });
      }
      iniciar(dados);
    }));
  }
  async function proposta(mensagem) {
    await executar(async () => {
      const p = await lerProposta(mensagem.id);
      const mesma = p.id === s?.ficha.id && p.versao === s.ficha.versao && (!p.origem || mesmaEdicao(s,p.origem));
      const ficha = await abrirMontagem(p.id);
      if (ficha.versao !== p.versao) throw new Error(tr("This edit changed. Request the adjustment again on the current version."));
      if (mensagem.proposta.nova) {
        substituir(() => iniciar(aberta({ ...ficha, plano:p.plano, nome:p.nome },mensagem.metas)));
        return;
      }
      const origem = mesma ? s : aberta(ficha, mensagem.metas);
      if (!mesma && p.origem) {
        if (!mesmaEdicao(ficha, p.origem)) origem.plano = p.origem.plano;
        origem.nome = p.origem.nome;
        origem.ponto = p.origem.ponto;
        origem.tempo = p.origem.tempo;
      }
      const exibir = () => iniciar(revisar(origem,{ plano:p.plano, nome:p.nome, tempo:p.tempo, ponto:p.ponto,
        referencia:origem.plano, original:momento(origem), comparar:true, metas:{ ...origem.metas, ...mensagem.metas } }));
      if (mesma) exibir(); else substituir(exibir);
    });
  }
  function experimentar(receitaId, alvo) {
    if (leitura) return;
    return executar(async () => {
      let plano=await preverEstilo(dados(),receitaId);
      if(alvo?.formato)plano.formato=alvo.formato;
      if(alvo?.segundos)plano=ajustarDuracao(plano,alvo.segundos);
      iniciar(revisar(s,{plano,referencia:s.plano,original:momento(s),comparar:true}));
      avisar(tr("Trying style · ")+plano.nome);
    });
  }
  async function importar(files, alvo) {
    if (leitura || !files.length) return;
    await executar(async signal => {
      if (files.some(f => !ehMidia(f))) throw new Error(tr("Choose MP4 or WebM videos, JPEG, PNG or WebP photos, or audio. Send text separately."));
      const audios = files.filter(f => f.type.startsWith("audio/")).length;
      const destino = s ?? aberta(await abrirMontagem("novo"), {});
      const m = destino.plano;
      if (m.cenas.some(c => c.composicao)) throw new Error(tr("This animation uses drawings only. You can edit captions, timing and effects."));
      const novos = files.length - audios;
      if (audios > 1 || (alvo && (files.length !== 1 || audios))) throw new Error(tr("Choose one soundtrack or one file per scene slot."));
      if (!alvo && novos + (s ? m.cenas.length : 0) > MAX_CENAS) throw new Error(tr("Each edit supports up to 30 scenes."));
      const itens = [];
      try {
        for (const f of files) itens.push(await importarMidia(f,signal));
        signal.throwIfAborted();
        const fotos = itens.filter(i => i.arquivo.tipo !== "audio");
        const som = itens.find(i => i.arquivo.tipo === "audio");
        const plano = { ...m, ...(som && { trilha:som.arquivo }) };
        if (alvo) {
          plano.cenas = m.cenas.map(c => c.id === alvo.id ? { ...c, [alvo.campo]:fotos[0].arquivo, inicio:0 } : c);
        } else if (fotos.length) {
          plano.cenas = [...(s ? m.cenas : []), ...fotos.map(({ arquivo, segundos }) =>
            novaCena({ nome:titulo(arquivo), arquivo, segundos:segundos ? Math.max(.5,Math.min(180,Math.round(segundos*100)/100)) : 3 }))];
        }
        const tempo = s && !alvo && novos ? duracao(m.cenas) : destino.tempo;
        if (s) iniciar(revisar(destino, { plano, tempo, ponto:null }));
        else iniciar(aberta({ ...destino.ficha, plano, nome:tr("Freeform edit") }, {}));
        avisar(tr("Local media. The assistant receives the script and file types."));
      } catch (e) {
        await cancelarImportacao(itens).catch(() => {});
        throw e;
      }
    });
  }
  return { s, set, ocupado, bloqueio, somenteLeitura: leitura, motion: motionAtivo, erro, aviso, temporario, sujo, lista, listar, compacta, alternar, confirmar, confirmacao, conflito,
    abrir, abrirProducao, importar, aplicar, mudar, voltar, posicionar, dados, fechar, conversa, proposta, avisar, falhar, experimentar };
}
