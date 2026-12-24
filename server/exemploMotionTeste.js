export function programaVinil() {
  const parado=[{t:0,x:0,y:0,graus:0,escala:1,alpha:1}];
  const girar=[...parado,{...parado[0],t:1000,graus:360}];
  return {v:1,formas:[
    {tipo:"disco",raio:420,cor:"#16171A",chaves:parado},
    {tipo:"anel",raio:340,espessura:3,cor:"#47494D",chaves:parado},
    {tipo:"anel",raio:313,espessura:4,cor:"#383A3F",chaves:parado},
    {tipo:"disco",raio:148,cor:"#FF8428",chaves:parado},
    {tipo:"poligono",pontos:[[30,-380],[65,-375],[20,-170]],cor:"#D9DEEA",chaves:girar},
    {tipo:"disco",raio:19,cor:"#121212",chaves:parado}
  ]};
}
