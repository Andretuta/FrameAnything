// Contrato de autoria compartilhado pelo chat, leitor e prévia. Sem nomes de
// arquivos, fontes externas nem trechos de código. A IA escolhe a composição.
const numero = (minimum, maximum) => ({type:"number", minimum, maximum});
const vetor = (min, max) => ({type:"array",items:numero(min,max),minItems:3,maxItems:3});
const objeto = (properties,required) => ({type:"object",properties,required,additionalProperties:false});
const cor = { type:"string",pattern:"^#[0-9A-Fa-f]{6}$" };
const pos = vetor(-30,30), graus = vetor(-1440,1440);
const camera = objeto({
  de:pos, ate:pos, alvo:pos, fov:numero(12,100), orbita:numero(-720,720),
},["de"]);
const luz = objeto({
  tipo:{type:"string",enum:["sol","ponto"]},posicao:pos,cor,intensidade:numero(1,2_000_000),
},["tipo","posicao","cor","intensidade"]);
const peca = objeto({
  tipo:{type:"string",enum:["caixa","esfera","cilindro","anel","cone"]},
  tamanho:vetor(.002,30),posicao:pos,ate:pos,rotacao:graus,giro:graus,orbita:graus,cor,
  metal:numero(0,1),rugosidade:numero(.05,1),brilho:numero(0,3),opacidade:numero(.05,1),
  espessura:numero(.005,.45),repetir:{type:"integer",minimum:1,maximum:64},
},["tipo","tamanho","posicao","cor"]);
export const schemaCena3d = objeto({
  camera, luzes:{type:"array",items:luz,minItems:1,maxItems:5},
  objetos:{type:"array",items:peca,minItems:1,maxItems:48},
  ambiente:numero(0,1000),suave:{type:"boolean"},
},["camera","luzes","objetos"]);

