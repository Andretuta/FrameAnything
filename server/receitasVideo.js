// Interpretação das fichas de video-estilos para o editor do AdStudio.
// O exemplo ilustra a receita. Nenhum quadro dele vira insumo do criativo.
const grupo = "reel-feed-nativo-br";
const produto = "video-ads-criativos";
const cena = (nome, segundos, fonte, efeito, campo, dica) => ({ nome, segundos, fonte, efeito, campo, dica });

const familias = {
  [grupo]: ["Ofertas de grupo", "Ofertas", "AdNarrado", "Baloo 2", 30, 6,
    "Comece com uma cena real. Mostre a gravação do grupo sem moldura e com os telefones cobertos. Deixe a chamada legível também em 4:5."],
  [produto]: ["Produto e sistema", "Produto", "DemoUI", "Sora", 30, 7,
    "Mostre o benefício em uso. Use capturas reais e uma ação por plano. Confira números, contraste e leitura com o som desligado."],
  "reel-3d-curiosidade": ["Curiosidades 3D", "3D", "Celular3D", "Montserrat", 30, 3,
    "Apresente uma pergunta, situe a escala no espaço e conclua com a resposta visual. Use os planos do kit 3D e sincronize a legenda com a voz."],
  "reel-motion-3d-dados": ["Dados em 3D", "3D", "Celular3D", "Sora", 60, 2,
    "Use uma fonte verificável para cada número. Mantenha as proporções dos gráficos e volte à câmera inicial para fechar o ciclo."],
  "reel-ps2-ecom-skit": ["Esquete de produto", "3D", "Celular3D", "Archivo Black", 30, 8,
    "Use personagens próprios. A fala determina o corte. Preserve o objeto na troca de mãos e dê tempo para a reação depois da saída."],
  "reel-doc-editorial": ["Documentário", "Editorial", "ColagemJornal", "Oswald", 30, 4,
    "Percorra um único quadro de arquivo. Destaque um elemento por vez e evite repetir no texto o que já está legível na imagem."],
  "video-vox-colagem": ["Colagem", "Editorial", "ColagemJornal", "Anton", 30, 5,
    "Use papel, recortes em preto e branco, uma cor de destaque e entradas em passos curtos. Reenquadre cada recorte ao mudar o formato."],
  "reel-gameplay-hud": ["Gameplay", "Cortes", "DemoUI", "Bebas Neue", 60, 1,
    "Preserve o centro da ação. Inclua indicadores e régua de progresso só enquanto explicam a jogada. Confira a licença do trecho."],
  "tinta": ["Desenho a tinta", "Editorial", "ColagemJornal", "Bangers", 24, 9,
    "Alterne rosto, plano geral, detalhe e reação. Use contorno de tinta, paleta curta e poucas palavras por legenda. A receita não consome créditos."],
  "quadro-live": ["Live editorial", "Cortes", "ColagemJornal", "Oswald", 60, 10,
    "Monte um quadro de evidências com recortes e ligações entre os fatos. Dê crédito e confira a permissão de uso da live."],
  "cartaz": ["Cartaz animado", "Editorial", "ColagemJornal", "Anton", 30, 11,
    "Monte o cartaz por camadas. Deixe data, local e atração legíveis no quadro final e confira as autorizações das fotos."],
  "dublagem": ["Dublagem", "Cortes", "DemoUI", "Arimo", 30, 12,
    "Planeje trechos em português no ritmo da fala original. Trate a voz e preserve a trilha e os efeitos. Use material autorizado."],
  "cortes": ["Cortes de live", "Cortes", "DemoUI", "Bebas Neue", 60, 13,
    "Escolha o trecho pelo desfecho. Preserve o enquadramento do jogo, revise a transcrição e destaque a palavra falada sem cobrir a ação."],
};

function receita(id, familia, nome, resumo, cenas, opcoes = {}) {
  const [rotulo, categoria, template, fonte, fps, guia, direcao] = familias[familia];
  return { id, familia, rotulo, categoria, nome, resumo, cenas, template, fonte, fps, guia, direcao,
    skills: guia <= 8 ? [familia] : [], ...opcoes };
}

const abertura = (segundos, efeito = "corte") =>
  cena("Abertura", segundos, "video", efeito, "hookPhrase1", "Use um vídeo em primeira pessoa. A ação começa no primeiro quadro.");
