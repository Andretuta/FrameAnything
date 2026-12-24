// A single frame clock drives the cursor, string, key travel and audio.
const events = [];
const add=(frame,type,rest={})=>events.push({frame,type,...rest});
const keys=[..."Make a 5", "Backspace", ..."6s teaser for Orbit Vinyl Night."];
const latency=[7,5,5,7,6,6,6,13,12,5,9,5,6,5,5,5,6,5,7,6,6,6,5,7,6,6,5,6,5,6,8,7,5,6,5,5,6,6,6,5,7,7];
const t=latency.slice(0,keys.length-1).reduce((a,b)=>a+b,0);
let elapsed=0;
keys.forEach((key,i)=>{
  add(158+Math.round(266*elapsed/t),key==='Backspace'?'delete':key===' '?'space':'key',
    {field:'chat',key,pan:Math.sin(i*32.71)*.18});
  elapsed+=latency[i];
});
add(449,'enter',{key:'Enter'});
for(const [i,key] of [...' 8 PM'].entries())
  add([982,991,1009,1018,1027][i],key===' '?'space':'key',{field:'caption',key,pan:.23});

for(const [name,frame] of Object.entries({
  pick:606, send:684, edit:839, focus:953, save:1173, feed:1297, export:1372,
})) add(frame,'click',{name,pan:name==='pick'?-.12:.12});
// Keep the interaction clock continuous across the two editorial inserts.
// Units are integer frames at 60 fps, including the clip and volume envelopes.
const inserts=[{at:696,frames:360},{at:1116,frames:840}];
export function filmFrame(source) {
  return inserts.reduce((f,x)=>source>=x.at ? f+x.frames : f,source);
}
export function studioFrame(frame) {
  for(const x of inserts)if(frame>=x.at)frame=Math.max(x.at,frame-x.frames);
  return frame;
}
export const studioTaps=events.filter(e=>e.type==='click');
for(const [i,f] of [101,455,690,842,1076,1178,1403,1792].entries())add(f,'sweep',{direction:i%2?-1:1});
for(const f of [708,1416]) add(f,'confirm');
for(let i=0;i<events.length;i++){
  const e=events[i];
  events[i]={...e,frame:filmFrame(e.frame)};
}
export const choices={seam:1544,matte:1631,bands:1719,volume:1868,compare:2101};
for(const [name,frame] of Object.entries(choices))add(frame,'click',{name,pan:name==='volume'?-.32:.09});
for(const [i,frame] of [725,852,897,942,991,1040,1460,1545,1631,1719,1780,2017,2143,2285].entries()){
  add(frame,'sweep',{direction:i%2?-1:1,pan:(i%2?1:-1)*.35});
}
for(const [i,frame] of [713,718,723,728,733,738,743,748,753,758,763,768,773,778].entries())
  add(frame,'flick',{pan:(i-7)/12});
for(const frame of [1800,1938,2028,2234])add(frame,'snap');
add(2314,'confirm');

// One envelope drives the visible fader, the meter and the actual mix.
const envelope=[[1872,1],[1920,.28],[1939,.28],[1992,1]];
export function volumeAt(f){
  for(let i=1;i<envelope.length;i++){
    const [a,start]=envelope[i-1], [b,end]=envelope[i];
    if(f<a||f>b)continue;
    const k=(f-a)/(b-a);
    return start+(end-start)*k*k*(3-2*k);
  }
  return 1;
}
for(let frame=envelope[0][0];frame<=envelope.at(-1)[0];frame++)
  add(frame,'gain',{value:volumeAt(frame)});
export const track=events.sort((a,b)=>a.frame-b.frame);
export const taps=track.filter(e=>e.type==='click');
export const presses=track.filter(e=>e.key);
export function value(field,frame){
  let text=field==='chat'?'':'FRIDAY';
  for(const e of presses){
    if(e.frame>frame)break;
    if(e.field===field)text=e.type==='delete'?text.slice(0,-1):text+e.key;
  }
  return text;
}
