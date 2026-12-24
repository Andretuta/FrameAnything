# Motores de vídeo embutidos: plano de implementação

> **Para quem executa:** use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans
> para seguir o plano tarefa por tarefa. Se a sua ferramenta tiver outro jeito de executar planos, use esse jeito.
> Os passos usam caixas (`- [ ]`). Leia o desenho junto, porque este plano parte dele. Execute uma fase por vez e
> mostre o resultado ao dono no fim de cada fase.

**Objetivo:** a exportação simulada dá lugar à gravação real de MP4 em 9:16 e 4:5, comandada pela IA do chat. Os três
motores (HyperFrames, RAEA e Remotion) ficam atrás de uma porta única no servidor.

**Arquitetura:** todo pedido de gravação passa por `server/motores/`, venha do botão ou de `gravar_criativo`. A porta:

- congela o criativo;
- recebe as mídias do navegador;
- passa as gravações do grupo pela cobertura de telefones;
- chama o adaptador do motor da receita.

Toda gravação termina no mesmo acabamento (FFmpeg na placa) e na mesma conferência (ffprobe, volume e primeiro
quadro). Uma fila roda um trabalho por vez e respeita a trava da placa do PANDORA. A montagem vira uma composição
HyperFrames, gerada por código que o editor também usa. Assim o palco e o MP4 saem da mesma composição.

**Tecnologias:**

- Node 22 ou mais novo (ESM, `node:test`), Express 4, React 19, FFmpeg e ffprobe.
- HyperFrames 0.10.x: pacotes `hyperframes` e `@hyperframes/player`, Apache-2.0.
- RAEA: binário oficial, licença FSL-1.1-ALv2.
- Remotion 4.0.484 ou mais nova: `@remotion/bundler` e `@remotion/renderer`, como complemento.
- Leitor de texto (OCR): `onnxruntime-node` com DirectML e os modelos PaddleOCR em ONNX publicados pelo RapidOCR.
- PowerShell no instalador.

**Desenho:** `docs/superpowers/specs/2026-12-16-motores-embutidos-design.md` (aprovado em 16/12/2026).

## Restrições globais

Cada tarefa obedece a estas regras, mesmo quando não as repete.

- Primeiro alvo: Windows 10 e 11, com Node 22 ou mais novo.
- Nomes neutros: arquivos, rotas, classes e nomes de saída novos não levam "ad" nem "ads".
  - O navegador chama `/api/studio/...`. No roteador, a rota é declarada como `/ads/...`, porque `server/api.js:31`
    reescreve `/studio` para `/ads`.
  - Os MP4 se chamam `criativo-<número>-9x16.mp4`, nunca `ad-0042-...`.
- Trabalho pesado (gravar, codificar, ler texto) roda só na placa, um por vez e dentro da trava
  `%LOCALAPPDATA%\gpu_compartilhada\trava`. A trava segue o mesmo protocolo de `pandora/nucleo/util.py:364`.
- Nada roda no processador enquanto algum codificador da placa funcionar. O modo PC fraco (2 núcleos) só liga quando
  nenhum funciona, e quem o liga é o instalador.
- Formato da saída:
  - vídeo H.264 High, yuv420p;
  - áudio AAC 48 kHz, volume em -14 LUFS (`loudnorm` em duas passadas);
  - `+faststart`;
  - 9:16 = 1080×1920 e 4:5 = 1080×1350, cada formato composto no próprio tamanho, sem recorte.
- "Pronto" só aparece depois que o arquivo real passa na conferência. Uma falha não apaga nada: o criativo volta ao
  estado anterior, com o motivo em português.
- As mídias vão do navegador para `dados/gravacoes/<trabalho>/midia/`, com o id no lugar do nome, e são apagadas no
  fim. A IA nunca recebe nome nem caminho de arquivo.
- Só mídia de verdade vai para o MP4. O esboço (`Esboco`) e o feed inventado (`WhatsAppProofFeed`) nunca são gravados.
- Os motores ficam em `runtime/motores/<motor>/`, que o git ignora, com versões fixas e sha256 em
  `instalador/motores.json`. Nunca mexa em git, npm ou PATH globais, nem em `~/.raea` ou `~/.hyperframes`.
- Todo processo do HyperFrames recebe `HYPERFRAMES_NO_TELEMETRY=1` e `HYPERFRAMES_CONFIG_DIR` dentro do runtime. O
  `hyperframes telemetry disable` citado no desenho fica de fora, porque grava em `~/.hyperframes/config.json`, fora da
  pasta do estúdio.
- As composições não usam GSAP. As animações são Web Animations (WAAPI), que o navegador já tem, no lugar do Anime.js
  citado no desenho: não há arquivo a embutir em cada composição, e o HyperFrames tem adaptador próprio para elas.
- Remotion:
  - fica fora do repositório e do instalador padrão;
  - só é instalada depois do aceite da licença;
  - só grava os modelos prontos de `modelos/remotion/`;
  - nenhum código Remotion vindo da pessoa ou da IA é aceito.
- O binário do RAEA é baixado na instalação e nunca entra no repositório.
- Todo pacote, modelo ou som novo registra origem e licença comercial, em `LICENCAS.md` e em `instalador/motores.json`.
- Não mexa em `motor_html/`, no núcleo Python, no instalador do PANDORA nem na pasta `motores/`.
- Preserve os 39 estilos, os 18 pacotes, os testes atuais e a campanha salva. Um teste atual só muda quando o desenho
  muda o comportamento que ele confere, como a lista `simulado`.
- Toda tarefa termina com `npm test`, `npm run lint` e `npm run typecheck` passando. As tarefas que mexem na tela
  rodam também `npm run build` e `npm run test:interface`.
- Testes que usam a placa rodam dentro de `comPlaca` (Tarefa 2). Quando falta ferramenta, eles pulam com `t.skip` e
  dizem o motivo.

## Foco da revisão

Estes cinco casos são os mais prováveis de atrapalhar quem usa o estúdio. Cada um tem teste na tarefa dona do código.

1. **Pasta com espaço e acento** (`C:\Users\João\Meus Vídeos\Estúdio`). Tudo grava, e nenhum processo passa por shell.
   Testes: Tarefa 2 (`rodar` com pasta e argumento acentuados) e Tarefa 8 (porta com `pastaDados` acentuada).
2. **Vídeo de celular em HEVC 10 bits, girado ou com taxa de quadros variável.** Antes de compor, ele vira H.264 8 bits,
   na posição certa e com taxa fixa. Teste: Tarefa 5 (`prepararVideo`).
3. **Aba fechada ou recarregada no meio do envio das mídias.** O arquivo pela metade é descartado. O trabalho continua
   esperando e retoma quando outra aba abre. Testes: Tarefa 5 (envio cortado) e Tarefa 9 (uma conexão nova recebe o
   pedido de mídias pendente).
4. **Estúdio fechado no meio de uma gravação.** Quando o estúdio abre de novo, o criativo volta ao estado anterior com o
   motivo, a trava abandonada é liberada e as pastas temporárias somem. Testes: Tarefa 1 (trava abandonada), Tarefa 4
   (`importar`) e Tarefa 8 (limpeza ao iniciar).
5. **Pedido duplicado** (dois cliques, ou a IA e o botão ao mesmo tempo). Sai um trabalho só, e o segundo pedido recebe o
   mesmo `trabalhoId`. Teste: Tarefa 8.

## Mapa de arquivos

| Arquivo | Responsabilidade | Tarefa |
|---|---|---|
| `server/motores/travaPlaca.js` | trava da placa entre projetos (protocolo do PANDORA) | 1 |
| `server/motores/rodar.js` | processos sem shell, cancelamento, linhas de saída | 2 |
| `server/motores/placa.js` | FFmpeg, codificador da placa, modo PC fraco, argumentos de vídeo | 2, 22 |
| `server/motores/acabamento.js` | acabamento e conferência | 3 |
| `interface/src/studio/gravacao.js` | etapas, rótulos e nome dos arquivos (compartilhado) | 4, 15 |
| `server/motores/midias.js` | lista, recepção e normalização das mídias | 5, 16 |
| `interface/src/studio/composicao.js` | montagem → composição HyperFrames (compartilhado) | 6 |
| `server/motores/instalar.js`, `scripts/motores.mjs` | instalar, detectar, conferir, licenças, diagnóstico | 7, 20, 23 |
| `instalador/motores.json`, `instalador/motores/<motor>/` | versões, endereços, sha256, licenças, travas do npm | 7, 12, 17, 20, 22 |
| `server/motores/hyperframes.js` | adaptador HyperFrames | 7, 22 |
| `server/motores/fila.js` | fila com prioridade | 8 |
| `server/motores/index.js` | porta única | 8, 15, 19 |
| `server/rotasGravacao.js` | rotas e fluxo de eventos | 9, 11, 15, 19, 20 |
| `interface/src/telas/estudio/useGravacoes.js` | ligação da tela com a porta | 10, 19 |
| `interface/src/telas/estudio/MotoresAjustes.jsx` | Ajustes > Motores | 10, 20 |
| `server/motores/ocr.js`, `server/motores/ocrProcesso.mjs` | leitor de texto na placa, num processo filho | 12, 22 |
| `server/motores/telefones.js` | achar e acompanhar telefones (funções puras) | 13 |
| `server/motores/cobertura.js` | cobrir, conferir e guardar | 14 |
| `interface/src/studio/ficha.js`, `server/motores/modelos.js` | fichas e modelos | 16 |
| `server/motores/raea.js` | adaptador RAEA | 17 |
| `modelos/<motor>/<id>/` | modelos de ficha | 18, 21 |
| `interface/src/telas/estudio/FichaCriativo.jsx` | formulário e prévia da ficha | 19 |
| `server/motores/remotion.js`, `server/motores/remotionProcesso.mjs` | complemento Remotion | 20, 21 |
| `instalador/estudio/` | instalador, atalho e diagnóstico do estúdio | 22, 23 |

---

## Fase 1: base comum e HyperFrames

No fim desta fase, todo criativo de montagem que não usa gravação do grupo grava de verdade.

### Tarefa 1: trava da placa compartilhada com o PANDORA

**Arquivos:**
- Criar: `server/motores/travaPlaca.js`
- Teste: `server/motores/travaPlaca.test.js`

**Interfaces:**
- Produz `criarTravaPlaca({ pasta, projeto = "estudio", renovarMs = 60000, paradaMs = 600000, orfaSemDonoMs = 60000, esperaMs = 5000 } = {})`,
  que devolve `{ pegar(tarefa, { sinal, aoEsperar } = {}) → Promise<soltar: () => void>, dono() → { projeto, pid, tarefa, inicio, atualizado } | null }`.
- `pasta` padrão: `path.join(process.env.LOCALAPPDATA ?? os.homedir(), "gpu_compartilhada", "trava")`.
- No `dono.json`, os tempos ficam em segundos com fração, como o Python grava.
- `aoEsperar(dono)` é chamado a cada tentativa enquanto outro projeto segura a placa.

- [ ] **Passo 1: escreva os testes que falham**

```js
test("o segundo pedido espera o primeiro soltar", async t => {
  const pasta = join(pastaTemporaria(t), "trava");
  const trava = criarTravaPlaca({ pasta, esperaMs: 20 });
  const soltar = await trava.pegar("primeiro");
  let pegou = false;
  const segundo = trava.pegar("segundo").then(s => { pegou = true; return s; });
  await aguardar(100);
  assert.equal(pegou, false);
  soltar();
  (await segundo)();
  assert.equal(existsSync(pasta), false);
});
```

Outros testes, cada um com sua conferência:
- "trava de processo morto é retirada": `dono.json` com `pid: 2147483646`, e `pegar` resolve em menos de 1 s.
- "pasta sem dono.json e mais velha que orfaSemDonoMs é retirada".
- "dono vivo parado há mais de paradaMs perde a trava depois de mais um intervalo de renovação".
- "soltar não apaga a trava de outro projeto": troque `dono.json` para `{ projeto: "pandora", pid: process.pid }`,
  chame `soltar()` e confira que a pasta continua lá.
- "o sinal cancela a espera": com `pegar("x", { sinal })`, `abort()` faz o pedido rejeitar com `name === "AbortError"`.

- [ ] **Passo 2:** rode `node --test server/motores/travaPlaca.test.js`. O esperado é falhar porque o módulo não existe.
- [ ] **Passo 3:** implemente igual a `pandora/nucleo/util.py:364-450`:
  - posse por `mkdirSync` da pasta final, com os pais criados antes;
  - `dono.json` escrito num `.tmp` e trocado por `renameSync`;
  - renovação com `setInterval(...).unref()`;
  - processo vivo conferido por `process.kill(pid, 0)`: `ESRCH` quer dizer morto, `EPERM` quer dizer vivo;
  - `soltar` só apaga quando `projeto` e `pid` são os seus.
- [ ] **Passo 4:** rode o teste de novo. O esperado é passar.
- [ ] **Passo 5:** `git add server/motores/travaPlaca*.js && git commit -m "Compartilha a trava da placa de vídeo com o PANDORA"`

### Tarefa 2: processos, FFmpeg e o codificador da placa

**Arquivos:**
- Criar: `server/motores/rodar.js`, `server/motores/placa.js`
- Modificar: `server/apoioTeste.js` (acrescentar `recursosDeTeste` e `comPlaca`)
- Teste: `server/motores/placa.test.js`

