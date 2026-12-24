# FrameAnything · de um pedido a um corte editável

**Plano para decisão e execução | 19 dez 2026 UTC | Base 1.1.0 · `f1061e8`**

O primeiro resultado que vale demonstrar é uma pessoa escrever uma vez, assistir à prévia, trocar só a segunda cena e decidir se salva e exporta. A mesma composição precisa voltar depois de fechar o aplicativo. Esta entrega cobre os blocos **03, 02 e 01**. A entrega autônoma de qualquer vídeo ainda depende de mídia, áudio, revisão e autorização de exportação.

| Plano de ação | Resultado para quem cria | Primeira prova |
|---|---|---|
| [03 · Programador visual](../plans/2026-12-19-03-programador-visual.md) | A IA desenha e anima um objeto que não existia entre os seis desenhos originais. | Vinil com sulcos, etiqueta e reflexo em movimento, feito de formas. |
| [02 · Skills aplicáveis](../plans/2026-12-19-02-skills-aplicaveis.md) | A pessoa escolhe uma técnica ou aceita a escolha da IA. O chat indica o que mudou. | Foco no horário da segunda cena, sem mexer no primeiro corte. |
| [01 · Diretor criativo](../plans/2026-12-19-01-diretor-criativo.md) | O pedido vira direção, roteiro por cena, proposta e um ponto de retomada. | Reabrir, ajustar e salvar uma única vez, sem perder a campanha. |

**Recomendação.** Ler na ordem 03 → 02 → 01. Para construir, começar pelo contrato e pela recuperação de 01, desenvolver os dois motores puros de 03 e 02 em paralelo e conectar cada um por vez. A numeração dos blocos segue as funcionalidades da conversa. Na lista antiga de fases, ambiente visual era a fase 2 e skills a fase 3.

## Demonstração de aceite

> Crie uma vinheta de seis segundos para Noite Orbital. Mostre um disco de vinil girando com etiqueta laranja. Aos três segundos revele “Hoje, 20h” em foco. Prepare 9:16 e 4:5 a 30 fps. Sem narração e sem gastar créditos de mídia.

> Create a six-second promo for Noite Orbital. Spin a vinyl record with an orange label. At three seconds bring “Tonight, 8 PM” into focus. Prepare 9:16 and 4:5 at 30 fps. No voiceover or paid media.

1. No chat principal, escolher **Create → One prompt** ou **Criar → Um pedido**. O modo é opcional. A lateral compartilha a mesma sessão e os mesmos controles.
2. Com provedor compatível, um envio basta até a prévia. O diretor apresenta a ideia, as duas cenas, o áudio desligado e os formatos. Não perguntar de novo duração, público ou material se uma hipótese simples basta. Se o pedido exige um arquivo ausente ou uma decisão real, usar o cartão da IA e preservar o que já foi decidido.
3. O cartão mostra fatos concluídos e erros. Cada etiqueta de skill identifica a origem e a alteração. A primeira cena tem um disco original, a segunda mantém o motivo e traz o texto pedido. Há 90 quadros por cena. Os quadros 89 e 90 ficam em lados diferentes do corte. A troca de formato usa o mesmo corte e preserva a área legível.
4. Pedir “Mude só o horário para 21h”. Comparar antes e depois. Cena 1 idêntica, total de 180 quadros, duas proporções preservadas. Descartar retorna à proposta anterior. Salvar cria uma cópia uma única vez. Uma aprovação só vale para a versão vista.
5. Interromper depois da primeira operação válida, reabrir, trocar de provedor e retomar explicitamente. Só o trecho pendente exige novo trabalho. Nenhuma retomada inicia geração paga, nova rodada de IA ou gravação sozinha.
6. Depois de salvar e confirmar a gravação na tela, o Cinetic entrega dois MP4, 1080×1920 e 1080×1350. A fila valida duração, privacidade e arquivos. Sem GPU compatível o cartão informa o bloqueio e preserva a prévia. Mostrar “entregue” exige os dois arquivos verificados.

