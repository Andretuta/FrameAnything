import fs from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { tmpdir } from "node:os";
import { argsClaude, estadoClaude, modelosClaude, traduzirClaude } from "./claude.js";
import { argsCodex, detalhesCodex, estadoCodex, modelosCodex, traduzirCodex } from "./codex.js";
import { estadoGemini, modelosGemini, rodarGemini } from "./gemini.js";
import { criarContas, nomes, selecaoValida } from "./contas.js";
import { binarios, criarPerfis, programas, tipoDe } from "./perfis.js";
import { canalBriefing, protocoloBriefing } from "./briefingTexto.js";
import { adicionais } from "./outros.js";
import { atualizarRuntime, gerenciavel } from "./runtime.js";
import { criarLogin, sairDoPrograma as sairOficial } from "./login.js";
import { ambienteDaCli, versaoDe } from "./ambiente.js";
import { revisarClaude, tarefa as tarefaVisual, entradaDeRevisaoValida } from "./revisaoVisual.js";
import { revisarGemini } from "./revisaoVisualGemini.js";
import { revisarCodex } from "./revisaoVisualCodex.js";
import { ErroIa, rodarCli } from "./rodar.js";
import { indiceDeSkills, instrucoesDoTurno, orientarAutoria, orientarMotores } from "./skills.js";

const english = fs.readFileSync(path.join(import.meta.dirname, "instrucoes.en.md"), "utf8");
const padrao = fs.readFileSync(path.join(import.meta.dirname, "instrucoes.md"), "utf8");
// Versões antigas gravavam o prompt padrão como se fosse personalizado.
// Só migre cópias integrais dos padrões anteriores, inclusive em instalações com CRLF.
const padroesAnteriores = new Set([
  "0e8ea59c133bf6031eec48b29d242baf8ae24aa16faee58ade1d8999b8cbca08", // Antes da gravação Cinetic
  "56ec2946388cf89a1e14317ed07812f4a87c30f06b72da8e51a9b6d43b305b86", // d681598
  "fba84571e8c8d283d2f6075e344a50557550727fc8b269a4a44d461cb1c32d8b", // 0bea032
  "149238e8ec8b7b4c0c6763f860b2b0e476d2a6df64b5706c2c9c3f52e64c5383", // 871387f
  "2b04356c14b5eb68c1b9904bced3370a08f5eefc05a2c2c0d8a648f31b6941b0", // e59bb1c
  "3330af248038be8429470698c10de71370a6980f743d2027cb9c5fde341a031c", // 2df3304, antes da produção por pedido
  "e9a2ef7716995e2de463e89fd56c08db9bd529cb06598588369fadfe2b338dbc", // 083d428, antes de aplicar_skill (02.4)
  "8aa3583ea2319f0ddbc177fe0f9849de297a06fb3650e9dde65e28a47705709d", // 3f65fd8, antes da correção do id de revisão
  "46503ed584ddaa6cf6e8a9313a817babc546bc0d401b849da0b69ff5579270b5", // d3a0c48, antes de programar_cena (03.5)
  "995fb039aed126958f515cae5bf2d62885753f8cfe20d30bda93ccda6a85f09f", // Antes da seleção de referências pela IA
  "12b4f71c7d44e5464cd0189767f720d3ad587d03e75d8e24865d0b2c78242967", // 46a64cc, antes do teto de 96 formas
]);
export { padroesAnteriores };
const executaveis = {
  ...adicionais,
  claude: { revisar: revisarClaude, versao: versaoDe, estado: estadoClaude, modelos: modelosClaude, args: argsClaude, traduzir: traduzirClaude, cmd: "claude" },
  codex: { revisar: revisarCodex,
    versao: versaoDe, estado: estadoCodex, detalhes: detalhesCodex, modelos: modelosCodex, args: argsCodex, traduzir: traduzirCodex, cmd: "codex" },
  gemini: { revisar: revisarGemini,
    versao: versaoDe, estado: estadoGemini, modelos: modelosGemini, rodar: rodarGemini },
};
const chaveDisponivel = () => !!process.env.ANTHROPIC_API_KEY?.trim();
const nome = id => nomes[id];
const objeto = x => x && typeof x === "object" && !Array.isArray(x);
const exigir = (condicao, mensagem) => { if (!condicao) throw new Error(mensagem); };