**Interfaces:**
- Consome `criarTravaPlaca` (Tarefa 1).
- `rodar(exe, args, { cwd, env, sinal, aoLer, limiteMs } = {}) → Promise<{ codigo, saida, erro }>`:
  - sem shell;
  - `aoLer(linha, "saida" | "erro")` é chamado a cada linha;
  - quando o código de saída não é 0, o tempo estoura ou o pedido é cancelado, rejeita com `ErroProcesso` (exportado),
    que traz `motivo` em português, `detalhe` (as últimas 20 linhas de stderr) e `cancelado`.
- `ferramentas(raiz) → { ffmpeg, ffprobe }`: usa `runtime/ffmpeg/bin/ffmpeg.exe` e `ffprobe.exe` quando existem; senão,
  `ffmpeg` e `ffprobe` do PATH.
- `detectarCodificador({ ffmpeg, rodar }) → Promise<"h264_nvenc" | "h264_amf" | "h264_qsv" | null>`:
  - testa nessa ordem, com
    `-f lavfi -i testsrc2=size=320x240:rate=30 -t 1 -pix_fmt yuv420p -c:v <codificador> -f null -`;
  - devolve o primeiro que termina sem erro.
- `lerPlaca(raiz, { refazer = false, rodar } = {}) → Promise<{ codificador, pcFraco, testadoEm }>`, guardado em
  `runtime/motores/placa.json`.
  - Nesta fase, `pcFraco` é sempre `false`.
- `argsDeVideo(placa) → string[]`:
  - H.264 High, yuv420p, VBR com alvo de 12 Mbit/s e teto de 20 Mbit/s (`-b:v 12M -maxrate 20M -bufsize 24M`), no
    codificador da placa;
  - sem codificador e fora do modo PC fraco, lança "Nenhum codificador da placa de vídeo funcionou. Rode o instalador do
    estúdio para conferir a placa."
- Em `server/apoioTeste.js`:
  - `recursosDeTeste() → Promise<{ ferramentas, placa }>`, com `null` no que faltar e guardado uma vez por processo. As
    Tarefas 7, 12, 17 e 20 acrescentam `hyperframes`, `ocr`, `raea` e `remotion`.
  - `comPlaca(tarefa, fn)` roda `fn` dentro da trava com `projeto: "estudio-teste"`.

- [ ] **Passo 1: escreva os testes que falham**

```js
test("detecta o primeiro codificador que grava de verdade", async () => {
  const pedidos = [];
  const rodarFalso = async (_exe, args) => {
    const c = args[args.indexOf("-c:v") + 1]; pedidos.push(c);
    if (c !== "h264_amf") throw new ErroProcesso("falhou");
    return { codigo: 0, saida: "", erro: "" };
  };
  assert.equal(await detectarCodificador({ ffmpeg: "ffmpeg", rodar: rodarFalso }), "h264_amf");
  assert.deepEqual(pedidos, ["h264_nvenc", "h264_amf"]);
});
test("argsDeVideo recusa gravar no processador fora do modo PC fraco", () => {
  assert.throws(() => argsDeVideo({ codificador: null, pcFraco: false }), /Nenhum codificador da placa/);
  assert.ok(argsDeVideo({ codificador: "h264_nvenc", pcFraco: false }).includes("h264_nvenc"));
});
test("rodar aceita pasta e argumento com espaço e acento", async t => {   // Foco da revisão 1
  const pasta = join(pastaTemporaria(t), "Meus Vídeos de João");
  mkdirSync(pasta);
  const { saida } = await rodar(process.execPath,
    ["-e", "console.log(process.cwd() + '|' + process.argv[1])", "ação ç"], { cwd: pasta });
  assert.equal(saida.trim(), pasta + "|ação ç");
});
```

Outros testes:
- "sem codificador nenhum, devolve null".
- "rodar encerra a árvore do processo ao cancelar": `node -e "setInterval(()=>{},1e3)"` seguido de `abort()` rejeita
  com `cancelado === true` em menos de 5 s.
- "detecção real escolhe um codificador da placa": pula sem FFmpeg.

- [ ] **Passo 2:** rode `node --test server/motores/placa.test.js`. O esperado é falhar.
- [ ] **Passo 3:** implemente.
  - `spawn(exe, args, { cwd, env: { ...process.env, ...env }, windowsHide: true, shell: false })`.
  - Para cancelar no Windows, use `taskkill /pid <pid> /T /F`.
  - As linhas saem por `readline`.
  - Quando `limiteMs` estoura, cancela com o motivo "O processo passou do tempo."
- [ ] **Passo 4:** rode o teste de novo. O esperado é passar.
- [ ] **Passo 5:** `git commit -m "Roda FFmpeg sem shell e detecta o codificador da placa testando de verdade"`

### Tarefa 3: acabamento e conferência

**Arquivos:**
- Criar: `server/motores/acabamento.js`
- Teste: `server/motores/acabamento.test.js`

**Interfaces:**
- Consome `rodar`, `ferramentas` e `argsDeVideo` (Tarefa 2).
- `acabar({ entrada, saida, largura, altura, fps, placa, ferramentas, rodar, sinal, aoAndar }) → Promise<void>`:
  - A primeira passada mede o volume com `loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json`.
  - A segunda aplica `linear=true` com os valores medidos.
  - O vídeo é sempre codificado de novo com `argsDeVideo(placa)`, porque o intermediário pode ter saído do processador.
  - O áudio sai com `-c:a aac -b:a 192k -ar 48000`, e o arquivo com `-movflags +faststart`.
  - Uma entrada sem áudio ganha uma trilha silenciosa (`anullsrc`).
  - O andamento vem de `-progress pipe:1`, e `aoAndar(0..1)` recebe a fração.
- `conferir({ arquivo, esperado: { largura, altura, segundos, fps }, ferramentas, rodar }) → Promise<{ ok, motivos, medidas }>`.
- `Medidas = { segundos, largura, altura, fps, codecVideo, perfil, pixFmt, codecAudio, taxaAudio, lufs, truePeak, semSom, quadroZeroPreto, megabytes }`.
- Motivos da conferência, com o texto exato:

| Regra | Motivo |
|---|---|
| tamanho 0 | "O arquivo saiu vazio." |
| duração com diferença maior que 1/fps | "A duração saiu X s; a montagem tem Y s." |
| largura ou altura diferente | "O tamanho saiu LxA; o formato pede LxA." |
| codecs diferentes de h264 High yuv420p com AAC 48000 | "O vídeo não saiu em H.264 High com AAC 48 kHz." |
| I fora de -14 ± 0,5 ou true peak ≥ -1,0 dBFS | "O volume saiu em X LUFS; o padrão é -14 LUFS." |
| YAVG de `signalstats` no quadro 0 ≤ 20 | "O primeiro quadro está preto." |

  Vídeo sem som sai com `semSom: true` e `lufs: null`, e a conferência aceita.

- [ ] **Passo 1: escreva os testes que falham**

```js
test("acabamento entrega H.264 High, AAC 48 kHz, -14 LUFS e faststart", async t => {
  const r = await recursosDeTeste(); if (!r.placa?.codificador) return t.skip("sem codificador da placa");
  await comPlaca("teste acabamento", async () => {
    // entrada: 2 s de testsrc2 1080x1920 com seno a -30 dB, gerada pelo próprio FFmpeg
    await acabar({ entrada, saida, largura: 1080, altura: 1920, fps: 30, placa: r.placa, ferramentas: r.ferramentas, rodar });
    const { ok, medidas } = await conferir({ arquivo: saida, esperado: { largura: 1080, altura: 1920, segundos: 2, fps: 30 }, ferramentas: r.ferramentas, rodar });
    assert.equal(ok, true);
    assert.equal(medidas.perfil, "High"); assert.equal(medidas.taxaAudio, 48000);
    assert.ok(Math.abs(medidas.lufs + 14) <= 0.5);
    const cabeca = readFileSync(saida).subarray(0, 1 << 20).toString("latin1");
    assert.ok(cabeca.indexOf("moov") < cabeca.indexOf("mdat"));
  });
});
```

Outros testes:
- "conferir aponta cada motivo a partir do ffprobe": usa um `rodar` falso que devolve um JSON do ffprobe pronto, sem
  placa, e espera os textos da tabela.
- "conferência recusa primeiro quadro preto".
- "conferência recusa duração com mais de um quadro de diferença".
- "vídeo sem som sai com trilha silenciosa e semSom".

- [ ] **Passo 2:** rode `node --test server/motores/acabamento.test.js`. O esperado é falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode o teste de novo. O esperado é passar; os testes que dependem da placa pulam onde ela falta.
- [ ] **Passo 5:** `git commit -m "Faz o acabamento na placa e confere o MP4 antes de dizer pronto"`

### Tarefa 4: estado da gravação no criativo

**Arquivos:**
- Criar: `interface/src/studio/gravacao.js`
- Modificar `server/adsStore.js`:
  - tirar o pronto inventado da semente (176-183): `status`, `renderProgress` 100 e `outputs`;
  - mexer em `enrichVariation` (215-235) e `getState` (241);
  - tirar as recusas de gravação em `alterarEstilo` (255) e `updateVariation` (280);
  - tirar a limpeza de `outputs` em `alterarEstilo` (268-269) e em `updateVariation` (312-313);
  - mudar `deleteVariation` (471) e `importar` (490-510).
- Modificar `server/persistencia.js`: `variacaoValida` (52-65) passa a aceitar o `outputs` novo e `gravacao`. Sem isso,
  `lerDadosDoEstudio` (103) descartaria a campanha inteira na primeira gravação real.
- Modificar `interface/src/studio/engine.js`: `technicalQaGate` (463-525) e a função nova `impedimentosDeGravacao`.
- Modificar `server/acoes.test.js`:
  - a lista `simulado` (11);
  - a linha 112, que passa a comparar com o status de antes do laço, porque a semente deixa de ter criativo pronto.
- Teste: `server/gravacaoCriativo.test.js`

**Interfaces:**
- Consome `versaoDoVideo` (`server/quadrosConversa.js:7`).
- `interface/src/studio/gravacao.js`:
  - `ETAPAS = { na_fila: "Na fila", esperando_midias: "Esperando as mídias", esperando_placa: "Esperando a placa de vídeo", preparando: "Preparando as mídias", montando: "Montando", gravando: "Gravando", acabamento: "Acabamento na placa", conferindo: "Conferindo o arquivo", pronto: "Pronto", falhou: "Falhou", cancelado: "Cancelado" }`;
  - `ETAPAS_ATIVAS`: todas, menos `pronto`, `falhou` e `cancelado`;
  - `ativa(v) → boolean`;
  - `nomeDoArquivo(codigo, formato) → "criativo-0042-9x16.mp4"` (o número vem do código, e `:` vira `x`).
- `ads.marcarGravacao(id, { trabalhoId, etapa, motivo })` e
  `ads.concluirGravacao(id, { trabalhoId, revisao, formatos: { [formato]: { arquivo, medidas } } })`. As duas chamam
  `marcarMudanca("gravacao")`.
- `v.outputs = { revisao, conferidoEm, formatos: { "9:16": { arquivo: "saida/<slug>/criativo-0042-9x16.mp4", medidas } } }`.
- Variação enriquecida:
  - `status` é "renderizando" quando `ativa(v)`; "bloqueado" quando há bloqueio; "pronto" quando
    `v.outputs?.revisao === versaoDoVideo(v)`; senão, "rascunho";
  - campos públicos novos: `gravacao` e `desatualizado` (existe `outputs`, mas a revisão mudou);
  - `renderProgress` fica 0 e deixa de ser escrito, porque o andamento vem pelo fluxo de eventos;
  - o campo cru `status` continua salvo, porque a validação o exige, mas o status público não o lê mais.
- Validação (`persistencia.js`):
  - `outputs` pode estar no formato antigo, só com valores simples, que `importar` descarta;
  - ou no novo: `revisao`, `conferidoEm` e `formatos`, com chaves de `FORMATOS`, cada um com `arquivo` em texto e
    `medidas` só com valores simples;
  - `gravacao` tem `trabalhoId` e `etapa` em texto, e `motivo` opcional.
- `impedimentosDeGravacao(v) → string[]` em `engine.js`, para a variação enriquecida:
  - sem `montagem` nem `ficha`: "Este criativo ainda não tem montagem. Aplique um estilo antes de gravar.";
  - cada issue BLOCK: a mensagem dela;
  - `MISSING_MEDIA`: a mensagem dele. Na tela continua aviso; aqui ele impede gravar.
- `technicalQaGate`:
  - com `outputs` atualizado, usa `medidas` de cada formato (`lufs`, `truePeak`, `quadroZeroPreto`) no lugar de
    `ad.audio` e `ad.layout.fadeFromBlack`;
  - com `semSom`, mostra o WARN "O vídeo gravado não tem som."
- `deleteVariation` com gravação ativa lança "Espere a gravação terminar ou cancele na Fila antes de excluir."
- `importar`:
  - uma etapa ativa vira `{ etapa: "falhou", motivo: "A gravação parou porque o estúdio foi fechado. Peça de novo." }`;
  - `outputs` antigos sem `formatos` (formato simulado) são descartados.
- `getState().simulado` passa a ser `["higgsfield", "ocr", "clipes"]`.

- [ ] **Passo 1: escreva os testes que falham**

