// Feature choreography. The artwork is vector type and a procedural record.
// All transforms, including the switches and comparison slider, are seekable.
import {cover,poseCover,disc,spin,mix,style,span,ease,out,word,star,barcode} from './art.mjs';
import {icon,pointer} from './icons.mjs';
import {choices,volumeAt} from './events.mjs';
import {quadroCinetic} from '../interface/src/studio/movimentosCinetic.js';

const $=s=>document.querySelector(s);
const each=(s,fn)=>document.querySelectorAll(s).forEach(fn);
const move=(node,transform)=>{node.style.transform=transform};
const pos=(x,y,s=1,r=0)=>`translate3d(${x}px,${y}px,0) rotate(${r}deg) scale(${s})`;
const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const grain='<div class="grain"></div>';
const loops=(n=28)=>`<svg class="spiro" viewBox="-285 -285 570 570" fill="none" stroke="currentColor" stroke-width="3.5">
  ${seq(n,i=>`<ellipse rx="250" ry="93" transform="rotate(${i*180/n})"/>`)}
  </svg>`;
const discCut=`<svg viewBox="-160 -150 320 300" fill="none" stroke="currentColor" stroke-width="4">
  ${seq(11,i=>`<ellipse rx="148" ry="39" cy="${-97+19.4*i}"/>`)}
</svg>`;
const labels=['A1','A2','A3','B1','B2','B3','C1','C2','C3'];
function artwork(index){
  const i=index%7;
  const designs=[
    `<div class="s-title">${word('ORBIT',650,242)}</div><div class="groove-lines">${discCut}</div>`,
    `<div class="s-wheel">${loops(21)}</div><div class="s-stamp hfont">Orbit</div>`,
    `<div class="s-radials">${star(36)}</div><div class="transit">OS–01</div>`,
    `<div class="s-poster">${word('VINYL',651,265)}${word('NIGHT',651,265)}</div><div class="candy"></div>`,
    `<div class="s-echo">${seq(4,()=>word('orbit',655,161))}</div>`,
    `<div class="s-letter hfont">O</div><div class="dot-core"></div><div class="s-vert hfont">Vinyl Night</div>`,
    `<div class="s-fan">${seq(14,j=>`<i style="transform:rotate(${j*12}deg)"></i>`)}</div>
       <div class="s-over hfont">Orbit</div>`,
  ];
  return `<div class="sleeve s-${i}"><div class="s-label type"><span>ORBIT SOUND SYSTEM</span><span>STEREO &nbsp; / &nbsp; ${labels[index]}</span></div>
    ${designs[i]}<div class="s-footer type"><span>THE NEEDLE ROOM</span>${barcode()}</div>${grain}</div>`;
}
const styleGallery=`<section class="shot paper feature" id="library">
  <div id="book-title">
    <div class="type s-eyebrow">${icon('stack',39)} STYLE LIBRARY</div>
    <div class="big-count"><div id="count-a">${seq(4,i=>`<span>${i}</span>`)}</div>
      <div id="count-b">${seq(10,i=>`<span>${i}</span>`)}</div></div>
    <div class="hfont s-sub">video styles</div>
    <div class="s-meta">21 recipes <i></i> 18 motion packs</div>
  </div>
  <div id="shelf">
    ${[5,2,4,1,3,6,0].map((i,j)=>`<div class="jacket" id="sleeve-${j}">
      ${j===6?disc('shelf-lp'):''}${artwork(i)}</div>`).join('')}
  </div>${grain}
</section>`;
const prints=`<section class="shot feature" id="flipbook">
  <div class="wide-print" id="kinetic">
    <div class="type-row">${seq(3,()=>word('ORBIT',1280,352))}</div>
    <div class="type-row">${word('VINYL NIGHT',1642,354)}</div>
    <div class="type-row">${seq(3,()=>word('ORBIT',1280,352))}</div>
    <div class="roundel">${star(14)}</div>${grain}
  </div>
  <div class="wide-print" id="signal">
    <div class="mesh">${loops(45)}</div>
    <div class="hfont">Orbit</div>
    <div class="small-top type">OS–001 &nbsp; / &nbsp; SIDE A</div>
    <div class="small-bottom type">STEREO &nbsp; / &nbsp; 33⅓ RPM</div>${grain}
  </div>
  <div class="wide-print" id="fold">
    ${seq(8,i=>`<div class="paper-strip" style="left:${i*240}px"><div class="slice" style="left:${-i*240+35}px">
      ${word("ORBIT",1846,913)}</div></div>`)}
    <div class="fold-sticker type">${star(16)}VINYL NIGHT</div>${grain}
  </div>
  <div class="wide-print" id="pick-sleeve">
     <div class="print-type">${word("ORBIT",1788,592)}</div>
     ${disc('hero-two')}<div id="vinyl-place" class="hfont">Vinyl Night</div>${grain}
  </div>
</section>`;

