import {span, ease, out, mix, style, disc, spin, cover, poseCover, star, barcode, word} from './art.mjs';
import {arm, icon, logo, pointer} from './icons.mjs';
import {track,studioTaps as taps,presses,value,studioFrame,filmFrame} from './events.mjs';
import {features,showFeatures} from './features.mjs';
import {quadroCinetic} from '../interface/src/studio/movimentosCinetic.js';

const $=s=>document.querySelector(s);
const all=s=>document.querySelectorAll(s);
const pos=(x,y,s=1,d=0)=>`translate3d(${x}px,${y}px,0) rotate(${d}deg) scale(${s})`;
const show=(el,on)=>{el.style.display=on?'':'none'};
const shift=(el,s)=>{el.style.transform=s};
const rows=[
  [...'1234567890','Backspace'],
  [...'QWERTYUIOP','.'],
  [...'ASDFGHJKL','Enter'],
  ['Shift',...'ZXCVBNM',' ','⌘'],
];
const keyboard=rows.map((row,i)=>`<div class="keyrow">${row.map(k=>{
  const glyph={Enter:'Enter '+icon('enter',26),Backspace:icon('delete',28),Shift:icon('shift',24),' ':icon('space',34)}[k]??k;
  return `<div class="key${k.length>1?' wide':''}${k===' '?' space':''}${k==='Enter'?' enter':''}" data-k="${k}">${glyph}</div>`;
}).join('')}</div>`).join('');
const grain='<div class="grain"></div>';
const caret='<i class="caret"></i>';
const lineGrid=Array.from({length:19},(_,i)=>`<ellipse rx="${40+i*10.5}" ry="${90+i*2}" transform="rotate(${i*7-65})"/>`).join('');
const lead=`<section class="shot" id="lead">
  <div class="lead-copy">${logo(false)}<div class="hfont"><div class="mask"><span>Edit video</span></div>
    <div class="mask"><span>in chat</span></div></div>
    <div class="lead-tag"><span>FROM BRIEF TO MP4</span>${barcode()}</div>
  </div>
  ${disc('hero')}<div id="tonearm">${arm}</div>${grain}
</section>`;
const intro=`<section class="shot substrate" id="intro">
  <div id="brand-hud">${logo()}</div>
  <div class="navline">${icon('stack')} Video skills &nbsp; ${icon('tune')} Settings</div>
  <div class="welcome hfont">What video are we making?</div>
  <div id="compose" class="metal">
    <div class="entry"><span id="prompt"></span>${caret}</div>
    <div class="controls">
      <div class="control plus">${icon('add',36)}</div>
      <div class="control small">${icon('scene')} Create ${icon('down',22)}</div>
      <div class="control small">${icon('list')} Automatic ${icon('down',22)}</div>
      <div class="source-file">${icon('paper',26)} orbit.mp4</div>
      <div class="push muted">${icon('mic',34)}</div>
      <div class="send">${icon('up',38)}</div>
    </div>
  </div>
  <div class="keyboard">${keyboard}</div>
</section>`;
const brief=`<section class="shot substrate" id="brief">
  <div id="chat-line">${value('chat',440)}</div>
  <div id="briefBox" class="metal">
    <div class="pane-title type muted"><span>Creative brief &nbsp; / &nbsp; 1 of 1</span>${icon('close',28)}</div>
    <h2>Which look fits Orbit Vinyl Night?</h2>
    <div id="choices">
      <div class="choice"><div class="visual paper"><div class="outline hfont">Orbit</div>
        <div class="smalltype type">VINYL NIGHT</div><div class="abs" style="width:74px;right:25px;top:22px">${star(14)}</div>${grain}</div><strong>Minimal type</strong></div>
      <div id="pick" class="choice"><div class="visual" style="background:var(--tangerine)">
        <div class="lettering">${word('ORBIT',366,125)}</div>
        <div style="position:absolute;top:99px;left:0;width:100%">${disc('mini')}</div>${grain}
        </div><strong>Bold poster</strong><div class="ticker">${icon('check',32)}</div></div>
      <div class="choice"><div class="visual night">
        <svg viewBox="-210 -115 420 230" class="lines" fill="none" stroke="#ff9c76" stroke-width="1.3">${lineGrid}</svg>
        <div class="hfont">Orbit</div>${grain}</div><strong>After dark</strong></div>
    </div>
    <div class="other inset">Or describe another look…</div>
    <div id="send" class="control main">Send answer ${icon('right')}</div>
  </div>
</section>`;
const title=`<div id="edit-title">Orbit Vinyl Night</div>`;
const editing=`<section class="shot substrate" id="edit">
  <div class="screen-g edit-nav"><div>${logo()}</div><div>${icon('film')} Projects</div><div>${icon('tune')} Editor</div><div>${icon('stack')} Styles</div><div>${icon('mic')} Voices</div><div class="push">Studio &nbsp;${icon('down',24)}</div></div>
  <div id="ready"><span class="amber">${icon('verified',37)}</span> Your first cut is ready.</div>
  <div id="shell" class="metal">
    <div id="inside">
      <div class="pane-title"><span class="type muted">New</span>
        <div class="title-line inset"></div>
        <span class="muted draft">Draft</span>${icon('undo')}<span style="transform:scaleX(-1);opacity:.48">${icon('undo')}</span>${icon('close')}</div>
      <div class="stage-box inset"></div>
      <div class="inspect">
        <div class="tabrow inset"><div>Scene</div><div>Video</div><div>Style</div></div>
        <div class="row-icon hflex"><span class="type muted">1 of 1</span><span class="push muted">${icon('back')}</span>
          <span class="muted">${icon('right')}</span>${icon('copy')}${icon('add')}</div>
        <div class="fields">
          <div><label>Scene name</label><div class="input inset">Vinyl Night</div></div>
          <div><label>Duration</label><div class="input inset between">6 <span class="muted">s</span></div></div>
        </div>
        <div class="field"><label>Scene caption</label><div class="input inset" id="focus"><span id="edit-text"></span>${caret}</div></div>
        <div class="field"><label>Effect</label><div class="input inset between">Cinetic · Moving bands ${icon('down',24)}</div></div>
        <div class="closed">${icon('right',20)} Image and sound</div>
        <div class="closed">${icon('right',20)} Text and position</div>
      </div>
      <div class="transport">
        <div class="hflex"><div class="mark play">${icon('play',24)}</div>
          <span id="time" class="type">00:04.8</span><span class="type muted">/ 00:06.0</span>
          <span class="type muted push">9:16 · 60 fps</span>${icon('volume',23)}</div>
        <div class="track"><div></div></div>
        <div class="region"><span class="type">1</span> Vinyl Night</div>
      </div>
      <div class="bottom hflex"><span class="chip">${icon('compare',24)} Compare</span><span class="chip push">${icon('check',26)} Apply</span>
        <span class="chip">${icon('check',26)} Approve</span><div class="control main" id="save">${icon('film',28)} Save &amp; export MP4</div></div>
    </div>
  </div>
  <div id="answer-copy"><div class="muted type">6 s &nbsp;·&nbsp; 9:16 &nbsp;·&nbsp; 60 fps</div><div class="hflex">
    <div class="control">${icon('play')} Watch</div><div class="control" id="edit-btn">${icon('scene')} Edit in chat</div></div>
    <div class="muted">Open in editor &nbsp;${icon('right',25)}</div></div>
  <div id="lens-shade"><div class="rays"></div></div>
  <div id="edit-camera">
    <div id="art-display">${cover('edit-cover')}<div id="cap"></div></div>
    <div id="lens" class="metal"><label>Scene caption</label><div class="inset"><span id="large-text"></span>${caret}</div></div>
    <div id="key-insert">${presses.filter(e=>e.field==='caption').map(e=>`<div class="key ${e.key===' '?'long':''}" data-frame="${e.frame}">${e.key===' '?icon('space',50):e.key}</div>`).join('')}</div>
    ${title}
  </div>
</section>`;
const format=(f,name,res,aspect,id,selected)=>`<div class="option ${selected?'picked':''}" id="${id}">
  <div class="outline"><div style="aspect-ratio:${aspect};${aspect==='16/9'?'width:100%':'height:100%'}"></div></div>
  <div><b>${name} · ${f}</b><span>${res} px</span></div>${icon('check',26)}</div>`;