// Subconjunto fechado do esquema acima. Não importar um compilador de schemas
// no navegador nem percorrer propriedades livres dos projetos importados.
function confere(v,s) {
  switch (s.type) {
    case "string": return typeof v==="string" && (s.enum ? s.enum.includes(v) : /^#[\da-f]{6}$/i.test(v));
    case "number": case "integer": return Number.isFinite(v) && v>=s.minimum && v<=s.maximum && (s.type==="number" || Number.isInteger(v));
    case "boolean": return typeof v==="boolean";
    case "object": return simples(v) && s.required.every(k=>Object.hasOwn(v,k)) &&
      Object.keys(v).every(k=>Object.hasOwn(s.properties,k) && confere(v[k],s.properties[k]));
    case "array":
      if (!Array.isArray(v) || v.length<s.minItems || v.length>s.maxItems) return false;
      for (let i=0;i<v.length;i++) if (!Object.hasOwn(v,i) || !confere(v[i],s.items)) return false;
      return true;
    default: return false;
  }
}
const simples = v => v!=null && typeof v==="object" &&
  (Object.getPrototypeOf(v)===Object.prototype || Object.getPrototypeOf(v)===null);
export function escolhaValida(e) {
  return simples(e) && Object.keys(e).length===3 && ["motor","versao","motivo"].every(k=>Object.hasOwn(e,k))
    && ["raea","hyperframes","cinetic"].includes(e.motor)
    && typeof e.versao==="string" && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(e.versao)
    && (e.motor!=="cinetic" || e.versao==="1.0.0")
    && typeof e.motivo==="string" && e.motivo.length<=160 && e.motivo.trim().length>0
    && !/[<>\x00-\x1f\x7f\\]|(?:https?|file|data):|www\.|(?:sk|ghp)[_-][a-z0-9_-]{10,}/i.test(e.motivo);
}

export function cena3dValida(c) {
  if (!confere(c,schemaCena3d)) return false;
  const {de,ate=de,alvo=[0,0,0]}=c.camera;
  // O eixo de visão não pode coincidir com o eixo vertical durante o percurso.
  const x=de[0]-alvo[0], z=de[2]-alvo[2], dx=ate[0]-de[0], dz=ate[2]-de[2];
  const t=Math.max(0,Math.min(1,-(x*dx+z*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x+t*dx,z+t*dz)>=.1 &&
    c.luzes.every(l=>l.tipo!=="sol" || (Math.hypot(l.posicao[0],l.posicao[2])>=.01 && l.intensidade<=80_000)) &&
    c.objetos.every(o=>o.espessura===undefined || o.tipo==="anel") &&
    c.objetos.reduce((n,o)=>n+(o.repetir??1),0)<=160;
}

export function ajudaCena3d(idioma) {
  return idioma==="en"
    ? "RAEA 3D: use cena3d with camera.de (XYZ, Y up, Z toward viewer), optional ate, alvo, fov in degrees, orbita around Y. Light tipo sol (lux, e.g. 9000) or ponto (lumens). Each object has XYZ tamanho (full dimensions), posicao, optional ate, rotacao and added giro in degrees, orbita around origin, metal, rugosidade, brilho, opacidade. anel: espessura is tube radius relative to outer radius. repetir distributes around Z, 160 parts total. suave eases motion. No files or code."
    : "RAEA 3D: use cena3d com camera.de (XYZ, Y para cima, Z para o observador), ate, alvo, fov em graus e orbita em Y opcionais. Luz tipo sol (lux, ex. 9000) ou ponto (lúmens). Cada objeto tem tamanho XYZ total, posicao e opcionais ate, rotacao e giro adicional em graus, orbita ao redor da origem, metal, rugosidade, brilho e opacidade. No anel, espessura é o raio do tubo relativo ao raio externo. repetir distribui em Z, até 160 peças. suave suaviza o movimento. Sem arquivos ou código.";
}

export function exemploCena3d() {
  return {camera:{de:[0,1,6],ate:[1,0,5],fov:40},
    luzes:[{tipo:"sol",posicao:[3,4,5],cor:"#fff4e5",intensidade:9000}],
    objetos:[{tipo:"caixa",tamanho:[1.5,1.5,1.5],posicao:[0,0,0],giro:[0,120,0],cor:"#ff9038"}]};
}

// Mesma pose no editor e na inspeção de enquadramento, sem depender de WebGL.
const rad=Math.PI/180, zero=[0,0,0];
const misturar=(a,b,t)=>b ? a.map((v,i)=>v+(b[i]-v)*t) : a;
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const produto=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const normal=v=>{const n=Math.hypot(...v); return v.map(x=>x/n);};
export function pose3d(c,u) {
  const t=c.suave ? u*u*(3-2*u) : u;
  const a=c.camera, alvo=a.alvo??zero;
  const [x,y,z]=sub(misturar(a.de,a.ate,t),alvo);
  const r=(a.orbita??0)*rad*t, s=Math.sin(r), k=Math.cos(r);
  return {t,alvo,olho:[alvo[0]+x*k+z*s,alvo[1]+y,alvo[2]+z*k-x*s]};
}

// Cada plano do campo de visão tem uma normal para dentro. Testamos a extensão
// da forma nesse eixo, na ordem inversa das rotações XYZ usadas pelo render.
function inversa([x,y,z],[a,b,c]) {
  const v=y*Math.cos(a)+z*Math.sin(a), w=z*Math.cos(a)-y*Math.sin(a);
  const u=x*Math.cos(b)-w*Math.sin(b);
  return [u*Math.cos(c)+v*Math.sin(c), v*Math.cos(c)-u*Math.sin(c), x*Math.sin(b)+w*Math.cos(b)];
}
function alcance(o,n) {
  const [x,y,z]=n.map((v,i)=>v*o.tamanho[i]*.5);
  if (o.tipo==="caixa") return Math.abs(x)+Math.abs(y)+Math.abs(z);
  if (o.tipo==="esfera") return Math.hypot(x,y,z);
  if (o.tipo==="anel") {
    const e=o.espessura??.11;
    return Math.hypot(x,y)*(1-e)+Math.hypot(x,y,z)*e;
  }
  // Usar o cilindro envolvente também para cones.
  return Math.hypot(x,z)+Math.abs(y);
}
function recortes(c,u) {
  const {t,alvo,olho}=pose3d(c,u);
  const frente=normal(sub(alvo,olho));
  const [x,y,z]=frente;
  const direita=normal([-z,0,x]);
  const cima=[-direita[2]*y,direita[2]*x-direita[0]*z,direita[0]*y];
  const abertura=Math.tan((c.camera.fov??40)*rad/2);
  const planos=[direita,cima].flatMap(eixo=>[-1,1].map(s=>frente.map((v,i)=>v*abertura+s*eixo[i])));
  const fora=[];
  c.objetos.forEach((o,i)=>{
    const pos=misturar(o.posicao,o.ate,t);
    const orb=(o.orbita??zero).map(v=>v*rad*t);
    const rot=(o.rotacao??zero).map((v,j)=>(v+t*(o.giro?.[j]??0))*rad);
    const n=o.repetir??1;
    const corta=planos.some(plano=>{
      const eixo=inversa(plano,orb);
      for(let j=0;j<n;j++){
        const local=j===0 ? eixo : inversa(eixo,[0,0,2*Math.PI*j/n]);
        const margem=produto(local,pos)-produto(plano,olho);
        if(margem+1e-6<alcance(o,inversa(local,rot))) return true;
      }
      return false;
    });
    if(corta) fora.push(i+1);
  });
  return fora;
}

// Somente para cenas validadas. Três amostras de geometria indicam possíveis
// recortes, inclusive os intencionais. Não avaliam luz, legibilidade ou oclusão.
export function inspecionarCena3d(c) {
  return {inicio:recortes(c,0),meio:recortes(c,.5),fim:recortes(c,1)};
}
