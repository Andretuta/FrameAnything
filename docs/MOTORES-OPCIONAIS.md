# Motores opcionais do FrameAnything

## O que a pessoa pode fazer

Em **Configurações → Motores**, confira o tamanho e escolha **Instalar e verificar**. O download só começa na segunda confirmação. É possível voltar à aba para acompanhar o preparo. Depois da instalação, **Verificar instalação** repete o teste com os arquivos locais.

### Escolha da IA no piloto

O piloto local de código-fonte (`--pilot`) habilita a criação pelo chat na pasta de dados de teste. O instalador comum ainda mantém essas funções desligadas. Conecte uma IA com ferramentas e use **Um pedido**. Os serviços de voz e de geração de mídia são opcionais. O conector utiliza a cota de chat da conta escolhida.

A IA recebe a lista de motores verificados para aquele pedido. Ela escolhe as referências e cria a arte. O chat mostra o motor, a versão e a razão da escolha quando a IA os registra. A ausência de escolha em uma nova cena 2D mantém o Cinetic. Uma cena 3D exige o RAEA. A IA não instala componentes nem inicia a exportação.

Abra o rascunho em **Editar no chat** para mover a câmera. **Ângulo de giro** muda a órbita. **Campo de visão** abre ou fecha o enquadramento. Use **Início**, **Meio** e **Último quadro** para inspecionar a cena. Um ajuste pode ser desfeito ou refeito. A prévia WebGL 2 aproxima o resultado. A luz, os reflexos e a transparência finais dependem do RAEA.

A análise local procura objetos que podem sair do quadro em três momentos. O aviso cita as posições dos objetos na cena e permite corrigir o enquadramento. Uma entrada proposital pela borda é válida. Essa conferência geométrica não envia imagens à IA e não garante legibilidade, visibilidade entre objetos ou ausência de recortes em outros instantes.

Depois de salvar, abra **Gravar MP4**. Para os vetores você pode escolher Cinetic, HyperFrames ou RAEA. **Voltar à escolha da IA** desfaz uma substituição manual. **Voltar ao Cinetic** só altera os vetores. Em lote, cada vídeo tem sua própria seleção. Essas mudanças valem apenas para aquela gravação. A escolha original continua no projeto. Se o motor solicitado faltar ou a versão divergir, verifique a instalação. O estúdio não substitui o motor por conta própria.

**Ver um quadro real**, em cada cena de arte de **Gravar MP4**, mostra um instante desenhado pelo motor escolhido, antes da gravação. Escolha o instante e clique em **Desenhar este quadro**. O pedido entra na mesma fila da gravação, que faz uma tarefa pesada por vez, e pode ser cancelado. A imagem fica só nessa janela. Em cenas 3D com peças transparentes sobrepostas, o brilho pode variar de leve em relação ao vídeo.

Um projeto antigo abre sem conversão. Quando falta o motor de uma cena, a prévia do editor continua, a gravação fica bloqueada e a janela oferece a instalação ou, na arte 2D, a troca para o Cinetic.

Se o diagnóstico do HyperFrames indicar falta de memória, feche aplicativos que não estiver usando e tente de novo. A instalação reaproveita os downloads conferidos.

## Como a gravação combina as cenas

- A fila confere se as cenas pertencem à revisão aberta, resolve a versão verificada no computador e repete a conferência ao começar. Se um motor deixar de estar disponível, a pessoa recebe um erro e pode verificar a instalação ou escolher outro motor.
- O adaptador recebe formas, cores e tempos validados. O HyperFrames usa o runtime e o GSAP da instalação verificada em uma página sem rede. O RAEA usa uma composição fixa com os dados da arte, em pasta temporária e isolado do resto do computador. As ferramentas externas não recebem credenciais, mídia de grupo ou código escrito pela IA. A página do editor também não: ela desenha a prévia a partir dos mesmos dados, sem executar código da cena.
- A fila reserva a placa e prepara cada cena uma vez para todos os formatos pedidos. O Cinetic usa a imagem no instante correspondente e cuida dos cortes, das legendas, do áudio e da conferência final. Uma falha bloqueia a entrega.
- O RAEA 0.2.0 repetiu a imagem 74 na posição 75 ao animar uma forma quase simétrica. O adaptador passou a colocar o número do quadro em uma margem de oito pixels, confere a sequência e exibe apenas o quadrado de 1000 × 1000. O teste mede a posição real do ponteiro em cada imagem do MP4, inclusive nos dois cortes.

