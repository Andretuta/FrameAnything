"use client";
// Adaptação do compositor fornecido para o AdStudio. O seletor é o mesmo das contas conectadas.
import { tr, regional, locale } from "../../i18n/locale.js";
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { comAnexos } from "@/studio/briefing";
import { aceitarMidia, ehMidia } from "@/studio/midiaCenas";
import { ArrowUp, BookOpen, ChevronDown, CircleHelp, Clapperboard, ListChecks, Mic, Paperclip, Plus, RotateCcw, Square, X } from "lucide-react";

export type ComposerMode = "Plan" | "Ask" | "Build";
const modes = () => ({ Build: [tr("Create"), Clapperboard], Plan: [tr("Plan"), ListChecks], Ask: [tr("Ask"), CircleHelp] } as const);
type Dictation = {
  lang: string; start(): void; abort(): void; stop(): void;
  onend: () => void; onerror: (e:{error:string}) => void;
  onresult: (e:{results:ArrayLike<ArrayLike<{transcript:string}>>}) => void;
};
type SpeechBrowser = Window & { SpeechRecognition?: new()=>Dictation; webkitSpeechRecognition?: new()=>Dictation };
type Attachment = {nome: string; texto: string};
export type AIComposerProps = {
  files: Attachment[]; setFiles: (values: Attachment[])=>void; total:number; canBrief: boolean; briefRequested: boolean;
  inputRef: RefObject<HTMLTextAreaElement|null>; prompt: string; setPrompt: (text:string)=>void;
  onSubmit: ()=>void; onStop: ()=>void; onSkill: ()=>void; onBrief: ()=>void;
  mode: ComposerMode; onMode: (mode:ComposerMode)=>void;
  models: ReactNode; active: boolean; busy: boolean; disabled: boolean; visible: boolean;
  videoSkills?: { id:string; name:string }[]; onRemoveSkill?: (id:string)=>void; onRestoreSkills?: ()=>void;
  onePrompt?: boolean; onOnePrompt?: (active:boolean)=>void;
  readOnly: boolean; context?: ReactNode; target?: string;
  onMedia?: (files:File[])=>void; parameters?: ReactNode;
};
const tags = () => ([
  [tr("Campaign"), tr("Review the current campaign. ")],
  [tr("Issues"), tr("Check the variations for issues. ")],
  [tr("Recipes"), tr("Compare the available video recipes. ")],
] as const);

