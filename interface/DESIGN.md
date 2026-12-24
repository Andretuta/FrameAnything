# FrameAnything · identidade e interação

Uma bancada local para criar e editar vídeos. Quem cria precisa enxergar o vídeo, entender o que a IA fez e decidir o próximo ajuste. O inglês é o idioma inicial. Inclua o português do Brasil em toda nova tela, inclusive em mensagens de erro, dicas, atalhos e nomes acessíveis. Use `tr` com a mensagem em inglês e cadastre a tradução em `src/i18n/pt-BR.json`. Preserve identificadores internos, arquivos, textos do usuário e roteiros ao trocar de idioma.

## Referências do próprio projeto

- Use [Wordmark](src/telas/estudio/Wordmark.jsx) para a assinatura FrameAnything. Frame herda a cor do texto e Anything usa o mesmo laranja `#ff963e` do símbolo. O nome forma uma palavra só, nos dois idiomas.
- [Campanhas](src/telas/estudio/CampaignsHome.jsx) mostra a hierarquia da página, a ação principal e os estados das variações.
- [Vozes](src/telas/estudio/VozesStudio.jsx) orienta listas comparáveis e ações por linha.
- [Editor](src/telas/estudio/CampaignEditorPage.jsx) orienta controles de ajuste e prévia. A conversa ocupa a abertura e pode acompanhar o editor no painel à direita.
- [Tema do estúdio](src/estilo/studio-theme.css) define cores, espaços e componentes. Mantenha os valores no CSS compartilhado para que uma alteração alcance todas as telas.

## Regras visuais

| Elemento | Como usar |
| --- | --- |
| Superfícies | Fundo carvão fosco `--st-bg`, painéis `--st-surface`, controles `--st-surface-2`, destaque de interação `--st-surface-3`. Separação por bordas finas `--st-border` e `--st-border-strong`. |
| Cor | Âmbar `--st-accent` para ação principal, foco e seleção. `--st-pass`, `--st-warn` e `--st-block` comunicam estado junto com texto. Cores de marcas e de perfis identificam a origem e ficam restritas ao ícone. |
| Tipografia | Plus Jakarta Sans local na interface e Apfel Grotezk Mittel no título da conversa. Título de página com `.st-title`, texto com `--st-text` e `--st-muted`. `.st-mono` e números tabulares para versões, contagens e tempos. |
| Estrutura | Preserve a barra superior `StudioTopBar` e a área `.studio-main`. Reutilize `.st-page`, `.st-header`, `.st-actions`, `.st-tabs` e linhas compactas. Esconda detalhes técnicos até o usuário abri-los. |
| Controles | `.st-btn`, `.st-btn-primary`, `.st-input`, `.st-select` e `.st-textarea`. Use `dialog.st-dialog` para confirmar uma ação e `popover="auto"` para escolhas contextuais. Respeite foco, Escape, toque e movimento reduzido. |

Evite uma segunda barra de navegação lateral, menus de outro produto, gradientes neon, vidro roxo, selos decorativos em informações estáticas e paletas paralelas. Um ícone com ação precisa de nome acessível. O botão deve dizer o que acontece ao clicar.

## Materiais compartilhados

Todas as telas usam o [acabamento em grafite perolado](src/estilo/materiais.css). Carregue essa folha após os estilos de base. As folhas de cada tela cuidam da disposição e dos tamanhos. Em componentes com textura, use `background-color` para ajustar apenas a cor. A propriedade `background` apaga as camadas de luz e grão quando a aba carrega sob demanda. Ao adicionar um componente, reutilize o papel visual correspondente e teste o conjunto no tema do estúdio.

| Papel | Material e comportamento |
| --- | --- |
| Bancada | Fundo carvão fosco. Barra superior e painel da conversa com o mesmo grão fino e luz discreta. |
| Painel, cartão e lista | `--st-chapa`. Relevo baixo e borda fina. Atalhos leves compartilham a superfície do grupo. |
| Campo e trilho | `--st-rebaixo`. A concavidade diferencia uma área de entrada de um comando. |
| Botão e seleção | `--st-tecla` em repouso, `--st-sobre` sob o ponteiro e `--st-marcado` na seleção. Ação principal em âmbar, com `--st-confirmar`. Preserve o sinal de foco mesmo quando o item já está selecionado. |
| Menu e diálogo | `--st-flutuante`. Mesma direção de luz dos painéis, contraste maior com a superfície abaixo. |
| Alerta e erro | Preserve a cor funcional, o ícone e a explicação. Vermelho identifica um impedimento ou uma ação destrutiva. |

O grão é estático e fica atrás do conteúdo. Deixe intactos os pixels da mídia, das miniaturas e das amostras de cor, inclusive no editor dentro do chat. Em cores forçadas, mantenha contornos e seleção legíveis com as cores do sistema. Evite transformar um botão secundário isolado em uma tecla branca.

A ordem visual segue a do documento. Nas abas do inspetor, Tab chega à seleção, as setas percorrem as opções e Home e End vão às extremidades. No celular, permita que títulos e ações passem à linha seguinte. Priorize 44 px para alvos de toque e reserve o espaço do ícone ao lado do texto.

