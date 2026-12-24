# Cinetic no FrameAnything

## Comece por um exemplo

1. Na conversa, abra **Skills de vídeo → Cinetic Studio**. Em uma tela estreita, a biblioteca também fica no botão **+**.
2. Clique em **Ensaiar exemplo**. Em seis segundos, a sequência apresenta um problema, uma ação, o resultado e a assinatura. Avance pela régua ou selecione uma cena para ver quanto tempo cada frase fica visível.
3. Feche o ensaio e escolha **Lançamento**, **Demonstração** ou **Revisar corte**. Nas duas primeiras opções, escolha um movimento e use **Ver movimento** ou arraste a régua.
4. Clique em **Preparar pedido**. O texto entra no rascunho atual. Acrescente o produto, o material que já tem e o resultado que deseja ver. Confira e envie.
5. Quando houver uma montagem, abra **Vídeo → Ensaiar roteiro** no chat ou **Ensaiar roteiro** no editor. Clique em **Ir à cena** para voltar ao ponto em que a frase aparece.

Um pedido para testar no modo **Planejar** é “Use Cinetic Studio para demonstrar, em 6 segundos e 9:16, como tirar o silêncio de uma gravação. Comece com uma pausa visível, mostre o botão que a remove e termine com a mesma gravação depois do corte. Avise quais capturas ainda faltam.”

## Gravar o vídeo completo

Para testar sem mexer na campanha, abra **Skills de vídeo → Cinetic Studio → Gravar exemplo**. O exemplo “Corte o silêncio” dura seis segundos e tem quatro cenas. Escolha os formatos e confirme em **Gravar MP4**.

1. **Monte seu vídeo.** No chat, abra **Montar vídeo** ou importe um clipe. Combine fotos, vídeos, ilustrações, legendas e trilha. Em cada cena, confira a fonte, o recorte, a duração, o som e o ponto de entrada. Escolha 24, 30 ou 60 quadros por segundo na montagem.
2. **Confira a versão.** Use **Salvar e gravar MP4** no rascunho ou **Gravar MP4** no editor. Para gravar um lote, filtre a lista em **Campanhas**, clique em **Gravar MP4** e marque os itens. A lista mostra primeiro os disponíveis. Abra as pendências para saber o que falta.
3. **Escolha as saídas.** Marque uma ou mais proporções. Em lote, você também pode manter o formato de cada montagem. O enquadramento se adapta a cada quadro. Confira as margens e o tempo de leitura no formato desejado. Desligue **Som da montagem** se preferir silêncio.
4. **Confirme e acompanhe.** Pode fechar o painel. Mantenha a aba aberta até o fim do envio das mídias. Depois disso o servidor local continua a gravação mesmo se a página recarregar. Acompanhe o quadro atual em **Estúdio → Gravações** e cancele um item sem afetar os outros.
5. **Assista e baixe.** Abra a gravação, escolha a proporção e use **Baixar MP4**. O botão **Mapa de cortes** baixa o `edit.json` da versão gravada. Uma mudança posterior na montagem preserva a entrega e passa a identificá-la como versão anterior. Nada é publicado automaticamente.

| Saída | Dimensões | Uso habitual |
| --- | --- | --- |
| Vertical 9:16 | 1080 × 1920 | Reels e vídeos curtos |
| Feed 4:5 | 1080 × 1350 | Publicações no feed |
| Horizontal 16:9 | 1920 × 1080 | Demonstrações e apresentações |

O arquivo usa H.264 em BT.709 e AAC estéreo a 48 kHz. A duração segue o número inteiro de quadros do mapa. A mixagem usa a primeira faixa de áudio dos clipes selecionados, entrada, volume, repetições, trilha local e efeitos da montagem. Com som, o alvo é −14 LUFS com tolerância de 0,5 e pico real abaixo de −1 dBTP. A opção sem som mantém uma faixa digital silenciosa. A seleção de uma voz no catálogo por si só não sintetiza fala. Para usar narração, vincule o áudio pronto à montagem.

### Proteção ao gravar uma tela de grupo