export default function AIComposer({ inputRef, prompt, setPrompt, onSubmit, onStop, onSkill, onBrief, mode,
  files, setFiles, total, canBrief, briefRequested, onMode, models, active, busy, disabled, visible, readOnly, context, target,
  onMedia, parameters, onePrompt, onOnePrompt, videoSkills = [], onRemoveSkill, onRestoreSkills }: AIComposerProps) {
  const id = useId();
  const [error, setError] = useState("");
  const [recording, setRecording] = useState(false);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const mentions = useRef<HTMLDivElement>(null);
  const speech = useRef<Dictation | null>(null);
  const current = useRef(prompt);
  current.current = prompt;
  const win = window as SpeechBrowser;
  const Dictate = win.SpeechRecognition ?? win.webkitSpeechRecognition;
  const Icon = modes()[mode][1];
  const locked = active || busy || reading || recording;
  const at = /(^|\s)@$/.test(prompt);
  useEffect(() => {
    if (!visible) { setRecording(false); menu.current?.hidePopover?.(); }
    return () => { const r = speech.current; speech.current = null; r?.abort(); };
  }, [visible]);
  function append(value:string) {
    const text = [current.current.trimEnd(), value].filter(Boolean).join("\n");
    if (comAnexos(text, files, locale()).length > 8000) { setError(tr("This would exceed 8,000 characters. Choose a shorter excerpt.")); return; }
    setPrompt(text);
    setError("");
    inputRef.current?.focus();
  }
  async function attach(list:File[]) {
    if (!list.length || locked) return;
    if (onMedia && list.some(ehMidia)) {
      if (!list.every(ehMidia)) {
        setError(tr("Send text files and media separately."));return;
      }
      setError("");
      onMedia(list);
      return;
    }
    if (list.length + files.length > 4) { setError(tr("Include up to four text files per message.")); return; }
    if (list.some(f => !/\.(txt|md|srt|vtt)$/i.test(f.name) || f.size > 32000)) {
      setError(tr("Use .txt, .md, .srt or .vtt up to 32 KB, photos, MP4 or WebM videos, or supported audio.")); return;
    }
    setReading(true);
    try {
      const items = await Promise.all(list.map(async f => ({nome:f.name, texto:(await f.text()).trim()})));
      if (items.some(a => !a.texto || a.texto.includes("\0"))) throw new Error();
      const next = [...files, ...items];
      const size = comAnexos(current.current.trim() || tr("Read the attached material."), next, locale()).length;
      if (size > 8000) { setError(tr("Your request and attachments exceed 8,000 characters. Use a shorter excerpt.")); return; }
      setFiles(next);
      setError("");
      inputRef.current?.focus();
    } catch { setError(tr("Couldn’t read a file as text. Check its format and contents.")); }
    finally { setReading(false); }
  }
  function dictate() {
    if (speech.current) { speech.current.stop(); return; }
    if (!Dictate) return;
    if (!window.confirm(tr("Your browser may send audio to its speech recognition service. Start dictation?"))) return;
    try {
      const r = new Dictate();
      speech.current = r;
      r.lang = regional();
      r.onend = () => { if (speech.current === r) { speech.current = null; setRecording(false); } };
      r.onerror = () => { if (speech.current === r) setError(tr("Couldn’t transcribe. Check your microphone and browser permissions.")); };
      r.onresult = e => { if (speech.current === r) append(Array.from(e.results, row=>row[0].transcript).join(" ")); };
      setError(""); setRecording(true); r.start();
    } catch { speech.current = null; setRecording(false); setError(tr("Dictation unavailable in this browser.")); }
  }
  function select(fn:()=>void) { menu.current?.hidePopover(); fn(); }
  return <form className="st-conv-form st-compositor" onSubmit={e=>{e.preventDefault(); if (!locked && !disabled) onSubmit();}}
    data-arrastando={dragging}
    onPointerMove={e=>{
      if (e.pointerType!=="mouse" || document.documentElement.classList.contains("movimento-nunca") ||
          window.matchMedia("(prefers-reduced-motion:reduce)").matches) return;
      const el=e.currentTarget, caixa=el.getBoundingClientRect();
      el.style.setProperty("--st-reflexo", Math.round(100*(e.clientX-caixa.left)/caixa.width)+"%");
    }}
    onPointerLeave={e=>e.currentTarget.style.removeProperty("--st-reflexo")}
    onDragOver={e=>{if (e.dataTransfer.types.includes("Files")) {e.preventDefault();if(!locked)setDragging(true);}}}
    onDragLeave={e=>{if (!e.currentTarget.contains(e.relatedTarget as Node|null))setDragging(false);}}
    onPaste={e=>{if(e.clipboardData.files.length){e.preventDefault();void attach(Array.from(e.clipboardData.files));}}}
    onDrop={e=>{ if (!e.dataTransfer.files.length) return; e.preventDefault(); e.stopPropagation(); setDragging(false); if (!locked) void attach(Array.from(e.dataTransfer.files)); }}>
    {dragging && <span className="st-soltar-compositor">{tr("Drop to add to chat")}</span>}
    {(videoSkills.length > 0 || onRestoreSkills || (onOnePrompt && mode === "Build" && !readOnly)) && <div className="st-opcoes-pedido">
      {onOnePrompt && mode === "Build" && !readOnly && <div className="st-pedido-unico">
        <button type="button" aria-pressed={!!onePrompt} disabled={locked}
          onClick={()=>{onOnePrompt(!onePrompt);inputRef.current?.focus();}}>
          <span aria-hidden="true"/>{tr("One prompt")}
        </button>
        <span>{onePrompt ? tr("Review the draft before saving") : tr("Turn your idea into an editable video")}</span>
      </div>}
      {onRestoreSkills && <div className="st-skills-anexadas">
        <button type="button" className="st-btn st-btn-sm" aria-label={tr("Restore automatic skill selection")}
          title={tr("Restore automatic skill selection")} disabled={locked} onClick={()=>{onRestoreSkills();inputRef.current?.focus();}}>
          <RotateCcw size={14} aria-hidden="true"/><span>{tr("Skills off")}</span>
        </button>
      </div>}
      {videoSkills.length > 0 && <div className="st-skills-anexadas" role="group" aria-label={tr("Selected skills")}>
        {videoSkills.map(skill => <button type="button" key={skill.id} className="st-btn st-btn-sm"
          disabled={locked || !onRemoveSkill} title={tr("Remove ") + skill.name} aria-label={tr("Remove ") + skill.name}
          onClick={()=>{onRemoveSkill?.(skill.id);inputRef.current?.focus();}}>
          <BookOpen size={14} aria-hidden="true"/><span>{skill.name}</span><X size={14} aria-hidden="true"/>
        </button>)}
      </div>}
    </div>}
    {context}
    {briefRequested && <div className="st-opcao-marcada st-pedir-briefing">
      <span role="status"><ListChecks size={16} aria-hidden="true"/>{tr("Request an AI brief")}</span>
      <button type="button" onClick={onBrief} disabled={locked} aria-label={tr("Remove brief request")}><X size={16}/></button>
    </div>}
    {error && <div role="alert" className="st-conv-erro">{error}<button type="button" aria-label={tr("Dismiss error")} onClick={()=>setError("")}><X size={15}/></button></div>}
    <input type="file" multiple accept={".txt,.md,.srt,.vtt"+(onMedia ? ","+aceitarMidia : "")} hidden ref={file} onChange={e=>{
      void attach(Array.from(e.target.files ?? [])); e.target.value="";
    }}/>
    {files.length > 0 && <div className="st-anexos">
      {files.map((item,i) => <div key={item.nome+i}>
        <details><summary title={tr("Review text")}><Paperclip size={14}/>{item.nome}</summary>
          <pre tabIndex={0}>{item.texto}</pre></details>
        <button type="button" aria-label={tr("Remove ") + item.nome} disabled={busy || reading}
          onClick={()=>{setFiles(files.filter((_,j)=>i!==j));setError("");inputRef.current?.focus();}}>
          <X size={16}/></button>
      </div>)}
      <small>{tr("Attachment text will be sent with the message.")}</small>
    </div>}
    <textarea ref={inputRef} aria-label={tr("Message the assistant")} rows={2} maxLength={8000}
      aria-description={target ? tr("Message about ") + target : undefined}
      placeholder={briefRequested ? tr("Describe your idea so the assistant can prepare questions…") : target ? (readOnly || mode!=="Build" ? tr("What would you like to know about ") : tr("What would you like to change in ")) + target + "?" :
        mode==="Plan" ? tr("What would you like to plan?") : mode==="Ask" ? tr("What would you like to know?") : tr("Describe your video or type @ to add context…")}
      value={prompt} onChange={e=>{setError("");setPrompt(e.target.value);}}
      onKeyDown={e=>{
        if(at && e.key==="Escape"){e.stopPropagation();setPrompt(prompt.slice(0,-1));return;}
        if(at && (e.key==="Enter" || e.key==="ArrowDown")&&!e.shiftKey&&!e.nativeEvent.isComposing){
          e.preventDefault();mentions.current?.querySelector("button")?.focus();return;
        }
        if(e.key==="Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
        e.preventDefault(); if(!locked && !disabled) onSubmit();
      }}}/>
    {at && <div className="st-mencoes" ref={mentions} role="group" aria-label={tr("Include context")}>
      {tags().map(([name,body])=><button key={name} type="button" onClick={()=>{
        const value=prompt.slice(0,-1)+body;
        if(comAnexos(value, files, locale()).length<=8000)setPrompt(value); else setError(tr("This would exceed 8,000 characters."));
        inputRef.current?.focus();
      }}>{name}</button>)}
    </div>}
    {!locked && !at && parameters}
    {(total>7400 || files.length>0) && <small className="st-mono" role={total>8000?"alert":undefined}>
      {total>8000?tr("Shorten the request or remove an attachment. "):""}{total} / 8000</small>}
    <div className="st-compositor-barra">
      <button type="button" disabled={locked} aria-label={tr("Add context")} title={tr("Add context")} popoverTarget={id}><Plus size={19}/></button>
      <div className="st-popover st-compositor-menu" id={id} popover="auto" ref={menu}
        onKeyDown={e=>{ if(e.key==="Escape")e.stopPropagation(); }}>
        <button type="button" onClick={()=>select(()=>file.current?.click())}><Paperclip size={16}/>{onMedia ? tr("Attach text or media") : tr("Insert text file")}</button>
        <button type="button" onClick={()=>select(onSkill)}><BookOpen size={16}/>{tr("Video skills")}</button>
        <button type="button" disabled={!canBrief || total>8000} onClick={()=>select(onBrief)}><ListChecks size={16}/>{briefRequested ? tr("Cancel brief") : tr("Request an AI brief")}</button>
      </div>
      <label className="st-modo-compositor" title={mode === "Build" ? tr("Create and edit in the campaign") : tr("Read only")}>
        <Icon size={16}/><span>{modes()[mode][0]}</span><ChevronDown size={13}/>
        <select className="st-escolher-modo" aria-label={tr("Chat mode")} value={mode} disabled={locked}
          onKeyDown={e=>{ if(e.key==="Escape" && CSS.supports("selector(:open)") && e.currentTarget.matches(":open")) e.stopPropagation(); }}
          onChange={e=>onMode(e.target.value as ComposerMode)}>
          <option value="Build" aria-label={tr("Create")} data-dica="Cria e edita na campanha">{tr("Create")}</option>
          <option value="Plan" aria-label={tr("Plan")} data-dica="Propõe etapas sem editar">{tr("Plan")}</option>
          <option value="Ask" aria-label={tr("Ask")} data-dica="Responde sem editar">{tr("Ask")}</option>
        </select>
      </label>
      <div className="st-modelo-compositor">{models}</div>
      <div className="st-envio-compositor">
        {Dictate && !active && <button type="button" title={recording?tr("Stop dictation"):tr("Dictate message")}
          aria-label={recording?tr("Stop dictation"):tr("Dictate message")} aria-pressed={recording} disabled={reading || busy} onClick={dictate}><Mic size={17}/></button>}
        {active ? <button type="button" className="st-parar" onClick={onStop} disabled={busy} aria-label={tr("Stop reply")}><Square size={14} fill="currentColor"/></button>
        : <button type="submit" className="st-mandar" disabled={locked || disabled} aria-label={tr("Send")} title={tr("Send (Enter)")}><ArrowUp size={20}/></button>}
      </div>
    </div>
    {(reading || recording || mode !== "Build" || readOnly) && <small role="status">
      {reading ? tr("Reading file…") : recording ? tr("Listening… speak in English.") : tr("Read only · your campaign stays as it is.")}</small>}
  </form>;
}
