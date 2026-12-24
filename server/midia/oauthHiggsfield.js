import { createServer } from "node:http";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import {
  discoverOAuthServerInfo, exchangeAuthorization, refreshAuthorization, registerClient, startAuthorization,
} from "@modelcontextprotocol/sdk/client/auth.js";
import { FalhaMidia, contaPendente, requisicaoSegura } from "./base.js";

export const endpointMcp = "https://mcp.higgsfield.ai/mcp";
const emissor = "https://higgsfield.ai/_clerk";
const escopos = "openid email offline_access";
const aleatorio = () => randomBytes(32).toString("base64url");

function pagina(res, ok, mensagem) {
  const nonce = aleatorio();
  res.setHeader("Content-Security-Policy", "default-src 'none';style-src 'unsafe-inline';script-src 'nonce-" + nonce + "';frame-ancestors 'none';base-uri 'none'");
  res.writeHead(ok ? 200 : 400, { "Content-Type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>FrameAnything · Higgsfield</title><style>
    body{background:#111215;color:#f5f4f3;margin:0;display:grid;min-height:100dvh;place-items:center;font:16px/1.55 system-ui}
    main{max-width:30rem;padding:2rem}b{color:#ffaa55}h1{line-height:1.16}p{color:#c1c4cd}</style>
    <main><b>FrameAnything · Higgsfield</b><h1>${ok ? "Acesso autorizado" : "Acesso não concluído"}</h1>
    <p>${mensagem}</p><p>Você pode fechar esta janela e voltar ao FrameAnything.</p></main>
    <script nonce="${nonce}">history.replaceState(null, "", "/concluido");${ok ? "window.close()" : ""}</script></html>`);
}

// Receptor temporário em 127.0.0.1, exclusivo de uma tentativa. A autorização
// usa PKCE S256 e state. O navegador e a IA nunca recebem os tokens do MCP.
export function criarOauthHiggsfield({ cofre, rede = fetch, relogio = Date.now, aoMudar = () => {} }) {
  let pendente, registro, iniciando, renovando, epoca = 0, aviso = "";
  const enviar = requisicaoSegura(rede);
  const fetchFn = (url, init) => {
    const alvo = new URL(url);
    if (!(alvo.origin === "https://mcp.higgsfield.ai" ||
          (alvo.origin === "https://higgsfield.ai" &&
           (alvo.pathname.startsWith("/.well-known/") || alvo.pathname.startsWith("/_clerk/"))))) {
      throw new Error("Destino OAuth inválido.");
    }
    return enviar(url, init);
  };

  async function descobrir() {
    const info = await discoverOAuthServerInfo(endpointMcp, { fetchFn,
      resourceMetadataUrl: new URL("https://mcp.higgsfield.ai/.well-known/oauth-protected-resource/mcp") });
    const m = info.authorizationServerMetadata;
    if (info.resourceMetadata?.resource !== endpointMcp || info.authorizationServerUrl !== emissor ||
        m?.issuer !== emissor || !m.code_challenge_methods_supported?.includes("S256") ||
        !["authorization_endpoint","token_endpoint","registration_endpoint"].every(k =>
          m[k]?.startsWith(emissor + "/oauth/"))) {
      throw new FalhaMidia(502, "O endereço de autorização do Higgsfield mudou. Confira a integração.");
    }
    return m;
  }
  async function ler() {
    if (registro === undefined) {
      const antes = epoca;
      const dados = await cofre.ler("higgsfield");
      if (antes === epoca && registro === undefined) registro = dados;
    }
    return registro;
  }
  async function guardar(cliente, tokens, inicio) {
    if (!tokens?.access_token || tokens.token_type?.toLowerCase() !== "bearer" || inicio !== epoca) throw contaPendente();
    const dados = { cliente, tokens, expira: tokens.expires_in ? relogio() + tokens.expires_in * 1000 : 0 };
    await cofre.salvar("higgsfield", dados);
    if (inicio !== epoca) { await cofre.remover("higgsfield"); throw contaPendente(); }
    registro = dados;
    aviso = "";
    aoMudar();
  }
  function encerrar(p) {
    clearTimeout(p.timer);
    p.servidor.close();
    if (pendente === p) pendente = null;
  }
  async function retorno(req, res, p) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Security-Policy", "default-src 'none';style-src 'unsafe-inline';frame-ancestors 'none';base-uri 'none'");
    if (req.method !== "GET" || req.headers.host !== p.host || !req.url.startsWith("/") ||
        pendente !== p || p.usado || relogio() > p.fim) return res.writeHead(404).end();
    const url = new URL("http://" + p.host + req.url);
    if (url.pathname === p.entrada) {
      res.writeHead(302, { Location: p.autorizar.toString() });
      return res.end();
    }
    if (url.pathname !== "/retorno" || url.searchParams.get("state") !== p.state ||
        (url.searchParams.has("iss") && url.searchParams.get("iss") !== emissor)) {
      return res.writeHead(400).end();
    }
    p.usado = true;
    try {
      const authorizationCode = url.searchParams.get("code");
      if (!authorizationCode || url.searchParams.has("error")) {
        const codigo = url.searchParams.get("error");
        aviso = codigo === "access_denied" ? "O acesso não foi autorizado no Higgsfield." :
          "O Higgsfield não concluiu a autorização. Confira a conta selecionada e tente novamente.";
        if (["access_denied","invalid_scope","invalid_request","invalid_target","login_required","server_error",
            "unauthorized_client","unsupported_response_type"].includes(codigo)) aviso += " (" + codigo + ")";
        return pagina(res, false, aviso);
      }
      const tokens = await exchangeAuthorization(emissor, {
        metadata: p.metadata, clientInformation: p.cliente, authorizationCode, codeVerifier: p.verificador,
        redirectUri: p.retorno, resource: endpointMcp, fetchFn,
      });
      await guardar(p.cliente, tokens, p.epoca);
      pagina(res, true, "O estúdio vai conferir a conexão e as ferramentas disponíveis na sua conta.");
    } catch (erro) {
      aviso = "Não foi possível validar o retorno do Higgsfield. Tente conectar novamente.";
      if (erro.errorCode === "invalid_grant" || erro.name === "InvalidGrantError") aviso = "O código expirou. Tente conectar novamente.";
      pagina(res, false, aviso);
    } finally { encerrar(p); }
  }
  async function abrir() {
    const p = { epoca, state: aleatorio(), entrada: "/entrar/" + aleatorio(), usado: false };
    p.servidor = createServer((req, res) => {
      retorno(req, res, p).catch(() => { res.writeHead(400).end(); });
    });
    p.servidor.listen(0, "127.0.0.1");
    try {
      await once(p.servidor, "listening");
      p.host = "127.0.0.1:" + p.servidor.address().port;
      p.retorno = "http://" + p.host + "/retorno";
      p.metadata = await descobrir();
      const dados = await registerClient(emissor, {
        metadata: p.metadata, fetchFn, clientMetadata: { client_name: "FrameAnything",
          redirect_uris: [p.retorno], grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"], token_endpoint_auth_method: "none", scope: escopos },
      });
      p.cliente = { client_id: dados.client_id, token_endpoint_auth_method: dados.token_endpoint_auth_method || "none" };
      if (dados.client_secret) p.cliente.client_secret = dados.client_secret;
      const inicio = await startAuthorization(emissor, { metadata: p.metadata, clientInformation: p.cliente,
        redirectUrl: p.retorno, scope: escopos, state: p.state, resource: endpointMcp });
      if (epoca !== p.epoca) throw contaPendente();
      p.autorizar = inicio.authorizationUrl;
      p.verificador = inicio.codeVerifier;
      p.fim = relogio() + 10 * 60_000;
      p.timer = setTimeout(() => {
        if (pendente === p) { aviso = "O prazo de entrada terminou. Tente novamente."; encerrar(p); }
      }, 10 * 60_000).unref();
      pendente = p;
      aviso = "";
      return "http://" + p.host + p.entrada;
    } catch (erro) {
      encerrar(p);
      if (erro instanceof FalhaMidia) throw erro;
      throw new FalhaMidia(502, "Não consegui iniciar o login do Higgsfield. Verifique a conexão e tente novamente.");
    }
  }

  async function iniciar() {
    if (pendente && !pendente.usado) return "http://" + pendente.host + pendente.entrada;
    if (pendente || renovando) throw new FalhaMidia(409, "Aguarde a verificação da conta.");
    if (!iniciando) iniciando = abrir().finally(() => { iniciando = null; });
    return iniciando;
  }
  async function token(forcar = false) {
    const sessao = await ler();
    if (!sessao) throw contaPendente();
    if (!forcar && (!sessao.expira || sessao.expira > relogio() + 60_000)) return sessao.tokens.access_token;
    if (!sessao.tokens.refresh_token) throw contaPendente();
    if (!renovando) {
      const inicio = epoca;
      renovando = (async () => {
        const metadata = await descobrir();
        const tokens = await refreshAuthorization(emissor, { metadata, clientInformation: sessao.cliente,
          refreshToken: sessao.tokens.refresh_token, resource: endpointMcp, fetchFn });
        await guardar(sessao.cliente, { ...tokens, refresh_token: tokens.refresh_token || sessao.tokens.refresh_token }, inicio);
        return tokens.access_token;
      })().catch(erro => {
        if (erro.errorCode === "invalid_grant" || erro.error === "invalid_grant" || erro.name === "InvalidGrantError")
          throw contaPendente();
        throw new FalhaMidia(502, "Não consegui renovar a sessão do Higgsfield. Tente verificar a conta novamente.");
      }).finally(() => { renovando = null; });
    }
    return renovando;
  }
  function cancelar() {
    if (pendente || iniciando) epoca++;
    if (pendente) encerrar(pendente);
    aviso = "";
  }
  return {
    iniciar, token, cancelar,
    ocupado: () => !!(pendente || iniciando || renovando),
    async situacao() { return { configurado: !!(await ler()), aguardando: !!(pendente || iniciando), aviso }; },
    async sair() {
      epoca++;
      cancelar();
      await cofre.remover("higgsfield");
      registro = null;
      aoMudar();
    },
  };
}
