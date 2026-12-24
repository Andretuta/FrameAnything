"""Projeção numérica fechada para uma cena 3D. Nenhum texto gerado vira TSX."""
import json
import math
import re


def exigir(ok):
    if not ok:
        raise ValueError("CENA_3D")


def numero(v, lo, hi):
    exigir(type(v) in (int, float) and math.isfinite(v) and lo <= v <= hi)
    return v


def vetor(v, lo=-30, hi=30):
    exigir(type(v) is list and len(v) == 3)
    return [numero(x, lo, hi) for x in v]


def cor(v):
    exigir(type(v) is str and re.fullmatch("#[a-fA-F0-9]{6}", v))
    return v


def validar(c):
    exigir(type(c) is dict and set(c) <= {"camera", "luzes", "objetos", "ambiente", "suave"})
    exigir(type(c.get("suave", False)) is bool)
    numero(c.get("ambiente", 100), 0, 1000)
    cam = c["camera"]
    exigir(type(cam) is dict and set(cam) <= {"de", "ate", "alvo", "fov", "orbita"})
    a = vetor(cam["de"])
    b = vetor(cam.get("ate", a))
    alvo = vetor(cam.get("alvo", [0, 0, 0]))
    x, z, dx, dz = a[0]-alvo[0], a[2]-alvo[2], b[0]-a[0], b[2]-a[2]
    t = min(1, max(0, -(x*dx+z*dz)/(dx*dx+dz*dz or 1)))
    exigir(math.hypot(x+t*dx, z+t*dz) >= .1)
    numero(cam.get("fov", 40), 12, 100)
    numero(cam.get("orbita", 0), -720, 720)
    exigir(type(c["luzes"]) is list and 1 <= len(c["luzes"]) <= 5)
    for luz in c["luzes"]:
        exigir(type(luz) is dict and set(luz) == {"tipo", "posicao", "cor", "intensidade"})
        exigir(luz["tipo"] in ("ponto", "sol"))
        x, _, z = vetor(luz["posicao"])
        cor(luz["cor"])
        sol = luz["tipo"] == "sol"
        exigir(not sol or math.hypot(x, z) >= .01)
        numero(luz["intensidade"], 1, 80000 if sol else 2_000_000)
    exigir(type(c["objetos"]) is list and 1 <= len(c["objetos"]) <= 48)
    partes = 0
    for o in c["objetos"]:
        exigir(type(o) is dict and set(o) <= {"tipo", "tamanho", "posicao", "ate", "rotacao", "giro",
               "orbita", "cor", "metal", "rugosidade", "opacidade", "brilho", "espessura", "repetir"})
        exigir(o["tipo"] in ("esfera", "caixa", "cone", "cilindro", "anel"))
        vetor(o["tamanho"], .002, 30)
        vetor(o["posicao"])
        cor(o["cor"])
        if "ate" in o:
            vetor(o["ate"])
        for k in ("rotacao", "giro", "orbita"):
            if k in o:
                vetor(o[k], -1440, 1440)
        numero(o.get("metal", 0), 0, 1)
        numero(o.get("rugosidade", .4), .05, 1)
        numero(o.get("brilho", 0), 0, 3)
        numero(o.get("opacidade", 1), .05, 1)
        if "espessura" in o:
            exigir(o["tipo"] == "anel")
            numero(o["espessura"], .005, .45)
        n = o.get("repetir", 1)
        exigir(type(n) is int and 1 <= n <= 64)
        partes += n
    exigir(partes <= 160)


def projetar(programa, fundo, n, fps):
    exigir(type(programa) is dict and set(programa) == {"v", "cena3d", "escolha"} and
           type(programa["v"]) is int and programa["v"] == 2)
    exigir(programa["escolha"].get("motor") == "raea")
    exigir(type(n) is int and type(fps) is int and fps in (24, 30, 60) and 0 < n <= 180*fps)
    cena = programa["cena3d"]
    validar(cena)
    exigir(len(json.dumps(cena, separators=(",", ":"))) <= 16384)
    return {"cena3d": cena, "fundo": cor(fundo), "n": n, "fps": fps}