O caso reduz uma cena de referência do Orbit a uma prova de seis segundos. O filme Orbit completo e a complexidade 3D de FOILRUSH ficam como metas posteriores. A cota do provedor de conversa continua sujeita ao plano da pessoa mesmo com zero geração de mídia.

## Evidência da base existente

Verificação local no Windows, Node 25.4.0, antes de qualquer alteração de produto. As contagens são da base e servem para comparação. O CI usa Node 24.

| Verificação executada | Resultado | Limite |
|---|---|---|
| `npm test` | 423 aprovados, 0 falhas, 1 pulado | O teste de permissão exige POSIX sem root. |
| `npm run test:interface` | Cenários completos passaram em servidor descartável | Inclui 12 telas a 390 px, teclado, edição, histórico, contas de teste e troca de idioma. |
| `npm run test:abas` e `npm run test:fluidez` | As abas passaram. Em três rodadas houve um envio, uma conexão e os 480 fragmentos íntegros por rodada. | A fluidez inicial apresentou variação, detalhada abaixo. |
| `npm run test:pacotes` | 10 aprovados, 1 pulado | O caso de GnuPG exige Linux. Não instala o produto. |
| `npm run lint` e `npm run typecheck` | Saída 0 | Sintaxe e tipos. |
| `node --test showcase/timeline.test.mjs` | 8 aprovados | Verifica a apresentação e a linha do tempo, sem gerar MP4. |
| Ensaio em memória usando `criarPrevia2D`, `prepararProposta`, `salvarVideo` e `preparar` | 2 cenas × 3 s, foco só em c2, 180 quadros, nenhum bloqueio na ficha. A campanha permaneceu idêntica antes do aceite e após uma falha simulada de gravação no disco. | Foram usados os desenhos atuais. O teste parou na ficha e não produziu arquivo. |

**Provedores.** Um ensaio em memória com os três nomes propostos confirmou que o adaptador do Gemini autoriza uma vez a ação presente no turno e rejeita a ausente. O leitor de eventos do Claude aceitou os nomes da ponte e bloqueou uma ferramenta externa. Os argumentos do Codex exigiram a ponte do estúdio. Essa é uma verificação local de contratos. Não houve autenticação ou chamada real aos modelos pelo aplicativo. Provedores de texto continuam oferecendo orientação e, quando suportado, perguntas. Eles não devem exibir uma montagem como concluída sem um recibo da ferramenta.

**Ensaio de compatibilidade.** Em pasta temporária, o catálogo encontrou só as duas skills integradas, ambas com status livre. Rodei as combinações dos cinco efeitos existentes com os dois formatos do caso de aceite. Nas dez, a primeira cena permaneceu idêntica, o erro de disco simulado foi revertido e a ficha do Cinetic indicou 180 quadros. A nova geometria só foi inserida na cópia em memória para testar a recusa do leitor anterior.

**Atraso no início da resposta.** No teste sintético de 55 teclas, o tempo que cobre 95% das entradas até o segundo quadro foi de 433, 284 e 392 ms em três rodadas. No trecho posterior, com 24 teclas por rodada, foram 11 ms nas três. A mediana inicial variou de 6 a 11 ms. O teste verifica integridade e relata tempos, sem limite de aprovação por latência. Não atribuir a causa ao React, ao render, à IA, ao Rust ou ao computador sem medir cada trecho.

**Risco reproduzido.** Em uma cópia em memória, acrescentei `composicao` a uma cena. `dadosValidos` aceitou a campanha e `montagemValida` recusou a montagem. Na versão 1.1.0, `abrirVideo` respondeu 409 e a ficha impediu a gravação. Uma versão antiga pode conservar o arquivo sem saber editá-lo. Por isso o leitor chega antes do escritor, e introduzir motion novo em vídeo antigo exige salvar uma cópia. Ao voltar à 1.1.0, o original continua legível. Os cortes com composição exigem o leitor compatível. Antes de voltar de versão, fazer cópia verificada dos dados. Um salvamento pela 1.1.0 pode descartar o novo ponto de retomada que ela desconhece.

