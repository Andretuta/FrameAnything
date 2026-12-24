# AdStudio Local · contrato de edição e de gravação

**Registro de decisão, 16/12/2026.** A direção do produto foi aprovada no [desenho](superpowers/specs/2026-12-16-motores-embutidos-design.md) e detalhada no [plano original](superpowers/plans/2026-12-16-motores-embutidos.md). Naquela revisão a exportação e a cobertura de telefones eram simulações.

[Mapa do sistema](ARQUITETURA.md) · [Ensaios, riscos e revisão das tarefas](VIABILIDADE-MOTORES.md) · [Uso do chat atual](EDICAO-NO-CHAT.md)

**Atualização de 17/12/2026.** Os [adaptadores de vídeo e voz](INTEGRACOES-MIDIA.md) já consultam o Higgsfield por MCP e a ElevenLabs por API. O chat prepara sugestões, a tela recebe a confirmação e o servidor controla cada pedido. Esses serviços entregam arquivos individuais.

## Entrega local de 18/12/2026

O [gravador Cinetic](CINETIC.md) aplica o contrato às cenas da montagem atual. O fluxo de simulação anterior continua em `render-stream`. As seções a partir de **Decisão** registram o plano inicial dos outros motores e da cobertura de telefones.

1. [CentralGravacao](../interface/src/telas/estudio/CentralGravacao.jsx) permanece montada entre telas. A [ficha](../server/motores/plano.js) confere versão, estado e privacidade. `preparar_gravacao` só abre o diálogo. `ver_gravacao` responde sem caminhos nem conteúdo das mídias.
2. As [rotas locais](../server/motores/rotas.js) em `/api/studio/gravacoes` recebem o pedido, as mídias por identificador e a confirmação do usuário. Um pedido com o mesmo identificador e os mesmos parâmetros devolve o trabalho original. A leitura de eventos nunca inicia uma gravação.
3. A [fila](../server/motores/fila.js) guarda um estado por trabalho, fora de `estudio.json`. A [gravação](../server/motores/cinetic/gravar.py) reserva a placa pela trava compartilhada do PANDORA. O [quadro](../interface/src/quadro.jsx) usa o componente da prévia em uma página isolada. O navegador recebe só os recursos da composição e os arquivos escolhidos.
4. A [conferência](../server/motores/cinetic/conferencia.py) mede cada vídeo depois da codificação. O [manifesto](../server/motores/arquivos.js) associa os hashes ao conjunto de saídas. A pasta só passa a se chamar `entrega` depois das verificações. A retomada recupera uma entrega já promovida, isola interrupções e preserva as versões anteriores.
5. A rota `/api/studio/saida` oferece somente os MP4, capas e mapa da entrega. Confere a integridade e atende a intervalos de bytes para o player. O estúdio aberto na rede recusa essas rotas e o envio de arquivos.
6. O [acervo](../server/acervo.js) valida referências, regras e vozes favoritas. As alterações passam pelo salvamento da aplicação, com recuperação do estado anterior se o disco falhar. A conversa recebe somente as regras ativas, com limite de tamanho.
7. O [módulo Rust](../nativo/texto.rs) é opcional. O carregador testa separadamente a preparação dos pixels, a localização das áreas de texto e a cobertura das faixas antes do envio ao navegador. Cada operação pode voltar à versão em NumPy se faltar o binário ou a comparação falhar. O reconhecimento de texto continua exigindo a placa. [Resultados e próximos testes](DESEMPENHO-NATIVO.md).
8. O [modo empacotado](../server/pacote.js) separa programa, dados e perfis de conta. Os [pacotes de avaliação](DISTRIBUICAO-ADSTUDIO.md) usam apenas o servidor de produção em 127.0.0.1. A pasta real de gravações é resolvida pelo servidor e não é fornecida como caminho livre pelo navegador.

## Integração experimental de 21/12/2026

No piloto, o chat anuncia as versões dos [motores verificados](MOTORES-OPCIONAIS.md). A IA cria um programa vetorial v1 ou uma cena espacial v2 e informa sua preferência por cena. O servidor determina a versão e guarda a justificativa no projeto. Na gravação, uma escolha explícita de motor 2D vale para aquele trabalho. Uma cena 3D exige o RAEA da versão registrada. A fila revalida a disponibilidade e interrompe a gravação se a versão mudar.

