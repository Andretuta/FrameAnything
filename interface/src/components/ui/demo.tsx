"use client";

// Exemplos de composição para desenvolvimento. A aplicação usa PainelConversa.
import AIComposer, { type AIComposerProps } from "./ai-prompt-composer-with-model-selector";
import {
  ThoughtChain, ThoughtChainContent, ThoughtChainItem, ThoughtChainStep, ThoughtChainTrigger,
} from "./components-ai-thought-chain";

export function AIComposerDemo(props: AIComposerProps) {
  return <section className="st-conversa" aria-label="Exemplo do campo de pedido" data-principal="true">
    <div className="st-conv-rodape"><AIComposer {...props} /></div>
  </section>;
}

export default function ThoughtChainDemo() {
  return <section className="st-conversa" aria-label="Exemplo de atividades da campanha">
    <ThoughtChain>
      <ThoughtChainStep status="done">
        <ThoughtChainTrigger>Consultar a campanha</ThoughtChainTrigger>
        <ThoughtChainContent>
          <ThoughtChainItem>Cinco variações encontradas.</ThoughtChainItem>
        </ThoughtChainContent>
      </ThoughtChainStep>
      <ThoughtChainStep status="active">
        <ThoughtChainTrigger>Conferir os formatos</ThoughtChainTrigger>
        <ThoughtChainContent>
          <ThoughtChainItem>Reels em 9:16 e Feed em 4:5.</ThoughtChainItem>
        </ThoughtChainContent>
      </ThoughtChainStep>
      <ThoughtChainStep status="pending">
        <ThoughtChainTrigger>Revisar a montagem</ThoughtChainTrigger>
        <ThoughtChainContent>
          <ThoughtChainItem>Verificar a posição das legendas.</ThoughtChainItem>
        </ThoughtChainContent>
      </ThoughtChainStep>
    </ThoughtChain>
  </section>;
}
