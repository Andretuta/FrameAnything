# Conversa com IA dentro do estúdio — Plano de implementação

> **Para quem for executar (IA ou pessoa):** execute tarefa por tarefa, na ordem. Com Claude Code, use a
> sub-skill `superpowers:subagent-driven-development` (recomendada) ou `superpowers:executing-plans`. Em outra
> IA, siga o mesmo ritmo: teste que falha → código mínimo → teste passa → commit local. Os passos usam caixas
> (`- [ ]`) para marcar o andamento. **Não envie nada ao GitHub (`git push`) sem o "sim" do dono.**
> Fale com o dono em português do Brasil, simples, com sigla explicada.

**Objetivo:** o dono conversa com uma IA dentro do AdStudio Local, e essa IA (Claude Code ou Codex, com o login
que a CLI já tem neste PC) opera o estúdio por ações internas, com cada ação aparecendo ao vivo na tela.

**Arquitetura:** o servidor Express ganha um registro único de ações sobre o estado do estúdio. A cada mensagem
do dono ele abre a CLI oficial como processo (`claude -p` ou `codex exec`); a CLI enxerga as ações por um
servidor MCP local em stdio (`server/mcpEstudio.js`) que chama de volta o próprio estúdio por HTTP com a senha
do turno. O navegador recebe texto e ações por um fluxo de eventos (SSE) e mostra tudo num painel fixo à direita.

**Tecnologias:** Node 25 (ESM), Express 4, React 19, Vite 8 em modo middleware, `node:test`, e um pacote novo:
`@modelcontextprotocol/sdk` (MIT). CLIs já instaladas e conferidas neste PC: Claude Code 2.1.346
(`claude.exe`) e codex-cli 0.177.3 (`codex.exe`).

**Desenho (leia antes):** `docs/superpowers/specs/2026-12-14-conversa-ia-no-estudio-design.md`

## Restrições globais

- Tudo o que o usuário lê é em português do Brasil, simples, com sigla explicada.
- Nomes neutros no navegador: arquivos novos da interface em `interface/src/telas/estudio/` ou
  `interface/src/studio/`; classes CSS `.st-*` e variáveis `--st-*`; chamadas de rede sempre em
  `/api/studio/*`. Proibido na interface: `adstudio`, `AdPlayer`, importar `adsEngine`, classes `.ad-*`,
  chamar `/api/ads/`. (No servidor as rotas continuam `/ads/*`; `server/api.js:7-12` troca `/studio` por
  `/ads`.) As rotas do endereço `#/ads/*` ficam como estão.
- Vite: `hmr: false`, `ws: false`; o substituto de `GET /@vite/client` em `server.js` não muda. Nada de
  import por `/@fs/`. `interface/src/telas/indice.js` só importa telas ativas do estúdio.
- Chave de API nunca em campo da interface, nunca em resposta de rota, nunca em log. Só variável de ambiente
  no servidor (`.env.local`).
- O estúdio nunca lê, guarda nem repassa o token de login das CLIs. Nada de abrir `~/.claude` ou `~/.codex`.
- Nenhuma rota devolve e-mail, organização ou id de conta do dono.
- Visual: escuro fosco em oklch, um só destaque âmbar (`--st-accent`), números tabulares
  (`font-variant-numeric: tabular-nums`), sem roxo/neon.
- Pacote novo: registrar origem e licença em `LICENCAS.md` no mesmo commit que o instala.
- Testes: `node:test` + `node:assert/strict`, arquivos `server/**/*.test.js` (inclusive os que testam módulos
  puros da interface, como já faz `server/adsEngine.test.js`). Sem biblioteca nova de teste.
- Todo arquivo novo de `server/` entra na lista do script `lint` do `package.json` (`node --check <arquivo>`).
- Mínimo de código: nada de abstração para "depois", nada de dependência para o que poucas linhas resolvem.
- Gastar cota das IAs do dono só na Tarefa 6 e na Tarefa 13, e só depois do "sim" dele.
- Commits locais pequenos, um por tarefa (mensagem em português, terminando com a linha de coautoria que o
  seu ambiente pedir). Arquivos que não entram em commit: `dados/`, `dist/`, `.env.local`.

## Foco da revisão

Situações que o desenho deixa implícitas e que mais podem morder quem usa. Cada uma tem um teste na tarefa dona.

1. **A CLI trava ou nunca termina** → "Parar" mata o processo em menos de 2 s e o turno fecha com a mensagem
   "Parei a pedido seu."; sem clique, o turno é cortado em 10 min. (Tarefa 7)
2. **O servidor reinicia no meio de uma resposta** → ao voltar não há turno preso: a resposta aparece como
   "interrompida", o que a IA já tinha mudado continua salvo e o desfazer não é oferecido. (Tarefa 4)
3. **O arquivo de dados está corrompido** → o estúdio abre com os dados de exemplo e guarda o arquivo ruim
   ao lado, sem apagar. (Tarefa 2)
4. **A IA manda argumentos tortos** (texto onde vai número, campo proibido, id que não existe, 50 roteiros) →
   a ação recusa com uma frase que a IA entende e nada muda. (Tarefa 3)
5. **Duas abas ou clique duplo** em Enviar/Aprovar → o segundo pedido recebe "já tem uma resposta em
   andamento" ou "este pedido já foi respondido"; nada roda duas vezes. (Tarefa 4)

## Mapa de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `server/rede.js` (novo) | Ler porta/host, aceitar só este PC |
| `server/persistencia.js` (novo) | Ler e gravar JSON em disco com segurança |
| `server/adsStore.js` (muda) | Estado do estúdio: + exportar/importar, versão, lista de campos editáveis, criar roteiros |
| `server/acoes.js` (novo) | Registro único das ações que a IA pode chamar |
| `server/conversa.js` (novo) | Turnos, mensagens, senha do turno, desfazer, pedidos de aprovação, eventos |
| `server/mcpEstudio.js` (novo) | Ponte MCP em stdio: a CLI chama, a ponte repassa ao estúdio por HTTP |
| `server/ia/claude.js`, `server/ia/codex.js` (novos) | Montar o comando, traduzir a saída e ler o estado de login de cada CLI |
| `server/ia/rodar.js` (novo) | Abrir o processo, ler linha a linha, parar |
| `server/ia/index.js` (novo) | Escolher a IA pela ordem do dono e cair para a seguinte |
| `server/ia/sondar.js` (novo) | Ferramenta de diagnóstico: grava uma amostra real da saída de cada CLI |
| `server/ia/instrucoes.md` (novo) | Instruções padrão da IA do estúdio |
| `server/api.js` (muda) | Rotas novas (`/ads/chat*`, `/ads/acoes*`, `/ads/ias*`), persistência, 404 de verdade |
| `server.js` (muda) | `127.0.0.1`, `.env.local`, opções do Vite |
| `interface/src/studio/conversaEstado.js` (novo) | Função pura: aplica um evento ao estado do painel |
| `interface/src/studio/mudancas.js` (novo) | Função pura: junta edições pendentes do editor |
| `interface/src/telas/estudio/PainelConversa.jsx` (novo) | O painel da conversa |
| `interface/src/telas/estudio/ConexoesIA.jsx` (reescrito) | Tela "IAs deste PC" |
| `interface/src/telas/estudio/SeloSimulado.jsx` (novo) | Selo "Simulação" |
| `interface/src/telas/estudio/studioApi.js`, `StudioTopBar.jsx`, `CampaignEditorPage.jsx`, `App.jsx`, `estilo/studio-theme.css` (mudam) | Ligações |

---

### Tarefa 1: Servidor só para este PC (crítico 1)

**Arquivos:**
- Criar: `server/rede.js`, `server/rede.test.js`
- Mudar: `server.js:8-11,17-19,97-107`, `interface/vite.config.js:47-56`, `server/api.js:4,640-644`,
  `package.json` (scripts), `.gitignore`

**Interfaces:**
- Produz:
  - `lerOpcoes(argv = process.argv, env = process.env) → { porta: number, host: string, aberto: boolean, prod: boolean }`
  - `hostPermitido(cabecalhoHost: string | undefined, porta: number) → boolean`
  - `soDestePc({ porta, aberto }) → middleware Express`
  - `criarApiRouter(store, opcoes = {})`, onde `opcoes` é `{ aberto?: boolean, pastaDados?: string, urlEstudio?: string }`
    (esta tarefa só usa `aberto`; as outras chaves entram nas Tarefas 2 e 7)

- [ ] **Passo 1: escrever os testes que falham** em `server/rede.test.js`

Use `node:http` (`http.request`) para poder mandar o cabeçalho `Host` que quiser; `fetch` não deixa.

```js
test("lerOpcoes: padrão é fechado em 127.0.0.1:3000", () => {
  assert.deepEqual(lerOpcoes(["node", "server.js"], {}), { porta: 3000, host: "127.0.0.1", aberto: false, prod: false });
});
test("lerOpcoes: --port, --host e --prod", () => {
  assert.deepEqual(lerOpcoes(["node", "server.js", "--port", "3917", "--host", "0.0.0.0", "--prod"], {}),
    { porta: 3917, host: "0.0.0.0", aberto: true, prod: true });
});
test("lerOpcoes: NODE_ENV=production e DEFAULT_APP_PORT continuam valendo", () => {
  const o = lerOpcoes(["node", "server.js"], { NODE_ENV: "production", DEFAULT_APP_PORT: "4000" });
  assert.equal(o.prod, true); assert.equal(o.porta, 4000);
});
test("hostPermitido aceita só este PC na porta certa", () => {
  for (const h of ["127.0.0.1:3000", "localhost:3000", "[::1]:3000"]) assert.equal(hostPermitido(h, 3000), true);
  for (const h of ["evil.com", "192.168.0.5:3000", "localhost:9999", "localhost.evil.com:3000", undefined])
    assert.equal(hostPermitido(h, 3000), false);
});
test("soDestePc: Host de fora leva 403", …);                 // GET / com Host: evil.com → 403, corpo {erro: "Este estúdio só atende este computador."}
test("soDestePc: Host certo passa", …);                       // → 200
test("soDestePc: Origin de outro site leva 403", …);          // Host certo + Origin: http://evil.com → 403
test("soDestePc: Origin do próprio estúdio passa", …);        // Origin: http://127.0.0.1:<porta> → 200
test("soDestePc: aberto=true deixa passar qualquer Host", …);
test("rota desconhecida da API responde 404 com erro", …);    // GET e POST /api/studio/nao-existe → 404, corpo {erro: "Rota não encontrada."}
```

- [ ] **Passo 2: rodar e ver falhar**

Rode: `node --test "server/rede.test.js"` · Esperado: FALHA com "Cannot find module … rede.js".

- [ ] **Passo 3: implementar `server/rede.js`** com as três funções acima.

`aberto` é `true` quando o host não é `127.0.0.1`, `localhost` nem `::1`. Para a origem, compare
`new URL(origin).host` com `hostPermitido`; origem inválida conta como de fora.

- [ ] **Passo 4: ligar no servidor**