**Pontos que já existem.** A proposta em loja privada está em `server/revisaoVideo.js`. `server/conversa.js` guarda dez propostas recentes e encerra o turno sem publicar a proposta em caso de erro. `server/motores/plano.js` gera a ficha e exclui notas. `Quadro` atende editor e compositor de exportação. `server/ia/skills.js` já consulta técnicas. `server/motores/fila.js` continua dono da gravação. Reutilizar essas fronteiras elimina uma segunda linha do tempo e uma segunda fila.

## Global Constraints

- Manter Node 24 e Python 3.13 no CI do Windows e Linux, sem dependência nova em produção nesta primeira entrega.
- Manter inglês por padrão e pt-BR selecionável. Usar `.st-*`, `/api/studio/*`, teclado e movimento reduzido.
- As chaves `direcao`, `skills` e `motion` vêm do servidor, independentes e desligadas por padrão. Desligar criação preserva leitura, cópias anteriores e entrega existente.
- Um pedido usa o provedor escolhido e o fluxo de eventos do chat. Um turno por vez, até 10 minutos. Cada ação nova da ponte termina em até 15 segundos, sem esperar por uma renderização.
- Validar no servidor a entrada, a permissão e o alvo em cada chamada. Modo de rede, token vencido e leitura não permitem escrita. Código de terceiros fica inerte.
- Uma proposta só altera o rascunho privado. Salvar, aprovar, gastar créditos de mídia, gravar MP4 e publicar são decisões distintas. Nenhuma nasce de uma resposta de briefing.
- Nunca expor ao modelo arquivos locais, mídia bruta de grupo, segredos ou caminhos. Preservar proteção de telefones, verificações do Cinetic e fila única de GPU.
- Testes automáticos usam dados descartáveis, IA simulada e rede externa desativada. Não enviar ao GitHub, publicar ou usar contas reais como parte destes passos.
- Incluir toda nova dependência de execução do servidor em `FONTES` de `scripts/distribuicao/montar.py` no mesmo passo em que ela surge.

## Contratos comuns

Os nomes desta seção são propostas de implementação. Os exemplos de teste nos três planos usam `node:test`, `node:assert/strict` e módulos ES. Cada teste importa do caminho informado na tarefa. Os testes de navegador usam o Playwright Python existente. As tarefas de código incluem testes e commits futuros. Estes documentos não executam esses commits.

### Abertura gradual

`criarApiRouter(store, opcoes)` conhece `opcoes.recursosProducao` apenas no servidor. `recursosProducao(valor)` produz o objeto congelado `{direcao:boolean, skills:boolean, motion:boolean}`. Só o valor booleano verdadeiro ativa. O navegador lê `estado().recursosProducao`, sem autoridade para escrever nele. Começar com a injeção no servidor descartável do QA. Uma compilação piloto pode ligar valores em um único ponto no servidor após os testes. O usuário nunca precisa rodar um script.

- `direcao` habilita o modo opcional `producao:true` em `POST /api/studio/chat` no modo `Build`. A IA recebe `planejar_producao`, as leituras já permitidas e os ajustes privados. O envio comum preserva suas capacidades. Com a chave desligada, o chat continua criando propostas 2D pelo caminho atual.
- `skills` adiciona `skills?:string[]` ao envio e disponibiliza `aplicar_skill`. Em uma instalação limpa, `cinetic-studio` integrado pode ser escolhido automaticamente no modo de produção mesmo sem anexo. Ids externos exigem seleção, conferência da licença e uma operação local revisada. O catálogo inteiro continua consultável segundo as regras existentes.
- `motion` disponibiliza `programar_cena`. Leitura e reprodução de dados já escritos independem dessa chave. O plano de movimento é um programa de dados. A execução usa código local do produto. Somente as instruções do estúdio têm autoridade.
- Os dois últimos comandos podem aparecer na lista inicial de um turno apto a criar rascunho. A lista enviada ao provedor é estática. O servidor também valida no instante da chamada que já existe uma proposta, o id é o mesmo e a habilidade ou formato continuam válidos. Nunca usar a simples presença do nome na lista como autorização.
- Em `Build` comum com um item selecionado para edição direta, exigir “Revisar no chat” antes de usar operações experimentais. Em `Ask`, `Plan`, briefing e acesso de leitura, somente consulta. Provedor sem ferramentas pode sugerir um roteiro ou usar um trecho liberado. O estúdio explica o que ficou por realizar.

