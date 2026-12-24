# Motores de vídeo embutidos no estúdio (projeto 2 de 3) — desenho

Data: 2026-12-16 · Estado: **aprovado pelo dono em 16/12/2026; nada implementado.** Lido por um revisor antes da entrega.
Plano que implementa este desenho: `docs/superpowers/plans/2026-12-16-motores-embutidos.md`.
Projeto anterior: `docs/superpowers/specs/2026-12-14-conversa-ia-no-estudio-design.md` (conversa, já implementada).

## Para quê

O dono quer que o AdStudio grave anúncios de verdade, comandado pela IA do chat, com três motores de vídeo
**embutidos**: Remotion, HyperFrames e RAEA (Render Anything Engine). O objetivo, nas palavras dele: "a ideia é fazer
algo opensource e facilitar para maioria das pessoas que nao sabem usar". Quem usa é leigo: instala uma vez, pede no
chat e recebe o MP4.

Como está hoje (conferido em 16/12/2026, branch `2026-12-14-conversa-ia-no-estudio`, commit `be8fcda`):

- A exportação é simulada. `GET /api/ads/render-stream` (`server/api.js:371`) avança quatro etapas de texto fixo e
  marca o criativo como pronto sem gerar arquivo. O estado declara `simulado: ["render", "higgsfield", "ocr", "clipes"]`
  (`server/adsStore.js:241`).
- Nenhum dos três motores está no AdStudio. A Remotion aparece só como texto na tabela de níveis
  (`interface/src/studio/engine.js:122` e `:129`) e existe no PC apenas no kit da skill `curiosidade-3d`, fora do
  repositório. O HyperFrames existe como skills do Claude Code (`npx hyperframes`) e, no estúdio, só como texto de
  receita (`server/receitasVideo.js:51`). O RAEA não está instalado.
- O repositório tem o motor HTML do PANDORA (`motor_html/`). Ele lê o formato do HyperFrames e grava com o Chrome sem
  janela direto no codificador da placa (AMF ou NVENC). Quem o usa é o núcleo Python: vídeo longo (`render.mjs`), vídeo
  100% animado (`animado.mjs`) e geração no navegador (`gerar_navegador.mjs`). As peças dele vêm só do instalador do
  PANDORA, que não rodou nesta pasta.
- O AdStudio (`node server.js`) não tem instalador nem atalho. O instalador do PANDORA (`instalador/instalar.ps1`) traz
  Python, PyTorch e modelos de voz, pesados para quem só quer anúncios, e o FFmpeg vem do ambiente Python.
- As mídias das cenas ficam no navegador (IndexedDB `estudio.midia.v1`, `interface/src/studio/midiaCenas.js`). O
  servidor guarda só referências opacas.
- Cena sem mídia é só um aviso (`MISSING_MEDIA`, nível WARN, `interface/src/studio/engine.js:471`). No lugar da mídia,
  o palco desenha um esboço (`Esboco`, `interface/src/telas/estudio/PalcoMontagem.jsx:50`), e a prova de grupo mostra
  um feed de WhatsApp com ofertas inventadas (`WhatsAppProofFeed`, `interface/src/telas/estudio/PreviewPlayer.jsx:186`).
- A cobertura de telefones é simulada: `POST /api/ads/ocr-mask` (`server/api.js:356`) só liga uma marcação e escreve um
  número fixo de telefones "mascarados".
- Aplicar um pacote de motion só copia a cor e cria cenas genéricas (`cenasPacote`, `server/montagem.js:6`). O editor
  nunca roda o HTML do pacote.
- O palco do editor desenha as cenas em HTML e CSS (imagem, vídeo, transformações), sem canvas.
- O PC do dono tem NVIDIA GeForce RTX 3060, Node 25 e FFmpeg no PATH (WinGet).

## O que o dono decidiu (palavras dele)

1. "preciso que esteja embutido": os motores não podem depender do Claude Code, das pastas de skills nem de projetos
   soltos no PC.
