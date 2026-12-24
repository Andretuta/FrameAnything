import express from "express";
import { join } from "node:path";

// O HTML escolhe a versão. Só os arquivos que o Vite nomeou pelo conteúdo
// podem ser usados em visitas futuras sem consultar o servidor local.
export function montarInterface(app, dist) {
  app.use(express.static(dist, {
    setHeaders(res, arquivo) {
      if (arquivo.endsWith(".html")) res.set("Cache-Control", "no-store");
      else if (/-[\w-]{8}\.(js|css|woff2|ttf|svg|png)$/.test(arquivo)) {
        res.set("Cache-Control", "public, max-age=31536000, immutable");
      }
    },
  }));
  app.use("/assets", (_req, res) => res.set("Cache-Control", "no-store").sendStatus(404));
  app.get("*", (_req, res) => res.set("Cache-Control", "no-store").sendFile(join(dist, "index.html")));
}
