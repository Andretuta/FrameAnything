import { memo, useId } from "react";

// Arte de storyboard dos clipes de demonstração. Não entra no vídeo nem
// substitui uma imagem importada. Tudo é vetorial e fica dentro da interface.
function Roda({ x }) {
  return <g transform={"translate(" + x + " 38)"}>
    <circle r="33" fill="#10141e" stroke="#0a0e15" strokeWidth="5" />
    <circle r="26" stroke="#bec5bb" strokeWidth="1.5" fill="#151b2a" />
    <g className="st-raios">
    {Array.from({ length: 8 }, (_, i) =>
      <path key={i} transform={"rotate(" + i * 45 + ")"} d="M-6 0 6-25 10-24 1 1Z" fill="#4b5264" />)}
    <circle r="15" fill="none" stroke="#9eaba9" strokeDasharray="6 2" strokeWidth="4" />
    </g>
    <circle r="5" fill="#ee7035" />
  </g>;
}

function Moto({ piloto }) {
  return <g>
    <Roda x={-73} /><Roda x={72} />
    <path d="m-78 34 78-22 1 18-75 12Z" fill="#596072"/>
    <path d="m-70 16 70 19-3 8-83-11Z" fill="#d5cec2"/>
    <path d="m41-19 32 57" stroke="#f4ab51" strokeWidth="6"/>
    <path d="m49 16q21-22 50-9l-37-5Z" fill="#fe5428"/>
    <path d="m-112-29 39 3 34 12 19-5 18-20 31-2 9 11 16-12 17 26-23 24-16 33-57-1-25-27-10-16-43-14Z" fill="#10121c"/>
    <path d="m-109-30 40 7 29 13-27-3-32-10ZM-31-8l16-25 18-7 22 2 17 18-32 6-22 10Z" fill="#f34e28"/>
    <path d="m0-40 26 1 10 10-47-6Z" fill="#ffbb73"/>
    <path d="m48-37 9-12 18 35-16-14Z" fill="#232439" />
    <path d="M7-7 55-30 75-16 52 3 39 34 31 39 1 32l24-12Z" fill="#f14720"/>
    <path d="m-9 15 52-25-11 20L6 25Z" fill="#801f18" />
    <path d="M64-19l12 4-6 7-16-5Z" fill="#fff5c6"/>
    <path d="m8-6 48-21-10 10Z" fill="#ffca88"/>
    <path d="M2 15 23 4 10 17l-19 9Z" fill="#ffe3ae"/>
    <circle cx="-10" cy="13" r="14" fill="#353944" stroke="#191d2c" strokeWidth="3"/>
    <path d="m-72-12 15 4 31 22-5 5Z" fill="#991c12"/>
    {piloto && <g>
      <path d="m-43-19 15-36 18-20 27-4 4 12-34 34 9 16 4 17-32 20 5 8-18 1 8-17 16-15-24-8Z" fill="#161622"/>
      <path d="m-32-41 9-25 28-15 10 10-19 10Z" fill="#ae3327"/>
      <path d="m4-66 23 20 19 8" stroke="#191727" strokeWidth="10" fill="none"/>
      <path d="M8-69 30-47 45-41" stroke="#fd6428" strokeWidth="2.5" fill="none"/>
      <path d="M6-76C0-98 34-103 32-75l1 10-19-1Z" fill="#101321"/>
      <path d="m22-86 12 3-3 9-10-6Z" fill="#ffb547"/>
      <path d="M10-90q12-12 21-1" fill="none" stroke="#f56e31" strokeWidth="2"/>
    </g>}
  </g>;
}