const exporting=`<section class="shot" id="export-shot">
  <div id="modal" class="metal">
    <div class="modal-title hflex"><div><div class="amber">Cinetic Studio</div><h2>Export MP4</h2></div>
      <span class="chip push">${icon('list')} Exports</span>${icon('close',32)}</div>
    <div class="facts between hflex"><div><b>Orbit Vinyl Night</b>
      <div class="muted">1 scene · 6 s · 360 frames at 60 fps</div></div><span class="amber">${icon('verified',34)}</span></div>
    <div class="output"><b>Output formats</b>
      <div class="ratios">
        ${format('9:16','Portrait','1080 × 1920','9/16','portrait',true)}
        ${format('4:5','Feed','1080 × 1350','4/5','feed',false)}
        ${format('16:9','Wide','1920 × 1080','16/9','wide',false)}
      </div>
      <div class="sound hflex">${icon('volume',36)}<div><b>Video sound</b><div class="muted">Clip audio on · Target −14 LUFS</div></div><div class="switch push"></div></div>
      <div class="privacy"><div class="hflex">${icon('shield')}<b>Phone number protection</b></div>
        <div class="hflex muted"><div class="checkbox"></div> Protect the images and clips in this export</div></div>
    </div>
    <div class="modal-bottom hflex"><span class="muted type">H.264 · AAC · 48 kHz</span><span class="push muted">Close</span>
      <div class="control main" id="export">${icon('film')}<span id="go-text">Export MP4</span></div></div>
    <div id="render-panel" class="fill"><span class="amber type">Cinetic Studio</span>
      <h2 id="render-state">Exporting both formats</h2><div class="bar"><div></div></div><div class="condensed muted">Render time condensed</div>
    </div>
  </div>
</section>`;
const result=`<section class="shot substrate" id="outputs">
  <div class="result-grooves"></div>
  <div class="out-copy">
    ${logo()}
    <div class="hfont"><div class="mask"><span>One cut.</span></div><div class="mask"><span>Two sizes.</span></div></div>
    <div class="hflex checked">${icon('verified',39)} Saved locally</div>
  </div>
  <div class="result-pair">
    <div class="movie port"><video muted playsinline preload="auto"></video>
      <div class="spec"><b>Portrait</b><span class="type">9:16</span></div></div>
    <div class="movie feed"><video muted playsinline preload="auto"></video>
      <div class="spec"><b>Feed</b><span class="type">4:5</span></div></div>
  </div>
  <div class="playmeter"><div></div></div>
</section>`;
const signature=`<section class="shot paper" id="lockup"><div class="lock-content">${logo()}<div class="hfont">From chat to final cut</div></div>${grain}</section>`;