2. "tem que ter remotion e hyperframes e o RAEA render anything engine".
3. "a ideia é fazer algo opensource e facilitar para maioria das pessoas que nao sabem usar".
4. Caminho: a porta única de gravação (proposta em 16/12 e aceita quando ele escolheu como a Remotion entra).
5. Remotion: "Complemento de um clique". O AdStudio funciona sem ela, e a pessoa liga a Remotion em Ajustes, aceitando
   a licença.
6. Telefones do grupo: "Cobrir sozinho, nesta obra". Uma fase deste projeto acha e cobre os números antes de gravar.
   Até ela ficar pronta, criativo com gravação do grupo não grava; o resto grava normalmente.

## Objetivos

1. **Gravação real.** O botão de gravar e a IA do chat produzem MP4 de verdade em 9:16 (1080×1920) e 4:5 (1080×1350).
   A barra mostra o andamento real, e "pronto" só aparece depois que o arquivo é conferido.
2. **Três motores atrás de uma porta única.** HyperFrames e RAEA vêm na instalação; a Remotion é complemento de um
   clique.
3. **A IA comanda.** A IA do chat vê as receitas com o motor e a disponibilidade, manda gravar e acompanha, pelas
   mesmas ações que a conversa já usa.
4. **Acabamento único na placa de vídeo.** Toda gravação termina no mesmo passo: H.264 High, áudio AAC, volume em
   -14 LUFS e `faststart`.
5. **Instalação para leigos.** Um instalador próprio do AdStudio, leve, baixa os motores em versões fixas e conferidas,
   dentro da pasta, cria o atalho e mostra a licença de cada motor. A pessoa não abre terminal nem configura nada.
6. **O editor mostra o que vai sair.** No HyperFrames, o palco e o MP4 vêm da mesma composição. No RAEA e na Remotion,
   o editor mostra quadros gravados pelo próprio motor.
7. **Telefones cobertos sozinhos.** As gravações do grupo têm os números achados, cobertos e conferidos antes de
   entrar num vídeo.

## Fora deste projeto (não fazer)

- Voz gerada (OmniVoice, ElevenLabs) e legenda sincronizada pelo Whisper. A gravação usa o áudio que o criativo já
  tem: o som das cenas, a trilha e um áudio enviado pela pessoa.
- Higgsfield de verdade.
- Mac e Linux. O primeiro alvo é Windows 10 e 11.
- Publicar em Meta ou TikTok.
- A IA escrevendo modelos novos em código. Fica para depois deste projeto, só para HyperFrames e RAEA; na Remotion,
  nunca.
- Gravação na nuvem (HyperFrames cloud, Remotion Lambda, Cloud Run).
- Conta do RAEA e a biblioteca de modelos dele, que pede conta.
- A animação própria dos 18 pacotes de motion em 9:16 e 4:5. Os pacotes continuam como hoje.
- O núcleo Python do PANDORA, o `motor_html/` e o instalador do PANDORA: este projeto não mexe neles.
- Cobrir nomes e fotos de perfil dos membros do grupo. Só os telefones entram.

## O que seria fracasso mesmo funcionando

- Gravar no processador quando a placa de vídeo serve (regra do estúdio, `AGENTS.md`).
- Avisar "pronto" sem um arquivo de verdade conferido.
- Pedir que a pessoa escolha o motor, abra o terminal, instale algo à mão ou digite chave.
- Sair no vídeo o telefone de alguém do grupo.
- Sair no vídeo um esboço ou conteúdo inventado no lugar da mídia de verdade.
- Distribuir código cuja licença proíbe: a Remotion dentro do repositório ou do instalador padrão, ou o RAEA dentro de
  um produto pago.
- O HyperFrames mandar dados de uso sem a pessoa saber.
- Perder campanha ou rascunho por causa de uma gravação que falhou.
- O MP4 sair diferente do que o editor mostrava.
- Mexer na configuração global do PC (git, npm, PATH) para um motor funcionar.

## Caminhos considerados

