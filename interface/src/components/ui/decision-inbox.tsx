"use client";
// Decision Inbox • affectUI (MIT). A IA fornece o conteúdo. O componente controla a navegação local.
import { tr } from "../../i18n/locale.js";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";

type Question = { pergunta: string; opcoes?: string[]; multipla?: boolean; amostras?: string[] };
type Decision = Question | { titulo?: string; perguntas: Question[] };
type Value = string | string[] | null;
type Answer = { selected: string[]; text: string };
type Props = {
  card: Decision;
  onDecide: (result: { respostas: Value[] } | { texto: string }) => void;
  onClose: () => void;
  locked: boolean;
  visible: boolean;
  sample?: (id:string, active:boolean)=>ReactNode;
};

function valueOf(answer: Answer, question: Question): Value {
  if (answer.text.trim()) return answer.text.trim();
  if (answer.selected.length === 0) return null;
  return question.multipla ? answer.selected : answer.selected[0];
}

export function DecisionInbox({ card, onDecide, onClose, locked, visible, sample }: Props) {
  const brief = "perguntas" in card;
  const questions = brief ? card.perguntas : [card];
  const [step, setStep] = useState(0);
  const [active, show] = useState(-1);
  const [answers, setAnswers] = useState<Answer[]>(() => questions.map(() => ({ selected: [], text: "" })));
  const title = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const question = questions[step];
  const options = question.opcoes ?? [];
  const answer = answers[step];
  const last = step === questions.length - 1;
  const filled = valueOf(answer, question) !== null;
  const blocked = locked || (!brief && !filled);
  const stepLabel = brief ? tr("AI brief · ") + (step + 1) + tr(" of ") + questions.length : tr("Question from the assistant");
  const sendLabel = !brief ? tr("Send answer") : !filled ? tr("Skip and send") :
    questions.length === 1 ? tr("Send answer") : tr("Send answers");

  function advance() {
    if (blocked) return;
    if (!last) setStep(step + 1);
    else if (brief) onDecide({ respostas: answers.map((a, i) => valueOf(a, questions[i])) });
    else onDecide({ texto: answer.text.trim() || answer.selected[0] });
  }
  function change(value: Answer) {
    setAnswers(current => current.map((a, i) => i === step ? value : a));
  }
  function toggle(option: string) {
    const selected = answer.selected.includes(option)
      ? answer.selected.filter(x => x !== option)
      : question.multipla ? [...answer.selected, option] : [option];
    change({ selected, text: "" });
  }
  useEffect(() => {
    show(-1);
    if (!visible) return;
    const shelf = title.current?.closest(".st-pergunta");
    if (shelf) shelf.scrollTop = 0;
    title.current?.focus({ preventScroll: true });
  }, [step, visible]);

  return <section className="st-pergunta" aria-labelledby={id} hidden={!visible}>
    <header>
      <span className="st-mono" id={id + "-step"}>{stepLabel}</span>
      <button type="button" aria-label={tr("Close questions")} title={tr("Back to text")} onClick={onClose}><X size={17}/></button>
    </header>
    {brief && card.titulo && <p className="st-assunto-briefing">{card.titulo}</p>}
    <h2 ref={title} tabIndex={-1} id={id} key={step}
      aria-describedby={id + "-step" + (question.multipla ? " " + id + "-hint" : "")}>{question.pergunta}</h2>
    {question.multipla && <p className="st-dica-briefing" id={id + "-hint"}>{tr("Choose as many as you like.")}</p>}
    {options.length > 0 && <div className="st-respostas" role="group" aria-labelledby={id} data-amostras={!!question.amostras}>
      {options.map((opt,i) => {
        const selected = answer.selected.includes(opt);
        const example = question.amostras?.[i];
        return <button key={opt} type="button" aria-pressed={selected} disabled={locked}
          onMouseEnter={()=>show(i)} onMouseLeave={()=>show(-1)} onFocus={()=>show(i)} onBlur={()=>show(-1)}
          onClick={() => toggle(opt)}>
          {example && sample?.(example,active===i && visible)}
          <span>{opt}</span>{selected && <Check size={16} aria-hidden="true"/>}</button>;
      })}
    </div>}
    <input className="st-input" aria-label={options.length ? tr("Other answer") : tr("Your answer")}
      aria-describedby={id} placeholder={options.length ? tr("Or write your own answer…") : tr("Write your answer…")}
      maxLength={280} autoComplete="off" value={answer.text} disabled={locked}
      onChange={e => change({ selected: [], text: e.target.value })}
      onKeyDown={e => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing && !e.repeat) { e.preventDefault(); advance(); }
      }}/>
    <footer>
      {step > 0 && <button type="button" className="st-voltar" onClick={() => setStep(step - 1)} disabled={locked}>
        <ArrowLeft size={15}/>{tr("Back")}</button>}
      <button type="button" className="st-btn st-btn-primary" disabled={blocked} onClick={advance}>
        {last ? sendLabel : filled ? tr("Continue") : tr("Skip")}<ArrowRight size={15}/></button>
    </footer>
  </section>;
}