O editor usa SVG para os vetores e WebGL 2 para a prévia 3D local. O [adaptador](../server/motores/cinetic/arte.py) transforma os parâmetros validados em quadros para a montagem. O texto de justificativa fica fora do renderizador. A revisão de enquadramento avalia a geometria localmente. O Cinetic sincroniza as camadas e entrega o MP4.

No piloto Windows, o [leitor sequencial](../server/motores/cinetic/leitura.py) usa a placa quando o vídeo de grupo é compatível e há memória disponível. O quadro protegido já chega coberto ao navegador. O app conserva a segunda inspeção de todos os quadros do MP4. Os outros vídeos seguem pelo leitor já existente.

## Decisão original de 16/12/2026

Para a pessoa, a ação será **Gravar**, disponível na montagem salva, no editor e no lote. O chat pode solicitá-la com a mesma ferramenta do estúdio. O serviço local resolve a receita, pede apenas os arquivos necessários, reserva a placa, executa o motor e confere a entrega. Escolher Claude, Codex ou Gemini muda quem conversa com a pessoa. A receita do vídeo determina qual motor produz a imagem.

| Entrada | Motor e disponibilidade planejados | Prévia e resultado |
| --- | --- | --- |
| Cenas editáveis, cortes da gravação, títulos e desenhos 2D | HyperFrames incluído na instalação base | Editor e chat leem a mesma composição e podem indicar “Prévia simplificada” quando usam o palco atual. |
| Ficha com campos de um modelo 3D ou de cortes no ritmo | RAEA incluído, selecionado pela receita | Três quadros calculados em 10%, 50% e 90% da duração. Abrir o vídeo completo só depois da gravação. |
| Ficha de oferta relâmpago ou ranking | Remotion em Ajustes, instalação opcional com aceite vinculado à versão | O mesmo fluxo de quadros e de gravação da ficha. Ausência desse complemento não bloqueia os demais motores. |

### Critérios que motivaram a escolha

- Um serviço único permite validar a mesma mídia, a mesma política de privacidade e a mesma saída em qualquer tela. O custo é manter um protocolo assíncrono bem definido.
- Adaptadores independentes mantêm os modelos 3D e o complemento isolados da carga inicial. O preço é testar três matrizes de versões. Um exportador feito diretamente em cada tela duplicaria as decisões de privacidade e recuperação.
- O núcleo Python e `motor_html/` continuam com o PANDORA. Compartilha-se a trava da placa. O acervo de skills é material de consulta, separado dos módulos executáveis. A abertura de uma receita nunca instala pacotes, executa o script de uma skill ou carrega TSX enviado pelo usuário ou pela IA.
- A bancada continua em React e Node. O RAEA já fornece um processo nativo em Rust. Medir o tempo de leitura, preparação, composição, codificação e conferência antes de propor outra migração.

## Pontos de integração

