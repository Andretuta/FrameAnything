# Skills de vídeo do FrameAnything

Uma skill é uma instrução de trabalho. Uma receita de estilo é uma montagem que o editor sabe aplicar. A biblioteca liga as duas quando existe uma receita compatível. Os 39 estilos continuam em **Estilos**. As skills também ficam acessíveis pelo botão **Skills de vídeo** da conversa ou pelo menu **+**.

## Deixe o modelo escolher

Em **Configurações → Provedores**, conecte uma IA com ferramentas. Abra uma conversa e descreva a peça. Dê o assunto, a duração, o texto que deve aparecer e o efeito que você procura. Não é preciso conhecer os nomes das técnicas.

> Crie uma vinheta vertical de seis segundos para o cronômetro PACE. Quero um mostrador tranquilo que ganhe vida quando as letras aceleram. Abra com “PACE” e aos três segundos revele “Um minuto de cada vez”. Sem som. Monte a prévia editável.

A opção **Skills de vídeo → Deixar a IA escolher skills** vem ligada, inclusive no chat comum. A IA pode pesquisar e comparar as fichas relevantes, registrar até três referências e seguir sem escolher nenhuma se o pedido dispensar essa etapa. Para trabalhar sem consulta ao acervo, desligue a opção antes de enviar. Para reativar, use o botão ao lado do campo de mensagem. As suas mensagens e os trechos que já inseriu continuam na conversa.

Na trilha, abra **Skill consultada** para conferir a ficha ou o guia lido. Em **Referência escolhida**, leia o que o modelo pretende fazer com ela e clique no nome para abrir a ficha. Acompanhe as edições que vierem depois. Por exemplo, a IA pode aproveitar uma recomendação de ritmo ao montar os cortes. Já **Efeito aplicado** identifica uma mudança confirmada pela operação nativa no piloto.

O estúdio usa a conta de chat escolhida para essa tarefa. ElevenLabs e Higgsfield são opcionais. A pesquisa e a escolha de referências não geram mídia nem iniciam uma exportação.

## Para consultar a biblioteca manualmente

1. Pesquise pelo nome em português, nome original, origem ou nome de script. Filtre por **Usar no chat**, **Próprias**, **Com scripts**, **Só consulta** ou **Só ficha**.
2. Abra a ficha e confira origem, licença e instruções. **Ler script** abre texto em modo de leitura. Um aviso sinaliza cópias com caminhos ou possíveis credenciais ocultados. Nenhum script da coleção é executado pelo importador ou pelo navegador.
3. Para itens próprios e com licença identificada como livre, **Usar no chat** insere um trecho no rascunho. Confira o trecho e o pedido antes de enviar. A conversa avisa quando precisou abreviar o texto. Um provedor conectado recebe o conteúdo que você enviar.
4. Quando houver estilos vinculados, abra a lista, veja uma amostra e confira o criativo de destino antes de aplicar. Uma skill sem receita ainda pode orientar o roteiro. Os exemplos de vídeo continuam nas fontes originais.

## Skills no piloto de produção

Com **Attach to chat / Anexar à conversa**, escolha até três fichas no mesmo pedido. Os nomes aparecem junto ao campo de mensagem. Remover uma ficha preserva o que você escreveu. Cada conversa guarda sua seleção até o envio. Se o envio falhar, corrija o problema e tente de novo. Para provedores que só recebem texto, use **Insert excerpt / Inserir trecho** e confira o conteúdo antes de enviar.

A ficha indica se a técnica serve de referência ou se oferece um efeito nativo. A versão integrada de `cinetic-studio` pode aplicar foco, abertura, bandas, máscara ou contato a uma cena da prévia privada. Em uma produção nova sem escolha explícita, a IA também pode usar essa técnica integrada. A trilha mostra qual cena mudou e permite abrir a ficha. Repetir o mesmo efeito aparece como **Already applied / Já aplicado** e mantém a revisão. Só salvar a prévia inclui a cópia na campanha. Exportar o MP4 exige confirmação separada.

O servidor confere os vínculos e a licença a cada envio e retomada. Os anexos levam identificadores, sem colar manuais no pedido. Os scripts do acervo permanecem disponíveis apenas para leitura. Com a opção experimental desligada, o comando **Usar no chat** continua disponível para inserir texto.

Em [Um pedido](EDICAO-NO-CHAT.md), uma seleção manual limita a leitura às fichas anexadas. Ao remover a última, a pesquisa fica desligada. O cartão de perguntas herda a escolha. Ao retomar o rascunho, as fichas são conferidas de novo. A opção de pular a biblioteca continua valendo até você reativá-la. Um efeito usado automaticamente na prévia anterior mantém o registro da técnica sem virar um anexo manual. Se a interrupção aconteceu antes de aplicar a técnica, anexe a ficha para disponibilizar a operação na retomada.

Uma referência pode orientar a direção, o desenho das formas ou a tipografia. A ferramenta `programar_cena` aceita somente geometria e animação validadas. Já `aplicar_skill` registra um efeito nativo quando a ficha oferece essa operação. Anexar uma ficha por si só não conta como aplicar um efeito.