Os quadros das cenas HyperFrames e RAEA ficam guardados para a próxima gravação, na pasta `cenas`, dentro da pasta de gravações de cada disco. Ficam só os quadros da arte da última gravação que usou esses motores, nunca suas mídias nem gravações de grupo. O limite é de 1 GB, e o estúdio só guarda se o disco continuar com 1 GB livre. A cena é desenhada de novo quando mudam a arte, o fundo, a duração, os quadros por segundo, o motor, a versão ou o adaptador do estúdio, ou quando um quadro guardado está danificado. Se faltar espaço para gravar, o estúdio apaga essa pasta. Você também pode apagá-la sem perder nenhum projeto.

## Isolamento e limites de cada cena

O RAEA é um programa externo. Ele abre sem rede e só grava na pasta temporária da cena. Não lê seus projetos, contas ou documentos: além dos próprios arquivos e dessa pasta, enxerga apenas arquivos do sistema. O HyperFrames roda em uma página sem rede, dentro da proteção do Chrome.

- No Windows, o isolamento é o AppContainer do próprio sistema, em uma conta de aplicativo chamada `FrameAnything.Motores`. O estúdio dá a ela leitura da pasta do RAEA e escrita na pasta temporária da cena. O motor não consegue abrir outro programa. Nada disso pede administrador nem muda a segurança do Windows.
- No Linux, são o Landlock e o seccomp. Um programa aberto pelo motor herda as mesmas travas, e o envio direto de sinais a outros programas é bloqueado. O kernel precisa ser 6.2 ou mais novo, com Landlock ligado, como no Ubuntu 24.04.
- **Instalar e verificar** tenta escapar do isolamento antes de liberar o RAEA: ler e gravar fora da pasta, abrir outro programa e usar a rede. Se alguma tentativa der certo, ou se o sistema não oferecer o recurso, o motor fica desligado e os projetos seguem com o Cinetic.
- Preparar o desenho 3D é uma etapa à parte. Ela roda uma vez por versão, fora do isolamento, e só lê o código fixo do estúdio. Os dados da cena entram depois, já no isolamento. O resultado fica na pasta `.modelos`, ao lado do motor, e é refeito se for alterado.
- Cada cena pode usar até 4 GB de memória. O motor é encerrado se passar 60 segundos sem entregar outro quadro, se estourar o tempo previsto para a duração da cena ou se o disco ficar sem folga. No HyperFrames o limite sem quadro novo é de 90 segundos. **Cancelar** também encerra o motor. Os arquivos temporários são apagados nesses casos. Se o computador desligar no meio, a limpeza acontece na próxima abertura da gravação. Nada disso limita o tempo de resposta do chat.

## O que o estúdio verifica