| Parte que existe | Responsabilidade a acrescentar |
| --- | --- |
| [App](../interface/src/App.jsx), [conversa](../interface/src/telas/estudio/PainelConversa.jsx) e [cliente HTTP](../interface/src/telas/estudio/studioApi.js) | Um observador de gravações por janela acima das rotas, separado do canal de eventos da conversa. O painel e a página recebem o mesmo estado, inclusive depois de trocar de tela. |
| [Mesa do chat](../interface/src/telas/estudio/edicao/MesaVideo.jsx), [monitor](../interface/src/telas/estudio/edicao/Monitor.jsx), [prévia rápida](../interface/src/telas/estudio/edicao/PreviaRapida.jsx) e [palco](../interface/src/telas/estudio/PalcoMontagem.jsx) | Um relógio em quadros por reprodução. Cada lado da comparação mantém sua própria versão. A proposta da IA continua privada até ser aplicada. |
| [Campanhas](../interface/src/telas/estudio/CampaignsHome.jsx), [editor](../interface/src/telas/estudio/CampaignEditorPage.jsx) e [ajustes](../interface/src/telas/estudio/AjustesStudio.jsx) | Gravar um item ou lote, acompanhar progresso por formato, cancelar, ver o motivo da falha e abrir o último arquivo conferido. Diagnóstico e instalação só em Ajustes. |
| [Revisão](../server/revisaoVideo.js), [versão](../server/quadrosConversa.js), [campanha](../server/adsStore.js) e [montagem](../server/montagem.js) | Identidade estável do documento salvo. Todas as escritas passam pela mesma invalidação. O resultado de uma gravação fica separado do histórico editável. |
| [API](../server/api.js), [ações](../server/acoes.js) e [conversa](../server/conversa.js) | O botão e `gravar_criativo` chamam `Motores.gravar`. A IA recebe um identificador e consulta `ver_gravacao`. O turno pode terminar enquanto a fila trabalha. |
| [Mídia do navegador](../interface/src/studio/midiaCenas.js) e [persistência](../server/persistencia.js) | O navegador possui os bytes em IndexedDB. A campanha aponta para identificadores. O novo registro de trabalhos tem esquema próprio, independente da validação da campanha. |
| [Regras de qualidade](../interface/src/studio/engine.js) e [receitas](../server/receitasVideo.js) | Compartilhar as regras puras no cliente e no servidor. A verificação do servidor e o laudo do arquivo têm a decisão final. |

## 1. Documento, aprovação e arquivo

`Montagem` e `ficha` são alternativas explícitas, com esquema versionado. A primeira contém a sequência de cenas e parâmetros. A segunda contém `motor`, `modeloId`, `versaoModelo` e apenas os campos previstos no registro. Modelos estão em `modelos/<motor>/<id>/`. A conversão exige ação explícita e cria outra versão recuperável. Abrir um legado preserva a edição quando seu motor está ausente.

Manter as 39 receitas atuais, inclusive os 18 pacotes Motion e os 21 formatos de vídeo. As fichas RAEA de `produto-3d` e `curiosidade` são opções adicionais. Montagens antigas continuam editáveis. `dados-3d` continua montagem. Os dois modelos do Remotion são opcionais e o modelo de teste não entra no catálogo. As demonstrações mostram o estilo e não são arquivos de entrada do usuário.

| Identificador | Origem e garantia |
| --- | --- |
| `revisaoEdicao` | Servidor, sobre o documento salvo **antes de enriquecê-lo**. Serialização canônica com campos explícitos e chaves ordenadas. Inclui textos, cenas, cortes, estilo, enquadramento, áudio, mídia, dimensões e campos da ficha. Exclui progresso, diagnósticos, aprovações, datas, histórico, resultados e apresentação do painel. Preservar a regra atual para mudanças de nome e migrar aprovações sem promovê-las por engano. |
| `pedidoId` | Chave idempotente por campanha, criativo, revisão, intenção e conjunto normalizado de formatos. Duplo clique recebe o mesmo trabalho. Formatos ou revisão diferentes nunca herdam o pedido anterior. |
| `chaveArtefato` | Depois do envio, soma os resumos SHA-256 dos arquivos reais, faixas, fontes, modelo, motor, compilador, parâmetros de saída e política de privacidade. Um arquivo reenviado com bytes diferentes exige reconferência antes de reutilizar uma entrega. |
| `trabalhoId` | Identificador opaco de uma execução. Registro de fase e cancelamento independente do rascunho. A última entrega conferida é uma referência imutável por revisão e formato. |

**Exemplo.** A pessoa aprova a versão A e pede os dois formatos. Enquanto a fila trabalha, muda a legenda e salva B. Se A terminar, sua entrega fica identificada como “Versão anterior”. Se o segundo formato falhar, o conjunto anterior permanece disponível. Em nenhum dos casos B aparece como gravada. Desfazer B pode voltar a A se a identidade de todos os insumos coincidir.

## 2. Serviço, transporte e recuperação

Novo serviço previsto em `server/motores/`. O adaptador só implementa detecção, preparo, prévia e gravação de uma receita conhecida. A fila controla a trava, os limites, o cancelamento e a publicação. O serviço de montagem valida revisões antes e depois do trabalho.

Contratos sugeridos sob `/api/studio`, preservando o alias do servidor. São evoluções das tarefas 8 e 9.

