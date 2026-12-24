# Viabilidade dos motores de vídeo do AdStudio

**Parecer de 16/12/2026 · Windows x64 · código local baseado em `be8fcda` com edição no chat.** [Decisão de arquitetura](ARQUITETURA-ADSTUDIO.md) · [Desenho aprovado](superpowers/specs/2026-12-16-motores-embutidos-design.md) · [Plano de 24 tarefas](superpowers/plans/2026-12-16-motores-embutidos.md)

## Veredito

**Atualização de 21/12/2026.** O piloto do FrameAnything já permite à IA [escolher motores verificados e produzir cenas 3D](MOTORES-OPCIONAIS.md). O editor oferece ajustes de câmera. A exportação aceita troca manual por cena 2D. O RAEA cuida do 3D e o Cinetic da montagem final. Foram verificados no Windows os três motores em um vídeo e dois pedidos com o conector Claude. Abaixo permanece o estudo original.

**Atualização de 18/12/2026.** O [Cinetic Studio v3](CINETIC.md) já grava no PC com RTX 3060. Foram exercitados o fluxo pela interface, a gravação de mídia local, o cancelamento, a retomada do envio e saídas 9:16, 4:5 e 16:9. A conclusão original sobre HyperFrames, Remotion e RAEA abaixo fica preservada como referência. A proteção automática de telefones ainda impede a exportação de mídia de grupos.

**Atualização de 17/12/2026.** A análise abaixo retrata a simulação original. A aba do Higgsfield agora também tem um fluxo de conta real. As [integrações de vídeo e voz](INTEGRACOES-MIDIA.md) são independentes do motor de exportação da campanha.

**Viável para desenvolvimento local em fases.** Começar por uma montagem curta sem grupo, com um arquivo de entrada real, título, som e os dois destinos. Só passar à automação do lote depois de comprovar recuperação, publicação e privacidade. Distribuir um instalador publicamente é outra decisão, condicionada às licenças. Nenhum dos três motores foi instalado ou usado para renderizar nesta revisão.

| Parte | Avaliação | Condição para liberar |
| --- | --- | --- |
| HyperFrames | Primeiro candidato. A montagem existente já descreve texto, cenas e tempos. | Mesma cena no editor e no arquivo, captura e codificador acelerados comprovados. |
| Grupo de WhatsApp | Maior risco da primeira entrega. | Conferir a máscara durante rolagens, cortes e quadros breves. Reter o arquivo se a verificação falhar. |
| RAEA | Adequado como processo separado para fichas fechadas. | Demonstrar o caminho do desenho em GPU ao MP4 sem codificação pesada no processador. |
| Remotion | Viável como complemento opcional em modelos próprios, sob os termos aplicáveis. | Instalação reversível, pacote com versões compatíveis e NVENC confirmado nesta máquina. |
| Instalação pública | Pendente. | Ambiente limpo, funcionamento sem diretórios do desenvolvedor e exigências de distribuição verificadas por componente. |

## O que foi verificado