const clickFrame=Object.fromEntries(taps.map(a=>[a.name,a.frame]));
const clickId=k=>k==='edit'?'edit-btn':k;
function initKeyboard(frame) {
  let last;
  for(const e of presses)if(e.frame<=frame)last=e;
  const delta=last?frame-last.frame:60;
  const pressure=(1-span(delta,2,6))*Math.min(1,(delta+1)*.72);
  for (const key of all('.key')){
    const main=last?.key?.length>1?last.key:last?.key.toUpperCase();
    const held=key.dataset.k===main || (key.dataset.k==='Shift'&&/^[A-Z]$/.test(last?.key??''));
    const depth=held?pressure:0;
    style(key,{transform:`translateY(${depth*6.4}px)`});
    key.classList.toggle('hit',depth>.15);
  }
  const prompt=value('chat',frame);
  $('#prompt').textContent=prompt;
  const send=$('.send');
  send.classList.toggle('ready',prompt.length>0);
  shift(send,`scale(${1-.17*(1-span(Math.abs(frame-449),0,6))})`);
  $('#compose .caret').style.opacity=delta<26||Math.sin(frame*.193)>0?'1':'0';
}

function turntable(t){
  // The cartridge falls exactly onto the outer groove, then the handoff is a whip pan.
  const pull=ease(t,-.30,1.0),gone=ease(t,1.74,2.23);
  const size=mix(2.25,.895,pull)-out(t,.88,1.92)*.023;
  const x=mix(252,1483,pull)+gone*1550;
  const y=mix(720,529,pull);
  const record=$('#hero');
  shift(record,pos(x-530,y-530,size));
  spin(record,t,-28);
  const a=out(t,.085,.405);
  const ax=x+size*mix(325,294,a),ay=y+size*mix(-253,-206,a);
  shift($('#tonearm'),pos(ax-37,ay-317,size*(1+.08*(1-a)),mix(-9,5,a)+3.3*t));
  $('#tonearm').style.filter=`drop-shadow(${7+(1-a)*14}px ${14+(1-a)*38}px ${9+(1-a)*6}px #0009)`;
  shift($('.lead-copy'),pos(-1350*gone-38*(1-out(t,.33,1.68)),0));
  for(const [i,s] of [...all('.lead-copy .mask span')].entries()){
    shift(s,`translateY(${(1-out(t,.49+i*.125,.99+i*.125))*114}%)`);
  }
  $('.lead-copy').style.clipPath='inset(0 '+(1-out(t,.36,.99))*100+'% 0 0)';
  shift($('.lead-tag'),pos(-98*(1-out(t,.88,1.36)),0));
  $('.lead-tag').style.opacity=span(t,.91,1.3);
}