| Operação | Contrato mínimo |
| --- | --- |
| `GET /motores` | Distinguir presente, compatível, testado e pronto. Incluir motivo, versão e capacidades por formato. |
| `POST /gravacoes` | Recebe `{ id, revisaoEdicao, formatos, pedidoId }`. O servidor resolve o motor. Retorna 202 com `trabalhoId` ou o mesmo trabalho para repetição idêntica. Revisão divergente ou pedido conflitante devolve 409. Um lote lista o resultado individual de cada pedido. |
| `GET /gravacoes` e `GET /gravacoes/:trabalho` | Estado atual, sequência monotônica, mídias pendentes por ID, motivo, artefatos verificados e última revisão conferida. Uma leitura recompõe a tela após perda de conexão. |
| `PUT /gravacoes/:trabalho/midia/:arquivo` | Apenas ID solicitado, autorização temporária vinculada ao trabalho e limite real de bytes. Receber em arquivo parcial, verificar formato e conteúdo, depois promover. Repetição idêntica é segura, divergência exige reenvio explícito. |
| `GET /render-stream` | Fluxo de eventos do servidor (SSE) somente para observar. Enviar instantâneo inicial, depois diferenças numeradas. Ignorar eventos antigos, reler em lacunas. O GET atual inicia simulação. Migrar produtor e consumidores juntos, sem iniciar trabalho novo ao reconectar. |
| `POST /gravacoes/:trabalho/cancelar` | Repetível. Cancelar fila ou sinalizar a árvore de processos, aguardar encerramento e liberar recursos exatamente uma vez. Fechar o chat não cancela uma gravação. |
| `POST /gravacoes/previa` e `GET /gravacoes/:trabalho/quadros/:n.png` | Ficha validada. A resposta traz a revisão a que pertencem os três quadros. Descartar uma prévia atrasada após nova edição. |
| `GET /saida/:entrega/:arquivo` | Identificadores opacos resolvidos pelo manifesto de arquivos aprovados. Verificar o caminho real dentro da raiz, permitir leitura parcial do MP4 e fornecer nomes amigáveis como `criativo-06-9x16.mp4` no download. |
| `POST /motores/conferir` e `POST /motores/remotion/instalar` | Teste explícito e instalação local com versão, licença e aceite. Executar somente por ação de quem usa a tela, sem caminho ou comando fornecido no pedido. |

As rotas de mídia, resultados, diagnóstico e instalação ficam protegidas pelo mesmo limite local de [rede](../server/rede.js) do chat. Validar a origem e o escopo de cada trabalho. Os arquivos locais não ficam públicos por um diretório estático. A IA vê IDs, estágios, parâmetros permitidos e motivos resumidos. Caminhos, comandos, imagens privadas e texto reconhecido ficam fora da resposta e dos eventos.

### Da intenção à entrega

