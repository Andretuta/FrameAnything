import { transicoes } from "./sinaisReferencia.js";

// Características visuais de amostras pequenas. Os valores de "visual"
// são sugestões editáveis. Não há classificação semântica de conteúdo.
const limitar = (n, min, max) => Math.round(Math.max(min,Math.min(max,n)));
const media = xs => xs.reduce((s,x)=>s+x,0)/Math.max(1,xs.length);
const hex = rgb => "#" + rgb.map(n=>limitar(n,0,255).toString(16).padStart(2,"0")).join("");
const luz = ([r,g,b]) => .2126*r+.7152*g+.0722*b;
const distancia = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

export function medirQuadro({ data, width:w, height:h }) {
  const hist = new Float32Array(64), cinza = new Uint8Array(w*h);
  const paleta = new Map();
  let soma=0, quadrado=0, sat=0, borda=0, centro=0, nb=0;
  for(let i=0; i<w*h; i++){
    const [r,g,b]=[data[4*i],data[4*i+1],data[4*i+2]];
    const l=luz([r,g,b]);
    cinza[i]=l;
    soma+=l; quadrado+=l*l;
    sat+=(Math.max(r,g,b)-Math.min(r,g,b))/Math.max(30,r,g,b);
    const x=i%w, y=Math.floor(i/w);
    if(x<w*.15 || x>=w*.85 || y<h*.15 || y>=h*.85){borda+=l;nb++;}
    else centro+=l;
    const k=(r>>6)*16+(g>>6)*4+(b>>6);
    hist[k]+=1/(w*h);
    const a = paleta.get(k) ?? [0,0,0,0];
    a[0]+=r;a[1]+=g;a[2]+=b;a[3]++; paleta.set(k,a);
  }
  const n=w*h;
  const cores = Array.from(paleta.values(),a=>({ peso:a[3]/n, rgb:a.slice(0,3).map(v=>v/a[3]) }))
    .sort((a,b)=>b.peso-a.peso).slice(0,8);
  return { hist, cinza, cores, w, h, brilho:soma/n, contraste:Math.sqrt(Math.max(0,quadrado/n-(soma/n)**2)),
    saturacao:sat/n, vinheta:centro/Math.max(1,n-nb)-borda/Math.max(1,nb) };
}

// Cortes prováveis por troca de histograma. Nos demais pares, um
// deslocamento coerente exige melhora real sobre a imagem sem deslocamento.
function diferenca(a,b) {
  let hist=0;
  for(let i=0;i<a.hist.length;i++) hist+=Math.abs(a.hist[i]-b.hist[i])/2;
  const {w,h} = a;
  function desvio(dx,dy){
    let delta=0,n=0;
    for(let y=2;y<h-2;y+=2) for(let x=2;x<w-2;x+=2) {
      delta+=Math.abs(a.cinza[y*w+x]-b.cinza[(y+dy)*w+x+dx]);n++;
    }
    return delta/Math.max(1,n);
  }
  const inicio=desvio(0,0);
  if(hist>.48 && inicio>22)return {corte:true};
  let melhor=inicio, direcao="";
  if(inicio>4) for(const [x,y] of [[-2,0],[2,0],[0,-2],[0,2],[-1,0],[1,0],[0,-1],[0,1]]){
    const d=desvio(x,y);
    if(d<melhor){melhor=d;direcao=x ? "horizontal" : "vertical";}
  }
  return { corte:false, direcao: melhor<inicio*.7 ? direcao : "", mudanca:inicio };
}