```js
test("editar durante a gravação é permitido e excluir não", () => {
  const ads = criarAdsStore(); const [v] = ads.getState().variations;
  ads.marcarGravacao(v.id, { trabalhoId: "t1", etapa: "gravando" });
  assert.equal(ads.getState().variations.find(x => x.id === v.id).status, "renderizando");
  assert.doesNotThrow(() => ads.updateVariation(v.id, { hookPhrase1: "Outro gancho" }));
  assert.throws(() => ads.deleteVariation(v.id), /Espere a gravação terminar/);
});
test("estúdio reaberto com gravação ativa volta com o motivo", () => {   // Foco da revisão 4
  const a = criarAdsStore(); const [v] = a.getState().variations;
  a.marcarGravacao(v.id, { trabalhoId: "t1", etapa: "gravando" });
  const b = criarAdsStore(); b.importar(a.exportar());
  const w = b.getState().variations.find(x => x.id === v.id);
  assert.notEqual(w.status, "renderizando");
  assert.equal(w.gravacao.etapa, "falhou");
  assert.match(w.gravacao.motivo, /estúdio foi fechado/);
});
```

Outros testes:
- "criativo novo não nasce pronto sem arquivo": nenhuma variação da semente tem `outputs` ou `status === "pronto"`, e
  `simulado` é `["higgsfield", "ocr", "clipes"]`.
- "gravação concluída fica pronta e vira desatualizada quando o criativo muda".
- "falha preserva o resultado anterior": `concluirGravacao`, depois `marcarGravacao(falhou)`. `outputs` continua igual,
  o status continua "pronto" e `gravacao.motivo` traz o motivo.
- "saída simulada antiga some ao importar".
- "MISSING_MEDIA impede gravar, mas continua aviso no editor".
- "Gate técnico usa o volume medido do arquivo".
- "campanha com gravação concluída continua válida": depois de `concluirGravacao` e `marcarGravacao`, os dados
  exportados passam em `dadosValidos` e voltam iguais por `importar`.

- [ ] **Passo 2:** rode `node --test server/gravacaoCriativo.test.js server/acoes.test.js`. O esperado é falhar.
- [ ] **Passo 3:** implemente. Ajuste só os testes atuais que conferem a simulação que saiu.
- [ ] **Passo 4:** rode `npm test`. O esperado é passar.
- [ ] **Passo 5:** `git commit -m "Guarda o estado real da gravação no criativo e tira o pronto inventado"`

### Tarefa 5: mídias do navegador para a gravação

**Arquivos:**
- Criar: `server/motores/midias.js`
- Teste: `server/motores/midias.test.js`

**Interfaces:**
- Consome `rodar`, `ferramentas` e `argsDeVideo` (Tarefa 2).
- `midiasDaVariacao(v) → Array<{ id, tipo, papel: "cena" | "segundo" | "trilha", grupo }>`:
  - `cena` vem de `cena.arquivo`, `segundo` de `cena.segundo` e `trilha` de `montagem.trilha`;
  - `grupo` é `true` para o `arquivo` de uma cena de fonte `grupo` e para o `segundo` de uma cena de fonte `dupla`;
  - um mesmo `id` aparece uma vez só; se qualquer uso dele for do grupo, `grupo` fica `true`;
  - desenhos não entram.
- `criarRecepcao({ pasta, limiteBytes = 4 * 1024 ** 3 }) → { esperar(trabalhoId, midias), receber(trabalhoId, arquivoId, fluxo, mime) → Promise<"ok" | "repetida">, faltando(trabalhoId) → string[], caminho(trabalhoId, arquivoId) → string, limpar(trabalhoId) }`:
  - o arquivo é escrito em `<pasta>/<trabalho>/midia/<id>.<ext>.parte` e renomeado no fim;
  - a extensão sai do `mime`, entre os tipos de `interface/src/studio/midiaCenas.js:3-4`;
  - um `mime` que não combina com o `tipo` esperado dá o erro "O arquivo enviado não é do tipo esperado." (`status = 400`);
  - um id que não pertence ao trabalho dá erro com `status = 404`;
  - passar de `limiteBytes` dá "O arquivo passou do tamanho que o estúdio aceita." (`status = 413`).
- `prepararVideo({ entrada, saida, fps, placa, ferramentas, rodar, sinal }) → Promise<{ convertido }>`:
  - converte quando o vídeo não é h264 + yuv420p 8 bits, tem metadado de rotação ou tem taxa variável
    (`r_frame_rate` diferente de `avg_frame_rate`);
  - a saída fica na posição certa (rotação aplicada), com taxa fixa `fps` e codificada na placa com `argsDeVideo`;
  - sem conversão, nada é escrito e vale a `entrada`.

- [ ] **Passo 1: escreva os testes que falham**

```js
test("envio cortado não deixa arquivo pela metade e o pedido continua", async t => {   // Foco da revisão 3
  const pasta = pastaTemporaria(t); const rec = criarRecepcao({ pasta }); const id = randomUUID();
  rec.esperar("t1", [{ id, tipo: "video" }]);
  const fluxo = new Readable({ read() {} }); fluxo.push("meio");
  const envio = rec.receber("t1", id, fluxo, "video/mp4");
  fluxo.destroy(new Error("aba fechada"));
  await assert.rejects(envio);
  assert.deepEqual(rec.faltando("t1"), [id]);
  assert.equal(readdirSync(join(pasta, "t1", "midia")).length, 0);
});
test("vídeo HEVC 10 bits girado e com taxa variável vira H.264 de pé", async t => {   // Foco da revisão 2
  const r = await recursosDeTeste(); if (!r.placa?.codificador) return t.skip("sem codificador da placa");
  // entrada 640x360 em HEVC main10 (hevc_nvenc ou libx265), rotação de 90° nos metadados e taxa variável (setpts)
  const { convertido } = await comPlaca("teste mídia", () => prepararVideo({ entrada, saida, fps: 30, placa: r.placa, ferramentas: r.ferramentas, rodar }));
  assert.equal(convertido, true);
  // ffprobe da saída: codec_name h264, pix_fmt yuv420p, width 360, height 640, sem rotação, r_frame_rate "30/1"
});
```

Outros testes:
- "lista as mídias sem repetir e marca as do grupo".
- "recebe com o id como nome e nunca guarda o nome original": `basename(caminho) === id + ".mp4"`.
- "segundo envio do mesmo arquivo devolve repetida".
- "mime errado e id de outro trabalho são recusados".
- "limpar apaga a pasta do trabalho".

- [ ] **Passo 2:** rode `node --test server/motores/midias.test.js`. O esperado é falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode o teste de novo. O esperado é passar.
- [ ] **Passo 5:** `git commit -m "Recebe as mídias do navegador por id e normaliza vídeos de celular na placa"`

### Tarefa 6: compilador da montagem em composição HyperFrames

**Arquivos:**
- Criar: `interface/src/studio/composicao.js`
- Criar: `interface/src/sons/entrada.wav`, gerado uma vez pela mesma síntese de `somDeEntrada`: grave a saída de um
  `OfflineAudioContext` no navegador.
- Modificar: `interface/src/telas/estudio/PalcoMontagem.jsx` (o som de entrada passa a tocar o WAV) e `LICENCAS.md`
  (o som é do projeto)
- Teste: `server/composicao.test.js`

**Interfaces:**
- Consome, de `interface/src/studio/montagem.js`: `linhaDoTempo`, `duracao`, `textoCena`, `atrasoLegenda`,
  `faltaMidia`, `temDesenho`, `somCena`, `DESENHOS`, `FORMATOS`, `EFEITOS_CENA`, `TIPOS_LEGENDA`, `FONTES_LEGENDA`,
  `TRANSICOES` e `visualPadrao`.
- `comporMontagem(v, formato, { midia, fonte, som, runtime = null }) → { html, segundos, largura, altura, fps }`:
  - `midia(arquivo) → string`: o endereço de `{ id, tipo, nome }`. O palco passa `blob:`, e a gravação passa
    `midia/<id>.<ext>`.
  - `fonte(familia) → string | null`: o endereço do arquivo local da família. `null` quer dizer fonte do sistema
    (Georgia).
  - `som(nome) → string`: o endereço de `entrada.wav`.
  - `runtime`: o endereço do runtime do HyperFrames. Só o palco passa.
- `fontesUsadas(v) → string[]`: as famílias que a composição usa.
- `ARQUIVOS_DE_FONTE`: família → arquivo relativo a `interface/src/`. Traz as famílias de `fontes/previa/previa.css`,
  com os mesmos pesos das regras `@font-face` dele, e a Plus Jakarta Sans de `estilo/marca/PlusJakartaSans-wght.ttf`.
- Regras da composição. O implementador não decide nenhuma delas sozinho:
  - A raiz é `<div id="root" data-composition-id="criativo" data-start="0" data-width data-height data-duration data-fps>`,
    com `data-duration = duracao(cenas)` e o tamanho de `FORMATOS[formato]`.
  - Cada cena vira uma `<section class="clip" data-start data-duration data-cena="<id>" data-efeito="<efeito>">`, com
    início e duração de `linhaDoTempo(cenas)`.
  - Vídeo:
    - vira `<video id="v-<cena>" data-start data-duration data-media-start="<inicio>" data-volume="<volume/100>">`;
    - leva `data-has-audio="true"` quando `somCena(c)` toca aquele vídeo, e `muted` quando não toca;
    - o vídeo de baixo da `dupla` segue a mesma regra.
  - Imagem vira `<img>`. Um desenho usa o mesmo SVG que o palco desenha hoje.
  - A trilha vira `<audio id="trilha" data-start="0" data-duration data-volume="<volumeTrilha/100>">`.
  - Com `visual.efeitosSonoros > 0`, cada cena ganha no início um `<audio>` do `entrada.wav`, com
    `data-volume = efeitosSonoros/100`.
  - Efeitos, legenda, visual e transições são portados de `Quadro` (`PalcoMontagem.jsx:78-172`) e das regras `.st-cena-*`
    de `interface/src/estilo/montagem.css`. Isso inclui:
    - `TIPOS_LEGENDA` e `FONTES_LEGENDA`;
    - a posição `legendaX`/`legendaY`;
    - o atraso `atrasoLegenda(c)`;
    - `typography.animation`.

    Tudo vira Web Animations criadas no carregamento, pausadas, com `delay` medido no tempo do documento (início da cena
    mais o atraso), `fill: "both"` e duração e repetições finitas.
  - O HTML não pode conter `gsap`, `http:`, `https:`, `Math.random`, `Date.now` nem `performance.now`.
  - Todo texto que vem do criativo é escapado.
  - Cena em que `faltaMidia(c)` é verdadeiro faz a função lançar `Error("A cena N está sem mídia.")`.

- [ ] **Passo 1: escreva os testes que falham**

```js
test("cada efeito vira animação", () => {
  for (const efeito of Object.keys(EFEITOS_CENA).filter(e => e !== "corte")) {
    // criativo de uma cena com imagem, sem legenda e sem som de entrada: a única animação possível é a do efeito
    const { html } = comporMontagem(umaCena({ efeito }), "9:16", resolvedores);
    assert.match(html, new RegExp(`data-efeito="${efeito}"`));
    assert.match(html, /\.animate\(/, efeito);
  }
});
test("composição determinística e sem rede", () => {
  const { html } = comporMontagem(criativoCompleto, "9:16", resolvedores);
  assert.doesNotMatch(html, /gsap|https?:|Math\.random|Date\.now|performance\.now/);
});
test("cena sem mídia não vira esboço", () =>
  assert.throws(() => comporMontagem(segundaCenaSemMidia, "9:16", resolvedores), /A cena 2 está sem mídia/));
```

Outros testes:
- "cada cena vira um trecho com o início e a duração da linha do tempo".
- "9:16 e 4:5 compõem no próprio tamanho": `data-width`/`data-height` dão 1080×1920 e 1080×1350.
- "texto do criativo é escapado": `ctaText` com `<script>alert(1)</script>` não aparece sem escape.
- "o som segue a escolha da cena": com `mudo`, o vídeo sai `muted`; com `segundo`, só o vídeo de baixo leva
  `data-has-audio`.

- [ ] **Passo 2:** rode `node --test server/composicao.test.js`. O esperado é falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode o teste de novo. O esperado é passar.
- [ ] **Passo 5:** `git commit -m "Compila a montagem numa composição HyperFrames determinística"`

### Tarefa 7: HyperFrames embutido (instalação e adaptador)

**Arquivos:**
- Criar:
  - `instalador/motores.json`;
  - `instalador/motores/hyperframes/package.json` e `package-lock.json`;
  - `server/motores/instalar.js`, `scripts/motores.mjs`, `server/motores/hyperframes.js`.
- Modificar: `package.json` (script `"motores": "node scripts/motores.mjs"`), `server/apoioTeste.js`
  (`recursosDeTeste().hyperframes`) e `LICENCAS.md`.
- Testes: `server/motores/instalar.test.js` e `server/motores/hyperframes.test.js`

**Interfaces:**
- Consome `rodar`, `ferramentas` e `lerPlaca` (Tarefa 2), e `comporMontagem` e `fontesUsadas` (Tarefa 6).
- `instalador/motores.json`:
  - formato: `{ "versao": 1, "motores": { "<nome>": { nome, versao, licenca, origem, padrao, pacotes?, url?, sha256?, termos? } } }`;
  - nesta tarefa entra `hyperframes`, com `pacotes` `["hyperframes@<v>", "@hyperframes/player@<v>"]`,
    `licenca: "Apache-2.0"`, `origem: "https://github.com/heygen-com/hyperframes"` e `padrao: true`.
