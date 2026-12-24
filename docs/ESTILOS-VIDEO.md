# Estilos de vídeo no AdStudio Local

## Onde estão os estilos antigos

Em **Estilos**, a primeira faixa de **Todos** mostra os pacotes de Motion. Use as setas para percorrer as miniaturas ou **Ver os 18** para abrir a coleção inteira na ordem original. Abaixo ficam as receitas de vídeo, inclusive ofertas, produto, 3D, editorial e cortes.

- **Motion** reúne os 18 pacotes originais. A ficha de cada um mostra paleta, resumo, quantidade de cenas e sobreposições, licença e receita.
- **Vídeos** reúne as 21 receitas adicionais. Escolha uma categoria ou busque por assunto.
- **Novos** lista 499 estilos e movimentos de coleções externas, todos com uma demonstração curta em vídeo. Filtre por área para achar letras, telas, objetos, passagens de cena, efeitos, fundos e câmera. Passe o mouse para assistir e clique para levar ao chat. **Oito minutos** e **Corte por corte** abrem o guia completo, que já vem no programa. Os movimentos do Cinetic abrem a demonstração. Os outros abrem o guia quando ele está na [biblioteca local](SKILLS-VIDEO.md). Sem ele, o clique abre a demonstração com o resumo, as cores e o link do guia do autor. A [galeria](../motion_pacotes/_externos/README.md) mostra todos no GitHub.
- **Favoritos** limita a busca à seleção do navegador. Clique no coração da miniatura para guardar um estilo. Trocar de coleção limpa os filtros e mantém o criativo de destino.