function input(frame,t){
  const open=out(t,1.84,2.56),close=ease(t,7.5,8.08),interest=ease(t,3.6,5.4)-ease(t,6.74,7.5);
  const big=1+.125*interest;
  shift($('.welcome'),pos(0,-72*(1-open)-347*close-15*interest,1-.10*interest));
  shift($('#compose'),pos(0,149*(1-open)-3*interest-415*close, (.81+.19*open)*big-.28*close));
  shift($('.keyboard'),`perspective(1950px) translateY(${514*(1-out(t,1.99,2.65))+520*close+4*interest}px) rotateX(${12+10*(1-open)}deg)`);
  shift($('#brand-hud'),pos(0,-145*ease(t,7.48,7.75)));
  shift($('.navline'),pos(0,-145*ease(t,7.48,7.75)));
  initKeyboard(frame);
}

function briefPose(f,t) {
  const lift=1-out(t,7.76,8.44),exit=ease(t,11.54,12.05);
  shift($('#chat-line'),pos(-280*lift,143*lift-310*exit,1-.11*lift));
  shift($('#briefBox'),pos(0,450*lift-1040*exit,1-.12*lift+.015*ease(t,8.34,11.39)));
  spin($('#mini'),t-8);
  const picked=f>=clickFrame.pick;
  $('#pick').classList.toggle('picked',picked);
  $('#send').classList.toggle('dim',!picked);
  for(const [i,s] of [...all('.choice')].entries()){
    const p=out(t,7.98+i*.075,8.62+i*.075);
    const hover=i===1?(ease(t,9.09,9.83)-ease(t,10.27,10.79)):0;
    const click=i===1?1-span(Math.abs(f-606),0,7):0;
    shift(s,pos(0,52*(1-p)-5*hover,1-.045*(1-p)+.018*hover-.04*click));
    s.style.clipPath='inset(0 0 '+100*(1-p)+'% round 25px)';
  }
  shift($('.lines'),`rotate(${6*(t-8)}deg) scale(1.22)`);
}
function editPose(f,t){
  const intro=out(t,11.59,12.35), open=ease(t,14.04,14.99);
  const response=1-span(t,14.035,14.27);
  const go=out(t,14.34,15.01), zoom=ease(t,15.19,15.95)-ease(t,17.73,18.66);
  const shell=$('#shell');
  const top=mix(237,135,open)+110*(1-intro);
  const left=mix(397,172,open), w=mix(1117,1576,open), h=mix(634,896,open);
  style(shell,{top:top+'px',left:left+'px',width:w+'px',height:h+'px'});
  shift($('#ready'),pos(0,48*(1-intro)-190*open));
  $('#ready').style.opacity=response;
  shift($('#answer-copy'),pos(0,110*(1-intro)));
  $('#answer-copy').style.opacity=response;
  $('#edit-btn').classList.toggle('chosen',f>=809&&f<=843);
  style($('#inside'),{opacity:span(t,14.5,14.78),transform:pos(0,0)});
  shift($('.edit-nav'),pos(0,-105*(1-go)));
  // Move up over the right edge first so the title never intersects the cover.
  const route=out(t,14.06,14.61);
  shift($('#edit-title'),pos(mix(882,305,ease(t,14.34,14.96)),mix(360+110*(1-intro),top+32,route),mix(1,.54,route)));
  $('#edit-title').style.opacity=1-span(zoom,0,.25);
  const x=mix(482,490,open), y=top+mix(62,119,ease(t,14.03,14.58)), height=mix(510,519,open);
  style($('#art-display'),{transform:pos(mix(x,238,zoom),mix(y,111,zoom),mix(height,858,zoom)/1920),borderRadius:Math.round(54*(1-open)+zoom*23)+'px'});
  const sample=mix(.77,1.48,out(t,11.76,14.23))+3.32*ease(t,14.27,15.19);
  poseCover($('#edit-cover'),sample);
  const caption=value('caption',filmFrame(f));
  $('#cap').textContent=caption;
  $('#edit-text').textContent=caption;
  const focus=f>=clickFrame.focus&&f<1090;
  $('#focus').classList.toggle('focused',focus);
  $('#focus .caret').style.opacity=focus&&(f<1047||Math.cos(f*.18)>0)?1:0;
  $('#time').textContent='00:0'+sample.toFixed(1);
  $('.track div').style.width=(100*sample/6)+'%';
  $('#lens-shade').style.opacity=out(zoom,0,.7);
  const lens=$('#lens');
  const cursorBlink=focus&&(f<1047||Math.cos(f*.18)>0);
  const macro=zoom>.015;
  $('#focus').parentElement.style.visibility=macro?'hidden':'';
  style(lens,{opacity:macro?1:0,transform:pos(mix(1106,868,zoom),mix(460,288,zoom),mix(.69,1,zoom))});
  $('#large-text').textContent=caption;
  $('#lens .inset').classList.toggle('focused',focus);
  $('#lens .caret').style.opacity=cursorBlink?1:0;
  style($('#key-insert'),{opacity:span(zoom,.42,.86),transform:pos(875,663+52*(1-zoom))});
  for(const key of all('#key-insert .key')){
    const age=filmFrame(f)-Number(key.dataset.frame);
    const pressure=age<0?0:1-span(age,3,8);
    shift(key,pos(0,pressure*7+32*(1-out(age,-7,0)),1-.1*pressure));
    key.style.opacity=span(age,-6,0);
    key.classList.toggle('hit',pressure>.11);
  }
}