### Limites propostos para o primeiro ciclo

| Dado | Contrato |
|---|---|
| `EntradaEdicao` | Retorno de `criarPrevia2D` ou `prepararProposta(...).resultado()`. Exatamente `id, versao, nome, plano, tempo` e `ponto` opcional. O recibo, a direção completa e os anexos ficam fora deste objeto. |
| `Plano` e `Cena` | Montagem existente v1, até 30 cenas de 0,5 a 180 s cada, 24, 30 ou 60 fps. Um formato principal e até três saídas distintas entre `9:16`, `4:5` e `16:9`. O primeiro formato é o principal. |
| `Direcao` | Conceito, público, arte, tipografia, câmera, ritmo, áudio, paleta, recursos, hipóteses e teto de créditos de mídia igual a zero. O roteiro por cena vive no plano. `nota` serve para direção local, até 500 caracteres. |
| `Programa` | `{v:1, formas:Forma[]}` por cena. Até 32 formas e 16 chaves de tempo por forma, 16 KiB por programa e 96 KiB somados. Apenas arte independente. O texto passa pelos campos de legenda originais. |
| `Vinculo` | `{id,nome,licenca,revisao,operacoes}`, no máximo 3 por mensagem. A lista `plano.skills` permanece sob responsabilidade da receita. |
| `Producao` | Um registro versionado por conversa ativa, com a última entrada confirmada em disco e até uma comparação anterior. `producaoId` é o id da primeira resposta. Revisões crescentes, fases, formatos, direção, vínculos e recibos sem dados privados. Limite de 512 KiB de JSON UTF-8 por registro. |

### Ordem de execução e responsabilidade

| Etapa | Trabalho que pode avançar | Quem decide se passa |
|---|---|---|
| 0 · Base | Registrar o commit, medir a cauda de latência da digitação inicial, rodar os testes da tabela, criar os cenários com IA falsa, bloquear escrita por padrão. Primeira tarefa de 01. | Coordenação confere os oito estados das três chaves. |
| 1 · Em paralelo | 01.2–01.3 no plano e recuperação, 03.1–03.2 no programa e relógio, 02.1–02.2 no catálogo e funções puras. | Fable revisa o estado, Helium os quadros, Neon as permissões e o uso das técnicas. |
| 2 · Primeira entrega | 01.4–01.6 com os seis desenhos já suportados. Provar pedido, rascunho, salvamento e recuperação antes de acrescentar uma forma. | Sonnet entrega código com testes. Coordenação confirma que o modo comum ficou intacto. |
| 3 · Integração controlada | 03.3–03.4 entregam leitor e prévia. Habilitar 02.3–02.5 primeiro no servidor de teste e só então 03.5–03.6. | Revisor diferente de quem escreveu verifica cada alteração compartilhada. |
| 4 · Ensaio completo | 01.7 liga os três blocos no perfil descartável. Executar a demonstração, simular interrupções e homologar a saída real em máquina compatível. | Só avançar após o relatório registrar cada resultado e cada caso pendente. |

**Divisão combinada.** Claude Fable 5.2 orienta orquestração, persistência e reversão. Claude Sonnet 5.5 converte os contratos em código e testes na execução futura. Gemini 4 Neon em high verifica as técnicas, a experiência no chat e os dois idiomas. Gemini Helium em seu modo disponível verifica geometria, isolamento e equivalência dos quadros. A coordenação resolve conflitos, integra e confere os testes. Esses modelos ajudaram a preparar o plano. O produto usa a IA selecionada pelo cliente, sem disparar quatro assinaturas por vídeo.