TSX = """
import React from "react";
import { AbsoluteFill, Composition, registerRoot, useCurrentFrame } from "raea";
import { Mesh3d, Cuboid, Sphere, Torus, Cylinder, Cone, StandardMaterial, DirectionalLight,
  PointLight, AmbientLight, Camera3d, Transform, Quat } from "raea/prelude";
import { Entity, Canvas3D } from "raea/3d";
import { LinearRgba, Srgba } from "raea/color";

const d=Math.PI/180,zero=[0,0,0],c=arte.cena3d;
const mix=(a,b,t)=>b?a.map((v,i)=>v+(b[i]-v)*t):a;
const q=(a=zero,b=zero,t=0)=>Quat.fromEuler("XYZ",...a.map((v,i)=>(v+t*b[i])*d));
function Peca({o,t}) {
  const e=o.espessura??.11;
  const m=Transform.fromXyz(...mix(o.posicao,o.ate,t)).withRotation(q(o.rotacao,o.giro,t)).withScale(o.tamanho);
  const n=o.repetir??1;
  return <Entity transform={Transform.IDENTITY.withRotation(q(zero,o.orbita,t))}>
    {Array.from({length:n},(_,i)=><Entity key={i} transform={Transform.IDENTITY.withRotation(q([0,0,i*360/n]))}>
      <Mesh3d transform={m}>
        {o.tipo==="caixa"?<Cuboid half_size={[.5,.5,.5]}/>:
         o.tipo==="esfera"?<Sphere radius={.5}/>:
         o.tipo==="anel"?<Torus major_radius={.5*(1-e)} minor_radius={.5*e}/>:
         o.tipo==="cone"?<Cone radius={.5} height={1}/>:<Cylinder radius={.5} half_height={.5}/>}
        <StandardMaterial base_color={o.opacidade<1?Srgba.hex(o.cor).with_alpha(o.opacidade):o.cor}
          alpha_mode={o.opacidade<1?"Blend":"Opaque"} metallic={o.metal??0}
          emissive={LinearRgba.from(Srgba.hex(o.cor)).mul(o.brilho??0)}
          perceptual_roughness={o.rugosidade??.4}/>
      </Mesh3d>
    </Entity>)}
  </Entity>
}
function Plano(){
  const f=useCurrentFrame(),u=f/Math.max(1,arte.n-1),t=c.suave?u*u*(3-2*u):u;
  const a=c.camera,alvo=a.alvo??zero,[x,y,z]=mix(a.de,a.ate,t).map((v,i)=>v-alvo[i]);
  const r=(a.orbita??0)*d*t,s=Math.sin(r),k=Math.cos(r);
  const eye=Transform.fromXyz(alvo[0]+x*k+z*s,alvo[1]+y,alvo[2]+z*k-x*s).lookingAt(alvo);
  return <AbsoluteFill style={{backgroundColor:arte.fundo}}>
    <Canvas3D layered>
      <Camera3d transform={eye} projection={{Perspective:{fov:(a.fov??40)*d}}}/>
      <AmbientLight brightness={c.ambiente??100}/>
      {c.luzes.map((l,i)=>l.tipo==="sol"?
        <DirectionalLight key={i} transform={Transform.fromXyz(...l.posicao).lookingAt(zero)}
          color={l.cor} illuminance={l.intensidade}/>:
        <PointLight key={i} transform={Transform.fromXyz(...l.posicao)} color={l.cor}
          intensity={l.intensidade} range={40}/>)}
      {c.objetos.map((o,i)=><Peca key={i} o={o} t={t}/>)}
    </Canvas3D>
    <AbsoluteFill>
      <svg width={1000} height={1008} viewBox="0 0 1000 1008">
        {Array.from({length:14},(_,i)=><rect key={i} x={8*i} y={1000} width={8} height={8}
          fill={((f+1)&(1<<i))?"#ffffff":"#000000"}/>)}
      </svg>
    </AbsoluteFill>
  </AbsoluteFill>
}
registerRoot(()=><Composition id="fa" component={Plano} width={1000} height={1008} fps={arte.fps} durationInFrames={arte.n}/>);
"""
