import { useId, useRef } from "react";
import { Check, Globe2, PlayCircle } from "lucide-react";
import { setLocale, tr } from "../../i18n/locale.js";
import { useLocale } from "../../i18n/useLocale.js";

const languages = [["en", "English"], ["pt-BR", "Português (Brasil)"]];

function Choices({ onSelect }) {
  const current = useLocale();
  return <div role="group" className="st-languages" aria-label={tr("Studio language")}>
    {languages.map(([code, label]) =>
      <button key={code} type="button" lang={code} aria-label={label} aria-pressed={current === code}
        onClick={() => { setLocale(code); onSelect?.(); }}>
        <span>{code === "en" ? label : <>Português<span className="st-language-region"> (Brasil)</span></>}</span>
        <Check aria-hidden size={15} />
      </button>
    )}
  </div>;
}

export function LanguageMenu() {
  const current = useLocale();
  const panel = useRef(null);
  const button = useRef(null);
  const id = useId();
  return <>
    <button ref={button} type="button" className="st-btn st-btn-sm st-language-toggle"
      aria-label={tr("Language") + " · " + (current === "en" ? "EN · English" : "PT · Português (Brasil)")}
      title={tr("Language")} popoverTarget={id} onClick={e => {
        const rect = e.currentTarget.getBoundingClientRect();
        panel.current.style.top = rect.bottom + 7 + "px";
        panel.current.style.right = Math.max(10, Math.min(window.innerWidth - 232, window.innerWidth - rect.right)) + "px";
      }}>
      <Globe2 size={15} aria-hidden /><span>{current === "en" ? "EN" : "PT"}</span>
    </button>
    <div ref={panel} id={id} popover="auto" className="st-popover st-language-menu">
      <Choices onSelect={() => { panel.current.hidePopover(); button.current.focus(); }} />
    </div>
  </>;
}

export function LanguagePreferences({ replayTour }) {
  return <section className="st-panel-box st-app-preferences" aria-label={tr("Studio language")}>
    <div className="st-pref-row">
      <div><h2>{tr("Studio language")}</h2><p>{tr("Your projects keep their original text.")}</p></div>
      <Choices />
    </div>
    <div className="st-pref-row">
      <div><h2>{tr("Getting started")}</h2><p>{tr("Take a quick tour of chat, styles, editing and export.")}</p></div>
      <button className="st-btn" type="button" onClick={replayTour}><PlayCircle size={16} />{tr("Replay tour")}</button>
    </div>
  </section>;
}
