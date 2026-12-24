import { createHash } from "node:crypto";
import { criarConfirmacoes, FalhaMidia, requisicaoSegura } from "./base.js";

const base = "https://api.elevenlabs.io";
const identificador = s => typeof s === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(s);
const resumo = s => typeof s === "string" ? s.replace(/[\x00-\x1f]/g, " ").slice(0, 130) : "";
const hash = valor => createHash("sha256").update(valor).digest("hex");
const semChave = () => new FalhaMidia(401, "Conecte a ElevenLabs em Vídeo e voz ou na aba Vozes.");
const falhaDeRede = () => new FalhaMidia(502, "Não consegui consultar a ElevenLabs. Verifique a conexão.");
// A CDN também serve MP3 de prévia como text/plain. Confira os bytes antes
// de devolver um MIME de áudio. Nunca repasse HTML ou os cabeçalhos da CDN.
async function audioVerificado(resposta) {
  const maximo = 20 * 1024 * 1024;
  if (!resposta.ok || !resposta.body || Number(resposta.headers.get("content-length")) > maximo) throw falhaDeRede();
  const blocos = [];
  let tamanho = 0;
  for await (const bloco of resposta.body) {
    tamanho += bloco.length;
    if (tamanho > maximo) throw falhaDeRede();
    blocos.push(bloco);
  }
  const b = Buffer.concat(blocos);
  if (b.length < 16) throw falhaDeRede();
  const tipo = b.toString("ascii", 0, 3) === "ID3" || (b[0] === 255 && (b[1] & 0xe0) === 0xe0) ? "audio/mpeg"
    : b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WAVE" ? "audio/wav"
    : b.toString("ascii", 0, 4) === "OggS" ? "audio/ogg" : null;
  if (!tipo) throw falhaDeRede();
  return { bytes: b, tipo };
}
function previaValida(s) {
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" || u.port || u.username || u.password) return;
    if (u.hostname === "storage.googleapis.com" && /^\/eleven[-\w]*\//.test(u.pathname)) return u.href;
    if (/^(?:[\w-]+\.)*elevenlabs\.(?:io|com)$/.test(u.hostname) || /^eleven[-\w]*\.storage\.googleapis\.com$/.test(u.hostname)) return u.href;
  } catch { /* Voz sem amostra pública. */ }
}
async function consultar(rede, chave, caminho, init = {}) {
  if (!chave) throw semChave();
  let r;
  try {
    r = await rede(base + caminho, { ...init, headers: { "xi-api-key": chave, ...init.headers } });
  } catch { throw falhaDeRede(); }
  if (r.ok) return r;
  const erro = await r.json().catch(() => null);
  const motivo = erro?.detail?.status || erro?.detail?.code;
  if (motivo === "quota_exceeded" || r.status === 402) throw new FalhaMidia(402, "Saldo da ElevenLabs insuficiente para esta narração.");
  if (r.status === 429) throw new FalhaMidia(429, "A ElevenLabs pediu uma pausa. Tente mais tarde.");
  if (r.status === 403 || motivo === "missing_permissions") {
    const alvo = caminho.includes("text-to-speech") ? "síntese de voz" : caminho.includes("models") ? "leitura de modelos" :
      caminho.includes("voices") ? "leitura de vozes" : "leitura do usuário";
    throw new FalhaMidia(403, "A chave da ElevenLabs precisa de permissão para " + alvo + ".");
  }
  if (r.status === 401) throw new FalhaMidia(401, "A ElevenLabs recusou a chave. Confira se ela está ativa.");
  if (r.status >= 400 && r.status < 500) throw new FalhaMidia(400, "A ElevenLabs recusou este pedido. Confira a voz e o modelo.");
  throw falhaDeRede();
}

export async function conferirChave(chave, rede = fetch) {
  if (typeof chave !== "string" || !/^[!-~]{12,512}$/.test(chave)) throw new FalhaMidia(401, "Cole a chave completa da ElevenLabs, sem espaços.");
  const enviar = requisicaoSegura(rede);
  let usuario = true;
  try {
    const perfil = await (await consultar(enviar, chave, "/v1/user")).json();
    if (!perfil || typeof perfil !== "object" || Array.isArray(perfil)) throw falhaDeRede();
  } catch (e) {
    if (e.status !== 403) throw e;
    usuario = false;
  }
  const dados = await (await consultar(enviar, chave, "/v2/voices?page_size=1")).json();
  if (!Array.isArray(dados?.voices)) throw falhaDeRede();
  return { usuario, vozes: true };
}