1. **Validar.** Apenas a versão salva pode entrar na fila. Se houver comparação, proposta ou alterações locais, oferecer “Aplicar e gravar” com o destino visível. Aprovar conserva seu significado atual. O botão Gravar ou o pedido explícito de gravação expressa a intenção de exportar. Em Perguntar e Planejar, a IA só consulta. Uma solicitação de ação feita no modo Criar passa pelas mesmas validações do botão.
2. **Esperar arquivos.** Antes de ocupar a placa, o navegador atende aos IDs solicitados. Uma aba retoma uma transferência interrompida sem sobrescrever outra aba. Aplicar limite por arquivo, por projeto e de espaço livre durante a escrita. Ao expirar, manter o pedido recuperável por nova seleção ou cancelamento. Se a mídia original não existir mais, indicar a cena e pedir a reposição.
3. **Enfileirar.** Ordem planejada por prioridade e chegada dentro de cada grupo. Gravação, teste, prévia. Unificar prévias repetidas da mesma ficha e descartar as obsoletas. Reservar a [trava do PANDORA](../pandora/nucleo/util.py) após a mídia chegar, renovar o sinal de vida e validar a propriedade antes de liberar. Só uma tarefa pesada de cada vez, incluindo leitura de texto, conferência e prévias de ficha.
4. **Preparar.** Validar por sondagem, aplicar orientação, preservar áudio e tempo de exibição, normalizar vídeos de taxa variável e tratar HDR explicitamente. A receita recebe ativos locais validados. O compilador deve interpolar dados escapados em modelos conhecidos e carregar fontes, áudio e bibliotecas locais. A interface React, os controles e a área segura nunca são capturados.
5. **Proteger.** Aplicar o fluxo da seção 3 antes de disponibilizar a mídia ao adaptador. Bloquear arquivo ausente, modelo desconhecido, vídeo de grupo sem proteção ou destino incompatível. A conta de IA desconectada não impede uma exportação manual de projeto válido.
6. **Compor, gravar, finalizar e conferir** cada formato do pedido. O progresso agrega as durações previstas e preserva a etapa real. Exibir “Conferindo 2 de 2” em vez de anunciar conclusão antes da entrega.
7. **Publicar em conjunto.** Dentro do mesmo volume, escrever em diretório exclusivo e imutável por trabalho. Conferir todos os arquivos, gravar o manifesto com hashes e medidas e só então trocar atomicamente a referência da entrega. Não substituir um MP4 anterior com base no nome da campanha. Persistência da referência falhou? A versão anterior continua visível. Reconciliar o novo manifesto no próximo início.
8. **Encerrar.** Liberar a trava e remover apenas intermediários próprios, inclusive em erro. No início do processo, reconciliar execuções interrompidas e remover resíduos confirmadamente órfãos. Nunca fazer essa limpeza durante `ads.importar`. Desfazer no chat e reverter gravação de estado também usam essa função.

`esperando_midias → na_fila → esperando_placa → preparando → protegendo (se aplicável) → montando → mixando (primeiro formato) → gravando → acabamento → conferindo → revisando (se protegido) → publicando → concluido`. O trecho entre montagem e revisão se repete por formato. A mixagem é reaproveitada. Cancelamento, falha ou interrupção deixam uma explicação e a entrega anterior. “Desatualizado” indica diferença de revisão, independentemente da etapa da fila.

## 3. Privacidade e qualidade

