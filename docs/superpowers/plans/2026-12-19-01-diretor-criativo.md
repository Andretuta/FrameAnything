# 01 · Diretor criativo e retomada Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar um pedido em um plano de produção editável que sobrevive a uma interrupção e continua sob controle da pessoa.

**Architecture:** A IA escolhida conduz a criação em um turno da conversa atual. O servidor salva revisões privadas, preserva a campanha e só cria a variação a partir de um recibo de confirmação. A gravação permanece na fila atual.

**Tech Stack:** Node 24, Express 4, Ajv 8, React 19, Vite 8, node:test, Playwright Python e Cinetic.

**Spec:** [Produção por um pedido · decisões e contratos](../specs/2026-12-19-producao-por-prompt-design.md)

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

## Review Focus

1. Cliente tenta ligar recursos, trocar de conversa ou elevar permissão de leitura. Recusar antes de criar a proposta (1, 4 e 5).
2. Pedido impossível ou contraditório. Não alterar duração ou formato em silêncio (2).
3. Interrupção, proposta removida da janela recente ou sessão de outra IA. Restaurar a última revisão confirmada sem agir sozinho (3 e 4).
4. Duplo clique ou disco cheio. Uma única cópia ou nenhuma, com o rascunho ainda acessível (5).
5. Dois formatos pedidos e apenas um selecionado na gravação. Preservar os dois após recarga em qualquer idioma (6 e 7).

---

## Mapa de arquivos e sequência

**Sonnet** implementa. **Fable** revisa a máquina de estados e as falhas. A coordenação integra os pontos compartilhados.

| Caminho | Responsabilidade |
|---|---|
| `server/recursosProducao.js` e `server/api.js` | Chaves internas e fronteira HTTP. |
| `server/direcaoCriativa.js` e `server/producao.js` | Contrato criativo, transições e retomada. |
| `server/acoes.js`, `server/conversa.js` e `server/revisaoVideo.js` | Permissões, escopo da proposta e operação atômica. |
| `server/ia/index.js` e os dois arquivos de instruções | Migração do texto padrão preservando personalizações. |
| `interface/src/telas/estudio/ProducaoChat.jsx` e arquivos de conversa | Um cartão e uma única sessão. |
| `scripts/qa-producao.mjs` e `server/montagemChat.test.js` | Testes com IA falsa e instalação limpa. |

1–6 entregam uma prévia com o repertório já existente. A tarefa 7 exige [03](../plans/2026-12-19-03-programador-visual.md) e [02](../plans/2026-12-19-02-skills-aplicaveis.md).

### Task 1: Centralizar as três chaves e registrar o comportamento de hoje

**Files:**

- Criar `server/recursosProducao.js`, `server/recursosProducao.test.js`
- Modificar `server/api.js`, `server/conversa.js`, `server/acoes.js`, `server/revisaoVideo.js`, `scripts/distribuicao/montar.py`
- Testar `server/recursosProducao.test.js`, `server/montagemChat.test.js`, `server/acoes.test.js`

**Interfaces:**

- Consome `apiTeste(t, opcoes) → Promise<{api,router}>`, `criarConversa(opcoes)`, `criarAcoes(opcoes)` e o auxiliar `montar(ia)` de `server/montagemChat.test.js`.
- Produz `recursosProducao(valor?:unknown):Readonly<{direcao:boolean,skills:boolean,motion:boolean}>`. Adicionar `recursosProducao?` aos dois construtores e como quarta opção de `prepararProposta(ads,entrada,skillsVideo,recursosProducao?)`. No teste, `montar(ia,opcoes={}) → {ads,conversa,turno}`.

- [ ] **1. Escrever o teste que falta**

```js
test("somente opções internas booleanas habilitam os recursos", async t => {
  const off = {direcao:false, skills:false, motion:false};
  assert.deepEqual(recursosProducao({direcao:1, skills:"true", motion:null}), off);
  for (let n=0; n<8; n++) {
    const f = {direcao:!!(n&1), skills:!!(n&2), motion:!!(n&4)};
    assert.deepEqual(recursosProducao(f), f);
    assert.equal(Object.isFrozen(recursosProducao(f)), true);
    const {api} = await apiTeste(t, {recursosProducao:f});
    assert.deepEqual((await (await api("chat")).json()).recursosProducao, f);
  }
  const local=await apiTeste(t,{rodarIa:async()=>assert.fail("pedido não autorizado")});
  const tentativa=await local.api("chat",{texto:"teste",producao:true,recursosProducao:{direcao:true}});
  assert.equal(tentativa.status,403);
  const {api} = await apiTeste(t, {aberto:true, recursosProducao:{direcao:true}});
  assert.equal((await api("chat")).status, 403);
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test server/recursosProducao.test.js server/acoes.test.js server/montagemChat.test.js`. Esperar falha pela ausência do módulo de recursos. A lista de ações antiga continua verde.