export function criarElevenLabs({ cofre, chaveAmbiente, rede = fetch, relogio = Date.now }) {
  const ler = requisicaoSegura(rede);
  const confirmacoes = criarConfirmacoes(relogio);
  let catalogo, emCurso = false, alterando = false, versao = 0;
  function conferirVersao(inicio) {
    if (alterando || inicio !== versao) throw new FalhaMidia(409, "A conta mudou. Atualize a lista de vozes.");
  }
  async function credencial() {
    const valor = await cofre.ler("elevenlabs");
    if (valor?.desligada) return { fonte: null };
    const chave = valor?.chave || chaveAmbiente;
    return { chave, fonte: valor?.chave ? "windows" : chaveAmbiente ? "ambiente" : null };
  }
  async function situacao() {
    const { fonte, chave } = await credencial();
    return { configurado: !!fonte, fonte, verificado: !!chave && catalogo?.conta === hash(chave) && catalogo.ate > relogio() };
  }
  async function vozes(atualizar = false) {
    const inicio = versao;
    const { chave, fonte } = await credencial();
    conferirVersao(inicio);
    if (!chave) throw semChave();
    const conta = hash(chave);
    if (!atualizar && catalogo?.conta === conta && catalogo.ate > relogio()) return catalogo.publico;
    const lista = new Map(), amostras = new Map();
    let pagina, mais = false;
    for (let n = 0; n < 10; n++) {
      const q = new URLSearchParams({ page_size: "100" });
      if (pagina) q.set("next_page_token", pagina);
      const dados = await (await consultar(ler, chave, "/v2/voices?" + q)).json();
      if (!Array.isArray(dados.voices)) throw falhaDeRede();
      for (const v of dados.voices) {
        if (!identificador(v?.voice_id)) continue;
        const id = v.voice_id;
        const url = previaValida(v.preview_url);
        if (url) amostras.set(id, url);
        const lang = resumo(v.labels?.language) || resumo(v.verified_languages?.[0]?.language);
        const perfil = [lang, resumo(v.labels?.accent), resumo(v.labels?.use_case)].filter(Boolean).join(" · ");
        lista.set(id, { id, name: resumo(v.name) || "Voz sem nome", motor: "ElevenLabs",
          perfil: perfil || "Voz da sua conta", lang, custo: "Consome créditos ao narrar", real: true, amostra: !!url });
      }
      mais = !!dados.has_more;
      if (!mais || !dados.next_page_token || dados.next_page_token === pagina) break;
      pagina = dados.next_page_token;
    }
    const publico = { vozes: [...lista.values()], mais, fonte };
    conferirVersao(inicio);
    catalogo = { publico, conta, amostras, lista, ate: relogio() + 300_000 };
    return publico;
  }
  async function amostra(id) {
    await vozes();
    const url = catalogo.amostras.get(id);
    if (!url) throw new FalhaMidia(404, "Esta voz não possui amostra disponível.");
    // O servidor de mídia nunca recebe a chave de API, nem um endereço vindo do navegador.
    return audioVerificado(await ler(url));
  }
  async function modelos() {
    const { chave } = await credencial();
    const dados = await (await consultar(ler, chave, "/v1/models")).json();
    if (!Array.isArray(dados)) throw falhaDeRede();
    return dados.filter(m => m.can_do_text_to_speech && identificador(m.model_id) &&
      (!m.languages?.length || m.languages.some(l => /^pt(?:-|$)/i.test(l.language_id))))
      .map(m => ({ id: m.model_id, nome: resumo(m.name) || m.model_id }));
  }
  async function preparar({ voz, modelo, texto } = {}) {
    const inicio = versao;
    if (!identificador(voz) || !identificador(modelo) || typeof texto !== "string" || !texto.trim() || texto.length > 2500)
      throw new FalhaMidia(400, "Escolha a voz, o modelo e um texto de até 2.500 caracteres.");
    await vozes();
    const v = catalogo.lista.get(voz), m = (await modelos()).find(m => m.id === modelo);
    conferirVersao(inicio);
    if (!v || !m) throw new FalhaMidia(400, "Escolha uma voz e um modelo disponíveis na conta.");
    const id = confirmacoes.reservar({ conta: catalogo.conta, voz, modelo, texto: texto.trim() });
    return { id, voz: v.name, modelo: m.nome, caracteres: [...texto.trim()].length };
  }
  async function narrar(pedido) {
    if (emCurso || alterando) throw new FalhaMidia(409, "Aguarde a operação em andamento na ElevenLabs.");
    const item = confirmacoes.consumir(pedido);
    emCurso = true;
    try {
      const { chave } = await credencial();
      if (!chave || hash(chave) !== item.conta) throw new FalhaMidia(409, "A conta mudou. Revise a voz antes de gerar.");
      const r = await consultar(requisicaoSegura(rede, 105_000), chave,
        "/v1/text-to-speech/" + item.voz + "?output_format=mp3_44100_128", {
          method: "POST", headers: { "Content-Type": "application/json", Accept: "audio/mpeg" },
          body: JSON.stringify({ text: item.texto, model_id: item.modelo }),
        });
      return await audioVerificado(r);
    } catch (e) {
      if (e instanceof FalhaMidia && e.status < 500) throw e;
      throw new FalhaMidia(502, "Resultado incerto. Confira o histórico da ElevenLabs antes de gerar novamente.");
    } finally { emCurso = false; }
  }
  async function alterarConta(gravar) {
    if (emCurso || alterando) throw new FalhaMidia(409, "Aguarde a operação em andamento na ElevenLabs.");
    alterando = true;
    try {
      await gravar();
      versao++;
      catalogo = undefined;
      confirmacoes.limpar();
    } finally { alterando = false; }
  }
  async function conectar(chave) {
    await alterarConta(async () => {
      // Verifique o acesso ao catálogo antes da troca atômica no cofre.
      await conferirChave(chave, rede);
      try { await cofre.salvar("elevenlabs", { chave }); }
      catch { throw new FalhaMidia(503, "Não consegui salvar a chave no cofre do sistema. Desbloqueie o cofre e tente novamente."); }
    });
    return { configurado: true, fonte: "windows", verificado: true };
  }
  async function remover() {
    await alterarConta(async () => {
      // Desconectar também desativa a alternativa legada, sem editar o ambiente do PC.
      if (chaveAmbiente) await cofre.salvar("elevenlabs", { desligada: true });
      else await cofre.remover("elevenlabs");
    });
    return { configurado: false, fonte: null, verificado: false };
  }
  return { situacao, conectar, vozes, modelos, amostra, preparar, narrar, remover };
}
