// Dublês exclusivos dos testes. Nenhuma operação desta fábrica acessa o disco ou a internet.
import { criarMidia } from "../server/midia/rotas.js";

export function cofreDeTeste() {
  const registros = new Map([
    ["elevenlabs", { chave: "exemplo-chave-de-teste" }],
    ["higgsfield", { tokens: { access_token: "token-de-teste" }, expira: 0 }],
  ]);
  return {
    async ler(id) { return structuredClone(registros.get(id) ?? null); },
    async salvar(id, v) { registros.set(id, structuredClone(v)); },
    async remover(id) { registros.delete(id); },
  };
}

export function wavDeTeste() {
  // Meio segundo de silêncio PCM para exercitar o elemento de áudio sem síntese.
  const b = Buffer.alloc(8044);
  b.write("RIFF"); b.writeUInt32LE(b.length - 8, 4); b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(b.length - 44, 40);
  return b;
}

export const listaDeTeste = { items: [
  { id: "auto", name: "Automático", aspect_ratios: ["9:16", "16:9", "4:5"],
    parameters: [{ name: "duration", min: 4, max: 30, default: 5 }] },
  { id: "oficina", name: "Estúdio de teste", aspect_ratios: ["16:9", "9:16"], durations: [5, 10] },
] };

export function midiaDeTeste() {
  let clipes = 0;
  const abrir = async () => ({
    ferramentas: new Set(["models_explore","balance","estimate_video_cost","generate_video","job_status"]),
    fechar() {},
    async chamar(nome, dados) {
      if (nome === "balance") return { credits: 200 - 35 * clipes };
      if (nome === "models_explore") return listaDeTeste;
      if (nome === "estimate_video_cost") return {
        quote_ref: "preco-de-teste", cost: { credits: 35 },
        adjustments: { "params.model": { used: "oficina" } },
      };
      if (nome === "generate_video" && dados.params.ref === "preco-de-teste") {
        clipes++;
        return { results: [{ id: "clipe-" + clipes, status: "queued" }] };
      }
      if (nome === "job_status") return { generation: { id: dados.jobId, status: "completed", results: { rawUrl: "https://cdn.higgsfield.ai/exemplo.mp4" } } };
      throw new Error("Chamada MCP fora do teste.");
    },
  });
  const rede = async (url, init) => {
    const alvo = new URL(url);
    // O popup de autorização é interceptado pelo navegador de teste. Somente
    // a ida e a volta no receptor efêmero de loopback atravessam a rede local.
    const emissor = "https://higgsfield.ai/_clerk";
    if (alvo.hostname === "mcp.higgsfield.ai") return Response.json({
      resource: "https://mcp.higgsfield.ai/mcp", authorization_servers: [emissor],
    });
    if (alvo.hostname === "higgsfield.ai" && alvo.pathname.startsWith("/.well-known/")) return Response.json({
      issuer: emissor, response_types_supported: ["code"], code_challenge_methods_supported: ["S256"],
      authorization_endpoint: emissor + "/oauth/authorize", registration_endpoint: emissor + "/oauth/register",
      token_endpoint: emissor + "/oauth/token", token_endpoint_auth_methods_supported: ["none"],
    });
    if (alvo.href === emissor + "/oauth/register") return Response.json({ client_id: "exemplo", ...JSON.parse(init.body) });
    if (alvo.href === emissor + "/oauth/token" && new URLSearchParams(init.body).get("code") === "autorizacao-de-teste") {
      return Response.json({ token_type: "Bearer", access_token: "sessao-de-teste", expires_in: 3600 });
    }
    if (alvo.hostname === "storage.googleapis.com" && !init.headers?.["xi-api-key"]) return new Response(wavDeTeste());
    if (alvo.hostname !== "api.elevenlabs.io") throw new Error("Consulta fora do teste.");
    if (!["exemplo-chave-de-teste", "segunda-chave-de-teste"].includes(init.headers?.["xi-api-key"]))
      return Response.json({ detail: { status: "invalid_api_key", message: init.headers?.["xi-api-key"] } }, { status: 401 });
    if (alvo.pathname === "/v1/user") return Response.json({ ok: true });
    if (alvo.pathname === "/v2/voices") return Response.json({ voices: [
      { voice_id: "voz-iris", name: "Íris", labels: { language: "pt-BR", use_case: "Narrativa" },
        preview_url: "https://storage.googleapis.com/eleven-public/exemplo.wav" },
      { voice_id: "voz-raul", name: "Raul", labels: { language: "pt-BR", use_case: "Comercial" } },
    ] });
    if (alvo.pathname === "/v1/models") return Response.json([
      { model_id: "modelo-local", name: "Multilíngue de teste", can_do_text_to_speech: true, languages: [{ language_id: "pt" }] },
    ]);
    if (alvo.pathname.startsWith("/v1/text-to-speech/") && init.method === "POST") return new Response(wavDeTeste());
    throw new Error("Rota de voz fora do teste.");
  };
  return criarMidia({ cofre: cofreDeTeste(), abrir, rede });
}
