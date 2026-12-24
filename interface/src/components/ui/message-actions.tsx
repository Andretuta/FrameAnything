"use client";
// Adaptação de Message Actions, affectUI (MIT). Copiar só confirma após a gravação.
import { tr } from "../../i18n/locale.js";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, CornerUpLeft } from "lucide-react";

export function MessageActions({ text, onQuote, children }: {
  text: string; onQuote: (value:string) => void; children?: ReactNode;
}) {
  const [state, setState] = useState<"idle"|"copied"|"error">("idle");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch { setState("error"); }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 3500);
  }
  return <div className="st-acoes-mensagem" role="group" aria-label={tr("Reply actions")}>
    {text && <>
      <button type="button" onClick={copy}>{state === "copied" ? <Check size={15}/> : <Copy size={15}/>} {tr("Copy")}</button>
      <button type="button" onClick={() => onQuote(text)}><CornerUpLeft size={15}/>{tr("Quote")}</button>
    </>}
    {children}
    <span role="status">{state === "copied" ? tr("Copied") : state === "error" ? tr("Select the text and copy it manually.") : ""}</span>
  </div>;
}