| Caminho | Como seria | Por que sim ou não |
|---|---|---|
| **A. Porta única de gravação (escolhido)** | Cada receita diz qual motor grava. A IA escolhe a receita e preenche os campos; o servidor manda para o motor certo; tudo passa pela mesma fila, pelo mesmo acabamento e pela mesma conferência. | Resultado previsível para leigos, uma só forma de acompanhar, e respeita a regra da Remotion de só aceitar modelos prontos. Custa mais trabalho no começo. |
| B. Três ferramentas soltas para a IA | A IA escreve o código da cena a cada vídeo e chama o motor direto. | O resultado varia, gasta mais cota da IA e, na Remotion, vai contra os termos: o usuário final não pode editar nem enviar código Remotion. |
| C. Um motor só, convertendo os outros | Tudo em um motor; os outros só como conversão. | Contraria "tem que ter os três". |
| D. O motor HTML do PANDORA no lugar do HyperFrames oficial | Ligar `motor_html/render.mjs` ao AdStudio. | Já grava na placa (AMF e NVENC), mas não é o HyperFrames que o dono pediu. Continua servindo só ao núcleo Python. |

## Como funciona

### Visão geral

```
chat ou botão Gravar
  → gravar_criativo(id, formatos)              server/acoes.js
  → fila da placa (um trabalho pesado por vez)   server/motores/
      1. preparar: congela a variação, confere a mídia, recebe os arquivos do navegador
         e troca cada gravação do grupo pela versão com os telefones cobertos
      2. montar: o motor da receita escolhe o adaptador
           hyperframes  → composição HTML da montagem
           raea         → modelo TSX do RAEA + campos
           remotion     → modelo TSX da Remotion + inputProps (se instalada)
      3. gravar: o motor gera um arquivo intermediário por formato
      4. acabamento: FFmpeg na placa → MP4 final
      5. conferência: ffprobe, volume e primeiro quadro
  → dados/saida/<campanha>/<código>-9x16.mp4 e -4x5.mp4
  → eventos reais em /api/studio/render-stream
```

### 1. Dois tipos de criativo

- **Montagem (HyperFrames).** É o criativo de hoje: lista de cenas com fonte, efeito, legenda e duração
  (`interface/src/studio/montagem.js`). A pessoa e a IA continuam mudando ordem, duração, efeito e legenda com as ações
  de cena que já existem.
- **Ficha (RAEA ou Remotion).** O criativo de uma receita com motor próprio não tem lista de cenas: tem os campos do
  modelo (textos, espaços de mídia, cores, fonte e duração), preenchidos num formulário ou pela IA com
  `editar_variacao`. As ações de cena não valem para ele.

As receitas que já existem (`server/receitasVideo.js`, `server/bibliotecaVideo.js`) ganham o campo `motor`:
`"hyperframes"` (padrão), `"raea"` ou `"remotion"`. Cada receita com motor próprio tem uma pasta
`modelos/<motor>/<id>/` com:

- `modelo.json`: id, nome, motor, formatos aceitos, campos (com tipo e tamanho, no vocabulário de `CAMPOS_CENA` e
  `FONTES_CENA`), duração, licença e origem;
- os arquivos do motor (`.tsx`). Os modelos são código do próprio AdStudio, com a licença dele.

`listar_opcoes`, que a IA já usa para consultar receitas e modelos, passa a dizer o motor de cada receita e se ela está
disponível (motor instalado e conferido). Uma receita indisponível aparece com o motivo, por exemplo "Instale a
Remotion em Ajustes".

### 2. Só mídia de verdade vai para o MP4

A gravação recusa um criativo enquanto faltar mídia em alguma cena ou espaço do modelo, e diz qual falta. O esboço do
palco e o feed de WhatsApp inventado continuam só como prévia de edição e nunca são gravados. Os desenhos prontos do
estúdio (`DESENHOS`: xícara, avião, planeta...) contam como mídia, porque são conteúdo do próprio estúdio.

Para o Gate técnico, `MISSING_MEDIA` vira bloqueio de gravação; no editor, continua aviso.

### 3. HyperFrames: a montagem inteira