- [ ] **3. Implementar o contrato**

Normalizar uma vez em `server/api.js`. Repassar às ações globais e privadas, à conversa e ao resumo público de `estado()`. Não importar chaves do histórico, da mensagem ou do modelo. Se a mensagem tentar definir as chaves, ou pedir produção sem direção habilitada, retornar 403 antes de invocar a IA. As três começam falsas. Em `montar` encaminhar `skillsVideo`, `recursosProducao`, `salvar` e `pastaDados` opcionais sem sobrescrever o provedor falso. Registrar `recursosProducao` em `FONTES`. Preservar o teste de lista exata original com todas as chaves desligadas.

- [ ] **4. Conferir o resultado**

Rodar `node --test server/recursosProducao.test.js server/acoes.test.js server/montagemChat.test.js` e `npm run test:pacotes`. As oito combinações devem refletir a configuração do servidor e o modo rede deve responder 403. Medir ainda cinco rodadas de `npm run test:fluidez` em série no mesmo PC e guardar as medianas e o p95 separadamente no início e durante o fluxo. O teste usa `scripts/qa_fluidez.py`. Se o pico persistir, capturar uma linha do tempo do navegador no servidor descartável para separar carregamento, pintura e atualizações do chat.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- server/recursosProducao.js server/recursosProducao.test.js server/api.js server/conversa.js server/acoes.js server/revisaoVideo.js scripts/distribuicao/montar.py server/montagemChat.test.js server/acoes.test.js
git commit -m "Gate production features without changing the existing chat defaults"
```

### Task 2: Converter direção e roteiro em uma proposta de seis segundos

**Files:**

- Criar `server/direcaoCriativa.js`, `server/direcaoCriativa.test.js`, `server/exemploProducaoTeste.js`
- Modificar `scripts/distribuicao/montar.py`
- Testar `server/direcaoCriativa.test.js`

**Interfaces:**

- Consome `criarPrevia2D(ads,args):EntradaEdicao`, `montagemValida(plano):boolean` e `ensaiarPlano(plano,roteiro?):{quadros:number}`.
- Produz `pedidoOrbital():Pedido` no auxiliar de teste, `schemaDirecao:object` e `criarDirecao(ads,pedido:Pedido):{entrada:EntradaEdicao,direcao:Direcao,formatos:string[]}` no servidor.

- [ ] **1. Escrever o teste que falta**

O teste define a fábrica reutilizada nas demais tarefas. Exportar a função em `server/exemploProducaoTeste.js` sem importar dados reais. Não incluir arquivos de teste no pacote.

```js
export const pedidoOrbital = () => ({
  nome:"Noite Orbital", segundos:6, formatos:["9:16","4:5"], fps:30,
  direcao:{conceito:"Disco girando",publico:"Público da festa",arte:"Vinil",
    tipografia:"Sem serifa",camera:"Topo",ritmo:"Dois cortes",audio:"mudo",
    paleta:["#121212","#FF8428"],recursos:["arte"],hipoteses:[],creditos:0},
  cenas:[{desenho:"planeta",segundos:3,texto:"Noite Orbital",nota:"Abertura"},
         {desenho:"circulo",segundos:3,texto:"Hoje, 20h",nota:"Hora"}]
});
test("duas cenas, três segundos cada, sem escrever na campanha", () => {
  const ads=criarAdsStore(), antes=ads.exportar(), p=pedidoOrbital();
  const {entrada,formatos}=criarDirecao(ads,p);
  assert.equal(entrada.id,"novo");
  assert.deepEqual(formatos,["9:16","4:5"]);
  assert.deepEqual(entrada.plano.cenas.map(c=>[c.id,c.segundos,c.nota]),
    [["c1",3,"Abertura"],["c2",3,"Hora"]]);
  assert.equal(ensaiarPlano(entrada.plano).quadros,180);
  for (const muda of [{segundos:5},{fps:25},{formatos:["4K"]},{formatos:["9:16","9:16"]},
    {direcao:{...p.direcao,creditos:1}}, {cenas:Array(31).fill(p.cenas[0])},
    {cenas:[{...p.cenas[0],arquivo:"x",segundos:6}]}])
    assert.throws(()=>criarDirecao(ads,{...p,...muda}));
  assert.deepEqual(ads.exportar(),antes);
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test server/direcaoCriativa.test.js`. Esperar falha no import de `direcaoCriativa.js`.

- [ ] **3. Implementar o contrato**

Definir `Pedido` pelo exemplo, objetos fechados com todos os campos obrigatórios e `nota` opcional. Nome de 1 a 180 caracteres, textos de direção de 1 a 240, `paleta` com 1–5 cores hexadecimais de seis dígitos, `recursos` com 1–8 intenções entre arte, texto, mídia, voz ou música, até 5 hipóteses de 160 caracteres. Usar `audio` como intenção textual, `creditos:0` literal e nenhum endereço. Cada cena pede `desenho` nativo, `texto` até 350 e segundos com até duas casas. Validar a soma em centésimos, duração por cena, formatos e fps da especificação. Retirar notas antes de chamar `criarPrevia2D`, juntar as notas às respectivas cenas depois, definir fps, tinta pela última cor, fundo pela primeira e validar de novo. Manter `plano.direcao` e `plano.skills` da receita. Incluir `direcaoCriativa` em `FONTES`.

- [ ] **4. Conferir o resultado**

Rodar `node --test server/direcaoCriativa.test.js`. O caso válido gera 180 quadros e todos os pedidos ambíguos ou incompatíveis falham sem salvar.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- server/direcaoCriativa.js server/direcaoCriativa.test.js server/exemploProducaoTeste.js scripts/distribuicao/montar.py
git commit -m "Compile a bounded creative brief into a private editable draft"
```

### Task 3: Guardar o último ponto válido e restaurá-lo sem outra chamada de IA

**Files:**

- Criar `server/producao.js`, `server/producao.test.js`
- Modificar `server/conversa.js`, `scripts/distribuicao/montar.py`
- Testar `server/producao.test.js`, `server/persistencia.test.js`, `server/montagemChat.test.js`

**Interfaces:**

- Consome `criarDirecao(ads,pedido)` e `criarArquivoConversas(pasta).guardar/abrir`. `salvar():boolean` é a gravação síncrona existente.
- Produz `iniciarProducao(conversaId:string,respostaId:string,dados:ReturnType<typeof criarDirecao>):Producao`, `passo(p:Producao,evento:Evento):Producao`, `lerProducao(valor:unknown,conversaId:string):Producao|null` e `conversa.lerProducao():Producao|null`. Retornar cópias independentes.

- [ ] **1. Escrever o teste que falta**

Colocar as asserções de máquina pura em `server/producao.test.js` e o teste com `montar` em `server/montagemChat.test.js`. O arquivo de conversa pode executar o cenário inteiro com os mesmos imports.

```js
test("retoma o último plano válido sem depender das dez propostas", () => {
  const cid=randomUUID(), id=randomUUID();
  const p=iniciarProducao(cid,id,criarDirecao(criarAdsStore(),pedidoOrbital()));
  const q=passo(p,{tipo:"prever",revisao:1});
  assert.deepEqual([p.fase,p.revisao,q.fase,q.revisao],["rascunho",1,"previa",2]);
  assert.throws(()=>passo(q,{tipo:"prever",revisao:1}),e=>e.status===409);
  assert.equal(lerProducao(p,cid).fase,"interrompida");
  assert.equal(lerProducao(q,cid).fase,"previa");
  assert.equal(lerProducao(q,randomUUID()),null);
  assert.equal(lerProducao({...q,v:99},cid),null);
  assert.equal(lerProducao({...q,entrada:{...q.entrada,plano:{}}},cid),null);
  const {conversa}=montar(async()=>assert.fail("não chamar a IA"),{recursosProducao:{direcao:true}});
  conversa.importar({...conversa.exportar(),id:cid,propostas:{},producao:q});
  assert.deepEqual(conversa.lerProducao().entrada,q.entrada);
  assert.equal(conversa.exportar().producao.producaoId,id);
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test server/producao.test.js server/persistencia.test.js server/montagemChat.test.js`. Esperar falha por módulo ausente ou falta de `lerProducao` na conversa.

- [ ] **3. Implementar o contrato**

Em `server/producao.js` definir `Producao={v:1,conversaId,producaoId,revisao,fase,direcao,formatos,entrada,anterior?,vinculos,recibos,vinculoSalvo?}`. `Evento` carrega `tipo,revisao` e, apenas em `editar`, a próxima `entrada` validada e um recibo público. Início em `rascunho`. `perguntar` leva a `aguardando`, `editar` mantém rascunho, `prever` vai a `previa`, `interromper` preserva o ponto, `retomar` traz de volta ao rascunho e `descartar` recupera a comparação anterior quando existir. `salvar` só em prévia e apenas pelo servidor na tarefa 5. Cada alteração aumenta revisão. Validar campos, ids, tipos, limites e estados na leitura e escrita, sem mutar o anterior. Reservar até 32 recibos por produção. Em `conversa.js` incluir o campo opcional em `ativa/importar`, troca de conversa, captura e restauração. Manter uma única produção ativa por conversa, recusar novo início durante pendência e oferecer novo chat. Dados inválidos ficam indisponíveis com aviso, sem reprovar a conversa. Guardar em memória a cópia opaca inválida para preservar no próximo salvamento. Registrar `producao` em `FONTES`.

- [ ] **4. Conferir o resultado**

Rodar `node --test server/producao.test.js server/persistencia.test.js server/montagemChat.test.js`. Teste também a troca entre duas conversas e a reabertura via `criarArquivoConversas(pastaTemporaria(t))`. Cada conversa recupera só sua proposta. Dados desconhecidos deixam campanha e mensagens acessíveis.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- server/producao.js server/producao.test.js server/conversa.js scripts/distribuicao/montar.py server/persistencia.test.js server/montagemChat.test.js
git commit -m "Resume a versioned production checkpoint scoped to one conversation"
```

### Task 4: Dirigir o turno, salvar cada avanço e tratar uma interrupção

**Files:**

- Modificar `server/acoes.js`, `server/conversa.js`, `server/producao.js`, `server/ia/instrucoes.md`, `server/ia/instrucoes.en.md`, `server/ia/index.js`
- Testar `server/montagemChat.test.js`, `server/acoes.test.js`, `server/conversa.test.js`, `server/mcpEstudio.test.js`, `server/direcaoCriativa.test.js`

**Interfaces:**

- Consome `schemaDirecao`, `criarDirecao`, `iniciarProducao`, `passo` e `montar(ia,opcoes)` das tarefas 1–3. `executarAcao(token,nome,args)` e `salvar()` existentes.
- Produz Ação `planejar_producao(pedido:Pedido):{ok,dados?:{id,cenas,segundos,formatos}}` de tipo `rascunho`. `conversa.enviar({texto,producao?:true,retomar?:{producaoId,revisao},...})`. `conversa.lerProducao()` permite confirmar a fase no teste.

- [ ] **1. Escrever o teste que falta**

Adicionar a `server/montagemChat.test.js`. O último teste deve usar `criarIa({adaptadores:{}})` em `server/direcaoCriativa.test.js`, sem disparar comandos.

```js
test("a queda depois da direção conserva a proposta e trava alterações fora dela",async()=>{
  let n=0;
  const {ads,conversa,turno}=montar(async({agir,ferramentas})=>{
    assert.equal(ferramentas.includes("excluir_variacao"),false);
    if (++n===1) {
      assert.equal((await agir("planejar_producao",pedidoOrbital())).ok,true);
      assert.equal((await agir("planejar_producao",pedidoOrbital())).ok,false);
      assert.equal((await agir("editar_cena",{id:"ad-01",cenaId:"c1",mudancas:{texto:"x"}})).ok,false);
      throw Error("interrupção simulada");
    }
    assert.equal((await agir("editar_cena",{id:"novo",cenaId:"c2",mudancas:{texto:"Hoje, 21h"}})).ok,true);
  },{recursosProducao:{direcao:true}});
  const antes=ads.exportar();
  await assert.rejects(turno({texto:"Vinheta de 6 s",producao:true}),/interrupção simulada/);
  const {producaoId,revisao,fase}=conversa.lerProducao();
  assert.equal(fase,"interrompida");
  await turno({texto:"Só mude a hora",retomar:{producaoId,revisao}});
  assert.equal(conversa.lerProducao().entrada.plano.cenas[1].texto,"Hoje, 21h");
  assert.deepEqual(ads.exportar(),antes);
  assert.equal(n,2);
});
test("o pedido de produção nunca eleva uma conversa de leitura",()=>{
  const {conversa}=montar(async()=>assert.fail("sem turno"),{recursosProducao:{direcao:true}});
  for(const modo of ["Ask","Plan"])
    assert.throws(()=>conversa.enviar({modo,producao:true,texto:"Teste"}),e=>e.status===403);
  assert.equal(conversa.estado().turno,null);
});
test("instrução própria permanece intacta",()=>{
  const ia=criarIa({adaptadores:{}});
  try {
    ia.importar({instrucoes:"Minha direção particular. Preserve o roteiro que eu enviar."});
    assert.equal(ia.exportar().instrucoes,"Minha direção particular. Preserve o roteiro que eu enviar.");
  } finally {ia.fechar()}
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test server/montagemChat.test.js server/conversa.test.js server/acoes.test.js server/mcpEstudio.test.js server/direcaoCriativa.test.js`. Esperar a lista do turno ainda inclui exclusão ou a ação é desconhecida.

- [ ] **3. Implementar o contrato**

Na conversa, normalizar a permissão antes de escolher as ações. Recusar com 403 uma tentativa explícita de entrar em produção a partir de leitura, sem afetar pedidos normais nesses modos. Em produção só listar leituras, cartões, `planejar_producao` e edições de proposta já validadas, inclusive as duas ações opcionais habilitadas. Recusar chamada direta incompatível, `opcao` simultânea, alvo errado e replanejamento. Para `retomar` conferir conversa, revisão, identidade, ausência de outro turno e permissão. Reconstruir a loja com a entrada persistida. Fornecer resumo limitado à IA, sem anexar a loja. Usar o callback `iniciar` já validado pela ação para construir a proposta. No teste `montar` zerar o erro capturado antes de cada chamada de `turno`.

Depois de cada edição aceita produzir um candidato em memória, validar limites, salvar e só então emitir sucesso. Na falha restaurar a loja privada e o registro anterior e encerrar o turno com aviso. Ignorar resultado tardio após cancelamento. `finally` preserva o último ponto, inclusive em falha. Nenhum novo `pedido` persistente. Permitir briefing antes da primeira direção guardando a intenção na atividade, sem conceder nova permissão. Se já houver rascunho, associar a pendência a ele. Na resposta conservar a restrição mais forte. Se o provedor só responder em texto, deixar explícito que não houve prévia.

Atualizar os dois prompts para usar as ações apenas se anunciadas. Perguntar só pelo que faltar. Registrar em `padroesAnteriores` o SHA-256 da versão anterior do texto pt-BR, normalizado sem CR e com `trim()`. Na base medida é `3330af248038be8429470698c10de71370a6980f743d2027cb9c5fde341a031c`. Incluir o teste inverso com uma cópia do padrão anterior nos dois tipos de quebra de linha. Comparar a lista antiga e a nova explicitamente.

- [ ] **4. Conferir o resultado**

Rodar `node --test server/montagemChat.test.js server/conversa.test.js server/acoes.test.js server/mcpEstudio.test.js server/direcaoCriativa.test.js`. A retomada pede um segundo turno apenas quando solicitada. Uma falha no salvamento de um passo deve manter a revisão anterior. Um cartão não pode converter leitura em criação.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- server/acoes.js server/conversa.js server/producao.js server/ia/instrucoes.md server/ia/instrucoes.en.md server/ia/index.js server/montagemChat.test.js server/acoes.test.js server/conversa.test.js server/mcpEstudio.test.js server/direcaoCriativa.test.js
git commit -m "Checkpoint private production steps and resume without replaying a provider turn"
```

### Task 5: Salvar uma única cópia e devolver um recibo consistente

**Files:**

- Modificar `server/api.js`, `server/conversa.js`, `server/revisaoVideo.js`, `server/producao.js`
- Testar `server/montagemChat.test.js`, `server/persistencia.test.js`, `server/motores/gravacoes.test.js`

**Interfaces:**

- Consome `salvarVideo(ads,entrada,aprovar,salvar)`, `conversa.conferirAtiva(id)`, `versaoDoVideo(v)` e `passo`.
- Produz `conversa.salvarProducao({producaoId,revisao,pedidoId}):{id:string,versao:string}` e `POST /api/studio/chat/producao/salvar` com os três campos e `conversaId`. `salvarVideo` ganha `salvar(candidato:{id,versao}):boolean` compatível com funções que ignoram parâmetros.

- [ ] **1. Escrever o teste que falta**

```js
test("mesma confirmação após queda devolve a mesma cópia",async()=>{
  let disco=true;
  const {ads,conversa,turno}=montar(async({agir})=>{
    assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);
  },{recursosProducao:{direcao:true},salvar:()=>disco});
  const antes=ads.exportar();
  await turno({texto:"Vinheta",producao:true});
  const {producaoId,revisao}=conversa.lerProducao();
  const req={producaoId,revisao,pedidoId:randomUUID()};
  disco=false;
  assert.throws(()=>conversa.salvarProducao(req),e=>e.status===503);
  assert.deepEqual(ads.exportar(),antes);
  assert.equal(conversa.lerProducao().fase,"previa");
  disco=true;
  const recibo=conversa.salvarProducao(req);
  conversa.importar(conversa.exportar());
  assert.deepEqual(conversa.salvarProducao(req),recibo);
  assert.throws(()=>conversa.salvarProducao({...req,revisao:revisao+1}),e=>e.status===409);
  assert.equal(ads.variations.size,antes.variations.length+1);
  assert.equal(abrirVideo(ads,recibo.id).aprovadaEm,null);
});
test("uma aba sem identidade ou de outra conversa não salva",async t=>{
  const {api}=await apiTeste(t,{recursosProducao:{direcao:true}});
  const r={producaoId:randomUUID(),revisao:1,pedidoId:randomUUID()};
  assert.equal((await api("chat/producao/salvar",r)).status,400);
  assert.equal((await api("chat/producao/salvar",{...r,conversaId:randomUUID()})).status,409);
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test server/montagemChat.test.js server/persistencia.test.js server/motores/gravacoes.test.js`. Esperar `salvarProducao` ainda não existe.

- [ ] **3. Implementar o contrato**

Registrar a rota em `/ads/chat` atrás das proteções existentes e selecionar apenas os três campos de comando após validar o corpo fechado. Validar UUID, conversa, versão e ocupação. A rota nova exige `conversaId` presente, pois `conferirAtiva` tolera ausência nas rotas antigas. Recusar plano fornecido pelo cliente, alteração implícita ou autorização de mídia. Chamar `salvarVideo` com a entrada do servidor e `aprovar=false`. No callback, registrar `vinculoSalvo={pedidoId,producaoId,revisao,id,versao}`, marcar `salva` e salvar uma vez o estado conjunto. Se falhar, restaurar o ponto anterior e aproveitar a reversão atual da variação. Verificar repetição exata antes de conferir a revisão atual. Pedido novo para produção já salva ou mesmo id com conteúdo diferente recebe 409. Se a cópia saiu ou mudou, informar conflito, sem recriar. Qualquer ajuste posterior de vídeo salvo segue a revisão de versão existente. Se introduzir motion em um vídeo antigo, criar outra cópia antes de permitir o programa.

- [ ] **4. Conferir o resultado**

Rodar `node --test server/montagemChat.test.js server/persistencia.test.js server/motores/gravacoes.test.js`. Provar zero duplicatas mesmo após reabrir. Incluir 403 no modo rede, 409 em outra conversa ou durante turno, 400 para campos extras e ausência de trabalho na fila.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- server/api.js server/conversa.js server/revisaoVideo.js server/producao.js server/montagemChat.test.js server/persistencia.test.js server/motores/gravacoes.test.js
git commit -m "Bind a production save receipt to the same durable campaign write"
```

### Task 6: Exibir a produção e a retomada no chat atual

**Files:**

- Criar `interface/src/telas/estudio/ProducaoChat.jsx`, `scripts/qa-producao.mjs`
- Modificar `interface/src/telas/estudio/PainelConversa.jsx`, `interface/src/telas/estudio/useConversa.js`, `interface/src/telas/estudio/studioApi.js`, `interface/src/telas/estudio/edicao/useRevisao.js`, `interface/src/telas/estudio/Gravacoes.jsx`, `interface/src/telas/estudio/CentralGravacao.jsx`, `interface/src/studio/conversaEstado.js`, `interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx`, `interface/src/i18n/catalog.en.json`, `interface/src/i18n/pt-BR.json`, `interface/src/estilo/conversa.css`, `server/conversa.js`, `server/api.js`, `package.json`
- Testar `scripts/qa-interface.mjs`, `scripts/qa-interface.py`, `server/montagemChat.test.js`

**Interfaces:**

- Consome `estado().recursosProducao`, `enviarMensagem(mensagem)`, `abrirGravacao(id,opcoes)` e o evento único de conversa. `janela(browser,largura)` e `botao(pag,nome)` do QA.
- Produz `ProducaoChat({resumo,aoComparar,aoRetomar,aoSalvar,aoGravar,aoDescartar})`. `GET /api/studio/chat/producao?conversaId=<uuid>` fornece a entrada da conversa ativa à tela local. `POST /api/studio/chat/producao/descartar` exige `{conversaId,producaoId,revisao}`. `salvarProducao(req):Promise<{id,versao}>` no cliente.

- [ ] **1. Escrever o teste que falta**

Registrar `testar_producao` no ramo `ESTUDIO_QA_EDICAO=producao`. A fábrica de IA falsa deve responder ao texto exato do teste com `planejar_producao(pedidoOrbital())`. Antes de adicionar o comando ao pacote, executar a função com o executor de interface para constatar a ausência do controle.

```python
def testar_producao(browser):
    pag = janela(browser, 390)
    pedidos = []
    pag.on("request", lambda r: pedidos.append(r.url) if r.method == "POST" else None)
    abrir(pag, "/")
    botao(pag, "Um pedido").click()
    campo = pag.get_by_label("Mensagem para a IA")
    campo.fill("Noite Orbital em 6 segundos")
    campo.press("Enter")
    expect(pag.get_by_role("region", name="Plano de produção")).to_contain_text("Hoje, 20h")
    pag.reload()
    botao(pag, "Salvar uma cópia").click()
    botao(pag, "Preparar MP4").click()
    for formato in ("9:16", "4:5"):
        expect(botao(pag, formato).last).to_have_attribute("aria-pressed", "true")
    assert sum(u.endswith("/studio/chat") for u in pedidos) == 1
    assert not any("/gravacoes" in u for u in pedidos)
    auditar(pag)
    pag.close()
```

- [ ] **2. Confirmar a falha**

Rodar `node --test scripts/qa-producao.mjs`. Esperar a busca por “Um pedido” falha. Criar o executor mínimo na etapa de teste apontando para `qa-interface.mjs` com `ESTUDIO_QA_EDICAO=producao` e apenas `direcao:true`.

- [ ] **3. Implementar o contrato**

Criar `npm run test:producao` com o comando acima. No perfil de teste injetar IA falsa e dados temporários. Exibir “One prompt / Um pedido” só para `Build` com direção disponível. Guardar o seletor no rascunho da conversa. Usar os componentes atuais de cartão, perguntas, linha de atividades e comparação. Mostrar plano, versões, estágio real, impedimentos, opções de retomar, parar, descartar alteração e salvar. Atualizar `estado().producao` com resumo público após confirmação no disco, evento `producao` no fluxo existente e nova leitura após reconexão. Para a proposta retida usar a rota local com `Cache-Control: no-store` e recusar outra conversa. Na ausência de anterior, descartar requer confirmação explícita para encerrar a produção. Manter o texto do compositor após erro.

Guardar `pedidoId` estável até receber o recibo. Quando houver alterações manuais pendentes, desabilitar o salvamento pelo recibo da proposta original. Oferecer voltar à versão proposta ou salvar a edição manual pelo caminho de revisão existente, identificado como cópia independente. Nunca atribuir um recibo à versão errada. Encaminhar `abrirGravacao(id,{formatos,semSom})` após clique. Aceitar só formatos válidos e distintos em `Gravacoes.jsx` e manter o valor atual quando ausentes. Usar o mesmo componente no painel e no chat principal. Foco por teclado e aviso `aria-live` curto. Replicar o teste em inglês e em 1280 px, incluindo 1 SSE por documento, retorno à proposta anterior e ausência de rolagem horizontal.

- [ ] **4. Conferir o resultado**

Rodar `node --test scripts/qa-producao.mjs` e `npm run test:interface` e `npm run typecheck`. Um envio abre a prévia e a recarga não pede à IA para refazê-la. A tela oferece os dois formatos e aguarda o clique que realmente inicia a gravação.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- interface/src/telas/estudio/ProducaoChat.jsx scripts/qa-producao.mjs interface/src/telas/estudio/PainelConversa.jsx interface/src/telas/estudio/useConversa.js interface/src/telas/estudio/studioApi.js interface/src/telas/estudio/edicao/useRevisao.js interface/src/telas/estudio/Gravacoes.jsx interface/src/telas/estudio/CentralGravacao.jsx interface/src/studio/conversaEstado.js interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx interface/src/i18n/catalog.en.json interface/src/i18n/pt-BR.json interface/src/estilo/conversa.css server/conversa.js server/api.js package.json scripts/qa-interface.mjs scripts/qa-interface.py server/montagemChat.test.js
git commit -m "Expose an optional production card and restore it across chat views"
```

### Task 7: Provar de ponta a ponta os três blocos juntos

**Files:**

- Modificar `scripts/qa-producao.mjs`, `scripts/qa-interface.mjs`, `scripts/qa-interface.py`, `.github/workflows/ci.yml`, `docs/EDICAO-NO-CHAT.md`
- Testar `server/montagemChat.test.js`, `server/motores/gravacoes.test.js`, `server/ia/comandos.test.js`

**Interfaces:**

- Consome `pedidoOrbital()` de 01.2, `programaVinil()` de 03.1 e `criarSkillsVideo({pasta,incluirCinetic:true})` de 02.1. Integrar somente após os planos 02 e 03.
- Produz `npm run test:producao` cobre também o perfil completo offline. `conversa.lerProducao()` expõe a entrada conferida e `preparar(ads,id)` devolve a ficha da versão salva.

- [ ] **1. Escrever o teste que falta**

O primeiro teste vai em `server/montagemChat.test.js`. O segundo vai em `server/ia/comandos.test.js`, importando `responderPermissao` de `./gemini.js` e `traduzirClaude` de `./claude.js`. Exercita contratos locais, sem login.

```js
test("um envio combina plano, arte e foco sem gravar nem tocar no original",async t=>{
  const skillsVideo=criarSkillsVideo({pasta:pastaTemporaria(t),incluirCinetic:true});
  let turnos=0;
  const {ads,conversa,turno}=montar(async({agir})=>{
    turnos++;
    assert.ok((await agir("planejar_producao",pedidoOrbital())).ok);
    for (const cenaId of ["c1","c2"])
      assert.ok((await agir("programar_cena",{id:"novo",cenaId,programa:programaVinil()})).ok);
    assert.ok((await agir("aplicar_skill",{id:"novo",skill:"cinetic-studio",
      operacao:"efeito",cenaId:"c2",efeito:"foco"})).ok);
    assert.equal((await agir("preparar_gravacao",{id:"novo"})).ok,false);
  },{skillsVideo,recursosProducao:{direcao:true,skills:true,motion:true}});
  const antes=ads.exportar();
  await turno({texto:"Noite Orbital em 6 segundos",producao:true});
  const p=conversa.lerProducao();
  assert.deepEqual([turnos,p.fase,p.entrada.plano.cenas[1].efeito],[1,"previa","foco"]);
  assert.deepEqual(ads.exportar(),antes);
  const {id}=conversa.salvarProducao({producaoId:p.producaoId,revisao:p.revisao,pedidoId:randomUUID()});
  const {ficha}=preparar(ads,id);
  assert.deepEqual([ficha.quadros,ficha.bloqueios],[180,[]]);
});
test("as três ações novas permanecem dentro da ponte e da permissão do turno",()=>{
  const nomes=["planejar_producao","programar_cena","aplicar_skill"];
  const options=["allow_always","allow_once","reject_once"].map(kind=>({kind,optionId:kind}));
  for (const nome of nomes) {
    const toolCall={title:"Run mcp_estudio_"+nome+"?",rawInput:{}};
    assert.equal(responderPermissao({toolCall,options},nomes).outcome.optionId,"allow_once");
    assert.equal(responderPermissao({toolCall,options},[]).outcome.optionId,"reject_once");
  }
  const init={type:"system",subtype:"init",session_id:"qa",tools:nomes.map(n=>"mcp__estudio__"+n),
    mcp_servers:[{name:"estudio",status:"connected"}]};
  assert.equal(traduzirClaude(init).tipo,"sessao");
  assert.equal(traduzirClaude({...init,tools:["externa"]}).parar,true);
  const a=argsCodex({ponte:{script:"mcpEstudio.js",url:"http://127.0.0.1:3000"}});
  assert.ok(a.includes("mcp_servers.estudio.required=true"));
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test server/montagemChat.test.js server/motores/gravacoes.test.js server/ia/comandos.test.js server/ia/gemini.test.js`. Esperar a produção incompleta ou uma ação recusada quebra uma asserção. Se já passar, registrar o teste de caracterização e verificar que desligar `motion` apenas no cenário positivo o faz falhar.

- [ ] **3. Implementar o contrato**

Usar uma instalação descartável apenas com Cinetic integrado e a mesma receita de seis segundos dos testes. Executar com as três chaves, depois com uma de cada vez ausente. Sem `motion`, oferecer os desenhos existentes com indicação clara da simplificação. Sem `skills`, usar o editor atual, sem registrar técnica aplicada. Sem `direcao`, manter criação comum. Preservar a variante isolada da tarefa 6 em processo separado. Adicionar o comando de produção à matriz de CI já existente, sem GPU ou contas, e registrar os estados e limites no guia. Exigir a revisão em GPU descrita em 03.6 para ativar a escrita em distribuição.

- [ ] **4. Conferir o resultado**

Rodar `node --test server/montagemChat.test.js server/motores/gravacoes.test.js server/ia/comandos.test.js server/ia/gemini.test.js` e `npm run test:producao` e a bateria final da especificação. Repetir 10 vezes por idioma em servidor isolado. O pedido completo leva um turno, a correção intencional usa outro. Conferir que os 39 estilos permanecem e que a primeira cena fica idêntica após a correção de c2. Repetir o ensaio de fluidez de 01.1 com o mesmo perfil e equipamento, com e sem o cartão. Investigar uma piora da mediana dos cinco p95 acima do maior entre 10 ms e 10% da base antes de habilitar o modo. Abertura e digitação durante o fluxo têm orçamentos separados.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- scripts/qa-producao.mjs scripts/qa-interface.mjs scripts/qa-interface.py .github/workflows/ci.yml docs/EDICAO-NO-CHAT.md server/montagemChat.test.js server/motores/gravacoes.test.js server/ia/comandos.test.js
git commit -m "Exercise the complete one-prompt cut with bundled techniques in CI"
```

## Critério de entrega e reversão

Não liberar se uma correção alterar outra cena, um consentimento mudar de alcance ou a recuperação exigir a sessão do provedor anterior. Desligar `direcao` oculta novas produções. Manter consulta, comparação e salvamento manual dos pontos já duráveis. Uma ação de retomada que exija IA fica indisponível até reativar o recurso. A entrega e a campanha existentes permanecem acessíveis.
