# FrameAnything · tempos da prévia e da exportação

Medições de desenvolvimento em 21/12/2026, no Windows. Foram usados pedidos e vídeos sintéticos. Os resultados refletem este computador e estas execuções.

## FA-03 e FA-05 · o que muda para quem cria

Em dois pares de pedidos, a primeira prévia do relógio chegou em média **9,74 segundos antes** com a escrita compacta. A própria IA escolheu a composição. O estúdio apenas expandiu a geometria, a rotação e os pontos escritos por ela e validou a cena. Edições posteriores podem mudar só a peça indicada.

| Ordem de execução | Formato | Comando de arte | Clique até a prévia | Recusas |
| --- | --- | ---: | ---: | ---: |
| 1º par · primeiro | Completo | 2.226 bytes | 39,082 s | 0 |
| 1º par · segundo | Compacto | 476 bytes | 30,219 s | 0 |
| 2º par · primeiro | Compacto | 487 bytes | 30,359 s | 0 |
| 2º par · segundo | Completo | 2.260 bytes | 40,971 s | 0 |

O teste usou o mesmo pedido, Claude Opus 5.5, esforço médio e um perfil descartável por vez. A ferramenta `programar_cena` ofereceu apenas o formato em teste em cada execução. São quatro amostras, com variações na resposta e no tempo do provedor. A redução média observada foi de 24% no tempo até a prévia e de 79% nos bytes dos argumentos dessa ação. Esses bytes não medem o consumo de tokens da conversa.

As quatro cenas de cinco segundos tiveram 15 peças e uma volta completa. No segundo par, a conferência de 150 instantes de cada animação verificou continuidade do giro, 12 marcas distribuídas, visibilidade e risco de recorte. A validação geométrica deixa a avaliação artística para a pessoa. Nos testes de compatibilidade, cinco animações já conhecidas foram reconstruídas sem mudança nos 150 instantes de cada uma.

### Onde o tempo foi gasto

| Medida no segundo par | Compacto | Completo |
| --- | ---: | ---: |
| Primeiro sinal após o envio | 0,382 s | 0,311 s |
| Primeira ação após o envio | 4,258 s | 4,031 s |
| Primeiro rascunho após o envio | 11,745 s | 19,803 s |
| Primeira prévia visível após o envio | 30,359 s | 40,971 s |
| Tempo local somado das ações | 0,189 s | 0,160 s |
| Ida e volta somada das chamadas | 0,230 s | 0,184 s |

A ida e volta já inclui a execução local. Os tempos da tabela não devem ser somados. O maior intervalo ocorre fora das ferramentas locais. O painel não distingue a fila do provedor, o transporte externo e a geração da resposta. O teste mais simples, de um disco pulsando, levou 20,99 s e 19,04 s até a prévia.

O diagnóstico acompanha o envio, o primeiro sinal, a primeira ação, o rascunho, a prévia e o fim. O navegador sinaliza a prévia do cartão de produção após carregar a cena e dar tempo à tela para desenhá-la. Um rascunho ou uma resposta encerrada sem esse sinal deixa a medida em branco. Cada pedido recebe um identificador temporário. O relatório usa contagens e tempos, sem copiar o texto do pedido ou a arte.

## FA-31 · Rust na proteção dos telefones

A biblioteca opcional está ativa na cópia local de desenvolvimento. O estúdio testa a preparação dos pixels e a localização das áreas de texto de forma independente. Se uma operação nativa faltar ou falhar na comparação inicial, a alternativa em NumPy continua disponível. O reconhecimento do texto continua na placa de vídeo.

Mediana de 60 amostras por método em um quadro de 720 × 1280. As saídas conferidas foram idênticas.

| Operação | NumPy | Rust |
| --- | ---: | ---: |
| Preparar pixels por canal | 2,843 ms | 0,930 ms |
| Localizar áreas de texto | 1,687 ms | 0,293 ms |
| Localizar áreas em tela densa | 27,501 ms | 1,091 ms |

**A exportação completa levou praticamente o mesmo tempo.** No par controlado de 15 segundos a 24 quadros por segundo, a entrega levou 122,80 s com NumPy e 122,76 s com Rust. As duas saídas passaram nos 360 quadros. Um segundo ensaio, com a versão atual, conferiu outros 48 quadros por formato em 9:16, 4:5 e 16:9. Em todos os casos, os telefones de teste ficaram protegidos, preço e cupom permaneceram visíveis e o som privado ficou em silêncio.

## FA-32 e FA-33 · leitura em sequência ainda experimental