- `instalarMotor(nome, { raiz, rodar, baixar = baixarArquivo }) → Promise<void>`:
  - **motor com trava do npm:** copia `instalador/motores/<nome>/package.json` e `package-lock.json` para
    `runtime/motores/<nome>/` e roda lá `npm ci --no-audit --no-fund` (`npm.cmd` no Windows);
  - **motor com `url`:** baixa para `runtime/motores/<nome>/.baixando`, confere o `sha256` e extrai com
    `path.join(process.env.SystemRoot, "System32", "tar.exe") -xf`;
  - quando o sha256 não confere, apaga o que baixou e falha com "O download de <nome> não confere. Tente de novo mais
    tarde.";
  - `baixarArquivo(url, destino)` usa o `fetch` do Node.
- `scripts/motores.mjs`:
  - `instalar <nome...>`;
  - `detectar`, que chama `lerPlaca(raiz, { refazer: true })`;
  - `conferir`, que imprime `disponivel()` de cada motor.
- Contrato `Adaptador`, que todos os motores seguem:
  `{ motor, nome, licenca, origem, disponivel() → Promise<{ ok, versao?, motivo? }>, preparar(trabalho) → Promise<void>, previa(trabalho, instantes) → Promise<string[] | null>, gravar(trabalho, formato, aoAndar) → Promise<{ intermediario }>, teste(pasta) → Promise<{ intermediario, largura, altura, segundos, fps }> }`.
- `Trabalho` visto pelo adaptador:
  `{ id, pasta, variacao, formatos, midia(arquivoId) → caminho absoluto dentro de <pasta>/midia/, placa, ferramentas, rodar, sinal }`.
  `variacao` é a cópia congelada da variação como `ads.getState()` a devolve.
- `criarHyperframes({ raiz }) → Adaptador`:
  - `preparar` monta a pasta do trabalho assim:
    - `9x16.html` e `4x5.html`, cada um feito com
      `comporMontagem(v, formato, { midia: a => "midia/" + basename(trabalho.midia(a.id)), fonte: f => ARQUIVOS_DE_FONTE[f] && "fontes/" + basename(ARQUIVOS_DE_FONTE[f]), som: () => "sons/entrada.wav" })`;
    - `fontes/`, com as fontes de `fontesUsadas(v)`;
    - `sons/entrada.wav`, quando a montagem usa o som de entrada.

    Depois roda `hyperframes lint` em cada composição. Um erro de lint vira falha com o motivo.
  - `gravar` roda `hyperframes render <pasta> -c <9x16|4x5>.html -o <pasta>/<9x16|4x5>.mp4 --fps <montagem.fps> --quality high`,
    com `--gpu` quando `placa.codificador` é `h264_nvenc` ou `h264_qsv`. Na AMD, roda sem `--gpu` até que uma medição
    numa placa AMD (pendente na Tarefa 24) escolha um intermediário mais barato.
  - `previa` devolve `null`, porque a prévia da montagem é o palco.
  - `teste` grava 1 s de uma montagem com uma cena de desenho.
  - `disponivel` confere a versão instalada contra `motores.json` e o navegador instalado dentro do runtime. Quando
    falta, o motivo é "O HyperFrames não está instalado. Rode o instalador do estúdio."
  - Todo processo do HyperFrames roda com:
    - `HYPERFRAMES_NO_TELEMETRY=1`;
    - `HYPERFRAMES_CONFIG_DIR` apontando para `runtime/motores/hyperframes/config`;
    - `HYPERFRAMES_SKIP_SKILLS=1`, para não instalar skills de IA fora da pasta;
    - `HYPERFRAMES_FFMPEG_PATH` e `HYPERFRAMES_FFPROBE_PATH`, com os caminhos de `ferramentas(raiz)`.

- [ ] **Passo 1:**
  - Fixe a versão estável do dia: gere o `package-lock.json` numa pasta temporária e copie os dois arquivos para
    `instalador/motores/hyperframes/`.
  - Preencha `instalador/motores.json`.
  - Registre o HyperFrames em `LICENCAS.md`.
- [ ] **Passo 2:** escreva os testes que falham.

```js
test("sem o pacote instalado, o HyperFrames fica indisponível com o motivo", async t => {
  const hf = criarHyperframes({ raiz: pastaTemporaria(t) });
  assert.deepEqual(await hf.disponivel(), { ok: false, motivo: "O HyperFrames não está instalado. Rode o instalador do estúdio." });
});
test("grava uma montagem de duas cenas em 9:16 e 4:5", async t => {
  const r = await recursosDeTeste(); if (!r.hyperframes || !r.placa?.codificador) return t.skip("sem HyperFrames ou placa");
  // preparar + gravar cada formato; ffprobe do intermediário: 1080x1920 e 1080x1350, duração da montagem ± 1 quadro
});
```

Outros testes:
- "instalação recusa download que não confere": com um `baixar` falso que entrega bytes com sha256 errado, rejeita com
  `/não confere/`, e `.baixando` some.
- "todo processo do HyperFrames sai sem telemetria": um `rodar` falso captura o `env` e confere
  `HYPERFRAMES_NO_TELEMETRY === "1"`.

- [ ] **Passo 3:** rode os testes. O esperado é falhar.
- [ ] **Passo 4:** implemente. Depois rode `npm run motores -- instalar hyperframes` e descubra, no pacote instalado,
  como `hyperframes browser ensure` guarda o Chrome em `runtime/motores/hyperframes/navegador/`: por uma variável de
  ambiente do pacote, ou com `@puppeteer/browsers install --path`. Está pronto quando `hyperframes browser path` mostra
  um caminho dentro de `runtime/motores/hyperframes/` e, depois de uma gravação, nada novo apareceu em
  `%USERPROFILE%\.hyperframes` nem em `%USERPROFILE%\.cache`.
  - Escreva o jeito escolhido num comentário no topo de `server/motores/hyperframes.js`.
  - Faça o mesmo com o andamento do `render`: use o percentual que ele imprime; se não imprimir, use as etapas
    compile, capture e encode como 10, 80 e 100%.
- [ ] **Passo 5:** rode os testes de novo. O esperado é passar.
- [ ] **Passo 6:** `git commit -m "Embute o HyperFrames em runtime/motores com versão fixa e telemetria desligada"`

### Tarefa 8: porta única e fila

**Arquivos:**
- Criar: `server/motores/fila.js`, `server/motores/index.js`
- Teste: `server/motores/porta.test.js`

**Interfaces:**
- Consome:
  - Tarefas 1, 2, 3, 5 e 7: trava, `rodar`, `ferramentas`, `lerPlaca`, `acabar`, `conferir`, mídias e `Adaptador`;
  - Tarefa 4: `marcarGravacao`, `concluirGravacao`, `ativa`, `impedimentosDeGravacao` e `nomeDoArquivo`;
  - `versaoDoVideo`.
- `criarFila() → { entrar(prioridade, executar: (sinal) => Promise<void>) → { cancelar() }, tamanho() }`:
  - roda um por vez;
  - a menor prioridade sai primeiro: 0 gravação, 1 teste, 2 prévia;
  - um trabalho já começado não é interrompido por outro.
- `criarMotores({ ads, pastaDados, raiz, adaptadores, trava, ferramentas, rodar, lerPlaca, acabar, conferir, prepararVideo })`:
  - devolve `Motores`;
  - cada dependência tem padrão real e pode ser trocada nos testes.
- Métodos de `Motores`:
  - `listar() → Promise<{ placa: { codificador, pcFraco }, motores: Array<{ motor, nome, licenca, origem, ok, versao, motivo }> }>`.
  - `gravar({ variacaoId, formatos = ["9:16", "4:5"] }) → Promise<{ trabalhoId }>`. O motor vem do criativo:
    `v.ficha?.motor ?? "hyperframes"`. Se a variação já tem gravação ativa, devolve o mesmo `trabalhoId`. Dois pedidos
    feitos ao mesmo tempo recebem a mesma resposta, porque a promessa do primeiro fica guardada por variação até o
    trabalho ser registrado. Recusas (a promessa rejeita com o texto):
    - `impedimentosDeGravacao`, juntos numa frase;
    - formato fora de `FORMATOS`: "Formato desconhecido: X.";
    - mídia do grupo: "Ainda não cubro os telefones das gravações do grupo. Esta parte chega na próxima etapa do
      estúdio." (sai na Tarefa 15);
    - motor indisponível: o `motivo` do adaptador.
  - `estado(trabalhoId) → Trabalho | null`.
  - `fila() → Trabalho[]`: os ativos e os 20 últimos.
  - `cancelar(trabalhoId) → boolean`.
  - `testar() → Promise<Array<{ motor, trabalhoId }>>`: um trabalho `teste` (prioridade 1) por motor disponível. Ele grava
    `adaptador.teste`, passa pelo acabamento e pela conferência e não mexe em criativo nem em `dados/saida`.
  - `pendentes() → Array<{ trabalhoId, arquivos: Array<{ id, tipo }> }>`.
  - `receberMidia(trabalhoId, arquivoId, fluxo, mime)`.
  - `aoEvento(fn) → desligar`. Eventos:
    - `{ tipo: "trabalho", trabalho }`, a cada etapa e no máximo 4 por segundo de andamento;
    - `{ tipo: "midias", trabalhoId, arquivos }`.
  - `fechar()`.
- `Trabalho = { id, tipo: "gravacao" | "previa" | "teste", variacaoId, codigo, motor, formatos, etapa, pct, motivo, criadoEm, terminadoEm, desatualizado, faltam, arquivos?: { [formato]: { url, segundos, megabytes } } }`,
  com `url = "/api/studio/saida/<slug>/<arquivo>"`.
- Sequência de um trabalho (esta parte decide o plano):
  1. `gravar` congela uma cópia (`structuredClone`) da variação enriquecida e a `versaoDoVideo` dela. Marca `esperando_midias`, ou
     `na_fila` se não houver mídia, e emite `midias`. Enquanto espera as mídias, o trabalho não ocupa a fila.
  2. Quando as mídias chegam todas, o trabalho entra na fila com prioridade 0 (`na_fila`).
  3. Na vez dele, fica em `esperando_placa` enquanto `trava.pegar(tarefa, { sinal, aoEsperar })` espera. O `motivo`
     diz quem segura a placa: "A placa está em uso pelo <projeto> (<tarefa>)."
  4. `preparando`: `prepararVideo` em cada vídeo, com saída em `midia/<id>.normal.mp4`, e depois `adaptador.preparar`.
     `trabalho.midia(id)` devolve sempre a versão mais recente daquele id dentro de `midia/`.
  5. Para cada formato:
     - `montando` e `gravando`: `adaptador.gravar`, de 0 a 80%;
     - `acabamento`: `acabar`, de 80 a 95%;
     - `conferindo`: `conferir`, de 95 a 100%. Se a conferência reprova, a etapa vira `falhou` com os motivos.
  6. No sucesso, o arquivo vai para `dados/saida/<slug>/<nomeDoArquivo>`: é escrito como `.parte` e renomeado.
     - O `slug` vem de `campaign.slug`. Se tiver algo fora de `[a-z0-9-]`, vira `campanha`.
     - Em seguida, `concluirGravacao` recebe a revisão congelada.
  7. Sempre, dando certo ou não:
     - solta a trava;
     - grava `dados/gravacoes/<trabalho>/trabalho.json` com
       `{ id, tipo, variacaoId, codigo, motor, versoes, formatos, comandos: [{ exe, args, inicio, fim, codigo }], etapas: [{ etapa, em }], erro? }`;
     - apaga `midia/` e os intermediários.
  8. Ao criar a porta, apaga `midia/` e os intermediários que sobraram em `dados/gravacoes/*`.

- [ ] **Passo 1: escreva os testes que falham.** Auxiliares de teste:
  - Em `server/apoioTeste.js`, `motoresFalsos(t) → { adaptadores, acabar, conferir, trava, prepararVideo, lerPlaca }`.
    Traz um adaptador `hyperframes` falso que escreve um arquivo pequeno, um `acabar` que copia, um `conferir` que
    aprova e uma trava numa pasta temporária. A Tarefa 9 usa o mesmo.
  - No próprio arquivo de teste:
    - `portaDeTeste(t, { subpasta } = {}) → { motores, ads, id, entregar(trabalhoId) }` cria um criativo com uma
      imagem, e `entregar` envia a mídia pela porta;
    - `esperarEtapa(motores, trabalhoId, etapa) → Promise<Trabalho>`.

```js
test("pedido duplicado devolve o mesmo trabalho", async t => {   // Foco da revisão 5
  const { motores, id } = await portaDeTeste(t);
  const [a, b] = await Promise.all([motores.gravar({ variacaoId: id }), motores.gravar({ variacaoId: id })]);
  assert.equal(a.trabalhoId, b.trabalhoId);
  assert.equal(motores.fila().filter(x => x.variacaoId === id).length, 1);
});
test("grava em pasta com espaço e acento", async t => {   // Foco da revisão 1
  const { motores, id, entregar } = await portaDeTeste(t, { subpasta: "Meus Vídeos/Estúdio" });
  const { trabalhoId } = await motores.gravar({ variacaoId: id });
  await entregar(trabalhoId);
  assert.equal((await esperarEtapa(motores, trabalhoId, "pronto")).etapa, "pronto");
});
```

