# Conversa com IA no AdStudio Local

Verificação em 14 e 15/12/2026, horário de Brasília, no Windows. A ramificação local `2026-12-14-conversa-ia-no-estudio` tem 15 commits a partir de `8330f77`. A versão final verificada é `b1ab385`. Mantive a ramificação principal e o GitHub como estavam.

## Como usar

Na pasta do projeto, `npm start` abre o servidor da versão compilada. Acesse http://127.0.0.1:3000/. Em **Estúdio → IAs deste PC**, confira a conta, escolha qual IA vem primeiro e revise as instruções. Use **IA** na barra superior para abrir ou fechar a conversa.

O servidor grava a campanha, os roteiros, o histórico e as preferências de IA em `dados/estudio.json`. Esse arquivo fica fora do Git. O botão de exclusão da conversa só executa a ação após a aprovação. O desfazer vale para a última operação e não fica disponível depois de reiniciar o servidor.

## Teste com as duas assinaturas em 14 e 15/12

Com autorização, usei a cota do Claude Code 2.1.346 e do Codex 0.177.3 em uma campanha de exemplo isolada. Registrei 17 execuções dos programas, nove do Claude e oito do Codex. Quinze retornaram respostas, incluindo as duas consultas iniciais que o diagnóstico rejeitou por engano. Interrompi as outras duas pelo botão **Parar**. Não usei chave paga nem alterei os logins. As duas contas continuaram conectadas por assinatura.

Cada tempo abaixo corresponde a uma execução no Chrome neste PC. Nos pedidos, medi do clique em **Enviar** até a resposta final. Os tempos de exclusão não incluem a decisão da pessoa. Em **Parar**, medi o cancelamento do turno e conferi se os processos foram encerrados.

| Operação | Claude Code | Codex |
| --- | ---: | ---: |
| Criar três roteiros de capacete e abrir o primeiro no editor | 14,605 s | 31,473 s |
| Pedir exclusão de AD-03 pela primeira vez | 7,138 s | 18,899 s |
| Repetir o pedido após recusar | 4,502 s | 15,306 s |
| Lembrar o último pedido | 3,479 s | 5,020 s |
| Parar uma resposta em curso | 0,249 s | 0,237 s |

- As duas IAs consultaram a campanha pela ferramenta `ver_estado` e retomaram a mesma sessão no pedido seguinte. Ambas mostraram texto e atividades em tempo real, criaram AD-06 a AD-08 com ganchos diferentes e abriram AD-06 no editor. Os seis roteiros passaram pelas verificações internas, sem bloqueios.
- Com o Claude, desfazer o lote restaurou as cinco variações iniciais. Com as duas IAs, recusar manteve AD-03, aprovar excluiu e desfazer restaurou. Ambas lembraram o pedido sobre AD-03. Não houve exceções de página ou erros HTTP nos fluxos observados.
- Abrir uma nova conversa limpou as mensagens. Depois dos testes do Codex, o reinício na versão compilada recuperou oito variações, oito mensagens e a prioridade escolhida. Nenhum processo dos turnos cancelados ou da ponte local ficou aberto.
- Para testar a troca automática, retirei a pasta do Codex da busca de executáveis apenas no processo de teste. Apareceu “Codex não está instalado. Vou tentar com Claude Code.” e o Claude respondeu “confirmado” em 3,005 s. Não foi preciso desconectar nenhuma conta.

### Falhas encontradas nas consultas reais

As duas consultas iniciais retornaram `Falha na resposta, na ponte ou na retomada.` apesar de as ferramentas funcionarem. O Claude respondeu “pronto.” e o diagnóstico exigia a palavra sem ponto. O Codex enviou ainda um aviso de andamento antes de consultar a campanha, que o leitor juntava à resposta final.

O diagnóstico agora aceita a palavra com ponto ou exclamação e rejeita texto adicional. O chat mostra o andamento do Codex ao vivo e guarda só a resposta final. Um aviso isolado já não conta como resposta concluída. Repeti as consultas e confirmei “pronto.” e “ok.” com a mesma sessão em cada programa. Acrescentei três testes para proteger esses casos.

### Verificação final da versão `b1ab385`

`npm test` passou nos 143 testes, sem falhas, cancelamentos ou testes pulados. `npm run lint`, `npm run build` e `git diff --check` passaram. O Vite manteve o aviso de tamanho do arquivo principal de 575,44 kB, com 179,65 kB compactados. Encerrei os servidores de teste. Apenas os tipos de eventos das quatro consultas de diagnóstico ficaram em `dados/sondagem`, fora do Git.

## Verificação inicial em 14/12 com respostas controladas na versão `7e79ffe`

