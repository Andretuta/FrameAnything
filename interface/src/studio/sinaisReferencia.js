// Ritmo de ataques regulares, em janelas de 10 ms. Voz, silêncio e trechos
// sem repetição não devem render uma leitura de BPM com falsa precisão.
export function pulsacao(amostras, taxa) {
  const passo = Math.round(taxa/100);
  if (passo<1 || amostras.length<taxa*3) return null;
  const n=Math.min(1500,Math.floor(amostras.length/passo));
  const energia=new Float32Array(n);
  let pico=0, antiga=0, media=0;
  for(let i=0;i<n;i++){
    let soma=0;
    for(let j=i*passo;j<(i+1)*passo;j++)soma+=amostras[j]**2;
    const valor=Math.sqrt(soma/passo);
    energia[i]=Math.max(0,valor-antiga);
    pico=Math.max(pico,energia[i]);
    media+=energia[i]/n;
    antiga=valor;
  }
  if(pico<.007)return null;
  const batidas=[];
  for(let i=0;i<n;i++){
    if(energia[i]<Math.max(.16*pico,media*3.5))continue;
    if(i-batidas.at(-1)<13){
      if(energia[i]>energia[batidas.at(-1)])batidas[batidas.length-1]=i;
    }else batidas.push(i);
  }
  if(batidas.length<6)return null;
  let acertos=0, bpm=null;
  // Um par pode estar fora da grade em até 30 ms. A preferência por
  // intervalos consecutivos evita dobrar a leitura de uma pulsação simples.
  for(let ritmo=60;ritmo<=180;ritmo++){
    const periodo=6000/ritmo;
    let pontos=0;
    for(let i=1;i<batidas.length;i++){
      const d=batidas[i]-batidas[i-1];
      const vezes=Math.round(d/periodo);
      if(vezes<1 || vezes>3)continue;
      pontos+=Math.max(0,1-Math.abs(d-vezes*periodo)/3.6)/vezes;
    }
    if(pontos>acertos){acertos=pontos;bpm=ritmo;}
  }
  if(acertos/(batidas.length-1)<.61)return null;
  // A 160 BPM os intervalos alternam 37 e 38 janelas. Meça a soma
  // dos intervalos compatíveis para não favorecer um dos arredondamentos.
  let tempo=0, pulsos=0;
  for(let i=1;i<batidas.length;i++){
    const intervalo=batidas[i]-batidas[i-1], n=Math.round(intervalo*bpm/6000);
    if(n>0 && n<=3 && Math.abs(intervalo-6000*n/bpm)<3.6){tempo+=intervalo;pulsos+=n;}
  }
  return Math.round(6000*pulsos/tempo);
}

// Procura grupos de traços curtos, repetidos e de alto contraste numa
// faixa horizontal delimitada. Não lê o texto nem reconhece fontes exatas.
export function medirFaixa({data,width:w,height:h}) {
  const cinza=new Uint8Array(w*h);
  for(let i=0;i<w*h;i++)cinza[i]=(data[i*4]+2*data[i*4+1]+data[i*4+2])/4;
  const faixas=[];
  let atual;
  for(let y=0;y<h;y++){
    let bordas=0, inicio=w, fim=0;
    const linha=y*w;
    for(let x=2;x<w-2;x++){
      if(Math.abs(cinza[linha+x]-cinza[linha+x-1])<85)continue;
      bordas++;inicio=Math.min(inicio,x);fim=x;
    }
    if(bordas<10 || fim-inicio<.18*w || fim-inicio>.96*w || bordas/(fim-inicio)<.10)continue;
    if(!atual || y>atual.fim+2){
      atual={de:y,fim:y,esq:inicio,dir:fim,pontos:0,linhas:0};
      faixas.push(atual);
    }
    atual.fim=y; atual.pontos+=bordas;atual.linhas++;
    atual.esq=Math.min(atual.esq,inicio);atual.dir=Math.max(atual.dir,fim);
  }
  const f=faixas.filter(f=>{
    const a=f.fim-f.de+1;
    return a>=Math.max(4,h*.024) && a<=h*.18 && f.linhas>=a*.72 && f.de>h*.035 && f.fim<h*.965;
  }).sort((a,b)=>b.pontos-a.pontos)[0];
  if(!f)return null;
  const altura=f.fim-f.de+1;
  const linha=Math.round((f.fim+f.de)/2);
  let escuras=0,claras=0;
  const intervalos=[];
  let ultima=-1;
  for(let x=f.esq;x<f.dir;x++){
    const v=cinza[linha*w+x];
    if(v<55)escuras++;
    if(v>200)claras++;
    if(v-cinza[linha*w+x-1]>85){
      if(ultima!==-1)intervalos.push(x-ultima);
      ultima=x;
    }
  }
  const passo=intervalos.reduce((a,b)=>a+b,0)/Math.max(1,intervalos.length);
  const regulares=intervalos.length>=6 && intervalos.filter(d=>Math.abs(d-passo)<passo*.18).length/intervalos.length>.83;
  const largura=f.dir-f.esq;
  return {
    alturaLegenda:Math.min(87,Math.round(f.de/h*100)),
    escala:Math.round(Math.max(65,Math.min(155,altura/w*1900))),
    legenda:claras>largura*.6 ? "caixa" : escuras>largura*.6 ? "faixa" : "simples",
    fonte:regulares ? "mono" : "estúdio",
  };
}

export function transicoes(quadros) {
  let escurecer=0,clarear=0;
  for(let i=1;i<quadros.length-1;i++){
    const {brilho,contraste}=quadros[i];
    if(contraste>20)continue;
    const antes=quadros[i-1].brilho, depois=quadros[i+1].brilho;
    if(brilho<26 && Math.min(antes,depois)>brilho+42)escurecer++;
    if(brilho>229 && Math.max(antes,depois)<brilho-42)clarear++;
  }
  return {escurecer,clarear};
}