Em `server.js`:
- logo no começo, carregar o `.env.local` da raiz se existir: `process.loadEnvFile(caminho)` dentro de
  `try/catch` (arquivo ausente não é erro);
- trocar a leitura manual de porta por `const opcoes = lerOpcoes()`; `isProd` vira `opcoes.prod`;
- `app.use(soDestePc(opcoes))` como **primeiro** middleware;
- `criarApiRouter(store, { aberto: opcoes.aberto })`;
- `app.listen(opcoes.porta, opcoes.host, …)` e a mensagem passa a ser
  `AdStudio Local em http://<host>:<porta>` + `" (aberto para a rede: IA desligada)"` quando `aberto`;
- nas opções de `createViteServer`, `server` vira:
  `{ middlewareMode: true, hmr: false, ws: false, allowedHosts: opcoes.aberto ? true : undefined, fs: { strict: true, allow: [path.join(__dirname, "interface"), path.join(__dirname, "node_modules")], deny: [".env", ".env.*", "*.{crt,pem}", "**/config.json", "**/dados/**"] } }`.

Em `interface/vite.config.js`, o bloco `server` fica só `{ port: 3000, hmr: false, ws: false }`
(saem `host`, `allowedHosts` e `fs.allow`).

Em `server/api.js`, o último `router.all("*", …)` passa a responder
`res.status(404).json({ erro: "Rota não encontrada." })` para qualquer método.

Em `package.json`: `"start": "node server.js --prod"` e `"test": "node --test \"server/**/*.test.js\""`.

Em `.gitignore`, acrescentar no fim: `/dados/` e `/dist/`.

- [ ] **Passo 5: rodar os testes**

Rode: `npm test` · Esperado: todos passam (os 12 antigos + os novos).

- [ ] **Passo 6: conferir o aplicativo de verdade**

Suba `node server.js --port 3917` em segundo plano e rode (Git Bash):

```bash
c() { curl -s -o /dev/null -w "%{http_code} $1\n" "${@:2}" "http://127.0.0.1:3917$1"; }
c /                         # 200
c /src/main.jsx             # 200
c /@vite/client             # 200
c /api/studio/state         # 200
c /api/studio/nao-existe    # 404
c / -H "Host: evil.com"     # 403
c "/@fs/$(pwd -W)/package.json"   # 403 (fora da lista do Vite)
```

Abra `http://127.0.0.1:3917/` num navegador (ou Chrome sem janela) e confirme que a tela Campanhas aparece
com 5 variações e sem erro 403 no console. Se algum arquivo que a tela precisa levar 403, acrescente **só a
pasta dele** em `fs.allow` (nunca a raiz do repositório). Derrube o servidor ao terminar.
Rode também `npm run build` · Esperado: termina sem erro.

- [ ] **Passo 7: commit**

```bash
git add server/rede.js server/rede.test.js server.js server/api.js interface/vite.config.js package.json .gitignore
git commit -m "fix(servidor): atende só este PC, 404 de verdade e .env.local carregado"
```

---

### Tarefa 2: Dados em disco

**Arquivos:**
- Criar: `server/persistencia.js`, `server/persistencia.test.js`
- Mudar: `server/adsStore.js:405-422` (o que a função devolve) e mutações, `server/api.js` (início e
  `render-stream`), `server.js` (pasta de dados e saída limpa)

**Interfaces:**
- Consome: `criarApiRouter(store, opcoes)` da Tarefa 1.
- Produz:
  - `lerJson(caminho: string, padrao: any) → any`
  - `criarSalvador(caminho: string, obterDados: () => object, esperaMs = 400) → { agendar(): void, agora(): void }`
  - no objeto devolvido por `criarAdsStore()`: `exportar() → object`, `importar(dump: object) → void`,
    `versao() → number`, `marcarMudanca() → void`, `aoMudar(fn: () => void) → () => void`
  - em `server/api.js`: `const guardados = { ads }` — cada entrada tem `exportar()` e `importar(dump)`; o
    arquivo `<pastaDados>/estudio.json` é `{ formato: 1, <nome>: <exportar()> … }`. As Tarefas 4 e 7
    acrescentam `conversa` e `ias` a esse objeto.
  - `router.fechar() → void` (grava na hora; usado na saída do processo e nos testes)

- [ ] **Passo 1: testes que falham** em `server/persistencia.test.js` (pasta temporária com `fs.mkdtempSync`)

```js
test("lerJson: arquivo ausente devolve o padrão", …);
test("lerJson: arquivo corrompido devolve o padrão e guarda o ruim ao lado", () => {
  fs.writeFileSync(arq, "{ isto não é json");
  assert.deepEqual(lerJson(arq, { a: 1 }), { a: 1 });
  const sobra = fs.readdirSync(pasta).find(n => n.startsWith("estudio.json.corrompido-"));
  assert.equal(fs.readFileSync(path.join(pasta, sobra), "utf8"), "{ isto não é json");
});
test("criarSalvador.agora grava JSON válido, cria a pasta e não deixa .tmp", …);
test("criarSalvador.agendar junta várias chamadas numa gravação só", …);   // 5 chamadas seguidas → obterDados chamado 1 vez
test("adsStore: exportar e importar reproduzem o mesmo estado", () => {
  const a = criarAdsStore(); a.updateVariation("ad-02", { hookPhrase1: "Teste de ida e volta" });
  const b = criarAdsStore(); b.importar(JSON.parse(JSON.stringify(a.exportar())));
  assert.deepEqual(b.getState(), a.getState());
});
test("adsStore.importar troca a lista inteira, não soma", …);   // dump com 1 variação → b tem exatamente 1
test("adsStore.marcarMudanca aumenta a versão e avisa quem assinou", …);
test("API: o que foi salvo volta depois de reiniciar", …);
// roteador 1 com pastaDados temporária → PATCH /api/studio/variations/ad-02 {hookPhrase1:"X"} → router.fechar()
// roteador 2 na mesma pasta → GET /api/studio/state traz hookPhrase1 "X"
test("API: sem pastaDados nada é gravado", …);
```

- [ ] **Passo 2: rodar e ver falhar** — `node --test "server/persistencia.test.js"` · FALHA (módulo não existe).

- [ ] **Passo 3: implementar `server/persistencia.js`**

Gravação atômica: escrever `<caminho>.tmp` e renomear por cima. `lerJson` com JSON inválido renomeia o
arquivo para `<caminho>.corrompido-<Date.now()>` e avisa com `console.warn` em português.

- [ ] **Passo 4: implementar no `adsStore`**

`exportar()` devolve `{ campaign, variations: [...variations.values()], clipLibrary, proofRecordings, audioTracks, higgsfield }`
(sem `connections`: ela sai na Tarefa 8). `importar` altera **no lugar** (os objetos e listas são capturados
por referência dentro do módulo e por `server/api.js`): `Object.assign` nos objetos, esvaziar e repor nas
listas e no `Map`. Chave ausente no dump é ignorada.

- [ ] **Passo 5: ligar em `server/api.js` e `server.js`**

- Se `opcoes.pastaDados` existe: ler `estudio.json`, chamar `importar` de cada entrada de `guardados` que
  tiver dados, criar o salvador e assinar `ads.aoMudar(() => salvador.agendar())`.
- Um middleware no roteador, antes das rotas: em toda requisição que não seja `GET` e cujo caminho comece por
  `/ads/`, no evento `finish` da resposta com status menor que 400, chamar `ads.marcarMudanca()`.
- No `render-stream`, chamar `ads.marcarMudanca()` junto do evento `done`.
- `server.js`: `pastaDados: process.env.ESTUDIO_DADOS || path.join(__dirname, "dados")`; em `SIGINT` e
  `SIGTERM`, chamar `router.fechar()` e sair.

- [ ] **Passo 6: rodar** — `npm test` · Esperado: tudo passa.

- [ ] **Passo 7: commit**

```bash
git add server/persistencia.js server/persistencia.test.js server/adsStore.js server/api.js server.js
git commit -m "feat(estudio): campanha e variações ficam salvas em disco"
```

---

### Tarefa 3: Ações do estúdio (registro único)

**Arquivos:**
- Criar: `server/acoes.js`, `server/acoes.test.js`
- Mudar: `server/adsStore.js` (`updateVariation`, `createAndromedaBatch`, função nova `criarVariacoes`)

**Interfaces:**
- Consome: `ads` (objeto de `criarAdsStore()`), com `marcarMudanca()` da Tarefa 2.
- Produz:
  - `ads.criarVariacoes(roteiros: object[]) → variação enriquecida[]` (lança `Error` com mensagem em
    português se algo for inválido; nesse caso não cria nenhuma)
  - `criarAcoes({ ads, emitir }) → { lista(), rotulo(nome, args), executar(nome, args, opcoes?) }`
    - `emitir(evento: object) → void` — usado só para `{ tipo: "navegar", caminho }`
    - `lista() → { nome, descricao, tipo: "leitura" | "edicao" | "confirmar", entrada: JSONSchema }[]`
    - `rotulo(nome: string, args: object) → string` — frase curta para o painel
    - `executar(nome, args, { confirmado = false } = {}) → Promise<Resultado>`
  - `Resultado = { ok: boolean, dados?: object, erro?: string, pendente?: true, proximo_passo: string, armadilhas?: string }`

**As nove ações** (os nomes de campo são os do próprio estado, para a IA não aprender dois vocabulários):

| Nome | Tipo | Entrada | Faz / devolve em `dados` | Rótulo |
|---|---|---|---|---|
| `ver_estado` | leitura | `{}` | `{ campanha, variacoes: [{ id, code, nome, status, template, destination, bloqueios }], avisos_de_repeticao }` (`bloqueios` = `qa.blockedCount`) | "Lendo a campanha" |
| `ver_variacao` | leitura | `{ id }` | a variação inteira com `qa` e `metaCopy` | "Lendo AD-02" |
| `listar_opcoes` | leitura | `{}` | `{ modelos: [{ id, nome, nivel }], clipes: [{ id, nome, categoria, autorizadoAds, licenca }], provas: [{ id, nome, cobrirTelefones }], trilhas: [{ id, nome, licencaAds }] }` | "Vendo modelos, clipes e trilhas" |
| `editar_campanha` | edicao | `{ nome?, nicho?, landingUrl?, objetivo? }` (textos não vazios, até 200 caracteres) | `{ campanha }` | "Mudando a campanha" |
| `criar_roteiros` | edicao | `{ roteiros: Roteiro[] }`, de 1 a 10 | `{ variacoes: [{ id, code, nome, bloqueios, problemas: [{ severity, code, field, message }] }] }` | "Escrevendo 5 roteiros" |
| `editar_variacao` | edicao | `{ id, mudancas: object }` | `{ variacao: { id, code, bloqueios, problemas }, ignorados: string[] }` | "Editando AD-02" |
| `corrigir_variacao` | edicao | `{ id }` | igual a `editar_variacao`, depois de `autoFixVariation` | "Corrigindo bloqueios do AD-02" |
| `abrir_tela` | edicao | `{ tela, id? }` | `{ caminho }` e emite `navegar` | "Abrindo o editor" |
| `excluir_variacao` | confirmar | `{ id }` | sem `confirmado`: `{ ok: true, pendente: true }` e nada muda; com `confirmado`: exclui | "Excluir AD-03" |