function validar(atual, parcial) {
  exigir(objeto(parcial) && Object.keys(parcial).every(k =>
    ["ordem", "claude", "codex", "instrucoes", "restaurarInstrucoes"].includes(k)), "Configuração desconhecida.");
  const nova = structuredClone(atual);
  if ("ordem" in parcial) {
    const ordem = parcial.ordem;
    exigir(Array.isArray(ordem) && ordem.length === 2 && ordem.includes("claude") && ordem.includes("codex"), "Escolha qual IA vem primeiro.");
    nova.ordem = [...ordem];
  }
  if ("instrucoes" in parcial) {
    exigir(typeof parcial.instrucoes === "string" && parcial.instrucoes.trim() && parcial.instrucoes.length <= 8000,
      "As instruções precisam ter de 1 a 8000 caracteres.");
    nova.instrucoes = parcial.instrucoes;
  }
  if (parcial.restaurarInstrucoes === true) nova.instrucoes = padrao;
  for (const id of nova.ordem) {
    if (!(id in parcial)) continue;
    const dados = parcial[id];
    exigir(objeto(dados) && Object.keys(dados).every(k => Object.hasOwn(atual[id], k)), "Opção de IA inválida.");
    const op = { ...atual[id], ...dados };
    exigir(typeof op.modelo === "string" && /^([a-zA-Z0-9][a-zA-Z0-9._:/-]{0,79})?$/.test(op.modelo), "Nome de modelo inválido.");
    const esforcos = ["", "low", "medium", "high"];
    if (id === "claude") {
      esforcos.push("xhigh", "max");
      exigir(["conta", "chave"].includes(op.acesso), "Escolha conta ou chave.");
      exigir(op.acesso !== "chave" || chaveDisponivel(), "Não há uma chave do Claude configurada no servidor.");
    }
    exigir(esforcos.includes(op.esforco), "Nível de esforço inválido para " + nome(id) + ".");
    nova[id] = op;
  }
  return nova;
}