1. Marque a fonte como **Grupo** ou use o grupo na segunda tela de **Dupla**. A opção **Proteção automática do grupo** aparece em **Gravar MP4**. Se o grupo estiver em outra posição, marque também a proteção de todos os vídeos e imagens.
2. Em **Telefones**, o estúdio cobre a linha inteira dos números e de algumas leituras duvidosas. **Todo o texto** cobre as linhas detectadas, inclusive preços e cupons. **Cobrir uma faixa fixa adicional** mantém um intervalo da altura original oculto em todos os quadros. Isso ajuda quando um número sempre aparece no cabeçalho.
3. A fonte de grupo entra sem som. Trilha e narração vinculadas separadamente continuam disponíveis. Revise-as. A prévia do editor exibe o material original local. A cobertura aparece no vídeo gravado e nas capas geradas.
4. O primeiro uso pode demorar enquanto a placa prepara o reconhecimento de texto. Após a gravação, confira **Proteção aplicada**, quantos quadros foram revistos e o MP4 de cada proporção. Veja também as transições e os pontos de rolagem rápida. Nunca envie o original do grupo para uma ferramenta externa de geração.

Uma faixa opaca é aplicada antes dos efeitos e do recorte. Quando nenhuma linha é detectada em um quadro da origem privada, a imagem desse quadro é coberta por inteiro. Sem leitura de uma das fontes em toda a gravação, a entrega fica bloqueada. Há uma segunda leitura do MP4 efetivo. Possível número restante bloqueia a saída e indica o ponto para revisão. Volte ao editor e tente a faixa extra, **Todo o texto** ou uma captura mais nítida.

O reconhecimento óptico de caracteres (OCR) é probabilístico. Números minúsculos, inclinados, estilizados ou divididos podem escapar às duas leituras. Preços, códigos e datas podem ser ocultados. A cobertura não remove nomes, avatares, endereços ou informações faladas em outras faixas de forma garantida. Reveja o arquivo antes de compartilhar.

### Quando uma gravação não avança

- **Esboço ou cena sem mídia.** Vincule um arquivo ou escolha um dos desenhos disponíveis e salve. O simulador preservado na bancada, as amostras de estilos e os clipes fictícios não geram o arquivo final.
- **Mídia indisponível.** Abra o mesmo navegador, perfil e endereço usados na edição ou vincule o original novamente. São aceitos JPEG, PNG e WebP estáticos de até 48 megapixels, MP4 e WebM em SDR compatíveis com o Chrome e trilhas em WAV, MP3, M4A, AAC, Ogg, FLAC ou WebM. Limites de 1 GiB por arquivo e 3 GiB de entradas por montagem. Reserve ao menos 400 MB adicionais e espaço para os vídeos de saída.
- **Envio interrompido.** Abra **Gravações → Retomar envio**. O estúdio reaproveita os arquivos completos e pede os que faltam. Após 30 minutos sem envio, uma tentativa abandonada é encerrada. Se o servidor reiniciar, a tentativa incompleta fica no histórico para nova gravação.
- **Proteção indisponível.** Confira **Verificar motor**. A gravação do grupo requer os modelos locais e uma placa compatível. O botão **Simular máscara** da prova de campanha serve para ensaio e não libera a gravação.
- **Placa ocupada.** Aguarde a fila compartilhada com o PANDORA. Em **Gravações → Verificar motor**, confira os componentes locais. A primeira gravação testa a aceleração de fato. Sem suporte, o painel mostra o motivo e preserva as entregas anteriores.

Somente a instalação local pode gravar e baixar arquivos. Os originais permanecem no navegador. A confirmação transfere apenas as mídias necessárias para uma pasta temporária no mesmo PC. O estúdio remove as cópias ao concluir, cancelar ou recuperar uma interrupção. Os resultados ficam em `dados/gravacoes/<identificador>/entrega/` por padrão. Ao selecionar outro disco fixo do Windows, ficam em `AdStudio-Gravacoes-<código>/<identificador>/entrega/` nesse disco. O vídeo e o mapa podem conter texto privado.

No chat em modo Criar, peça “Prepare o MP4 de AD-06 em 4:5”. A ferramenta `preparar_gravacao` abre a confirmação. A ferramenta `ver_gravacao` informa bloqueios, progresso e saídas da edição. A IA não recebe os arquivos locais e não confirma o envio por você. Gravar o vídeo localmente dispensa cota de IA. A conversa com um provedor continua usando a conta escolhida.