Na fonte sintética de cinco segundos, o navegador gastou 9,86 s para ler e entregar 120 quadros. A busca consumiu 4,76 s, o desenho na tela auxiliar 2,95 s, a conversão em PNG 0,75 s, a transferência 0,69 s e a leitura do PNG em memória 0,71 s.

A leitura sequencial pela GPU com FFmpeg e conversão BT.709 levou 0,90 s. A ordem dos 120 quadros conferiu. A maior diferença por canal de cor caiu de 36 para 1 em uma escala de 0 a 255. Ainda há diferenças nos pixels. O tempo exclui reconhecimento, composição final, som, codificação e conferência. A medição de velocidade e a comparação de pixels usam passagens separadas.

### Prova de gravação no piloto do Windows

Em 21/12/2026 o piloto passou a usar leitura sequencial para vídeos privados compatíveis. O FFmpeg decodifica na placa. A detecção indica as regiões que precisam ser protegidas. O Rust cobre as linhas e prepara os dados da imagem em uma passagem. O navegador recebe o quadro já protegido. Uma biblioteca antiga continua funcionando com a alternativa em NumPy e Pillow. A leitura final do MP4 inspeciona todos os quadros.

| Caminho | Tempo até a entrega em dois testes | Pico de memória observado |
| --- | --- | --- |
| Busca no navegador | 110,74 s e 147,59 s | 1.766,4 MiB na segunda execução |
| Leitura sequencial e cobertura antes do envio | 87,77 s e 81,99 s | 2.584,0 e 2.610,5 MiB |

Cada teste usou uma rolagem sintética de 15 s a 24 quadros por segundo em 9:16. A ordem foi navegador, sequencial, navegador, sequencial. A medida vai do clique de gravação até a entrega. A memória é a soma das áreas residentes do gravador e de seus processos filhos em amostras periódicas. Essa soma pode contar páginas compartilhadas mais de uma vez e exclui memória da placa. A primeira execução ocorreu antes da instrumentação de memória. A segunda execução do navegador coincidiu parcialmente com testes locais de servidor. A amostra mostra tempos menores neste computador e maior uso de memória. Ela não isola o ganho do Rust nem prevê o ganho em outros equipamentos.

Cada saída conferiu os 360 quadros. Outros dois ensaios de 48 quadros por formato, em 9:16, 4:5 e 16:9, combinaram vídeo, imagem e tela dividida. Em cada formato 36 quadros vieram da leitura sequencial e 12 vieram da imagem estática. O telefone de um único quadro ficou coberto, o preço e o cupom continuaram legíveis e o áudio privado ficou mudo. A repetição do ensaio de 120 quadros com marcadores testou cortes, saltos e voltas. A diferença máxima por canal continuou em um nível.

O piloto exige MP4 H.264 progressivo, 8 bits, cadência constante igual à da montagem e tempos verificados em todos os pacotes de vídeo. A verificação exige pelo menos 1.536 MiB livres para uma fonte ou 2.560 MiB com tela dupla, como margem inicial baseada no uso observado. Em fontes incompatíveis, tempo irregular ou pouca memória, o navegador faz a leitura habitual. Uma falha durante a leitura interrompe a gravação. A versão empacotada e o Linux seguem com a leitura anterior. Ainda falta testar outras placas e arquivos variados.

## Como repetir

Na raiz do projeto, use os comandos de desenvolvimento que correspondem ao teste. As medições de vídeo exigem uma placa compatível e devem rodar uma por vez.

- `npm run test:nativo` compila uma biblioteca temporária e exige as três operações em Rust. `npm run compilar:nativo` instala a biblioteca na cópia de desenvolvimento.
- `npm run medir:protecao -- --amostras 60` compara os tempos e os resultados das duas implementações.
- `npm run medir:leitura -- --segundos 5` repete a leitura dos quadros marcados e a conferência de cor.
- `npm run test:grupos` exporta os três formatos com dados sintéticos. Defina `ESTUDIO_QA_LEITURA=1` para testar a nova leitura e `ESTUDIO_MEDIR_GRUPO=15` para medir a rolagem contínua de 15 segundos. O valor `ESTUDIO_QA_LEITURA=0` mede a leitura anterior.
- `npm run test:producao` verifica a interface com uma IA simulada. `node --test server/diagnostico.test.js` cobre a medição e a remoção de dados privados do relatório.
- Para repetir a medição com conta real, execute `npm run build` e depois `node scripts/medir-autoria.mjs completo --usar-cota-claude`. Cada execução usa a cota do Claude. Troque `completo` por `compacto` para o outro formato ou por `curto` para o disco. Esse ensaio é manual e fica fora dos testes automáticos.

A preparação e a verificação de HyperFrames e RAEA estão em [Motores opcionais](MOTORES-OPCIONAIS.md).