| Verificação | Resultado |
| --- | --- |
| `npm test` | 140 aprovados, zero falhas, zero cancelados, zero pulados |
| `npm run lint` | Verificação de sintaxe concluída |
| `npm run build` | Compilação concluída. O Vite avisou sobre o arquivo principal de 575,44 kB, com 179,65 kB compactados |
| `git diff --check` | Sem erros de formatação |
| Programas e contas | Claude Code 2.1.346 e Codex 0.177.3 instalados. A consulta oficial de cada um reconheceu login por assinatura. A tela permitiu alterar a prioridade, conferir de novo, salvar e restaurar instruções |
| Chat no Chrome | Os dois executáveis chamaram as ferramentas locais com respostas de um servidor de teste. Cada fluxo criou AD-06 a AD-08 com três ganchos de capacete, mostrou as atividades, abriu o primeiro no editor e desfez o lote |
| Aprovação, sessão e troca de IA | Recusar preservou AD-03. Aprovar excluiu. Desfazer restaurou. Os programas retomaram as sessões. O estado simulado de conta indisponível acionou a segunda IA com aviso |
| Parar | Na repetição final dos dois fluxos, o Claude Code encerrou em 0,223 s e o Codex em 0,251 s. Nenhum processo acompanhado da IA ou da ponte permaneceu ativo |
| Persistência | O reinício recuperou oito variações, conversa e ordem. Uma edição confirmada resistiu ao encerramento imediato. Um arquivo truncado foi separado, preservando o conteúdo original |
| Editor | Dois campos alterados em 43,05 ms voltaram após recarregar. Troca de variação não misturou os textos. Queda do servidor e falha de disco mantiveram o texto para nova tentativa |
| Rede | A escuta padrão foi apenas em 127.0.0.1. O IP de rede do próprio PC não aceitou conexão. Em modo de rede, as oito rotas de IA verificadas retornaram 403 e o painel desativou Enviar |
| Bloqueador | O Edge carregou uma extensão temporária com regras de rede e ocultação de elementos. O teste confirmou que o filtro bloqueava o endereço antigo. Nove telas e três atalhos abriram sem erros ou alertas de console |
| Simulações | Conferidos no Chrome os avisos no saldo, na confirmação e no resultado do Higgsfield, na fila e na exportação individual. Renderização, clipes, Higgsfield e máscara de telefones continuam simulados |

## Problemas reproduzidos e corrigidos

| Falha observada | Resultado depois da correção |
| --- | --- |
| Duas edições rápidas descartavam o primeiro texto | A fila agrupa as mudanças e aguarda a gravação de cada variação |
| O servidor podia confirmar até 400 ms antes de escrever no disco | A confirmação espera a gravação. Na falha o servidor responde 503 e não inicia uma pergunta nova |
| Uma aprovação antiga podia excluir uma variação sem possibilidade de desfazer | A aprovação tardia ganhou desfazer próprio. No Chrome, uma falha de disco manteve o pedido aberto. A nova tentativa, a reversão e o reinício preservaram AD-03 |
| O histórico podia confirmar aprovar, recusar, desfazer ou limpar mesmo sem gravar | Os quatro casos retornam erro e permitem nova tentativa com o histórico anterior |
| Um valor inválido em `framework` provocava `toLowerCase is not a function` | O carregamento valida os tipos e preserva uma cópia dos dados recusados. Metadados de clipe inválidos são recusados antes da gravação |
| Parar podia deixar a consulta de login rodando | O cancelamento alcança também as consultas de versão e login feitas pelo turno |
| Perda de conexão com a ponte era tratada como prova de que a ação falhou | A resposta declara a incerteza e orienta conferir o estado antes de repetir |
| Interrupção da simulação deixava uma variação em 20% | O progresso parcial só existe na tela. Uma simulação antiga interrompida volta como rascunho |

## Decisões e limites

- Executei o plano em uma ramificação local. O extrator de tarefas precisou reconhecer os títulos em português. Isso só afetou a organização do trabalho.
- Separei edições manuais das ações da IA para proteger a digitação. Uma nova edição manual invalida o desfazer anterior. Navegar sozinho não habilita desfazer. A numeração continua depois de uma exclusão, podendo deixar intervalos.
- As instruções do estúdio são acrescentadas às do programa. As ações usam apenas a ponte local do turno. O Codex recusou chamadas na configuração inicial, por isso a autorização automática vale apenas para as ferramentas dessa ponte e a exclusão ainda depende da decisão na tela.
- Cada envio confere a conta de novo e pode levar mais tempo para começar. O modo de assinatura recusa login identificado como chave. A opção de cobrança por chave do Claude exige escolha explícita e configuração no servidor. Falhas das ferramentas não viram confirmação de sucesso.
- Preferi uma gravação local por alteração agrupada à confirmação antecipada. Dados incompatíveis ficam em um arquivo separado para recuperação. Uma evolução do formato exigirá rever essa validação.
- A primeira verificação usou respostas controladas, sem gasto de cota. A etapa posterior usou as assinaturas com autorização. Os tempos medidos representam os pedidos feitos durante o teste. Não medi o consumo exato da cota nem testei cobrança por chave.
- O teste de rede usou o próprio PC. A extensão temporária funcionou no Edge. No Chrome, a extensão de teste não carregou. Outras listas de bloqueio e um segundo aparelho não foram testados.
- Mantive o vídeo modular, a renderização real, a busca externa e outros provedores fora deste projeto. Quando o cancelamento acontece depois do início da resposta, o painel conserva o trecho e mostra “Resposta interrompida”. Se ainda não havia texto, aparece “Parei a pedido seu.”.
- Os dois arquivos pessoais foram retirados da versão local e preservados em `pessoal/backup-aistudio-2026-12-14/`. Conferi as cópias por SHA-256. O conteúdo antigo continua no histórico do Git e a cópia remota não foi alterada.
- Antes de compartilhar uma versão modificada, a seção 2 de [LICENSE.md](../../LICENSE.md) pede um vídeo que explique o repositório original, o canal e a autoria de Suavi, com a marcação @SidSuavi no YouTube.
