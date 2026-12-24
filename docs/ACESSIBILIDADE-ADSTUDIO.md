# Acessibilidade e testes da bancada

Em 17/12/2026, a verificação das [contas de vídeo e voz](INTEGRACOES-MIDIA.md) acrescentou testes de abertura e fechamento dos menus de modo e conta, foco no gerenciamento, cancelamento de cotações e revisão da narração. O teste usa perfis descartáveis em 320, 390 e 1.440 px. Em navegadores compatíveis, verifica se as opções ficam dentro da janela e se Escape mantém o painel anterior aberto.

Revisão técnica de 16/12/2026 em Chrome 159.0.8154.58 no Windows, com perfil novo, campanha e contas de exemplo. Os critérios cobertos pela automação são das [WCAG 2.1, níveis A e AA](https://www.w3.org/TR/WCAG21/). A revisão combina teclado, inspeção das capturas, medidas no navegador e axe-core 4.14.1. Uma varredura sem erros automáticos não certifica conformidade integral.

## Revisão do acabamento em todas as telas

Rodada de 16/12/2026, com dados de exemplo isolados. A mesma conversa, campanhas, editor, estilos, vozes, Oráculo, regras, Higgsfield e as três páginas de configuração foram verificados em 320, 390, 640, 768, 1.024, 1.280, 1.366 e 1.600 px. São **88 combinações de tela e largura**. A janela de 640 × 400 verifica a reorganização do conteúdo em pouco espaço. As outras tinham 840 px de altura.

- O teste no Chrome terminou sem violações automáticas do axe nem estouro horizontal das páginas verificadas. O comando do Oráculo que escapava por 9 px na largura de 320 px agora pode mudar de linha.
- O inspetor apresenta as abas na mesma ordem para o olhar e o teclado. O teste cobre foco, setas, Home, End e associação com o painel. A escolha do modelo e o rodapé da montagem também seguem a ordem do documento.
- A conferência do estilo efetivo detectou que folhas carregadas sob demanda apagavam a textura de cartões do Oráculo. Agora a seleção, os botões de cor, a linha do tempo, os resultados para copiar e as notas de versão seguem o mesmo material. As amostras dentro dos botões de cor continuam fiéis à escolha.
- A análise complementar amostrou **3.431 trechos visíveis**. Na janela de teste, o texto ficou transparente durante uma segunda captura do fundo. Para cada trecho, a medida comparou a cor do texto, incluindo a opacidade, com até 15 pontos do fundo. O menor contraste estimado foi **5,02∶1**. Foram usados os limites de 4,5∶1 para texto comum e de 3∶1 para texto grande.
- A amostra exclui imagens e cenas de vídeo, controles desativados, SVG, trilhos de mídia e elementos sem texto mensurável. Não inclui uma avaliação com leitor de tela nem uma medição do zoom nativo. Gradientes e texturas exigem também inspeção visual.

A suíte permanente em [qa-interface.py](../scripts/qa-interface.py), executada por `npm run test:interface`, confere materiais, preservação das áreas de mídia, foco, atalhos e largura, além dos fluxos de conversa e edição. A medição dos pixels e a matriz de oito larguras foram verificações adicionais desta rodada. Os resultados a seguir pertencem à revisão anterior e têm sobreposição de cenários.

## Resultado da revisão anterior

| Verificação automática com axe | Estados verificados | Violações relatadas após as correções |
| --- | ---: | ---: |
| 11 telas em 1.280 e 390 px | 22 | 0 |
| 11 telas em 844 × 390, 1.024 × 768 e 375 × 812, com o sistema em modo claro | 33 | 0 |
| Teclado no painel, seletor, pergunta e menu de contexto em cinco larguras | 20 | 0 |
| Conversa, mensagens e ações | 10 | 0 |
| Configurações e perfis de teste | 6 | 0 |
| Biblioteca, instruções e scripts em três larguras | 9 | 0 |
| Cinco filtros de disponibilidade em três larguras | 15 | 0 |
| **Total de execuções, incluindo repetição entre larguras** | **115** | **0** |

Após a correção das paletas e das regiões de texto, as análises inconclusivas ficaram restritas a contraste. Imagens, fundos compostos, transparência e vídeo exigem revisão visual. O estúdio mantém a identidade escura quando o sistema está no modo claro.

A varredura de navegação cobriu 11 endereços principais em 320, 390, 640, 1.280 e 1.600 px e oito atalhos. Foram 63 verificações de rota, sem erros de JavaScript ou estouro horizontal detectado no conjunto. O tamanho de 640 × 400 simula a área lógica restante ao ampliar 1.280 × 800 em 200%. É um teste de reorganização de conteúdo, sem medição do zoom real do navegador. No editor, 65 combinações de largura, aba e criativo foram conferidas. Esses números se sobrepõem aos testes acima.

## Achados e correções

| Princípio | Risco encontrado | Critério | Impacto e resultado |
| --- | --- | --- | --- |
| Perceptível | Capas sobre o título no celular estreito | 1.4.10 | Alto. A faixa agora reserva sua altura natural. A suíte verifica a distância entre capas e título. |
| Perceptível | Estado indicado só pelo ícone ou pela cor é ambíguo | 1.4.1 | Médio. A trilha expõe o estado por texto e os botões de resposta expõem a seleção. |
| Operável | Histórico curto com rolagem sem foco a 320 px | 2.1.1 | Alto. A região de histórico ganhou foco próprio. Teclado conferido novamente em cinco larguras. |
| Operável | Ações pequenas no cabeçalho, campo e perguntas | 2.5.5, referência adicional de nível AAA | Médio. Os alvos interativos visíveis e habilitados na abertura compacta e na primeira pergunta foram medidos com pelo menos 44 × 44 px. [Critério de tamanho de alvo](https://www.w3.org/WAI/WCAG21/Understanding/target-size.html). |
| Compreensível | Interromper as perguntas podia deixar a pessoa sem referência | 2.4.3 e 3.3.2 | Médio. Cada etapa leva foco ao título. Esc devolve o foco ao campo. Voltar mantém as escolhas e o texto do pedido. |
| Robusto | O nome da paleta em um elemento genérico e o rótulo dos textos de consulta podiam ser ignorados | 4.1.2 | Médio. As 18 paletas expõem nome e cores como imagem. Os textos longos da biblioteca são regiões nomeadas e focáveis. |

## Contraste medido na conversa

Valores calculados usando as cores renderizadas e a luminância relativa. O limite de referência para texto normal é [4,5 para 1](https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum.html). O ícone foi comparado a 3 para 1.

| Elemento | Frente | Fundo | Relação | Resultado |
| --- | --- | --- | ---: | --- |
| Título | `#f2f3f5` | `#101113` | 17,02 | Passou |
| Ajuda | `#b0b4bc` | `#101113` | 9,09 | Passou |
| Texto do pedido | `#f2f3f5` | `#18191c` | 15,83 | Passou |
| Exemplo dentro do campo | `#b0b4bc` | `#18191c` | 8,45 | Passou |
| Ícone de ação | `#ff933a` | `#101113` | 8,53 | Passou |
| Enviar | `#140b05` | `#ff933a` | 8,79 | Passou |
| Pergunta | `#f2f3f5` | `#212327` | 14,17 | Passou |
| Opção de resposta em estado de interação | `#f2f3f5` | `#2c2e33` | 12,24 | Passou |
| Confirmar | `#140b05` | `#ff933a` | 8,79 | Passou |

## Teclado e semântica

| Elemento | Fluxo testado | Semântica que o navegador disponibiliza |
| --- | --- | --- |
| Campo principal | Enter envia, Shift + Enter quebra linha e @ oferece sugestões | Campo de texto com nome “Mensagem para a IA”. |
| Pergunta | Espaço seleciona, Enter avança ou confirma no campo livre, Voltar revisa, Esc fecha | Título focável, grupo de respostas nomeado e escolha com `aria-pressed`. |
| Seletor | Busca com setas, Enter seleciona, Esc fecha sem fechar também o painel | Caixa de combinação e grade de modelos com contas. |
| Histórico | Tab alcança a área rolável. Uma mensagem pode ser citada no campo | Região `log` com nome, atualizações educadas e etapas expansíveis. |
| Galeria | Foco e ativação abrem o player com controles. Movimento reduzido impede reprodução por passagem do mouse | Botões com nome da receita e paletas nomeadas. |
| Biblioteca | Abrir, buscar, ler instruções e scripts, voltar e fechar com Esc | Diálogo nativo, busca nomeada e duas regiões de leitura alternativas. |

A interpretação da árvore de acessibilidade por NVDA ou VoiceOver ainda demanda avaliação humana. Não houve ensaio com usuários, voz real, conta real, ditado de microfone ou exportação pesada. As respostas simuladas exercitaram o fluxo do estúdio até as ferramentas locais, com dados de exemplo.

## Continuidade da navegação

O teste permanente simula uma aba que demora para baixar. A pessoa ainda pode escrever, escolher outra aba e voltar pelo histórico. A abertura atrasada de Estilos não pode substituir a escolha mais recente. Em 390 e 1.280 px, a preferência por menos movimento impediu as transições de tela. Também foram testados quatro casos de falha com preservação do rascunho na mesma janela. São eles a indisponibilidade do módulo da biblioteca, o chat desativado pela rede, as contas desconectadas e o envio recusado pelo servidor.

Em um servidor isolado, a versão de referência `0bea032` e a revisão com [transições do React](https://react.dev/reference/react/useTransition) usaram o mesmo acervo e perfis de exemplo. Para as abas, um observador mediu do clique até a inserção do primeiro controle de cada tela. Para a biblioteca, a contagem terminou dois quadros depois de a primeira opção entrar na lista. Os valores abaixo são medianas locais arredondadas e não incluem o tempo de resposta de uma IA.

| Tarefa | Largura | Repetições por versão | Referência | Com a revisão |
| --- | ---: | ---: | ---: | ---: |
| Campanhas | 1.366 px | 3 | 335 ms | 83 ms |
| Editor | 1.366 px | 3 | 325 ms | 50 ms |
| Estilos | 1.366 px | 3 | 336 ms | 64 ms |
| Vozes | 1.366 px | 3 | 326 ms | 42 ms |
| Oráculo | 1.366 px | 3 | 319 ms | 34 ms |
| Configurações | 1.366 px | 3 | 311 ms | 18 ms |
| Abrir a biblioteca | 1.366 px | 5 | 347 ms | 69 ms |
| Abrir a biblioteca | 390 px | 5 | 354 ms | 64 ms |

Cada repetição começou em um perfil novo. A conexão com o servidor foi local em todos os casos. Em 1.366 px, as cinco medições da biblioteca revisada variaram de 65 a 193 ms. O armazenamento, a máquina e o tamanho da janela podem alterar os tempos.

A resposta digitada fica separada das opções sugeridas. Por exemplo, escrever “Ensinar algo novo” mantém todas as palavras mesmo quando “Ensinar algo” é uma das opções. Avançar e voltar também preserva essa resposta. Outro teste pede à IA de exemplo que abra o editor e faça uma pergunta. A decisão deve continuar acessível mesmo quando a preferência salva é manter o chat lateral fechado.

## Conferência da versão local em 16/12/2026

Os 250 testes de servidor passaram, sem itens pulados. A checagem de sintaxe, o TypeScript, a compilação, o teste da interface no Chrome e o teste de proteção do gerador de telas também passaram. O ensaio adicional de Estilos aplicou as 39 receitas e conferiu 234 cenas em uma campanha de exemplo.

O teste da biblioteca verifica se o aviso de ocultação de caminhos e credenciais acompanha o texto aberto, inclusive na volta de um script para as instruções. A recuperação da primeira importação com falha, a atualização interrompida e a proteção de fontes próprias ausentes têm testes de regressão.

Na versão instalada, o HTML inicial é sempre consultado. Os arquivos nomeados por conteúdo podem ser reutilizados pelo navegador. O teste usa o mesmo código de distribuição de arquivos que o estúdio. A conferência na porta local encontrou todos os 54 recursos com o tamanho da versão compilada, as 39 prévias vinculadas e as 93 fichas de procedência sem texto nem script. O arquivo da campanha manteve o mesmo hash após a atualização.

## Conversa com opções de vídeo · 01 + 04

Na rodada complementar de 16/12/2026, o Chrome exibiu a conversa em tela inteira e no painel do editor com exemplos locais. O teste permanente de interface voltou a percorrer as 11 telas em 1.280 e 390 px. A comparação por teclado passou em 320 e 390 px. A verificação incluiu também estes percursos.

- Duas proporções da prévia, marcação, foco no pedido, ida e volta ao editor e ajuste exclusivo da opção escolhida. A resposta editada ficou visível ao retornar do editor.
- Restauração da abertura original ao desfazer, recarga da página e bloqueio de envio em caso de alteração concorrente ou remoção. O rascunho permaneceu disponível.
- Em verificações adicionais, cinco opções em dez larguras de 320 a 1.920 px, títulos longos em quatro larguras e uma resposta cujas opções foram todas removidas. A rolagem horizontal fica restrita à faixa de opções.
- Duas capas da primeira cena em um perfil local e o tratamento para mídia indisponível em outro. A mensagem permaneceu legível nos dois perfis.

Essas inspeções complementam a tabela da rodada inicial. Foram usados perfis e respostas de teste. Os resultados não medem a qualidade nem a velocidade dos serviços de IA.

## Repetir no projeto

Na raiz, execute `npm run test:interface` com Node, as dependências instaladas, Python, o pacote Playwright para Python e Chrome disponíveis. A variável `PYTHON` permite selecionar o executável. O teste usa o Chrome instalado por padrão. Para uma instalação de Chromium compatível com Playwright, defina `ESTUDIO_CHROME=chromium`.

O [servidor de teste](../scripts/qa-interface.mjs) monta uma pasta temporária, usa uma porta local livre e provedores simulados. O [roteiro de navegador](../scripts/qa-interface.py) bloqueia acessos externos, confere o carregamento das 16 famílias tipográficas das prévias, verifica as 11 telas em duas larguras e exercita fluxos adicionais de teclado, conversa e galeria. A varredura ampliada acima também utilizou roteiros de inspeção específicos da entrega.

**Próxima validação humana.** Primeiro, ouvir no leitor de tela se uma resposta em fluxo é anunciada de maneira confortável. Depois, validar legenda sobre filmagens claras e escuras e conferir os controles com teclado virtual de um celular físico.