function library(f){
  const t=f/60;
  const enter=ease(t,11.57,12.08),end=ease(t,13.91,14.44);
  $('#library').style.clipPath=`circle(${enter*1350}px at 50% 50%)`;
  move($('#book-title'),pos(-115*(1-enter)-250*end,0,.925+.075*enter));
  const roll=(selector,step,when,n)=>{
    const p=out(t,when,13.28);
    move($(selector),`translateY(${-step*n*p}px)`);
  };
  roll('#count-a',424,11.98,3);
  roll('#count-b',424,12.06,9);
  const fall=1-out(t,12.22,13.13);
  move($('.s-sub'),pos(0,113*fall));
  $('.s-meta').style.opacity=out(t,12.58,13.23);
  const reach=out(t,12.1,13.77);
  each('#shelf .jacket',(n,i)=>{
    const k=i-3, j=i-6, step=out(t,11.69+i*.061,12.57+i*.067);
    const split=ease(t,12.18,13.32);
    const rotation= -36+(i*8.24)+Math.sin(i*4+.98*t)*1.6;
    const y=210*(1-step)+(i-3)*16+Math.abs(k)*11;
    const x= j*17+(i-6)*25*split;
    move(n,`perspective(2350px) translate3d(${x+1434*(1-step)}px,${y}px,${-18*(6-i)}px) rotateY(${42*(1-step)-5.4*(1-end)}deg) rotateZ(${rotation*step*(1-end)}deg) scale(${.927+reach*.088+end*.51})`);
  });
  move($('#shelf-lp'),pos(-118*reach,-159*reach,1));
  spin($('#shelf-lp'),t-11);
  move($('#shelf'),pos(-32*reach-180*end,-7-34*end,.974+.026*reach));
}

function flipbook(f) {
  const t=f/60;
  const p=span(t,14.18,14.47),exit=ease(t,17.64,18.19);
  $('#flipbook').style.clipPath=`inset(0 0 ${exit*100}% 0)`;
  const rows=['kinetic','signal','fold','pick-sleeve'];
  const starts=[14.18,14.94,15.69,16.44];
  for(const [i,id] of rows.entries()){
    const age=t-starts[i];
    const element=$('#'+id);
    element.style.display=age<0||(i<3&&age>1.17)?'none':'';
    if(age<0)continue;
    const m=quadroCinetic(['bandas','abertura','mascara','bandas'][i],age*(i===1?1.02:1.4));
    element.style.clipPath=m?.imagem.clipPath??'none';
  }
  each('.type-row',(el,i)=>{
    const shift=1-p;
    const dx=i===1?137-(t-14.58)*226-300*shift:-1072+(t-14.3)*264+180*shift;
    move(el,pos(dx,0));
  });
  move($('.roundel'),pos(0,0,out(t,14.34,14.7),295*(t-14)));
  const s=t-14.92;
  move($('.mesh'),pos(0,0,.59+out(s,0,.58)*.49,87*s));
  move($('#signal .hfont'),pos(0,0,1.27-.29*out(s,.095,.53)));
  each('.paper-strip',(n,i)=>move(n,pos(0,(1-out(t,15.64+i*.024,16.1+i*.021))*(i%2?1:-1)*836)));
  const stamp=out(t,15.92,16.2);
  move($('.fold-sticker'),pos(0,(1-stamp)*349,1,-9+8*(1-stamp)));
  const finish=t-16.44;
  move($('#hero-two'),pos(0,588*(1-out(finish,.06,.65)),1+.24*(1-out(finish,0,.7))-.035*finish));
  spin($('#hero-two'),finish,12);
  move($('#vinyl-place'),pos(-643*(1-out(finish,.15,.64)),0));
  move($('.print-type'),pos(0,460*(1-out(finish,0,.46))));
}

