import express from "express";
import { soSemRede } from "../rede.js";
import { SwapError } from "./apply.js";
import { exact, requireUpdate, UpdateError } from "./manifest.js";
import { createUpdater, PACKAGE_LIMIT } from "./service.js";

function codeOf(e) {
  if (e instanceof UpdateError) return e.code;
  if (e instanceof SwapError) return ({
    SISTEMA: "installer", BACKUP: "previous", PERMISSAO: "permissions", EM_ANDAMENTO: "busy",
    RAIZ: "structure", PREPARADA: "structure",
  })[e.code] ?? "helper";
  if (["EACCES", "EPERM", "EROFS"].includes(e.code)) return "permissions";
  if (e.code === "ENOSPC") return "disk";
  if (e.type === "entity.too.large") return "limit";
  if (e.status === 400 || e.status === 415) return "invalid";
  return "prepare";
}

export function mountUpdates(router, { open, restart, inUse, ...options }) {
  const base = "/ads/updates";
  let writes = 0;
  const service = createUpdater({ ...options, busy: () => writes > 0 || inUse() || !restart });
  const small = express.json({ limit: "1kb", inflate: false });
  const file = express.raw({ type: "application/octet-stream", limit: PACKAGE_LIMIT, inflate: false });
  const response = fn => async (req, res, next) => {
    try { res.json(await fn(req)); }
    catch (e) { next(e); }
  };

  router.use(base, soSemRede(open), (req, res, next) => {
    res.set({ "Cache-Control": "no-store", "Cross-Origin-Resource-Policy": "same-origin", "X-Content-Type-Options": "nosniff" });
    if (req.method === "GET" || req.method === "HEAD") return next();
    if (req.method !== "POST" || req.headers.origin !== "http://" + req.headers.host ||
        req.headers["sec-fetch-site"] !== "same-origin" || req.get("X-FrameAnything-Update") !== "1")
      return res.status(403).json({ code: "origin" });
    if (!req.is(req.path === "/file" ? "application/octet-stream" : "application/json"))
      return res.status(415).json({ code: "invalid" });
    if (service.locked()) return res.status(409).json({ code: "busy" });
    next();
  });
  router.get(base, response(service.info));
  router.get(base + "/health", response(service.health));
  router.post(base + "/check", small, response(req => {
    requireUpdate(exact(req.body, []));
    return service.check();
  }));
  router.post(base + "/file", file, response(req => {
    requireUpdate(Buffer.isBuffer(req.body) && req.body.length);
    return service.check(req.body);
  }));
  router.post(base + "/install", small, response(async req => {
    requireUpdate(exact(req.body, ["ticket", "confirm"]) && req.body.confirm === true && typeof req.body.ticket === "string");
    const result = await service.install(req.body.ticket);
    // The helper is ready. Even if the original browser tab closes we must release app/.
    setTimeout(restart, 900).unref();
    return result;
  }));
  router.use(base, (err, _req, res, _next) => {
    const code = codeOf(err);
    res.status(["busy", "ticket", "changed", "previous"].includes(code) ? 409 :
      code === "network" ? 502 : code === "limit" ? 413 : 400).json({ code });
  });

  // Run before all other body parsers, including the upload and media handlers.
  router.use((req, res, next) => {
    const writesData = !["GET", "HEAD"].includes(req.method) || /^\/ads\/render-stream\/?$/i.test(req.path);
    if (service.locked() && (writesData || /^\/ads\/chat\/eventos\/?$/i.test(req.path)))
      return res.status(409).json({ code: "busy" });
    if (writesData) {
      writes++;
      res.once("close", () => { writes--; });
    }
    next();
  });
  return service;
}