## O que o Studio original oferece

O [guia de campo do Cinetic Studio v3](https://github.com/Leonxlnx/cinetic/blob/ba59853731b5c1a8053fcdc979120f62921ce040/docs/studio.md) reúne orientação de direção, exemplos e ferramentas em Python. O [Cinetic 2](https://github.com/Leonxlnx/cinetic/tree/ba59853731b5c1a8053fcdc979120f62921ce040/skills/cinetic) traz componentes em React e Remotion. O FrameAnything usa cada parte em um ponto diferente do trabalho.

| Etapa | Como aproveitar no FrameAnything | O que conferir |
| --- | --- | --- |
| Direção | Escolha um objetivo na ficha. Em lançamentos, mostre uma mudança nos dois primeiros segundos. Acompanhe o mesmo exemplo até o resultado. | Preserve a duração, o formato e o pedido original. Use os nomes reais dos controles nas demonstrações. |
| Montagem | Abra os estilos vinculados ou escolha um efeito da cena. | A ficha Studio aponta para três receitas existentes. A do Remotion aponta para duas delas. As 21 receitas verticais e os 18 pacotes de Motion continuam em Estilos. |
| Tipografia e movimento | Experimente as entradas abaixo. Consulte os guias de efeitos e de tipografia ou um componente do kit Remotion. | Use a taxa de quadros do projeto. Confira a pausa necessária para ler cada frase. |
| Revisão | Ensaie a leitura sem som. Use o aviso de uma cena para decidir entre reduzir o texto, antecipar a entrada ou prolongar a cena. | Um intervalo sem legenda pode ser uma pausa intencional. O ensaio mede os tempos do roteiro, sem examinar os pixels, a locução ou a música. |
| Intercâmbio | Em **Baixar mapa de cortes**, salve `edit.json` no formato que o leitor de planos do Cinetic entende. | O arquivo contém as marcações das cenas e as frases. Mantenha-o privado se o roteiro for confidencial. |

O gravador usa uma [adaptação local](../server/motores/cinetic/stage.py) do [stage.py do Cinetic Studio v3](https://github.com/Leonxlnx/cinetic/blob/ba59853731b5c1a8053fcdc979120f62921ce040/skills/cinetic-studio/scripts/stage.py). O [compositor do FrameAnything](../interface/src/quadro.jsx) desenha a mesma cena da prévia a cada quadro. O Cinetic controla o tempo, codifica a imagem e finaliza a mixagem. Um verificador reabre e decodifica o MP4, confere duração, cor, faixas, volume e sincronização, e compara amostras visuais com a composição. Só libera o conjunto quando todas as proporções do pedido passam.

Os demais scripts da biblioteca continuam disponíveis para consulta. Projetos Python arbitrários e componentes do Cinetic 2 para Remotion não são executados. Confira a autorização para usar cada imagem, música e marca do seu vídeo.

## Movimentos no editor

O guia de [oito efeitos](https://github.com/Leonxlnx/cinetic/blob/ba59853731b5c1a8053fcdc979120f62921ce040/skills/cinetic-studio/references/effects.md) inspirou cinco adaptações locais. A mesma função calcula o movimento na amostra, no editor e na montagem da conversa.

| Efeito | Quando usar | Identificador para a IA |
| --- | --- | --- |
| Foco na frase | Destacar uma frase curta sem tirá-la da linha de leitura | `foco` |
| Abertura central | Revelar o produto pelo centro da cena | `abertura` |
| Faixas em sequência | Mostrar a mudança de estado em cinco faixas | `bandas` |
| Máscara progressiva | Descobrir a imagem com uma borda móvel | `mascara` |
| Luz de contato | Marcar o ponto de ação na imagem | `contato` |

**Corte de resolução**, **Transferência de tinta** e **Passagem de imagens** orientam a direção. Precisam, respectivamente, de duas vistas combináveis, de contornos correspondentes ou de uma série de imagens. Ao escolher uma delas, descreva o material disponível no pedido.

O ensaio considera a entrada efetiva da legenda e o fim da cena. Avisa sobre frases com mais de 4,5 palavras por segundo, textos muito breves, entradas depois do último quadro, movimentos de zoom consecutivos e assinaturas menores que um segundo. A divisão em quadros segue o arredondamento do [leitor de planos](https://github.com/Leonxlnx/cinetic/blob/ba59853731b5c1a8053fcdc979120f62921ce040/skills/cinetic-studio/scripts/review.py).

## Catálogo nas instruções de sistema

Abra **Configurações → Instruções da IA → Ver o texto adicionado automaticamente**. O índice reúne os nomes por área. A marca `×` conta versões com o mesmo nome na mesma área e condição de acesso. O sinal `!` restringe o conteúdo ao acervo local. Na escolha automática, o modelo com ferramentas recebe o índice. Com anexos, recebe a seleção da pessoa. Ao desligar a consulta para aquele pedido, o modelo segue sem o índice. As instruções pessoais permanecem em um campo separado.

Em 17/12/2026, as 1.730 fichas reuniam 1.180 nomes distintos. O índice com as orientações ocupou 26.055 bytes em UTF-8. Essa consulta por nome evita colocar os scripts e milhões de caracteres das instruções em cada mensagem. A classificação por tema é automática. Busque pelo nome original se uma técnica for útil em mais de uma área.

| Categoria | Fichas | Disponíveis para a IA |
| --- | ---: | ---: |
| Direção e roteiro | 56 | 46 |
| Anúncios e produto | 72 | 63 |
| Vídeos para redes | 61 | 57 |
| Edição e ritmo | 50 | 37 |
| Motion e efeitos | 257 | 213 |
| 3D e Blender | 128 | 114 |
| Tipografia e legendas | 22 | 20 |
| Som e voz | 65 | 36 |
| Imagem e ilustração | 62 | 58 |
| Dados e apresentações | 236 | 233 |
| Design e interfaces | 304 | 281 |
| Remotion e React | 132 | 35 |
| HyperFrames | 40 | 31 |
| Revisão e exportação | 31 | 22 |
| Ferramentas e produção | 214 | 182 |
| **Total** | **1.730** | **1.428** |

O modelo pode usar `buscar_skills` para encontrar versões disponíveis, `ler_skill` para consultar instruções, guias ou código e `selecionar_skills` para registrar na conversa quais fichas orientam a criação e por quê. O estúdio confere a consulta e a versão da ficha antes de mostrar a escolha. Um efeito nativo aplicado pelo piloto recebe um registro separado. A ferramenta `revisar_ritmo` calcula a leitura da montagem ou da proposta em edição, sem alterar a campanha. Os provedores que recebem apenas texto dependem do trecho que você anexar à conversa. O índice registra a existência das 209 fichas de consulta privada e 93 fichas de procedência. As ferramentas da IA recusam o conteúdo desses dois grupos.

## Origem e conferência técnica

Os pacotes em `recursos/cinetic/` usam a revisão [ba598537](https://github.com/Leonxlnx/cinetic/tree/ba59853731b5c1a8053fcdc979120f62921ce040) de Leonxlnx, com a [licença MIT original](../recursos/cinetic/LICENSE). A instalação inclui as duas instruções, 281 arquivos de código e 50 guias ou materiais de texto. Os dois pacotes compactados ocupam cerca de 1,19 MiB. As mídias, marcas e dependências de execução ficam fora da distribuição.

O servidor verifica a impressão digital SHA-256 de cada pacote antes de abri-lo e limita a descompactação. A biblioteca importada continua em `dados/skills-video`. O índice é recalculado quando muda a versão da coleção. Veja as [regras de importação e disponibilidade](SKILLS-VIDEO.md).

Para manutenção, `node scripts/empacotar-cinetic.mjs CAMINHO_DO_REPOSITORIO` lê os objetos do Git na revisão fixada. Revise o conteúdo, a licença e as assinaturas em `server/cinetic.js` antes de aceitar uma atualização. O uso normal pelo chat dispensa esse procedimento.

O código adaptado conserva os créditos e a [licença MIT de Leonxlnx](https://github.com/Leonxlnx/cinetic/blob/ba59853731b5c1a8053fcdc979120f62921ce040/LICENSE), inclusive para uso comercial nos termos do arquivo. O efeito curto de entrada é sintetizado pelo próprio estúdio a partir dos parâmetros de `sonsEstudio.js`. Não há nova música ou modelo de IA incorporado.

**Ambiente verificado em 18/12/2026.** O gravador utiliza programas já instalados neste PC. A integração não redistribui seus binários. O registro abaixo descreve a instalação local. Uma distribuição para outras máquinas exige revisão dos respectivos termos e componentes.

| Componente | Origem e licença nesta instalação |
| --- | --- |
| Python 3.13 | [Python Software Foundation](https://docs.python.org/3/license.html) |
| Playwright 1.61.0 e psutil 7.2.2 | [Playwright](https://github.com/microsoft/playwright-python) Apache-2.0 e [psutil](https://github.com/giampaolo/psutil) BSD-3-Clause |
| NumPy 2.5.1 e Pillow 12.2.0 | [NumPy](https://github.com/numpy/numpy) BSD-3-Clause, 0BSD, MIT, Zlib e CC0-1.0 e [Pillow](https://github.com/python-pillow/Pillow) MIT-CMU, conforme os metadados instalados |
| FFmpeg e FFprobe 8.0.1 | [Build local Gyan](https://www.gyan.dev/ffmpeg/builds/) com GPL-3.0-or-later, conforme `ffmpeg -L`. [Notas sobre a licença do FFmpeg](https://ffmpeg.org/legal.html) |
| Chrome e RTX 3060 no Windows | [Chrome](https://www.google.com/chrome/terms/) e driver [NVIDIA](https://www.nvidia.com/en-us/drivers/nvidia-license/) sob termos dos fornecedores. O Chrome usa aceleração gráfica. O FFmpeg usa [NVENC e CUDA](https://docs.nvidia.com/video-technologies/video-codec-sdk/13.0/ffmpeg-with-nvidia-gpu/index.html). |

- `node --test server/cinetic.test.js` verifica os pacotes, a categorização, as permissões, o índice, as ferramentas, os efeitos e a contagem de quadros.
- `node scripts/importar-skills-video.mjs --verificar` confere o acervo local, separado dos kits.
- `npm run test:interface` exercita o fluxo em dados descartáveis, incluindo a navegação por teclado, o ensaio, a abertura de estilos e a preservação do rascunho.
- `node --test server/motores/gravacoes.test.js` testa a fila, a privacidade e a recuperação com um motor de teste.
- `npm run test:protecao` confere as regras de detecção, a continuidade das máscaras e as falhas de leitura. `npm run test:telas-grupo` exercita a leitura real na placa com 210 telas sintéticas.
- `npm run test:grupos` grava na placa com fontes sintéticas e baixa três MP4. Confere os pixels do telefone, preço e cupom nos 144 quadros, o tom audível da fonte e o silêncio das faixas entregues. `npm run medir:protecao` mede o preparo de pixels e o agrupamento de regiões isoladamente.
- `npm run test:cinetic` usa a placa de vídeo. O teste grava o exemplo, recarrega a aba, reproduz e baixa o arquivo, importa esse MP4 no chat e grava uma montagem a 60 fps em dois formatos após interromper e retomar o envio. Mede também o áudio de um efeito isolado, de um pulso seguido de silêncio e de uma faixa muda. Usa dados descartáveis e perfis de exemplo.

## Como conferir uma animação feita no chat

Há dois vídeos diferentes. O [filme de lançamento Orbit](../showcase/README.md) tem 52 segundos. Uma composição própria sincroniza a câmera, o cursor, a digitação, a trilha e os cliques. O filme exibe duas exportações reais do editor. No [piloto de criação pelo chat](EDICAO-NO-CHAT.md), a vinheta Noite Orbital de seis segundos testa se o modelo constrói o desenho com as ferramentas do produto. Os dois métodos usam o Cinetic.

Em `programar_cena`, o modelo envia círculos, anéis, retângulos e polígonos com chaves de posição, giro, escala e opacidade. O programa comporta até 96 formas por cena, 16 chaves por forma e 96 KiB somando as cenas da montagem; a cena 3D segue limitada a 16 KiB. O teto de formas protege o tempo de desenho por quadro (em 1080×1920, 96 formas × 16 chaves custaram 1,6 ms por quadro; a captura do quadro levou de 27 a 43 ms, sem relação com a quantidade de formas), o de bytes da arte protege a memória do editor e a leitura da montagem pela IA, e o da 3D é o mesmo do leitor em `cena3d.py`. Em 21/12/2026, numa RTX 3060, uma cena de 2 s no teto gravou em 6,9 s no Cinetic, 9,0 s no HyperFrames e 28,4 s no RAEA. Três cenas cheias, uma por motor, levaram 36,1 s e ocuparam até 844 MiB a mais na placa. Com 96 KiB de arte, o editor abriu em 0,55 s e manteve 6,1 ms por quadro. O sistema verifica o desenho e avisa o modelo se uma forma puder sair dos limites nos instantes examinados. A verificação por amostragem pode perder um recorte entre dois instantes. Olhe a prévia em cada formato. As capas de cenas animadas mostram o ponto médio para que uma entrada transparente não esconda a ilustração. A reprodução começa no primeiro quadro.

O modelo do chat define os desenhos e as animações com `programar_cena`. O Cinetic interpreta as formas e as chaves no tempo do vídeo. O desenho de vinil usado pelo teste é uma entrada controlada e fica fora do aplicativo. Ele permite comparar versões do editor e do gravador sem depender das escolhas de um modelo.

Em uma máquina de desenvolvimento com GPU NVIDIA compatível, `npm run test:cinetic` também cria uma produção de seis segundos com duas cenas. A conversa usa um provedor simulado e só os kits integrados. O teste confirma a primeira gravação em 9:16 e 4:5 e faz uma segunda em 16:9. Verifica a revisão, o corte, a soma de integridade, o formato H.264, as dimensões e a duração. Compara os quadros 0, 17, 89, 90 e 179 do vídeo decodificado com a prévia, além da conferência do próprio gravador.

Depois, o teste reabre a campanha com a escrita experimental desligada, confere o bloqueio de alteração da arte e reproduz as seis saídas antigas e novas. Defina `ESTUDIO_QA_LEITOR_ANTERIOR=1` para testar também o leitor 1.1.0 em outra cópia temporária. Isso requer o histórico Git com a revisão `f1061e8` e o comando `tar`. O leitor anterior abre a montagem original e recusa editar a nova com código 409. Preserve a pasta de dados ao voltar de versão.

Em 19/12/2026 no Windows com uma RTX 3060, as três saídas de vinil tinham 180 quadros a 30 fps. O maior erro médio de imagem medido pelo gravador foi 2,152 em uma escala de 0 a 255, dentro do limite 9. No teste independente de grupos, os 144 quadros sintéticos mantiveram o telefone coberto, o preço e o cupom visíveis e a faixa de som silenciosa. Esses ensaios verificam a composição e a exportação local. Avalie cada provedor real separadamente.

## Autoria experimental de formas em TSX

O laboratório de desenvolvimento aceita uma cena com até 96 formas. Cada forma tem cor hexadecimal e até 16 chaves de animação. O tempo vai de 0 a 1000, do primeiro ao último quadro da cena. A origem fica no centro de uma área quadrada de 1000 unidades.

```tsx
<Cena>
  <Disco raio={80} cor="#FF8428">
    <Chave t={0} x={-200} y={0} graus={0} escala={1} alpha={1}/>
    <Chave t={1000} x={200} y={0} graus={0} escala={1} alpha={1}/>
  </Disco>
</Cena>
```

Além de `Disco`, use `Anel` com raio e espessura, `Retangulo` com largura e altura ou `Poligono` com uma lista de pares em `pontos`. O leitor aceita apenas números decimais, pares e cores literais. Recusa comentários, importações, funções, expressões dinâmicas, textos, arquivos e links.

Em `scripts/laboratorio/arte-tsx.mjs`, `compilarArteTsx` lê até 65.536 bytes de texto UTF-8, usa o analisador sintático do TypeScript já presente no projeto e devolve um programa de até 98.304 bytes validado pelo leitor do estúdio. `exportarArteTsx` reconstrói uma fonte padronizada a partir desses dados. A formatação original pode mudar. O laboratório não executa o texto nem integra o servidor, o instalador ou a interface.

Para conferir a ida e volta, execute `node --test scripts/laboratorio/arte-tsx.test.mjs`. O teste compara formas e quadros em instantes fora de ordem. Um adaptador de produção para código livre exigiria uma avaliação própria de isolamento, custo e licença.
