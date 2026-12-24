const locais = ["127.0.0.1", "localhost", "::1"];

export function soSemRede(aberto) {
  return (_req, res, next) => aberto
    ? res.status(403).json({ erro: "A IA do estúdio só funciona com o servidor fechado para este PC." })
    : next();
}

export function lerOpcoes(argv = process.argv, env = process.env) {
  const valor = nome => {
    const i = argv.indexOf(nome);
    if (i < 0) return;
    if (!argv[i + 1] || argv[i + 1].startsWith("--")) throw new Error("Falta o valor de " + nome);
    return argv[i + 1];
  };
  const porta = Number(valor("--port") || env.DEFAULT_APP_PORT || env.PORT || 3000);
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535) throw new Error("Porta inválida.");
  const host = valor("--host") || "127.0.0.1";
  return { porta, host, aberto: !locais.includes(host), prod: argv.includes("--prod") || env.NODE_ENV === "production" };
}

export function hostPermitido(host, porta) {
  return ["localhost", "127.0.0.1", "[::1]"].some(nome =>
    host === nome + ":" + porta || (porta === 80 && host === nome));
}

export function soDestePc({ porta, aberto }) {
  return (req, res, next) => {
    if (aberto) return next();
    // Até um GET iniciado por outra página pode alterar uma simulação. Um
    // serviço local em outra porta também é uma origem distinta do estúdio.
    const site = req.headers["sec-fetch-site"];
    const outraPagina = (site === "cross-site" || site === "same-site") && /^\/api(?:\/|$)/i.test(req.path);
    const origem = req.headers.origin;
    if (!outraPagina && hostPermitido(req.headers.host, porta) &&
        (origem === undefined || (origem.startsWith("http://") && hostPermitido(origem.slice(7), porta)))) {
      return next();
    }
    res.status(403).json({ erro: "Este estúdio só atende este computador." });
  };
}