`Roteiro`: obrigatórios `nome`, `hookPhrase1`, `hookPhrase2`, `midLabel1`, `midLabel2`, `barraTexto`;
opcionais `ctaText`, `awareness`, `framework`, `template`, `clipId`, `proofId`. Todo texto tem de 1 a 120
caracteres. `template`, `clipId` e `proofId`, quando vêm, têm de existir; o erro lista os ids válidos.
`problemas` é `qa.issues` sem mudança: cada item é `{ severity, code, field, message }` (veja
`evaluateAllGates` em `interface/src/studio/engine.js:507`, que devolve `{ status, canExport, blockedCount, gates, issues }`).

`abrir_tela`: `tela` é um de `campanhas` → `/`, `editor` → `/ads/editor/<id>` (aqui `id` é obrigatório e tem
de existir), `estilos` → `/estilos`, `vozes` → `/vozes`, `oraculo` → `/oraculo`, `ias` → `/ads/conexoes`,
`ajustes` → `/ajustes`.

**Campos que uma edição pode mudar** (vale para `editar_variacao` **e** para `PATCH /ads/variations/:id`,
porque o filtro fica dentro de `ads.updateVariation`): `nome`, `nivel`, `template`, `awareness`, `framework`,
`destination`, `clipId`, `proofId`, `proofSlice`, `hookStartFrom`, `cutSec`, `groupStartFrom`, `transition`,
`hookPhrase1`, `hookPhrase2`, `midLabel1`, `midLabel2`, `barraTexto`, `ctaStyle`, `ctaText`,
`selfAiDisclosure`, `motionStyleId`, `motionStyleName`, e os grupos `typography`, `layout`, `voice`, `audio`
(objetos; dentro deles só valores texto, número ou booleano). Qualquer outra chave (`id`, `code`, `status`,
`renderProgress`, `outputs`, `qa`, `metaCopy`…) é descartada. Número que chega como `NaN` ou texto onde o
valor atual é número é descartado também.

**Textos fixos:**
- `proximo_passo` de `criar_roteiros` quando há bloqueio: `"Há variações bloqueadas. Leia 'problemas' e conserte com corrigir_variacao ou editar_variacao antes de dizer que terminou."`; sem bloqueio: `"Roteiros criados. Conte ao dono os códigos criados e ofereça abrir o editor."`
- `proximo_passo` de ação `confirmar` pendente: `"Pedido registrado. O dono precisa aprovar na tela. Diga que está esperando a aprovação; NÃO diga que foi feito."`
- erro de ação desconhecida: `"Ação desconhecida: <nome>. Use uma das ações da lista."`
- erro de id: `"Não existe variação com id '<id>'. Chame ver_estado para ver os ids."`

- [ ] **Passo 1: testes que falham** em `server/acoes.test.js`

```js
const novo = () => { const ads = criarAdsStore(); const ev = []; return { ads, ev, acoes: criarAcoes({ ads, emitir: e => ev.push(e) }) }; };

test("lista traz exatamente as nove ações, cada uma com descrição e entrada", () => {
  assert.deepEqual(novo().acoes.lista().map(a => a.nome), ["ver_estado", "ver_variacao", "listar_opcoes",
    "editar_campanha", "criar_roteiros", "editar_variacao", "corrigir_variacao", "abrir_tela", "excluir_variacao"]);
});
test("criar_roteiros cria com os textos da IA e continua a numeração", async () => {
  const { ads, acoes } = novo();
  const r = await acoes.executar("criar_roteiros", { roteiros: [ROTEIRO_A, ROTEIRO_B] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.dados.variacoes.map(v => v.code), ["AD-06", "AD-07"]);
  assert.equal(ads.variations.get(r.dados.variacoes[0].id).hookPhrase1, ROTEIRO_A.hookPhrase1);
  assert.equal(ads.getState().variations.length, 7);
});
test("criar_roteiros duas vezes nunca repete código nem id", …);
test("createAndromedaBatch também continua a numeração sem repetir código", …);
test("criar_roteiros recusa lista vazia, 11 itens, texto faltando e modelo inexistente sem criar nada", …);
test("editar_variacao muda o permitido e ignora o proibido", async () => {
  const { ads, acoes } = novo();
  const r = await acoes.executar("editar_variacao", { id: "ad-02", mudancas: { hookPhrase1: "Novo gancho", status: "pronto", id: "zzz", cutSec: "abc" } });
  assert.equal(r.ok, true);
  assert.deepEqual(r.dados.ignorados.sort(), ["cutSec", "id", "status"]);
  const v = ads.variations.get("ad-02");
  assert.equal(v.hookPhrase1, "Novo gancho"); assert.equal(v.id, "ad-02"); assert.notEqual(v.status, "pronto");
});
test("PATCH /api/studio/variations/:id não deixa mudar id nem status", …);
test("editar_variacao com id que não existe devolve ok:false e não mexe na versão", …);
test("excluir_variacao sem confirmação fica pendente e não exclui", …);
test("excluir_variacao confirmada exclui", …);
test("abrir_tela do editor emite navegar com o caminho certo", …);   // { tipo: "navegar", caminho: "/ads/editor/ad-02" }
test("abrir_tela recusa tela desconhecida e editor sem id", …);
test("ação desconhecida devolve ok:false", …);
test("toda resposta tem proximo_passo não vazio", …);
test("ações de edição marcam mudança; as de leitura não", …);        // compara ads.versao() antes e depois
test("rotulo descreve a ação em português", () => {
  assert.equal(novo().acoes.rotulo("criar_roteiros", { roteiros: [1, 2, 3] }), "Escrevendo 3 roteiros");
});
```

- [ ] **Passo 2: rodar e ver falhar** — `node --test "server/acoes.test.js"`.

- [ ] **Passo 3: implementar no `adsStore`**

`criarVariacoes`: valida tudo antes de criar qualquer coisa. Cada variação nasce de
`generateAndromedaBatch(campaign.nicho, 0)[i % 5]` (dá o esqueleto de tipografia, voz e áudio), recebe por
cima os campos do roteiro, `status: "rascunho"`, `renderProgress: 0`, sem `outputs`. Número novo = maior
número já usado em algum `code` + 1; `code` = `AD-NN`, `id` = `ad-NN` (se o id já existir, avance o número).
`createAndromedaBatch` passa a usar essa mesma conta em vez de `variations.size`.
`updateVariation` filtra o `patch` pela lista de campos acima antes de mesclar.

- [ ] **Passo 4: implementar `server/acoes.js`** — uma lista de objetos `{ nome, descricao, tipo, entrada, rotulo, executar }` e as três funções públicas. Validação escrita à mão em cada ação (sem biblioteca de esquema). `executar` nunca lança: erro vira `{ ok: false, erro, proximo_passo }`. Depois de uma `edicao` bem-sucedida, chama `ads.marcarMudanca()`.

- [ ] **Passo 5: rodar** — `npm test` · tudo passa. Confirme com
`grep -n "patchVariation(" interface/src/telas/estudio/*.jsx` que toda chave enviada pela interface está na
lista de campos (hoje: `CampaignEditorPage.jsx:54`, `MotionEstilosStudio.jsx:87`, `VozesStudio.jsx:90`).

- [ ] **Passo 6: commit**

```bash
git add server/acoes.js server/acoes.test.js server/adsStore.js
git commit -m "feat(estudio): registro único de ações e conjunto de roteiros escrito pela IA"
```

---

### Tarefa 4: A conversa (turnos, desfazer, aprovações, eventos)

**Arquivos:**
- Criar: `server/conversa.js`, `server/conversa.test.js`
- Mudar: `server/api.js` (rotas novas, antes do 404), `server/rede.js` (+ `soSemRede`)

**Interfaces:**
- Consome: `ads` (Tarefa 2), `criarAcoes` (Tarefa 3), `guardados` e `opcoes.aberto` (Tarefas 1 e 2).
- Produz:
  - `class ErroConversa extends Error { status: number }`
  - `criarConversa({ ads, acoes, rodarIa, limiteMs = 600000 }) →`
    - `estado() → { mensagens: Mensagem[], turno: null | { id, desde }, pedidos: Pedido[], podeDesfazer: boolean }`
    - `enviar({ texto, tela }) → { turnoId }` (lança `ErroConversa` 400 ou 409; o turno roda em segundo plano)
    - `cancelar() → boolean`, `desfazer() → boolean`, `nova() → void`
    - `responderPedido(id, aprovar: boolean) → Promise<Pedido>` (lança 404 ou 409)
    - `tokenValido(token: string) → boolean`
    - `executarAcao(token, nome, args) → Promise<Resultado>` (lança `ErroConversa` 403 se o token não for o do turno em andamento)
    - `assinar(fn: (evento) => void) → () => void`
    - `exportar() → object`, `importar(dump) → void`
  - Contrato que a Tarefa 7 implementa:
    `rodarIa({ partes: { contexto, historico, mensagem }, sessoes: { claude?, codex? }, token, houveAcao: () => boolean, aoEvento, sinal: AbortSignal }) → Promise<{ ia: "claude" | "codex", sessaoId: string | null, texto: string }>`
    — `aoEvento` recebe `{ tipo: "texto", delta }` e `{ tipo: "aviso", texto }`; falha rejeita com erro que tem `.motivo` (`"login" | "cota" | "ausente" | "outro"`).
  - `soSemRede(aberto: boolean) → middleware` (403 com `{ erro: "A IA do estúdio só funciona com o servidor fechado para este PC." }` quando `aberto`)

**Formatos:**
- `Mensagem = { id, quem: "voce" | "ia", texto, quando, turnoId, ia?, atividades?: [{ id, nome, rotulo, ok?, erro? }], erro?, cancelado?, interrompida?, desfeito? }`
- `Pedido = { id, turnoId, nome, args, rotulo, estado: "pendente" | "aprovado" | "recusado", resultado? }`
- Eventos (todos com `tipo`): `turno { id, fase: "inicio" | "fim" }`, `texto { turnoId, delta }`,
  `atividade { turnoId, id, nome, rotulo, fase: "inicio" | "fim", ok?, erro? }`, `pedido { pedido }`,
  `mudou { versao }`, `navegar { caminho }`, `aviso { texto }`, `mensagem { mensagem }` (a mensagem final da IA).

**Regras:**
- Um turno por vez. `texto` vazio ou com mais de 8000 caracteres → 400.
- Ao abrir o turno: gerar a senha (`crypto.randomBytes(24).toString("hex")`), guardar a cópia
  `ads.exportar()` (clonada) e montar as partes:
  - `contexto`: `Campanha: <nome> · Nicho: <nicho> · <n> variações (<b> bloqueadas, <p> prontas).` +
    `Tela aberta agora: <tela>.` + avisos acumulados desde a última resposta (pedido aprovado/recusado e seu
    resultado; `"O dono desfez a sua última resposta."`; `"O dono editou à mão depois da sua última resposta: chame ver_estado antes de editar."`).
  - `historico`: as últimas 8 mensagens como `Dono: …` / `IA: …`.
  - `mensagem`: o texto do dono.