O HyperFrames é o motor que sempre vem instalado e monta qualquer criativo de montagem. `server/motores/hyperframes/`
compila a variação (cenas, campos de texto, efeitos de `EFEITOS_CENA`, legenda, visual, formato e mídias) numa
composição HyperFrames: HTML com os atributos de tempo do HyperFrames e animação determinística, feita com Anime.js
(MIT, já é dependência do AdStudio) ou CSS. GSAP não é usado.

O palco do editor passa a mostrar essa mesma composição, para o preview e o MP4 serem iguais (ver "Minhas escolhas",
item 2). Cada formato é composto no próprio tamanho, sem recorte.

O pacote oficial `hyperframes` (npm) fica em `runtime/motores/hyperframes/`, com `package.json` e trava de versão
próprios, separado das dependências do AdStudio. A telemetria é desligada na instalação
(`hyperframes telemetry disable`), e o estado dela aparece em Ajustes.

Os pacotes de motion continuam como hoje: aplicar um pacote copia a cor e cria o plano de cenas.

### 4. RAEA: 3D e corte no ritmo

Os modelos de partida do RAEA são versões próprias de duas receitas 3D que já existem: produto em 3D e curiosidade em
3D. As outras receitas 3D continuam como montagem e pedem um vídeo 3D enviado pela pessoa, até ganharem modelo.

O adaptador roda `raea render modelo.tsx -o <intermediario>.mp4 --w <L> --h <A> --input campos.json` com o binário de
`runtime/motores/raea/`. No Windows, o RAEA codifica no processador com openh264 (H.264 Constrained Baseline e áudio
Opus); por isso a saída dele é intermediária, e o acabamento refaz a codificação na placa, com AAC.

O RAEA não pode mexer na configuração global do PC: nada de `git config --global raea.root` nem de `~/.raea`. Se
`raea render` precisar de uma área de trabalho, o AdStudio cria a dele em `dados/motores/raea/` e a indica só ao
processo da gravação.

### 5. Remotion: complemento de um clique

Ajustes > Motores mostra "Instalar Remotion". O botão exibe o resumo da licença (grátis para pessoa física e empresa
de até 3 pessoas; empresas maiores precisam da própria licença; link para os termos) e só instala depois que a pessoa
aceita. A instalação baixa do npm, no PC da pessoa, versões fixas de `remotion`, `@remotion/renderer` e
`@remotion/bundler` para `runtime/motores/remotion/`. Nada da Remotion vai no repositório nem no instalador padrão.

Só modelos prontos: a IA preenche `inputProps`, e nenhum código Remotion vindo da pessoa ou da IA é aceito, como os
termos pedem para aplicativos distribuídos. A gravação usa `renderMedia` com `hardwareAcceleration: "if-possible"`
(NVENC em placa NVIDIA, a partir da versão 4.0.484) e segue para o acabamento. Os modelos de partida são dois, escritos
para o AdStudio.

Sem a Remotion instalada, o AdStudio funciona igual, e as receitas dela aparecem como indisponíveis, com o motivo.

### 6. Prévia das fichas

Para criativos de ficha, o navegador não consegue desenhar o modelo: o RAEA tem motor próprio na placa, e a Remotion
não entra no pacote da interface. O editor mostra quadros soltos gravados pelo próprio motor (`raea render --frame N`;
`renderStill` na Remotion) em momentos fixos do vídeo, refeitos quando um campo muda. Esses quadros entram na fila com
prioridade baixa e cedem a vez a qualquer gravação.

### 7. A porta única e a fila

`server/motores/` expõe `listar()`, `gravar({ variacaoId, formatos })`, `estado(trabalhoId)` e
`cancelar(trabalhoId)`. Cada adaptador implementa `disponivel()`, `preparar(trabalho)`, `previa(trabalho, instantes)` e
`gravar(trabalho, formato, aoAndar)`.

- Um trabalho pesado por vez na placa de vídeo (regra do estúdio). Os outros esperam na fila, que aparece na tela
  Fila. Se o PANDORA estiver gravando no mesmo PC, o AdStudio espera a vez dele.