const inRange=(id,enabled,pose,frame)=>{
  $(id).style.display=enabled?'':'none';
  if(enabled)pose(frame);
};
export function showFeatures(f){
  inRange('#library',f>=694&&f<887,library,f);
  inRange('#flipbook',f>=851&&f<1092,flipbook,f);
  inRange('#motion-lab',f>=1460&&f<1820,effectPreview,f);
  inRange('#mix',f>=1776&&f<2070,consolePose,f);
  inRange('#proof',f>=2024&&f<2340,comparePose,f);
}

const modes=[
  ['seam','Open a seam','abertura','M11 5H4v14h7 M15 5h7v14h-7'],
  ['matte','Advancing matte','mascara','M4 3h12l-6 6 6 3-5 4 6 5H4Z'],
  ['bands','Moving bands','bandas','M3 5h18v3H3ZM3 11h14v3H3ZM3 17h10v3H3Z'],
];
const lab=`<section id="motion-lab" class="shot feature substrate">
  <div id="fx-copy">
    <div class="type fx-top">${icon('film',37)} CINETIC STUDIO</div>
    <div class="hfont fx-header"><span>Preview</span><span>motion.</span></div>
    <div class="fx-switches">${modes.map(([name,title,id,d])=>`<div class="mode" id="fx-${name}">
      <svg width="51" height="46" viewBox="0 0 26 24" fill="currentColor"><path d="${d}"/></svg>
      <span>${title}</span><span class="mode-on">${icon('check',28)}</span></div>`).join('')}
    </div>
  </div>
  <div id="fx-stage">
    <div class="fx-art" id="fx-idle"><div class="fx-idle-copy">${word("ORBIT",825,405)}</div>
    ${disc('preview-lp')}${grain}</div>
    <div class="fx-art" id="fx-a"><div class="blade" id="blade-left">${discCut}</div>
      <div class="blade" id="blade-right">${discCut}</div><div class="s-night hfont"><div>Vinyl</div><div>Night</div></div>
      <span class="mark-left type">OS—01</span><span class="mark-right type">33⅓ RPM</span>${grain}</div>
    <div class="fx-art" id="fx-b"><div class="checker"></div><div class="matte-ring">${star(14)}</div>
      <div class="slip">${word('ORBIT',820,293)}</div>
      <div class="slip alt-slip">${word('ORBIT',820,293)}</div>${grain}</div>
    <div class="fx-art" id="fx-c">
      <div class="fx-club type"><span>ORBIT VINYL CLUB</span><span>THE NEEDLE ROOM</span></div>
      <div class="last-name">${word("ORBIT",826,312)}</div>
      ${disc('preview-live')}<div class="last-time type">FRIDAY 8 PM</div>${grain}
    </div>
    <div class="fx-scan"></div>
  </div>
  <div class="extras-pointer" id="fx-mouse">${pointer}</div>
</section>`;