function exportPose(f,t) {
  const p=out(t,19.63,20.32);
  shift($('#modal'),pos(0,175*(1-p),.81+.19*p));
  const selected=f>=clickFrame.feed;
  $('#feed').classList.toggle('picked',selected);
  shift($('#feed'),pos(0,0,1-.04*(1-span(Math.abs(f-clickFrame.feed),0,6))));
  $('#go-text').textContent=selected?'Export 2 files':'Export MP4';
  const bar=$('#render-panel');
  show(bar,t>=23);
  const progress=ease(t,23,23.79);
  style(bar,{clipPath:quadroCinetic('bandas',(t-23)*1.6)?.imagem.clipPath??'none'});
  $('.bar>div').style.width=100*progress+'%';
  $('#render-state').textContent=progress>=.99?'Files verified':'Exporting both formats';
}

const points=[
  [489,1780,922],[518,1582,856],[565,1317,644],[597,'pick',.6,.52],[618,'pick',.6,.52],
  [666,'send',.68,.59],[690,'send',.68,.59],[698,1480,849],
  [723,1421,884],[750,1387,823],[828,'edit',.58,.61],[845,'edit',.58,.61],
  [871,1271,762],[901,1209,488],[945,'focus',.42,.52],[960,'focus',.42,.52],
  [980,1670,827],[1065,1631,846],[1116,1520,838],[1164,'save',.7,.65],[1179,'save',.7,.65],
  [1193,1484,871],[1225,1352,792],[1286,'feed',.62,.62],[1305,'feed',.62,.62],
  [1354,'export',.67,.58],[1384,'export',.67,.58]
];
function locate([,a,b,c]){
  if(typeof a==='number')return [a,b];
  const r=$(a==='focus'?'#lens .inset':'#'+clickId(a)).getBoundingClientRect();
  const scale=$('#frame').getBoundingClientRect().width/1920;
  return [(r.x+r.width*b)/scale,(r.y+r.height*c)/scale];
}
function cursor(f){
  const mouse=$('#pointer'),ring=$('#ring'), pulse=$('#touch');
  const opacity=span(f,488,506)*(1-span(f,690,698))+span(f,722,742)*(1-span(f,962,980))+
                span(f,1065,1088)*(1-span(f,1380,1389));
  show(mouse,opacity>0);
  show(ring,false);
  show(pulse,false);
  for(const el of all('.control.down'))el.classList.remove('down');
  if(!opacity)return;
  let j=points.findIndex(pt=>pt[0]>f);
  j=j===-1?points.length-1:Math.max(1,j);
  const a=points[j-1],b=points[j],u=span(f,a[0],b[0]);
  const v=u*u*(3-2*u), p1=locate(a),p2=locate(b);
  const reach=Math.min(72,Math.hypot(p1[0]-p2[0],p1[1]-p2[1])*.14);
  const x=mix(p1[0],p2[0],v)+Math.sin(v*Math.PI)*reach*.5;
  const y=mix(p1[1],p2[1],v)-Math.sin(v*Math.PI)*reach;
  const hit=taps.find(e=>Math.abs(e.frame-f)<18);
  const d=hit?f-hit.frame:100;
  if(hit&&d>=0){
    const anchor=points.find(r=>r[1]===hit.name);
    const [ax,ay]=locate(anchor);
    show(ring,true);
    style(ring,{opacity:.78*(1-d/18)**2,transform:pos(ax-65,ay-65,.15+out(d,0,22))});
    show(pulse,true);
    const light=quadroCinetic('contato',d/60,.52);
    if(light)style(pulse.firstElementChild,{...light.luz, width:'390px',height:'390px',left:(ax-195)+'px',top:(ay-195)+'px'});
    if(d<5)$('#'+clickId(hit.name)).classList.add('down');
  }
  style(mouse,{opacity,transform:pos(x-6,y-6,(.8+.16*Math.sin(u*Math.PI))*(1-.18*(1-span(Math.abs(d),0,6))),-4+6*Math.sin(Math.PI*v))});
}

