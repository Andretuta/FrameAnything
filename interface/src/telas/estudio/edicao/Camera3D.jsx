import { useMemo } from "react";
import { inspecionarCena3d } from "../../../studio/cena3d.js";
import { tr } from "../../../i18n/locale.js";
import { programaValido } from "../../../studio/programaVisual.js";
import { quadro } from "../../../studio/ensaioCinetic.js";
import { Controle } from "./Controles.jsx";

export const CAMERA_3D_LIMITES = Object.freeze({
  orbita: [-720, 720],
  fov: [12, 100],
});

export function atualizarCamera3d(composicao, campo, valor) {
  if (composicao?.v !== 2 || !composicao.cena3d?.camera) return null;
  if (campo !== "orbita" && campo !== "fov") return null;
  if (!Number.isFinite(valor)) return null;
  const [min, max] = CAMERA_3D_LIMITES[campo];
  const ajustado = Math.max(min, Math.min(max, Math.round(valor * 100) / 100));
  if (composicao.cena3d.camera[campo] === ajustado) return null;
  const proxima = {
    ...composicao,
    cena3d: {
      ...composicao.cena3d,
      camera: {
        ...composicao.cena3d.camera,
        [campo]: ajustado,
      },
    },
  };
  return programaValido(proxima) ? proxima : null;
}

export function quadrosDaCena(cenaLinha, fps) {
  const inicio = quadro(cenaLinha.de, fps);
  const fimExclusivo = Math.max(inicio + 1, quadro(cenaLinha.ate, fps));
  const ultimo = fimExclusivo - 1;
  const meio = inicio + Math.floor((ultimo - inicio) / 2);
  return { inicio, meio, ultimo, fimExclusivo };
}

export default function Camera3D({
  cena,
  cenaLinha,
  fps,
  quadroAtual,
  posicionar,
  aoMudarCamera,
  bloqueado = false,
  motionDesligado = false,
}) {
  const cena3d = cena?.composicao?.v === 2 ? cena.composicao.cena3d : null;
  const recortes = useMemo(() => cena3d?.camera ? inspecionarCena3d(cena3d) : null, [cena3d]);
  if (!recortes || !cenaLinha) return null;
  const { camera } = cena3d;
  const avisos = [["inicio",tr("Start")],["meio",tr("Middle")],["fim",tr("Last frame")]]
    .filter(([k])=>recortes[k].length)
    .map(([k,rotulo])=>rotulo+" · "+recortes[k].join(", "));
  const orbita = Number.isFinite(camera.orbita) ? camera.orbita : 0;
  const fov = Number.isFinite(camera.fov) ? camera.fov : 40;
  const cameraBloqueada = Boolean(bloqueado || motionDesligado);
  const { inicio, meio, ultimo } = quadrosDaCena(cenaLinha, fps);

  function alterar(campo, valor) {
    if (cameraBloqueada) return;
    const proxima = atualizarCamera3d(cena.composicao, campo, valor);
    if (proxima) aoMudarCamera(proxima, campo);
  }

  function irParaQuadro(alvo) {
    if (typeof posicionar === "function" && Number.isFinite(fps) && fps > 0) {
      posicionar(alvo / fps);
    }
  }

  return <section className="st-camera-3d" data-camera-3d="" aria-label={tr("3D camera")}>
    <div className="st-camera-3d-topo">
      <span>{tr("3D camera")}</span>
      <span className="st-mono">RAEA 3D</span>
    </div>
    <small className="st-camera-3d-aviso">
      {tr("Approximate 3D preview in the editor. Final lighting and reflections are rendered by RAEA: check them in Export MP4 → See a real frame.")}
    </small>
    <fieldset className="st-camera-3d-campos" disabled={cameraBloqueada} aria-label={tr("3D camera controls")}>
      <Controle
        rotulo={tr("Orbit angle")}
        valor={orbita}
        min={CAMERA_3D_LIMITES.orbita[0]}
        max={CAMERA_3D_LIMITES.orbita[1]}
        passo={1}
        unidade="°"
        disabled={cameraBloqueada}
        controle="orbita"
        aoMudar={valor => alterar("orbita", valor)}
      />
      <Controle
        rotulo={tr("Field of view")}
        valor={fov}
        min={CAMERA_3D_LIMITES.fov[0]}
        max={CAMERA_3D_LIMITES.fov[1]}
        passo={1}
        unidade="°"
        disabled={cameraBloqueada}
        controle="fov"
        aoMudar={valor => alterar("fov", valor)}
      />
      {motionDesligado && !bloqueado && <small className="st-camera-3d-estado" role="status">
        {tr("Custom motion is off. 3D camera controls are locked.")}
      </small>}
    </fieldset>
    <div className="st-camera-3d-inspecao">
      <small className="st-camera-3d-aviso">{tr("Local geometry check. No frames are sent to AI.")}</small>
      {avisos.length>0 && <small role="status" data-camera-recorte="" style={{overflowWrap:"anywhere"}}>
        {tr("Objects that may be cropped")}<br/>{avisos.map(a=><span key={a}>{a}<br/></span>)}
      </small>}
      <span className="st-camera-3d-subtitulo">{tr("Inspect scene frames")}</span>
      <div className="st-camera-3d-quadros" role="group" aria-label={tr("Inspect scene frames")}>
        <button type="button" className="st-btn st-btn-sm" data-quadro-cena="inicio"
          aria-pressed={quadroAtual === inicio}
          title={tr("Jump playhead to scene start (frame {0})", inicio)}
          onClick={() => irParaQuadro(inicio)}>
          {tr("Start")}
        </button>
        <button type="button" className="st-btn st-btn-sm" data-quadro-cena="meio"
          aria-pressed={quadroAtual === meio}
          title={tr("Jump playhead to scene middle (frame {0})", meio)}
          onClick={() => irParaQuadro(meio)}>
          {tr("Middle")}
        </button>
        <button type="button" className="st-btn st-btn-sm" data-quadro-cena="fim"
          aria-pressed={quadroAtual === ultimo}
          title={tr("Jump playhead to scene last frame (frame {0})", ultimo)}
          onClick={() => irParaQuadro(ultimo)}>
          {tr("Last frame")}
        </button>
      </div>
    </div>
  </section>;
}