## Onde fica cada decisão

- **Configurações** reúne provedores, instruções da IA e ajustes do estúdio e da fila. Só entram controles com efeito verificável. Cada endereço antigo continua apontando para a função correspondente.
- **Provedores** mostra as contas do computador, agrupadas pelo que fazem no estúdio. Conectar e desconectar ficam na linha da conta. Alterar o programa, trocar o login e remover um perfil exigem escolhas explícitas. Uma sessão do programa pode ser compartilhada com outros aplicativos.
- **Vídeo e voz** concentra as contas de produção em Provedores. Os atalhos nas telas abrem a conta correspondente. Diferencie sessão salva de acesso verificado, amostra da conta de exemplo local e simulação de pedido real. Mostre texto, modelo e custo conhecido antes da confirmação. Veja [Integrações de mídia](../docs/INTEGRACOES-MIDIA.md).
- **Seletores** usam a lista nativa na camada superior, com textura grafite, seleção âmbar e marca de confirmação. Nomes longos preservam a seta do campo. Escape fecha primeiro a lista ativa. Em cores forçadas e em navegadores sem personalização, mantenha o controle do sistema.
- **Conversa** concentra modelo, favoritos, nível de raciocínio, velocidade e permissão. Cada escolha deve chegar ao provedor selecionado. Preserve o rascunho ao ir às contas e voltar. Exponha apenas as opções que a conta oferece.
- **Referências externas** podem orientar protocolos, estados e tratamento de erros. Traduza esses comportamentos para a bancada. Por exemplo, do T3 Code aproveitamos o login nos programas oficiais e o isolamento de contas. A organização da tela vem do fluxo de anúncios do AdStudio.

## Estilos e montagem

O vídeo é o foco da galeria. Use capas extraídas do próprio exemplo, alinhadas por formato. A barra de progresso encostada na base da imagem permite acompanhar a prévia sem cobrir a ação. O destaque âmbar indica a escolha e a ação principal. A área de vídeo tem fundo carvão e conserva a proporção do arquivo. Use raios de 10 px nos controles, 14 a 16 px nos painéis e 18 px nos diálogos. Alinhe alturas e linhas de base nas ações que aparecem juntas.

A busca, as categorias e os favoritos filtram a biblioteca. O destino da montagem fica visível ao lado da ação de abrir o editor. Uma miniatura reproduz seu exemplo ao passar o ponteiro, sempre sem som. Saída do ponteiro, ocultação da aba, rolagem para fora da tela ou troca de exemplo encerram a prévia. Teclado e toque permitem abrir o reprodutor com controles. Com movimento reduzido, só reproduzir por ação explícita.

A receita apresenta a direção, a origem e o plano de cenas. Aplicar cria uma montagem editável no criativo escolhido. Os exemplos não são arquivos do projeto. Distinguir prévia do exemplo, montagem com espaços reservados, materiais escolhidos pela pessoa e simulação de exportação. Desfazer um estilo preserva o texto do roteiro. Uma referência externa só vira botão de aplicação depois de ter receita e origem revisadas.

## Composição da bancada

- Em Campanhas, as miniaturas ocupam o primeiro plano. O resumo da campanha também filtra a grade e a tabela. Ações do lote reúne os comandos sobre vários criativos. A exclusão sempre identifica o criativo antes de pedir confirmação.
- Ao ampliar a biblioteca, preserve os identificadores, guias e exemplos existentes. Em Todos, exponha Motion original na primeira faixa e Vídeos na seção seguinte. Exiba as contagens do catálogo carregado e um caminho direto para cada coleção, mesmo quando houver poucos cartões visíveis.
- Diferencie a ação de aplicar o pacote e a cor de destaque da ação de criar uma nova montagem. O usuário deve conseguir experimentar o visual e conservar as cenas. A seleção de criativo acompanha a troca de coleção.
- No editor largo, mantenha prévia e propriedades lado a lado. A linha do tempo atravessa os dois painéis. Deixe os campos rolarem sem mover a prévia. Um mesmo trecho identifica a cena atual, permite buscar o instante inicial e aceita reordenação. Preserve as setas como alternativa ao arrasto.
- Use larguras ajustáveis na prévia e na conversa. Em telas pequenas, empilhe os painéis e ofereça as mesmas ações por toque. As ilustrações vetoriais pertencem aos esboços. Mídia escolhida pelo usuário tem prioridade.

### Referências de estrutura