function effectPreview(f){
  const t=f/60;
  const incoming=ease(t,24.34,24.97);
  const exit=ease(t,29.61,30.12);
  $('#motion-lab').style.clipPath=`inset(0 0 0 ${(1-incoming)*100}%)`;
  move($('#fx-copy'),pos(67*(1-incoming)-125*exit,0));
  each('.fx-header span',(el,i)=>{
    const dist=out(t,24.52+i*.10,25.26+i*.10);
    move(el,pos(0,85*(1-dist)));
    el.style.opacity=dist;
  });
  const delta=1-out(t,24.57,25.21);
  move($('#fx-stage'),`perspective(2550px) translate3d(${287*delta}px,${-59*exit}px,0) rotateY(${-23*delta}deg) scale(${1.023-.13*delta-.017*ease(t,25,29)+.05*exit})`);
  spin($('#preview-lp'),t);
  const nodes=['#fx-a','#fx-b','#fx-c'];
  const acts=modes.map(m=>choices[m[0]]);
  for(let i=0;i<3;i++){
    const [name,,effect]=modes[i];
    const vis=f>=acts[i], current=vis&&(i===2||f<acts[i+1]);
    const age=f-acts[i], start=1-out(f,1484+4*i,1517+4*i);
    const el=$('#fx-'+name);
    el.classList.toggle('lit',current);
    const press=span(7-Math.abs(age),0,7);
    move(el,pos(0,48*start,1-.04*press));
    el.style.opacity=1-start;
    const art=$(nodes[i]);
    art.style.display=vis?'':'none';
    if(vis)art.style.clipPath=quadroCinetic(effect,age/60*[.34,.62,.7][i])?.imagem.clipPath??'none';
  }
  const u=out(f,choices.seam,choices.seam+56);
  move($('#blade-left'),pos(-155*u,0,1,32*(1-u)));
  move($('#blade-right'),pos(155*u,0,1,-32*(1-u)));
  each('.s-night>div',(el,i)=>move(el,pos((1-u)*(i?1:-1)*222,0)));
  move($('.matte-ring'),pos(0,0,1,120*(t-27)));
  move($('.slip'),pos(83*(1-out(t,27.18,27.81)),0,1,-9));
  move($('.alt-slip'),pos(-193*(1-out(t,27.21,27.91)),0,1,6));
  spin($('#preview-live'),t);
  move($('#preview-live'),pos(0,79*(1-out(t,28.8,29.7)),1));
  const slide=(start,end)=>ease(f,start,end);
  const x=1130-602*slide(1490,1533)-109*slide(1564,1619)+83*slide(1651,1706)+250*slide(1733,1782);
  const y=843-211*slide(1490,1533)+122*slide(1564,1619)+122*slide(1651,1706)+131*slide(1733,1782);
  const hit=acts.reduce((v,a)=>Math.max(v,1-span(Math.abs(a-f),0,6)),0);
  style($('#fx-mouse'),{transform:pos(x,y,1-.18*hit),opacity:span(f,1495,1522)*(1-span(f,1740,1782))});
  $('.fx-scan').style.width=100*span(f,1470,1798)+'%';
}

// The amplitude display is sampled from the unmastered stereo music, not random bars.
const panel=`<section id="mix" class="shot feature">
  <div id="mix-head">
    <div class="hfont">Mix the sound.</div>
    <div class="mix-right type">${icon('volume',53)}<span>ORBIT.MP4</span></div>
  </div>
  <div id="mix-rack" class="metal">
    <div class="mix-scale type">${seq(7,i=>`<span>00:0${i}</span>`)}</div>
    <div class="wave-rail inset">
      <div id="peaks">${seq(240,i=>`<i></i>`)}</div>
      <div class="sound-needle"></div>
    </div>
    <div id="fader-label">Clip volume</div><div id="fader-readout" class="type">100%</div>
    <div class="ticks">${seq(101,i=>`<i style="height:${i%10===0?37:i%5===0?24:11}px"></i>`)}</div>
    <div class="gain-slot"><div id="gain-fill"></div></div>
    <div id="slider"><div class="ridges"></div><div class="ridges"></div></div>
    <div id="meters">${['L','R'].map(channel=>`<div class="meter"><span>${channel}</span><div class="meter-ticks">
      ${seq(46,i=>`<b class="${i>=39?'top-green':''}"></b>`)}
    </div></div>`).join('')}</div>
  </div>
  <div id="mix-mouse" class="extras-pointer">${pointer}</div>
  ${grain}
</section>`;

