"use client";

import { tr } from "../../i18n/locale.js";
import React, { createContext, useContext, useState } from "react";
import { motion, AnimatePresence, useReducedMotionConfig } from "motion/react";
import { Check, CircleAlert, Circle, ChevronDown, Clock3 } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ShimmerText } from "@/components/ui/components-ai-thought-chain-utils/text-shimmer";
import { ThreeDots } from "./three-dots";

type Status = "done" | "active" | "pending" | "error" | "waiting";
type StepContextType = { open: boolean; status: Status };
const StepContext = createContext<StepContextType | null>(null);
const labels = () => ({ done: tr("Complete"), active: tr("Working"), pending: tr("Pending"), error: tr("Failed"), waiting: tr("Waiting") });

function StatusIcon({ status }: { status: Status }) {
  const Icon = { done: Check, active: ThreeDots, error: CircleAlert, pending: Circle, waiting: Clock3 }[status];
  return <span className="st-etapa-sinal">
    <Icon aria-hidden="true" size={16}/><span className="sr-only">{labels()[status]}</span>
  </span>;
}

// A trilha contém apenas operações públicas do estúdio e seus resultados.
export function ThoughtChain({ children }: { children: React.ReactNode }) {
  const steps = React.Children.toArray(children);
  return <ol className="st-trilha" aria-label={tr("Response activity")}>
    {steps.map((step, i) => React.isValidElement(step)
      ? React.cloneElement(step as React.ReactElement<{_isLast?: boolean}>, {_isLast: i === steps.length - 1}) : step)}
  </ol>;
}

export function ThoughtChainStep({ children, status = "pending", defaultOpen = true, _isLast }: {
  children: React.ReactNode; status?: Status; defaultOpen?: boolean; _isLast?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return <li data-status={status}>
    <StepContext.Provider value={{ open, status }}>
      <Collapsible open={open} onOpenChange={setOpen} className="flex gap-3">
        <div className="flex shrink-0 flex-col items-center">
          <StatusIcon status={status} />
          {!_isLast && <span className="st-etapa-linha w-0.5 flex-1" />}
        </div>
        <div className="min-w-0 flex-1">{children}</div>
      </Collapsible>
    </StepContext.Provider>
  </li>;
}

export function ThoughtChainTrigger({ children }: { children: React.ReactNode }) {
  const { open, status } = useContext(StepContext)!;
  const reduce = useReducedMotionConfig();
  return <CollapsibleTrigger type="button" className={cn("st-etapa-titulo flex items-center gap-2", open && "st-etapa-aberta")}>
    {status === "active" && typeof children === "string" ? <ShimmerText text={children}/> : children}
    <motion.span animate={{rotate:open ? 180 : 0}} transition={{ duration: reduce ? 0 : .16 }} className="flex"><ChevronDown size={15} aria-hidden="true" /></motion.span>
    {status === "active" && <Badge variant="outline">{tr("Working")}</Badge>}
  </CollapsibleTrigger>;
}

export function ThoughtChainContent({ children }: { children: React.ReactNode }) {
  const { open } = useContext(StepContext)!;
  const reduce = useReducedMotionConfig();
  return <CollapsibleContent forceMount aria-hidden={!open} inert={!open}>
    <AnimatePresence initial={false}>
      {open && <motion.div key="content" initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
        transition={{ duration: reduce ? 0 : .18, ease: "easeInOut" }} className="overflow-hidden">
        <div className="pb-2">{children}</div>
      </motion.div>}
    </AnimatePresence>
  </CollapsibleContent>;
}

export function ThoughtChainItem({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotionConfig();
  return <motion.div initial={reduce ? false : {opacity:0,y:-4}} animate={{opacity:1,y:0}} transition={{duration:reduce ? 0 : .16}}
    className="st-etapa-detalhe py-1 text-sm">{children}</motion.div>;
}
export default ThoughtChain;