const prova = (segundos, fonte = "grupo") =>
  cena("Oferta no grupo", segundos, fonte, "corte", "midLabel1", "Escolha uma gravação com dados pessoais já cobertos. Mostre o produto e o preço.");
const chamada = (segundos, fonte = "grupo") =>
  cena("Convite", segundos, fonte, "convite", "ctaText", "Deixe o convite na caixa branca sem cobrir a oferta.");
const fim = (segundos, fonte = "produto") =>
  cena("Fechamento", segundos, fonte, "surgir", "ctaText", "Finalize com uma ação curta e tempo para ler.");
const tela = (nome, segundos, efeito, campo, dica) => cena(nome, segundos, "tela", efeito, campo, dica);
const lancamento = { skills: [produto, "launch-video", "motion-effects", "hyperframes", "hyperframes-animation", "cinetic-studio", "cinetic"] };
const animacao = ["hyperframes", "hyperframes-animation"];

export const receitasVideo = [
  receita("grupo-pov", grupo, "POV de ofertas", "Moto em primeira pessoa, grupo em tela cheia e convite branco.", [
    abertura(3.2, "palavras"), prova(2.1), chamada(7.7),
  ], { template: "StyleA_CapCutRaiz" }),
  receita("demo-sistema", produto, "Sistema em ação", "Da pesquisa ao resultado, com cursor e zoom nos recursos.", [
    tela("O problema", 2.5, "aproximar", "hookPhrase1", "Apresente a tarefa usando a primeira captura do sistema."),
    tela("A busca", 4, "digitar", "hookPhrase2", "Escreva a consulta que a pessoa faria."),
    tela("O filtro", 4.5, "cursor", "midLabel1", "Mostre o clique no controle que muda o resultado."),
    tela("O resultado", 6, "expandir", "midLabel2", "Amplie a região com o resultado real e deixe a tela respirar."),
    fim(3, "tela"),
  ], lancamento),
  receita("curiosidade", "reel-3d-curiosidade", "Mundo em miniatura", "Uma pergunta explicada com cenas 3D em escala.", [
    cena("Pergunta", 6, "modelo", "aproximar", "hookPhrase1", "Mostre o objeto em primeiro plano."),
    cena("Cenário", 12, "modelo", "panorama", "hookPhrase2", "Abra o enquadramento para apresentar o espaço."),
    cena("Comparação", 18, "modelo", "corte", "midLabel1", "Use referências de escala real e verificável."),
    cena("Demonstração", 20, "modelo", "aproximar", "midLabel2", "Acompanhe o elemento principal sem saltos de direção."),
    cena("Explicação", 16, "modelo", "palavras", "barraTexto", "Sincronize as palavras com a ação no plano."),
    fim(6, "modelo"),
  ]),
  receita("grupo-dividido", grupo, "Tela dividida", "Vídeo e ofertas rolando juntos, um em cada metade.", [
    cena("Duas telas", 4, "dupla", "corte", "hookPhrase1", "Selecione o vídeo de cima e a captura do grupo para baixo."),
    prova(5, "dupla"), chamada(6, "dupla"),
  ], { template: "StyleC_TelaDivididaCrua", fonte: "Arimo" }),
  receita("dados-3d", "reel-motion-3d-dados", "Dados em movimento", "Globo, escala e comparação visual de números.", [
    cena("Pergunta", 4, "modelo", "aproximar", "hookPhrase1", "Abra no enquadramento para o qual a câmera voltará."),
    cena("Contexto", 10, "modelo", "panorama", "hookPhrase2", "Localize o acontecimento no globo."),
    cena("Escala", 15, "grafico", "expandir", "midLabel1", "Use o gráfico com escala proporcional e fonte visível."),
    cena("Comparação", 16, "grafico", "cursor", "midLabel2", "Destaque a diferença entre os dados verificados."),
    cena("Retorno", 9, "modelo", "recuar", "barraTexto", "Volte ao enquadramento inicial."),
  ]),
  receita("produto-3d", produto, "Celular em 3D", "Produto em perspectiva com notificações em sequência.", [
    cena("Aparelho", 1.5, "modelo", "recuar", "hookPhrase1", "Mostre o produto de imediato."),
    cena("Notificações", 2.5, "tela", "surgir", "midLabel1", "Destaque uma notificação por vez."),
    fim(2, "modelo"),
  ], { template: "Celular3D", skills: [produto, ...animacao] }),
  receita("grupo-direto", grupo, "Corte no ritmo", "Gancho curto e corte seco da rua para a oferta.", [
    abertura(2.6), prova(5.4), chamada(7),
  ], { template: "StyleA_CapCutRaiz", fonte: "Arimo" }),
  receita("sistema-tour", produto, "Tour do aplicativo", "Apresente vários recursos em uma sequência guiada.", [
    tela("Visão geral", 4, "recuar", "hookPhrase1", "Mostre a interface inteira antes de entrar nos detalhes."),
    tela("Entrada", 6, "digitar", "hookPhrase2", "Digite o primeiro pedido do usuário."),
    tela("Primeiro recurso", 7, "cursor", "midLabel1", "Aponte para a interação principal."),
    tela("Segundo recurso", 7, "aproximar", "midLabel2", "Mostre uma etapa que elimina trabalho manual."),
    tela("Resultado", 8, "expandir", "barraTexto", "Use uma tela real de resultado com informação suficiente."),
    fim(4, "tela"),
  ], lancamento),
  receita("produto-jornal", produto, "Manchete de produto", "Manchetes, fotos e marca-texto em ritmo de notícia.", [
    cena("Manchete", 4, "arquivo", "recorte", "hookPhrase1", "Recorte a manchete e destaque uma palavra."),
    cena("Contexto", 8, "arquivo", "panorama", "hookPhrase2", "Identifique a fonte e explique o problema."),
    cena("Evidência", 9, "produto", "aproximar", "midLabel1", "Mostre o detalhe que sustenta a afirmação."),
    cena("Demonstração", 15, "tela", "cursor", "midLabel2", "Apresente o produto em uso."), fim(7),
  ], { template: "ColagemJornal", fonte: "Anton", skills: [produto, ...animacao] }),
  receita("esquete", "reel-ps2-ecom-skit", "Esquete retrô", "Uma cena curta com humor de console e produto em foco.", [
    cena("Situação", 4, "modelo", "corte", "hookPhrase1", "Situe a ação e a posição dos personagens."),
    cena("Entrega", 5, "produto", "aproximar", "midLabel1", "Use o plano do contato com o produto."),
    cena("Reação", 5.5, "modelo", "corte", "midLabel2", "Mostre a reação depois do gesto."), fim(3),
  ]),
  receita("documentario", "reel-doc-editorial", "Arquivo documental", "Uma câmera percorre imagens e documentos de época.", [
    cena("Arquivo", 7, "arquivo", "aproximar", "hookPhrase1", "Mostre o primeiro documento com data legível."),
    cena("Mapa", 15, "arquivo", "panorama", "hookPhrase2", "Ligue dois pontos do mapa à narração."),
    cena("Descoberta", 24, "arquivo", "recorte", "midLabel1", "Destaque o registro mais importante."),
    cena("Contexto", 22, "arquivo", "aproximar", "midLabel2", "Deixe o documento em foco durante a explicação."),
    cena("Desfecho", 12, "arquivo", "recuar", "barraTexto", "Revele a relação entre os documentos."),
  ]),
  receita("grupo-narrado", grupo, "Oferta narrada", "Voz, legenda por palavra e prova no grupo.", [
    abertura(3, "palavras"), cena("Motivo", 4, "video", "palavras", "hookPhrase2", "Faça o corte na pausa da fala."),
    prova(6), chamada(6.6),
  ]),
  receita("produto-motion", produto, "Impacto tipográfico", "Cortes rápidos, texto em movimento e produto em primeiro plano.", [
    cena("Gancho", 2, "produto", "expandir", "hookPhrase1", "Mostre o produto com uma frase curta."),
    cena("Benefício", 2, "produto", "palavras", "midLabel1", "Uma palavra em destaque por vez."),
    cena("Detalhe", 2, "tela", "aproximar", "midLabel2", "Destaque a evidência."), fim(2),
  ], { fonte: "Archivo Black", skills: [produto, "motion-effects", "cinetic-studio"] }),
  receita("colagem", "video-vox-colagem", "Recortes de papel", "Colagem editorial com textura e cortes marcados.", [
    cena("Pergunta", 3, "arquivo", "recorte", "hookPhrase1", "Abra com um recorte grande e uma pergunta."),
    cena("Personagem", 6, "arquivo", "recorte", "hookPhrase2", "Mude a expressão do personagem por cortes."),
    cena("Evidência", 9, "arquivo", "panorama", "midLabel1", "Substitua o fundo pelo documento em destaque."),
    cena("Conclusão", 6, "arquivo", "recorte", "midLabel2", "Reúna os elementos em um quadro."),
  ], { formato: "16:9" }),
  receita("grupo-meme", grupo, "Meme de faixa branca", "Reação com legenda no topo e virada para o grupo.", [
    cena("Reação", 3.5, "video", "faixa", "hookPhrase1", "Use a faixa branca no alto para a piada."),
    prova(5.5), chamada(6),
  ], { template: "StyleD_MemeLegendaBranca", fonte: "TikTok Sans" }),
  receita("gameplay", "reel-gameplay-hud", "Guia de gameplay", "A jogada em tela cheia com indicadores de progresso.", [
    cena("Objetivo", 4, "video", "painel", "hookPhrase1", "Abra com a ação do jogo visível."),
    cena("Instrução", 14, "video", "painel", "hookPhrase2", "Apresente o primeiro passo."),
    cena("Decisão", 23, "video", "cursor", "midLabel1", "Direcione a atenção ao detalhe da jogada."),
    cena("Resultado", 20, "video", "painel", "midLabel2", "Mostre a consequência da ação."), fim(5, "video"),
  ]),
  receita("tinta", "tinta", "História em tinta", "Contorno desenhado, cores chapadas e legenda amarela.", [
    cena("Rosto", 2.5, "arte", "aproximar", "hookPhrase1", "Abra em um rosto expressivo."),
    cena("Plano geral", 3, "arte", "panorama", "hookPhrase2", "Mostre o lugar e a ação."),
    cena("Detalhe", 2, "arte", "corte", "midLabel1", "Corte para um detalhe decisivo."),
    cena("Reação", 2.5, "arte", "palavras", "midLabel2", "A reação encerra o trecho."),
  ]),
  receita("quadro-live", "quadro-live", "Quadro de evidências", "Trechos de uma live conectados como pistas no mural.", [
    cena("Primeira pista", 5, "video", "recorte", "hookPhrase1", "Mostre o instante que cria a dúvida."),
    cena("Contexto", 16, "video", "panorama", "hookPhrase2", "Apresente a origem e o autor do trecho."),
    cena("Segunda pista", 22, "video", "recorte", "midLabel1", "Associe o segundo trecho à primeira pista."),
    cena("Conclusão", 20, "video", "recuar", "midLabel2", "Reúna as pistas e revele o desfecho."),
  ], { skills: animacao }),
  receita("cartaz", "cartaz", "Cartaz de evento", "Atrações, data e local entram em camadas.", [
    cena("Abertura", 3, "arte", "aproximar", "hookPhrase1", "Comece pelo fundo com o nome do evento."),
    cena("Atrações", 8, "arte", "surgir", "midLabel1", "Revele as atrações em sequência."),
    cena("Data e local", 6, "arte", "expandir", "midLabel2", "Confira data, local e horário."), fim(6, "arte"),
  ], { skills: animacao }),
  receita("dublagem", "dublagem", "Dublagem em português", "Falas em blocos sincronizados com a imagem original.", [
    cena("Primeira fala", 6, "video", "palavras", "hookPhrase1", "Ajuste o tempo ao fim da primeira frase."),
    cena("Contexto", 13, "video", "palavras", "hookPhrase2", "Mantenha a intenção ao traduzir."),
    cena("Explicação", 22, "video", "palavras", "midLabel1", "Revise a pronúncia e as pausas."),
    cena("Conclusão", 17, "video", "palavras", "midLabel2", "Confira a sincronia ouvindo a faixa final."),
  ]),
  receita("cortes", "cortes", "Melhor momento", "Começo direto e legenda que acompanha a fala.", [
    cena("Gancho", 3, "video", "palavras", "hookPhrase1", "Comece um instante antes da ação."),
    cena("Preparação", 12, "video", "palavras", "hookPhrase2", "Retire silêncios sem cortar a frase."),
    cena("Momento principal", 13, "video", "palavras", "midLabel1", "Deixe a ação central visível."),
    cena("Reação", 6, "video", "corte", "midLabel2", "Encerre depois da reação natural."),
  ]),
];