function consolePose(f){
  const scene=$('#mix');
  const intro=ease(f,1776,1816),leave=ease(f,2023,2063);
  scene.style.clipPath=`inset(${(1-intro)*100}% 0 0 0)`;
  const y=230*(1-out(f,1786,1830));
  move($('#mix-head'),pos(0,y-98*leave));
  move($('#mix-rack'),pos(0,y*.86+294*leave));
  const level=volumeAt(f);
  const rel=Math.min(1,Math.max(0,(f/60-29)/6));
  const seek=rel*240;
  const track=window.peaks;
  if(!track)throw Error('Missing stereo waveform');
  each('#peaks i',(bar,i)=>{
    const lift=out(f,1780+i*.11,1820+i*.11);
    const height=(track[i][0]+track[i][1])*.5;
    bar.style.height=(6+171*height**.74*level*lift)+'px';
    bar.style.background=i<seek?'#ffad56':'#8e9297';
  });
  $('#fader-readout').textContent=Math.round(level*100)+'%';
  move($('.sound-needle'),pos(rel*1424,0));
  $('#gain-fill').style.width=(100*level)+'%';
  move($('#slider'),pos(1424*level,0,1-.035*(ease(f,1864,1873)-ease(f,1990,1997))));
  each('.meter-ticks',(row,i)=>{
    const db=track[Math.floor(seek)][i]*level;
    const levelBars=Math.round(Math.max(.08,1+Math.log10(Math.max(.001,db))*.65)*46);
    for(let j=0;j<row.children.length;j++){
      row.children[j].classList.toggle('burn',j<levelBars);
    }
  });
  const hand=ease(f,1818,1866),release=ease(f,1992,2022);
  style($('#mix-mouse'),{
    transform:pos(248+1424*level-322*(1-hand)+57*release,748+152*(1-hand)+124*release+y*.86,.98-.14*(hand-release)),
    opacity:span(f,1813,1849)*(1-release)
  });
}

// Align both grades to the same timestamp, just like the split view in the editor.
const compare=`<section id="proof" class="shot feature substrate">
  <div id="cap-copy">
    <div class="type fx-top">${icon('compare',38)} BEFORE &amp; AFTER</div>
    <div class="hfont proof-title"><div>Compare</div><div>edits.</div></div>
    <div class="proof-flags">
      <div class="change-row"><b>Color</b><span id="grade-value">Original</span></div>
      <div class="change-row"><b>Caption</b><span id="cap-value">FRIDAY</span></div>
    </div>
    <div class="proof-foot type"><div class="led"></div> SYNCED PLAYBACK</div>
  </div>
  <div id="grade">
    <div class="grade-cut" id="after-art">${cover('print-b')}<div class="caption-proof">FRIDAY 8 PM</div></div>
    <div id="before-panel">
      <div class="grade-cut" id="before-art">${cover('print-a')}<div class="caption-proof">FRIDAY</div></div>
    </div>
    <div id="handle">
      <div><svg viewBox="0 0 60 26" width="52" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 3 7 13l11 10M42 3l11 10-11 10"/></svg></div>
    </div>
  </div>
  <div id="grade-mouse" class="extras-pointer">${pointer}</div>
</section>`;
function comparePose(f){
  const intro=ease(f,2024,2061),leave=ease(f,2292,2332);
  $('#proof').style.clipPath=`inset(0 ${(1-intro)*100}% 0 0)`;
  move($('#proof'),pos(-1921*leave,0));
  move($('#cap-copy'),pos(0,71*(1-out(f,2038,2083))));
  const u=out(f,2045,2087);
  move($('#grade'),pos(135*(1-u),0,.923+.077*u));
  const after=1-ease(f,2106,2159)+ease(f,2186,2238)-ease(f,2240,2280);
  const divider=.077+.846*after;
  const clipTime=3.89+span(f,2024,2330)*2.10;
  poseCover($('#print-a'),clipTime);
  poseCover($('#print-b'),clipTime);
  $('#before-panel').style.clipPath=`inset(0 ${(1-divider)*100}% 0 0)`;
  $('#grade-value').textContent=divider>.5?'Monochrome':'Full color';
  $('#cap-value').textContent=divider>.5?'FRIDAY':'FRIDAY 8 PM';
  $('#cap-copy').classList.toggle('after',divider<.5);
  move($('#handle'),pos(divider*740,0));
  const hand=ease(f,2040,2095),drag=ease(f,2098,2106)-ease(f,2278,2293);
  style($('#grade-mouse'),{
    opacity:span(f,2055,2082)*(1-span(f,2285,2305)),
    transform:pos(1000+divider*740-278*(1-hand),566+189*(1-hand),1-.185*drag),
  });
}
export const features=styleGallery+prints+lab+panel+compare;