**Caminho crítico.** A entrega visual pode avançar com a biblioteca opcional desligada. A conexão das ações vem depois da primeira prova de recuperação. A etapa 03.7 é um laboratório separado para a fase 4. Ao todo são 18 tarefas do primeiro ciclo e uma do laboratório.

**Um responsável por vez** em `server/acoes.js`, `server/conversa.js`, `server/revisaoVideo.js`, `server/api.js`, `scripts/distribuicao/montar.py`, arquivos de idioma e `scripts/qa-interface.*`. Os módulos puros podem ser preparados em paralelo. Se dois passos exigirem registrar módulos no empacotador, a coordenação serializa esse trecho antes de integrar cada commit. Testar cada mudança em uma base atualizada. Não alterar o fork anterior, a página pública ou os projetos reais.

### Decisões que protegem o projeto

- **Ponto de recuperação.** O registro opcional `producao` acompanha a conversa ativa e seu arquivo por conversa. O salvador existente escreve uma unidade coerente. Um registro opcional incompatível é isolado e exibido como indisponível, preservando a conversa e a campanha. Nunca invalidar `estudio.json` por esse campo. Rascunhos confirmados em disco não dependem das oito últimas mensagens, de uma sessão de provedor ou das dez propostas em memória.
- **Atomicidade.** Uma mudança candidata só vira ponto de recuperação depois de validada e salva. Falha de disco mantém o último ponto durável. A confirmação de salvamento associa o id da variação ao registro na mesma escrita da campanha. Retentativa com a mesma chave devolve o primeiro recibo. Conteúdo diferente sob a mesma chave gera conflito.
- **Permissões.** A definição da ferramenta valida entradas com Ajv. A conversa confere o estado do turno e a loja privada. Nenhuma ação nova usa `tipo:"confirmar"`, reservado pelo histórico atual à exclusão. Ações de rascunho não podem marcar a campanha como editada. Somente o resumo público chega à trilha, sem instruções internas da IA.
- **Formato e licença.** Catálogo grande é opcional. `cinetic-studio` integrado e revisado habilita os cinco efeitos já existentes. Uma ficha liberada para leitura não habilita automaticamente operações. Uma skill local ausente impede novo uso, porém uma composição já materializada continua reproduzível.
- **Relógio e proteção.** O compositor e o editor usam `Quadro` e o mesmo cálculo por quadro. A primeira versão limita programas a montagens de arte. Cenas de grupo, telas, vídeos e duplas continuam no caminho atual. Rejeitar a combinação nos dois sentidos e antes de salvar. Não afrouxar nenhuma proteção para aprovar a demonstração.
- **Compatibilidade.** Liberar a leitura antes de ativar a escrita, preservar as cópias anteriores e recusar gravação com recursos ilegíveis. Não converter vídeos em lote. Para experimentar um programa em uma montagem já salva, criar primeiro um rascunho novo independente. Essa decisão corrige a hipótese de que um campo opcional seria transparente ao leitor 1.1.0.

## Como decidir se pode entrar na beta