- O criativo é congelado no início (cópia da variação e da revisão). Se for editado durante a gravação, o resultado é
  marcado como desatualizado, sem travar o editor. Hoje a edição é recusada enquanto o status é `renderizando`
  (`server/adsStore.js:252` e `:272`); essa trava passa a valer só para excluir.
- Os eventos reais (preparando mídias, montando, gravando com o percentual do motor, acabamento e conferência) seguem
  pelo `/api/studio/render-stream` que a tela de campanhas já escuta. As etapas fixas e `simulado: "render"` saem.
- Cada trabalho grava `dados/gravacoes/<trabalho>/trabalho.json` com motor, versões, comandos, tempos e erros, para o
  diagnóstico.
- Falha não apaga nada: o criativo volta ao estado anterior, com o motivo em português.

### 8. As mídias vão do navegador para a gravação

As mídias continuam no navegador. Ao começar um trabalho, o servidor pede as mídias daquele criativo pelo fluxo de
eventos, e a tela aberta envia os arquivos para `dados/gravacoes/<trabalho>/midia/`, com os nomes trocados por
identificadores. A pasta é apagada no fim, dando certo ou não. A IA nunca recebe nome nem caminho de arquivo, e as
mídias continuam fora do estado salvo da campanha.

Se a IA pedir a gravação sem nenhuma tela do AdStudio aberta, o trabalho fica "esperando as mídias", visível na Fila,
até alguém abrir o estúdio.

### 9. Acabamento e conferência

`server/motores/acabamento.js` usa o FFmpeg do AdStudio com o codificador da placa detectado na instalação (NVENC na
NVIDIA, AMF na AMD, QSV na Intel). Saída: H.264 High, yuv420p, AAC 48 kHz, volume em -14 LUFS (`loudnorm` em duas
passadas) e `+faststart`.

Conferência antes de dizer "pronto": `ffprobe` confere a duração (até um quadro de diferença da montagem), o tamanho,
os codecs e o volume; o primeiro quadro não pode ser preto; o arquivo não pode estar vazio. O Gate técnico (formato,
-14 LUFS, quadro 0) passa a medir o arquivo real. Se algo falhar, o status vira "falhou", com o motivo.

### 10. Ações da IA

Em `server/acoes.js`, que já alimenta a ponte MCP (`server/mcpEstudio.js`) usada por Claude, Codex e Gemini:

- `listar_opcoes`: passa a incluir o motor e a disponibilidade de cada receita.
- `gravar_criativo { id, formatos }`: nova. Recusa criativo com bloqueio de Gate ou mídia faltando, e devolve o id do
  trabalho.
- `ver_gravacao { trabalhoId }`: nova. Devolve a etapa, o percentual, os arquivos conferidos ou o motivo da falha.

Gravar não gasta cota da IA nem créditos: roda no PC.

### 11. Ajustes > Motores

Uma seção nova na tela de Ajustes, seguindo `interface/DESIGN.md`, mostra para cada motor: se está instalado, a
versão, o codificador da placa, a licença com link e a telemetria. Botões: "Instalar Remotion" e "Conferir motores".
"Conferir motores" grava um teste curto em cada motor disponível e mostra o resultado.

### 12. Instalação própria do AdStudio

O AdStudio ganha instalador e atalho próprios, leves, separados do instalador do PANDORA. No mesmo jeito de
`instalador/instalar.ps1` (tudo dentro da pasta, só o atalho fora, nada no registro), ele instala:

- Node 22 ou mais novo, portátil, se o PC não tiver;
- as dependências do AdStudio (`npm ci`) e a interface montada (`npm run build`);
- um FFmpeg próprio com NVENC, AMF e QSV, em `runtime/`;
- `runtime/motores/hyperframes/` (npm, versão fixa) e o Chromium que ele usa, guardado dentro da pasta;
- `runtime/motores/raea/`: o binário oficial do RAEA para Windows, em versão fixa, conferido pelo checksum publicado;
- o atalho que abre o AdStudio já montado.

A placa é detectada testando cada codificador com um vídeo curto de verdade. O modo PC fraco só liga quando nenhum
codificador da placa funciona.