export function sintetizarReferencia(quadros, segundos=0) {
  if(!quadros.length) throw new Error("Não consegui ler os quadros da referência.");
  const pares=quadros.slice(1).map((q,i)=>diferenca(quadros[i],q));
  const {escurecer,clarear}=transicoes(quadros);
  const cortes=Math.max(0,pares.filter(p=>p.corte).length-escurecer-clarear);
  const mov=pares.filter(p=>!p.corte);
  return {
    segundos, quadros:quadros.length, cortes, escurecer,clarear, mudanca:media(mov.map(p=>p.mudanca)),
    horizontal:mov.filter(p=>p.direcao==="horizontal").length,
    vertical:mov.filter(p=>p.direcao==="vertical").length,
    paleta:quadros.flatMap(q=>q.cores.map(c=>({...c,peso:c.peso/quadros.length}))),
    ...Object.fromEntries(["brilho","contraste","saturacao","vinheta"].map(k=>[k,media(quadros.map(q=>q[k]))])),
  };
}
export function combinarReferencias(itens) {
  if(!itens.length || itens.length>3) throw new Error("Escolha de uma a três referências.");
  const videos=itens.filter(i=>i.segundos);
  const m = k=>media(itens.map(i=>i[k]));
  const grupos=[];
  for(const {rgb,peso} of itens.flatMap(i=>i.paleta).sort((a,b)=>b.peso-a.peso)){
    const igual=grupos.find(g=>distancia(g.rgb,rgb)<48);
    if(!igual)grupos.push({rgb,peso});
    else{
      igual.rgb=igual.rgb.map((v,i)=>(v*igual.peso+rgb[i]*peso)/(igual.peso+peso));
      igual.peso+=peso;
    }
  }
  const cores=grupos.sort((a,b)=>b.peso-a.peso).slice(0,6).map(g=>g.rgb);
  const fundo=cores[0];
  const tinta=cores.find(c=>Math.abs(luz(c)-luz(fundo))>85) ?? (luz(fundo)>130 ? [23,25,29] : [253,244,218]);
  const segundos=videos.reduce((s,v)=>s+v.segundos,0);
  const cortes=videos.reduce((s,v)=>s+v.cortes,0);
  const horizontal=m("horizontal"), vertical=m("vertical");
  const paraPreto=m("escurecer"), paraBranco=m("clarear");
  const transicao=paraPreto>paraBranco ? "escurecer" : paraBranco>paraPreto ? "clarear" : "corte";
  const bpms=videos.map(v=>v.bpm).filter(Boolean);
  const bpm=bpms.length && Math.max(...bpms)-Math.min(...bpms)<=6 ? Math.round(media(bpms)) : null;
  const faixas=itens.flatMap(i=>i.faixas || []);
  const achados=faixas.filter(Boolean);
  const maioria=achados.map(a=>achados.filter(b=>Math.abs(a.alturaLegenda-b.alturaLegenda)<6))
    .sort((a,b)=>b.length-a.length)[0];
  let texto=null;
  if(maioria?.length >= Math.ceil(faixas.length*.45)) {
    const central=maioria.sort((a,b)=>a.escala-b.escala)[Math.floor(maioria.length/2)];
    texto={ ...central, alturaLegenda:Math.round(media(maioria.map(f=>f.alturaLegenda))) };
  }
  const eixo=Math.max(horizontal,vertical) >= 2 && Math.max(horizontal,vertical)>1.4*Math.min(horizontal,vertical)
    ? horizontal>vertical ? "horizontal" : "vertical" : null;
  return {
    paleta:cores.map(hex), segundos, cortes, eixo, bpm, texto, transicao,
    quadros:itens.reduce((s,i)=>s+i.quadros,0),
    duracaoMedia:cortes ? Math.round(100*segundos/(videos.length+cortes))/100 : null,
    visual:{ fundo:hex(fundo),tinta:hex(tinta), contraste:limitar(100+(m("contraste")-53)*.65,70,135),
      luz:limitar(100+(m("brilho")-128)*.22,75,125), saturacao:limitar(100+(m("saturacao")-.4)*85,65,145),
      vinheta:limitar(m("vinheta")*.75,0,60),
      ...(videos.length && {transicao,movimento:limitar(40+media(videos.map(v=>v.mudanca))*3.5,40,145)}) },
  };
}