function Avenida() {
  return <>
    <circle cx="167" cy="225" r="71" fill="#ffd685"/>
    {[246,252,259,268,277].map((y,i) => <path key={y} d={"M90 " + y + "h149"} stroke="#ee7640" strokeWidth={1+i}/>)}
    {[205,229,192,245,260,226,244,214,267,251,241,264,226,247,211,239].map((y,i) =>
      <g key={i} transform={"translate(" + (i*16-4) + " " + y + ")"}>
        <path d="M0 100V0h17v100Z" fill={i%2 ? "#81404a":"#573144"}/>
        <path d="M4 6h2v55m5-55v37" strokeDasharray="3 6" stroke="#f6944e" strokeWidth="2"/>
      </g>)}
    <path d="M0 185 81 283 240 257v163H0Z" fill="#251d2f"/>
    <path d="M0 258 240 280M0 273l240 14" stroke="#ff7346" strokeWidth="2"/>
    <path d="M-20 400 260 295 0 410Zm40 14 245-100-80 48Z" fill="#bd4436"/>
    <path d="M0 360 210 306 0 368Zm180 18 50-22-41 22Z" fill="#ffd193"/>
    <g className="st-pista" transform="translate(103 247) rotate(-9) scale(.98)"><Moto piloto /></g>
  </>;
}

function Garagem() {
  return <>
    <path d="M10 112v209h218V112ZM23 127h192v182H23Z" fill="#15243a" fillRule="evenodd"/>
    <path d="M30 117v174h181V117" fill="#162237"/>
    {Array.from({length: 12}, (_,i)=>
      <path key={i} d={"M32 "+(132+i*13)+"h176"} stroke="#24384a" strokeWidth="4"/>)}
    <circle cx="115" cy="220" r="70" fill="#455f76"/>
    <circle cx="115" cy="220" r="58" stroke="#a5e6e8" strokeWidth="1" fill="none"/>
    <path d="M0 298h240v122H0Z" fill="#111a27"/>
    <path d="M0 362 240 320M0 405l240-73M200 420l-81-122M54 420l47-122" stroke="#25394a" strokeWidth="2"/>
    <path d="m7 254 33-97 8 2-30 96Zm185-95 7-1 33 96-9 1Z" fill="#a8f5f0"/>
    <path d="M17 257h3l29-92m141 0 28 91" fill="none" stroke="#4199c1" strokeWidth="4"/>
    <ellipse cx="118" cy="324" rx="108" ry="8" fill="#080b12" />
    <g transform="translate(123 242) scale(1.08)"><Moto /></g>
  </>;
}

function Oficina() {
  return <>
    <g transform="translate(68 263) rotate(16)" fill="#e4e1b2"><g className="st-engrenagem">
      {Array.from({ length: 18 }, (_, i) => <rect key={i} width="16" height="23" x="-8" y="-91" transform={"rotate("+20*i+")"} rx="3" />)}
      <circle r="74" stroke="#e4e1b2" strokeWidth="10" fill="none" />
      <circle r="60" stroke="#e4e1b2" strokeWidth="1" strokeDasharray="3 4" fill="none"/>
      <circle r="29" stroke="#e4e1b2" strokeWidth="12" fill="none"/>
      {Array.from({ length: 6 }, (_,i)=> <path key={i} d="M-20-70H6L14-26H-2Z" transform={"rotate("+60*i+")"} />)}
    </g></g>
    <g transform="translate(148 239) rotate(32)">
      <path fill="#112932" d="M-14-28C-45-39-48-76-19-92v34l19 12 19-12v-34C48-76 45-39 14-28V88a24 24 0 1 1-28 0Z" transform="translate(8 5)"/>
      <path fill="#ff8244" d="M-14-28C-45-39-48-76-19-92v34l19 12 19-12v-34C48-76 45-39 14-28V88a24 24 0 1 1-28 0Z"/>
      <path d="M0-19V82" stroke="#c34416" strokeWidth="11" strokeLinecap="round" />
      <path d="m-11 106 6-10h11l6 10-6 10H-5Z" fill="#143137"/>
      <path d="M27-83q23 35-17 53v113" fill="none" stroke="#ffc181" strokeWidth="3" />
    </g>
  </>;
}