- `executarAcao`: emite `atividade` início, roda `acoes.executar`, emite `atividade` fim e guarda na lista de
  atividades do turno. Resultado `pendente` cria um `Pedido` e emite `pedido`.
- Fim do turno: grava a mensagem da IA com as atividades, invalida a senha, anota `versaoDepois = ads.versao()`.
  Erro de `rodarIa` vira mensagem da IA com `erro` (texto por motivo — `login`: `"Esta IA não está logada neste PC. Abra 'IAs deste PC' e entre com a sua conta."`; `cota`: `"A cota desta IA acabou por agora."`; `ausente`: `"Não encontrei nenhuma IA instalada neste PC."`; `outro`: a mensagem do erro).
- `podeDesfazer`: o último turno fez pelo menos uma `edicao` com sucesso **e** `ads.versao() === versaoDepois`
  **e** não foi desfeito. `desfazer()` faz `ads.importar(copia)`, marca a mensagem com `desfeito: true` e
  devolve `true`; fora dessa condição devolve `false` sem tocar em nada.
- `responderPedido`: aprovar roda `acoes.executar(nome, args, { confirmado: true })`. Pedido que não está
  `pendente` → `ErroConversa` 409 `"Este pedido já foi respondido."`.
- `cancelar()`: aborta o sinal; a mensagem fica com `cancelado: true` e texto `"Parei a pedido seu."` quando a IA não tinha escrito nada.
- `limiteMs` estourado: aborta e a mensagem leva o erro `"A IA demorou mais de 10 minutos e foi interrompida."`.
- `exportar` guarda mensagens (no máximo as 200 últimas), pedidos e `sessoes`; nunca guarda senha nem turno
  em andamento. `importar`: se a última mensagem é do dono (ficou sem resposta), acrescenta uma mensagem da
  IA `{ interrompida: true, texto: "O estúdio foi fechado antes de eu terminar esta resposta." }`.
- `nova()`: limpa mensagens, pedidos e `sessoes` (proibido com turno em andamento: 409).
- Toda mudança de estado da conversa chama o salvador (`guardados.conversa`).

**Rotas** (em `server/api.js`, todas atrás de `soSemRede(opcoes.aberto)`; a interface usa `/api/studio/…`):

| Rota no servidor | Faz |
|---|---|
| `GET /ads/chat` | `conversa.estado()` |
| `POST /ads/chat` `{ texto, tela }` | 202 `{ turnoId }`; `ErroConversa` vira `{ erro }` com o status dela |
| `GET /ads/chat/eventos` | SSE: cada evento em `data: <json>\n\n`; comentário `: ping` a cada 25 s; ao fechar a conexão, cancela a assinatura e o intervalo |
| `POST /ads/chat/cancelar`, `/ads/chat/desfazer`, `/ads/chat/nova` | `{ ok: <boolean> }` |
| `POST /ads/chat/pedidos/:id` `{ aprovar }` | o `Pedido` atualizado |
| `GET /ads/acoes` | cabeçalho `X-Estudio-Turno` válido → `{ acoes: acoes.lista() }`; senão 403 |
| `POST /ads/acoes/:nome` | cabeçalho válido → o `Resultado` com status 200 (mesmo quando `ok: false`); senão 403 |

Até a Tarefa 7, `rodarIa` em `server/api.js` é uma função que rejeita com `motivo: "ausente"`.
`ads.aoMudar` também emite `mudou` para quem assina a conversa.

- [ ] **Passo 1: testes que falham** em `server/conversa.test.js`, com uma IA de mentira

```js
// IA de mentira: executa o roteiro que o teste passar e devolve o texto
const iaFalsa = roteiro => async ({ token, aoEvento, sinal }) => roteiro({ token, aoEvento, sinal });
const esperarFim = c => new Promise(r => { const sair = c.assinar(e => { if (e.tipo === "turno" && e.fase === "fim") { sair(); r(); } }); });

test("um turno completo: ordem dos eventos e mensagens guardadas", async () => {
  // roteiro: executarAcao(token, "criar_roteiros", {...}) → aoEvento({tipo:"texto", delta:"Pronto."}) → devolve {ia:"claude", sessaoId:"s1", texto:"Pronto."}
  // eventos esperados, nesta ordem: turno/inicio, atividade/inicio, mudou, atividade/fim, texto, mensagem, turno/fim
  // estado().mensagens: [voce, ia]; a da IA tem atividades[0].rotulo === "Escrevendo 2 roteiros" e ok === true
});
test("segundo enviar com turno em andamento leva 409", …);
test("texto vazio ou com mais de 8000 caracteres leva 400", …);
test("executarAcao com senha errada leva 403 e nada muda", …);
test("a senha de um turno não serve depois que ele acaba", …);
test("desfazer volta o estado de antes do turno, uma vez só", async () => {
  // antes = ads.getState(); turno cria 2 roteiros; podeDesfazer === true; desfazer() === true;
  // assert.deepEqual(ads.getState(), antes); podeDesfazer === false; desfazer() === false
});
test("edição à mão depois do turno tira o desfazer e protege o trabalho do dono", …);
// turno cria roteiros → ads.updateVariation("ad-01", {hookPhrase1:"Meu"}) + ads.marcarMudanca()
// → podeDesfazer === false; desfazer() === false; o texto "Meu" continua lá
test("turno só de leitura não oferece desfazer", …);
test("excluir_variacao vira pedido; aprovar exclui; responder de novo leva 409", …);
test("recusar o pedido mantém a variação e marca recusado", …);
test("o próximo turno conta à IA o que o dono aprovou ou desfez", …);   // inspeciona partes.contexto recebido pela IA de mentira
test("o histórico leva no máximo as 8 últimas mensagens", …);
test("erro de login vira mensagem com erro, e o turno seguinte funciona", …);
test("cancelar aborta o sinal e fecha o turno com cancelado", …);
test("limite de tempo corta o turno", …);                                // limiteMs: 50 e roteiro que nunca resolve
test("exportar/importar: mensagens e sessões voltam; turno em andamento não volta", …);
test("importar com pergunta sem resposta acrescenta a mensagem 'interrompida'", …);
test("nova() limpa tudo e é recusada com turno em andamento", …);
test("rotas: /api/studio/acoes sem cabeçalho leva 403; servidor aberto leva 403 em /api/studio/chat", …);
test("rotas: o SSE entrega os eventos do turno e para de entregar ao fechar", …);
```

- [ ] **Passo 2: rodar e ver falhar** — `node --test "server/conversa.test.js"`.
- [ ] **Passo 3: implementar `server/conversa.js`** seguindo as regras acima (um módulo, sem classes além de `ErroConversa`).
- [ ] **Passo 4: implementar as rotas e `soSemRede`; acrescentar `conversa` a `guardados`.**
- [ ] **Passo 5: rodar** — `npm test` · tudo passa.
- [ ] **Passo 6: commit**

```bash
git add server/conversa.js server/conversa.test.js server/api.js server/rede.js
git commit -m "feat(conversa): turnos com desfazer, aprovações e eventos ao vivo"
```

---

### Tarefa 5: Ponte MCP (a porta por onde a CLI chama as ações)

**Arquivos:**
- Criar: `server/mcpEstudio.js`, `server/mcpEstudio.test.js`
- Mudar: `package.json` + `package-lock.json` (dependência), `LICENCAS.md`

**Interfaces:**
- Consome: `GET /api/studio/acoes` e `POST /api/studio/acoes/:nome` com o cabeçalho `X-Estudio-Turno` (Tarefa 4).
- Produz: o programa `node server/mcpEstudio.js <url> <senha>` (ex.: `http://127.0.0.1:3000` e a senha do
  turno). Fala MCP em stdio com o nome de servidor `estudio`. As CLIs verão as ações como
  `mcp__estudio__<nome>` (Claude) e `estudio.<nome>` (Codex).

- [ ] **Passo 1: instalar o pacote e registrar a licença**

```bash
npm install @modelcontextprotocol/sdk@^1.32.2
```

Em `LICENCAS.md`, acrescentar uma seção `## Pacotes do servidor (Node)` com a tabela de mesmo formato das
outras e a linha: `@modelcontextprotocol/sdk` · `npm / github.com/modelcontextprotocol/typescript-sdk` · `MIT` · `—`.
A partir daqui o `package-lock.json` entra nos commits (o `bun.lock` fica como está).

- [ ] **Passo 2: teste que falha** em `server/mcpEstudio.test.js`

O teste sobe um `http.createServer` de mentira numa porta livre que responde às duas rotas e guarda os
cabeçalhos recebidos; abre a ponte com o **cliente** do próprio pacote
(`Client` de `@modelcontextprotocol/sdk/client/index.js` e `StdioClientTransport` de `…/client/stdio.js`,
com `command: process.execPath`, `args: [caminhoDaPonte, url, "senha-de-teste"]`).

```js
test("a ponte lista as ações do estúdio como ferramentas", async () => {
  const { tools } = await cliente.listTools();
  assert.deepEqual(tools.map(t => t.name), ["ver_estado"]);
  assert.deepEqual(tools[0].inputSchema, { type: "object", properties: {}, additionalProperties: false });
  assert.equal(cabecalhos.at(-1)["x-estudio-turno"], "senha-de-teste");
});
test("chamar uma ferramenta repassa os argumentos e devolve o resultado em texto", async () => {
  const r = await cliente.callTool({ name: "ver_estado", arguments: { a: 1 } });
  assert.deepEqual(JSON.parse(r.content[0].text), { ok: true, dados: { eco: { a: 1 } }, proximo_passo: "x" });
  assert.notEqual(r.isError, true);
});
test("resultado ok:false volta marcado como erro, com o texto inteiro", …);
test("estúdio fora do ar vira erro legível, sem derrubar a ponte", …);
// derruba o servidor de mentira → callTool devolve isError com "O estúdio não respondeu. Diga ao dono que a ação não foi feita."
test("senha recusada (403) vira erro legível", …);
```

- [ ] **Passo 3: rodar e ver falhar** — `node --test "server/mcpEstudio.test.js"`.

- [ ] **Passo 4: implementar `server/mcpEstudio.js`**

Use a classe de baixo nível do pacote **versão 1**: `Server` de `@modelcontextprotocol/sdk/server/index.js`,
`StdioServerTransport` de `@modelcontextprotocol/sdk/server/stdio.js`, e os esquemas `ListToolsRequestSchema`
e `CallToolRequestSchema` de `@modelcontextprotocol/sdk/types.js`, com `capabilities: { tools: {} }`. Os
esquemas de entrada já vêm prontos do estúdio (JSON Schema), por isso não use a classe de alto nível, que pede
Zod. Antes de escrever, confira a assinatura na documentação atual do pacote (Context7:
`/modelcontextprotocol/typescript-sdk`). **Nada** pode ir para a saída padrão além do protocolo; avisos vão
para `stderr`. A ponte termina quando a entrada padrão fecha.