- [HyperFrames 0.10.58](https://github.com/heygen-com/hyperframes/releases/tag/v0.10.58) vem do registro npm. O aplicativo confere a versão, o navegador, o Node.js, o FFmpeg, o FFprobe e os requisitos obrigatórios do diagnóstico. O preparo desliga a telemetria e a busca automática de atualizações da ferramenta.
- [RAEA 0.2.0](https://github.com/shinyobjectz/raea/releases/tag/v0.2.0) vem da distribuição oficial para Windows ou Linux x86-64. A prova confere o isolamento e depois usa Vulkan e um quadro local fixo de 320 × 180. Ela confere o tamanho e as cores do centro e do fundo. Esse quadro não utiliza conteúdo do projeto. No Linux ele exige glibc 2.39 ou mais nova (a do Ubuntu 24.04; o ensaio foi no Debian 13), `libasound2`, `libfontconfig1` e uma placa com driver Vulkan. O driver simulado do sistema é ignorado: sem placa, a prova falha em vez de desenhar pelo processador.

O catálogo do app fixa os pacotes, suas origens e somas de verificação. Os testes não executam scripts enviados no chat. Os arquivos de cada versão ficam fora dos projetos e da instalação do estúdio, no perfil do usuário. No Windows ficam em `%LOCALAPPDATA%\FrameAnything\motores`. No Linux ficam em `$XDG_DATA_HOME/FrameAnything/motores`, com padrão em `~/.local/share/FrameAnything/motores`.

A troca só é confirmada após a verificação. Uma interrupção mantém a versão anterior. Ao escolher **Retomar download**, o estúdio confere novamente os pacotes recebidos do HyperFrames. Para o RAEA, pede a parte que falta. Se o servidor não confirmar o intervalo ou o arquivo retomado falhar na conferência, o estúdio tenta baixar o arquivo inteiro. Só uma instância pode preparar o mesmo motor por vez, inclusive quando as cópias instalada e portátil estão abertas juntas.

O botão de atualização aparece quando o catálogo do aplicativo oferece outra versão. A opção de voltar depende de haver uma versão anterior no disco e aprovada nesse catálogo. Esta primeira entrega contém apenas uma versão de cada motor. A troca foi testada com duas versões reais num catálogo de teste, descrita abaixo.

## Verificação de 21/12/2026

No Windows, uma pasta vazia recebeu os dois motores pela API local. O HyperFrames passou pelo diagnóstico e o RAEA produziu o quadro de controle. O Windows registrou atividade 3D no processo do RAEA. Em perfis limpos neste PC, o teste com DirectX 12 excedeu o prazo. Com Vulkan, o quadro passou em verificações repetidas.

Em outro ensaio, a pasta de teste já continha um pacote oficial do HyperFrames e os primeiros 4 MiB do RAEA. O preparo retomado chegou ao diagnóstico aprovado em 87,76 s no HyperFrames e ao quadro verificado em 107,87 s no RAEA. O auxiliar removeu os downloads temporários de cada motor depois da aprovação. Esses tempos incluem a rede e a validação dos componentes. São medições deste PC.

Em 23/12/2026, um Debian 13 sem placa de vídeo instalou e verificou o HyperFrames, abriu o RAEA e recusou a prova dele por falta de suporte gráfico. No Windows, no mesmo dia, HyperFrames 0.10.57 e 0.10.58 e RAEA 0.1.17 e 0.2.0 passaram por instalar, atualizar, voltar e atualizar de novo, com queda no meio do download e arquivo corrompido, num catálogo de teste. O catálogo do app ainda traz só a versão atual de cada um. Faltam a prova do RAEA em um computador Linux com GPU e a comparação de iluminação entre a prévia e o render final em outras placas.

### Isolamento e quadro real em 23/12/2026

No Windows com placa e em um contêiner Debian 13 com kernel 6.8 e driver gráfico simulado, só para o ensaio, a prova de isolamento passou. A mesma prova reprovou um processo aberto sem isolamento. No Linux sem Landlock, o RAEA foi recusado e a instalação ativa não mudou. A arte isolada saiu idêntica à não isolada no Linux. No Windows, a 2D também, e a 3D variou no máximo 1 em 255 por canal. A cena mais pesada aceita, com 160 peças em 150 quadros, usou 0,8 GB de memória. Falta repetir o RAEA em um Linux com placa.

### Exportação com os três motores

A fila gerou um MP4 vertical de 15 segundos (1080 × 1920, 30 quadros por segundo, H.264 e áudio AAC a 48 kHz). A mesma arte de um relógio girou por cinco segundos em cada motor, na ordem HyperFrames, RAEA e Cinetic. O teste mediu o ângulo do ponteiro nos 450 quadros decodificados. O maior desvio foi de 0,30°. O som entrou no primeiro quadro de cada cena, inclusive nos cortes de 5 e 10 segundos.

O teste cancelou uma gravação durante a preparação, conferiu que a montagem continuava igual e que não havia entrega acessível, depois enviou um novo pedido. A gravação completa levou cerca de 82 segundos neste PC. Após reabrir a fila, a versão de cada motor opcional e sua cena continuavam no histórico. Esse ensaio cobre a animação vetorial de teste no Windows.

### Cenas 3D, decisão e revisão de câmera

Em uma pasta temporária no Windows, o Claude Opus 5.5 recebeu duas propostas sem nome de motor. O primeiro pedido gerou a escultura Prisma em cinco segundos de vídeo. O Opus escolheu RAEA 0.2.0 e entregou uma cena com quatro objetos. O arquivo tem 150 quadros e uma faixa de áudio silenciosa.

O segundo pedido, IRIS 50, teve duas cenas. O Opus escolheu Cinetic para a abertura vetorial de 2,5 s e RAEA para 5,5 s de metal, vidro e movimento. O ajuste posterior passou o campo de visão de 40° para 42°. A comparação das duas cenas confirmou que esse foi o único parâmetro alterado. O arquivo tem 240 quadros e som local. A resposta inicial levou cerca de 97 s, o ajuste 10 s e a gravação 52 s neste PC, descontando o preparo inicial.

Em um ensaio separado, uma composição de teste fornecida às ações do chat combinou HyperFrames, RAEA e Cinetic. A parte 3D contém 121 peças a partir de 17 definições. O MP4 de 10 s tem 300 quadros e uma faixa AAC de 48 kHz. Comparando a área central com três imagens de referência do RAEA, o erro absoluto médio ficou entre 5,36 e 6,46 por canal na escala de 0 a 255. A gravação levou cerca de 240 s nesta máquina. A autoria dessa montagem é do ensaio local.

Em uma revisão local de IRIS 50, a câmera começou de lado para separar visualmente o vidro, a estrutura e o anel de cobre. A troca usou apenas os campos da câmera da segunda cena. Os demais parâmetros da montagem e as amostras de áudio estéreo decodificadas permaneceram idênticos.

Os quatro vídeos foram lidos integralmente em 1080 × 1350, 30 fps, totalizando 930 quadros. O teste da mesa inspeciona a pintura local do 3D, a troca manual 2D, a trava de motor 3D, os saltos de quadro e o histórico de câmera. O piloto também permite uma revisão visual autorizada, descrita a seguir.

A cena espacial aceita até cinco luzes, 48 definições e 160 peças após repetições. As peças podem se encostar ou se atravessar: o RAEA avisa sobre isso como erro, e o gravador declara que é intencional. As formas disponíveis são caixa, esfera, anel, cilindro e cone. O comando `programar_cena` aceita `cena3d` com `motor: "raea"` e o motivo. Para reenquadrar um rascunho 3D, enviar só `id`, `cenaId` e `camera3d` com os campos que mudaram. A versão é conferida novamente. Os limites por programa e por montagem são 16 KiB e 96 KiB.

## Repetição dos testes de desenvolvimento

- `node scripts/qa-prisma.mjs "<motores>" "<novo.mp4>" --cenas "<roteiro.json>"` passa uma composição sintética pela API local, salva a prévia e grava sem usar uma conta. O roteiro define `formato`, `fundo` e uma lista `cenas` com título, duração, motor, motivo e arte. É preciso incluir ao menos uma cena 3D.
- Apenas com autorização para consumir a cota da conta conectada, substitua `--cenas "<roteiro.json>"` por `--usar-cota-claude` para Prisma ou `--usar-cota-claude lente` para o teste de IRIS 50 e sua correção. Esses ensaios conferem o modelo disponível e usam dados de projeto descartáveis. Os resultados criativos podem variar.

- `npm run test:motores-cena` testa a validação local dos adaptadores, dos tempos, do isolamento, dos limites de cada cena e da leitura de vídeos privados com entradas fictícias.
- `npm run build` seguido de `node scripts/qa-motores-cena.mjs "<pasta de teste dos motores>" "<novo arquivo.mp4>" --som --cancelar` exige as instalações verificáveis e uma placa compatível. O teste usa dados descartáveis. O ensaio também compara um quadro real de cada motor com o mesmo instante do MP4. A primeira opção adiciona um sinal em cada corte. A segunda testa o cancelamento e derruba o RAEA de propósito antes da gravação completa.
- `npm test` cobre a API local, os comandos de movimento, o diagnóstico e a conversa.
- `npm run test:pacotes` verifica as dependências e simula falta de espaço, interrupção, arquivo modificado, falha do quadro e retorno à versão anterior.
- `npm run test:interface` verifica a aba, a confirmação e o tratamento de falha, sem baixar componentes. `npm run test:producao` confere a primeira prévia no navegador com a IA de teste.
- `node scripts/qa-espera-pacote.mjs <pasta-app>` deve usar o Node do pacote e um estágio de teste. Mantém um processo de teste respondendo depois de 605 segundos e reconecta a interface de eventos. `--rapido` serve apenas para conferir o funcionamento do teste.

Os ensaios com o conector de teste não medem a latência nem a cobrança de um provedor real.

### Revisar a prévia com a IA

No piloto local (`--pilot`), quando uma produção de **Um pedido** chega à prévia com cenas de arte programada, você pode pedir uma revisão visual usando qualquer modelo sinalizado com **Revisão visual** no seletor do chat.

Para liberar a revisão visual, todas as condições abaixo precisam estar ativas:

- modo **Criar** ligado, sem a permissão **Somente leitura**;
- uma **conta por assinatura** conectada (acesso por chave de API/servidor não é aceito);
- conta e modelo escolhidos explicitamente no seletor, com o selo **Revisão visual** confirmado no catálogo atual (o modo **Automático** nunca envia imagens).

Se alguma condição faltar, o cartão mostra **Só conferência estrutural**, mantém apenas a checagem geométrica local do editor e nenhuma imagem é enviada.

**Provedores no código de integração atual:**

- **Codex, Claude, Gemini (Antigravity), Pi** e, exclusivamente no OpenCode, **`opencode/nemotron-3.5-super-vl-free`** (somente com login OAuth sem chave associada ao serviço) têm adaptadores de revisão visual condicionados ao catálogo da conta e ao suporte do conector.
- **Kiro, Grok Build e Muse Code** permanecem apenas na conferência estrutural.
- **Pi e OpenCode com rascunhos de outro provedor:** o chat comum do Pi e do OpenCode continua somente em texto, sem ferramentas de edição. Ainda assim, depois que um rascunho é criado em **Um pedido** por um provedor que edita campanhas (Claude, Codex ou Gemini), você pode selecionar um modelo compatível do Pi ou do OpenCode para revisar visualmente a prévia aberta.

**Passo a passo (Preparar → Confirmar envio → Comparar):**

1. **Preparar quadros (local):** escolha a cena de arte programada e clique em **Preparar quadros**. A placa NVIDIA captura localmente **de 1 a 5 quadros** (início, meio e fim da cena e, quando existirem, os dois lados dos cortes) em uma página isolada, sem rede. A captura aceita **somente arte gerada no estúdio**: rascunhos com arquivos locais, mídia privada, gravações de grupo, trilha de áudio ou dados de contato/endereços ficam bloqueados. Em cenas 3D, a luz, os reflexos e a transparência são uma aproximação WebGL 2 do editor; o resultado final depende do RAEA. Nada sai do computador nesta etapa.
2. **Confirmar envio (a cada envio, sem redirecionar):** confira as miniaturas capturadas e o quadro **Os quadros serão enviados para**, que exibe apenas o nome do perfil e do modelo escolhidos (sem e-mail, links ou chaves). Clique em **Enviar quadros e revisar** para autorizar o envio pela cota de chat da conta selecionada. **Cada envio pede uma nova confirmação**, inclusive em uma segunda rodada. Antes de transmitir, o estúdio reconfere a assinatura e o catálogo; se o modelo recusar, falhar ou perder a compatibilidade, a revisão para e **nunca redireciona** as imagens para outra conta, perfil ou provedor.
3. **Comparar:** a IA devolve um parecer curto e pode manter a prévia ou propor um único ajuste mínimo (mover, escalar ou mudar a cor de uma forma 2D, ou ajustar campo de visão e órbita da câmera 3D). Compare **Antes** e **Depois** no mesmo quadro. Se houver uma primeira proposta na tentativa 1, você pode clicar em **Revisar ajuste** e confirmar **Enviar quadros ajustados para a segunda revisão**. Se a segunda tentativa piorar os alertas de recorte ou falhar, a primeira proposta continua disponível para comparação.
4. **Aceitar ou reverter:** **Manter anterior** fecha a comparação sem alterar a prévia. **Aceitar proposta** altera apenas a prévia, sem salvar na campanha nem iniciar a gravação MP4. Mesmo depois de aceitar, você pode reverter antes de salvar clicando em **Descartar alterações** no cartão da produção. Interromper com **Parar**, perder a conexão ou trocar de conta, modelo, esforço, velocidade, permissão, modo ou revisão descarta os quadros preparados sem enviar nada além e preserva a última prévia confirmada.

**Limites e o que o estúdio protege:**

- Cada cena aceita **até dois envios**. Preparar a captura, cancelar antes do envio e falhar nas verificações iniciais do conector preservam as tentativas. O estúdio registra a tentativa quando começa a entregar os quadros ao conector, mesmo se a resposta falhar depois. A contagem continua ao reabrir a produção. Cada captura reúne de 1 a 5 quadros e agrupa imagens idênticas. A preparação expira após 10 minutos sem confirmação.
- **Proteção local do estúdio:** os quadros capturados ficam apenas em memória durante a sessão, não entram no histórico do chat nem são salvos como mídia do projeto. O conector roda isolado, em turno único e sem ferramentas, terminal, arquivos, histórico da conversa ou instruções personalizadas; se o provedor tentar acionar uma ferramenta ou trocar de modelo, o envio é interrompido e nada é aplicado.
- **Limites fora do estúdio:** ao confirmar o envio, os quadros da arte da prévia seguem pela sua conta de assinatura ao provedor escolhido e ficam sujeitos às políticas de privacidade e retenção desse serviço. O FrameAnything protege o que sai deste computador, mas não controla nem promete retenção zero nos servidores de terceiros.

**Como conferir em ambiente de teste.** Depois de `npm run build`, use `npm run test:revisao-visual` em um computador com NVIDIA e o ambiente do Cinetic. A captura é real e o parecer é simulado. Para ensaio manual com assinatura e a cena sintética, `scripts/qa-revisao-visual.mjs` aceita `--opus` ou `--real --ia=codex|gemini|claude --modelo=ID [--esforco=...]` (com `--refinar` para até duas chamadas reais e `--saida=PASTA` para salvar evidências locais da amostra).

**Registro histórico (21/12/2026):** no teste IRIS 50, a câmera da segunda cena começou em 16°. O Opus propôs 34° e manteve o ajuste ao rever os quadros. Os alertas de recorte nos três instantes da cena passaram de 6, 8 e 8 para zero. A primeira cena ficou idêntica. A restauração recuperou o plano original. Essa medição vale para os quadros amostrados da prévia.

### Conferência com seis modelos em 21/12/2026

Em cada conta, o primeiro teste pediu a leitura de uma palavra aleatória de seis letras. A palavra só aparecia na imagem. O ensaio verificou a ausência dela no texto enviado e exigiu que voltasse inteira na resposta. Os seis modelos acertaram. O teste usa apenas uma cena sintética e pode ser repetido com `node scripts/qa-visao-cega.mjs --real --ia=ID --modelo=ID` na conta autorizada.

Depois, cada modelo revisou a mesma objetiva IRIS 50, com a câmera deliberadamente fechada em 16°. Foram capturados o quadro 74, último da cena anterior, e os quadros 75, 157 e 239 da cena 3D. Na rodada completa de cada modelo, os três quadros da objetiva passaram de 6, 8 e 8 alertas de recorte para zero. Repetir o aceite manteve o resultado e desfazer recuperou o plano original.

| Conta e modelo | Esforço | Campo de visão proposto | Tempo do ensaio completo |
|---|---|---|---|
| Codex · GPT-6.3 Astra | Médio | 34° | 39,0 s |
| Antigravity · Gemini Neon | Alto | 36° | 47,4 s |
| Antigravity · Gemini Helium | Alto | 36° | 41,2 s |
| Claude · Opus 5.5 | Médio | 36° | 19,8 s |
| Claude · Sonnet 5.5 | Médio | 34° | 17,6 s |
| Claude · Fable 5.2 | Médio | 34° | 19,5 s |

São tempos de uma rodada por modelo nesta máquina, com captura local, dois envios, comparação, aceite e reversão. Os níveis de esforço diferem. A medição cobre o enquadramento em três instantes da prévia WebGL do editor. A iluminação e os reflexos do arquivo final dependem do RAEA.

As verificações iniciais encontraram uma resposta extensa e uma sessão com uso de outra família Claude. O pedido agora orienta um parecer curto. Na revisão do Claude, a [opção de título do terminal](https://code.claude.com/docs/en/env-vars) fica desativada e a família do modelo é conferida nas mensagens e no recibo da sessão. Uma resposta de família diferente é descartada. As seis rodadas completas da tabela foram executadas depois dos ajustes pertinentes a cada conector.

O Pi e o OpenCode passaram nos testes com respostas simuladas. No OpenCode também foram conferidos o suporte a imagens anunciado pelo programa, a seleção e o encerramento de sessão local, sem enviar uma imagem. O Pi estava desconectado e o OpenCode não oferecia um modelo elegível com a autenticação disponível. A prova de leitura pelos dois continua pendente.

### Relógios criados e revisados pela IA em 21/12/2026

O [ensaio do relógio](../scripts/qa-relogio.mjs) pediu a duas contas, com esforço alto, uma cena vetorial de cinco segundos, doze marcas e um ponteiro de cor exclusiva. O pedido indicava HyperFrames. Cada modelo consultou a biblioteca e definiu sua própria arte. O segundo pedido trocou apenas a cor do ponteiro. Desfazer recuperou a primeira versão. Repetir o salvamento gerou uma cópia e reabrir preservou a montagem.

| Modelo | Criação | Ajuste de cor | Análise de três imagens |
|---|---:|---:|---:|
| GPT-6.3 Astra | 71,2 s | 15,0 s | 16,0 s |
| Gemini Neon | 222,8 s | 31,7 s | 26,1 s |

Cada tempo é de uma rodada concluída neste computador. A criação e o ajuste vão do envio até o fim do turno no servidor. A análise vai da confirmação ao parecer, após preparar os quadros. Preparar o motor, consultar o catálogo inicial e gravar os vídeos são etapas separadas.

Em outro ensaio do Astra, a edição persistiu, mas a resposta falhou após 391 s. O ponto de recuperação continha a troca de cor e todo o resto estava intacto. Não foi possível identificar a causa dessa espera. O ensaio agora registra os tipos de evento e o código de saída do Codex sem guardar a resposta bruta.

Em [teste com a CLI 0.179.0](../scripts/qa-codex.mjs) e um servidor local que simulou uma queda de conexão, o Codex retomou a resposta sem repetir a consulta. O estúdio reconheceu a conclusão após o aviso de reconexão. Após uma recusa de edição, a mesma ferramenta precisa confirmar o resultado para o mesmo alvo no mesmo turno. Ajustar o formato não confirma uma mudança de duração. Uma recusa de consulta identificada pelo catálogo fica visível e não invalida as edições concluídas.

Na revisão, cada conta recebeu somente os quadros 0, 74 e 149 de sua arte, com autorização específica para o teste. Os pareceres avaliaram enquadramento e contraste. Para conferir o movimento entre os instantes, reproduza a prévia. A [inspeção do vídeo](../scripts/qa_relogio.py) mediu a posição do ponteiro nos 900 quadros dos seis MP4, em 9:16, 4:5 e 16:9. O maior desvio angular ficou abaixo de 0,063°. Seis buscas fora de ordem por arquivo devolveram os mesmos pixels da leitura contínua. Cancelar uma nova gravação durante a montagem manteve os seis arquivos originais idênticos, inclusive após reabrir o estúdio de teste.

### Gravação e proteção de mídia

Uma gravação de 15 segundos a 30 quadros por segundo combinou HyperFrames 0.10.58, RAEA 0.2.0 e Cinetic. A conferência verificou os 450 quadros, a ordem de rotação, o som nas trocas de cena e a reabertura. Em outro teste, uma gravação de grupo simulada manteve os números cobertos, o preço e o cupom visíveis e o áudio silencioso nos três formatos. O teste usou uma exportação intermediária da arte em MP4. Uma montagem que combina diretamente a programação de arte com mídia privada continua bloqueada.
