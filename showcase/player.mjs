import {seedSurface, cover, poseCover} from './art.mjs';
const frame=document.querySelector('#frame');
const source=location.search.includes('plate');
const W=source ? 1080:1920, H=source ? 1920:1080;
frame.style.width=W+'px';frame.style.height=H+'px';
frame.style.transform='scale('+Math.min(innerWidth/W,innerHeight/H)+')';
seedSurface();
if(source){
  frame.innerHTML=cover('main-cover');
  window.draw=async f=>poseCover(frame.firstChild,f/60);
  window.events=[];
} else {
  const {setup}=await import('./film.mjs');
  await setup(frame);
}
await Promise.all(Array.from(document.fonts).map(f=>f.load()));
await document.fonts.ready;
await window.draw(0);
window.ready=true;