**Estado implementado no Cinetic.** [A classificação do pedido](../server/motores/privacidade.js) marca o grupo e a segunda mídia da tela dupla, inclusive referências reutilizadas. A fila lembra uma impressão digital local para cópias idênticas. A marca não identifica uma nova recodificação com outros bytes. O mesmo pedido vincula versões, mídias, formatos, modo e faixa extra. [O detector](../server/motores/cinetic/detector.py) lê o texto por PP-OCRv4. [A proteção](../server/motores/cinetic/protecao.py) aplica as faixas no compositor e confere todos os quadros do arquivo codificado. A fila exige a contagem de origens e quadros e a correspondência com o pedido antes de publicar a entrega local. [Instruções e limites](CINETIC.md#proteção-ao-gravar-uma-tela-de-grupo).

Os critérios abaixo orientam a extensão aos demais motores e a futuras ferramentas de revisão.

1. Classificar o material no vínculo com a cena, inclusive a segunda fonte de uma tela dupla, sobreposição, imagem estática ou campo de ficha. Propagar a marca de grupo se o mesmo arquivo aparecer em outro papel. Uma gravação de tela sem classificação pede confirmação local. A simulação existente e os exemplos de biblioteca não constituem prova.
2. Normalizar orientação e tempo. Detectar texto na placa, reconhecer padrões de telefone, seguir a região e ampliar as margens. Uma detecção incerta, salto de rolagem ou corte inicia revisão do trecho. Manter coordenadas no espaço da imagem já normalizada e resolver uma máscara sólida por quadro antes de corte, reenquadramento ou efeito.
3. Calcular o reaproveitamento pelo conteúdo normalizado mais versões dos modelos, dicionários, detector, rastreador, limiares e política de amostragem. Ao mudar qualquer entrada, invalidar a análise. Restringir a reutilização à obra atual. Preferir cache de regiões sem texto com prazo de expiração a armazenar gravações brutas. Uma prévia pendente deve indicar a situação e não revelar a gravação a outro serviço.
4. Conferir a máscara e o arquivo final em cada proporção. A leitura em intervalos não comprova que todos os quadros estão cobertos. Conferir os quadros com baixa confiança, cortes e movimento abrupto e bloquear trechos sem evidência suficiente. Na validação com casos anotados, comparar todos os quadros e exigir zero exposição nos exemplos. Falha, modelo indisponível ou região incerta bloqueia a entrega. Nunca servir a imagem com telefone exposto para ilustrar uma falha.
5. Não registrar números, imagens de erro, URLs de mídia, caminhos pessoais ou argumentos brutos no diagnóstico. Mostrar “Cena 3, 4,2 s · confira a cobertura” e abrir o ponto no editor local. **Nomes e avatares ficam fora da detecção prevista.** Essa função não comprova anonimização integral.

### Contrato do MP4

| Item | Condição para publicar |
| --- | --- |
| Enquadramento | 9:16 em 1080 × 1920 e 4:5 em 1080 × 1350, recompostos independentemente. A edição em 16:9 continua disponível. Para esse pedido de exportação, solicitar um destino compatível e nunca recortar silenciosamente. |
| Imagem | H.264 High, `yuv420p`, dimensões, orientação, cadência e duração prevista com tolerância de um quadro. Validar primeiro e último quadro e decodificar o arquivo até o fim. Comparar o primeiro quadro à composição, pois uma abertura escura intencional não equivale a vídeo vazio. |
| Som | AAC 48 kHz, normalização em duas passagens para −14 ± 0,5 LUFS e pico verdadeiro abaixo de −1 dBTP. Distinguir silêncio solicitado de faixa perdida. Não passar infinito ou NaN ao normalizador. As fichas levam a trilha prevista na versão, inclusive no RAEA e Remotion. |
| Arquivo | Verificar existência, tamanho, integridade e as caixas MP4. `moov` precisa existir e vir antes de `mdat` para início rápido. Um caminho ou uma porcentagem de progresso nunca prova conclusão. |
| Paridade | Comparar início, meio, fim e mudanças de cena da prévia e do vídeo. Conferir textos, fontes, tempo dos cortes, movimento, regiões cobertas, som e sincronismo. Guardar medidas, versão e códigos de falha. |

## 4. Migração e retorno seguro

- Separar o histórico de saídas reais do antigo `outputs` simulado. Migrar uma cópia de campanha com e sem histórico, confirmar leitura pelo processo novo e preservar uma cópia anterior. Um registro de trabalho inválido deve isolar só aquela execução.
- Guardar os metadados pequenos em um diário de trabalhos versionado sob `dados/gravacoes/`. Mídias temporárias pertencem à execução, entregas imutáveis a `dados/saida/`. O estado da campanha pode apontar para elas por ID. Guardar o ID estável do projeto em vez de usar o título como chave.
- Disponibilizar o modo real por capacidade validada. Na transição, a interface antiga continua identificada como simulação, separada do serviço real. Depois da migração, motor ausente gera uma pendência visível. Desligar o adaptador afetado preserva edição, consulta de resultados e outros motores.
- Encerrar ou drenar trabalhos ativos antes de atualizar um motor. Instalar em diretório provisório, conferir versão, licença, integridade e teste curto. Só então trocar o apontador da versão ativa. Se falhar, restaurar o apontador anterior. Não mudar a configuração global da máquina.
- Preservar **um canal da conversa** e **um canal de gravação por janela**. A volta de Configurações mantém a seleção e o rascunho. A IA pode ficar offline sem interromper o serviço de gravação.

## 5. Aparência da bancada

As [regras de materiais](../interface/DESIGN.md) alcançam todas as rotas. Os [materiais compartilhados](../interface/src/estilo/materiais.css) são fundos de componentes. Uma nova fila, ficha ou diálogo usa os mesmos controles do editor. Não enviar CSS da interface para a composição. O material de um botão não modifica o vídeo, as cores da receita ou a indicação de telefone coberto.

Ao criar um novo controle, testar texto longo, foco visível, ordem no teclado, seleção, espera, erro, retorno de tela e contraste sobre a textura. Na fila, fornecer uma descrição curta do progresso com nome do arquivo, etapa e formato. Anunciar mudanças de etapa, sem anunciar uma sequência de porcentagens.