export function criarIa({ pastaDados, urlEstudio, adaptadores = executaveis, iniciarLogin, sairDoPrograma, aoAutenticar, skillsVideo,
  atualizarPrograma = adaptadores === executaveis ? atualizarRuntime : null } = {}) {
  let config = {
    ordem: ["claude", "codex"],
    claude: { modelo: "", esforco: "", acesso: "conta" },
    codex: { modelo: "", esforco: "" },
    instrucoes: padrao,
  };
  // Uma recusa vale só para este perfil/modelo/versão até reiniciar o estúdio.
  const semPrograma = new Set();
  let pasta, temporaria, gravado;
  let desligadas = [];
  const lerConfig = () => structuredClone(config);
  function gravar(base, partes = {}, ferramentas = [], textoSomente = false) {
    // O campo pessoal continua editável e independente do catálogo. Este
    // apêndice nunca entra em estudio.json nem consome os 8.000 caracteres.
    const consultaLivre = !textoSomente && (partes.referencias === "automaticas" || partes.referencias === undefined);
    const indice = consultaLivre ? indiceDeSkills(skillsVideo, partes.idioma).texto : "";
    const bloco = instrucoesDoTurno(partes, ferramentas, textoSomente);
    const texto = [base, bloco, indice].filter(Boolean).join("\n\n");
    if (gravado === texto) return texto;
    if (!pasta) {
      if (!pastaDados) temporaria = fs.mkdtempSync(path.join(tmpdir(), "estudio-ia-"));
      // Mantém ia/ e perfis/ na mesma raiz privada, inclusive sem persistência.
      pasta = path.resolve(pastaDados || temporaria, "ia");
    }
    fs.mkdirSync(pasta, { recursive: true });
    for (const nome of ["instrucoes.md", "AGENTS.md"]) {
      fs.writeFileSync(path.join(pasta, nome), texto, { encoding: "utf8", mode: 0o600 });
    }
    gravado = texto;
    return texto;
  }
  if (pastaDados) gravar(config.instrucoes);
  function diretorio() {
    if (!pasta) gravar(config.instrucoes);
    return pasta;
  }
  const iniciais = adaptadores !== executaveis ? Object.keys(adaptadores) :
    ["codex", "claude", "opencode", "gemini", "kiro"].filter(tipo =>
      ["codex", "claude", "gemini"].includes(tipo) || binarios(tipo).length);
  const perfis = criarPerfis({ adaptadores, diretorio, iniciais,
    pastaPerfis: pastaDados ? path.resolve(pastaDados, "perfis") : null });
  const contas = criarContas({ perfis, diretorio, chaveDisponivel, config: () => ({ ...config, desligadas }) });
  const login = criarLogin({ perfis, diretorio, iniciar: iniciarLogin, atualizar: (id, ok) => {
    contas.invalidar(id);
    aoAutenticar?.(id, ok);
  } });
  function vincular(id, conectar) {
    exigir(contas.existe(id), "IA desconhecida.");
    if (conectar && !perfis.info(id).ativo) perfis.editar(id, { ativo: true });
    desligadas = desligadas.filter(provedor => provedor !== id);
    if (!conectar) desligadas.push(id);
    contas.invalidar(id);
  }
  function salvarConfig(parcial) {
    const nova = validar(config, parcial);
    if (nova.instrucoes !== config.instrucoes) gravar(nova.instrucoes);
    if (nova.claude.acesso !== config.claude.acesso) contas.invalidar("claude");
    config = nova;
    return lerConfig();
  }
  function importar({ desligadas: salvas, perfis: salvos, ...dados } = {}) {
    perfis.importar(salvos);
    contas.invalidar();
    if (Array.isArray(salvas)) desligadas = salvas.filter(contas.existe);
    if (dados?.claude?.acesso === "chave" && !chaveDisponivel()) {
      dados = { ...dados, claude: { ...dados.claude, acesso: "conta" } };
    }
    if (typeof dados.instrucoes === "string" &&
        padroesAnteriores.has(createHash("sha256").update(dados.instrucoes.replace(/\r/g, "").trim()).digest("hex"))) {
      dados.instrucoes = padrao;
    } else if (typeof dados.instrucoes === "string" && dados.instrucoes.length > 8000) {
      // O editor conta uma quebra como um caractere. Recupere uma cópia
      // antiga em CRLF sem truncar texto nem reescrever preferências válidas.
      dados.instrucoes = dados.instrucoes.replaceAll("\r\n", "\n");
    }
    try { salvarConfig(dados); }
    catch { console.warn("As preferências de IA não puderam ser recuperadas. Mantive as opções iniciais."); }
  }

  async function rodar({ partes, sessoes = {}, token, houveAcao, aoEvento, aoBriefing, temCartao, sinal, selecao, ferramentas = [], permitirPrograma }) {
    const cfg = lerConfig();
    const base = partes.idioma === "en" && cfg.instrucoes === padrao ? english : cfg.instrucoes;
    if (selecao != null && !selecaoValida(selecao)) throw new ErroIa("outro", "Seleção de modelo inválida.");
    // Uma escolha explícita nunca delega a pergunta para outra conta.
    const ordem = (selecao ? [selecao.ia] : cfg.ordem).filter(contas.ligada);
    if (!ordem.length) throw new ErroIa("login");
    const ponte = { script: path.resolve(import.meta.dirname, "../mcpEstudio.js"), url: urlEstudio, token };
    let ultimaFalha;
    for (const [i, id] of ordem.entries()) {
      if (sinal.aborted) throw new ErroIa("outro", "cancelado");
      const op = { modelo: "", esforco: "", ...cfg[id], ...selecao };
      const acesso = op.acesso || "conta";
      const sessaoId = sessoes[id];
      const adaptador = adaptadores[tipoDe(id)];
      const { cmd, args, traduzir, rodar: executar } = adaptador;
      let chaveMotion;
      try {
        const situacao = await contas.consultarUma(id, sinal);
        if (sinal.aborted) throw new ErroIa("outro", "cancelado");
        if (!situacao.instalada) throw new ErroIa("ausente");
        if (acesso === "chave" ? !chaveDisponivel() : !situacao.logada || situacao.metodo !== "assinatura") {
          throw new ErroIa("login");
        }
        let nomeModelo = op.modelo;
        if (selecao?.modelo) {
          const modelos = await contas.modelos(id);
          const modelo = modelos.find(m => m.id === op.modelo);
          if (!modelo || (op.velocidade === "fast" && !modelo.rapido) || (op.esforco && !modelo.esforcos.includes(op.esforco))) {
            throw new ErroIa("outro", "Modelo ou esforço indisponível. Atualize as contas e escolha de novo no chat.");
          }
          nomeModelo = modelo.nome;
        }
        if (sinal.aborted) throw new ErroIa("outro", "cancelado");
        const textoSomente = Object.hasOwn(adicionais, tipoDe(id));
        const chave = JSON.stringify([id, op.modelo, situacao.versao]);
        const oferece = ferramentas.includes("programar_cena");
        const limitar = oferece && (textoSomente || adaptador.programaVisual === false || semPrograma.has(chave));
        const disponiveis = textoSomente ? [] : limitar ? ferramentas.filter(n => n !== "programar_cena") : ferramentas;
        const instrucoes = gravar(base, partes, disponiveis, textoSomente);
        if (oferece && !limitar) chaveMotion = chave;
        // Há dois pontos de acesso. A lista do adaptador e a ponte consultada pelo processo.
        permitirPrograma?.(!!chaveMotion);
        const aviso = limitar && (partes.idioma === "en"
          ? "Custom motion is unavailable for this model. Use the built-in drawings if available."
          : "Este modelo não aceita arte programada. Use os desenhos do estúdio se estiverem disponíveis.");
        if (aviso) aoEvento({ tipo: "aviso", texto: aviso });
        const canal = textoSomente && ferramentas.includes("solicitar_briefing") && aoBriefing
          ? canalBriefing(aoEvento, aoBriefing) : null;
        const receber = canal?.receber ?? aoEvento;
        const desenho = !textoSomente && [orientarAutoria(partes, disponiveis), orientarMotores(partes, disponiveis)].filter(Boolean).join(" ");
        const entrada = [partes.contexto, aviso, desenho, canal && protocoloBriefing, !sessaoId && partes.historico, partes.mensagem].filter(Boolean).join("\n\n");
        const cwd = diretorio();
        const parametros = { ...op, sessaoId, ponte, arquivoInstrucoes: path.join(cwd, "instrucoes.md") };
        const identidade = { ia: id, provedor: perfis.info(id).nome, modelo: op.modelo, nomeModelo, esforco: op.esforco };
        aoEvento({ tipo: "modelo", ...identidade });
        const resultado = await perfis.executar(id, () => executar
          ? executar({ ...parametros, cwd, entrada, aoEvento: receber, sinal, instrucoes, ferramentas: disponiveis, temCartao })
          : rodarCli({ cmd, args: args(parametros), cwd,
            env: { ...ambienteDaCli(acesso), ...(["codex", "claude"].includes(tipoDe(id)) && { ESTUDIO_TURNO_TOKEN: token }) },
            entrada, traduzir, aoEvento: receber, sinal, temCartao, aoFechar: adaptador.aoFechar }));
        const resposta = canal ? await canal.concluir(resultado) : resultado;
        return { ...identidade, ...resposta };
      } catch (e) {
        if (chaveMotion && !sinal.aborted && e.motivo === "esquema_motion") {
          semPrograma.add(chaveMotion);
          throw new ErroIa("esquema_motion", partes.idioma === "en"
            ? "This model rejected the custom motion tool. Try again with built-in drawings or choose another model."
            : "O modelo recusou a ferramenta de animação. Tente de novo com os desenhos do estúdio ou escolha outro modelo.");
        }
        const razoes = { cota: "ficou sem cota", login: "não está conectado por assinatura", ausente: "não está instalado" };
        if (sinal.aborted || houveAcao() || !Object.hasOwn(razoes, e.motivo)) throw e;
        if (!ultimaFalha || e.motivo !== "ausente") ultimaFalha = e;
        const proxima = ordem[i + 1];
        if (proxima) aoEvento({ tipo: "aviso", texto: nome(id) + " " + razoes[e.motivo] + ". Vou tentar com " + nome(proxima) + "." });
      }
    }
    throw ultimaFalha ?? new ErroIa("ausente");
  }
  // A revisão usa exclusivamente o modelo escolhido, numa assinatura ativa, com
  // permissão de criação. Vale só o sinal revisaoVisual do catálogo atual da conta.
  // Nunca troca de conta ou modelo nem aceita modelo automático ou acesso por chave.
  async function modeloVisual(s, sinal) {
    if (!selecaoValida(s) || s.permissao || !s.modelo || !["claude", "codex", "gemini", "opencode", "pi"].includes(tipoDe(s.ia)) ||
        !contas.ligada(s.ia) || config[tipoDe(s.ia)]?.acesso === "chave" || !adaptadores[tipoDe(s.ia)]?.revisar) return null;
    const conta = await contas.consultarUma(s.ia, sinal);
    if (!conta.instalada || !conta.versao || !conta.logada || conta.metodo !== "assinatura" || sinal.aborted) return null;
    const modelo = (await contas.modelosAtuais(s.ia, sinal)).find(m => m.id === s.modelo);
    if (modelo?.revisaoVisual !== true || (s.esforco && !modelo.esforcos.includes(s.esforco)) ||
        (s.velocidade && !modelo.rapido) || sinal.aborted) return null;
    return perfis.info(s.ia).nome + " · " + modelo.nome;
  }
  async function revisarVisual(selecao, entrada, sinal, antesDeEnviar) {
    sinal.throwIfAborted();
    if (!entradaDeRevisaoValida(entrada)) throw new ErroIa("outro", "Quadros inválidos para a revisão.");
    // Reconfira o destino antes de registrar a tentativa, sem consultar o catálogo duas vezes por envio.
    const destino = await modeloVisual(selecao, sinal);
    sinal.throwIfAborted();
    if (!destino) throw new ErroIa("sem_visao", "Modelo indisponível para revisão visual.");
    const { ia, modelo, esforco, velocidade } = selecao;
    const escolha = { ia, modelo, esforco, ...(velocidade && { velocidade }) };
    // O conector ainda pode recusar a sessão local. Só há tentativa na entrega da mensagem com imagens.
    let confirmado = false, falha;
    const confirmar = () => {
      sinal.throwIfAborted();
      if (confirmado || falha) throw new ErroIa("outro");
      try {
        antesDeEnviar?.(destino);
        confirmado = true;
      } catch (erro) { falha = erro; throw erro; }
    };
    try {
      const resposta = await perfis.executar(ia, a => a.revisar({ selecao: escolha, entrada, sinal,
        cwd: diretorio(), tarefa: tarefaVisual, antesDeEnviar: confirmar }));
      if (antesDeEnviar && !confirmado) throw new ErroIa("outro");
      return resposta;
    } catch (erro) { throw falha ?? erro; }
  }
  function fechar() {
    login.cancelar();
    contas.fechar();
    if (temporaria) fs.rmSync(temporaria, { recursive: true, force: true, maxRetries: 3 });
  }
  function alterarPerfil(acao, id, campos) {
    if (acao === "criar") id = perfis.criar(id, campos);
    else if (acao === "editar") perfis.editar(id, campos);
    else if (acao === "remover") {
      perfis.remover(id);
      desligadas = desligadas.filter(x => x !== id);
    } else throw new Error("Operação inválida.");
    contas.invalidar(id);
    return id;
  }
  function catalogo() {
    return Object.keys(programas).filter(id => Object.hasOwn(adaptadores, id)).map(id => {
      const p = programas[id];
      return { id, nome: p.nome, comando: p.cmd, multiplo: !!p.pasta, padrao: iniciais.includes(id),
        atualizavel: !!atualizarPrograma && gerenciavel(id) };
    });
  }
  async function atualizar(id, versao) {
    const tipo = tipoDe(id);
    if (!atualizarPrograma || !gerenciavel(tipo)) throw new Error("Atualizador indisponível.");
    const afetadas = perfis.listar().filter(k => tipoDe(k) === tipo);
    afetadas.forEach(k => contas.invalidar(k));
    try { return await perfis.executar(id, () => atualizarPrograma(tipo, { versao, cwd: diretorio() })); }
    finally { afetadas.forEach(k => contas.invalidar(k)); }
  }
  return { contas, vincular, consultarLogin: contas.login, estado: contas.estado, config: lerConfig, salvarConfig, rodar, modeloVisual, revisarVisual,
    defaultEnglish: () => config.instrucoes === padrao ? english : null,
    login, catalogo, alterarPerfil, atualizar, info: perfis.info,
    sair: id => perfis.executar(id, (a, tipo) => a.sair ? a.sair(tipo, { cwd: diretorio() }) : (sairDoPrograma ?? sairOficial)(tipo)),
    exportar() {
      const { instrucoes, ...preferencias } = lerConfig();
      const prompt = instrucoes === padrao ? { restaurarInstrucoes: true } : { instrucoes };
      return { ...preferencias, ...prompt, desligadas: [...desligadas], perfis: perfis.exportar() };
    },
    importar, fechar,
    chaves: () => ({ claude: chaveDisponivel() }) };
}