function Nota() {
  return <>
    <g transform="translate(115 238) rotate(13)">
      <path d="M-71-84h142V90l-12-8-12 8-12-8-12 8-12-8-12 8-12-8-12 8-12-8-12 8-12-8-10 8Z" fill="#341f42" transform="translate(8 11)"/>
      <path d="M-71-84h142V90l-12-8-12 8-12-8-12 8-12-8-12 8-12-8-12 8-12-8-12 8-12-8-10 8Z" fill="#fff2cf"/>
      <path d="M-50-64h100M-50-57h100" stroke="#413343" strokeWidth="4" strokeDasharray="1 4 3 2 2 2"/>
      <path d="M-48-32H6m-54 14h73m-73 14h55m-55 14h38m-38 14h73M-48 46h96" stroke="#514355" strokeWidth="4"/>
      <path d="M-48 56h96" stroke="#514355" strokeWidth="1" strokeDasharray="3 4"/>
      <path d="M36-32h16M36-18h16M36-4h16M36 10h16M36 24h16" stroke="#514355" strokeWidth="4"/>
      <ellipse cx="32" cy="17" rx="39" ry="23" stroke="#ec522f" strokeWidth="4" fill="none" transform="rotate(-22)"/>
    </g>
    <g transform="translate(55 274) rotate(-19)">
      <circle r="37" fill="#ca552e"/><circle r="35" cy="-5" fill="#ffbd55"/>
      <circle r="27" cy="-5" fill="none" stroke="#e68231" strokeWidth="3"/>
      <path d="M0-26v42M11-17c-21-7-29 10-9 12S14 13-12 7" fill="none" stroke="#c76b26" strokeWidth="5" />
    </g>
  </>;
}

function Capacete() {
  return <>
    <path d="M0 227 240 116v89L0 318ZM0 333l240-111v12L0 345Z" fill="#f99339" />
    <g transform="rotate(-8 120 240)">
      <path d="M52 302C16 262 20 191 75 161q64-31 113 11l25 32-14 47 13 31-68 45Z" fill="#111820" />
      <path d="M39 236q8-92 101-73l42 18-76 13-34 65Z" fill="#263646"/>
      <path d="M46 214q28-66 107-45l-55 13-14 18Z" fill="#607176"/>
      <path d="M44 251 74 276l54-7-34 20-35-6Z" fill="#df4d27"/>
      <path d="m98 204 106-6 12 22-18 28-59 6-21-32Z" fill="#ccd0b1" />
      <path d="m99 208 111-2 6 14-18 28-59 6-21-32Z" fill="#a7522c"/>
      <path d="m117 206 86-2-45 18-18 30Z" fill="#ed943e"/>
      <path d="M138 210l55-4-37 11-20 19Z" fill="#ffe7ac"/>
      <path d="m142 263 55-9-39 21Zm-7 45 68-34-50 40Z" fill="#e45c29"/>
      <path d="M73 297l50 1m-13-8h25" stroke="#a0afab" strokeWidth="3"/>
      <circle cx="101" cy="211" r="18" fill="#0f1821" stroke="#485c5e" strokeWidth="3"/>
      <circle cx="101" cy="211" r="9" fill="#35404a" />
    </g>
  </>;
}

const desenhos = {
  motoboy_avenida: [Avenida, "#723039", "#fa7841"],
  garagem_moto: [Garagem, "#131e2d", "#2f566b"],
  oficina_moto: [Oficina, "#123536", "#146760"],
  reacao_nota: [Nota, "#3b254f", "#9b6388"],
  higgsfield_capacete: [Capacete, "#2c3437", "#91b2ad"],
  capacete_estrada: [Capacete, "#30364b", "#696d89"],
  review_pneu: [Oficina, "#382a29", "#a64a30"],
  viral_pista: [Avenida, "#292942", "#b47488"],
};

export const temCartaz = cena => Object.hasOwn(desenhos, cena);

export default memo(function CartazRascunho({ cena }) {
  const cor = useId();
  if (!temCartaz(cena)) return null;
  const [Desenho, topo, fundo] = desenhos[cena];
  return <svg viewBox="0 0 240 420" className="st-cartaz" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id={cor} x2="0" y2="1">
      <stop stopColor={topo} offset="0"/><stop stopColor={fundo} offset=".68"/><stop stopColor={topo} offset="1"/>
    </linearGradient></defs>
    <path fill={"url(#" + cor + ")"} d="M0 0h240v420H0z" />
    <Desenho />
  </svg>;
});
