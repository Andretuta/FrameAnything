import { criarAdsStore } from "../server/adsStore.js";
import { criarDirecao } from "../server/direcaoCriativa.js";
import { pedidoOrbital } from "../server/exemploProducaoTeste.js";
import { exemploCena3d } from "../interface/src/studio/cena3d.js";
import { programaVinil } from "../server/exemploMotionTeste.js";
import { programarCena } from "../server/montagem.js";
import { salvarVideo } from "../server/revisaoVideo.js";
import { preparar } from "../server/motores/plano.js";

// O relógio começa no pedido já recebido. Rede, IA, disco e encoder ficam fora.
function compilar(ads, nivel) {
  const { entrada } = criarDirecao(ads, pedidoOrbital());
  if (nivel !== "base") {
    for (const cena of entrada.plano.cenas) entrada.plano = programarCena(entrada.plano, cena.id, programaVinil());
  }
  entrada.plano.cenas[1].efeito = nivel === "foco" ? "foco" : "corte";
  return entrada;
}

function medirCompilacao(ads) {
  for (const nivel of ["base", "arte", "foco"]) {
    const tempos = [];
    for (let i = -5; i < 30; i++) {
      const inicio = performance.now();
      compilar(ads, nivel);
      if (i >= 0) tempos.push(performance.now() - inicio);
    }
    tempos.sort((a,b) => a-b);
    const p95 = tempos[Math.ceil(.95 * tempos.length) - 1];
    console.log(`Compilação local · ${nivel} · 30 amostras · p95 ${p95.toFixed(2)} ms`);
  }
}

// Esta rota só existe no servidor efêmero de teste e usa arte sintética.
export function montarTesteDeArte(app) {
  const ads = criarAdsStore();
  if (process.env.ESTUDIO_QA_MEDIR === "1") medirCompilacao(ads);
  const entrada = compilar(ads, "foco");
  const salvo = salvarVideo(ads, entrada, false, () => true, {motion:true});
  const { ficha, video } = preparar(ads, salvo.id);
  if (!video || ficha.bloqueios.length) throw Error(ficha.bloqueios.join(" "));
  app.get("/qa/vinil.json", (_req, res) => res.json(video));
  app.get("/qa/entrada.json", (_req, res) => res.json(entrada));
  const prisma = structuredClone(entrada);
  prisma.plano.cenas[0].composicao = {v:2,cena3d:exemploCena3d(),
    escolha:{motor:"raea", versao:"0.2.0", motivo:"Mostrar os três eixos da peça."}};
  prisma.plano.cenas[1].composicao.escolha = {motor:"hyperframes",versao:"0.10.58",motivo:"Linhas de referência."};
  app.get("/qa/prisma.json", (_req, res) => res.json(prisma));
}

// O adaptador de QA usa as mesmas ações HTTP e permissões que um provedor.
// Só o formulário do gravador pode pedir os MP4.
export async function criarVinil(agir, en = false, {motion = true, skills = true} = {}) {
  const pedido = pedidoOrbital();
  if (en) {
    pedido.direcao.conceito = "Spinning vinyl record";
    pedido.direcao.publico = "Partygoers";
    pedido.cenas[1].texto = "Tonight, 8 PM";
  }
  await agir("planejar_producao", pedido);
  if (motion) for (const cenaId of ["c1", "c2"])
    await agir("programar_cena", {id:"novo", cenaId, programa:programaVinil()});
  if (skills) await agir("aplicar_skill", {id:"novo", skill:"cinetic-studio",
    operacao:"efeito", cenaId:"c2", efeito:"foco"});
  return en ? "The draft is ready." : "A prévia está pronta.";
}
