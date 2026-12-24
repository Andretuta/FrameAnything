<h1 align="center">
  <a href="https://andretuta.github.io/FrameAnything/pt-BR/"><img src="docs/marca/banner.webp" width="100%" alt="FrameAnything"></a>
</h1>

<p align="center">
  <b>Edite vídeos com as suas palavras.</b><br>
  Importe um clipe, diga o que quer mudar e veja o corte se atualizar.<br>
  O MP4 final é gravado no seu próprio computador.
</p>

<p align="center">
  <a href="README.md">English</a> · <b>Português (Brasil)</b> · <a href="https://andretuta.github.io/FrameAnything/pt-BR/#notes">Novidades</a>
</p>

<p align="center">
  <a href="https://github.com/Andretuta/FrameAnything/releases/latest"><img src="docs/marca/pt/baixar.webp" width="270" alt="Baixar para Windows. Grátis, cerca de 590 MB."></a>
  <a href="https://andretuta.github.io/FrameAnything/pt-BR/"><img src="docs/marca/pt/site.webp" width="270" alt="Visitar o site. Estilos, filmes e novidades."></a>
  <a href="https://apoia.se/frameanything"><img src="docs/marca/pt/apoio.webp" width="270" alt="Apoiar o projeto em apoia.se/frameanything."></a>
</p>

## Veja funcionando

<p align="center">
  <a href="showcase/iris/FrameAnything-IRIS.mp4"><img src="docs/marca/pt/iris.webp" width="270" alt="Assistir a Cut on red, anúncio de câmera de 45 segundos."></a>
  <a href="showcase/FrameAnything.mp4"><img src="docs/marca/pt/orbit.webp" width="270" alt="Assistir a Orbit Vinyl Night, um disco em quatro estilos, 52 segundos."></a>
  <a href="https://andretuta.github.io/FrameAnything/pt-BR/#use-cases"><img src="docs/marca/pt/foilrush.webp" width="270" alt="Assistir a FOILRUSH, trailer de jogo de corrida de 12 segundos."></a>
</p>

O pedido digitado no chat em **Cut on red**:

> Monte meus clipes da IRIS em 8 segundos. Faça o corte coincidir com o disparo. Termine com “Cinema de bolso”.

<details>
<summary><b>Sobre estes filmes</b></summary>

**Cut on red** tem 45 segundos, com [versão vertical](showcase/iris/FrameAnything-IRIS-9x16.mp4) e [legendas e notas de montagem](showcase/iris/README.md). Aos 16,50 segundos, o anúncio da câmera passa inteiro. O último quadro volta para a edição no chat. Veja como muda só a frase e [assista ao anúncio revisado](showcase/iris/IRIS-01.mp4). O filme usa planos 3D preparados e mostra uma sessão resumida no piloto local. A [skill de montagem](recursos/skills/edit-by-handoff/SKILL.md) acompanha o estúdio. As ferramentas do piloto ficam desligadas na prévia distribuída.

**Orbit Vinyl Night** mostra uma capa de disco em quatro estilos, a comparação das transições, o ajuste de volume e a exportação em 9:16 e 4:5. [Confira os capítulos e o código da animação](showcase/README.md).

**FOILRUSH** é um trailer conceitual de jogo de corrida exportado com o Cinetic. Acompanhe a perseguição, a vista aérea e a entrada do título.

</details>

## O que dá para fazer

<p align="center">
  <a href="#usar-o-estúdio"><img src="docs/marca/pt/chat.webp" width="270" alt="Editar no chat. Peça, compare e aplique."></a>
  <a href="motion_pacotes/_externos/README.md"><img src="docs/marca/pt/estilos.webp" width="270" alt="538 estilos, todos com prévia em vídeo."></a>
  <a href="#usar-o-estúdio"><img src="docs/marca/pt/editor.webp" width="270" alt="Editor de cenas. Tempo, legenda, clipe e movimento."></a>
  <a href="#motores"><img src="docs/marca/pt/motores.webp" width="270" alt="Três motores: Cinetic, HyperFrames e RAEA."></a>
  <a href="#usar-o-estúdio"><img src="docs/marca/pt/vozes.webp" width="270" alt="Vozes e clipes com ElevenLabs e Higgsfield, opcionais."></a>
  <a href="#ferramentas-de-exportação"><img src="docs/marca/pt/gravar.webp" width="270" alt="Gravar MP4 em 9:16, 4:5 e 16:9 no seu PC."></a>
