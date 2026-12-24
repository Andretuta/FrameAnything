# FrameAnything · mapa de funções e prioridades

Verificação de 18/12/2026, versão 1.0.5 de avaliação. [Guia de uso](GUIA-ADSTUDIO.md) · [Controles com arquivo e linha](CONTROLES-ADSTUDIO.md) · [Como instalar e conferir os pacotes](DISTRIBUICAO-ADSTUDIO.md).

## Qual botão entrega o vídeo?

Use **Gravar MP4** em Campanhas ou no Editor, ou **Salvar e gravar MP4** na montagem do chat. Acompanhe em **Estúdio → Gravações**. O arquivo vem da fila Cinetic. A ação **Simular exportação** serve para experimentar o lote. Ela só muda o estado da demonstração.

Para uma captura de conversa, marque **Grupo** ou coloque a captura na segunda posição de **Dupla**. Confira o disco, a cobertura e o arquivo baixado em cada formato. Em telas mistas, marque **Proteger também os outros vídeos e imagens**. [Passo a passo e limites](CINETIC.md#proteção-ao-gravar-uma-tela-de-grupo).

## O que cada área faz

**Verificado** indica uso no navegador, gravação local ou teste de servidor identificado na tabela. **Com conta** indica que o fluxo local foi exercitado com serviços de teste. **Simulação** identifica atalhos que devolvem exemplos. **Parcial** identifica uma função útil cujo alcance ainda é limitado.

| Área | Ação e resultado observado | Limites importantes |
|---|---|---|
| Conversa · `#/` e painel lateral | **Verificado.** Nova conversa, histórico, busca, fixação, título, anexos, rascunhos, seletor, perguntas contextuais, desfazer e troca de aba. A montagem permite comparar a proposta e aplicar edições. | **Com conta.** A geração de texto depende do provedor e do modo. As perguntas vêm das ferramentas da IA quando o provedor as suporta. Os testes de interface usam contas e mensagens fictícias. |
| Campanhas · `#/campanhas` | **Verificado.** Grade, tabela, filtros, busca, comparação, cancelamento de exclusão e operações da campanha. As variações ficam salvas em disco. | **Parcial.** As regras de revisão analisam campos do projeto. Aprovação no painel ou numa fila simulada não comprova aprovação de um anúncio pela plataforma, nem protege os pixels. |
| Editor · `#/ads/editor` | **Verificado.** Importar arquivos, ajustar texto e enquadramento, mudar a ordem e a duração das cenas, reproduzir e salvar. O gravador usa a montagem salva. | O navegador mantém as mídias originais. Uma referência antiga sem os bytes exige nova seleção. A prévia pode exibir o grupo original. Veja abaixo os controles de demonstração. |
| Estilos · `#/estilos` | **Verificado.** Filtros, guia, prévia, uso de arquivo, ensaio e retorno à edição. A aplicação preserva o acervo local. | A [galeria atual](DISTRIBUICAO-ADSTUDIO.md#galeria-da-montagem-atual) reúne 39/39 estilos com capa WebP pré-calculada e vídeo de cinco segundos. São 18 pacotes Motion e 21 receitas. A reprodução começa sem som. |
| Skills de vídeo | **Verificado.** Buscar, filtrar e consultar. O servidor do projeto encontrou 1.730 itens em 15 categorias. Os kits Cinetic e Cinetic Studio estão embutidos. | As condições de uso variam por item. Scripts importados são texto para consulta. O pacote limpo leva apenas os dois kits internos, sem clonar o acervo do dono. |
| Vozes · `#/vozes` | **Verificado.** Busca, favoritar, reabrir e vincular a um criativo. **Com conta.** Amostra da ElevenLabs e geração separada de narração mediante confirmação. | Nos perfis locais, a amostra usa a voz disponível no navegador. Vincular uma voz guarda a escolha. Para gerar o áudio é preciso pedir a narração. |
| Oráculo · `#/oraculo` | **Verificado.** Adicionar uma referência, editar a ficha, criar nota, recarregar e remover. Os dados persistem. | Links externos e fichas cadastradas dependem das referências fornecidas. A aba não monitora concorrentes automaticamente. |
| Regras · `#/aprendeu` | **Verificado.** Criar, pausar, recarregar, reativar e remover. As orientações ativas entram no contexto limitado da conversa. | Uma orientação escrita depende de interpretação da IA. A conferência de telefones do gravador é aplicada pelo servidor. |
| Higgsfield · `#/ads/higgsfield` | **Com conta.** Conexão, cotação, confirmação explícita e consulta de pedidos têm cliente próprio. A interface foi testada com respostas locais. | **Simulação.** O modo de exemplo tem saldo e clipes fictícios. Nenhum pedido pago ou nova autenticação foi feito nesta rodada. [Detalhes da integração](INTEGRACOES-MIDIA.md). |
| Provedores e instruções · `#/configuracoes` | **Verificado.** Estado das contas de teste, interrupção, troca, desconexão, seletor no chat e edição das instruções. Os pacotes trazem o executável Codex. | **Com conta.** O teste do binário confirmou a versão. Entrar na conta requer autorização no navegador. Outros provedores podem precisar do programa do fornecedor. |
| Estúdio e fila · `#/ajustes` | **Verificado.** Proporções, preferência de movimento, leitura dos dados de máquina e notas. Salvar a mistura persiste a preferência. | O perfil é informativo. O estúdio não instala drivers nem altera a máquina. As proporções são metas de planejamento. |
| Gravações · menu Estúdio | **Verificado em Windows.** Fila real, retomar envio, interromper, recuperar após recarga, assistir, baixar MP4 e mapa de cortes. A verificação inclui proteção, formato, quadros e áudio. | Precisa de espaço, navegador compatível e GPU NVIDIA com os recursos exigidos. Em caso de falha de privacidade, o material não fica disponível para baixar. A gravação completa em Linux segue pendente. |

## Botões de exemplo e respostas antigas

| Sinal na interface ou no código | Efeito real | Caminho para produção |
|---|---|---|
| **Simular máscara** e a prova de exemplo no Inspetor | `ocr-mask` altera os metadados de uma prova fictícia. | Importe a gravação na montagem, indique Grupo e use **Gravar MP4**. |
| **Simular envio de clipe** | `clips` registra o nome e os dados de exemplo. | Importe o arquivo de fato na cena ou arraste-o para o chat. |
| **Simular batida** e onda da faixa de demonstração | `detect-drop` consulta segundos e batidas cadastrados. A forma de onda exibida é ilustrativa. | Adicione a trilha real, ajuste o corte e ouça o resultado. Detecção automática em arquivos próprios fica no plano de melhorias. |
| **Simular exportação** | `render-stream` envia eventos de progresso de exemplo. | Use o gravador local em `/api/studio/gravacoes`. |
| Higgsfield em **Simulação** | `higgsfield/connect` e `higgsfield/generate` da campanha criam o estado de exemplo. | Em **Minha conta**, use o fluxo com cotação e confirmação. |
| Rotas antigas de compatibilidade | Em [server/api.js](../server/api.js), `login-ia`, `inteligencia/*`, `fila-unica` e `preparo/auto` contêm respostas pré-definidas. `vozlab/omnivoice/control` confirma sem iniciar um motor. `voz-motor/ritmo` usa valores fixos. `skills`, `sons` e `musicas` da API antiga retornam listas vazias. | Não usar esses retornos para atestar identidade, disponibilidade de um motor ou conteúdo da biblioteca atual. As rotas de provedores, mídia, gravação e skills do estúdio são independentes. |
| Nova prévia Motion indisponível ou tentativa de aplicar o perfil da máquina | As rotas antigas podem responder HTTP 501. | Consulte os exemplos instalados e o perfil somente para leitura. |

Os nomes curtos de rotas de campanha usam `/api/studio/`. As rotas antigas ficam em `/api/`. O [inventário gerado](CONTROLES-ADSTUDIO.md) cobre 100 módulos alcançáveis pelo aplicativo, com 553 declarações de controles em 51 arquivos. São 383 botões, 80 campos, 39 seletores, 13 áreas de texto, 21 links e 17 resumos expansíveis. Não apareceu controle sem ação aparente nessa verificação. Uma declaração pode representar vários itens na tela. Um evento ligado pode simular o trabalho, falhar em outro dispositivo ou depender de uma conta. **Não houve 553 cliques individuais.**

## Como conferir outra versão

Use projetos descartáveis. Não use a campanha em produção, contas do dono ou material privado em testes. As duas gravações de integração e o ensaio de leitura na GPU devem rodar em sequência.

Para gerar uma cópia pesquisável deste mapa, use `node scripts/relatorio-estudio.mjs "Mapa de funcoes.html"`, indicando um arquivo novo. O gerador confere o inventário e aproveita as tabelas de funções, limites, melhorias, pacotes e testes desta versão. O arquivo abre sem internet. A busca aceita palavras sem acentos.

| Comando para manutenção | Cobertura e resultado observado |
|---|---|
| `node scripts/mapear-controles.mjs --conferir` | Verifica se o relatório corresponde ao código. `npm run mapa` o atualiza. |
| `npm test` | 349 testes do servidor passaram. Cobrem também persistência, recusa de pedidos inválidos, privacidade, cancelamento e falha de gravação em disco. |
| `npm run lint` e `npm run typecheck` | Sintaxe e verificações de tipos passaram. Duas builds isoladas geraram os mesmos 88 arquivos de produção por SHA-256. |
| `npm run test:interface` | 11 telas em 1280 e 390 px passaram no axe e na checagem de largura. Fluxos de histórico, chat, anexos e Cinetic também foram exercitados em 320 e 768 px. O resultado não substitui teste humano com leitor de tela. |
| `npm run test:abas` | Cinco fluxos com alteração, recarga ou cancelamento em Regras, Oráculo, Vozes, Ajustes e Campanhas. |
| `npm run test:protecao` | 10 testes determinísticos de números, caracteres confundíveis, faixas, integridade da sequência, falha e equivalência de pixels. |
| `npm run test:telas-grupo` | 210 telas sintéticas no Windows. Sete escritas de telefone × cinco tamanhos × dois temas × três combinações de fonte e tratamento. Em 210 delas a faixa cobriu toda a linha e deixou livres preço e cupom. Inclui compressão JPEG e desfoque. |
| `npm run test:grupos` | MP4 de 2 s a 24 fps, com telefone em movimento e salto de um único quadro, temas claro/escuro, imagem, vídeo com áudio e tela dupla. Os pixels de 48 quadros em cada uma das três proporções foram conferidos por coordenadas independentes do reconhecimento. Telefone coberto, preço e cupom legíveis e áudio da fonte privada ausente. |
| `npm run test:cinetic` | Duas verificações com gravação do exemplo, retomada, reimportação, múltiplos formatos a 60 fps, som de entrada, pulso e silêncio. |
| `npm run test:pacotes` | Três testes offline, incluindo exemplos mínimos de arquivo Debian e portátil, caminhos, dados excluídos, modos, integridade do conteúdo, cache e leituras por blocos. |
| `npm run medir:protecao` | Compara implementações numéricas e mede o tempo isolado. [Resultados e plano](#desempenho-e-uso-de-rust). |

## Desempenho e uso de Rust

**Referência de rolagem contínua.** No teste vertical de 15 s com 360 quadros, a primeira entrega levou **111,9 s** a partir do botão. A etapa de gravação ocupou cerca de 89,4 s, a revisão do MP4 levou 16,1 s e as demais etapas somaram cerca de 6,4 s. O acompanhamento usa intervalos de aproximadamente 200 ms. O teste conferiu a faixa, o preço e o cupom nos 360 quadros e decodificou a faixa de áudio para confirmar silêncio digital. Uma gravação real pode levar mais ou menos tempo.

Para reproduzir em uma sessão de PowerShell com espaço para temporários, defina `$env:ESTUDIO_MEDIR_GRUPO = "15"` e rode `npm run test:grupos`. O gerador aceita também `30` ou `60`. Remova a variável de teste para retornar ao ensaio curto em três formatos.

**Onde o tempo foi gasto.** A segunda entrega, com cronômetros em uma cópia isolada do gravador, levou 114,21 s. A verificação independente dos 360 quadros e do silêncio passou novamente. O teste usou material sintético vertical de 720 × 1280, saída de 1080 × 1920 a 24 quadros por segundo e uma RTX 3060. A diferença entre as duas rodadas inclui a variação de carga e o custo dos próprios cronômetros.

| Fase na segunda execução | Tempo acumulado | Mediana por quadro | Percentil 95 |
|---|---:|---:|---:|
| Preparar e buscar o quadro no navegador, gerar PNG e transferir ao motor | 47,505 s | 141,473 ms | 201,637 ms |
| Ler e definir as faixas a proteger na origem | 25,680 s | 73,132 ms | 91,385 ms |
| Devolver e pintar as faixas opacas | 1,795 s | 4,110 ms | 11,841 ms |
| Capturar o quadro composto | 12,040 s | 32,847 ms | 39,288 ms |
| Restante da gravação, incluindo conversões e envio ao codificador | 4,299 s | — | — |
| Conferir o MP4 já comprimido | 16,699 s | — | — |
| Outras etapas até a entrega local | 6,192 s | — | — |

As primeiras cinco linhas somam 91,319 s de gravação. Dentro das duas leituras e do aquecimento, as 722 chamadas da preparação RGB com Rust somaram 2,058 s e o agrupamento de regiões somou 0,620 s. Esses tempos já estão incluídos nos totais. A prioridade é medir e reduzir o custo do caminho entre o vídeo e o motor. Reescrever o agrupamento em Rust teria pouco efeito neste caso.

**Teste de 30 s.** A entrega levou **224,10 s**. Os 720 quadros passaram no teste de cobertura, preservação do preço e do cupom e silêncio da fonte. A gravação levou 187,25 s e a revisão do MP4, 29,29 s. Dentro da gravação, a busca e a transferência de quadros consumiram 103,42 s. Desses, 98,12 s ocorreram na página e 5,30 s ficaram no caminho de ida e volta da chamada. Desenhar a imagem no canvas levou 22,41 s e produzir o PNG, 4,54 s. Portanto, substituir apenas a transferência de texto por binário deixaria a maior parte do tempo de preparação intacta.

### Comparação de duas fontes de 15 s

Em uma cópia isolada do teste, medi o intervalo da solicitação de tempo ao evento `seeked` de cada quadro. O primeiro arquivo usa a compressão padrão do teste. No segundo, o codificador da NVIDIA foi configurado para que cada imagem pudesse ser lida de forma independente. A cena reproduzida, a duração, a resolução e o pedido de proteção são iguais. A compressão muda os pixels, o tamanho e o reaproveitamento de resultados na memória.

| Medição dentro do navegador e do motor | Fonte habitual | Fonte com todos os quadros independentes |
|---|---:|---:|
| Quadros-chave de origem, verificados com ffprobe | 2 de 360 | 360 de 360 |
| Tamanho do arquivo de entrada | 678.284 bytes | 3.890.320 bytes |
| Localizar as 360 imagens no vídeo | 29,861 s | 0,619 s |
| Desenhar as imagens a serem analisadas | 11,072 s | 4,477 s |
| Converter em PNG e texto | 2,334 s | 2,512 s |
| Comunicação entre página e motor | 2,639 s | 2,887 s |
| Tempo completo do clique até a entrega, incluindo a revisão | 110,79 s | 71,83 s |
| Repetição no gravador sem cronômetros internos | 111,27 s | 68,05 s |

A queda de aproximadamente 35% no tempo total pertence a esse par de testes. Os dois preservaram preço e cupom, ocultaram o telefone nos 360 quadros e entregaram silêncio na faixa privada. O ensaio começou com duas fontes já preparadas. A segunda ocupou 5,74 vezes o espaço da primeira. A conversão de uma gravação real teria custo de tempo e disco, e poderia alterar a legibilidade dos números. O produto continua usando a fonte fornecida pelo usuário. A primeira hipótese a testar é a leitura sequencial, mantendo a busca pontual para cortes, saltos e repetição de trechos.

Na repetição com o código normal do gravador, a redução foi de 38,8%. A verificação independente dos 720 quadros das duas saídas e do silêncio passou. Esses dois pares de medidas orientam o próximo experimento e não permitem prever o resultado em outra gravação.

Para repetir o comparativo sem cronômetros internos em uma janela nova de PowerShell, rode os comandos a seguir na pasta do projeto. Eles geram mídia sintética temporária. A leitura com `ffprobe` confirma quantos quadros-chave a placa gerou.

```powershell
$env:ESTUDIO_MEDIR_GRUPO = "15"
try {
    foreach ($intra in "0", "1") {
        $env:ESTUDIO_MEDIR_INTRA = $intra
        npm.cmd run test:grupos
        if ($LASTEXITCODE) { throw "Falha no teste de gravação." }
    }
} finally {
    Remove-Item Env:ESTUDIO_MEDIR_INTRA, Env:ESTUDIO_MEDIR_GRUPO -ErrorAction SilentlyContinue
}
```

### Custo da leitura e do preparo de pixels

No PC testado, com uma RTX 3060 de 12 GB, a geração do exemplo de grupo em três formatos levou **31,73 s** no projeto. Os tempos variam com inicialização da placa, mídia e cache. Acompanhando outra execução, de 30,58 s, os três períodos de gravação somaram cerca de 13,7 s e a releitura dos MP4 somou cerca de 9,3 s. São diferenças entre mudanças de etapa observadas, não tempos exatos de cada função.

No preparo de um quadro RGB de 720 × 1280, foram 40 amostras por método após aquecimento, em ordem variável. A saída de cada método foi comparada com a referência numérica.

| Etapa | Mediana | Percentil 95 |
|---|---:|---:|
| NumPy com expressão e temporários | 20,749 ms | 23,001 ms |
| NumPy com escrita por canal | 3,110 ms | 3,682 ms |
| Função nativa em Rust | 0,970 ms | 1,169 ms |

A biblioteca [texto.rs](../nativo/texto.rs) reduz a preparação de pixels em cerca de 3,2 vezes frente à versão NumPy por canal. O ganho se refere só a esta operação. O [carregador](../server/motores/cinetic/pixels.py) faz uma prova de equivalência e pode usar NumPy se a biblioteca faltar ou divergir. Na VPS, a biblioteca Linux produziu 387.528 valores float32 idênticos bit a bit em 60 casos. O agrupamento de regiões levou cerca de 2,14 ms de mediana no cenário sintético. Para decidir o próximo uso de Rust, medir o custo em uma gravação com muitas mensagens por tela. Mantenha interface, integrações e fila no código atual.

## Próximas implementações e critérios de aceite

| Ordem | Situação | Entrega proposta | Quando considerar pronta |
|---|---|---|---|
| 1 | Implementada e verificada em Windows | Máscaras locais, áudio protegido, revisão do MP4 e bloqueio de risco residual. | Manter os testes de telas e formatos a cada mudança do motor. Ampliar o conjunto com exemplos autorizados e anonimizados de rolagem, notificações e texto pequeno. |
| 2 | Pendente | Revisão visual de privacidade antes da exportação. | Exibir no editor as faixas reais e permitir marcar uma região em várias cenas. A prévia deve coincidir com o MP4 mesmo sob zoom e recorte. |
| 3 | Pendente | Projeto portátil com originais opcionais. | Abrir em outro perfil, reconectar mídia por hash, recuperar a montagem e gravar de novo. O arquivo deve excluir sessões, chaves e mídia de outras campanhas. |
| 4 | Parcial | Medições locais por etapa em vídeos de 15, 30 e 60 s. | Medir busca de quadros, transferência de imagem, leitura, composição, codificação, verificação e uso de memória. Comparar três repetições no mesmo hardware. Manter a verificação de todos os quadros. |
| 5 | Teste inicial concluído | Acelerar o acesso aos quadros. | Comparar decodificação em sequência e cópia temporária com quadros independentes. Contar o tempo de preparação e o espaço usado. Exigir sincronização em cortes, rotação e vídeos de taxa variável, com a mesma cobertura do original em todos os quadros. |
| 6 | Pendente | Retirar dependências de respostas simuladas na produção. | Levar a ação de clipe à importação da cena, detectar a batida em áudio real e reunir as ações de produção na fila MP4. Preservar o modo de demonstração identificado. |
| 7 | Parcial | Preparar distribuição pública. | Validar Linux gráfico com NVIDIA, cofre e conta de teste. Exercitar instalação, atualização e remoção em máquinas limpas. Conferir assinaturas, licenças e avisos antes de distribuir. |

A lista é de acompanhamento técnico. Não há coleta remota de uso nem envio de mídias para fazer as medições.
