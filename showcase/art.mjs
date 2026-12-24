// Original artwork. All positions are functions of the timecode, including label rotation.
import {quadroCinetic} from '../interface/src/studio/movimentosCinetic.js';

export const clamp = v => Math.min(1, Math.max(0, v));
export const span = (t,a,b) => clamp((t-a)/(b-a));
export const ease = (t,a,b) => {
  const p=span(t,a,b);
  return p < .5 ? 8*p**4 : 1-8*(1-p)**4;
};
export const out = (t,a,b) => 1-(1-span(t,a,b))**4;
export const mix = (a,b,x) => a+(b-a)*x;
export function style(el,props){Object.assign(el.style,props)}
export function seedSurface() {
  // One small static stock texture for the entire print run.
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=180;
  const ctx=canvas.getContext('2d'), px=ctx.createImageData(180,180);
  let seed=0x6603;
  for(let i=0; i<px.data.length; i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    px.data.set([seed>>>24,seed>>>24,seed>>>24,255],i);
  }
  ctx.putImageData(px,0,0);
  document.documentElement.style.setProperty('--grain','url('+canvas.toDataURL()+')');
}
export function star(n=12){
  return `<svg class="star" viewBox="0 0 100 100" fill="currentColor">${Array.from({length:n/2},(_,i)=>
    `<rect x="44" y="1" width="12" height="98" transform="rotate(${i*360/n} 50 50)"/>`).join('')}</svg>`;
}
export function barcode(){
  let x=0,bars='';
  for(const c of '131141322122113132111241132111121143121311314213313122122312131113134'){
    bars+=`<rect x="${x}" width="${c}" height="36"/>`;
    x+=Number(c)+(x%3===0 ? 2:1);
  }
  return `<svg class="barcode" viewBox="0 0 ${x} 36" fill="currentColor" preserveAspectRatio="none">${bars}</svg>`;
}
export const word=(s,width=1000,height=320,color='currentColor')=>`<svg viewBox="0 0 1000 330" preserveAspectRatio="none" width="${width}" height="${height}" style="display:block;overflow:visible">
  <text x="0" y="314" textLength="1000" lengthAdjust="spacingAndGlyphs" font-family="Poster" font-size="357" fill="${color}">${s}</text></svg>`;

export function disc(id,cls='') {
  return `<div class="lp ${cls}" id="${id}">
    <div class="tracks"></div><div class="reflections"></div>
    <svg class="label" viewBox="0 0 400 400" fill="#141412">
      <defs><path id="arc-${id}" d="M 200,200 m -170,0 a 170,170 0 1,1 340,0 a 170,170 0 1,1 -340,0"/></defs>
      <circle cx="200" cy="200" r="190" stroke="#171311" stroke-width="2.5" fill="none"/>
      <text font-family="Mono" font-weight="650" font-size="15" letter-spacing="1.2"><textPath href="#arc-${id}" textLength="1064">SIDE A   /   ORBIT VINYL CLUB     +     STEREO   /   33⅓ RPM     +     PRESSING 001     +     HEAR IT IN THE ROUND     +   </textPath></text>
      <path d="M45 177H355M45 222H355" fill="none" stroke="#161313" stroke-width="2"/>
      <text x="88" y="161" font-family="Poster" textLength="224" lengthAdjust="spacingAndGlyphs" font-size="87">ORBIT</text>
      <text x="51" y="208" font-family="Mono" font-size="24" font-weight="650">A · 01</text>
      <text x="347" y="208" text-anchor="end" font-family="Mono" font-size="24" font-weight="650">STEREO</text>
      <g stroke="#171311" fill="none" stroke-width="4">
      ${Array.from({length:8},(_,i)=>`<ellipse cx="200" cy="${251+i*10}" rx="87" ry="22"/>`).join('')}</g>
      <g stroke="#161313" stroke-width="1" fill="none" opacity=".3"><circle cx="200" cy="200" r="153"/><circle cx="200" cy="200" r="46"/></g>
    </svg>
    <div class="pin"></div>
  </div>`;
}
export function spin(el,t,offset=0) {
  el.querySelector('.label').style.transform='rotate('+(offset+t*200)+'deg)';
  el.querySelector('.reflections').style.transform='rotate('+(6.4*Math.sin(t*1.45)+5*Math.sin(t*.6))+'deg)';
}
const rings=`<svg class="rings" viewBox="0 0 1160 180" fill="none" stroke="currentColor" stroke-width="3.5">
${Array.from({length:25},(_,i)=>`<ellipse cx="${51+44*i}" cy="90" rx="90" ry="80"/>`).join('')}</svg>`;
export function cover(id) {
  return `<div class="print" id="${id}">
    <div class="cat catalog-top"><span>ORBIT SOUND SYSTEM</span><span>OS–001 &nbsp; / &nbsp; STEREO</span></div>
    ${rings}
    <div class="topic">${word('ORBIT',991,316)}</div>
    <div class="dates"><span>Vinyl Night</span><span>ALL RECORDS &nbsp; / &nbsp; NO SHUFFLE</span></div>
    ${disc(id+'-disc','poster-lp')}
    <div class="alt fill"><div class="cat"><span>SIDE B</span><span>ORBIT SOUND SYSTEM</span></div>
      <div class="dots"></div><div class="cut">${word('VINYL',997,308)}${word('NIGHT',997,308)}</div>
      <div class="small"><span>THE NEEDLE ROOM</span><span>VOL. 01</span></div>
      <div class="stripes"></div>
    </div>
    <div class="drop"><div class="grooves"></div></div>
    <div class="venue"><span>The Needle Room</span><span>Vol. 01</span></div>
    <div class="cat catalog-bottom"><span>STEREO &nbsp; / &nbsp; 33⅓ RPM</span>${barcode()}</div>
    <div class="grain"></div>
  </div>`;
}
export function poseCover(el,t){
  // Leave the lower band for the live, editable caption in the application.
  const lp=el.querySelector('.lp'),alt=el.querySelector('.alt');
  const moveIn=out(t,0,.81), push=ease(t,1.52,2.11), back=out(t,3.37,4.22);
  const showB=t>=2 && t<3.82;
  style(alt,{display:showB?'':'none',clipPath: t<3.37 ?
    (quadroCinetic('bandas',t-2)?.imagem.clipPath??'none') :
    'inset(0 0 0 '+(ease(t,3.37,3.82)*100)+'%)'});
  const pop=1-moveIn+push*(1-back);
  style(lp,{transform:`translate3d(${(1-moveIn)*-260+push*(1-back)*225}px,${-485*pop+10*Math.sin(t*1.3)}px,0) scale(${1+.92*pop+.032*Math.sin(t*1.07)})`});
  spin(lp,t,-22);
  const letters=el.querySelector('.topic svg');
  style(letters,{transform:`translateY(${(1-out(t,.11,.79))*110}%)`});
  style(el.querySelector('.rings'),{transform:`translateX(${Math.sin(t*1.45)*19}px)`});
  el.querySelectorAll('.cut svg').forEach((w,i)=>style(w,{transform:`translateX(${(i?-1:1)*(1-out(t,2+i*.085,2.51+i*.085))*415}px)`}));
  style(el.querySelector('.stripes'),{transform:`translateX(${-254+(t-2)*89}px)`});
  style(el.querySelector('.dots'),{backgroundPositionX:`${(2-t)*42}px`});
}
