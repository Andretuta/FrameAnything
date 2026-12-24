import { useLayoutEffect, useRef, useState } from "react";
import { tr } from "../../../i18n/locale.js";
import { pose3d } from "../../../studio/cena3d.js";
import * as THREE from "../../../../../motores/palito-historia/motor/vendor/three.module.js";

// Um único contexto para todas as capas e a mesa. É uma prévia de enquadramento,
// o material e a luz da gravação são calculados pelo RAEA na fila.
const zero=[0,0,0], rad=Math.PI/180;
const interpolar=(a,b,t)=>b?a.map((v,i)=>v+(b[i]-v)*t):a;
function girar(obj,a=zero,b=zero,t=0) {
  obj.rotation.set(...a.map((v,i)=>(v+t*b[i])*rad),"XYZ");
}
function forma(o) {
  const e=o.espessura??.11;
  switch(o.tipo) {
    case "caixa":return new THREE.BoxGeometry(1,1,1);
    case "esfera":return new THREE.SphereGeometry(.5,40,24);
    case "anel":return new THREE.TorusGeometry(.5*(1-e),.5*e,14,80);
    case "cilindro":return new THREE.CylinderGeometry(.5,.5,1,48);
    case "cone":return new THREE.ConeGeometry(.5,1,48);
  }
}
function montar(c) {
  const palco=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(c.camera.fov??40,1,.02,160);
  palco.add(new THREE.AmbientLight(0xffffff,(c.ambiente??100)/400));
  for(const l of c.luzes) {
    const luz=l.tipo==="sol"?new THREE.DirectionalLight(l.cor,l.intensidade/3500):
      new THREE.PointLight(l.cor,l.intensidade/42000,40,2);
    luz.position.set(...l.posicao);
    palco.add(luz);
  }
  const grupos=c.objetos.map(o=>{
    const grupo=new THREE.Group();
    const geometria=forma(o);
    const material=new THREE.MeshStandardMaterial({color:o.cor,metalness:o.metal??0,
      roughness:o.rugosidade??.4,emissive:o.cor,emissiveIntensity:o.brilho??0,
      opacity:o.opacidade??1,transparent:o.opacidade<1,depthWrite:!(o.opacidade<1)});
    const n=o.repetir??1;
    const copias=Array.from({length:n},(_,i)=>{
      const eixo=new THREE.Group();
      eixo.rotation.z=i*2*Math.PI/n;
      const malha=new THREE.Mesh(geometria,material);
      malha.scale.set(...o.tamanho);
      eixo.add(malha);
      grupo.add(eixo);
      return malha;
    });
    palco.add(grupo);
    return {o,grupo,copias,material,geometria};
  });
  return {
    desenhar(render,u){
      const {t,olho,alvo}=pose3d(c,u);
      camera.position.set(...olho);
      camera.lookAt(...alvo);
      for(const {o,grupo,copias} of grupos) {
        girar(grupo,zero,o.orbita,t);
        const p=interpolar(o.posicao,o.ate,t);
        for(const malha of copias){
          malha.position.set(...p);
          girar(malha,o.rotacao,o.giro,t);
        }
      }
      render.render(palco,camera);
    },
    fechar(){for(const {material,geometria} of grupos){material.dispose();geometria.dispose();}},
  };
}

let render;
export default function Previa3D({cena,t,style,fundo}) {
  const canvas=useRef(null), instancia=useRef(null);
  const [erro,falhou]=useState(false);
  useLayoutEffect(()=>{
    const palco=montar(cena);
    instancia.current=palco;
    return ()=>{palco.fechar();instancia.current=null;};
  },[cena]);
  useLayoutEffect(()=>{
    if(!canvas.current) return;
    try {
      if(!render) {
        render=new THREE.WebGLRenderer({antialias:true,alpha:false});
        render.toneMapping=THREE.ACESFilmicToneMapping;
      }
      const el=canvas.current, lado=Math.max(128,Math.min(840,Math.round((el.clientWidth||360)*window.devicePixelRatio)));
      if(render.domElement.width!==lado)render.setSize(lado,lado,false);
      if(el.width!==lado) el.width=el.height=lado;
      render.setClearColor(fundo??"#131a2b");
      instancia.current.desenhar(render,t/1000);
      el.getContext("2d").drawImage(render.domElement,0,0);
    } catch { falhou(true); }
  },[t,cena,fundo]);
  return erro ? <span role="status" style={{...style,display:"grid",placeItems:"center"}}>{tr("3D preview unavailable. This browser needs WebGL 2.")}</span>
    : <canvas data-arte-3d="" aria-hidden="true" ref={canvas} style={style}/>;
}
