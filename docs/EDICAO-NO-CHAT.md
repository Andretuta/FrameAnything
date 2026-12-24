# Editar um vídeo na conversa

A conversa inicial e o painel de IA usam o mesmo rascunho. Em telas estreitas, alterne entre conversa e montagem. No computador, amplie a conversa para trabalhar com a prévia e as mensagens lado a lado.

## Conversas e histórico

Na abertura, use **Nova conversa** para começar outro assunto. A conversa anterior continua na lista à esquerda. Pesquise pelo título ou abra **…** ao lado de uma conversa para renomear ou fixar. No celular e com uma montagem aberta, use **Abrir histórico de conversas** no canto esquerdo. Escape fecha a lista.

As conversas compartilham a campanha. Cada uma guarda suas mensagens, perguntas, propostas e sessão da IA. Ao retomar outra conversa, o FrameAnything atualiza os quadros de vídeo a partir da campanha atual. Espere a resposta acabar ou pare a IA antes de trocar. O botão de desfazer da última resposta vale para a conversa em andamento.

O texto e os anexos ainda não enviados acompanham a conversa enquanto a página fica aberta. As mensagens enviadas ficam neste PC e voltam ao reiniciar o FrameAnything. O histórico abre as 200 mais recentes. Use **Ver mensagens anteriores** no topo para ler as demais. Abrir esse trecho não envia as mensagens antigas à IA.

Ao atualizar, a conversa que já estava salva aparece na lista. A atualização preserva o que ainda existe no disco. Para fazer uma cópia de segurança, mantenha o arquivo `dados/estudio.json` e a pasta `dados/conversas` juntos.

## Do pedido à prévia no piloto local

Quem dirige a cena é o modelo escolhido no chat. Ele consulta as técnicas disponíveis, propõe uma sequência, desenha em 2D e escolhe os movimentos e as legendas. O FrameAnything valida as decisões e mantém o rascunho na conversa. O Cinetic calcula cada quadro usando a mesma montagem da prévia.

### Experimente

1. No piloto, conecte um provedor com ferramentas em **Configurações → Provedores**. Escolha o modelo na conversa. Volte ao campo de mensagem, no modo **Criar** (*Create*), sem uma edição ou opção selecionada. Ative **Um pedido** (*One prompt*).
2. Deixe a IA pesquisar por conta própria ou escolha até três fichas em **Skills de vídeo → Anexar à conversa**. A seleção manual restringe a consulta a essas fichas. Para pular a biblioteca, desligue **Deixar a IA escolher skills**. O botão junto ao campo de mensagem reativa a pesquisa.
3. Envie um pedido completo. Por exemplo, “Crie uma vinheta de seis segundos para Noite Orbital. Mostre um disco de vinil girando com etiqueta laranja. Aos três segundos revele “Hoje, 20h” em foco. Prepare 9:16 e 4:5 a 30 fps. Sem narração e sem gastar créditos de mídia.”
4. Confira as consultas e as referências na trilha da conversa. O modelo explica o uso que planejou para cada uma. As ações seguintes mostram o que de fato mudou. Veja a prévia com **Assistir**. A ficha diferencia a arte desenhada pelo modelo dos desenhos do catálogo. Confira o instante da mudança, o texto e as proporções. Se uma pergunta for necessária, responda ao cartão. A resposta orienta a criação e mantém o rascunho privado.
5. Para uma correção, mantenha **Um pedido** ativo na mesma conversa e escreva “Mude apenas o horário da segunda cena para 21h. Preserve o desenho e a primeira cena.” Confira **Comparar proposta**. **Descartar alterações** recupera a versão anterior. **Editar no chat** permite ajustes manuais. Use **Salvar edição separada** para guardar uma versão modificada por você.
6. **Salvar uma cópia** cria um vídeo na campanha. Se o envio da confirmação falhar, repita no mesmo cartão. **Preparar MP4** abre a conferência de exportação. Confira os formatos e o som antes de autorizar em **Gravar MP4**. A geração de mídia paga tem sua própria confirmação.