const once=(el,event)=>new Promise((ok,bad)=>{
  const clean=()=>{
    el.removeEventListener(event,done);
    el.removeEventListener('error',failed);
    clearTimeout(timeout);
  };
  const done=()=>{clean();ok()};
  const failed=()=>{clean();bad(Error('Video failed to '+event))};
  const timeout=setTimeout(failed,12000);
  el.addEventListener(event,done);
  el.addEventListener('error',failed);
});
let mastersLoaded=false;
async function loadMasters(){
  const files=$('#masters').files;
  await Promise.all([...all('.movie video')].map(async(el,i)=>{
    const pending=once(el,'loadeddata');
    el.src=URL.createObjectURL(files[i]);
    await pending;
    if(el.videoWidth!==1080||el.videoHeight!==[1920,1350][i]||Math.abs(el.duration-6)>.024)
      throw Error('Unexpected MP4');
  }));
  mastersLoaded=true;
}
async function resultPose(f,t){
  const index=Math.max(0,Math.min(359,f-1440)), p=out(t,23.78,24.54);
  if(mastersLoaded){
    await Promise.all([...all('.movie video')].map(async el=>{
      const sec=index/60+.0005;
      if(Math.abs(el.currentTime-sec)<.00004)return;
      const done=once(el,'seeked');
      el.currentTime=sec;
      await done;
      if(el.readyState<2)throw Error('Missing video frame '+index);
    }));
  }
  const q=ease(t,25.3,29.72);
  shift($('.result-pair'),pos(0,15*(1-p),.964+.036*p+.013*q));
  shift($('.out-copy'),pos(-12+12*q,0));
  shift($('.result-grooves'),pos(0,0,.9+.35*q));
  $('.playmeter div').style.width=(100*(index+1)/360)+'%';
  all('.out-copy .mask span').forEach((n,i)=>shift(n,`translateY(${(1-out(t,24.04+i*.14,24.66+i*.14))*115}%)`));
  $('.checked').style.clipPath='inset(0 '+(1-out(t,24.89,25.56))*100+'% 0 0)';
}