## Como a IA encontra uma skill

Quando a escolha automática está disponível, o estúdio acrescenta às instruções do turno a lista de ferramentas permitidas e um índice de nomes organizado por área. Em **Configurações → Instruções da IA → Ver o texto adicionado automaticamente**, confira o índice. A marca `×` conta versões e `!` identifica nomes cujo conteúdo fica inacessível à IA. Seus 8.000 caracteres de instruções pessoais continuam separados.

1. A IA **pesquisa** por termos ou categoria com `buscar_skills`. Pode também listar as opções e avançar pelas páginas. A busca por técnica aceita termos em português e inglês. Se o índice ultrapassar 96 KiB, o modelo recebe uma versão abreviada com todas as áreas presentes e continua podendo pesquisar o acervo elegível completo.
2. Para **consultar** uma ficha, um guia ou um arquivo permitido, a IA usa `ler_skill`. Os trechos vêm em páginas de até 14.000 caracteres. Com anexos manuais, a IA recebe os identificadores escolhidos e só consegue ler essas fichas. Com a pesquisa desligada, o modelo fica sem essas ferramentas e sem o índice.
3. O modelo **escolhe** de uma a três fichas distintas com `selecionar_skills` e explica em uma frase curta como pretende usar cada uma. O estúdio verifica se a IA abriu a ficha principal naquele pedido e se a versão e a licença continuam válidas. A IA precisa abrir a ficha mesmo que já a tenha encontrado na busca ou lido em outra mensagem. A escolha pode orientar uma resposta em modo de leitura e preserva as permissões originais.
4. A IA **aplica** as técnicas com os controles disponíveis para montar a prévia ou editar o rascunho. A trilha identifica as ações confirmadas. O modelo pode aproveitar a orientação de várias fichas sem executar nenhum script do acervo.

O aplicativo inclui os [dois kits do Cinetic](CINETIC.md), que juntos oferecem 50 guias e materiais de texto. Em 19/12/2026, a biblioteca local de desenvolvimento, com a coleção importada, somava 1.730 fichas em 15 áreas. Dessas, 1.428 podiam ser consultadas pela IA. O instalador exclui as coleções particulares. Os comandos abaixo conferem somente o acervo de `video-estilos` e suas fontes locais.

## Acervo importado em 16/12/2026, antes dos kits integrados

| Origem | Quantidade |
| --- | ---: |
| Pasta video-estilos, incluindo externas | 2.016 |
| Skills do projeto de vídeo usadas em receitas | 8 |
| Skills de apoio do Codex já vinculadas | 4 |
| Instruções encontradas | 2.028 |
| Cópias idênticas reunidas | 300 |
| Fichas após a consolidação | 1.728 |
| Fichas com instruções locais | 1.635 |
| Scripts únicos | 1.861 |
| Vínculos de scripts com skills | 2.206 |

O conteúdo reúne 3.492 arquivos de texto, 36.200.736 bytes (34,5 MiB). Índice, inventário e espaço reservado pelo sistema de arquivos são adicionais. Cada texto tem um identificador SHA-256, para detectar alterações e guardar uma única cópia por conteúdo. As cinco instruções encontradas em uma pasta `vendor` ausente do índice antigo também foram contabilizadas.

