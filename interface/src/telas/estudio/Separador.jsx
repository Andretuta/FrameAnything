import { tr } from "../../i18n/locale.js";
import { useLayoutEffect, useRef, useState } from "react";

// Guarda a largura em pixels. O CSS de cada bancada limita o painel ao espaço disponível.
export default function Separador({ nome, chave, variavel, painel, min, max, direita = false }) {
  const ref = useRef(null);
  const inicio = useRef(null);
  const [largura, setLargura] = useState(null);
  const limite = n => Math.round(Math.max(min, Math.min(max, n)));

  useLayoutEffect(() => {
    const el = ref.current;
    const pai = el.parentElement;
    const alvo = pai.querySelector(painel);
    if (!alvo) return;
    try {
      const n = Number(localStorage.getItem(chave));
      if (n >= min && n <= max) pai.style.setProperty(variavel, n + "px");
    } catch { /* modo privado */ }
    const observador = new ResizeObserver(() => {
      if (el.offsetWidth) setLargura(Math.round(alvo.getBoundingClientRect().width));
    });
    observador.observe(alvo);
    return () => {
      observador.disconnect();
      pai.style.removeProperty(variavel);
    };
  }, [chave, painel, variavel, min, max]);

  function definir(valor, salvar) {
    const pai = ref.current.parentElement;
    if (valor === null) pai.style.removeProperty(variavel);
    else pai.style.setProperty(variavel, limite(valor) + "px");
    if (salvar) {
      try {
        if (valor === null) localStorage.removeItem(chave);
        else localStorage.setItem(chave, String(limite(valor)));
      } catch { /* A largura ainda pode ser ajustada nesta aba. */ }
    }
  }
  const sentido = direita ? -1 : 1;
  const medir = () => ref.current.parentElement.querySelector(painel).getBoundingClientRect().width;
  const nova = e => inicio.current.largura + (e.clientX - inicio.current.x) * sentido;
  return <div className="st-separador" ref={ref} role="separator" aria-label={nome} tabIndex={0}
    aria-orientation="vertical" aria-valuemin={min} aria-valuemax={max}
    aria-valuenow={limite(largura ?? min)} aria-valuetext={largura ? largura + " pixels" : undefined}
    title={tr("Drag or use the arrow keys. Double-click to reset.")}
    onDoubleClick={() => definir(null, true)}
    onPointerDown={e => {
      if (!e.isPrimary || e.button !== 0) return;
      inicio.current = { largura: medir(), x: e.clientX, id: e.pointerId };
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e => {
      if (inicio.current?.id === e.pointerId) definir(nova(e), false);
    }}
    onPointerUp={e => {
      if (inicio.current?.id !== e.pointerId) return;
      if (e.clientX !== inicio.current.x) definir(nova(e), true);
      inicio.current = null;
    }}
    onLostPointerCapture={() => { inicio.current = null; }}
    onKeyDown={e => {
      const acoes = { ArrowLeft: -1, ArrowRight: 1 };
      if (e.key === "Enter") definir(null, true);
      else if (Object.hasOwn(acoes, e.key)) definir(medir() + 16 * sentido * acoes[e.key], true);
      else return;
      e.preventDefault();
    }} />;
}