Há um rascunho ativo por conversa. **Retomar rascunho** recupera o último ponto confirmado no disco depois de uma interrupção, inclusive se você trocar de provedor. A retomada usa um novo turno da sua conta. Se uma referência tiver mudado, confira a seleção e volte a anexar ou remova a ficha. Para outro vídeo sem encerrar o anterior, abra uma nova conversa. **Descartar rascunho** pede confirmação antes de encerrar uma proposta inicial.

Se a IA parar depois de criar as cenas, você pode usar **Editar no chat** e **Salvar edição separada** mesmo sem cota disponível. Se já houver uma versão anterior, use **Comparar proposta** para abrir a mesma mesa. A cópia fica na campanha e o rascunho interrompido continua disponível. Esse caminho não aprova o vídeo nem inicia uma exportação.

A recuperação preserva a receita usada no último passo salvo, mesmo que o catálogo mude. Com a criação de animações desligada, você ainda pode guardar a arte original e ajustar legendas. Para trocar o desenho, volte ao piloto com a criação de animações ativa.

### Alcance desta versão

- **Planejar**, **Perguntar** e o briefing servem para consulta. Provedores que aceitam só texto podem ajudar com o roteiro. Para desenhar no editor, o provedor precisa aceitar as ferramentas de produção. Se o conector indicar que o modelo não suporta o desenho personalizado, confira a limitação indicada na conversa.
- **Direção** controla novas propostas e retomadas. Com ela desligada, uma produção já existente continua disponível para conferência e edição manual em separado. **Skills** habilita os anexos e os cinco efeitos do kit Cinetic Studio. **Motion** permite criar formas e animá-las. Sem esse recurso, a IA pode usar os desenhos do catálogo e deve avisar quando simplificar o pedido.
- O chat usa a cota da conta escolhida. Ele não inicia a exportação nem compra imagens, vídeos, vozes ou música por meio de uma skill. Os exemplos em [Cinetic](CINETIC.md) explicam a placa de vídeo necessária e como conferir o resultado.

### Onde ficam os dados

