import test from "node:test";
import assert from "node:assert/strict";
import { avaliarPrograma } from "../../interface/src/studio/programaVisual.js";
import { programaVinil } from "../../server/exemploMotionTeste.js";
import { compilarArteTsx, exportarArteTsx } from "./arte-tsx.mjs";

test("a fonte de autoria tem ida e volta e só descreve geometria",()=>{
  const p=programaVinil();
  assert.deepEqual(compilarArteTsx(exportarArteTsx(p)),p);
  const fonte='<Cena><Disco raio={80} cor="#FF8428"><Chave t={0} x={0} y={0} graus={0} escala={1} alpha={1}/></Disco></Cena>';
  assert.equal(compilarArteTsx(fonte).formas[0].raio,80);
  for(const s of [fonte.replace("{80}","{tamanho()}"),fonte.replace("<Cena>","<Cena {...props}>"),
     fonte.replace("Disco","Imagem"),fonte+fonte,"export default "+fonte,"x".repeat(65537)])
    assert.throws(()=>compilarArteTsx(s));
});

test("ida e volta preserva os quatro tipos, subpixels e quadros fora de ordem", () => {
  const p = programaVinil();
  const chave = {t:0,x:-.125,y:1e-9,alpha:.24,escala:1.5,graus:-360};
  p.formas.push({tipo:"retangulo",cor:"#dD7722",altura:54,largura:105,chaves:[chave]});
  const fonte = exportarArteTsx(p);
  assert.ok(fonte.includes("y={0.000000001}"));
  const q = compilarArteTsx(fonte);
  assert.deepEqual(q,p);
  assert.equal(exportarArteTsx(q),fonte);
  for (const t of [500,1000,0,333,0]) assert.deepEqual(avaliarPrograma(q,t),avaliarPrograma(p,t));
  assert.throws(() => exportarArteTsx({...p, caminho:"qualquer"}));
});

test("a fonte só admite os literais e a árvore de desenho", () => {
  const chave = '<Chave t={0} x={0} y={0} graus={0} escala={1} alpha={1}/>';
  const disco = '<Disco raio={40} cor="#ffffff">' + chave + '</Disco>';
  const cena = '<Cena>' + disco + '</Cena>';
  const ruins = [null, 1, {}, "", "<Cena/>", cena+";", "/*nota*/"+cena, "//nota\n"+cena,
    "import 'x';"+cena, "("+cena+")", cena.replace("40","40/* a */"),
    cena.replace("40","1e2"), cena.replace("40","1_0"), cena.replace("40","0x20"),
    cena.replace("40","20+20"), cena.replace("40","0"), cena.replace("40","true"),
    cena.replace("40","-valor"), cena.replace("40","1 as number"),
    cena.replace('cor=', 'id={0} cor='), cena.replace("cor=", 'raio={1} cor='),
    cena.replace("cor=",'onLoad={f} cor='), cena.replace("raio=",'__proto__={1} raio='),
    cena.replace("#ffffff","red"), cena.replace('"#ffffff"','{"#ffffff"}'),
    cena.replace(chave,"texto"), cena.replace(chave,"{}"), cena.replace(chave, "{/*x*/}"+chave),
    cena.replace(chave,chave+chave), cena.replace("alpha={1}", "alpha={1.01}"),
    cena.replace("Chave","a.Chave"), cena.replace("Chave","Chave<A>"),cena.replace('Cena>', 'Cena<T>>'),
    cena.replace(disco,disco.repeat(97)),cena.replace("</Cena>", "  "),
    "\u3000".repeat(22000)+cena, "<Cena>"+"(".repeat(10000)+"</Cena>"];
  for (const s of ruins) assert.throws(() => compilarArteTsx(s), SyntaxError, String(s).slice(0,100));
  const fonte = pontos => '<Cena><Poligono pontos={'+pontos+'} cor="#ff0000">'+chave+'</Poligono></Cena>';
  assert.deepEqual(compilarArteTsx(fonte("[[-2,.5],[1,1],[2,0]]")).formas[0].pontos,[[-2,.5],[1,1],[2,0]]);
  for (const p of ["[]","[[1,1],[2,2],[3,n]]","[[1,1],,[2,3]]","[...[a], [1,0],[1,1]]",
    "[[1,1],[2,3],[4,5],]", "[[1,1,],[2,3],[4,5]]", "[[1,1],[2,3],[4,5,6]]","[[1,1],[2,3],[4,f()]]"]) assert.throws(() => compilarArteTsx(fonte(p)), SyntaxError);
});

test("limita a fonte por bytes UTF-8, inclusive espaços e quebras de linha", () => {
  const p = programaVinil(), fonte = exportarArteTsx(p);
  const limite = " ".repeat(65536 - Buffer.byteLength(fonte)) + fonte;
  assert.deepEqual(compilarArteTsx(limite), p);
  assert.throws(() => compilarArteTsx(limite + " "), SyntaxError);
  assert.throws(() => compilarArteTsx(limite.slice(1) + "\u3000"), SyntaxError);
});

test("a expansão decimal tem erro de saída específico sem ecoar a entrada", () => {
  const formas = Array.from({ length: 9 }, () => ({
    tipo: "disco", raio: 80, cor: "#AABBCC",
    chaves: Array.from({ length: 14 }, (_, t) => ({ t, x: Number.MIN_VALUE, y: Number.MIN_VALUE, graus: 1, escala: 1, alpha: 1 })),
  }));
  assert.throws(() => exportarArteTsx({ v: 1, formas }), { name: "RangeError", message: /64 KiB/ });
  assert.throws(() => exportarArteTsx(null), { name: "TypeError", message: /exportar/ });
});