Outros testes:
- "só fica pronto depois de conferir": as etapas aparecem na ordem do item 5, e `outputs` aponta para
  `dados/saida/<slug>/`.
- "um trabalho por vez": com dois criativos, as marcas de início e fim do adaptador falso nunca se sobrepõem.
- "sem tela aberta, espera as mídias e não ocupa a fila": outro criativo sem mídia grava antes.
- "editar durante a gravação marca o resultado como desatualizado".
- "falha devolve o criativo ao estado anterior com o motivo".
- "cancelar na fila e durante a gravação".
- "recusa criativo com mídia faltando, bloqueio ou gravação do grupo".
- "ao iniciar, apaga mídias e intermediários que sobraram" (Foco da revisão 4).
- "trabalho.json registra motor, comandos, tempos e erro sem nome de arquivo do usuário".

- [ ] **Passo 2:** rode `node --test server/motores/porta.test.js`. O esperado é falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode o teste de novo. O esperado é passar.
- [ ] **Passo 5:** `git commit -m "Cria a porta única de gravação com fila, trava e registro de cada trabalho"`

### Tarefa 9: rotas, eventos e ações da IA

**Arquivos:**
- Criar: `server/rotasGravacao.js`
- Modificar `server/api.js`:
  - criar a porta perto da linha 39, só quando houver `opcoes.pastaDados`; sem ela, as rotas respondem 503 com "A
    gravação precisa da pasta de dados do estúdio.";
  - repassar `opcoes.dependenciasDosMotores` a `criarMotores`. Os testes passam `motoresFalsos(t)` (Tarefa 8);
  - passar `motores` para `criarAcoes` (linha 47);
  - apagar a gravação simulada (380-470);
  - fechar a porta em `router.fechar`.
- Modificar `server.js` (passar `raiz: __dirname`), `server/acoes.js` (`listar_opcoes` 88-103 e as duas ações novas),
  `server/ia/instrucoes.md`, `server/mcpEstudio.test.js:75` (de 17 para 19 ferramentas) e `server/acoes.test.js`.
- Teste: `server/rotasGravacao.test.js`

**Interfaces:**
- Consome `Motores` (Tarefa 8).
- Rotas, declaradas como `/ads/...` e chamadas como `/api/studio/...`:

| Rota | Resposta |
|---|---|
| `GET /ads/motores` | `listar()` |
| `POST /ads/gravacoes` com `{ id, formatos? }` | 202 `{ trabalhoId }`, ou 400 `{ erro }` |
| `GET /ads/gravacoes` | `fila()` |
| `GET /ads/gravacoes/:trabalho` | `estado` |
| `POST /ads/gravacoes/:trabalho/cancelar` | `{ ok }` |
| `PUT /ads/gravacoes/:trabalho/midia/:arquivo` (corpo cru, com o `Content-Type` do arquivo) | 204; 409 se repetida; 404, 400 ou 413 |
| `GET /ads/render-stream` (SSE permanente) | veja abaixo |
| `GET /ads/saida/:pasta/:arquivo` | o MP4. Os nomes só aceitam `[\w.-]+`, e o caminho fica dentro de `dados/saida` |
| `POST /ads/motores/conferir` | `testar()` |

  O `render-stream`:
  - ao conectar, envia `fila` (`{ trabalhos }`) e um `midias` para cada pedido pendente;
  - depois repassa `trabalho` e `midias`;
  - a cada 25 s, envia o comentário `: vivo`.
- Ações:
  - `listar_opcoes`: cada receita ganha `motor` (`"hyperframes"` quando a receita não diz) e `disponivel`, com
    `motivo` quando está indisponível. Isso vale com e sem `receitaId`. `executar` passa a ser `async`.
  - `gravar_criativo { id, formatos? }`:
    - tipo `edicao`, rótulo "Gravando " + código;
    - devolve `{ trabalhoId, etapa, formatos }`;
    - próximo passo: "A gravação roda neste computador. Acompanhe com ver_gravacao e só diga que ficou pronta quando
      ver_gravacao mostrar os arquivos conferidos.";
    - sem a porta: "A gravação não está disponível neste modo."
  - `ver_gravacao { trabalhoId }`:
    - tipo `leitura`;
    - devolve `{ etapa, rotulo, pct, motivo?, desatualizado, formatos: { [formato]: { segundos, megabytes } } }`, sem
      endereço nem caminho;
    - quando está pronto, o próximo passo é "Diga que o vídeo está em Campanhas, pronto para baixar."
  - `instrucoes.md` ganha três regras:
    - gravar só quando a pessoa pede;
    - acompanhar com `ver_gravacao`;
    - nunca dizer "pronto" antes da conferência.

- [ ] **Passo 1: escreva os testes que falham.** Auxiliares no próprio arquivo:
  - `lerEventos(url, n) → Promise<{ eventos: Array<{ tipo, dados }>, fechar() }>` lê os `n` primeiros eventos do
    fluxo;
  - `criativoComMidia` é o id de um criativo da semente que recebeu, pelo PATCH, uma cena com
    `arquivo: { id: randomUUID(), tipo: "imagem", nome: "a.png" }`.

```js
test("o fluxo de eventos reenvia o pedido de mídias pendente a uma aba nova", async t => {   // Foco da revisão 3
  const { api, url } = await apiTeste(t, { pastaDados: pastaTemporaria(t), dependenciasDosMotores: motoresFalsos(t) });
  const { trabalhoId } = await (await api("gravacoes", { id: criativoComMidia })).json();
  const primeira = await lerEventos(url + "/api/studio/render-stream", 1); primeira.fechar();
  const segunda = await lerEventos(url + "/api/studio/render-stream", 2);
  assert.ok(segunda.eventos.some(e => e.tipo === "midias" && e.dados.trabalhoId === trabalhoId));
});
test("ver_gravacao não mostra caminho nem nome de arquivo", async () => {
  const r = await acoes.executar("ver_gravacao", { trabalhoId });
  assert.doesNotMatch(JSON.stringify(r), /[\\/]|\.mp4|midia/);
});
```

Outros testes:
- "POST /gravacoes recusa criativo com mídia faltando e explica": responde 400, e o erro cita a cena sem mídia.
- "PUT de mídia salva com o id e responde 409 na repetição".
- "a saída não escapa da pasta dados/saida": `GET /saida/..%2F..%2Festudio.json` responde 400 ou 404.
- "listar_opcoes mostra o motor e a disponibilidade".
- "a gravação simulada saiu": nenhuma etapa fixa ("DeepFilterNet", "RapidOCR") aparece no fluxo.

- [ ] **Passo 2:** rode `node --test server/rotasGravacao.test.js server/acoes.test.js server/mcpEstudio.test.js`.
  O esperado é falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode `npm test`. O esperado é passar.
- [ ] **Passo 5:** `git commit -m "Liga a gravação real às rotas, ao fluxo de eventos e às ações da IA"`

### Tarefa 10: tela, com gravar, acompanhar, Fila e Motores

**Arquivos:**
- Criar: `interface/src/telas/estudio/useGravacoes.js`, `interface/src/telas/estudio/MotoresAjustes.jsx`
- Modificar:
  - `interface/src/App.jsx`: chamar `useGravacoes()` no casco e passar a prop `gravacoes` a `<Tela>`, perto da linha 186;
  - `CampaignsHome.jsx`: linhas 184-232, 300-370, 455-515 e 619;
  - `CampaignEditorPage.jsx`: linhas 92-125;
  - `AjustesStudio.jsx`: KPIs 88-107 e a seção Fila;
  - o CSS da tela de ajustes, com as classes `.st-motores-*`;
  - `scripts/qa-interface.mjs`.

**Interfaces:**
- Consome as rotas da Tarefa 9, `ETAPAS` (Tarefa 4) e `buscarMidia` (`interface/src/studio/midiaCenas.js:101`).
- `useGravacoes() → { trabalhos, deVariacao(id) → Trabalho | undefined, gravar(id, formatos?) → Promise<string>, cancelar(trabalhoId) → Promise<void>, motores, conferirMotores() }`:
  - abre um único `EventSource("/api/studio/render-stream")` para o estúdio inteiro, que reconecta sozinho;
  - no evento `midias`, chama `buscarMidia(id)` para cada arquivo:
    - achou: faz o `PUT`, um envio por vez; 409 conta como sucesso;
    - não achou: não faz nada, porque outra aba ou outro navegador pode ter o arquivo.
- Textos exatos:
  - Botões: "Gravar lote" e, no editor, "Gravar 9:16 e 4:5".
  - Andamento: `ETAPAS[etapa]`, com ` <pct>%` em `gravando`.
  - Falha: "Falhou: " seguido do motivo.
  - Esperando mídias que nenhuma aba tem: "Abra o estúdio no navegador onde as mídias foram adicionadas."
  - Pronto ou desatualizado: os links "Baixar 9:16" e "Baixar 4:5", montados de `v.outputs.formatos[formato].arquivo`
    como `/api/studio/` mais esse caminho. O `outputs` é salvo com a campanha; o trabalho some quando o estúdio fecha.
  - Desatualizado: "Gravado antes das últimas mudanças. Grave de novo para incluí-las."
  - Saem da tela: "Simulação", "simulação concluída", "Nenhum arquivo foi gerado." e "Simulação pendente".
- Ajustes > Motores, seguindo `interface/DESIGN.md`:
  - no topo, o codificador de `listar().placa` em linguagem simples: "NVIDIA (NVENC)", "AMD (AMF)", "Intel (Quick
    Sync)" ou "Processador (modo PC fraco)";
  - para cada motor: o nome, "Instalado" ou o motivo, a versão e a licença com link para a `origem`. No HyperFrames,
    também "Telemetria desligada";
  - o botão "Conferir motores", que mostra o resultado de cada teste.
- Fila: na mesma tela, que já atende por `/fila`. Lista os trabalhos ativos e os últimos, com o botão "Cancelar".

- [ ] **Passo 1:** acrescente ao teste `scripts/qa-interface.mjs`, no mesmo servidor descartável:
  - nenhuma tela de campanhas ou do editor mostra "Simulação";
  - Ajustes mostra a região "Motores", com o HyperFrames e o botão "Conferir motores";
  - "Gravar lote" faz um `POST /api/studio/gravacoes`, e a linha do criativo mostra a resposta: a etapa que chega pelo
    fluxo ou o motivo da recusa. Sem motores instalados, a recusa é o esperado.
- [ ] **Passo 2:** rode `npm run test:interface`. O esperado é falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode `npm run build` e `npm run test:interface`. O esperado é passar.
- [ ] **Passo 5:** `git commit -m "Mostra a gravação real, a Fila e os motores na tela"`

### Tarefa 11: o palco mostra a composição

**Arquivos:**
- Modificar: `interface/src/telas/estudio/PalcoMontagem.jsx`, `server/rotasGravacao.js` e `scripts/qa-interface.mjs`
- Teste: `server/rotasGravacao.test.js`

**Interfaces:**
- Consome `comporMontagem` (Tarefa 6) e `buscarMidia`.
- Rota `GET /ads/motores/hyperframes/:arquivo`, com `arquivo` igual a `player.js` ou `runtime.js`:
  - `player.js` é o `dist/hyperframes-player.global.js` do `@hyperframes/player`;
  - `runtime.js` é o runtime que o `hyperframes play` injeta nas composições;
  - os dois saem de `runtime/motores/hyperframes/node_modules`;
  - quando não estão instalados, a rota responde 404.
- Palco com os dois arquivos disponíveis:
  - desenha `<hyperframes-player srcdoc={html}>`, com
    `html = comporMontagem(v, formato, { midia: urlDoBlob, fonte: urlDaFonte, som: urlDoSom, runtime: "/api/studio/motores/hyperframes/runtime.js" })`;
  - controla o tempo e a reprodução por `seek()`, `play()`, `pause()` e pelos eventos `timeupdate` e `ready`;
  - os gestos de hoje (escolher a cena, arrastar a legenda) ficam numa camada por cima do reprodutor;
  - recompõe 150 ms depois da última mudança e, depois do `ready`, volta ao mesmo instante;
  - revoga os endereços `blob:` ao trocar de mídia e ao sair.
- Sem os arquivos, o palco de hoje continua, com o aviso "Prévia aproximada. Instale os motores para ver o vídeo
  exatamente como vai sair." e um link para Ajustes.

- [ ] **Passo 1:** no pacote `hyperframes` instalado, ache o script que o `play` injeta nas composições. É esse que a
  rota serve como `runtime.js`.
- [ ] **Passo 2:** escreva os testes que falham:
  - "rota do reprodutor responde 404 sem o HyperFrames e entrega os dois scripts com ele instalado";
  - no `qa-interface`, "sem motores, o palco mostra o aviso de prévia aproximada".
- [ ] **Passo 3:** rode os testes. O esperado é falhar.
- [ ] **Passo 4:** implemente. Rode os testes de novo; o esperado é passar.
- [ ] **Passo 5 (conferência manual com o HyperFrames instalado):**
  1. Grave uma montagem com vídeo, imagem, desenho, legenda e trilha.
  2. Pare o palco em 0,5 s, no meio e 0,2 s antes do fim.
  3. Compare com os quadros do MP4 nesses instantes (`ffmpeg -ss <t> -frames:v 1`).

  Os quadros precisam coincidir. Uma diferença é defeito desta tarefa.
