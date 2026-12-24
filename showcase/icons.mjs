// Simple line icons matching the studio's controls. Strokes are snapped at film scale.
const path={
  add:'M12 4v16M4 12h16',
  right:'M3 12h17m-7-7 7 7-7 7', up:'M12 21V4M4 12l8-8 8 8',
  down:'M5 9l7 7 7-7', back:'M4 12h16M11 5l-7 7 7 7',
  check:'M4 12l5 5 11-11',close:'M5 5l14 14M5 19 19 5',
  verified:'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M8.5 12l2.5 2.5 4.5-5',
  enter:'M20 4v10H4m6-6-6 6 6 6', space:'M3 10v6h18v-6',
  delete:'M8 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8L2 12zM11 9l6 6M17 9l-6 6',
  scene:'M3 10v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-9H3zm0 0L2 6l18-4 1 4-18 4m2-5 3 3m3-4 3 3m2-4 3 3',
  film:'M3 3h18v18H3zM7 3v18M17 3v18M3 9h4m-4 6h4m10-6h4m-4 6h4M7 12h10',
  paper:'M21 11 12 20a6 6 0 1 1-9-8L13 2a4 4 0 0 1 6 6L9 18a2 2 0 0 1-3-3l9-9',
  tune:'M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9M6 4v4h4V4ZM14 10v4h4v-4ZM8 16v4h4v-4Z',
  stack:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zm-4 6a7 7 0 0 0 14 0M12 18v4M9 22h6',
  play:'M6 4v16l14-8z',undo:'M4 10h11a5 5 0 0 1 0 10h-4M4 10l5 5M4 10l5-5',
  volume:'M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14',
  list:'M4 5h1m4 0h11M4 12h1m4 0h11M4 19h1m4 0h11',
  shield:'M12 2C9 4 6 5 3 5v7q0 6 9 10 9-4 9-10V5q-5-1-9-3M8 12l3 3 5-6',
  download:'M4 15v5h16v-5M12 3v12M6 9l6 6 6-6',
  focus:'M3 8V4h5m8 0h5v4m0 8v4h-5m-8 0H3v-4M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  compare:'M3 4h18v16H3zM12 4v16', copy:'M9 9h12v12H9zM5 15H3V3h12v2',
  shift:'M12 3l10 10h-6v7H8v-7H2Z',
};
export function icon(name,size=28){
  if(!path[name])throw Error('Icon: '+name);
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${name==='play'?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path[name]}"/></svg>`;
}
export const logo=(light=true)=>`<span class="brand ${light?'':'mono-mark'}"><img src="../interface/src/estilo/marca.svg" alt="">FrameAnything</span>`;
export const pointer=`<svg width="69" height="80" viewBox="0 0 69 80" fill="#131415" stroke="#fff" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5 9 64l16-13 11 23 11-5-11-23 22-1Z"/></svg>`;
export const arm=`<svg viewBox="0 0 920 440" width="100%" height="100%">
  <defs>
    <linearGradient id="shaft" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="#282b2e"/><stop offset=".09" stop-color="#d6d2cc"/><stop offset=".19" stop-color="#908f8b"/>
      <stop offset=".33" stop-color="#fffaec"/><stop offset=".47" stop-color="#b8b6b1"/><stop offset=".7" stop-color="#797774"/>
      <stop offset=".78" stop-color="#252526"/><stop offset=".93" stop-color="#625b53"/><stop offset="1" stop-color="#1a1919"/>
    </linearGradient>
    <linearGradient id="body" x1="0" x2=".09" y1="0" y2="1"><stop stop-color="#535252"/><stop offset=".16" stop-color="#303133"/><stop offset="1" stop-color="#070709"/></linearGradient>
    <g id="nut"><circle r="16" fill="#090909"/><circle r="13" fill="url(#shaft)"/><path d="M-9 1H9" stroke="#252323" stroke-width="4"/></g>
  </defs>
  <g transform="translate(42 313) rotate(-17)">
    <rect x="283" y="-41" width="760" height="82" rx="37" fill="url(#shaft)"/>
    <rect x="246" y="-62" width="180" height="124" rx="18" fill="url(#body)" stroke="#888" stroke-width="3"/>
    <path d="M388-63h17V62h-17Z" fill="url(#shaft)"/><path d="M371-63h6V62h-6Z" fill="#ff7621"/>
    <path d="m-4 0 22-98h200l95 54v88l-95 54H18Z" fill="url(#body)" stroke="#69696b" stroke-width="3"/>
    <rect x="6" y="-75" width="194" height="150" rx="18" fill="#101014" stroke="#737275" stroke-width="3"/>
    <path d="M1-52h49V52H1L-15 12v-24Z" fill="#ff731c"/>
    <use href="#nut" x="78" y="-48"/><use href="#nut" x="78" y="48"/>
    <path d="M228-23h43m-43 14h43m-43 14h43m-43 14h43" stroke="#818285" stroke-width="5"/>
    <path d="M116-40h54l-9 19h-53Zm-11 26h47l-8 18h-26l-10 29H87Z" fill="#f4eddc"/>
  </g>
</svg>`;
