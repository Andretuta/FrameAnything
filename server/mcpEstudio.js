import { randomBytes } from "node:crypto";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ListToolsRequestSchema, CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const [, , url] = process.argv;
const token = process.env.ESTUDIO_TURNO_TOKEN;
delete process.env.ESTUDIO_TURNO_TOKEN;
if (!/^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(url) || !token) {
  console.error("Falta o endereço local ou a autorização do turno.");
  process.exit(1);
}

const MOTIVOS_RECUSA_PROGRAMA = new Set([
  "formato_invalido", "cena_alvo", "ordem_chaves", "quantidade_formas_chaves",
  "tamanho_excedido", "motor_invalido", "permissao_turno", "desconhecido",
]);

// Apenas tamanho em bytes UTF-8 e formato do JSON de argumentos de programar_cena (nunca os argumentos brutos).
function medirProgramarCena(args) {
  let argumentoBytes = null;
  try {
    const json = JSON.stringify(args ?? {});
    if (typeof json === "string") argumentoBytes = Buffer.byteLength(json, "utf8");
  } catch { /* argumentos não serializáveis */ }
  let formatoArgumento = "desconhecido";
  if (args && typeof args === "object" && !Array.isArray(args)) {
    const tem = k => Object.hasOwn(args, k) && args[k] != null;
    const temPrograma = tem("programa"), temFormas = tem("formas"), temEdicoes = tem("edicoes");
    // Só a presença dos campos conta: nunca o motor escolhido, o motivo nem a geometria.
    if (tem("cena3d") || tem("camera3d")) formatoArgumento =
      temPrograma || temFormas || temEdicoes || (tem("camera3d") && tem("cena3d")) ? "desconhecido" : "3d";
    else if (temPrograma && !temFormas) formatoArgumento = "completo";
    else if (temFormas && !temPrograma) formatoArgumento = "compacto";
    else if (temEdicoes && !temPrograma && !temFormas) formatoArgumento = "edicao";
    else if (!temPrograma && !temFormas && tem("motor")) formatoArgumento = "motor";
  }
  return { ...(argumentoBytes !== null && { argumentoBytes }), formatoArgumento };
}

let ultimoRelato = Promise.resolve();
function relatar(dados) {
  ultimoRelato = fetch(url + "/api/studio/chat/diagnostico", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(1500),
    headers: { "X-Estudio-Turno": token, "Content-Type": "application/json" },
    body: JSON.stringify(dados),
  }).then(r => r.json()).catch(() => {});
  return ultimoRelato;
}

async function chamar(nome, args) {
  const rota = url + "/api/studio/acoes" + (nome ? "/" + encodeURIComponent(nome) : "");
  let status = 0;
  try {
    const r = await fetch(rota, {
      method: nome ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(nome === "consultar_integracao" ? 45_000 : 15_000),
      headers: { "X-Estudio-Turno": token, "Content-Type": "application/json" },
      body: nome ? JSON.stringify(args ?? {}) : undefined,
    });
    status = r.status;
    if (r.status === 403) {
      // Um token ativo também pode receber 403. Só transmitir recusas públicas conhecidas.
      const recusa = await r.json().catch(() => null);
      if (nome === "ler_skill" && recusa?.code === "SKILL_FORA_DOS_ANEXOS") return {
        status, confirmada: true,
        dados: { ok: false, erro: recusa.erro, proximo_passo: "Continue com ler_skill usando um dos IDs anexados pela pessoa." },
      };
      if (recusa?.code === "SKILLS_DESLIGADAS") return {
        status, confirmada: true, leitura: true,
        dados: {
          ok: false, erro: "A consulta de skills está indisponível neste pedido.",
          proximo_passo: "Siga com as referências fornecidas pela pessoa e as ferramentas disponíveis.",
        },
      };
      return { status, dados: { ok: false, erro: "O turno expirou. A ação não foi feita." } };
    }
    if (r.status === 409 && nome) return {
      status, confirmada: true,
      dados: {
        ok: false, erro: "O estúdio aguarda uma resposta no cartão. A ação foi recusada.",
        proximo_passo: "Encerre o turno e aguarde as escolhas da pessoa antes de continuar.",
      },
    };
    if (r.ok) return { status, dados: await r.json(), confirmada: true };
  } catch { /* Resposta controlada abaixo, sem detalhes do processo. */ }
  return {
    status,
    dados: {
      ok: false,
      erro: "O estúdio não respondeu. Não foi possível confirmar o resultado da ação.",
      proximo_passo: "Confira com ver_estado ou ver_variacao antes de repetir. Se ainda houver dúvida, avise o dono.",
    },
  };
}

const servidor = new Server({ name: "estudio", version: "1.0.0" }, { capabilities: { tools: {} } });
// A lista deste turno distingue a busca de informação de uma edição recusada.
let leituras = new Set();
servidor.setRequestHandler(ListToolsRequestSchema, async () => {
  const inicio = Date.now();
  const { dados: resultado, status } = await chamar();
  const fim = Date.now();
  void relatar({ evento: "mcp_catalogo", inicioEm: inicio, fimEm: fim, idaVoltaMs: Math.max(0, fim - inicio), ok: !!resultado.acoes, status });
  if (!resultado.acoes) throw new Error(resultado.erro);
  leituras = new Set(resultado.acoes.filter(a => a.tipo === "leitura").map(a => a.nome));
  return { tools: resultado.acoes.map(({ nome, descricao, entrada, tipo }) => ({
    name: nome, description: descricao, inputSchema: entrada,
    annotations: { readOnlyHint: tipo === "leitura", destructiveHint: tipo === "confirmar", openWorldHint: nome === "consultar_integracao" },
  })) };
});
servidor.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
  const inicio = Date.now();
  const { dados: resultado, status, confirmada, leitura: consulta } = await chamar(params.name, params.arguments);
  const fim = Date.now();
  const medicaoPrograma = params.name === "programar_cena" ? medirProgramarCena(params.arguments) : null;
  const motivoRecusa = medicaoPrograma && resultado.ok !== true && MOTIVOS_RECUSA_PROGRAMA.has(resultado.motivoRecusa)
    ? resultado.motivoRecusa : undefined;
  void relatar({
    evento: "mcp_ferramenta", id: "d-" + randomBytes(6).toString("hex"), nome: params.name,
    inicioEm: inicio, fimEm: fim, idaVoltaMs: Math.max(0, fim - inicio),
    ok: resultado.ok === true, status,
    ...(medicaoPrograma && medicaoPrograma),
    ...(motivoRecusa && { motivoRecusa }),
  });
  // O Codex classifica isError como falha de chamada. Sinalize só a recusa
  // devolvida pelo próprio estúdio, mantendo expiração e transporte separados.
  const recusa = confirmada && resultado.ok === false &&
    typeof resultado.erro === "string" && typeof resultado.proximo_passo === "string";
  const leitura = consulta || leituras.has(params.name);
  return { content: [{ type: "text", text: JSON.stringify(resultado) }], isError: !resultado.ok,
    ...(recusa && { structuredContent: { ...resultado, recusaDoEstudio: true, ...(leitura && { leitura: true }) } }) };
});

process.stdin.once("end", () => {
  Promise.race([ultimoRelato, new Promise(r => setTimeout(r, 150))])
    .finally(() => servidor.close().finally(() => process.exit(0)));
});
await servidor.connect(new StdioServerTransport());