As versões ficam em `instalador/motores.json` (nome, versão, endereço, sha256, licença e origem), que também alimenta o
`LICENCAS.md`. Um diagnóstico do AdStudio confere os motores e gera o pacote para suporte, como o do PANDORA.

### 13. Telefones do grupo cobertos sozinhos

Toda mídia usada como gravação do grupo (fonte `grupo`, e o vídeo de baixo da fonte `dupla`) passa por uma cobertura
automática antes de entrar numa gravação:

1. **Achar.** Um leitor de texto (OCR) roda na placa de vídeo sobre os quadros da gravação, em intervalos curtos, e
   procura números de telefone nos formatos que o WhatsApp mostra: com ou sem +55, com DDD, com oito ou nove dígitos e
   com espaços, hífens ou parênteses.
2. **Cobrir.** Cada número achado ganha uma tarja sólida, com folga nas bordas, que acompanha o texto entre uma leitura
   e outra, porque a conversa rola.
3. **Conferir.** O vídeo coberto passa de novo pelo leitor. Se ainda aparecer algum número, a gravação não sai, e a
   tela mostra os quadros com o problema.
4. **Guardar.** O resultado fica guardado por arquivo, pela impressão digital do conteúdo, em `dados/`. Ele vale para
   todos os criativos que usam a mesma gravação. Quem entra na gravação é a versão coberta; o original continua no
   navegador.

O Gate de privacidade passa a usar esse resultado real: quantos números foram achados e se a conferência passou. Saem
a marcação simulada e o número fixo de telefones "mascarados" (`server/api.js:356`, `server/adsStore.js:319` e `:449`).

Até essa fase ficar pronta, criativo com gravação do grupo não grava e diz por quê; o resto grava normalmente.

Direção para o leitor de texto, que quem implementa confirma pela medição: modelos do PaddleOCR no formato ONNX (como
os do RapidOCR, Apache-2.0), no `onnxruntime` com DirectML, que usa placas NVIDIA, AMD e Intel no Windows. No modo PC
fraco, ele roda no processador, limitado a 2 núcleos.

## Fases (minha proposta de ordem)

Cada fase funciona sozinha e já traz o passo de instalação do seu motor. A última junta tudo no instalador de um
clique.

1. **Base comum e HyperFrames:** porta única, fila, mídias do navegador, acabamento, conferência, ações da IA e a
   montagem gravada de verdade. Grava todo criativo que não usa gravação do grupo.
2. **Telefones do grupo:** cobertura automática. Libera os criativos com gravação do grupo.
3. **RAEA:** as duas receitas 3D em ficha, com prévia por quadros.
4. **Remotion:** o complemento de um clique e os dois modelos de partida.
5. **Instalador próprio:** atalho, diagnóstico e testes com gravações reais na RTX 3060 do dono; em placas AMD e Intel,
   quando houver um PC para testar.

## Restrições

- Trabalho pesado na placa, uma tarefa por vez. O modo PC fraco limita o processador a 2 núcleos, e quem o liga é o
  instalador (`AGENTS.md`).
- Nomes neutros por causa dos bloqueadores de anúncio: arquivos, rotas e classes novos sem "ad" ou "ads"
  (`server/motores/`, `/api/studio/...`, `.st-*`).
- A pasta `motores/` é do PANDORA e a auditoria da versão gratuita só aceita `palito-historia` nela
  (`ferramentas/auditar_separacao.py:45`). Os motores do AdStudio ficam em `runtime/motores/`, que o git ignora.
- Chaves só no servidor.
- Telefone de membro do grupo nunca sai no MP4: sem cobertura conferida, não grava.
- Licenças:
  - HyperFrames: Apache-2.0. Pode ir no instalador.
  - RAEA: FSL-1.1-ALv2. Permite usar, mudar e distribuir, exceto num produto **comercial** que concorra com ele; cada
    versão vira Apache-2.0 dois anos depois de lançada. O binário não entra no repositório: o instalador baixa a versão
    oficial.
  - Remotion: licença proprietária, com código visível. Grátis para pessoa física e empresa de até 3 pessoas. Um
    aplicativo distribuído só pode oferecer modelos prontos. Não entra no repositório nem no instalador padrão.
  - Todo pacote novo registra origem e licença comercial (`AGENTS.md`).