Depois de compilar a interface, quem roda pelo código-fonte pode iniciar o ensaio com `node server.js --prod --pilot --host 127.0.0.1 --port 31727`. Abra [o piloto local](http://127.0.0.1:31727/). Esse modo usa `dados/one-prompt-pilot/` para sua campanha e conversas, preserva a pasta de uso normal e consulta a biblioteca de skills existente. Mantenha a mesma porta e o mesmo perfil do navegador para vínculos de mídia. Pare o piloto antes de copiar a pasta completa para backup.

As três funções experimentais ficam desligadas na inicialização normal. Os pacotes instalado e portátil e o modo de rede recusam `--pilot`. Antes de habilitar escrita em uma distribuição, confira os testes de produção, a leitura entre versões e os ensaios de vídeo e proteção de telefone em GPU.

## Faça um teste de cinco segundos

1. Na conversa, escreva **Uma xícara de café em 2D, 5 segundos, vertical 9:16**. Confira os valores reconhecidos perto do campo de texto. Clique em um deles para mudar o pedido.
2. Para começar sem gastar uma mensagem de IA, abra **Montar vídeo** com **Ctrl + K** e escolha **Nova animação 2D**. Para pedir uma proposta à IA, envie a mensagem no modo **Criar** com uma conta conectada. A IA pode perguntar apenas o que falta. Quando a prévia aparecer, use **Assistir** ou **Editar no chat**.
3. Pause em 3,2 segundos. Clique em **Marcar** e toque no quadro ou arraste sobre a região desejada. Pelo teclado, mova a marca com as setas e confirme com **Enter**.
4. Use **Legendar aqui** para editar manualmente ou **Pedir à IA** para escrever “Coloque Café por R$ 12 aqui, entrando pela direita com uma animação elástica a partir deste instante”. A marca informa à IA a cena, o instante, o centro e o tamanho da região.
5. Em **Comparar proposta**, arraste o divisor. As duas prévias usam o mesmo relógio. **Manter anterior** recupera a base da comparação. **Ver nova** oculta o divisor e permite seguir com a edição.
6. Confira a aba **Vídeo**. Se a proposta tiver mudado a duração, o formato ou a receita identificada no pedido, use **Ajustar ao pedido** ou confirme sua preferência em **Manter meus ajustes**. Uma indicação de revisão manual exige sua avaliação.
7. **Aplicar** salva a montagem na campanha. **Aprovar** também registra sua aprovação para essa versão. Alterações posteriores podem invalidá-la. No editor completo, **Editar no chat** abre o mesmo vídeo.

## Onde ajustar

| Controle | Uso |
| --- | --- |
| **Cena** | Edite a legenda, o desenho, a espessura do traço, o efeito e o tempo da cena. Mude a ordem pelas setas, duplique ou adicione cenas. |
| **Vídeo** | Confira o pedido, ajuste a duração total, o formato e a trilha. A duração total é distribuída entre as cenas. |
| **Visual** | Regule animação, ritmo dos cortes, cinematografia, naturalidade e efeitos sonoros. Ajuste também luz, contraste, saturação, transição e tipografia. |
| **Visual → Estilos** | Experimente um dos estilos na montagem atual. Compare o resultado mantendo as cenas, os arquivos e a trilha. A aba principal Estilos oferece também a aplicação da receita completa. |
| **Visual → DNA visual** | Selecione de uma a três imagens ou vídeos. Confira as sugestões, escolha se quer aproveitar o ritmo e salve uma combinação com nome em **Meus estilos**. |
| **Versões da montagem** | Compare a versão salva com até oito versões anteriores. Restaurar abre um rascunho. Aplique para gravar. |
| **Ctrl + K** | Encontre um vídeo pelo título ou código, comece uma animação, importe material ou vá a outra ferramenta. |

## Arquivos, privacidade e limites

- Arraste vídeos MP4 ou WebM, imagens JPEG, PNG ou WebP e uma trilha de áudio, como MP3 ou WAV, para a conversa. O navegador precisa conseguir reproduzir o formato. Para trocar apenas a imagem de uma cena, use **Cena → Imagem e som**.
- O navegador guarda os arquivos de mídia localmente. O plano salvo no servidor local registra as referências, incluindo identificador, tipo e nome. As ferramentas da IA recebem parâmetros e texto da montagem e os tipos de mídia, sem acesso ao conteúdo dos arquivos locais. Textos anexados à mensagem entram no pedido enviado ao provedor.
- Mantenha uma cópia dos arquivos de origem. Abrir outro perfil, mudar de endereço ou limpar o armazenamento do navegador pode deixar a montagem sem mídia. Reassocie os arquivos nas cenas e na trilha. A prévia começa sem som.
- Um rascunho em andamento pode ser retomado ao recarregar a mesma aba quando houver armazenamento disponível. Aplique antes de fechar a aba. O histórico da conversa mantém até dez propostas recentes para reabertura. Se a campanha mudar em outra aba, confira a versão salva ou guarde uma cópia.
- O desenho de traço tem seis motivos originais, xícara, avião de papel, planeta, onda, círculo e coração. Para outros desenhos, use uma imagem ou vídeo próprio. Uma montagem aceita até 30 cenas de 0,5 a 180 segundos cada.
- O DNA visual usa amostras dos primeiros 15 segundos. Cores, contraste, cortes, movimento, transições e características das legendas são estimativas. A sugestão de fonte não identifica a fonte original. O ritmo musical depende de batidas regulares em vídeos de 3 a 30 segundos e até 16 MB. As referências de análise ficam no navegador e o estilo salva apenas os ajustes.
- A aprovação registra uma decisão de edição. **Salvar e gravar MP4** abre a confirmação do [gravador local Cinetic](CINETIC.md#gravar-o-vídeo-completo). A confirmação permite enviar as cópias temporárias necessárias para o próprio PC. **Estúdio → Gravações** permite acompanhar, cancelar e baixar cada versão. O comando separado de simulação apenas ensaia a fila. Nenhum deles publica o vídeo.