- [ ] **Passo 6:** `git commit -m "Faz o palco do editor tocar a mesma composição que vira o MP4"`

---

## Fase 2: telefones do grupo

No fim desta fase, os criativos com gravação do grupo gravam com os números cobertos e conferidos.

### Tarefa 12: leitor de texto na placa

**Arquivos:**
- Criar:
  - `instalador/motores/ocr/package.json` e `package-lock.json`, com `onnxruntime-node` fixo;
  - `server/motores/ocrProcesso.mjs` e `server/motores/ocr.js`.
- Modificar:
  - `instalador/motores.json`: entrada `ocr` com o pacote, os modelos de detecção e de reconhecimento e o dicionário,
    cada um com `url` e `sha256`. Licenças MIT (onnxruntime) e Apache-2.0 (modelos PaddleOCR publicados pelo
    RapidOCR). Use o reconhecimento latino (`en`) da versão mais nova no dia;
  - `server/apoioTeste.js` (`recursosDeTeste().ocr`) e `LICENCAS.md`.
- Teste: `server/motores/ocr.test.js`

**Interfaces:**
- Consome `rodar` e `ferramentas` (Tarefa 2) e `instalarMotor` (Tarefa 7).
- `lerVideo({ video, intervalo = 0.25, raiz, rodar, sinal, provedor = "dml", aoAndar }) → Promise<Leitura[]>`, com
  `Leitura = { segundo, caixas: Array<{ texto, x, y, w, h, confianca }> }` em pixels do vídeo.
- `ocrProcesso.mjs <video> <intervalo> <provedor>` roda num processo filho, para que uma falha nativa não derrube o
  estúdio. Ele:
  - tira quadros com o FFmpeg (`fps=1/intervalo`, `rawvideo rgb24` por cano);
  - carrega `onnxruntime-node` de `runtime/motores/ocr/node_modules` por `createRequire`;
  - abre a sessão com `executionProviders: ["dml"]`, `executionMode: "sequential"` e `enableMemPattern: false`, que são
    exigências do DirectML;
  - detecta o texto com DBNet: lado maior até 960, múltiplos de 32, limiar 0,3 e caixas por componentes conexos;
  - reconhece com CRNN e decodificação CTC gulosa;
  - imprime uma `Leitura` em JSON por linha.
- Marque no código: `// ponytail: caixas sem rotação (o texto do WhatsApp é horizontal); texto inclinado fica para depois.`

- [ ] **Passo 1:** escreva os testes que falham.

```js
test("lê um número de telefone escrito no vídeo", async t => {
  const r = await recursosDeTeste(); if (!r.ocr) return t.skip("sem leitor de texto");
  // 1 s em 1080x1920 com drawtext "(11) 98765-4321" e "Promoção de capacete" (fontfile C\:/Windows/Fonts/arial.ttf)
  const leituras = await comPlaca("teste leitor", () => lerVideo({ video, intervalo: 0.5, raiz, rodar }));
  assert.ok(leituras.some(l => l.caixas.some(c => c.texto.replace(/\D/g, "").includes("11987654321"))));
});
```

Outro teste: "falha do processo do leitor vira erro em português": com `provedor` inválido, a chamada rejeita com um
`motivo` em português.

- [ ] **Passo 2:** rode os testes. O esperado é falhar.
- [ ] **Passo 3:** implemente. Depois meça na RTX 3060 os quadros por segundo e os acertos num vídeo de grupo de 30 s.
  Escolha o `intervalo` (o padrão é 0,25 s) e anote a medida na mensagem do commit.
- [ ] **Passo 4:** rode os testes de novo. O esperado é passar.
- [ ] **Passo 5:** `git commit -m "Lê o texto dos quadros na placa com o DirectML num processo separado"`

### Tarefa 13: achar e acompanhar telefones

**Arquivos:**
- Criar: `server/motores/telefones.js` (funções puras)
- Teste: `server/motores/telefones.test.js`

**Interfaces:**
- Consome o tipo `Leitura` (Tarefa 12).
- `ehTelefone(texto) → boolean`:
  - aceita com ou sem +55, DDD de 2 dígitos com ou sem parênteses, 8 ou 9 dígitos, e espaços, hífens ou pontos;
  - antes de testar, troca O/o por 0 e l/I por 1 dentro de sequências que já têm dígitos.
- `acharTelefones(leituras) → Array<{ segundo, x, y, w, h, digitos }>`: junta as caixas vizinhas da mesma linha antes de
  testar, porque o leitor pode quebrar "(11) 98765-4321" em pedaços.
- `trilhasDeTelefone(achados, intervalo) → Array<{ digitos, pontos: Array<{ segundo, x, y, w, h }> }>`: liga achados de
  leituras seguidas que têm os mesmos dígitos, pelo menor deslocamento vertical.
- `filtroDeTarjas(trilhas, { largura, altura, segundos, intervalo, folga = 0.25 }) → string`:
  - cada trecho entre dois pontos ganha um `drawbox` sólido, com `x` e `y` interpolados em `t` e
    `enable='between(t,a,b)'`;
  - a folga é 25% da altura da caixa em cada lado;
  - uma trilha de um ponto só cobre de `segundo - intervalo` a `segundo + intervalo`;
  - a tarja fica dentro do quadro.

- [ ] **Passo 1: escreva os testes que falham**

```js
const SIM = ["+55 11 98765-4321", "(11) 98765-4321", "11 98765 4321", "11987654321", "(21) 3456-7890", "+55 (31) 9 8765-4321", "(11) 98765-432l"];
const NAO = ["16/12/2026", "R$ 1.299,90", "14:32", "01310-100", "50% OFF", "3x de R$ 99,90", "Pedido 4521"];
test("reconhece telefones do WhatsApp e ignora datas, preços, horas e CEP", () => {
  for (const s of SIM) assert.equal(ehTelefone(s), true, s);
  for (const n of NAO) assert.equal(ehTelefone(n), false, n);
});
```

Outros testes:
- "número quebrado em pedaços na mesma linha é achado".
- "texto rolando gera uma trilha com pontos interpolados".
- "filtro cobre o intervalo inteiro da trilha com folga e dentro do quadro".

- [ ] **Passo 2:** rode o teste. O esperado é falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode o teste de novo. O esperado é passar.
- [ ] **Passo 5:** `git commit -m "Acha os telefones nas leituras e acompanha o texto que rola"`

### Tarefa 14: cobrir e conferir a gravação do grupo

**Arquivos:**
- Criar: `server/motores/cobertura.js`
- Teste: `server/motores/cobertura.test.js`

**Interfaces:**
- Consome `lerVideo` (Tarefa 12), as funções da Tarefa 13 e `argsDeVideo`, `rodar` e `ferramentas` (Tarefa 2).
- `cobrirGravacao({ entrada, pastaCoberturas, raiz, placa, ferramentas, rodar, sinal, aoAndar, ler = lerVideo }) → Promise<Cobertura>`,
  com `Cobertura = { impressao, telefones, conferido, quadros: number[], arquivo }`. `quadros` lista os segundos com
  problema. Passos:
  1. `impressao` é o sha256 do arquivo. Se `<pastaCoberturas>/<impressao>/resultado.json` já existe, devolve o
     resultado sem ler de novo.
  2. Lê o vídeo, acha os números, acompanha cada um e codifica `coberto.mp4` na placa com `filtroDeTarjas`.
  3. Confere: lê o arquivo coberto com `intervalo / 2`. Se achar qualquer telefone, marca `conferido: false` e guarda um
     JPEG de cada quadro com problema em `<impressao>/quadros/<segundo>.jpg`, em segundos com duas casas.
  4. Grava `resultado.json`.

- [ ] **Passo 1: escreva os testes que falham**

```js
test("cobre um número que rola na tela e a conferência passa", async t => {
  const r = await recursosDeTeste(); if (!r.ocr || !r.placa?.codificador) return t.skip("sem leitor ou placa");
  // 4 s: "(11) 98765-4321" subindo (drawtext y=1500-300*t) e "Capacete R$ 199" parado
  const c = await comPlaca("teste cobertura", () => cobrirGravacao({ entrada, pastaCoberturas, raiz, placa: r.placa, ferramentas: r.ferramentas, rodar }));
  assert.equal(c.conferido, true); assert.equal(c.telefones, 1);
  const depois = await comPlaca("teste cobertura", () => lerVideo({ video: c.arquivo, intervalo: 0.1, raiz, rodar }));
  assert.equal(acharTelefones(depois).length, 0);
  assert.ok(depois.some(l => l.caixas.some(x => /Capacete/i.test(x.texto))));   // não cobriu demais
});
```

Outros testes, com `ler` falso:
- "a mesma gravação não é lida duas vezes": a segunda chamada não chama `ler`.
- "conferência que ainda acha número reprova e guarda os quadros".

- [ ] **Passo 2:** rode o teste. O esperado é falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode o teste de novo. O esperado é passar.
- [ ] **Passo 5:** `git commit -m "Cobre os telefones das gravações do grupo e confere com uma segunda leitura"`

### Tarefa 15: Gate de privacidade real e gravação do grupo liberada

**Arquivos:**
- Modificar `server/adsStore.js`:
  - `coberturas` no estado, em `exportar` e em `importar`, e a função nova `registrarCobertura`;
  - `enrichVariation` (215) acrescenta `coberturas` à variação;
  - tirar a marcação simulada de `autoFixVariation` (325-327) e de `applyBulkProof` (456-458).
- Modificar `server/persistencia.js`: `dadosValidos` (87) passa a conferir `coberturas`, quando existe. Os campos
  `cobrirTelefones` e `telefonesMascarados` das provas ficam como estão, para a campanha salva continuar válida (94).
- Modificar `interface/src/studio/engine.js`: `privacyRightsGate` (434-461).
- Modificar `server/api.js`: apagar `POST /ads/ocr-mask` (356-362).
- Modificar `server/motores/index.js` e `interface/src/studio/gravacao.js` (a etapa
  `cobrindo_telefones: "Cobrindo telefones"`).
- Modificar `server/rotasGravacao.js`: rota dos quadros com problema.
- Modificar `server/acoes.js:104`: as provas de `listar_opcoes` saem sem `cobrirTelefones`.
- Modificar a tela:
  - `InspectorPanel.jsx`: sai o botão "Simular máscara" (219-222 e 686-696), e o painel do Gate mostra as miniaturas
    dos quadros com problema;
  - `CampaignsHome.jsx:714`: sai "Máscara simulada";
  - `studioApi.js`: sai `toggleOcrMask` (67), e `bulkApplyProof` (58) perde `cobrirTelefones`.
- Testes: `server/gravacaoCriativo.test.js`, `server/motores/porta.test.js`, `server/rotasGravacao.test.js` e
  `server/acoes.test.js` (agora `simulado` é `["higgsfield", "clipes"]`).

**Interfaces:**
- Consome `cobrirGravacao` (Tarefa 14) e o campo `grupo` de `midiasDaVariacao`. `criarMotores` ganha a dependência
  `cobrir = cobrirGravacao`.
- `ads.registrarCobertura(arquivoId, { impressao, telefones, conferido, quadros })`. `ads.coberturas` é salvo junto com
  a campanha, sem os arquivos.
- A variação enriquecida ganha `coberturas`, com uma entrada por mídia do grupo:
  `{ [arquivoId]: { impressao, telefones, conferido, quadros } | null }`, em que `null` quer dizer ainda não coberta.
  - O Gate lê `ad.coberturas`. Assim o `InspectorPanel`, que também roda os Gates na tela (`InspectorPanel.jsx:112`),
    funciona sem mudar `evaluateAllGates`.
  - `updateVariation` ignora esse campo.
- Regras de `privacyRightsGate`:
  - entrada `null`: WARN `PHONES_PENDING`, "Os telefones desta gravação serão procurados e cobertos ao gravar.";
  - `conferido: false`: BLOCK `PHONES_VISIBLE`, "Ainda aparece telefone na gravação do grupo (cena N). Troque o trecho
    ou a gravação.", com `quadros: [{ impressao, segundo }]`. O painel do Gate mostra cada um como miniatura de
    `/api/studio/coberturas/<impressao>/<segundo>.jpg`;
  - conferido: sem aviso;
  - sai o `UNMASKED_PHONES` de `proof.cobrirTelefones`. As provas da biblioteca continuam simuladas e nunca vão para o
    MP4.
- Na porta, durante `preparando`:
  - cada mídia com `grupo: true` passa por `cobrir`, na etapa `cobrindo_telefones`;
  - a cobertura é registrada. Depois, `coberto.mp4` é copiado para `midia/<id>.coberto.mp4`, e o adaptador recebe essa
    cópia no lugar do original;
  - se a conferência reprova, a etapa vira `falhou`, com o motivo do Gate. A IA nunca recebe os quadros;
  - sai a recusa do grupo da Tarefa 8.
- Rota `GET /ads/coberturas/:impressao/:segundo.jpg`. Ela só aceita `impressao` com 64 dígitos hexadecimais e
  `segundo` numérico.

- [ ] **Passo 1:** escreva os testes que falham:
  - "gravação do grupo só grava com cobertura conferida":
    - com um `cobrir` falso que devolve `conferido: true`, o adaptador recebe `midia/<id>.coberto.mp4`;
    - com `conferido: false`, a etapa vira `falhou` e o Gate dá BLOCK com `quadros`;
  - "a cobertura vale para todos os criativos que usam a mesma gravação";
  - "sumiram a marcação simulada e o número fixo":
    - `POST /ocr-mask` responde 404;
    - `autoFixVariation` e `applyBulkProof` não mexem em `proofRecordings`;
    - `simulado` não tem "ocr";
    - uma campanha salva com `cobrirTelefones` continua abrindo;
  - "a rota dos quadros recusa impressão inválida".