Para usar o pacote e a cor de destaque sem alterar as cenas do criativo, escolha **Só visual**. Para montar a sequência completa use **Aplicar**. Você pode abrir a receita e o exemplo antes de decidir. Os endereços locais são [todos os estilos](http://127.0.0.1:3000/#/estilos), [Motion](http://127.0.0.1:3000/#/estilos?colecao=motion) e [Vídeos](http://127.0.0.1:3000/#/estilos?colecao=videos).

## Da miniatura à montagem

1. Em **Campanhas**, clique em **Escolher estilo** na variação desejada. Em **Estilos**, o seletor **Criativo** permite mudar o destino.
2. Passe o mouse sobre a imagem para assistir ao exemplo sem som. Clique ou toque para abrir o vídeo com controles. Pelo teclado, use Tab e Enter. Com movimento reduzido, a reprodução começa por ação explícita.
3. Em **Receita**, confira a direção, a sequência de cenas, as sugestões de material e a origem. Os tempos da montagem são editáveis e podem diferir da duração do vídeo de demonstração. Quando existem os dois arquivos, **9:16** e **4:5** mostram os enquadramentos originais no mesmo instante.
4. **Aplicar** abre o editor no criativo escolhido. **Editar** volta ao plano existente, preservando os ajustes. **Levar ao chat** acrescenta um pedido ao rascunho da conversa. O usuário decide quando enviar.
5. Na aba **Cenas**, selecione um trecho na linha do tempo. Arraste para trocar a ordem ou use as setas ao lado da duração. Clique em **Escolher arquivo** ou arraste um vídeo ou imagem sobre o campo. **Enquadramento e início do clipe** ajusta o ponto de entrada, o zoom e o foco. **Áudio e direção da cena** controla a faixa do vídeo, o volume e as notas.
6. Use **Desfazer estilo** para restaurar a montagem anterior. O estúdio guarda essa montagem e os ajustes originais de estilo. Uma nova troca substitui o histórico intermediário. As mudanças de roteiro e voz permanecem.
7. Em **Direção e plano de montagem**, baixe o JSON com tempos, efeitos e referências dos materiais. A exportação de MP4 continua sinalizada como simulação. Um esboço mostra o espaço da mídia pendente.

### Como ajustar a bancada

Arraste a divisória ao lado da prévia ou da conversa. Com o teclado, use Tab para chegar à divisória e as setas para mudar a largura. Enter ou dois cliques restauram o padrão. A largura fica salva neste navegador. No celular, a prévia, os controles e a linha do tempo ficam empilhados.

Em **Campanhas**, os totais filtram os criativos por estado. **Ações do lote** reúne a geração de cinco ângulos, a aplicação de prova e a correção de bloqueios. As capas desenhadas identificam os esboços dos clipes de exemplo. No editor básico, o botão de imagem permite alternar a ilustração e o esquema original.

### Oferta no grupo

Procure *WhatsApp* e abra **POV de ofertas**. A primeira cena usa o vídeo de abertura. A segunda recebe a captura do grupo em tela cheia. Use **Usar nas cenas sem arquivo** para dar continuidade à captura durante o convite. Na terceira cena, **Usar convite do exemplo** cria uma legenda própria em duas linhas. A opção **Chamada** volta a usar o texto do roteiro.

Para ver o grupo e o produto juntos, escolha **Tela dividida**. Há um campo por metade. O som pode vir do vídeo de cima ou de baixo. A prévia começa sem som.

### Lançamento de software

Procure *SaaS*. **Sistema em ação** separa problema, busca, filtro, resultado e fechamento. **Tour do aplicativo** tem espaço para demonstrar várias funcionalidades. Coloque uma captura por ação ou aproveite trechos de uma gravação mais longa. Ajuste o foco em X e Y para posicionar o cursor e o zoom. Confira a leitura sem som.

## O que fica salvo

- A campanha local guarda o plano, a revisão da receita, as notas e as referências dos arquivos, com nomes e identificadores. A pasta padrão de dados é `dados`. A cópia baixada do plano inclui os nomes dos arquivos.
- Vídeos e imagens importados, com suas capas, ficam no armazenamento local do navegador (IndexedDB). Use o mesmo perfil e o mesmo endereço do estúdio. Manter os originais permite reconectar os arquivos se limpar os dados do navegador. Retirar a referência da cena preserva a cópia local para desfazer. Os favoritos também ficam no navegador.
- A conversa recebe o tipo de mídia de cada cena, sem o nome local nem o conteúdo do arquivo. A IA pode consultar as receitas em `listar_opcoes`, montar com `aplicar_receita`, ajustar com `editar_cena` e restaurar com `desfazer_receita`. A permissão de leitura permite somente consultas. Veja [Contas e modelos](CONTAS-IA.md).
- Use somente material autorizado. O cadastro de mídia não comprova licença, mascaramento de dados pessoais, volume sonoro ou autorização de publicação. Confira os arquivos antes de usá-los.

## Contrato de integração

A [biblioteca](../server/bibliotecaVideo.js) reúne 21 [receitas adaptadas](../server/receitasVideo.js) das 13 famílias locais com os 18 [pacotes de motion](MOTION-PACOTES.md). O [editor](../interface/src/telas/estudio/MontagemStudio.jsx) e a API compartilham o [contrato do plano](../interface/src/studio/montagem.js). As oito skills especializadas e os cinco guias de produção são traduzidos em escolhas de cena, fonte, movimento e texto. As receitas de sistema usam a direção de `launch-video`, `motion-effects`, `hyperframes` e `hyperframes-animation`.

O servidor consulta as fichas e arquivos de instrução locais ao abrir ou aplicar a receita. Ele registra uma revisão que identifica a adaptação e as fontes encontradas. Uma atualização do catálogo preserva as montagens salvas. Os repositórios externos são indexados para consulta de origem e licença. Nenhum script baixado ou comando de uma ficha é executado pela galeria. Aplicar um plano não inicia renderizadores externos, gerações pagas ou publicação.

| Origem local | Como localizar |
| --- | --- |
| Fichas e referências | `ESTUDIO_VIDEO_ESTILOS` com `references/estilos.md` e `externas/` |
| Skills próprias e exemplos do projeto de vídeo | `ESTUDIO_VIDEO_PROJETO` com `.agents/skills/` e as produções locais |
| Skills complementares | `.codex/skills/` no perfil local |
| Exemplos dos demais acervos | `ESTUDIO_VIDEO_OFERTAS`, `ESTUDIO_VIDEO_TEMP`, `ESTUDIO_VIDEO_EVENTOS`, `ESTUDIO_VIDEO_CORTES` |
| Vitrine original | `motion_pacotes/_vitrine/` |
| Demonstrações dos estilos da aba **Novos** | `motion_pacotes/_externos/`. `python -X utf8 scripts/importar-previas-estilos.py` baixa de novo as que os autores publicam. As marcadas com `gravada` em `previas.json` foram filmadas com o código do próprio autor, no endereço em `fonte`: 192 peças do Cinetic no filme `library-*` do kit, 8 efeitos do Cinetic Studio com `fx_preview.py` e 18 cenas de arte do huashu-art-motion. Todas têm 1280×720, 30 quadros por segundo e nenhum som |

Essas pastas não têm valor padrão: defina as variáveis no ambiente do servidor. O mapa das amostras é um JSON indicado em `ESTUDIO_VIDEO_AMOSTRAS`, no formato `{ "amostras": {}, "amostrasFeed": {} }`. Só os arquivos cadastrados nele e a vitrine original são servidos. O material pessoal de exemplo e os catálogos de referência ficam indisponíveis em modo de rede. Os caminhos das pastas não são parâmetros de requisição. O FFmpeg extrai um quadro por vez sob demanda. As capas são reutilizadas de `dados/capas-video/`. Se faltar capa, o botão de exemplo ainda pode abrir o vídeo. Sem o vídeo, a receita continua consultável.

## Conferência de mudanças

Execute `npm test`, `npm run lint` e `npm run build`. Os [testes das receitas](../server/estilosVideo.test.js) usam pastas temporárias e verificam a montagem, a persistência, o histórico, a proteção dos arquivos e a API. Os [testes da ponte](../server/mcpEstudio.test.js) exercitam as ferramentas reais do estúdio sem pedir respostas a um modelo externo.

No navegador, teste a galeria em uma janela vazia, com um único exemplo tocando, o retorno à capa, a preferência de movimento reduzido, teclado e toque. Confira aplicação, edição, recarga e restauração em uma campanha de teste. Mantenha a [linha visual do estúdio](../interface/DESIGN.md).
