# Origem dos componentes e decisões de interface

Referências conferidas em 16/12/2026. A lista separa código adaptado, recursos incorporados e referências de design. As ferramentas da galeria de dez propostas ficam fora do pacote do aplicativo.

## Affect UI

A consulta ao [catálogo](https://www.affectui.com/components) e ao [índice público](https://www.affectui.com/llms.txt) encontrou 312 itens. O índice identificava 75 gratuitos sob MIT e 237 Pro. Foram abertos os registros públicos dos seis itens gratuitos abaixo. Os termos e o catálogo podem mudar.

| Item gratuito | Onde entrou | O que aproveitamos |
| --- | --- | --- |
| [Thinking Loader](https://www.affectui.com/components/thinking-loader) | [thinking-loader.tsx](../interface/src/components/ui/thinking-loader.tsx) | Código adaptado. Indica espera real enquanto a resposta ainda não começou. A conversa controla o rótulo em português. |
| [Decision Inbox](https://www.affectui.com/components/decision-inbox) | [decision-inbox.tsx](../interface/src/components/ui/decision-inbox.tsx) | Uma pergunta por vez, opções revisáveis e resposta livre. Implementação adaptada ao pedido e às perguntas vindas do servidor. |
| [Message Actions](https://www.affectui.com/components/message-actions) | [message-actions.tsx](../interface/src/components/ui/message-actions.tsx) | A barra sob a resposta oferece copiar com confirmação e citar no rascunho. |
| [Text Area](https://www.affectui.com/components/text-area) | [compositor](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx) | Referência para crescimento, contagem e teclado do campo. |
| [Tool Call Card](https://www.affectui.com/components/tool-call-card) | [TrilhaConversa](../interface/src/telas/estudio/TrilhaConversa.jsx) | Referência para o estado de uma ferramenta e o detalhe expansível. O servidor seleciona os resumos públicos. |
| [Segmented Control](https://www.affectui.com/components/segmented-control) | Seletor dos protótipos | Referência para grupos com escolha única e identificação da opção ativa. |

[Chat Composer](https://www.affectui.com/components/chat-composer) e [Model Picker](https://www.affectui.com/components/model-picker) estavam classificados como Pro. Ficaram fora da implementação. O campo de mensagem adapta o arquivo `pasted-text.txt` fornecido pelo dono. A seleção usa o [seletor do AdStudio](../interface/src/telas/estudio/SeletorModelo.jsx), com contas disponíveis, busca, favoritos, esforço, velocidade e permissões conforme o provedor. As ofertas de avaliação, as contas fictícias e as respostas de demonstração ficaram fora da tela de trabalho.

A estrutura do componente `ThoughtChain` fornecido no pedido está em [components-ai-thought-chain.tsx](../interface/src/components/ui/components-ai-thought-chain.tsx). [Exemplos de integração](../interface/src/components/ui/demo.tsx) ficam fora da entrada de produção. O estado de uma etapa corresponde a uma atividade comunicada pelo servidor. A interface mostra ações, espera, falhas e resultados observáveis, sem exibir raciocínio privado.

## Recursos visuais

| Origem | Uso e condições |
| --- | --- |
| [Icônes](https://icones.js.org/collection/svg-spinners) e [SVG Spinners](https://github.com/n3r4zzurr0/svg-spinners) | O desenho `svg-spinners:3-dots-fade` foi adaptado em [three-dots.tsx](../interface/src/components/ui/three-dots.tsx), com animação que pode ser desligada. [Licença MIT](../licencas/SVG-Spinners.txt). O pacote de ícones inteiro fica fora da entrada do navegador. |
| [Lucide](https://github.com/lucide-icons/lucide) | Ícones de contexto, modelos, navegação, anexos, edição, microfone e ações do chat. ISC e avisos do Feather. |
| [Animista](https://animista.net/play/) | [Fade In Bottom](https://animista.net/play/entrances/fade-in/fade-in-bottom) para a mensagem e [Slide In Bottom](https://animista.net/play/entrances/slide-in/slide-in-bottom) para a decisão. Em [conversa.css](../interface/src/estilo/conversa.css), o movimento foi reduzido a 7 px em 170 ms e 16 px em 200 ms. A escrita do CSS é local. [Licença FreeBSD e crédito de Ana Travas](https://animista.net/license). |
| [Collletttivo](https://www.collletttivo.it/) | [Apfel Grotezk Mittel](https://github.com/collletttivo/apfel-grotezk/tree/8b4c9f2682d274d7fae81d8eceef24f7f2fba4ea), com 20.564 bytes em WOFF2. Veio do repositório oficial. [SIL Open Font License](../licencas/Apfel-Grotezk.txt). Usada no título da abertura. Plus Jakarta Sans e a fonte monoespaçada do estúdio seguem nos controles e tempos. |
| Galeria de estilos | Os 39 estilos têm prévias de cinco segundos com capas WebP pré-calculadas. As capas dos 18 pacotes Motion vêm dos vídeos originais. Nas [21 receitas de laboratório](../scripts/laboratorio/galeria), o [gerador de capas](../scripts/laboratorio/qa_galeria.py) usa o quadro 135, aos 4,5 segundos. Consulte a [tipografia das amostras](#fontes-da-galeria-de-estilos) e os [créditos de arte e som](../LICENCAS.md#componentes-da-prévia-local-do-adstudio). |
| Marcas de IA | O seletor usa o desenho de Antigravity da coleção [Lobe Icons](../licencas/Lobe-Icons.md), incluído localmente em SVG. |
| Acervo do estúdio | As três capas da tela inicial vêm das receitas `grupo-pov`, `dados-3d` e `produto-jornal`. São imagens locais e levam à galeria de Estilos. Os vídeos das miniaturas continuam fora do pacote de skills. |
| Unsplash | Somente na comparação local de design, fotos de [Devon Beard](https://unsplash.com/photos/black-motorcycle-with-helmet-on-dirt-road-desert-background-sS-7I28I0Gc), [Dave Spiess](https://unsplash.com/photos/man-in-black-motorcycle-helmet-riding-motorcycle-on-road-during-daytime-Rny17esyB8U) e [Nathanaël Desmeules](https://unsplash.com/photos/person-in-black-jacket-and-helmet-on-motorcycle-B_EP2VYS_J8). [Condições de uso](https://unsplash.com/license). Nenhuma dessas imagens foi incluída como material de campanha. |

## Direção e ensaio do Cinetic

O [Cinetic de Leonxlnx](https://github.com/Leonxlnx/cinetic/tree/ba59853731b5c1a8053fcdc979120f62921ce040) fornece os dois kits de consulta, o formato do mapa de cortes e as referências de movimento. A conta de quadros adapta o leitor de planos de `review.py`. A interface de direção e ensaio usa os controles do AdStudio. Consulte o [escopo da integração](CINETIC.md) e a [licença MIT preservada](../recursos/cinetic/LICENSE).

## Tipografia das prévias locais

As prévias de Campanhas e Editor usam os [subconjuntos latinos do Fontsource](https://fontsource.org/docs/getting-started/subsets). Os 17 arquivos WOFF2 das 16 famílias somam 413.132 bytes. O navegador só solicita cada arquivo local quando a família é usada. As fontes vêm dos pacotes publicados no npm, com a integridade SHA-512 do pacote conferida e os arquivos WOFF2 mantidos sem alterações. O CSS de [prévia](../interface/src/fontes/previa/previa.css) só entra nas telas que o utilizam. A escolha TikTok Sans agora usa o arquivo dessa família em todas as prévias.

| Família | Peso | Distribuição de origem | Licença e atribuição |
| --- | --- | --- | --- |
| Anton | 400 | [@fontsource/anton 5.3.1](https://www.npmjs.com/package/@fontsource/anton/v/5.3.1) | [OFL-1.1](../licencas/fontes/anton.txt) |
| Archivo Black | 400 | [@fontsource/archivo-black 5.3.1](https://www.npmjs.com/package/@fontsource/archivo-black/v/5.3.1) | [OFL-1.1](../licencas/fontes/archivo-black.txt) |
| Arimo | 700 | [@fontsource/arimo 5.3.1](https://www.npmjs.com/package/@fontsource/arimo/v/5.3.1) | [OFL-1.1](../licencas/fontes/arimo.txt) |
| Baloo 2 | 400–800 | [@fontsource-variable/baloo-2 5.3.1](https://www.npmjs.com/package/@fontsource-variable/baloo-2/v/5.3.1) | [OFL-1.1](../licencas/fontes/baloo-2.txt) |
| Bangers | 400 | [@fontsource/bangers 5.3.1](https://www.npmjs.com/package/@fontsource/bangers/v/5.3.1) | [OFL-1.1](../licencas/fontes/bangers.txt) |
| Bebas Neue | 400 | [@fontsource/bebas-neue 5.3.1](https://www.npmjs.com/package/@fontsource/bebas-neue/v/5.3.1) | [OFL-1.1](../licencas/fontes/bebas-neue.txt) |
| JetBrains Mono | 100–800 | [@fontsource-variable/jetbrains-mono 5.3.1](https://www.npmjs.com/package/@fontsource-variable/jetbrains-mono/v/5.3.1) | [OFL-1.1](../licencas/fontes/jetbrains-mono.txt) |
| Luckiest Guy | 400 | [@fontsource/luckiest-guy 5.3.1](https://www.npmjs.com/package/@fontsource/luckiest-guy/v/5.3.1) | [Apache-2.0](../licencas/fontes/luckiest-guy.txt) |
| Montserrat | 100–900 | [@fontsource-variable/montserrat 5.3.1](https://www.npmjs.com/package/@fontsource-variable/montserrat/v/5.3.1) | [OFL-1.1](../licencas/fontes/montserrat.txt) |
| Oswald | 200–700 | [@fontsource-variable/oswald 5.3.1](https://www.npmjs.com/package/@fontsource-variable/oswald/v/5.3.1) | [OFL-1.1](../licencas/fontes/oswald.txt) |
| Permanent Marker | 400 | [@fontsource/permanent-marker 5.3.1](https://www.npmjs.com/package/@fontsource/permanent-marker/v/5.3.1) | [Apache-2.0](../licencas/fontes/permanent-marker.txt) |
| Poppins | 700, 800 | [@fontsource/poppins 5.3.1](https://www.npmjs.com/package/@fontsource/poppins/v/5.3.1) | [OFL-1.1](../licencas/fontes/poppins.txt) |
| Rubik | 300–900 | [@fontsource-variable/rubik 5.3.1](https://www.npmjs.com/package/@fontsource-variable/rubik/v/5.3.1) | [OFL-1.1](../licencas/fontes/rubik.txt) |
| Sora | 100–800 | [@fontsource-variable/sora 5.3.1](https://www.npmjs.com/package/@fontsource-variable/sora/v/5.3.1) | [OFL-1.1](../licencas/fontes/sora.txt) |
| TikTok Sans | 300–900 | [@fontsource-variable/tiktok-sans 5.3.1](https://www.npmjs.com/package/@fontsource-variable/tiktok-sans/v/5.3.1) | [OFL-1.1](../licencas/fontes/tiktok-sans.txt) |
| Titan One | 400 | [@fontsource/titan-one 5.3.1](https://www.npmjs.com/package/@fontsource/titan-one/v/5.3.1) | [OFL-1.1](../licencas/fontes/titan-one.txt) |

## Fontes da galeria de Estilos

Os desenhos das [21 receitas](../scripts/distribuicao/vitrine.json) usam 14 famílias da tabela acima, a partir dos [arquivos locais](../interface/src/fontes/previa). Em `colagem`, as letras de “VOO” foram desenhadas em SVG. Os [18 pacotes Motion](../LICENCAS.md#estilos-de-motion-que-vão-junto) têm fontes e condições próprias.

| Família | Receitas que usam a fonte |
| --- | --- |
| Anton | `cartaz`, `dados-3d`, `grupo-direto`, `grupo-narrado`, `produto-jornal` |
| Archivo Black | `dados-3d`, `esquete`, `grupo-dividido`, `grupo-meme`, `produto-jornal`, `produto-motion` |
| Arimo | `grupo-direto`, `grupo-dividido`, `produto-jornal` |
| Baloo 2 | `grupo-pov` |
| Bangers | `tinta` |
| Bebas Neue | `cortes`, `gameplay` |
| JetBrains Mono | `quadro-live` |
| Montserrat | `curiosidade` |
| Oswald | `documentario`, `quadro-live` |
| Permanent Marker | `cartaz`, `produto-jornal`, `quadro-live` |
| Rubik | `sistema-tour` |
| Sora | `demo-sistema`, `grupo-narrado`, `produto-3d` |
| TikTok Sans | `grupo-meme` |
| Titan One | `dublagem` |

## Decisões de uso

- A [orientação para a web moderna do Google Chrome](https://github.com/GoogleChrome/modern-web-guidance) guiou a preferência por controles nativos. A biblioteca e as confirmações usam `dialog`, o menu do compositor usa `popover`, o campo cresce com `field-sizing` onde há suporte e a posição do menu tem uma alternativa ao posicionamento por âncora. Consultas de contêiner reorganizam o mesmo compositor entre a tela inteira e a lateral.
- A [lei de Hick](https://lawsofux.com/hicks-law/) orienta a decisão de perguntar uma coisa por vez. A [lei de Fitts](https://lawsofux.com/fittss-law/) orienta os alvos de 44 px da abertura compacta. A [lei da proximidade](https://lawsofux.com/law-of-proximity/) mantém ações junto da resposta, opções junto da pergunta e detalhes de licença junto do trecho.
- A [regra 60/30/10](https://livebook.manning.com/learn/concepts/60-30-10-rule--technique/design-for-developers) serviu como guia de hierarquia. O fundo carvão ocupa a maior área, os controles usam superfícies elevadas e o âmbar identifica ações e foco. A referência é de proporção visual aproximada, sem impor uma porcentagem exata de pixels. As cores medidas no navegador estão no [relatório de acessibilidade](ACESSIBILIDADE-ADSTUDIO.md).
- [Impeccable](https://github.com/pbakaus/impeccable) orientou o corte de enfeites sem função. [Hallmark](https://github.com/Nutlope/hallmark) orientou a diferenciação entre os dez fluxos. [Unslop](https://github.com/heydamir/unslop) serviu de referência para usar exemplos do próprio estúdio e linguagem de produção. Os três foram referências de revisão. Nenhum deles é dependência da aplicação.

## Estrutura para desenvolver

O projeto usa Vite e React com componentes em JavaScript e TypeScript. A pasta padrão do shadcn para este aplicativo é `interface/src/components/ui`. O alias `@/` aponta para `interface/src/` tanto no Vite quanto no TypeScript. A pasta concentra componentes reutilizáveis e evita que os registros do shadcn criem cópias em caminhos diferentes. As telas ficam em `interface/src/telas/estudio/`, a função `cn` em `interface/src/lib/utils.ts` e os estilos da aplicação em `interface/src/estilo/`.

O [components.json](../interface/components.json), o [tsconfig.json](../interface/tsconfig.json) e o [Vite](../interface/vite.config.js) já estão configurados. A folha [utilidades.css](../interface/src/components/ui/utilidades.css) inclui tema e utilitários do Tailwind com detecção de classes limitada aos componentes TSX. O reset global foi omitido para preservar as telas existentes.

Para instalar a partir do arquivo de versões travadas em uma cópia nova, execute na raiz.

```powershell
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm run test:interface
```

Para iniciar uma estrutura equivalente **em outro projeto Vite vazio**, a [instalação do shadcn](https://ui.shadcn.com/docs/installation/vite) e a [integração do Tailwind](https://tailwindcss.com/docs/installation/using-vite) usam os passos a seguir. Configure `@/*` para `./src/*` no TypeScript e no Vite, registre `@tailwindcss/vite` e importe o CSS do Tailwind antes do comando de inicialização. Não reinicialize a configuração existente do AdStudio.

```powershell
npm install -D typescript @types/node @types/react @types/react-dom tailwindcss @tailwindcss/vite
npm install motion lucide-react
npx shadcn@latest init
npx shadcn@latest add badge collapsible
```

| Dependência direta usada nesta entrega | Papel | Licença declarada |
| --- | --- | --- |
| [React e React DOM](https://github.com/facebook/react), [Motion](https://github.com/motiondivision/motion) e [anime.js](https://github.com/juliangarnier/anime) | Interface, transições e legendas do player | MIT |
| [Radix Collapsible e Slot](https://github.com/radix-ui/primitives), [clsx](https://github.com/lukeed/clsx), [tailwind-merge](https://github.com/dcastil/tailwind-merge) | Controles, composição e classes | MIT |
| [Class Variance Authority](https://github.com/joe-bell/cva) | Variantes do indicador de estado | Apache-2.0 |
| [Tailwind e plugin Vite](https://github.com/tailwindlabs/tailwindcss), [Vite e plugin React](https://github.com/vitejs/vite-plugin-react), [tipos React, DOM e Node](https://github.com/DefinitelyTyped/DefinitelyTyped) | Compilação e tipos | MIT |
| [TypeScript](https://github.com/microsoft/TypeScript) | Checagem estática dos novos componentes | Apache-2.0 |
| [axe-core](https://github.com/dequelabs/axe-core) e [Playwright para Python](https://github.com/microsoft/playwright-python) | Testes em perfil isolado | MPL-2.0 e Apache-2.0, respectivamente |

A atribuição MIT fica em [licencas/MIT.md](../licencas/MIT.md). O [inventário de skills](SKILLS-VIDEO.md) tem seus próprios critérios de origem e disponibilidade.