function titlePose(t){
  shift($('.lock-content'),pos(0,15*(1-out(t,30,30.59)),.95+.06*out(t,29.98,31.88)));
  const title=$('.lock-content .hfont');
  title.style.clipPath=quadroCinetic('abertura',(t-30.24)*.39)?.imagem.clipPath??(t<30.24?'inset(0 50%)':'none');
  const tick=out(t,30.015,30.62);
  shift($('.lock-content .brand img'),pos(-142*(1-tick),0,.55+.45*tick,-39*(1-tick)));
}

// Frame-accurate join. No cross-dissolves or timers. Frame zero is already in motion.
async function draw(frame){
  const f=studioFrame(frame);
  const t=f/60;
  const leadOn=t<2.22,inputOn=t>=1.78&&t<8.07,briefOn=t>=7.59&&t<12.06;
  const editOn=t>=11.58&&t<24.28,exportOn=t>=19.62&&t<24.28;
  const resultOn=t>=24&&t<30.44, endOn=t>=30&&t<32.23;
  show($('#lead'),leadOn);
  show($('#intro'),inputOn);
  show($('#brief'),briefOn);
  show($('#edit'),editOn);
  show($('#export-shot'),exportOn);
  show($('#outputs'),resultOn);
  show($('#lockup'),endOn);
  if(leadOn)turntable(t);
  if(inputOn){
    input(f,t);
    $('#intro').style.clipPath=quadroCinetic('bandas',Math.max(0,t-1.78))?.imagem.clipPath??'none';
  }
  if(briefOn){
    briefPose(f,t);
    $('#brief').style.transform=pos(0,1080*(1-ease(t,7.59,8.06)));
  }
  if(editOn){
    editPose(f,Math.min(t,19.89));
    $('#edit').style.transform=pos(0,1080*(1-ease(t,11.54,12.05)));
  }
  if(exportOn){
    exportPose(f,t);
    $('#export-shot').style.background='rgba(0,0,0,'+(.71*out(t,19.62,20.18))+')';
    $('#export-shot').style.clipPath='inset(0 0 '+(1-out(t,19.62,19.96))*100+'% 0)';
  }
  if(resultOn){
    await resultPose(f,t);
    $('#outputs').style.clipPath=`inset(0 ${(1-ease(t,24.01,24.28))*50}%)`;
  }
  if(endOn)titlePose(t);
  if(endOn)$('#lockup').style.clipPath=quadroCinetic('mascara',Math.max(0,t-30),.67+.33*(1-span(t,30,30.14)))?.imagem.clipPath??'none';
  cursor(f);
  showFeatures(frame);
}
export async function setup(frame){
  frame.innerHTML=lead+intro+brief+editing+exporting+result+signature+features+
    `<div id="touch" class="fill"><div></div></div><div id="ring"></div><div id="pointer">${pointer}</div>
    <input type="file" id="masters" multiple hidden>`;
  await Promise.all([...all('img')].map(n=>n.decode()));
  Object.assign(window,{draw,loadMasters,events:track});
}