| Área | Critério bloqueante | Evidência a guardar na futura execução |
|---|---|---|
| Regressão | Casos anteriores verdes, nenhum teste silenciado ou pulado a mais sem justificativa por plataforma. | Commit e relatório dos testes por sistema e combinação de chaves. |
| Pedido único | 10 de 10 execuções com provedor simulado por idioma entregam proposta válida em um envio, sem perguntas fixas. | Roteiro, atividades, revisões e contagem de gravações. |
| Provedor real | Após autorização, 3 tentativas por conector anunciado com ferramentas, sem mídia paga. Registrar falha de cota separadamente. | Não anunciar o conector para esse fluxo enquanto não entregar a proposta correta nas três tentativas. |
| Tempo de resposta local | Medir 30 amostras após 5 aquecimentos em hardware registrado. Meta inicial de até 100 ms no p95 para compilar o exemplo e de até 33,3 ms por quadro em prévia a 30 fps. | Comparar com o mesmo projeto sem efeitos e com a base. Separar espera do provedor, processamento local e GPU. |
| Vídeo | 180 quadros nos dois arquivos do exemplo, revisão idêntica à aprovada, conferência Cinetic válida e sem exposição de dados pessoais. | Relatório da fila, tempo de exportação, imagens de controle e análise do arquivo final. |
| Recuperação | Cancelamento, queda, versão divergente, disco cheio e duplo clique nunca duplicam a variação, o gasto ou a entrega. | Testes com falhas simuladas, reabertura no programa atual e leitura pela versão anterior. |
| Instalação | Windows e Linux em instalação limpa sem catálogo pessoal. | Build, importação dos módulos permitidos e abertura offline. Testes de GPU ficam separados do CI sem placa. |

Em cada integração rodar `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:pacotes` e os testes da tarefa. Ao unir os três, incluir `npm run test:abas`, `npm run test:fluidez` e `npm run test:interface`. Usar a matriz atual em `.github/workflows/ci.yml` quando houver autorização para enviar. Reservar `npm run test:cinetic` e `npm run test:grupos` para ambiente compatível, em série, com material sintético. Não abrir Linux no PC do dono. Falta de GPU, de conector ou de máquina Linux é pendência explícita de homologação.

**Recuo.** Suspender a chave do bloco afetado, cancelar só o turno que usa a novidade e manter leitura e recuperação. Se o defeito for do leitor, voltar ao último leitor compatível, restaurar dados apenas a partir de cópia verificada e sem sobrescrever alterações posteriores. Verificar uma montagem antiga, o chat, a biblioteca, o cartão de aprovação e uma entrega anterior. Nunca considerar o rollback do binário uma restauração dos dados.

## Depois dos três blocos

| Próxima etapa | Dependência e entrega mínima | Condição para avançar |
|---|---|---|
| 4 · Remotion e HyperFrames | A prova isolada de 03 aceita programas de dados. Implementar um adaptador por vez e devolver quadros ou clipe local conferido. | Mesmo exemplo, custo e licença documentados, execução limitada e sem acesso ao projeto. |
| 5 · Materiais | Consultar acervo próprio primeiro. Distinguir referência de mídia utilizável. Registrar origem, licença e consentimento de geração em Higgsfield. | Sem origem ou licença válida, manter a pendência na cena. Nenhum gasto implícito. |
| 6 · Áudio | Narração, trilha e efeitos sincronizados por quadro. Reusar a cotação e autorização do ElevenLabs. | Uma aprovação por operação, falha recuperável e mixagem verificada no MP4. |
| 7 · Revisão visual | Prévia e quadros de controle, leitura de títulos, enquadramento, continuidade e comparação das mudanças. | No máximo duas correções locais por cena. Se persistir, mostrar o motivo e preservar o melhor corte. |
| 8 · Exportação autônoma opcional | Autorização delimitada por projeto, revisão, formatos e custo. Idempotência na fila e retomada com recibos. | Um pedido pode chegar ao MP4 local verificado sem outro clique só quando a permissão anterior cobrir exatamente o trabalho. |
| 9 · 3D | Prova de uma tomada original com geometria, materiais, luz e câmera isolados. Depois testar continuidade e áudio em seis tomadas. | Mostrar a cena criada dentro do fluxo. Importar um MP4 pronto não comprova geração 3D. |
| 10 · Desempenho | Medir leitura, análise de pixels, preparação e GPU antes de escolher um trecho para Rust. | Só integrar após ganho repetível no tempo total, equivalência de saída e retorno ao caminho anterior. |

A beta de produção 2D com autonomia completa precisa das etapas de mídia, áudio, revisão e exportação aplicáveis ao pedido. Não condicionar a primeira prévia a uma reescrita em Rust ou a um motor 3D.
