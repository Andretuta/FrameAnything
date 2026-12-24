import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { criarStore } from "./server/store.js";
import { criarApiRouter } from "./server/api.js";
import { lerOpcoes, soDestePc } from "./server/rede.js";
import { configurarPiloto } from "./server/recursosProducao.js";
import { montarInterface } from "./server/interfaceEstatica.js";
import { criarMidia } from "./server/midia/rotas.js";
import { prepararPacote, abrirNoLinux } from "./server/pacote.js";
import { criarSkillsVideo } from "./server/skillsVideo.js";
import { checkMigration } from "./server/updates/service.js";
import { swapStatus } from "./server/updates/apply.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
delete process.env.FRAMEANYTHING_RELEASE_PASSWORD;
try {
  if (!process.argv.some(a => ["--instalado", "--portatil", "--pilot"].includes(a)))
    process.loadEnvFile(path.join(__dirname, ".env.local"));
} catch (erro) {
  if (erro.code !== "ENOENT") throw new Error("Não consegui ler as configurações locais.");
}

const opcoes = lerOpcoes();
const piloto = configurarPiloto(__dirname, opcoes, process.argv.slice(2));
const pacote = prepararPacote(__dirname, opcoes);
process.env.VITE_SO_NOVA ??= "1";

async function iniciar() {
  const app = express();
  const store = criarStore(__dirname);

  app.use(soDestePc(opcoes));
  const pastaDados = piloto?.pastaDados || process.env.ESTUDIO_DADOS || path.join(__dirname, "dados");
  if (pacote) checkMigration(__dirname, pastaDados);
  const midia = opcoes.aberto ? undefined : criarMidia({
    pastaDados: pacote?.contas ?? pastaDados,
    chaveAmbiente: pacote || piloto ? undefined : process.env.ELEVENLABS_API_KEY,
  });
  delete process.env.ELEVENLABS_API_KEY;
  const router = criarApiRouter(store, {
    aberto: opcoes.aberto, ...piloto,
    ...(pacote ? { pacote, restart: encerrar, pastasVideo: pacote.pastasVideo,
      skillsVideo: criarSkillsVideo({ pasta: path.join(pastaDados, "skills-video"), incluirCinetic: true, incluirEdicao: true }) } : {}),
    pastaDados, midia, desenvolvimento: !opcoes.prod,
    urlEstudio: `http://${opcoes.host === "::1" ? "[::1]" : opcoes.host}:${opcoes.porta}`,
  });
  let fechando = false;
  async function encerrar() {
    if (fechando) return;
    fechando = true;
    await router.fechar();
    process.exit(0);
  }
  if (pacote || piloto) {
    app.get("/encerrado", (req, res) => {
      const pt = req.query.lang === "pt-BR";
      res.type("html").set("Cache-Control", "no-store")
        .send('<!DOCTYPE html><html lang="' + (pt ? "pt-BR" : "en") + '"><meta charset="utf-8"><title>FrameAnything</title>' +
          '<body style="background:#14161a;color:#eee;font:16px system-ui;padding:10vw"><h1>' +
          'Frame<span style="color:#ff963e">Anything</span>' + (pt ? " encerrado" : " has closed") + '</h1><p>' +
          (pt ? "Pode fechar esta aba. Para continuar depois, abra o aplicativo." :
            "You can close this tab. Open FrameAnything again to continue.") + '</p></body></html>');
    });
    app.post("/api/studio/sistema/encerrar", express.json({ limit: "1kb" }), (req, res) => {
      if (req.headers.origin !== "http://" + req.headers.host || req.headers["sec-fetch-site"] !== "same-origin" ||
          !req.is("application/json") || req.body?.confirmar !== true) return res.sendStatus(403);
      if (router.ocupado()) return res.status(409).json({ erro: "Aguarde o fim da conversa e das gravações." });
      res.on("finish", () => setTimeout(encerrar, 900));
      res.json({ ok: true });
    });
    if (process.argv.includes("--bandeja")) {
      process.stdin.setEncoding("utf8");
      process.stdin.on("data", texto => {
        if (texto.trim() === "encerrar") {
          if (router.ocupado()) console.log("OCUPADO");
          else encerrar();
        }
      });
      process.stdin.on("end", encerrar);
    }
  }
  app.use("/api", router);
  for (const sinal of ["SIGINT", "SIGTERM"]) process.once(sinal, encerrar);
  app.use("/vitrine-motion", express.static(path.join(__dirname, "motion_pacotes", "_vitrine")));
  app.use("/docs/readme", express.static(path.join(__dirname, "docs", "readme")));

  if (opcoes.prod) {
    montarInterface(app, path.join(__dirname, "dist"));
  } else {
    const VITE_CLIENT_NO_WS = `
const sheetsMap = new Map();
let lastInsertedStyle;
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const data = {};
  return {
    data,
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== "." && url[0] !== "/")) return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay extends HTMLElement {}
`;

    app.get("/@vite/client", (_req, res) => {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.send(VITE_CLIENT_NO_WS);
    });

    app.use((req, res, next) => {
      if (req.method === "GET" && (req.path === "/" || req.path.endsWith(".html"))) {
        res.setHeader("Cache-Control", "no-store");
      }
      next();
    });

    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      configFile: path.join(__dirname, "interface", "vite.config.js"),
      server: {
        middlewareMode: true, hmr: false, ws: false,
        allowedHosts: opcoes.aberto ? true : undefined,
        fs: {
          strict: true,
          allow: [path.join(__dirname, "interface"), path.join(__dirname, "node_modules")],
          deny: [".env", ".env.*", "*.{crt,pem}", "**/config.json", "**/dados/**", "**/.git/**"],
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(opcoes.porta, opcoes.host, () => {
    const endereco = opcoes.host === "::1" ? "[::1]" : opcoes.host;
    console.log(`FrameAnything em http://${endereco}:${opcoes.porta}` +
      (opcoes.aberto ? " (aberto para a rede: IA desligada)" : ""));
    if (pacote || piloto) {
      const troca = pacote && swapStatus(__dirname);
      const retomar = troca?.ativo && ["verificando", "reiniciando"].includes(troca.fase);
      const tela = retomar ? "RETOMAR" : "/#/";
      console.log("PRONTO " + tela);
      if (pacote && !retomar && process.platform === "linux" && !process.argv.includes("--sem-janela"))
        abrirNoLinux("http://127.0.0.1:" + opcoes.porta + tela);
    }
  });
}

iniciar().catch(err => {
  console.error("Falha ao iniciar o servidor FrameAnything:", err);
  process.exit(1);
});