- [ ] **Passo 5: rodar** — `npm test` · tudo passa.
- [ ] **Passo 6: commit**

```bash
git add server/mcpEstudio.js server/mcpEstudio.test.js package.json package-lock.json LICENCAS.md
git commit -m "feat(ia): ponte MCP para as CLIs chamarem as ações do estúdio"
```

---

### Tarefa 6: Comandos das CLIs, estado do login e sondagem com amostra real

> **Parada obrigatória:** o Passo 5 faz quatro perguntas curtas às IAs do dono (duas ao Claude Code, duas ao
> Codex) e gasta um pouco da cota dele. Peça o "sim" antes. Sem o "sim", pare aqui.

**Arquivos:**
- Criar: `server/ia/claude.js`, `server/ia/codex.js`, `server/ia/comandos.test.js`, `server/ia/sondar.js`,
  `server/ia/instrucoes.md`, `server/ia/fixtures/` (amostras gravadas pela sondagem)

**Interfaces:**
- Produz:
  - `argsClaude({ modelo, esforco, sessaoId, arquivoInstrucoes, ponte: { script, url, token } }) → string[]`
  - `argsCodex({ modelo, esforco, sessaoId, ponte: { script, url, token } }) → string[]`
  - `estadoClaude(executar?) → Promise<EstadoIa>`, `estadoCodex(executar?) → Promise<EstadoIa>`
    - `executar(cmd: string, args: string[]) → Promise<{ codigo: number | null, saida: string }>` (padrão:
      `execFile` com limite de 15 s e `windowsHide: true`; programa não encontrado → `{ codigo: null, saida: "" }`)
    - `EstadoIa = { id: "claude" | "codex", nome: string, instalada: boolean, versao: string | null, logada: boolean, metodo: "assinatura" | "chave" | null, plano: string | null }`
  - `ambienteDaCli(acesso: "conta" | "chave", env = process.env) → object`

**Fatos já conferidos neste PC em 14/12/2026 (não precisa redescobrir):**
- `claude` e `codex` são `.exe` (`C:\Users\…\.local\bin\claude.exe` e `…\OpenAI\Codex\bin\codex.exe`): dá para
  abrir com `spawn` sem `shell`.
- `claude auth status --json` devolve, entre outros, `loggedIn` (booleano), `authMethod` (`"claude.ai"` quando
  é assinatura), `subscriptionType` (ex.: `"max"`) — e também e-mail e organização, que **não** saem do módulo.
- `codex login status` imprime `Logged in using ChatGPT` (código 0) quando é assinatura.
- `claude --version` → `2.1.346 (Claude Code)`; `codex --version` → `codex-cli 0.177.3`.
- A Codex aceita o servidor MCP por opção: `codex mcp list -c 'mcp_servers.estudio.command="node"' -c 'mcp_servers.estudio.args=["x.js","http://127.0.0.1:3000","tok"]'` lista `estudio`.
- `codex exec resume` **não** aceita `-s`, `-C` nem `--color`; por isso o plano usa só opções que valem nos dois.

**Comandos fixados:**

```js
// argsClaude — a pergunta vai SEMPRE pela entrada padrão (várias opções aceitam lista e engoliriam um texto solto)
["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
 "--setting-sources", "", "--strict-mcp-config",
 "--mcp-config", JSON.stringify({ mcpServers: { estudio: { command: process.execPath, args: [script, url, token] } } }),
 "--tools", "", "--allowedTools", "mcp__estudio", "--permission-prompts", "none", "--disable-slash-commands",
 "--append-system-prompt-file", arquivoInstrucoes,
 ...(modelo ? ["--model", modelo] : []), ...(esforco ? ["--effort", esforco] : []),
 ...(sessaoId ? ["--resume", sessaoId] : [])]

// argsCodex — "-" no fim = pergunta pela entrada padrão; a pasta de trabalho vem do spawn (cwd), não de -C
["exec", ...(sessaoId ? ["resume", sessaoId] : []),
 "--json", "--skip-git-repo-check", "--ignore-user-config",
 "-c", 'sandbox_mode="read-only"',
 "-c", `mcp_servers.estudio.command=${JSON.stringify(process.execPath)}`,
 "-c", `mcp_servers.estudio.args=${JSON.stringify([script, url, token])}`,
 ...(modelo ? ["-m", modelo] : []), ...(esforco ? ["-c", `model_reasoning_effort="${esforco}"`] : []),
 "-"]
```

Por que cada escolha: `--setting-sources ""` + `--strict-mcp-config` + `--ignore-user-config` deixam de fora
os plugins, regras e servidores MCP pessoais do dono; `--tools ""` e `sandbox_mode="read-only"` tiram o
terminal e a escrita de arquivos (a IA só mexe no estúdio); as instruções do estúdio são **acrescentadas** às
de fábrica (`--append-system-prompt-file` no Claude; arquivo `AGENTS.md` na pasta de trabalho para a Codex).

`ambienteDaCli("conta")` devolve uma cópia do ambiente **sem** `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`,
`OPENAI_API_KEY` e `CODEX_API_KEY` (para a CLI usar o login da assinatura e não cobrar uma chave em silêncio);
`ambienteDaCli("chave")` devolve a cópia inteira.

`estadoClaude`: `instalada` = `claude --version` respondeu; `versao` = primeiro `\d+\.\d+\.\d+` da saída;
`logada` = `loggedIn === true`; `metodo` = `"assinatura"` se `authMethod === "claude.ai"`, senão `"chave"`
quando logada; `plano` = `subscriptionType` ou `null`. `estadoCodex`: `logada` = código 0 e saída com
`Logged in`; `metodo` = `"assinatura"` se a saída tem `ChatGPT`, `"chave"` se tem `API key`; `plano` = `null`.
JSON inválido ou programa ausente nunca lança: vira `logada: false`.

**`server/ia/instrucoes.md` (texto exato do padrão):**

```
Você é a IA do AdStudio Local, o estúdio de anúncios em vídeo vertical (9:16 e 4:5) de quem usa este computador. Fale em português do Brasil, simples e direto. A pessoa é criadora de conteúdo, não programadora.

Você trabalha SÓ pelas ferramentas do servidor "estudio". Você não tem terminal nem acesso a arquivos.

Regras:
1. Antes de mudar algo, veja o que existe: ver_estado e, se precisar, ver_variacao e listar_opcoes.
2. Toda resposta de ferramenta traz "proximo_passo" (e às vezes "armadilhas"). Siga antes de responder.
3. Só diga que fez algo depois de ver "ok": true na resposta da ferramenta. Se veio "ok": false, conserte ou diga o que faltou.
4. Resposta com "pendente": true significa que o dono precisa aprovar na tela. Diga que está esperando. Nunca diga que já foi feito.
5. Roteiros: escreva textos curtos, falados, sem caixa alta gritada, sem promessa absoluta ("garantido", "100%") e sem falar de característica pessoal de quem assiste. Em anúncio pago não use "link na bio". Cada roteiro de um conjunto tem um ângulo diferente.
6. Depois de criar ou editar, leia os bloqueios que voltaram e conserte com corrigir_variacao ou editar_variacao.
7. O render e a geração de clipes deste estúdio ainda são simulação. Não prometa arquivo de vídeo.
8. Não invente número, preço, depoimento nem licença. O que você não sabe, pergunte.
9. Responda curto: o que você fez, os códigos (AD-06…) e o que falta decidir.
```

- [ ] **Passo 1: testes que falham** em `server/ia/comandos.test.js`

```js
test("argsClaude monta exatamente o comando fixado (sem sessão)", () => {
  assert.deepEqual(argsClaude({ modelo: "", esforco: "", sessaoId: null, arquivoInstrucoes: "I.md", ponte: { script: "P.js", url: "http://127.0.0.1:3000", token: "T" } }), [ …a lista acima, sem os três trechos opcionais… ]);
});
test("argsClaude acrescenta --model, --effort e --resume quando vêm", …);
test("argsCodex monta exatamente o comando fixado e termina com '-'", …);
test("argsCodex com sessão começa com exec resume <id>", …);
test("argsCodex escapa caminho do Windows de forma que o TOML aceite", () => {
  const a = argsCodex({ ponte: { script: "C:\\x\\mcpEstudio.js", url: "u", token: "t" } });
  assert.ok(a.includes('mcp_servers.estudio.args=["C:\\\\x\\\\mcpEstudio.js","u","t"]'));
});
test("ambienteDaCli('conta') tira as quatro variáveis de chave e mantém o resto", …);
test("ambienteDaCli('chave') mantém tudo", …);
test("estadoClaude: assinatura logada", async () => {
  const fake = async (_c, a) => a[0] === "--version" ? { codigo: 0, saida: "2.1.346 (Claude Code)" }
    : { codigo: 0, saida: JSON.stringify({ loggedIn: true, authMethod: "claude.ai", subscriptionType: "max", email: "x@y.z", orgName: "Org" }) };
  const e = await estadoClaude(fake);
  assert.deepEqual(e, { id: "claude", nome: "Claude Code", instalada: true, versao: "2.1.346", logada: true, metodo: "assinatura", plano: "max" });
});
test("estadoClaude nunca devolve e-mail nem organização", …);          // JSON.stringify(e) não contém "x@y.z" nem "Org"
test("estadoClaude: não instalada, não logada e saída que não é JSON", …);
test("estadoCodex: assinatura, chave, não logada e não instalada", …);
```

- [ ] **Passo 2: rodar e ver falhar** — `node --test "server/ia/comandos.test.js"`.
- [ ] **Passo 3: implementar `server/ia/claude.js` e `server/ia/codex.js`** (só as funções desta tarefa) e criar `server/ia/instrucoes.md`.
- [ ] **Passo 4: rodar** — `npm test` · tudo passa.

- [ ] **Passo 5 (com o "sim" do dono): escrever e rodar a sondagem**

`node server/ia/sondar.js <claude|codex>` faz, no mesmo processo:
1. sobe o roteador da API numa porta livre, com uma pasta de dados temporária;
2. cria a pasta de trabalho da IA dentro dela (com `AGENTS.md` = conteúdo de `instrucoes.md`);
3. abre um turno com `rodarIa` próprio, que faz `spawn` da CLI com `argsClaude`/`argsCodex`,
   `cwd` = pasta de trabalho, `env` = `ambienteDaCli("conta")`, `windowsHide: true`, escreve a pergunta na
   entrada padrão e fecha a entrada;
4. grava **cada linha** da saída padrão, sem interpretar, em `server/ia/fixtures/<ia>-turno.jsonl`, e mostra o `stderr` no terminal;
5. primeira pergunta: `Chame a ferramenta ver_estado e depois responda só: pronto.`
6. segunda execução retomando a sessão da primeira, pergunta `Responda só: ok.`, gravada em `<ia>-retomada.jsonl`;
7. antes de gravar, troca o caminho da pasta do usuário e o da pasta temporária por `<pasta>`.

Rode para as duas IAs. Depois **abra os quatro arquivos e confira**:

| Conferir | Se não for assim |
|---|---|
| Claude: o evento inicial lista só ferramentas `mcp__estudio__…` e o servidor `estudio` conectado | `--tools ""` ou a ponte falhou: pare e relate |
| Claude: nenhum plugin, skill ou comando pessoal do dono aparece no evento inicial | acrescente `--safe-mode` **somente se** a ponte continuar conectada com ele; senão relate |
| Claude: `--append-system-prompt-file` foi aceito | troque por `--append-system-prompt` com o texto do arquivo e ajuste o teste |
| Codex: há uma chamada da ferramenta `ver_estado` concluída, sem pedido de aprovação pendurado | acrescente `-c`, `'approval_policy="never"'`; se ainda travar, **pare e pergunte ao dono** (não use `--trust` nem opção `--dangerously-…` por conta própria) |
| Codex: a retomada (`exec resume <id>`) aceitou as opções | ajuste `argsCodex` e o teste ao que a CLI aceitar |
| Nas duas: existe um id de sessão e o texto final (`pronto` / `ok`) | anote em qual evento e campo aparecem |
| Nenhum e-mail, nome de pessoa, id de conta ou caminho pessoal sobrou nos arquivos | apague o trecho à mão antes do commit (o repositório é público) |

Anote o que encontrou (nomes de evento e de campo para: id de sessão, pedaço de texto, fim, erro) em
`server/ia/fixtures/LEIA.md`. Esses quatro arquivos são a verdade para a Tarefa 7.

- [ ] **Passo 6: commit**

```bash
git add server/ia/
git commit -m "feat(ia): comandos das CLIs, estado do login e amostras reais da saída"
```

---

### Tarefa 7: Tradução da saída, execução e queda entre IAs

**Arquivos:**
- Criar: `server/ia/rodar.js`, `server/ia/index.js`, `server/ia/rodar.test.js`, `server/ia/cli-de-mentira.js` (auxiliar de teste)
- Mudar: `server/ia/claude.js`, `server/ia/codex.js` (+ tradução), `server/api.js` (liga a IA de verdade e as rotas `/ads/ias*`), `server.js` (`urlEstudio`)

**Interfaces:**
- Consome: `argsClaude`, `argsCodex`, `estadoClaude`, `estadoCodex`, `ambienteDaCli` (Tarefa 6); contrato `rodarIa` (Tarefa 4); `guardados` (Tarefa 2).
- Produz:
  - `traduzirClaude(objeto) → Evento | null`, `traduzirCodex(objeto) → Evento | null`
    - `Evento = { tipo: "sessao", id } | { tipo: "texto", delta } | { tipo: "fim", texto? } | { tipo: "erro", mensagem }`
  - `classificarErro(mensagem: string) → "login" | "cota" | "outro"`
  - `class ErroIa extends Error { motivo: "login" | "cota" | "ausente" | "outro" }`
  - `rodarCli({ cmd, args, cwd, env, entrada, traduzir, aoEvento, sinal }) → Promise<{ sessaoId: string | null, texto: string }>`
  - `criarIa({ pastaDados, urlEstudio, adaptadores? }) → { estado(forcar?: boolean), config(), salvarConfig(parcial), rodar /* = rodarIa */, exportar(), importar(dump) }`
    - `config() → { ordem: ("claude" | "codex")[], claude: { modelo, esforco, acesso }, codex: { modelo, esforco }, instrucoes: string }`
    - padrão: `ordem: ["claude", "codex"]`, modelos e esforços vazios (= padrão da CLI), `acesso: "conta"`, `instrucoes` = conteúdo de `server/ia/instrucoes.md`

**Tradução esperada** (confirme com as amostras da Tarefa 6; **a amostra manda** se divergir):
- Claude: `type: "system"` + `subtype: "init"` → `sessao` com `session_id`; `type: "stream_event"` cujo
  `event.type` é `content_block_delta` e `event.delta.type` é `text_delta` → `texto` com `event.delta.text`;
  `type: "result"` → `erro` (com o texto de `result`) se `is_error`, senão `fim` com `result`.
- Codex: `thread.started` → `sessao` com `thread_id`; `item.completed` cujo `item.type` é `agent_message` →
  `texto` com `item.text`; `turn.completed` → `fim`; `turn.failed` e `error` → `erro`.

**Regras:**
- `rodarCli`: `spawn` sem `shell`, `windowsHide: true`; escreve `entrada` e fecha a entrada padrão; junta os
  pedaços da saída e corta por linha (uma linha pode chegar em dois pedaços); linha que não é JSON é ignorada;
  o texto final é o de `fim.texto` ou, na falta, a soma dos `texto`. Programa não encontrado → `ErroIa`
  `"ausente"`. Saiu com código diferente de 0 sem evento de `fim` → `ErroIa` com as últimas linhas do
  `stderr` e `classificarErro`. `sinal` abortado → mata o processo (`child.kill()`) e rejeita com `ErroIa` `"outro"` `"cancelado"`.
- `classificarErro` (heurística simples, marque com um comentário `ponytail:` dizendo que é por texto e que
  vale trocar por código de erro quando as CLIs oferecerem): contém `login`, `logged`, `authenticat`,
  `unauthorized` ou `401` → `"login"`; contém `usage limit`, `rate limit`, `quota` ou `429` → `"cota"`; resto `"outro"`.
- `criarIa.rodar` (o `rodarIa` da conversa): percorre `ordem`. Pula, com `aviso`, a IA que não está instalada
  ou não está logada. Pergunta final = `contexto` + (sem sessão guardada para **esta** IA ? `historico` : nada)
  + `mensagem`. Se falhar com motivo `login`, `cota` ou `ausente` **e** `houveAcao()` for falso, emite
  `aviso` (`"<Nome> ficou sem cota; continuei com <Outro>."` / `"… não está logado; …"`) e tenta a próxima.
  Em qualquer outro caso, ou acabando a lista, rejeita com o último erro (lista vazia de candidatas → `"ausente"`).
- Pasta de trabalho das CLIs: `<pastaDados>/ia/`. `criarIa` grava ali `instrucoes.md` e `AGENTS.md` com as
  instruções atuais na criação e em todo `salvarConfig` que mude `instrucoes`.
- `estado()` guarda a resposta por 30 s; `estado(true)` consulta de novo.
- `salvarConfig` valida: `ordem` é uma permutação de `["claude", "codex"]`; `esforco` ∈ `""`, `low`,
  `medium`, `high`, `xhigh`, `max` no Claude e `""`, `low`, `medium`, `high` na Codex; `modelo` texto de até
  80 caracteres só com letras, números, `.`, `-`, `_`, `:` e `/`; `acesso` ∈ `conta`, `chave` e `chave` só é
  aceito se `process.env.ANTHROPIC_API_KEY` existir; `instrucoes` até 8000 caracteres.

**Rotas** (atrás de `soSemRede`):

| Rota no servidor | Faz |
|---|---|
| `GET /ads/ias` (`?conferir=1` força) | `{ ias: EstadoIa[], config, chaveNoServidor: { claude: boolean } }` |
| `POST /ads/ias/config` | `salvarConfig(corpo)` → `{ ok: true, config }` ou 400 `{ erro }` |
| `POST /ads/ias/:id/entrar` | No Windows abre uma janela de terminal com o login oficial (`claude auth login` ou `codex login`): `spawn("cmd.exe", ["/c", "start", "", "cmd", "/k", comando], { detached: true, stdio: "ignore" }).unref()` → `{ ok: true, comando }`. Fora do Windows: 501 `{ erro: "Abra um terminal e rode: <comando>" }`. `id` desconhecido: 404. |

- [ ] **Passo 1: testes que falham** em `server/ia/rodar.test.js`

`server/ia/cli-de-mentira.js <modo>` é um programa de teste que imprime linhas conforme o modo: `amostra <arquivo>`
(despeja um arquivo de `fixtures/`), `partida` (uma linha JSON em dois `write` separados por 50 ms, mais uma
linha de lixo), `travada` (nunca termina), `falha-cota` (escreve `usage limit reached` no `stderr` e sai com código 1).

```js
test("traduzirClaude lê a amostra real: sessão, texto e fim", () => {
  const evs = linhas("claude-turno.jsonl").map(traduzirClaude).filter(Boolean);
  assert.equal(evs[0].tipo, "sessao"); assert.ok(evs[0].id);
  assert.match(evs.filter(e => e.tipo === "texto").map(e => e.delta).join(""), /pronto/i);
  assert.equal(evs.at(-1).tipo, "fim");
});
test("traduzirCodex lê a amostra real: sessão, texto e fim", …);
test("as amostras de retomada também terminam em fim com 'ok'", …);
test("tradutores devolvem null para o que não conhecem", …);           // {}, {type:"novidade"}, null
test("classificarErro separa login, cota e o resto", …);
test("rodarCli junta linha partida em dois pedaços e ignora lixo", …);  // modo partida
test("rodarCli devolve sessaoId e texto da amostra", …);                // modo amostra
test("rodarCli: programa que não existe vira ErroIa 'ausente'", …);
test("rodarCli: saída com erro de cota vira ErroIa 'cota'", …);
test("rodarCli: abortar mata o processo em menos de 2 s", async () => {  // modo travada
  const ac = new AbortController(); const t0 = Date.now();
  const p = rodarCli({ …, sinal: ac.signal }); setTimeout(() => ac.abort(), 100);
  await assert.rejects(p, e => e instanceof ErroIa);
  assert.ok(Date.now() - t0 < 2000);
});
test("criarIa.rodar usa a primeira IA da ordem e guarda a sessão dela", …);       // adaptadores de mentira
test("criarIa.rodar cai para a segunda quando a primeira está sem cota, e avisa", …);
test("criarIa.rodar NÃO troca de IA se já houve ação no turno", …);
test("criarIa.rodar pula IA não logada e avisa", …);
test("criarIa.rodar: nenhuma IA disponível vira ErroIa 'ausente'", …);
test("o histórico só vai na pergunta quando a IA escolhida não tem sessão", …);
test("salvarConfig valida ordem, esforço, modelo, acesso e tamanho das instruções", …);
test("salvarConfig com instruções novas regrava instrucoes.md e AGENTS.md", …);
test("rotas: GET /api/studio/ias não vaza e-mail; POST config inválida leva 400", …);
```

`adaptadores` é o ponto de troca para os testes:
`{ claude: { estado, args, traduzir, cmd }, codex: { … } }`; o padrão usa os módulos reais.

- [ ] **Passo 2: rodar e ver falhar** — `node --test "server/ia/rodar.test.js"`.
- [ ] **Passo 3: implementar a tradução, `rodar.js` e `index.js`.**
- [ ] **Passo 4: ligar em `server/api.js`** — criar `ia = criarIa({ pastaDados, urlEstudio })`, passar `rodarIa: ia.rodar` à conversa, acrescentar `ias: ia` a `guardados`, criar as três rotas. Em `server.js`, `urlEstudio: \`http://127.0.0.1:${opcoes.porta}\``. Sem `pastaDados` (testes antigos), use uma pasta temporária do sistema.
- [ ] **Passo 5: rodar** — `npm test` · tudo passa.
- [ ] **Passo 6: commit**