</p>

## Baixar

1. Abra a **[versão mais recente](https://github.com/Andretuta/FrameAnything/releases/latest)** e execute o `Setup.exe`. É para Windows de 64 bits e tem cerca de 590 MB.
2. Escolha uma pasta vazia em um disco local. Não precisa de conta nem de senha de administrador.
3. Abra o **FrameAnything** e siga o tutorial de cinco passos. Ele começa em inglês: escolha **Português** no alto da janela.

> **Para gravar MP4**, use uma placa NVIDIA com o driver instalado e Chrome ou Edge.

> **Aviso do Windows.** O instalador ainda não tem assinatura de editor, então o Windows pode mostrar “O Windows protegeu o computador”. Confira se você baixou o arquivo deste repositório e se o código SHA-256 é igual ao do `SHA256SUMS.txt`. Depois, escolha **Mais informações → Executar assim mesmo**.

As próximas versões chegam pelo próprio estúdio, em **Configurações → Idioma e atualizações → Verificar atualizações**.

### Primeira abertura

No tutorial, use **Próximo**, **Voltar** ou **Pular**. Ao final, escolha **Começar** ou **Conectar IA**. Na versão portátil, extraia o pacote inteiro antes de abrir o iniciador.

<details>
<summary><b>Idioma e tutorial</b></summary>

- Use o globo na barra superior ou abra **Configurações → Idioma e atualizações**. Para repetir a apresentação, clique em **Rever tutorial**.
- O navegador guarda o idioma e a conclusão do tutorial nesse perfil e endereço local. Trocar o idioma preserva o rascunho do chat, nomes, legendas, arquivos e instruções personalizadas.
- As novas respostas e perguntas da IA seguem o idioma da interface, salvo pedido diferente. Você pode pedir um roteiro, legenda ou narração em outro idioma. Conversas anteriores e documentos originais de receitas continuam como foram escritos.

</details>

### Primeiro minuto, sem conta de IA

1. No chat, abra **Skills de vídeo → Cinetic Studio → Ensaiar exemplo**. Em telas pequenas, procure no botão **+**. Percorra o exemplo de seis segundos para inspecionar um corte.
2. Volte ao chat e use **+** para trazer um clipe local. Em **Cena**, altere a **Legenda da cena** e confira a prévia. Em **Vídeo**, ajuste os quadros por segundo.
3. Escolha **Salvar e gravar MP4**. Selecione os formatos, confirme em **Gravar MP4** e abra **Estúdio → Gravações** para assistir ou baixar. **Mapa de cortes** salva o arquivo `edit.json`.

Para testar sem importar mídia, use **Cinetic Studio → Gravar exemplo**. A simulação de campanha serve para ensaio. **Gravar MP4** produz o arquivo.

### Deixar a IA escolher as referências

Conecte uma IA com ferramentas em **Configurações → Provedores**, escolha o modelo no chat e descreva o que quer ver. Experimente este pedido:

> Crie uma vinheta tranquila de cinco segundos para um clube de leitura. Comece com uma onda azul e o nome ‘Margem’. Termine com ‘Encontro às 18h’. Faça as letras acompanharem a água.

<details>
<summary><b>Como funciona a biblioteca de skills</b></summary>

**Skills de vídeo → Deixar a IA escolher skills** vem ligada. O modelo pode pesquisar a biblioteca, ler os guias e escolher até três referências úteis ao pedido. Abra as atividades do chat para ver o que ele consultou e como pretende usar cada escolha. As edições aparecem em etapas separadas. Desligue a opção para pular a biblioteca naquele pedido. Com uma conexão só de texto, insira um trecho manualmente.

O aplicativo inclui Cinetic Studio e Cinetic 2. As coleções importadas ficam no computador. A IA escolhida pode receber o índice e o material que consultar. ElevenLabs e Higgsfield são opcionais. Confira [como funciona o acesso às skills](docs/SKILLS-VIDEO.md).

</details>

## Usar o estúdio

| Tarefa | Onde fazer |
| --- | --- |
| **Dirigir a edição** | Conecte uma conta em **Configurações → Provedores** e escolha o modelo no chat. **Criar** permite editar. **Planejar** e **Perguntar** trabalham em modo de leitura. Alguns provedores respondem apenas por texto. |
| **Retomar o trabalho** | Abra uma conversa no histórico à esquerda. Nas demais telas, o botão **IA** traz a mesma conversa para a lateral. |
| **Escolher um estilo** | Em **Estilos**, compare 21 receitas de vídeo e 18 pacotes Motion originais. Os 39 trazem uma prévia de cinco segundos, que começa sem som. Escolha o criativo de destino antes de aplicar uma receita. A aba **Novos** traz mais 499 estilos e movimentos, cada um com um vídeo curto, para levar ao chat. Veja a [galeria de estilos](motion_pacotes/_externos/README.md). |
| **Comparar versões** | Em **Campanhas**, abra uma variação. Use **Editar no chat** em uma resposta ou vá ao **Editor** para ajustar cenas, enquadramento, tipografia e som. |
| **Adicionar voz ou clipe** | Conecte ElevenLabs ou Higgsfield em **Configurações → Provedores → Vídeo e voz**. Confira o serviço e o custo antes de gerar. A amostra do navegador usa a voz do sistema. |
| **Proteger gravações de grupos** | Na cena, escolha **Gravação do grupo** ou **Vídeo + grupo**. A leitura de texto exige modelos locais. Confira o vídeo final, sobretudo em rolagens rápidas, nomes, avatares e áudio. |

### Motores

| Motor | O que desenha | De onde vem |
| --- | --- | --- |
| **Cinetic** | Cortes, legendas, movimento e som. É ele que junta todas as cenas no MP4 final. | Incluído |
| **HyperFrames** | Cenas 2D com formas e letras animadas | Opcional, em **Configurações → Motores** |
| **RAEA** | Cenas 3D com a luz e os materiais finais | Opcional, em **Configurações → Motores** |

No [piloto de produção por pedido](docs/MOTORES-OPCIONAIS.md), a IA conectada pode escolher um motor verificado por cena e explicar a escolha. Em **Gravar MP4**, você pode trocar o motor de uma cena 2D só para essa exportação. Nas cenas 3D, ajuste a câmera no chat e confira o enquadramento localmente.

### Formatos de exportação

| Formato | Tamanho | Uso comum |
| --- | --- | --- |
| 9:16 | 1080 × 1920 | Reels e Shorts |
| 4:5 | 1080 × 1350 | Publicações no feed |
| 16:9 | 1920 × 1080 | Demonstrações de produto |

O motor grava a 24, 30 ou 60 fps em H.264, com áudio AAC estéreo a 48 kHz. Confere o arquivo final, incluindo a contagem de quadros e os níveis de áudio. A gravação local dispensa créditos de IA.

### Privacidade e dados locais

> **Atenção.** Use a prévia em um computador pessoal de usuário único. Outros processos locais podem acessar a API. Evite máquinas compartilhadas, exposição da porta na rede e túneis.

Por padrão, o servidor aceita conexões apenas no próprio computador. Edições e exportações usam a pasta local de dados. Guarde cópias dos projetos e das mídias originais vinculadas ao perfil do navegador.

Um provedor conectado recebe os pedidos e o contexto enviados a ele. Revise o material antes do envio e mantenha gravações privadas fora das solicitações externas de geração. Entre na conta pelo aplicativo ou pela página oficial do provedor.

O repositório exclui credenciais, conversas particulares, acervos importados, mídias do usuário e ambientes específicos da máquina.

### Atualizar sem perder o projeto

Em **Configurações → Idioma e atualizações**, veja a versão instalada e suas novidades. Salve as edições, conclua as exportações, feche abas extras e use **Verificar atualizações**. Confira o resumo em **Revisar atualização** antes de escolher **Atualizar e reiniciar**.

<details>
<summary><b>Atualização sem internet, cópias e recuperação</b></summary>

Para atualizar sem conexão, selecione **Abrir arquivo de atualização** e escolha o `.faupdate` assinado.

O atualizador confere a assinatura, o sistema e as dependências. Antes da troca, salva uma cópia verificada de `estudio.json` em `backups` dentro da pasta de dados. A versão anterior fica em `app.anterior`. Se o servidor novo não abrir, o programa tenta voltar à versão anterior. Continue fazendo cópias das mídias e do projeto.

O estúdio busca as novidades e as atualizações pequenas assinadas no [site do projeto](https://andretuta.github.io/FrameAnything/). Os instaladores completos ficam no [GitHub Releases](https://github.com/Andretuta/FrameAnything/releases). Cópias sem chave de verificação podem consultar apenas o número da versão pública. Atualize o código-fonte pelo Git e a instalação Debian pelo gerenciador de pacotes do sistema. Consulte o [guia de assinatura, pacotes e recuperação](docs/UPDATES.md).

</details>

## Apoie o projeto

<p align="center">
  <a href="https://apoia.se/frameanything"><img src="docs/marca/pt/faixa.webp" width="100%" alt="Ajude o FrameAnything a crescer. Um projeto brasileiro e independente. Apoiar no APOIA.se, em apoia.se/frameanything."></a>
</p>

O FrameAnything é grátis. Se ele ajuda o seu trabalho, apoie a manutenção e as novas funções em **[apoia.se/frameanything](https://apoia.se/frameanything)**. Uma estrela neste repositório e um [aviso quando algo quebrar](https://github.com/Andretuta/FrameAnything/issues) também ajudam.

## Para quem programa

### Rodar pelo código-fonte

Use Node.js 24 LTS com npm e uma versão recente do Chrome. Na raiz do projeto, execute

```sh
npm ci
npm run build
npm start
```

Abra [127.0.0.1:3000](http://127.0.0.1:3000/). Se a porta estiver ocupada, rode `npm start -- --port 3080` e abra a [porta 3080](http://127.0.0.1:3080/). Ao voltar, use o mesmo endereço e perfil do navegador para manter os vínculos com os arquivos importados.

### Ferramentas de exportação

Para gravar MP4 a partir do código-fonte, use Python 3.13, Chrome, FFmpeg e ffprobe no caminho de executáveis e uma GPU NVIDIA compatível com CUDA e H.264 NVENC. Ative um ambiente virtual do Python e instale as dependências de exportação do Cinetic.

```sh
python -m pip install numpy==2.5.1 Pillow==12.2.0 psutil==7.2.2 playwright==1.61.0
```

Inicie o estúdio nesse ambiente. Antes de uma exportação longa, use **Estúdio → Gravações → Verificar motor** e faça um teste curto. A proteção de gravações de grupos também requer os [modelos locais de reconhecimento de texto](docs/CINETIC.md#proteção-ao-gravar-uma-tela-de-grupo).

### Testar o piloto de criação com um pedido

Depois de compilar a interface, execute `node server.js --prod --pilot --host 127.0.0.1 --port 31727` e abra [o piloto local](http://127.0.0.1:31727/). Ele usa a biblioteca local de skills e guarda a própria campanha e as conversas em `dados/one-prompt-pilot/`. O piloto fica desligado na abertura normal e nos pacotes de distribuição.

<details>
<summary><b>O que pedir ao piloto</b></summary>

Em **Criar**, escolha um modelo com ferramentas e ative **Um pedido**. Para limitar a escolha, use **Skills de vídeo → Anexar à conversa**. Remover o último anexo desliga a seleção automática para aquele pedido. Experimente

> Crie uma vinheta de seis segundos para Noite Orbital. Mostre um disco de vinil girando com etiqueta laranja. Aos três segundos revele ‘Hoje, 20h’ em foco. Prepare 9:16 e 4:5 a 30 fps. Sem narração e sem gastar créditos de mídia.

O modelo desenha e anima as formas em um rascunho privado. Assista, peça uma alteração ou salve uma cópia. A exportação exige outra confirmação. Veja como retomar uma edição e os limites no [guia da conversa](docs/EDICAO-NO-CHAT.md).

</details>

### Desenvolvimento

Use `npm run dev` para iniciar o Vite. A versão de produção serve a interface e a API no mesmo endereço local. Comece pela [interface React](interface/src), pela [API local](server/api.js) ou pelo [motor Cinetic](server/motores/cinetic).

<details>
<summary><b>Comandos de teste</b></summary>

| Comando | O que confere |
| --- | --- |
| `npm test` | Servidor, traduções, armazenamento, edição, assinatura das atualizações e retorno à versão anterior |
| `node --test scripts/qa-codex.mjs` | Codex empacotado com um modelo local de teste e a ponte do estúdio. Defina `FRAMEANYTHING_QA_CODEX` para o executável 0.179.0 verificado. O Actions faz esse preparo. |
| `npm run typecheck` e `npm run lint` | Tipos e sintaxe |
| `npm run test:interface` e `npm run test:abas` | Fluxos no navegador, teclado, acessibilidade, tutorial e telas responsivas com dados de teste |
| `npm run test:fluidez` | Digitação e troca de tela durante uma resposta em andamento |
| `npm run test:nativo` | Compilação e comparação das três rotinas em Rust com a implementação portátil |
| `npm run test:motores-cena` | Dados de cena, movimento, repetição de quadros e cancelamento com material fictício |
| `npm run test:pacotes` | Proteções do empacotamento, integridade dos arquivos e assinaturas |
| `npm run test:cinetic` | Exportação com GPU, reprodução, download e áudio |
| `node --test showcase/timeline.test.mjs` | Ritmo, digitação, edição e escolha de formatos no vídeo de apresentação |

O [GitHub Actions no Windows e no Linux](https://github.com/Andretuta/FrameAnything/actions/workflows/ci.yml) roda a cada envio para `main`, em propostas de alteração da `main` e por acionamento manual. Usa projetos descartáveis, provedores locais de teste e credenciais fictícias. Valida os contratos, os cofres nativos e a conversão de pixels em Rust. Contas reais, exportação com GPU e instaladores em ambiente gráfico precisam de testes próprios.

</details>

<details>
<summary><b>Guias</b></summary>

[Estúdio](docs/GUIA-ADSTUDIO.md), [mapa de funções](docs/MAPA-ADSTUDIO.md), [provedores](docs/CONTAS-IA.md), [integrações de mídia](docs/INTEGRACOES-MIDIA.md), [gravação](docs/CINETIC.md) e [motores opcionais](docs/MOTORES-OPCIONAIS.md). Alguns caminhos internos mantêm o nome AdStudio para preservar compatibilidade.

</details>

## Créditos e termos

[Cinetic e Cinetic Studio](https://github.com/Leonxlnx/cinetic/tree/ba59853731b5c1a8053fcdc979120f62921ce040) estão incluídos sob a [licença MIT](recursos/cinetic/LICENSE). Veja as [licenças de terceiros](LICENCAS.md) e os [créditos do vídeo](showcase/README.md#credits).

[HyperFrames](https://github.com/heygen-com/hyperframes), da HeyGen e colaboradores · [RAEA](https://github.com/shinyobjectz/raea), de Shane Murphy e colaboradores.

FrameAnything é uma adaptação independente do [PANDORA Gratuito](https://github.com/Suaviiiii/PANDORA-Studio), criado por **[Suavi](https://github.com/Suaviiiii)**. O canal original é [@SidSuavi no YouTube](https://www.youtube.com/@SidSuavi).

Consulte a [licença original](LICENSE.md) para conhecer as condições de uso do código de origem.