- [ ] **Passo 2:** rode `npm test`. O esperado é falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode `npm test`, `npm run build` e `npm run test:interface`. O esperado é passar.
- [ ] **Passo 5:** `git commit -m "Usa a cobertura real no Gate de privacidade e libera a gravação do grupo"`

---

## Fase 3: RAEA

### Tarefa 16: fichas, com o formato dos modelos e a edição

**Arquivos:**
- Criar: `interface/src/studio/ficha.js` (compartilhado) e `server/motores/modelos.js`
- Modificar:
  - `server/receitasVideo.js`: campos `motor` e `modelo`;
  - `server/bibliotecaVideo.js` (114): com `opcoes.raiz`, que chega pelas opções do roteador (Tarefa 9), lê os modelos
    com `lerModelos`. `detalhes` devolve `motor` e `modelo`, e o método novo `modelo(modeloId)` devolve o modelo ou
    `null`;
  - `server/montagem.js`: `aplicarReceita` de uma receita de ficha cria `v.ficha`;
  - `server/adsStore.js`:
    - `updateVariation` aceita `ficha`;
    - `enrichVariation` acrescenta `modelo` às fichas (só leitura, como `coberturas`). É por ele que o Gate da tela
      enxerga os espaços de mídia;
  - `server/acoes.js`: `editar_variacao` aceita `ficha: { campos, trilha, volumeTrilha }`, e as ações de cena recusam
    ficha;
  - `interface/src/studio/engine.js`: `MISSING_MEDIA` cobre os espaços de mídia vazios, por
    `faltaNaFicha(ad.modelo, ad.ficha)`;
  - `server/motores/midias.js`: `midiasDaVariacao` inclui os campos de mídia da ficha, com `papel: "campo"` e com
    `grupo` quando a fonte do campo é `grupo`, e a trilha dela, com `papel: "trilha"`.
- Teste: `server/fichas.test.js`

**Interfaces:**
- `modelo.json`: `{ id, nome, motor: "raea" | "remotion", versao: 1, formatos, fps, entrada, composicao, campos, licenca, origem }`.
- Cada `Campo` é de um destes tipos:
  - `{ id, rotulo, tipo: "texto", max }`
  - `{ id, rotulo, tipo: "midia", fonte (chave de FONTES_CENA), aceita: ("imagem" | "video")[] }`
  - `{ id, rotulo, tipo: "cor", padrao }`
  - `{ id, rotulo, tipo: "fonte", padrao (chave de FONTES_LEGENDA) }`
  - `{ id, rotulo, tipo: "duracao", min, max, padrao }`

  Os textos usam os ids de `CAMPOS_CENA` quando o sentido é o mesmo. Todo espaço de mídia é obrigatório.
- `ficha.js`: `modeloValido(json)`, `camposPadrao(modelo)`, `fichaValida(modelo, ficha)` e
  `faltaNaFicha(modelo, ficha) → string[]` (os rótulos dos espaços de mídia vazios).
- Variação de ficha: `v.ficha = { versao: 1, modeloId, motor, campos, trilha, volumeTrilha }` fica no lugar de
  `v.montagem`.
  - `trilha` e `volumeTrilha` seguem as regras da montagem (`interface/src/studio/montagem.js:93-96`), porque um anúncio
    sem som perde força. Essa escolha é minha; o desenho não a trazia.
  - Aplicar e desfazer usam o mesmo histórico de estilo que `aplicarReceita` usa hoje.
- `lerModelos(raiz) → Map<id, Modelo>`: lê `modelos/<motor>/<id>/modelo.json`. Um modelo inválido é ignorado, com aviso
  no console.
- Ação de cena sobre uma ficha: "Este criativo é uma ficha. Edite os campos com editar_variacao."

- [ ] **Passo 1:** escreva os testes que falham:
  - "modelo inválido é recusado": campo sem tipo, motor desconhecido ou formato fora de `FORMATOS`;
  - "ficha recusa campo desconhecido, texto longo e cor inválida";
  - "aplicar uma receita de ficha troca a montagem pela ficha, e desfazer volta";
  - "ações de cena recusam ficha com orientação";
  - "espaço de mídia vazio vira MISSING_MEDIA, também no Gate da tela": `evaluateAllGates` da variação enriquecida
    traz o rótulo do espaço;
  - "a trilha da ficha entra nas mídias da gravação".
- [ ] **Passo 2:** rode o teste. O esperado é falhar.
- [ ] **Passo 3:** implemente. Se o Python do PANDORA estiver instalado, rode `python ferramentas/auditar_separacao.py`
  para confirmar que a pasta `modelos/` passa na auditoria.
- [ ] **Passo 4:** rode `npm test`. O esperado é passar.
- [ ] **Passo 5:** `git commit -m "Cria as fichas de campos para receitas com motor próprio"`

### Tarefa 17: RAEA embutido

**Arquivos:**
- Modificar:
  - `instalador/motores.json`, entrada `raea`: versão, `url` do pacote oficial para Windows x64, `sha256`,
    `licenca: "FSL-1.1-ALv2"`, `origem: "https://github.com/shinyobjectz/raea"` e `padrao: true`;
  - `LICENCAS.md`: uso livre, menos num produto comercial que concorra com o RAEA; cada versão vira Apache-2.0 dois anos
    depois;
  - `server/apoioTeste.js`: `recursosDeTeste().raea`.
- Criar: `server/motores/raea.js`
- Teste: `server/motores/raea.test.js`

**Interfaces:**
- Consome `instalarMotor`, `Adaptador`, `rodar`, `ficha.js` e `lerModelos`.
- `criarRaea({ raiz, pastaDados }) → Adaptador`:
  - Todo processo roda com `HOME` e `USERPROFILE` apontando para `dados/motores/raea/casa/` (nada em `~/.raea` nem no
    git global) e com `cwd` na pasta do trabalho.
  - O modelo vem de `trabalho.variacao.modelo` (Tarefa 16), que traz `entrada` e `composicao`.
  - `preparar` escreve `campos.json` com os campos da ficha, `trilha` e `volumeTrilha` (de 0 a 1). Cada mídia vai como
    `midia/` mais o nome do arquivo de `trabalho.midia(id)`.
  - `gravar` roda
    `raea render <entrada> -o <pasta>/<formato>.mp4 --composition <composicao> --w <L> --h <A> --fps <fps> --input campos.json --quality high`.
  - `previa(trabalho, instantes)` roda `raea render <entrada> --at <quadros> -o <pasta>/quadros/ --input campos.json --w <L> --h <A>`
    e devolve os caminhos dos PNG.
  - `teste` grava `modelos/raea/teste/`.
  - `disponivel` confere o binário em `runtime/motores/raea/` e se `raea --version` bate com a versão fixa. Quando o
    `raea doctor` diz que falta DirectX 12 ou Vulkan, o motivo é "A placa de vídeo não tem o recurso que o RAEA precisa
    (DirectX 12 ou Vulkan). Atualize o driver da placa."

- [ ] **Passo 1:** para achar o endereço do pacote oficial de Windows e o checksum publicado, leia
  `https://raea.io/install.ps1` sem rodar. Fixe os dois em `motores.json` e rode `npm run motores -- instalar raea`.
- [ ] **Passo 2 (verificação que o desenho deixou para quem implementa):**
  1. Rode `raea render` de um modelo de teste fora de qualquer área de trabalho do RAEA, com `HOME` e `USERPROFILE`
     trocados.
  2. Confira que nada apareceu em `%USERPROFILE%\.raea` e que `git config --global --list` continua igual.
  3. Se o `render` exigir área de trabalho, crie uma em `dados/motores/raea/area/` com `raea workspace init`, sob o
     mesmo `HOME` trocado.

  Anote o resultado no topo de `server/motores/raea.js`.
- [ ] **Passo 3:** escreva os testes que falham:
  - "RAEA nunca toca a pasta do usuário": um `rodar` falso confere que `HOME` e `USERPROFILE` ficam dentro de
    `dados/motores/raea/casa`;
  - "grava a ficha de teste em 9:16 e tira quadros de prévia": pula sem RAEA ou sem placa.
- [ ] **Passo 4:** rode os testes. O esperado é falhar. Depois implemente e rode de novo; o esperado é passar.
- [ ] **Passo 5:** `git commit -m "Embute o RAEA sem tocar na configuração global do PC"`

### Tarefa 18: duas fichas do RAEA

**Arquivos:**
- Criar:
  - `modelos/raea/produto-3d/modelo.json` e `modelo.tsx`;
  - `modelos/raea/curiosidade/modelo.json` e `modelo.tsx`;
  - `modelos/raea/teste/modelo.json` e `modelo.tsx` (1 s, sem mídia).
- Modificar: `server/receitasVideo.js` e `LICENCAS.md`. As receitas `produto-3d` e `curiosidade` ganham
  `motor: "raea"` e `modelo`; `dados-3d` continua montagem.
- Teste: `server/fichas.test.js`

**O que cada ficha tem.** As duas são escritas do zero para o estúdio, sem nada do kit `curiosidade-3d`, e têm a licença
do projeto. Formatos 9:16 e 4:5.

| Ficha | Campos |
|---|---|
| `produto-3d` ("Celular em 3D") | `hookPhrase1` (texto 60); `tela` (mídia de fonte `produto`, imagem ou vídeo, na tela de um celular 3D); `ctaText` (texto 40); cor; fonte; `segundos` (de 8 a 20, padrão 12) |
| `curiosidade` ("Mundo em miniatura") | `hookPhrase1` (pergunta, 80); `midLabel1` e `midLabel2` (explicações, 120 cada); `ctaText` (40); `imagem` (mídia de fonte `arte`); cor; fonte; `segundos` (de 10 a 20, padrão 14) |

Os dois modelos tocam a `trilha` da ficha, quando ela existe, no volume `volumeTrilha`.

- [ ] **Passo 1:** escreva o teste que falha: "os modelos são válidos e as receitas apontam para eles". `lerModelos`
  devolve os três, e `detalhes("produto-3d").motor` é `"raea"`.
- [ ] **Passo 2:** escreva os modelos e rode o teste. O esperado é passar.
- [ ] **Passo 3:** grave as duas fichas em 9:16 e 4:5 com mídias de exemplo. Confira:
  - `raea check` não aponta nada de nível P0 ou P1;
  - a conferência da Tarefa 3 aprova;
  - três quadros de cada gravação, olhados um a um.
- [ ] **Passo 4:** `git commit -m "Escreve as fichas de produto e curiosidade em 3D para o RAEA"`

### Tarefa 19: ficha na tela e prévia por quadros

**Arquivos:**
- Criar: `interface/src/telas/estudio/FichaCriativo.jsx`
- Modificar:
  - `CampaignEditorPage.jsx`: mostra `FichaCriativo` quando há `v.ficha`;
  - `server/motores/index.js`: `previa({ variacaoId })`;
  - `server/rotasGravacao.js`: `POST /ads/gravacoes/previa { id }` e `GET /ads/gravacoes/:trabalho/quadros/:n.png`;
  - `useGravacoes.js`: `previa(id)`.
- Testes: `server/motores/porta.test.js` e `scripts/qa-interface.mjs`

**Interfaces:**
- Consome `ficha.js`, `Adaptador.previa` e a fila (Tarefa 8).
- `previa({ variacaoId }) → Promise<{ trabalhoId }>`:
  - cria um trabalho `previa` com prioridade 2 e três quadros, em 10%, 50% e 90% da duração;
  - um pedido novo do mesmo criativo substitui o que ainda esperava na fila;
  - o `Trabalho` de prévia ganha `quadros: string[]`, com os endereços
    `/api/studio/gravacoes/<trabalho>/quadros/<n>.png`;
  - a pasta de uma prévia é apagada quando a seguinte do mesmo criativo termina.
- Formulário, seguindo `interface/DESIGN.md`. Um controle por tipo:

| Tipo | Controle |
|---|---|
| texto | `<textarea maxLength>` |
| mídia | escolher ou arrastar o arquivo, com `importarMidia` |
| cor | `<input type="color">` |
| fonte | `<select>` com `FONTES_LEGENDA` |
| duração | `<input type="range">` |
| trilha | o mesmo seletor de trilha e volume da montagem |

  O formulário salva pelo PATCH que já existe. A prévia é pedida 1,5 s depois da última mudança. Enquanto os quadros
  novos não chegam, os anteriores ficam com o selo "Atualizando…".

- [ ] **Passo 1:** escreva os testes que falham:
  - "a prévia cede a vez à gravação": com a prévia e depois a gravação na fila, a gravação roda primeiro;
  - "um pedido novo de prévia do mesmo criativo substitui o que esperava";
  - no `qa-interface`, "uma ficha mostra o formulário no lugar das cenas".
- [ ] **Passo 2:** rode os testes. O esperado é falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode os testes de novo, mais `npm run build`. O esperado é passar.
- [ ] **Passo 5:** `git commit -m "Mostra a ficha em formulário com prévia gravada pelo próprio motor"`

---

## Fase 4: Remotion

### Tarefa 20: complemento Remotion, com aceite e instalação