```bash
git add server/ia/ server/api.js server.js
git commit -m "feat(ia): Claude Code e Codex como cérebro, com queda automática entre os dois"
```

---

### Tarefa 8: Tela "IAs deste PC" (no lugar das conexões de mentira)

**Arquivos:**
- Reescrever: `interface/src/telas/estudio/ConexoesIA.jsx`
- Mudar: `interface/src/telas/estudio/studioApi.js:84-94`, `StudioTopBar.jsx:42-48`, `server/adsStore.js:199-228,260,412`, `server/api.js:196-226`, `interface/src/estilo/studio-theme.css`

**Interfaces:**
- Consome: as rotas `/api/studio/ias*` (Tarefa 7).
- Produz em `studioApi.js`: `lerIas(conferir = false)`, `salvarConfigIas(parcial)`, `entrarNaIa(id)`.

**O que a tela mostra** (título `IAs deste PC`, subtítulo `O estúdio usa o Claude Code e a Codex instalados aqui, com a conta em que você já entrou neles. O estúdio não guarda a sua senha nem o seu login.`):

```
┌ Claude Code ───────────────────────────────┐  ┌ Codex ─────────────────────────────────────┐
│ ● Instalado · 2.1.346                      │  │ ● Instalado · 0.177.3                      │
│ ● Entrou com assinatura (max)              │  │ ○ Não entrou                [Entrar]       │
│ Modelo  [ padrão da CLI      ▾]            │  │ Modelo  [ padrão da CLI       ]            │
│ Esforço [ padrão ▾]                        │  │ Esforço [ padrão ▾]                        │
│ (•) Usar primeiro                          │  │ ( ) Usar primeiro                          │
└────────────────────────────────────────────┘  └────────────────────────────────────────────┘
[Conferir de novo]
Instruções da IA do estúdio  (valem a partir da próxima conversa nova)
[ caixa de texto ]                                         [Salvar instruções] [Voltar ao padrão]
```

- Estados de cada cartão: `Não encontrado neste PC` (com o texto `Instale o programa oficial e clique em Conferir de novo.`), `Não entrou` + botão `Entrar`, `Entrou com assinatura (<plano>)`, `Entrou com chave de API`.
- Depois de clicar em `Entrar`: mensagem `Abri uma janela com o login oficial. Quando terminar lá, clique em Conferir de novo.`
- Modelo: campo de texto com sugestões (`datalist`) `fable`, `opus`, `sonnet`, `haiku` no Claude; na Codex, só o campo livre. Vazio = padrão da CLI.
- No Claude, quando `chaveNoServidor.claude` é verdadeiro, aparece a escolha `Usar: (•) a conta em que entrei  ( ) a chave de API do servidor (cobra por uso)`. Não existe campo para digitar chave.
- Carregando, erro de rede e servidor aberto (403) têm cada um a sua mensagem visível; nenhum erro é engolido.

- [ ] **Passo 1:** em `studioApi.js`, apagar `toggleOauthConnection`, `testConnectionLatency` e `setRoutingRole`; criar as três funções novas.
- [ ] **Passo 2:** reescrever `ConexoesIA.jsx` conforme o esboço, com as classes `.st-*` que já existem (`st-page`, `st-header`, `st-panel-box`, `st-btn`, `st-status-pass`, `st-status-warn`); o que faltar entra em `studio-theme.css` como `.st-ia-*`.
- [ ] **Passo 3:** em `StudioTopBar.jsx`, o item `conexoes` passa a `label: "IAs deste PC"`, `desc: "Claude Code e Codex com a sua conta"`.
- [ ] **Passo 4:** no servidor, apagar `connections` do `adsStore` (definição, `getState` e retorno) e as rotas `/ads/connections/oauth`, `/test` e `/routing`. Confirmar com `grep -rn "connections\|9Router\|nineRouter" server interface/src/telas/estudio interface/src/App.jsx` que não sobrou nada (o texto "9Router" não pode mais aparecer na interface ativa).
- [ ] **Passo 5: conferir** — `npm test` e `npm run build` passam. Com o servidor no ar, abra `#/ads/conexoes`: os dois cartões mostram o estado real deste PC; trocar "Usar primeiro" e recarregar a página mantém a escolha; `Conferir de novo` atualiza.
- [ ] **Passo 6: commit**

```bash
git add interface/src/telas/estudio/ConexoesIA.jsx interface/src/telas/estudio/studioApi.js interface/src/telas/estudio/StudioTopBar.jsx interface/src/estilo/studio-theme.css server/adsStore.js server/api.js
git commit -m "feat(interface): tela 'IAs deste PC' com o estado real das CLIs"
```

---

### Tarefa 9: Painel da conversa com o mostrador ao vivo

**Arquivos:**
- Criar: `interface/src/studio/conversaEstado.js`, `server/conversaEstado.test.js`, `interface/src/telas/estudio/PainelConversa.jsx`
- Mudar: `interface/src/App.jsx:66-83`, `interface/src/telas/estudio/StudioTopBar.jsx`, `studioApi.js`, `interface/src/estilo/studio-theme.css:40-47,157-163`

**Interfaces:**
- Consome: rotas `/api/studio/chat*` e os eventos da Tarefa 4.
- Produz:
  - `estadoInicial() → { mensagens: [], turno: null, rascunho: null, pedidos: [], podeDesfazer: false }`
  - `aplicarEvento(estado, evento) → estado` (função pura; devolve objeto novo)
    - `rascunho` é a resposta que está sendo escrita: `{ turnoId, texto, atividades: [] }`
  - em `studioApi.js`: `lerConversa()`, `enviarMensagem(texto, tela)`, `pararConversa()`, `desfazerResposta()`, `novaConversa()`, `responderPedido(id, aprovar)`
  - `<PainelConversa caminho ir aoMudar aberto aoFechar />`

**Comportamento:**
- O painel fica à direita de todas as telas, com 380 px. `.studio-shell` continua em coluna; a área abaixo da
  barra vira uma linha com `.studio-main` e o painel. Abaixo de 1100 px de largura o painel fica por cima da
  tela (posição fixa, altura inteira abaixo da barra). Um botão `IA` na barra abre e fecha; o estado fica em
  `localStorage` na chave `estudio.conversa.aberta` (padrão: aberto).
- Ao montar: `lerConversa()` e abrir `new EventSource("/api/studio/chat/eventos")`; ao desmontar, fechar. Se a
  conexão cair e voltar, chamar `lerConversa()` de novo.
- `mudou` → `aoMudar()`: o `App` aumenta um contador e usa `key={caminho + ":" + contador}` no `<Guarda>`,
  o que recarrega a tela aberta. Deixe um comentário `// ponytail: recarrega a tela inteira; trocar por estado compartilhado se piscar incomodar`.
- `navegar` → `ir(caminho)`.
- O topo do painel mostra qual IA vai responder e como ela entrou, por exemplo `Claude Code · assinatura`
  (vem de `lerIas()`: a primeira da ordem que está instalada e logada); sem nenhuma disponível, mostra
  `Nenhuma IA pronta` com o link `Abrir IAs deste PC`.
- Enviar manda `tela` = o caminho atual. `Enter` envia, `Shift+Enter` quebra linha. Durante um turno o botão
  vira `Parar`.
- Cada atividade é uma linha dentro da resposta: girando enquanto roda, `✓` quando deu certo, `✕` com o erro
  quando falhou. Pedido pendente é um cartão com `Aprovar` e `Recusar`.
- `Desfazer esta resposta` aparece só na última resposta e só quando `podeDesfazer`.
- Mensagem da IA com `erro` aparece em destaque de bloqueio (`--st-block`); se o erro fala de login, traz o
  link `Abrir IAs deste PC` (`#/ads/conexoes`).
- Conversa vazia mostra: `Peça em português o que você quer. Exemplo: "escreve 5 roteiros para o grupo de ofertas de capacete".`
- Acessibilidade: a lista de mensagens tem `role="log"` e `aria-live="polite"`; a caixa de texto tem rótulo;
  os botões têm nome; foco visível; nenhuma animação além de transição de opacidade (respeita `prefers-reduced-motion`).
- Toda falha de rede vira texto visível no painel.

- [ ] **Passo 1: testes que falham** em `server/conversaEstado.test.js`

```js
import { aplicarEvento, estadoInicial } from "../interface/src/studio/conversaEstado.js";
const rodar = evs => evs.reduce(aplicarEvento, estadoInicial());

test("turno/inicio abre o rascunho", …);
test("texto acumula no rascunho do turno certo", …);                       // dois deltas → "Pron" + "to." = "Pronto."
test("atividade inicio entra girando e fim marca ok ou erro na mesma linha", …);
test("mensagem fecha o rascunho e entra na lista", …);
test("turno/fim limpa o turno mesmo sem mensagem", …);
test("pedido novo entra; pedido respondido troca de estado no lugar", …);
test("evento desconhecido não muda nada e não quebra", …);
test("aplicarEvento não altera o estado recebido", …);                     // Object.freeze profundo no estado de entrada
```

- [ ] **Passo 2: rodar e ver falhar** — `node --test "server/conversaEstado.test.js"`.
- [ ] **Passo 3: implementar `conversaEstado.js`.**
- [ ] **Passo 4: implementar as funções em `studioApi.js`, o `PainelConversa.jsx`, o botão na barra e o CSS `.st-conv-*`** (use as variáveis do tema; âmbar só no botão `Enviar`).
- [ ] **Passo 5: ligar no `App.jsx`** (contador de mudanças, painel ao lado do `main`).
- [ ] **Passo 6: conferir** — `npm test` e `npm run build` passam. Com o servidor no ar e **sem gastar cota**: abra o estúdio, veja o painel vazio com o texto de exemplo; abra e feche pelo botão `IA` e recarregue (o estado se mantém); estreite a janela para menos de 1100 px (o painel fica por cima, sem quebrar a tela). Confirme no código que nenhum arquivo novo da interface contém `adstudio`, `/api/ads/` nem classe `.ad-`:
`grep -rnE "adstudio|/api/ads/|\.ad-|className=\"ad-" interface/src/telas/estudio/PainelConversa.jsx interface/src/studio/conversaEstado.js` · Esperado: nada.
- [ ] **Passo 7: commit**

```bash
git add interface/src/studio/conversaEstado.js server/conversaEstado.test.js interface/src/telas/estudio/PainelConversa.jsx interface/src/telas/estudio/studioApi.js interface/src/telas/estudio/StudioTopBar.jsx interface/src/App.jsx interface/src/estilo/studio-theme.css
git commit -m "feat(interface): painel da conversa com as ações da IA ao vivo"
```

---

### Tarefa 10: O editor não perde mais edições (crítico 3)

**Arquivos:**
- Criar: `interface/src/studio/mudancas.js`, `server/mudancas.test.js`
- Mudar: `interface/src/telas/estudio/CampaignEditorPage.jsx:36-60`