O [editor do OpenCut Classic](https://github.com/OpenCut-app/opencut-classic/blob/cf5e79e919144200294fb9fed22a222592a0aeea/apps/web/src/app/editor/%5Bproject_id%5D/page.tsx) orientou a divisão redimensionável entre prévia, propriedades e linha do tempo. O [React Video Editor](https://github.com/openvideodev/react-video-editor/blob/9a8c5296da4b258f66dfb7ad73de96be62478bca/src/components/editor/editor.tsx) inspirou o espaço independente dos painéis. A separação de coleções no [Remotion Studio](https://github.com/remotion-dev/remotion/blob/8a5448d24580cd523fdfdf364f85917f7a9b8873/packages/studio/src/components/ExplorerPanel.tsx) ajudou a organizar a galeria. A navegação horizontal, a identidade visual e os controles de campanha são próprios do AdStudio.

## Conversa e biblioteca

- A abertura `#/` mostra a conversa ativa e o histórico à esquerda. A marca volta para ela. Campanhas continua em `#/campanhas`. Nas demais abas, o botão IA abre a conversa ativa com rascunho, modelo e anexos preservados durante a navegação.
- **Nova conversa** guarda a anterior e abre um pedido vazio. Agrupe as fixadas no topo e as demais pela última mensagem. A busca funciona sem acentos. O histórico é uma lista de trabalho, sem atalhos de navegação do estúdio. No celular e durante a montagem, use uma gaveta acessível pela esquerda.
- A direção escolhida combina **01 · Claquete** com **04 · Folha de contato**. A página inicial abre no pedido livre. As opções de vídeo entram na resposta quando há resultados da criação, comparação ou edição. Mostre primeiro a capa local e o texto da primeira cena. Na falta de filmagem, use o esboço do criativo ou a legenda.
- A seleção exibe código, nome e marca de confirmação e acompanha a conversa lateral. A troca entre 9:16 e 4:5 serve à comparação. Uma edição exige o código e a versão escolhidos. Desative o envio se a opção mudar ou sair da campanha, preserve o rascunho e permita desfazer a seleção.
- Em celular, use alvos de 44 px no chat. A faixa de capas aceita toque, botões, setas, Home e End. Confira títulos longos e a seleção em 320 px.
- O pedido chega à IA antes de qualquer cartão. O componente de decisão recebe as perguntas pela ferramenta `solicitar_briefing` ou uma escolha isolada por `perguntar`. Mantenha as perguntas, opções e ordem sob controle da IA. A mesma interface na página e no painel aceita escolha única, múltipla e texto livre. Voltar, pular e retomar são ações locais. Envie as respostas em conjunto.
- Mostre os efeitos públicos das ações, avisos e falhas. Uma confirmação de exclusão exige um botão próprio.
- O botão Skills abre a biblioteca sob demanda. A licença e o trecho devem ser conferidos antes da inserção. Os scripts ficam disponíveis para leitura. As coleções Motion original e Vídeos mantêm suas contagens e ações independentes.
- Combine a busca em português com categoria e permissão. Na ficha do [Cinetic](../docs/CINETIC.md), diferencie efeitos reproduzíveis de orientações para a montagem. O exemplo só se move por ação da pessoa. **Preparar pedido** preserva o rascunho e espera o envio.
- O ensaio no chat e no editor usa a mesma montagem, a mesma taxa de quadros e a mesma frase de cada cena. Mostre a legenda só durante o intervalo de leitura. Mantenha os tempos e alertas acessíveis sem dar play.
- Fontes e critérios de seleção estão no [inventário da interface](../docs/FONTES-INTERFACE.md). As [dez propostas](../docs/DIRECOES-ADSTUDIO.md) ficam separadas da navegação da aplicação.

## Edição na conversa

- O campo de mensagem usa o grafite compartilhado. Só nele a luz acompanha o cursor. Com movimento reduzido, conserve a textura estática, o contraste e os sinais de foco.
- Preserve o espaço da prévia. No chat ampliado, a montagem fica ao lado da conversa. Em telas estreitas e na lateral, as duas vistas alternam sem perder a posição, a seleção ou o texto.
- A aprovação pertence à pessoa. Propostas feitas na montagem ficam em um rascunho até Aplicar ou Aprovar. Mostre diferenças de duração, formato e estilo no próprio fluxo. Compare as versões usando um relógio comum.
- Ofereça alternativas por teclado e toque a gestos de arrastar, apontar e passar o mouse. O comando Ctrl + K abre a busca de vídeos e ferramentas. O menu de anexos fica junto ao botão de abertura.
- O [guia de edição no chat](../docs/EDICAO-NO-CHAT.md) descreve atalhos, privacidade dos arquivos, estimativas visuais e limites da prévia.

## Conferência antes de entregar

1. Compare com Campanhas e Vozes no mesmo tamanho de janela. Verifique também o celular, o zoom, os textos longos e o teclado. Nenhuma função deve depender apenas da cor ou de passar o mouse.
2. Para cada controle, confira o resultado e, quando aplicável, sua persistência depois de recarregar. Teste lista vazia, carregamento, erro e nova tentativa. Sinalize simulações e programas ausentes.
3. Nas contas, teste conectar, cancelar, trocar e desconectar com perfis de exemplo. Confirme que um perfil desligado sai do seletor e que uma escolha explícita não usa outra assinatura.
4. Mantenha nomes neutros nos arquivos e classes `.st-*` e use `/api/studio/*` no navegador para evitar bloqueadores. O Higgsfield usa autorização pela conta. A chave da ElevenLabs entra apenas no campo oculto de conexão. Nunca preencha esse campo com uma chave salva nem inclua segredos na conversa ou no armazenamento do navegador. Execute `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` e `npm run test:interface` na raiz.