| Disponibilidade | Fichas | Tratamento |
| --- | ---: | --- |
| Próprias | 9 | Raiz local e oito skills do projeto. Podem entrar no rascunho. |
| Licença identificada como livre | 1.417 | Podem entrar no rascunho. Confira as obrigações de cada licença antes de distribuir. |
| Licença com condições específicas | 191 | Consulta local com aviso. |
| Licença não identificada | 18 | Consulta privada com aviso. |
| Somente origem | 93 | Por precaução, o estúdio registra só a procedência de 92 instruções de [Motion Graphics Skills](https://github.com/immamdouhaboammar/motion-graphics-skills/blob/main/LICENSE) e uma de [Eian Riso B-Roll](https://github.com/yian6557/eian-riso-broll/blob/main/LICENSE). |

Há **1.426 fichas para usar no chat** e **209 para consulta privada**. As 93 restantes são fichas sem instruções ou scripts. As 1.635 fichas com texto usam 1.631 textos de instruções distintos. A mesma instrução pode acompanhar conjuntos diferentes de scripts.

A conferência de direitos precede a remoção de duplicatas. Se uma cópia traz uma declaração de reserva de direitos, o estúdio evita expor o mesmo conteúdo por meio de um espelho. Foram identificadas 18 cópias assim no acervo desta instalação. Os links das fichas vêm do índice de procedência e só aparecem quando existe uma referência à pasta correspondente. O leitor detecta atualizações do índice sem reiniciar o servidor.

A classificação automática auxilia a triagem. Mídia, tipografia, bibliotecas citadas e trabalhos derivados podem ter termos próprios. As quatro skills de apoio mantêm a procedência original. O pacote fica em `dados/skills-video`, fora do Git, e pode ser consultado sem a árvore que o originou.

## O que entra no pacote

- Os guias de estilo citados em [estilosExternos.json](../server/estilosExternos.json) também entram, com o nome em português do catálogo e sem scripts. O programa distribuído leva só esse catálogo. Os textos originais ficam na biblioteca deste PC.
- O importador percorre os arquivos `SKILL.md` sem diferenciar maiúsculas, inclusive nas subpastas de `externas`. Só a própria pasta declarada `externas` pode apontar para outra unidade.
- Ele procura código em pastas `scripts` aninhadas, referências locais de cada instrução e scripts compartilhados dentro da raiz declarada do repositório. Inclui os modelos em código das skills próprias. Uma skill filha tem seu próprio escopo.
- Ficam de fora vídeos, imagens, binários, dependências, modelos pesados, exemplos em mídia e documentação de apoio em `references`. Um script pode citar arquivos externos ausentes do pacote. A coleção serve para consulta e direção do trabalho.
- O limite por instrução é 1 MiB. O limite por script é 1.152 KiB. O importador ignora pacotes minificados, dados incorporados, arquivos ocultos, links internos, conteúdo ilegível e código que não seja UTF-8.
- `dados/skills-video/inventario.json` registra as exceções. A varredura encontrou 353 menções sem arquivo local reconhecido, entre elas comandos genéricos e exemplos de sintaxe. Outras 73 referências saíam do escopo aceito. Também ficaram fora 58 arquivos com dados incorporados ou minificados, 5 ocultos e 1 acima do limite. A conferência independente não identificou scripts elegíveis sem vínculo nas pastas de scripts examinadas.
- A cópia local teve 38 ajustes por caminhos e 4 por padrões de credenciais. A limpeza por padrões pode ter falsos positivos e deixar dados sem identificar. Revise o que vai enviar. As pastas de origem são apenas lidas.

## Atualizar e conferir

Não há pasta padrão: indique a origem em `ESTUDIO_VIDEO_ESTILOS`. Na raiz do projeto, use um comando de cada vez. O mapa de amostras da galeria é um JSON à parte, indicado em `ESTUDIO_VIDEO_AMOSTRAS`.

```powershell
node scripts/importar-skills-video.mjs --simular
node scripts/importar-skills-video.mjs
node scripts/importar-skills-video.mjs --verificar
node --test server/skillsVideo.test.js
```

- A simulação lê as fontes e compara a coleção futura com o índice atual sem gravar. No inventário de uma atualização concluída, `skills.removidos` lista os identificadores que saíram ou mudaram. `skills.fontesRemovidas` identifica arquivos de origem ausentes. Um novo nome ou a consolidação de duas fichas pode retirar um identificador sem perder uma fonte.
- Para outra origem com `SKILL.md`, use `--origem PASTA` ou `ESTUDIO_VIDEO_ESTILOS`. Para testar em separado, use `--destino PASTA` em um diretório vazio fora das fontes. A mesma opção vale com `--verificar`.
- `ESTUDIO_VIDEO_PROJETO` aponta para a raiz do projeto de vídeo e não tem padrão. A busca pelas skills citadas pelas receitas consulta `.agents/skills` desse projeto, quando informado, e `.codex/skills` do perfil. A lista de receitas vem de [receitasVideo.js](../server/receitasVideo.js).
- Uma atualização recusa um destino não vazio sem um índice reconhecido, preserva um `.gitignore` existente e interrompe a troca se a coleção externa anterior sumir. Se uma única fonte própria ou de apoio desaparecer ou se a queda ultrapassar 10% das fichas, o pacote anterior fica preservado. Confira primeiro se o disco e o OneDrive estão disponíveis. Use `--permitir-reducao` apenas quando a remoção for intencional. A ausência do conjunto inteiro de externas interrompe a atualização mesmo com essa opção.
- O leitor confere o novo índice, o tamanho e o hash dos textos antes da troca. A limpeza de textos obsoletos do pacote só ocorre após a substituição. A troca usa a trava `.importando` e recusa a publicação se outra atualização tiver trocado o índice durante a leitura. Após uma interrupção, confira se o processo indicado em `.importando` continua ativo e execute `--verificar`. Quando não houver mais uma importação em andamento, guarde os arquivos de trabalho que sobraram (`.importando` ou `indice.json.tmp`) fora do pacote antes de tentar de novo. Preserve o `indice.json` em uso e as pastas de origem.
- Se a primeira gravação falhar antes de publicar o índice, o importador tenta retirar apenas os temporários e as pastas vazias criados nessa tentativa. Com isso é possível repetir a importação sem substituir uma pasta de terceiros. Uma interrupção forçada do processo ainda pode exigir a conferência dos arquivos de trabalho descrita acima.
- As rotas de leitura `/api/studio/skills` recebem IDs, ficam desativadas no modo de rede e carregam o índice na primeira consulta. A falta da biblioteca não impede o uso das demais abas.

Veja também o [guia de uso](GUIA-ADSTUDIO.md) e o [inventário da interface](FONTES-INTERFACE.md).