**Interfaces:**
- Produz: `juntarMudancas(a: object | null, b: object) → object` — mescla raso, e mescla um nível a mais nas
  chaves `typography`, `layout`, `voice` e `audio`. Não altera `a` nem `b`.

**O defeito de hoje:** cada tecla cancela o temporizador anterior e só o **último** pedaço é enviado; os
anteriores somem. A resposta do servidor sobrescreve a tela mesmo com digitação mais nova, e erro de rede é
engolido.

**Como fica:** as mudanças não enviadas ficam guardadas numa referência (`pendente`), juntadas com
`juntarMudancas`. O temporizador de 220 ms envia o acumulado e esvazia a referência. A resposta só substitui
o estado da tela se não houver nada pendente nem outro envio em andamento. Em erro, as mudanças enviadas
voltam para `pendente` (juntadas **por baixo** das mais novas) e aparece `Não consegui salvar. Tento de novo na próxima edição.` com o botão `Tentar agora`. Ao trocar de variação ou sair da tela, o pendente é enviado na hora.

- [ ] **Passo 1: testes que falham** em `server/mudancas.test.js`

```js
test("junta campos diferentes", () => assert.deepEqual(juntarMudancas({ hookPhrase1: "a" }, { ctaText: "b" }), { hookPhrase1: "a", ctaText: "b" }));
test("o mais novo ganha no mesmo campo", …);
test("grupos são mesclados por dentro", () => assert.deepEqual(
  juntarMudancas({ typography: { fontSize: 54 } }, { typography: { color: "#fff" } }),
  { typography: { fontSize: 54, color: "#fff" } }));
test("aceita null como primeiro valor", …);
test("não altera as entradas", …);
```

- [ ] **Passo 2: rodar e ver falhar** — `node --test "server/mudancas.test.js"`.
- [ ] **Passo 3: implementar `mudancas.js` e trocar o salvamento em `CampaignEditorPage.jsx`.**
- [ ] **Passo 4: conferir de verdade** — `npm test` passa. Com o servidor no ar, no editor: mude o gancho 1 e, em menos de 200 ms, o gancho 2; recarregue a página: **os dois** estão salvos. Derrube o servidor, edite um campo: a mensagem de erro aparece; suba de novo e clique `Tentar agora`: salva.
- [ ] **Passo 5: commit**

```bash
git add interface/src/studio/mudancas.js server/mudancas.test.js interface/src/telas/estudio/CampaignEditorPage.jsx
git commit -m "fix(editor): edições rápidas não se perdem e erro de salvar aparece"
```

---

### Tarefa 11: Simulação com selo de simulação (crítico 4)

**Arquivos:**
- Criar: `interface/src/telas/estudio/SeloSimulado.jsx`
- Mudar: `CampaignEditorPage.jsx:86,167-170`, `CampaignsHome.jsx:187,262`, `HiggsfieldStudio.jsx:83,124-131,258,300-314`, `InspectorPanel.jsx:214`, `server/adsStore.js` (`getState`), `interface/src/estilo/studio-theme.css`

**Interfaces:**
- Produz: `getState().simulado === ["render", "higgsfield", "ocr", "clipes"]` e o componente
  `<SeloSimulado>` (um rótulo pequeno `Simulação`, com `title` = `Demonstração: nada é gerado, baixado nem cobrado de verdade ainda.`).

**Textos trocados** (nada aqui muda comportamento; só para de afirmar o que não aconteceu):

| Onde | Hoje | Passa a ser |
|---|---|---|
| `CampaignEditorPage.jsx:86` | `Exportado: 9:16 + 4:5 + poster.jpg + copy-meta.json` | `Simulação concluída: nenhum arquivo foi gerado.` |
| `CampaignsHome.jsx:187` | `Lote concluído: N criativo(s) exportados em …` | `Simulação concluída: N criativo(s) passariam pelo render. Nenhum arquivo foi gerado.` |
| `HiggsfieldStudio.jsx:83` | `Clipe … gerado via Higgsfield MCP (-N créditos). Tag self_ai_disclosure ativada automaticamente.` | `Simulação: o clipe … foi criado só como exemplo. Nenhum crédito foi gasto e nada foi gerado.` |
| `InspectorPanel.jsx:214` | `RapidOCR mascarou N telefones na gravação.` | `Simulação: a máscara de telefones foi marcada como ligada. Nenhum vídeo foi analisado.` |
| `CampaignsHome.jsx:262` | `Rodar Fila (SSE)` | `Simular a fila` |
| `CampaignEditorPage.jsx:170` | `Exportar 9:16 + 4:5` | `Simular exportação 9:16 + 4:5` |
| `HiggsfieldStudio.jsx:258` | `Gerar clipe via MCP (-N créditos)` | `Simular clipe (nenhum crédito é gasto)` |

O `<SeloSimulado>` entra ao lado de: botão de exportar do editor, botão de rodar a fila em Campanhas, título
da tela Higgsfield, saldo de créditos (`HiggsfieldStudio.jsx:129-131`) e o título do diálogo de gasto
(`HiggsfieldStudio.jsx:300`).

- [ ] **Passo 1:** teste em `server/acoes.test.js`: `ver_estado` não muda, e `getState().simulado` é exatamente a lista acima. Rodar e ver falhar.
- [ ] **Passo 2:** implementar `simulado` no `getState`, o componente e as trocas de texto.
- [ ] **Passo 3: conferir** — `npm test` e `npm run build` passam; `grep -rnE "Exportado:|exportados em|gerado via Higgsfield|RapidOCR mascarou|Rodar Fila" interface/src/telas/estudio` não acha nada.
- [ ] **Passo 4: commit**

```bash
git add interface/src/telas/estudio/ server/adsStore.js server/acoes.test.js interface/src/estilo/studio-theme.css
git commit -m "fix(interface): o que é simulação aparece como simulação"
```

---

### Tarefa 12: Dados pessoais fora do repositório e crédito de volta (crítico 2)

**Arquivos:**
- Apagar: `public/assets/aistudio/` (dois arquivos; nenhum código os usa — conferido com `grep -rln "assets/aistudio"`)
- Mudar: `interface/src/App.jsx:1`, `interface/src/main.jsx:1`, `interface/src/telas/estudio/AjustesStudio.jsx`

- [ ] **Passo 1:** `git rm -r public/assets/aistudio` e confirmar que `npm run build` continua passando.
- [ ] **Passo 2:** repor no topo de `App.jsx` e de `main.jsx` as duas linhas que o commit `8330f77` tirou:

```js
// PANDORA (versão gratuita) - Copyright (C) 2026 Suavi
// SPDX-License-Identifier: LicenseRef-PANDORA-Gratuito
```

- [ ] **Passo 3:** no fim da tela `AjustesStudio.jsx`, um parágrafo discreto (`color: var(--st-subtle)`): `Feito sobre o PANDORA Gratuito, de Suavi (@SidSuavi). Esta é uma versão modificada e não oficial. Licença: LICENSE.md.`
- [ ] **Passo 4: commit**

```bash
git add -A public/assets interface/src/App.jsx interface/src/main.jsx interface/src/telas/estudio/AjustesStudio.jsx
git commit -m "chore: tira arquivos pessoais do repositório e repõe o crédito ao PANDORA"
```

- [ ] **Passo 5: avisar o dono** (não decidir por ele): os dois arquivos continuam no histórico do GitHub
(commit `8330f77`); para sumirem de vez é preciso tornar o repositório privado ou reescrever o histórico. E a
licença pede um vídeo de origem marcando @SidSuavi antes de compartilhar a versão modificada.

---

### Tarefa 13: Prova de ponta a ponta com as IAs de verdade

> **Parada obrigatória:** gasta cota do dono (uns poucos turnos em cada IA). Faça com ele presente e com o "sim".

- [ ] **Passo 1:** `npm test`, `npm run lint` e `npm run build` · tudo passa. Suba `node server.js`.
- [ ] **Passo 2 — Claude primeiro:** em `IAs deste PC`, "Usar primeiro" no Claude Code. Na conversa: `escreve 3 roteiros diferentes para o grupo de ofertas de capacete e abre o editor no primeiro`. Esperado: o texto aparece enquanto é escrito; as linhas `Lendo a campanha`, `Escrevendo 3 roteiros` e `Abrindo o editor` aparecem ao vivo; a tela muda para o editor; existem AD-06 a AD-08 com textos de capacete (não o texto fixo de moto).
- [ ] **Passo 3 — desfazer:** clique `Desfazer esta resposta`. Esperado: as três variações somem e o botão desaparece.
- [ ] **Passo 4 — aprovação:** `exclui o AD-03`. Esperado: a IA diz que está esperando; o cartão aparece; `Recusar` mantém a variação; repetir e `Aprovar` exclui.
- [ ] **Passo 5 — memória da conversa:** `qual foi a última coisa que eu te pedi?` · Esperado: responde certo (sessão retomada).
- [ ] **Passo 6 — Codex:** "Usar primeiro" na Codex, `Nova conversa`, e repita os Passos 2 e 4.
- [ ] **Passo 7 — queda:** com o dono, saia da conta de uma das CLIs pelo comando oficial dela (ou renomeie temporariamente o executável dessa CLI no PATH), deixe-a como primeira e mande uma mensagem. Esperado: o aviso de troca aparece e a outra IA responde. Desfaça a mudança depois.
- [ ] **Passo 8 — parar:** peça algo longo e clique `Parar`. Esperado: fecha em menos de 2 s; no Gerenciador de Tarefas não sobra `claude.exe`/`codex.exe` nem o `node` da ponte daquele turno.
- [ ] **Passo 9 — reinício:** feche o servidor e suba de novo. Esperado: conversa, variações e a escolha de IA continuam lá.
- [ ] **Passo 10 — rede:** de outro aparelho na mesma rede, `http://<ip-do-pc>:3000` não abre. Com `node server.js --host 0.0.0.0`, a tela abre mas a conversa responde que a IA só funciona com o servidor fechado.
- [ ] **Passo 11 — bloqueador de anúncio:** com um bloqueador ligado no navegador, o estúdio e o painel carregam inteiros.
- [ ] **Passo 12:** relatar ao dono o que passou e o que falhou, com a saída real de cada falha. Não dizer que funcionou o que não foi visto funcionando.

---

## Ficou de fora de propósito (anotar, não fazer agora)

- Render de verdade e vídeo modular (projeto 2); buscador de vídeos com Agent Reach, OpenCLI e yt-dlp (projeto 3).
- Itens "importantes" da revisão que não tocam a conversa: `NaN` passando no Gate 4
  (`engine.js:455-456,473-474`), UTM montada por concatenação (`engine.js:644`), falso positivo de caixa alta,
  Auto-Fix reescrevendo chamada válida, `POST /api/config` aceitando qualquer coisa, 15 fontes do Google
  carregadas de fora, CSS roxo antigo em `base-v2.css`, arquivos mortos (`casco/Painel.jsx`,
  `telas/oraculo/nucleo.js`), detector de repetição lento acima de ~500 variações.
- Modo "chave de API" para a Codex por variável de ambiente (hoje ela usa o login que a própria CLI tiver).