- RAEA no Windows: o próprio README avisa que ainda tem arestas. Precisa de driver DirectX 12 ou Vulkan.
- Codificação na placa por motor: o `--gpu` do HyperFrames cobre NVENC, VAAPI, QSV e VideoToolbox, mas não AMF; a
  Remotion usa só NVENC no Windows; o RAEA usa openh264 no processador. Em placa AMD, nenhum motor codifica o vídeo
  final no processador: ele entrega o intermediário mais barato possível, e o acabamento codifica com AMF.
- Preservar os 39 estilos, os 18 pacotes do PANDORA, os testes atuais e a campanha salva.

## Minhas escolhas (o dono pode corrigir qualquer uma)

1. O HyperFrames monta todo criativo de montagem e sempre vem instalado. Remotion e RAEA entram por receita, gravando o
   criativo inteiro. Uma cena 3D do RAEA dentro de uma montagem do HyperFrames fica para depois.
2. O palco do editor mostra a composição HyperFrames, para o preview ser o MP4. Quem implementa pode manter o palco
   atual se provar a igualdade por comparação de quadros em todas as fontes e efeitos.
3. Cada formato é gravado no próprio tamanho, sem recorte.
4. Os motores ficam dentro da pasta do AdStudio (`runtime/motores/`), com versões fixas e checksum.
5. A telemetria do HyperFrames começa desligada.
6. Windows primeiro.
7. Voz gerada e Whisper ficam fora.
8. O `motor_html/` e o núcleo Python continuam como estão: servem ao PANDORA e não entram neste projeto.
9. Duas ações novas para a IA (`gravar_criativo` e `ver_gravacao`); o resto reaproveita `listar_opcoes` e
   `editar_variacao`.
10. Editar durante a gravação não é bloqueado: o resultado fica marcado como desatualizado.
11. Nada é copiado do kit `curiosidade-3d`, que tem licença própria. Os modelos de partida são escritos para o
    AdStudio.
12. Só mídia de verdade vai para o MP4: esboço e feed inventado nunca são gravados, e a gravação diz o que falta.
13. Criativo de RAEA ou Remotion é uma ficha de campos, com prévia por quadros gravados pelo próprio motor.
14. Os 18 pacotes de motion continuam como hoje (cor e plano de cenas). Rodar a animação deles na vertical é outro
    projeto.
15. O AdStudio tem instalador e atalho próprios, leves, sem Python nem PyTorch.
16. A placa é detectada testando os codificadores, não pela família da placa. Placas Intel e AMD antigas com
    codificador funcionando gravam na placa.
17. A ordem das fases é a da seção "Fases". Os telefones vêm logo depois da base, porque a gravação do grupo é o centro
    do produto.
18. Só os telefones são cobertos. Nomes e fotos de perfil dos membros ficam de fora.

## Decisões que só o dono pode tomar

Nenhuma pendente. A dos telefones foi decidida em 16/12 (item 6 de "O que o dono decidiu").

## O que fica para quem implementa

- Medir, em placas NVIDIA, AMD e Intel, o caminho mais barato de cada motor até o acabamento (vídeo intermediário,
  sequência de quadros ou cano direto) e escolher pela medição.
- Conferir se `raea render` roda fora de uma área de trabalho do RAEA.
- Escolher entre a linha de comando e a API em código de cada motor.
- Fixar as versões estáveis do dia da implementação e os checksums.
- Guardar em cache o pacote de código da Remotion, para não reempacotar a cada gravação.
- Escolher como o AdStudio e o PANDORA combinam a vez na placa (uma trava compartilhada, por exemplo).
- Medir o leitor de texto na placa (quadros por segundo, acertos e erros) e escolher o intervalo entre leituras.
- Desenhar a seção Ajustes > Motores e o formulário das fichas seguindo `interface/DESIGN.md`.