- No computador, Node **25.4.0**, FFmpeg **8.0.1**, NVIDIA GeForce **RTX 3060 com 12.288 MiB** e driver **617.14**. Na coleta, o volume F tinha **11,8 GiB livres**. A placa foi identificada por `nvidia-smi`. Nenhum tempo de render, taxa de leitura de texto ou qualidade visual de motor foi medido. A lista de codificadores do FFmpeg também não comprova que funcionem.
- No projeto, [API de simulação](../server/api.js) e [estado](../server/adsStore.js) continuam marcando renderização, OCR, clipes e Higgsfield como simulações. A API constrói nomes de saída. [Salvar a edição](../server/revisaoVideo.js) pode apagar `outputs`. O editor suporta `16:9`, `9:16` e `4:5`, mas só os dois verticais entram nesta primeira entrega. Pacote de estilo e skill disponível não equivalem ao motor instalado.
- O aplicativo não declara os três motores em [package.json](../package.json). A consulta de metadados encontrou [hyperframes 0.10.46](https://registry.npmjs.org/hyperframes/0.10.46) e [player 0.10.46](https://registry.npmjs.org/@hyperframes%2fplayer/0.10.46). A [CLI](https://github.com/heygen-com/hyperframes/blob/main/packages/cli/package.json) requer Node **22.19.0 ou superior** nessa versão. “22 ou superior” é insuficiente para um instalador reproduzível. Fixar uma versão suportada testada com a interface e os três adaptadores.
- Um intermediário RGBA sem compressão custa `largura × altura × 4 × fps × segundos` bytes. Em 30 s a 30 quadros/s, são **6,95 GiB** em 9:16 e **4,89 GiB** em 4:5, total **11,84 GiB** se coexistirem. É um limite de planejamento para esse formato bruto, não uma medição de arquivos PNG ou MP4. Processar cada proporção separadamente, alimentar o codificador em fluxo quando possível, prever picos temporários e reavaliar o espaço antes e durante a execução. A saída anterior deve continuar íntegra quando faltar espaço.

### Ensaios reproduzidos sem usar a campanha do dono

Os experimentos usaram objetos novos em memória e quatro quadros sintéticos de 32 × 16 pixels entregues por canal binário. Não houve envio de mídia, acesso a contas ou gravação de vídeo.

| Caso | Resultado observado | Consequência |
| --- | --- | --- |
| Comparar `versaoDoVideo(v)` e `versaoDoVideo(ads.enrichVariation(v))` | Diferentes. A versão pública acrescentou `qa` e `metaCopy`. | A tarefa 8 deve congelar o documento bruto antes de calcular indicadores. |
| Acrescentar `gravacao` ao bruto ou inverter a ordem das propriedades | A revisão mudou nos dois casos. Alterar apenas `renderProgress` ou `outputs` preservou a revisão. | Tornar a seleção de campos explícita e a serialização determinística. |
| Editar o texto de uma variação pronta com saída de exemplo | `updateVariation` retirou a saída. | Separar entrega e rascunho em todos os caminhos de escrita. |
| Exportar e reimportar o estado de um item em andamento | Voltou a rascunho sem a saída anterior. | Na inicialização, recuperar o diário de trabalhos separadamente de desfazer alterações no chat. |
| `spawnSync("npm.cmd", ["--version"], {shell:false})` neste Windows | Erro `EINVAL`. | Chamar o executável de Node com o caminho validado de `npm-cli.js` e argumentos separados. Aplicar o mesmo princípio a outros atalhos de pacote. [Processos do Node no Windows](https://nodejs.org/api/child_process.html#spawning-bat-and-cmd-files-on-windows). |
| `drawbox=x=2+4*t:y=1:w=2:h=2:c=white:t=1`, 4 quadros/s | A primeira coluna clara foi **6, 6, 6, 6**. Com caixa fixa habilitada por índice de quadro, foi **2, 3, 4, 5**. | Em [drawbox](https://ffmpeg.org/ffmpeg-filters.html#drawbox), `t` representa a espessura. O tempo de `enable` não transforma `x` e `y` em uma animação. |

Para repetir o ensaio de revisão, instanciar `criarAdsStore()`, selecionar a primeira entrada de `variations` e usar [versaoDoVideo](../server/quadrosConversa.js). Para a máscara, comparar os bytes da segunda linha de cada quadro cinza. No controle, ativar uma caixa de posição `2 + i` só em `enable='eq(n,i)'`, substituindo `i` pelo número inteiro antes de chamar o filtro. Isso prova a diferença entre posição e tempo. Na aplicação, usar uma camada de máscaras sincronizada ou comandos por quadro com desempenho medido. Evitar milhares de filtros individuais.

## Condições por motor

### HyperFrames e preparação da montagem

O [player oficial](https://hyperframes.heygen.com/packages/player) permite reproduzir e buscar um instante. O [código de renderização](https://github.com/heygen-com/hyperframes/blob/main/packages/cli/src/commands/render.ts) distingue a aceleração do navegador de `--gpu` para a codificação. Há caminhos de retorno a software. Exigir confirmação do renderizador real e do codificador usado em cada execução. Não pressupor que uma opção de linha de comando garanta aceleração. Medir o custo de composição de HTML e decodificação de mídia separadamente.

A composição precisa suportar busca fora de ordem e reinício. O tempo vem do número do quadro, inclusive na Web Animations API. Testar um salto para o fim, depois para o início. Aguardar fontes locais carregadas e vídeo decodificado. Se o reprodutor não puder representar uma cena fielmente, mostrar “Prévia simplificada”. As seis artes procedurais registradas em [montagem.js](../interface/src/studio/montagem.js) podem ser cenas válidas. Distinguir desenho intencional de arquivo ausente e de ilustração provisória.

O instalador confere origem, versão, hash e árvore de dependências. Fixar navegador, binários auxiliares e diretórios locais, testar em rede desabilitada após a instalação, conferir que não houve gravação em diretórios globais e desativar telemetria por processo. Não aceitar o sucesso do instalador quando o primeiro uso ainda precisa baixar um navegador.

### Telefones e OCR

No [DirectML do ONNX Runtime](https://onnxruntime.ai/docs/execution-providers/DirectML-ExecutionProvider.html), desativar otimização de padrão de memória e usar execução sequencial. Conferir que [o pacote para Node](https://onnxruntime.ai/docs/get-started/with-javascript/node.html) e os dois modelos escolhidos realmente usam a placa neste ambiente. Testar a detecção das regiões e o reconhecimento do texto separadamente. Registrar a origem, o menor conjunto de operadores suportados e a licença dos pesos e do dicionário exatos.

A proposta detecta a cada 250 ms e confere a cada 125 ms. Em um segundo a 30 quadros/s isso representa apenas 4 e 8 observações. Um telefone visível só por dois quadros pode passar entre ambas. O mesmo reconhecedor também tende a repetir erros. A etapa exige rastreamento entre observações, análise reforçada de trechos incertos e verificação quadro a quadro nas amostras anotadas. O teste inclui telefone junto à borda, cabeçalho, dígitos parciais, tema claro e escuro, rolagem rápida, corte, rotação, compressão, preço e cupom. Medir falsos positivos em preços além de vazamentos. Sem evidência de cobertura, bloquear a gravação de grupo.

### RAEA e Remotion

A [CLI do RAEA](https://raea.io/docs/reference/cli/render/) aceita uma sequência de quadros e permite consultar quadros específicos. A documentação associa MP4 no Windows ao OpenH264. Testar primeiro uma ficha mínima e a saída de imagens para o codificador da placa. Incluir a faixa de áudio uma vez, preservar a cadência e descontar o espaço das mídias e da entrega anterior. Se esse caminho for lento demais ou não couber, manter a ficha indisponível com motivo até haver uma alternativa acelerada. Um vídeo enviado de fora continua possível como mídia da montagem.

A [documentação de aceleração do Remotion](https://www.remotion.dev/docs/hardware-acceleration) registra NVENC no Windows a partir da 4.0.484. Na placa compatível, usar `hardwareAcceleration: "required"`, validar o navegador separadamente e fixar as dependências da mesma versão. `"if-possible"` permite codificação por software. Uma falha de um adaptador não liga o modo PC fraco. Em qualquer motor, somente o instalador pode habilitar o modo limitado a dois núcleos quando a placa não atende aos requisitos.

## Integração com as 24 tarefas

A ordem conserva as cinco fases aprovadas. Antes da primeira implementação ampla, antecipar as verificações de maior risco da tarefa 24. O ensaio curto não substitui os testes finais.

| Fase e tarefas | Alteração necessária no plano | Evidência de aceite |
| --- | --- | --- |
| Base · 1–2 | Interoperar com a trava por diretório, validar dono, relógio, renovação e cancelamento. Executar binários diretamente em Windows e limitar ambiente herdado. | Concorrência com o protocolo do PANDORA, caminho com espaço e acento, cancelamento sem processo órfão e ausência de uso pesado simultâneo. |
| Base · 3–4 | Testar dois destinos e criar contrato de revisão e manifesto antes da fila. Migrar `outputs` antigos sem promover simulações. | Edição, retorno de erro de disco e desfazer preservam a última entrega. Silêncio intencional e abertura escura têm casos próprios. MP4 inválido nunca fica pronto. |
| Base · 5 | Confirmar identidade e conteúdo de cada mídia. Exigir limite total além dos 4 GiB por arquivo propostos. | HEVC 10 bits, orientação, taxa variável, reconexão, duas abas, arquivo parcial e espaço insuficiente. Sem cópia completa no corpo JSON. |
| Base · 6–7 | Compartilhar composição e relógio com a mesa do chat. Usar arquivos locais fixados e detecção de desempenho real da placa. | Prévia e MP4 conferem em texto, enquadramento e som. Funcionam após reinício sem rede externa. |
| Base · 8–9 | Separar comando e SSE. Registrar estado próprio e chave idempotente. Publicar o conjunto atomicamente. | Botão e IA concorrentes produzem uma entrega. Outro formato ou revisão não é confundido com duplicata. Falha no segundo arquivo conserva a entrega anterior. |
| Base · 10–11 | Incluir monitor do chat, comparação e prévia rápida. Usar os mesmos controles da bancada e o mesmo estado de fila. | Troca de aba, reconexão e painel fechado preservam trabalho. Rascunho privado e proposta não aplicada ficam fora do lote. |
| Grupo · 12–13 | Confirmar DirectML, rastrear em coordenadas e tempos normalizados e substituir a interpolação inválida. | Demonstrar a máscara em movimento e registrar taxa de leitura, falsos positivos e falhas de cobertura. |
| Grupo · 14–15 | Invalidar cache com mudanças de detector, mídia ou transformação. Tornar a liberação dependente de verificação real. | Grupo, tela dupla e ficha protegidos nos dois destinos. Proibir vazamento também por diagnóstico, miniatura e prévia de erro. |
| RAEA · 16–17 | Validar união de montagem e ficha e introduzir o modelo mínimo de teste antes de testar o adaptador. | Reabrir, editar e desfazer uma ficha em chat e editor. Demonstrar sequência na GPU, áudio e origem isolados. |
| RAEA · 18–19 | Acrescentar as opções 3D às duas receitas. Não converter silenciosamente trabalhos antigos. | As 39 receitas anteriores continuam acessíveis. Quadros de versões antigas não reaparecem após edição rápida. |
| Remotion · 20–21 | Manter aceite de termos e versões fixas fora da instalação obrigatória. Registrar modelos por ID. | Testar sem complemento, instalação interrompida, recuperação, aceite atualizado, duas fichas e ausência do modelo de teste no catálogo. |
| Instalação · 22–23 | Conferir espaço e compatibilidade primeiro. Tornar diagnóstico útil sem caminhos, argumentos brutos ou mídias. | Windows limpo, sem pastas de desenvolvimento, verificação offline, atualização interrompida reversível e lista de licenças por versão. |
| Entrega · 24 | Repetir a matriz completa na RTX 3060, com o mecanismo real de fila e trava. | MP4 decodificados, privacidade conferida, tempos por etapa, uso de placa, memória, disco e teste de falha. Teste pulado é pendência. |

## Uso neste PC e distribuição

Esta é uma análise técnica das condições publicadas. Antes da primeira distribuição, confirmar o enquadramento comercial, os termos vigentes e a licença do artefato exato que será entregue.

| Componente | Implicação para a entrega |
| --- | --- |
| [PANDORA Gratuito](../LICENSE.md) | A licença local permite modificar e criar vídeos, inclusive monetizados. Para compartilhar o programa, prevê distribuição gratuita, manutenção da licença e crédito e um vídeo prévio explicando a origem e mencionando o canal do autor conforme o item 2. Proíbe redistribuição paga mesmo em partes modificadas. |
| [HyperFrames](https://github.com/heygen-com/hyperframes/blob/main/LICENSE) | Apache 2.0 no repositório consultado. Incluir os avisos pertinentes e auditar pacotes auxiliares, navegador, fontes e áudio separadamente. |
| [RAEA](https://github.com/shinyobjectz/raea/blob/main/LICENSE) | FSL 1.1 com mudança futura para Apache 2.0 por versão. Permite uso interno e restringe usos comerciais concorrentes durante o período aplicável. Conservar os termos e revisar a distribuição do binário. |
| [Remotion](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md) e [termos](https://www.remotion.dev/terms) | Uso gratuito para pessoas físicas e categorias elegíveis, incluindo organizações com fins lucrativos de até três funcionários segundo a licença consultada. Fora dos critérios, verificar a licença empresarial. Um botão de aceite não substitui licença necessária. |
| [FFmpeg](https://ffmpeg.org/legal.html) e [dependências já declaradas](../LICENCAS.md) | O plano escolhe uma compilação GPL. Conferir os sinalizadores reais, licença, fontes correspondentes e avisos dessa distribuição. Registrar também os pesos do OCR, dicionário, sons e demais artefatos. |

**Não divulgar o conjunto inteiro como software livre de distribuição irrestrita.** A [definição da Open Source Initiative](https://opensource.org/osd) inclui livre redistribuição. Separar o manifesto de dependências, a licença do código próprio e os componentes com condições especiais. Baixar um binário sob demanda pode reduzir o tamanho, mas não elimina suas condições de uso. Nenhuma publicação faz parte deste parecer.

## Primeiro teste real recomendado

Um projeto de teste de cinco segundos, com um clipe próprio, uma legenda acentuada, um desenho válido e áudio controlado. Rodar o mesmo pedido pelo chat e pelo botão, recarregar a aba durante o envio, editar a legenda durante a gravação e provocar uma falha no segundo formato. Conferir a versão anterior e repetir sem falha. O piloto termina quando há uma única entrega verificada dos dois formatos, com tempos, uso de placa, pico de disco e hashes, sem dependência de conta externa. Em seguida, validar a proteção automática em um conjunto sintético de telefones antes de experimentar material de grupo autorizado.

Sem medir essas etapas, não há fundamento para prometer uma taxa de vídeos por hora, um tamanho definitivo do instalador ou ganho de uma reescrita em Rust.