**Arquivos:**
- Modificar:
  - `instalador/motores.json`, entrada `remotion`:
    - `versao` 4.0.484 ou mais nova;
    - `pacotes` com `remotion`, `@remotion/bundler`, `@remotion/renderer`, `react` e `react-dom`, todos com versão
      exata;
    - `licenca: "Remotion License (código visível, não é código aberto)"`;
    - `termos: "https://www.remotion.dev/license"`;
    - `padrao: false`.
  - `server/motores/instalar.js`: um motor com `pacotes` e sem trava do npm gera um `package.json` mínimo em
    `runtime/motores/remotion/` e roda lá `npm install --save-exact --no-audit --no-fund <pacotes>`. Assim, nenhum
    arquivo da Remotion entra no repositório.
  - `server/rotasGravacao.js`: `POST /ads/motores/remotion/instalar { aceite: true }`.
  - `MotoresAjustes.jsx`: o diálogo de aceite.
  - `LICENCAS.md`: a Remotion é complemento, não distribuído com o estúdio.
  - `server/apoioTeste.js`: `recursosDeTeste().remotion`.
- Criar: `server/motores/remotion.js`. Nesta tarefa, só `disponivel()`; sem a instalação, o motivo é "Instale a Remotion
  em Ajustes."
- Testes: `server/motores/instalar.test.js` e `server/rotasGravacao.test.js`

Em Ajustes > Motores, enquanto a Remotion não está instalada, a linha dela mostra o botão "Instalar Remotion". O botão
abre o diálogo.

**Textos exatos do diálogo:**
- Explicação: "A Remotion é grátis para pessoa física e para empresa com até 3 pessoas. Empresas maiores precisam comprar
  a licença da Remotion. A instalação baixa a Remotion da internet para este computador; ela não vem com o estúdio."
- Link: "Ler os termos da Remotion".
- Botões: "Aceito e quero instalar" e "Agora não".

**Regras:**
- A rota sem `aceite: true` responde 400 com "Leia e aceite a licença da Remotion antes de instalar." e não chama o npm.
- O aceite é gravado em `runtime/motores/remotion/aceite.json` como `{ versao, termos, aceitoEm }`, sem dado pessoal.
- O andamento da instalação vai pelo `render-stream` como `{ tipo: "instalacao", motor, etapa, motivo }`.

- [ ] **Passo 1:** escreva os testes que falham:
  - "instalar sem aceite não baixa nada";
  - "com aceite, grava o aceite e chama o npm só dentro de runtime/motores/remotion": um `rodar` falso confere `cwd`
    e argumentos;
  - "nada da Remotion no repositório": o `package.json` e o `package-lock.json` da raiz não citam `remotion` nem
    `@remotion/`;
  - "receitas da Remotion aparecem indisponíveis com o motivo enquanto ela não está instalada".
- [ ] **Passo 2:** rode os testes. O esperado é falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode os testes de novo, mais `npm run build`. O esperado é passar.
- [ ] **Passo 5:** `git commit -m "Oferece a Remotion como complemento de um clique com aceite da licença"`

### Tarefa 21: adaptador Remotion e dois modelos

**Arquivos:**
- Criar:
  - `server/motores/remotionProcesso.mjs`;
  - `modelos/remotion/oferta-relampago/modelo.json` e `index.tsx`;
  - `modelos/remotion/ranking-ofertas/modelo.json` e `index.tsx`;
  - `modelos/remotion/teste/modelo.json` e `index.tsx`.
- Modificar: `server/motores/remotion.js` (o adaptador completo), `server/receitasVideo.js` (duas receitas novas, com
  `motor: "remotion"`) e `LICENCAS.md`.
- Teste: `server/motores/remotion.test.js`

**Interfaces:**
- Consome `Adaptador`, `ficha.js` e `rodar`.
- `criarRemotion({ raiz, pastaDados }) → Adaptador`. O trabalho pesado roda num processo filho:
  `node server/motores/remotionProcesso.mjs <pedido.json>`, com
  `pedido = { entrada, composicao, inputProps, saida, largura, altura, fps, quadros? }`. O processo imprime o andamento
  em JSON, uma linha por vez.
- `remotionProcesso.mjs`:
  - carrega `@remotion/bundler` e `@remotion/renderer` de `runtime/motores/remotion/node_modules` por `createRequire`;
  - chama `bundle({ entryPoint, webpackOverride })`, com `resolve.modules` apontando para
    `runtime/motores/remotion/node_modules`;
  - guarda o pacote em `dados/motores/remotion/pacotes/<modelo>-<sha256 da pasta do modelo>/` e o reaproveita nas
    próximas gravações;
  - chama `selectComposition({ serveUrl, id, inputProps })` e depois
    `renderMedia({ composition, serveUrl, codec: "h264", outputLocation, inputProps, hardwareAcceleration: "if-possible", onProgress })`;
  - faz a prévia com `renderStill` nos quadros pedidos.

  O tamanho de cada formato vai em `inputProps`, e cada modelo o aplica com `calculateMetadata`.
- Uma `entrada` fora de `modelos/remotion/<id>/` é recusada com "Só os modelos prontos do estúdio gravam na Remotion."
  Nenhum código vindo da pessoa ou da IA é aceito.
- Modelos (escolha minha; o dono pode trocar):

| Modelo | Conteúdo |
|---|---|
| `oferta-relampago` ("Oferta relâmpago") | mídia do produto, nome, preço antigo, preço novo, chamada, cor, fonte e duração de 6 a 15 s |
| `ranking-ofertas` ("Top 3 ofertas") | três produtos, cada um com mídia, nome e preço, mais chamada, cor, fonte e duração de 10 a 20 s |

Os dois modelos tocam a `trilha` da ficha, quando ela existe, no volume `volumeTrilha`, que chega em `inputProps`.

- [ ] **Passo 1:** escreva os testes que falham:
  - "recusa entrada fora dos modelos" (unidade);
  - "grava a oferta relâmpago em 9:16 e 4:5": pula sem Remotion ou sem placa; o `trabalho.json` registra o codificador
    `h264_nvenc` no acabamento;
  - "o pacote do modelo é reaproveitado": a segunda gravação não chama `bundle`.
- [ ] **Passo 2:** rode os testes. O esperado é falhar.
- [ ] **Passo 3:** implemente e escreva os modelos.
- [ ] **Passo 4:** rode os testes de novo. O esperado é passar. Olhe três quadros de cada gravação.
- [ ] **Passo 5:** `git commit -m "Grava as fichas da Remotion com modelos prontos e pacote reaproveitado"`

---

## Fase 5: instalador próprio

### Tarefa 22: instalador do estúdio e modo PC fraco

**Arquivos:**
- Criar: `instalador/estudio/instalar.ps1` e `instalador/estudio/iniciar.cmd`
- Modificar:
  - `instalador/motores.json`:
    - entrada `node`: Node 22 LTS portátil `win-x64` em zip, com `url`, `sha256` e licença MIT;
    - entrada `ffmpeg`: um build fixo `win64-gpl` do BtbN/FFmpeg-Builds, com NVENC, AMF e QSV, `url`, `sha256` e
      licença GPL-3.0. O estúdio chama o FFmpeg como programa separado.
  - `server/motores/placa.js`: `pcFraco` e a função nova `mascaraNucleos`;
  - `acabamento.js`, `hyperframes.js`, `ocrProcesso.mjs` e `remotionProcesso.mjs`: os limites do modo PC fraco;
  - `server.js`: a afinidade de núcleos ao iniciar, no modo PC fraco;
  - `LICENCAS.md`.
- Teste: `server/motores/placa.test.js`

**O que o instalador faz.** Tudo fica dentro da pasta. Só o atalho fica fora. Nada vai para o registro, e nada global
muda.

1. **Node:** usa o do PC se for 22 ou mais novo. Senão, baixa o portátil para `runtime/node/` e confere o sha256.
2. **Interface:** roda `npm ci` e `npm run build` com esse Node.
3. **FFmpeg:** baixa para `runtime/ffmpeg/` e confere o sha256.
4. **Motores:** roda `node scripts/motores.mjs instalar hyperframes raea ocr`.
5. **Placa:** roda `node scripts/motores.mjs detectar`, que escreve `runtime/motores/placa.json`. Se nenhum codificador
   funcionar, grava `pcFraco: true` e avisa: "Sua placa de vídeo não grava vídeo. O estúdio vai gravar no processador,
   bem mais devagar."
6. **Atalho:** cria "AdStudio Local" na Área de Trabalho (WScript.Shell), apontando para `instalador\estudio\iniciar.cmd`.
   Esse arquivo sobe `server.js --prod` com o Node de `runtime/node` (ou o do PC) e abre o navegador no endereço do
   estúdio.
7. **Licenças:** no fim, mostra a licença de cada motor instalado, lida de `motores.json`.

**Modo PC fraco:**
- `argsDeVideo({ codificador: null, pcFraco: true })` usa `libx264 -preset veryfast -threads 2`.
- O HyperFrames roda com `--workers 1`.
- O leitor de texto usa `provedor: "cpu"` com `intraOpNumThreads: 2`.
- A Remotion roda com `concurrency: 1`.
- No início, `server.js` prende o próprio processo aos 2 últimos núcleos físicos, com
  `mascaraNucleos(2, logicos, fisicos)`, a mesma regra de `pandora/nucleo/nucleos_cpu.py:9`. Os processos filhos herdam
  esse limite.

- [ ] **Passo 1:** escreva os testes que falham:
  - "PC fraco grava no processador com 2 linhas de execução": `argsDeVideo` inclui `libx264` e `-threads 2`;
  - "a máscara de núcleos bate com a do PANDORA": `(2, 16, 8)` dá `0xF000`, `(2, 4, 4)` dá `0b1100`, `(2, 2, 2)` dá `0`
    e `(2, 80, 40)` dá `0`.
- [ ] **Passo 2:** rode o teste. O esperado é falhar. Depois implemente e rode de novo; o esperado é passar.
- [ ] **Passo 3:** escreva o `instalar.ps1` e o `iniciar.cmd` seguindo `instalador/instalar.ps1`: as mesmas mensagens
  simples, um passo por vez, e um erro que diz o que fazer.
- [ ] **Passo 4:** `git commit -m "Cria o instalador leve do estúdio com motores, FFmpeg próprio e atalho"`

### Tarefa 23: diagnóstico e licenças

**Arquivos:**
- Criar: `instalador/estudio/diagnosticar.ps1`
- Modificar:
  - `scripts/motores.mjs`: os comandos `diagnosticar <pasta>` e `licencas`;
  - `LICENCAS.md`: um bloco entre `<!-- motores:inicio -->` e `<!-- motores:fim -->`, gerado a partir de `motores.json`.
- Teste: `server/motores/instalar.test.js`

**Regras:**
- O diagnóstico copia:
  - `runtime/motores/placa.json`;
  - as versões instaladas e o `disponivel()` de cada motor;
  - a saída de `ffmpeg -hide_banner -encoders`, só com as linhas de h264;
  - os `trabalho.json` dos 10 últimos trabalhos.
- O diagnóstico nunca copia `config.json`, `.env*`, `dados/estudio.json`, mídias, `dados/saida` nem `dados/coberturas`.
- `diagnosticar.ps1` compacta tudo com `Compress-Archive` em `dados/diagnostico-<AAAA-MM-DD-HHmm>.zip` e mostra o
  caminho.

- [ ] **Passo 1:** escreva os testes que falham:
  - "o diagnóstico não leva chave, campanha nem mídia": crie esses arquivos numa pasta temporária, rode `diagnosticar` e
    confira a lista do que saiu;
  - "o bloco de licenças sai de motores.json, e o resto do LICENCAS.md fica igual".
- [ ] **Passo 2:** rode o teste. O esperado é falhar. Depois implemente e rode de novo; o esperado é passar.
- [ ] **Passo 3:** `git commit -m "Gera o diagnóstico do estúdio e as licenças dos motores"`

### Tarefa 24: ponta a ponta na RTX 3060

**Arquivos:**
- Criar: `docs/superpowers/plans/2026-12-16-motores-embutidos-medicoes.md`, o registro das medições.

- [ ] **Passo 1:** faça uma cópia limpa da pasta, sem `runtime/`, `node_modules/` e `dados/`, num caminho com espaço e
  acento. Rode `instalar.ps1` e abra o estúdio pelo atalho.
- [ ] **Passo 2:** grave tudo em 9:16 e 4:5, pedindo uma parte pela IA do chat ("grava o criativo X") e outra pelo botão:
  - uma montagem com vídeo do celular, imagem, desenho, trilha e gravação do grupo com telefones;
  - uma ficha de cada modelo do RAEA;
  - uma ficha de cada modelo da Remotion, depois de instalar a Remotion em Ajustes.
- [ ] **Passo 3:** confira cada gravação:
  - no `trabalho.json`, o codificador é `h264_nvenc` e a conferência aprovou;
  - o MP4, comparado com o palco ou com a prévia da ficha.
- [ ] **Passo 4:** meça e anote no registro:
  - o tempo por segundo de vídeo em cada motor;
  - os quadros por segundo do leitor de texto;
  - o caminho mais barato até o acabamento (MP4 intermediário com `--gpu` ou sequência de quadros) e a escolha feita.
- [ ] **Passo 5:** deixe as placas AMD e Intel registradas como pendentes até haver um PC para testar. Faça o commit do
  registro.
