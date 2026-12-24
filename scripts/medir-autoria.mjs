// Ensaio manual e isolado com a conta Claude do estúdio. Nunca roda no CI.
// Apenas instruções sintéticas e biblioteca distribuída. Não salva a prévia.
import express from "express";
import { join, resolve } from "node:path";
import { avaliarPrograma, formasComRecorte, tempoDoPrograma } from "../interface/src/studio/programaVisual.js";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { criarApiRouter } from "../server/api.js";
import { criarSkillsVideo } from "../server/skillsVideo.js";
import { criarPainel } from "./diagnostico/servidor.mjs";
import { soDestePc } from "../server/rede.js";
import { montarInterface } from "../server/interfaceEstatica.js";
import { servir, pastaTemporaria, aoEncerrar } from "../server/apoioTeste.js";

const [caso, aceite] = process.argv.slice(2);
if (!["curto", "completo", "compacto"].includes(caso) || aceite !== "--usar-cota-claude") {
  throw new Error("Escolha curto, completo ou compacto e autorize a cota com --usar-cota-claude.");
}
const selecao = { ia:"claude", modelo:"opus", esforco:"medium" };
const finais = [];
const t = { after: fn => finais.push(fn) };
try {
  const pasta = pastaTemporaria(t);
  const app = express();
  const { porta, url } = await servir(t, app);
  app.use(soDestePc({ porta, aberto: false }));
  const dist = resolve("dist");
  // Mesmo pedido, conta, esforço e dados iniciais. Só a assinatura da
  // ferramenta de autoria muda entre os dois ensaios do relógio.
  let enviado = false;
  app.post("/api/studio/chat", express.json(), (req, res, next) => {
    if (enviado || req.body.producao !== true) return res.sendStatus(409);
    enviado = true;
    req.body.selecao = selecao;
    next();
  });
  app.get("/api/studio/acoes", (_req, res, next) => {
    const json = res.json.bind(res);
    res.json = dados => {
      const a = dados.acoes?.find(x => x.nome === "programar_cena");
      if (a && caso !== "curto") {
        const campo = caso === "completo" ? "programa" : "formas";
        const { id, cenaId, [campo]: arte } = a.entrada.properties;
        a.entrada = { ...a.entrada, properties: { id, cenaId, [campo]: arte }, required: ["id","cenaId",campo] };
        a.descricao = "Para este teste, envie a cena completa no campo " + campo + ". " + a.descricao;
      }
      return json(dados);
    };
    next();
  });
  const indisponivel = () => { throw Error("Login desativado durante a medição."); };
  const router = criarApiRouter({}, {
    recursosProducao: { direcao:true, skills:true, motion:true },
    urlEstudio: url, pastaDados:pasta, dist, iniciarLogin:indisponivel, sairDoPrograma:indisponivel,
    pastasVideo: { motion:resolve("motion_pacotes", "_vitrine") },
    skillsVideo: criarSkillsVideo({ pasta:join(pasta,"biblioteca"), incluirCinetic:true }),
  });
  aoEncerrar(t, () => router.fechar());
  app.use("/api",router);
  montarInterface(app,dist);
  const modelos = await (await fetch(url + "/api/studio/ias/claude/modelos")).json();
  if (!modelos.modelos?.some(m => m.id === selecao.modelo && m.nome === "Opus 5.5" &&
      m.esforcos?.includes(selecao.esforco))) throw Error("Opus 5.5 médio indisponível.");
  const painel = criarPainel({portaEstudio:porta});
  painel.servidor.listen(0,"127.0.0.1");
  await once(painel.servidor,"listening");
  aoEncerrar(t, () => painel.fechar());
  const origem = "http://127.0.0.1:" + painel.servidor.address().port;
  const canal = await fetch(origem + "/eventos");
  aoEncerrar(t, () => canal.body.cancel());
  const proc = spawn(process.platform === "win32" ? "python" : "python3",
    ["-I","-B","-X","utf8","scripts/medir_autoria.py",url,origem,caso],
    { stdio:"inherit", windowsHide:true });
  const [codigo] = await once(proc, "close");
  if (codigo !== 0) process.exitCode = 1;
  else {
    const { conversaId } = await (await fetch(url + "/api/studio/chat")).json();
    const rota = url + "/api/studio/chat/producao?" + new URLSearchParams({ conversaId });
    const { entrada } = await (await fetch(rota)).json();
    const programa = entrada.plano.cenas[0].composicao;
    const quadros = Array.from({length:150}, (_,i) => avaliarPrograma(programa, tempoDoPrograma(i,0,150)));
    const falhas = [];
    if (formasComRecorte(programa).length) falhas.push("possível recorte");
    if (caso !== "curto") {
      const inicio = quadros[0], fim = quadros.at(-1);
      const ponteiro = inicio.findIndex((f,i) => fim[i].transformacao.graus - f.transformacao.graus === 360);
      if (ponteiro < 0 || quadros.some((formas,i) => i && formas[ponteiro].transformacao.graus <=
          quadros[i-1][ponteiro].transformacao.graus)) falhas.push("giro não contínuo");
      if (quadros.some(q => q.some(f => f.transformacao.alpha===0 || f.transformacao.escala===0))) falhas.push("peça invisível");
      // Valida a distribuição das doze marcas, sem presumir cor ou tamanho.
      const angulos = inicio.flatMap(({transformacao:{x,y}},i) =>
        i !== ponteiro && Math.hypot(x,y)>40 ? [Math.atan2(y,x)*180/Math.PI] : []).sort((a,b)=>a-b);
      if (angulos.length !== 12 || angulos.some((a,i)=>Math.abs((angulos[i+1]??angulos[0]+360)-a-30)>2))
        falhas.push("conferir posicionamento das marcas");
    }
    console.log("Quadros avaliados",quadros.length,"avisos geométricos",falhas);
    if (falhas.length) process.exitCode = 1;
  }
} finally {
  for (const f of finais.reverse()) await f();
}
