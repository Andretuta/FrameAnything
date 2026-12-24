# 03 · Programador visual de motion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Criar desenhos inéditos com movimento reproduzível na prévia e na exportação Cinetic.

**Architecture:** A IA escreve uma composição geométrica limitada, com posições e tempos definidos por dados. Um componente SVG local desenha cada quadro no chat, editor e exportação. Um laboratório posterior testa uma linguagem de autoria em TSX sem executar a entrada.

**Tech Stack:** React 19, SVG, módulos JavaScript compartilhados, Ajv 8, Playwright, Python 3.13, Cinetic e FFmpeg com NVENC.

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

1. Programa inválido, excessivo ou com conteúdo externo. Recusar antes da composição (1 e 7).
2. Busca fora de ordem ou borda de corte com arredondamento. Selecionar o mesmo quadro em qualquer direção (2 e 4).
3. Programa em cena de grupo, arquivo secundário ou montagem antiga. Impedir combinações inseguras e manter acesso ao corte anterior (3).
4. Ação emitida antes da proposta ou contra outra variação. Recusar sem efeito parcial (5).
5. Divergência de prévia, telefone em legenda, revisão antiga ou leitor anterior. Bloquear o que estiver inseguro e preservar a entrega válida (6).

---

## Mapa de arquivos e sequência

**Sonnet** implementa. **Helium** revisa desenho, relógio, render e isolamento. A coordenação verifica compatibilidade e empacotamento em ambos os sistemas.

| Arquivos | Responsabilidade |
|---|---|
| `interface/src/studio/programaVisual.js` e `ensaioCinetic.js` | Linguagem de desenho, limites e tempo. |
| `interface/src/studio/montagem.js`, `server/montagem.js` e `server/motores/plano.js` | Leitura, escrita e projeção restrita. |
| `ArteProgramada.jsx`, `PalcoMontagem.jsx` e `interface/src/quadro.jsx` | Um desenho para todas as saídas. |
| `server/acoes.js`, `server/conversa.js` e `server/revisaoVideo.js` | Alterações apenas em proposta. |
| `scripts/qa-interface.mjs` e `scripts/qa-interface.py` e `scripts/laboratorio/arte-tsx.mjs` | Conferência de quadros e pesquisa posterior de autoria. |

**Marco A.** Desenvolver 1–2 isoladamente. Entregar 3–4 como versão com leitor e escritor desligado depois do perfil de QA de [01.6](../plans/2026-12-19-01-diretor-criativo.md). Integrar 5 após o canal de alteração privada de [02.4](../plans/2026-12-19-02-skills-aplicaveis.md). Confirmar em 6 antes de ativar a escrita no piloto. **Marco B.** A tarefa 7 é uma prova de autoria em código separada, posterior ao primeiro ciclo.

### Task 1: Definir um programa de desenho com limites de tamanho

**Files:**

- Criar `interface/src/studio/programaVisual.js`, `server/programaVisual.test.js`, `server/exemploMotionTeste.js`
- Modificar `scripts/distribuicao/montar.py`
- Testar `server/programaVisual.test.js`

**Interfaces:**

- Consome Entradas JSON do chat e dos projetos. O módulo de dados não importa React, arquivos, subprocessos ou o módulo de montagem.
- Produz `programaValido(valor:unknown):boolean`, `tamanhoPrograma(p:Programa):number`, `schemaPrograma:object` e o auxiliar de teste `programaVinil():Programa`.

- [ ] **1. Escrever o teste que falta**

Criar o auxiliar em `server/exemploMotionTeste.js`. O exemplo usa dois anéis e um reflexo assimétrico que permite conferir a rotação olhando a imagem.

```js
export function programaVinil() {
  const parado=[{t:0,x:0,y:0,graus:0,escala:1,alpha:1}];
  const girar=[...parado,{...parado[0],t:1000,graus:360}];
  return {v:1,formas:[
    {tipo:"disco",raio:420,cor:"#16171A",chaves:parado},
    {tipo:"anel",raio:340,espessura:3,cor:"#47494D",chaves:parado},
    {tipo:"anel",raio:313,espessura:4,cor:"#383A3F",chaves:parado},
    {tipo:"disco",raio:148,cor:"#FF8428",chaves:parado},
    {tipo:"poligono",pontos:[[30,-380],[65,-375],[20,-170]],cor:"#D9DEEA",chaves:girar},
    {tipo:"disco",raio:19,cor:"#121212",chaves:parado}
  ]};
}
test("só formas e chaves de tempo válidas entram no desenho",()=>{
  const p=programaVinil(), f=p.formas[0], k=f.chaves[0];
  assert.ok(programaValido(p));
  assert.ok(programaValido({...p,formas:Array(32).fill(f)}));
  for(const outra of [{cor:"url(https://example.org)"},{texto:"extra"},{tipo:"script"},
    {chaves:[k,k]},{chaves:Array(17).fill(k)},{raio:Infinity},{chaves:[{...k,alpha:1.1}]}])
    assert.equal(programaValido({v:1,formas:[{...f,...outra}]}),false);
  for(const x of [{...p,v:2},{...p,formas:[]},{...p,formas:Array(33).fill(f)},
    {...p,html:"<svg/>"},{...p,url:"local"}]) assert.equal(programaValido(x),false);
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test server/programaVisual.test.js`. Esperar módulo `programaVisual.js` ausente.

- [ ] **3. Implementar o contrato**

Construir esquema fechado por tipo, sem referências externas. Cada forma tem `tipo,cor,chaves` e só suas dimensões. Disco e anel têm raio de 1 a 500, anel com espessura de 1 a 100, retângulo `retangulo` com largura e altura de 1 a 1.000, polígono com 3 a 16 pares numéricos entre −500 e 500. Cor hexadecimal de seis dígitos. Chave com todos os campos do exemplo, primeira em `t=0`, até 16, tempo inteiro crescente de 0 a 1.000, deslocamentos de −1.000 a 1.000, rotação de −3.600 a 3.600 graus, escala de 0,01 a 4 e alfa de 0 a 1. Exigir números finitos, objetos próprios e apenas as chaves correspondentes. Compartilhar o contrato com o servidor. Não carregar Ajv no bundle para validar um quadro. Limitar a 16.384 bytes UTF-8 por composição, antes de interpolar. Incluir `programaVisual` em `FONTES`. Não incluir o auxiliar de teste.

- [ ] **4. Conferir o resultado**

Rodar `node --test server/programaVisual.test.js`. Testar o mesmo conjunto pelo esquema Ajv e pela função pura. Ambos devem recusar entradas estruturais inválidas. O limite de bytes e a ordem das chaves são checagens adicionais explícitas.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- interface/src/studio/programaVisual.js server/programaVisual.test.js server/exemploMotionTeste.js scripts/distribuicao/montar.py
git commit -m "Define a bounded vector program shared by preview and export"
```

### Task 2: Calcular uma imagem em qualquer quadro sem reproduzir os anteriores

**Files:**

- Modificar `interface/src/studio/programaVisual.js`, `interface/src/studio/ensaioCinetic.js`
- Testar `server/programaVisual.test.js`

**Interfaces:**

- Consome `quadro(segundos:number,fps:number):number` de `ensaioCinetic.js`, com arredondamento para o inteiro par em caso de empate. `programaVinil` da tarefa 1.
- Produz Exportar `quadro` sem mudar o cálculo. `tempoDoPrograma(frame:number,inicio:number,fimExclusivo:number):number` e `avaliarPrograma(p:Programa,t:number):FormaResolvida[]`, com `transformacao:{x,y,graus,escala,alpha}` por forma.

- [ ] **1. Escrever o teste que falta**

```js
test("cortes são intervalos semiabertos e a busca aleatória não muda pixels-fonte",()=>{
  assert.deepEqual([quadro(.75,30),quadro(1.25,30)],[22,38]);
  assert.deepEqual([tempoDoPrograma(0,0,90),tempoDoPrograma(89,0,90),
    tempoDoPrograma(90,90,180),tempoDoPrograma(179,90,180)],[0,1000,0,1000]);
  const p=programaVinil(), copia=structuredClone(p);
  const a=avaliarPrograma(p,500);
  assert.equal(a[4].transformacao.graus,180);
  for (const t of [1000,0,1,999]) avaliarPrograma(p,t);
  assert.deepEqual(avaliarPrograma(p,500),a);
  assert.deepEqual(p,copia);
  assert.throws(()=>tempoDoPrograma(90,0,90));
  for (const fps of [24,30,60]) assert.equal(quadro(6,fps),6*fps);
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test server/programaVisual.test.js`. Esperar faltam as funções de tempo e avaliação.

- [ ] **3. Implementar o contrato**

Intervalo de quadros `[inicio,fimExclusivo)`. Validar inteiros, ordem e pertinência. Para um quadro usar zero. Para os demais, `1000 × (frame − inicio) / (fimExclusivo − inicio − 1)`. Interpolar linearmente os cinco campos entre chaves contíguas, manter a última chave depois do seu tempo, sem arredondar a rotação módulo 360 antes de interpolar. No editor obter o quadro global pelo piso de `instante × fps` limitado ao último. Delimitar as cenas por `quadro(de,fps)` e `quadro(ate,fps)`, iguais aos dados do ensaio. Não introduzir novo relógio, aleatoriedade ou dependência da velocidade de reprodução.

- [ ] **4. Conferir o resultado**

Rodar `node --test server/programaVisual.test.js` e `node --test showcase/timeline.test.mjs`. Busca fora de ordem recupera o mesmo objeto e os empates permanecem iguais aos do Cinetic. Testar também a troca de fps em um projeto de seis segundos.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- interface/src/studio/programaVisual.js interface/src/studio/ensaioCinetic.js server/programaVisual.test.js
git commit -m "Interpolate motion from an absolute deterministic frame clock"
```

### Task 3: Entregar o leitor compatível antes de permitir nova escrita

**Files:**

- Modificar `interface/src/studio/montagem.js`, `server/montagem.js`, `server/revisaoVideo.js`, `server/motores/plano.js`, `server/api.js`, `server/quadrosConversa.js`, `server/adsStore.js`
- Testar `server/programaVisual.test.js`, `server/montagemChat.test.js`, `server/motores/gravacoes.test.js`

**Interfaces:**

- Consome `cenaValida`, `montagemValida`, `faltaMidia`, `versaoDoVideo`, `preparar(ads,id)`, `salvarVideo` e `programaValido`.
- Produz `Cena.composicao?:Programa`, `temComposicao(c:Cena):boolean`, `validarEscritaMotion(anterior:Plano,candidato:Plano,habilitado:boolean):void` e `programarCena(m:Plano,cenaId:string,programa:Programa):Plano` em `server/montagem.js`.

- [ ] **1. Escrever o teste que falta**

```js
test("a composição viaja na projeção e as notas ficam no estúdio",()=>{
  const ads=criarAdsStore();
  const e=criarPrevia2D(ads,{nome:"Teste",cenas:[{desenho:"planeta",texto:"Hoje, 20h"}]});
  const p=programarCena(e.plano,"c1",programaVinil());
  assert.equal(montagemValida(p),true);
  assert.equal(faltaMidia(p.cenas[0]),false);
  assert.equal("desenho" in p.cenas[0],false);
  assert.throws(()=>validarEscritaMotion(e.plano,p,false));
  assert.doesNotThrow(()=>validarEscritaMotion(p,structuredClone(p),false));
  const v=ads.variations.get("ad-01");
  const original=structuredClone(v);
  assert.ok(abrirVideo(ads,"ad-01").plano.cenas.length>0);
  assert.throws(()=>validarEscritaMotion({...e.plano,instancia:randomUUID()},p,true));
  v.montagem=p;
  v.montagem.cenas[0].nota="privada";
  const {video}=preparar(ads,v.id);
  assert.deepEqual(video.montagem.cenas[0].composicao,programaVinil());
  assert.equal("nota" in video.montagem.cenas[0],false);
  const hash=versaoDoVideo(v);
  v.montagem.cenas[0].composicao.formas[0].raio=410;
  assert.notEqual(versaoDoVideo(v),hash);
  for(const fonte of ["dupla","grupo","tela","video"]) {
    const m=structuredClone(p);
    m.cenas.push({...novaCena({id:"c2",nome:"Teste",segundos:3}),fonte});
    assert.equal(montagemValida(m),false);
  }
  v.montagem.cenas[0].segundo={tipo:"video",nome:"teste.mp4",id:randomUUID()};
  assert.equal(montagemValida(v.montagem),false);
  ads.variations.set(original.id,original);
  assert.ok(abrirVideo(ads,"ad-01").plano.cenas.length>0);
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test server/programaVisual.test.js server/montagemChat.test.js server/motores/gravacoes.test.js`. Esperar o leitor ainda não reconhece composições nem a operação de troca.

- [ ] **3. Implementar o contrato**

Acrescentar `composicao` às chaves explícitas da cena, aceitando-a só em `arte` sem desenho simultâneo, arquivo principal ou secundário. Sem alterar o comportamento antigo, impedir mistura com qualquer cena de outra fonte ou arquivo em um plano com programa. Limite global de 98.304 bytes UTF-8 de programas. Incluir em `faltaMidia` e no resumo de abertura, preservando `temDesenho`. `programarCena` copia apenas a cena desejada, remove `desenho` e `traco` ao substituir um desenho e revalida tudo. Mudar fonte ou anexar arquivo exige converter explicitamente a arte primeiro. Rejeitar perda silenciosa por estilo, ajuste ou substituição.

Recusar instância divergente mesmo com a chave ativa. Aplicar `validarEscritaMotion` no salvamento do chat, atualização do editor, ações e restauração. Com a chave desligada aceitar composição idêntica já salva, bloquear criação, modificação e remoção implícita. Proibir introdução sobre original legado mesmo com a chave ativa, exigindo cópia nova. Em `plano.js` projetar explicitamente somente o programa validado e a legenda já filtrada. Rejeitar telefone visível em título e legenda na ficha mesmo com desenhos. Nunca incluir código, traços de referência ou notas no contexto da IA. Leitura deve funcionar com todas as chaves desligadas.

- [ ] **4. Conferir o resultado**

Rodar `node --test server/programaVisual.test.js server/montagemChat.test.js server/motores/gravacoes.test.js`. Acrescentar prova de leitura de 1.1.0 com os seis desenhos e teste com composição inválida. Exercitar os caminhos de edição e HTTP que poderiam gravar o programa diretamente. Sem permissão, retornar 403 ou conflito 409 sem alterar o original.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- interface/src/studio/montagem.js server/montagem.js server/revisaoVideo.js server/motores/plano.js server/api.js server/quadrosConversa.js server/adsStore.js server/programaVisual.test.js server/montagemChat.test.js server/motores/gravacoes.test.js
git commit -m "Read validated artwork and protect existing edits before enabling program writes"
```

### Task 4: Mostrar o mesmo quadro no chat, no editor e na página de exportação

**Files:**

- Criar `interface/src/telas/estudio/edicao/ArteProgramada.jsx`
- Modificar `interface/src/telas/estudio/PalcoMontagem.jsx`, `interface/src/telas/estudio/edicao/Proposta.jsx`, `interface/src/telas/estudio/edicao/PreviaRapida.jsx`, `interface/src/telas/estudio/edicao/Cena.jsx`, `interface/src/quadro.jsx`, `interface/src/i18n/catalog.en.json`, `interface/src/i18n/pt-BR.json`
- Testar `scripts/qa-interface.mjs`, `scripts/qa-interface.py`

**Interfaces:**

- Consome `avaliarPrograma`, `tempoDoPrograma`, `Quadro({v,cena,t,...})`, `window.composicao.preparar(video,ids,privadas)` e `mostrar(frame)`.
- Produz `ArteProgramada({programa:Programa,frame:number,inicio:number,fimExclusivo:number})`. `Quadro` recebe `frame?:number` e usa o índice global do mesmo ensaio quando há composição.

- [ ] **1. Escrever o teste que falta**

No perfil de produção da tarefa 01.6, montar a variação sintética em memória com `programaVinil`, `salvarVideo` e `preparar`. Somente no servidor de QA, servir o JSON projetado em `/qa/vinil.json` e reutilizar a página de quadro do build em `/quadro.html`. Chamar este teste no perfil. Não criar rota de produção para depuração.

```python
def testar_quadro_vinil(browser):
    pag = janela(browser, 1080)
    pag.set_viewport_size({"width":1080,"height":1920})
    pag.goto(BASE + "/quadro.html")
    v = pag.request.get(BASE + "/qa/vinil.json").json()
    meta = pag.evaluate("v => window.composicao.preparar(v, [], {})", v)
    assert meta["quadros"] == 180
    def quadro(f):
        pag.evaluate("f => window.composicao.mostrar(f)", f)
        return pag.locator("svg.st-arte-programada").screenshot()
    a = quadro(17)
    assert a != quadro(38)
    quadro(179)
    assert a == quadro(17)
    assert pag.locator("svg.st-arte-programada [href]").count() == 0
    pag.close()
```

- [ ] **2. Confirmar a falha**

Rodar `npm run test:producao`. Esperar `svg.st-arte-programada` está ausente.

- [ ] **3. Implementar o contrato**

Representar as formas com elementos SVG fixos, nunca HTML livre. `viewBox="0 0 1000 1000"`, centro em 500,500, escala uniforme com espaço lateral preservado, cor de fundo do visual. Posicionar o motivo acima da legenda, com dimensão máxima de 78% da menor dimensão e centro vertical a 40% da tela. Aplicar translação, rotação em torno do centro e escala sobre coordenadas locais. Sem propriedades DOM vindas do programa, estilos remotos, links, fontes ou relógio CSS. A legenda continua no caminho normal de `Quadro`. Renderizar primeiro o ramo programado, depois os desenhos legados e as mídias de sempre. Em `quadro.jsx` encaminhar o frame recebido. Só nas cenas com programa usar os limites do mapa de quadros também em pausa e na troca de cena do editor. Reutilizar o mesmo componente para a miniatura parada. Preservar animações reduzidas na interface e reprodução deliberada do filme. Manter `quadro.html`, CSP e isolamento do compositor intactos.

- [ ] **4. Conferir o resultado**

Rodar `npm run test:producao` e `npm run build` e `npm run test:interface`. Comparar a árvore SVG do editor com a do quadro isolado nos frames 0, 17, 89, 90 e 179 no mesmo navegador. A mesma busca gera a mesma imagem. Verificar posicionamento, legenda inteira e forma circular nos três formatos.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- interface/src/telas/estudio/edicao/ArteProgramada.jsx interface/src/telas/estudio/PalcoMontagem.jsx interface/src/telas/estudio/edicao/Proposta.jsx interface/src/telas/estudio/edicao/PreviaRapida.jsx interface/src/telas/estudio/edicao/Cena.jsx interface/src/quadro.jsx interface/src/i18n/catalog.en.json interface/src/i18n/pt-BR.json scripts/qa-interface.mjs scripts/qa-interface.py
git commit -m "Render custom artwork through the shared Cinetic frame component"
```

### Task 5: Permitir que a IA programe a cena na proposta do usuário

**Files:**

- Modificar `server/acoes.js`, `server/conversa.js`, `server/revisaoVideo.js`, `server/ia/index.js`, `server/ia/instrucoes.md`, `server/ia/instrucoes.en.md`, `interface/src/telas/estudio/TrilhaConversa.jsx`, `interface/src/i18n/display.js`, `interface/src/i18n/catalog.en.json`, `interface/src/i18n/pt-BR.json`
- Testar `server/acoes.test.js`, `server/montagemChat.test.js`, `server/mcpEstudio.test.js`

**Interfaces:**

- Consome `schemaPrograma` e `programarCena`. Usar `aplicarPrivada` e `proposta.substituirPlano` de 02.4. A chave `skills` pode permanecer desligada.
- Produz Ação `programar_cena({id:string,cenaId:string,programa:Programa}):{ok,dados?:{cenaId,formas,versao}}`. `versao` vale 1. Apenas o programa validado pode fazer parte do registro local.

- [ ] **1. Escrever o teste que falta**

```js
test("cria uma forma inédita sem permissão de alterar outro vídeo",async()=>{
  const p={id:"novo",cenaId:"c1",programa:programaVinil()};
  const {ads,conversa,turno}=montar(async({agir,ferramentas})=>{
    assert.ok(ferramentas.includes("programar_cena"));
    assert.equal((await agir("programar_cena",p)).ok,false);
    await agir("criar_montagem",{nome:"Vinil",cenas:[{desenho:"circulo"},{desenho:"planeta"}]});
    for (const patch of [{id:"ad-01"},{cenaId:"c3"},{arquivo:"x"},
        {programa:{...p.programa,script:"x"}}])
      assert.equal((await agir("programar_cena",{...p,...patch})).ok,false);
    assert.deepEqual((await agir("programar_cena",p)).dados,{cenaId:"c1",formas:6,versao:1});
  },{recursosProducao:{motion:true}});
  const antes=ads.exportar();
  const m=await turno({texto:"Desenhe um disco de vinil em seis segundos"});
  const [c1,c2]=conversa.lerProposta(m.id).plano.cenas;
  assert.deepEqual(c1.composicao,p.programa);
  assert.equal(c2.desenho,"planeta");
  assert.deepEqual(ads.exportar(),antes);
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test server/acoes.test.js server/montagemChat.test.js server/mcpEstudio.test.js`. Esperar a ferramenta ainda não aparece entre as capacidades permitidas.

- [ ] **3. Implementar o contrato**

Registrar `tipo:rascunho` e esquema fechado. Anunciar o contrato no turno inicial elegível. Validar novamente no despacho o id, a presença da loja privada, a revisão, o modo e a chave. A primeira versão só aceita `id=novo` para introduzir o programa. Compor `programarCena` e o mecanismo privado de 02.4. Interromper na primeira falha sem deixar composição parcial. A resposta pública só menciona a cena e a quantidade de formas. A IA pode consultar os dados geométricos validados da cena privada pelo resumo dedicado de `ver_variacao`, sem carregar mídia nem notas de outras cenas. Limitar a consulta ao id permitido e à proposta. Escrever o exemplo de programa nos guias do provedor em ambos os idiomas. Atualizar o hash do padrão imediatamente anterior conforme 01.4. Se o provedor não comportar o esquema da ação, anunciar apenas as ações suportadas e mostrar o limite.

- [ ] **4. Conferir o resultado**

Rodar `node --test server/acoes.test.js server/montagemChat.test.js server/mcpEstudio.test.js`. Com `motion:true` e `skills:false` o pedido funciona. Com `motion:false`, leitura, seleção alheia ou token vencido, a chamada direta é bloqueada. Recarregar a conversa conserva o programa validado.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- server/acoes.js server/conversa.js server/revisaoVideo.js server/ia/index.js server/ia/instrucoes.md server/ia/instrucoes.en.md interface/src/telas/estudio/TrilhaConversa.jsx interface/src/i18n/display.js interface/src/i18n/catalog.en.json interface/src/i18n/pt-BR.json server/acoes.test.js server/montagemChat.test.js server/mcpEstudio.test.js
git commit -m "Let the selected model author validated motion inside private drafts"
```

### Task 6: Conferir o MP4 real e provar a reversão sem perda dos originais

**Files:**

- Modificar `scripts/qa-interface.mjs`, `scripts/qa-interface.py`, `docs/CINETIC.md`
- Testar `server/programaVisual.test.js`, `server/motores/gravacoes.test.js`, `scripts/qa-cinetic.mjs`, `scripts/qa-grupos.mjs`

**Interfaces:**

- Consome `preparar(ads,id)` e `validarFicha(ficha,pedido)` de `server/motores/plano.js`. `gravacao_real(browser)` de `scripts/qa-interface.py`. `conferir_mp4` de `server/motores/cinetic/conferencia.py`.
- Produz `gravar_vinil(browser) -> None` no QA de gravação real. Reutiliza `npm run test:cinetic` e o perfil de GPU, separado do CI sem placa. Relatório por saída com id, formato, fps, quadros, largura, altura e erro máximo.

- [ ] **1. Escrever o teste que falta**

```js
test("a ficha barra um telefone e uma prévia obsoleta com programa",()=>{
  const ads=criarAdsStore();
  const e=criarPrevia2D(ads,{nome:"Vinil",segundos:6,cenas:[{desenho:"circulo"}]});
  const salvo=salvarVideo(ads,e,false,()=>true);
  const v=ads.variations.get(salvo.id);
  v.montagem=programarCena(v.montagem,"c1",programaVinil());
  const {ficha}=preparar(ads,v.id);
  assert.deepEqual([ficha.quadros,ficha.bloqueios],[180,[]]);
  v.montagem.cenas[0].texto="(11) 99999-0000";
  const nova=preparar(ads,v.id).ficha;
  assert.ok(nova.bloqueios.some(x=>/telefone/i.test(x)));
  assert.throws(()=>validarFicha(nova,{revisaoEdicao:ficha.revisaoEdicao}),e=>e.status===409);
  assert.throws(()=>validarFicha(nova,{revisaoEdicao:nova.revisaoEdicao}),e=>e.status===422);
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test server/programaVisual.test.js server/motores/gravacoes.test.js`. Esperar a ficha rejeita a composição se o leitor estiver incompleto. Se o teste já passar, usar como controle positivo e repetir com uma composição inválida, exigindo bloqueio.

- [ ] **3. Implementar o contrato**

Adicionar ao teste real o exemplo com as duas cenas e duas saídas selecionadas. Enviar pela interface já testada em `gravacao_real`. Conferir na entrega H.264, 30 fps, 180 quadros e as dimensões solicitadas, além do resultado do comparador atual. Inspecionar quadros 0, 17, 89, 90 e 179. Fazer rodada separada em 16:9. Reabrir depois com escrita desligada. Garantir leitura e reprodução de uma entrega anterior e de uma nova, e testar a versão 1.1.0 apenas contra cópia descartável do arquivo. Conferir que a cópia original segue editável e a nova retorna 409 no leitor antigo. Testar `grupo` e `dupla` em seus próprios projetos com os mecanismos atuais.

- [ ] **4. Conferir o resultado**

Rodar `node --test server/programaVisual.test.js server/motores/gravacoes.test.js` e somente na homologação com GPU, `npm run test:cinetic` e depois `npm run test:grupos`. Exigir erro médio absoluto máximo de 9 nas amostras de imagem do conferidor atual, nenhum quadro acima do tempo limite de 15 s e nenhuma exposição de telefone. Teste sem placa fica pendente, nunca marcado como aprovado.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- scripts/qa-interface.mjs scripts/qa-interface.py docs/CINETIC.md server/programaVisual.test.js server/motores/gravacoes.test.js scripts/qa-cinetic.mjs scripts/qa-grupos.mjs
git commit -m "Verify motion exports, privacy checks and backward-compatible reads"
```

### Task 7: Provar autoria em TSX sem abrir execução livre no estúdio

**Files:**

- Criar `scripts/laboratorio/arte-tsx.mjs`, `scripts/laboratorio/arte-tsx.test.mjs`
- Modificar `docs/CINETIC.md`
- Testar `scripts/laboratorio/arte-tsx.test.mjs`

**Interfaces:**

- Consome `typescript` já presente como ferramenta de desenvolvimento. `programaValido`, `avaliarPrograma` e `programaVinil` de 03.1–2.
- Produz `compilarArteTsx(fonte:string):Programa` e `exportarArteTsx(p:Programa):string` em `scripts/laboratorio/arte-tsx.mjs`. Este marco B fica fora do instalador, da API e da primeira demonstração.

- [ ] **1. Escrever o teste que falta**

```js
test("a fonte de autoria tem ida e volta e só descreve geometria",()=>{
  const p=programaVinil();
  assert.deepEqual(compilarArteTsx(exportarArteTsx(p)),p);
  const fonte='<Cena><Disco raio={80} cor="#FF8428"><Chave t={0} x={0} y={0} graus={0} escala={1} alpha={1}/></Disco></Cena>';
  assert.equal(compilarArteTsx(fonte).formas[0].raio,80);
  for(const s of [fonte.replace("{80}","{tamanho()}"),fonte.replace("<Cena>","<Cena {...props}>"),
     fonte.replace("Disco","Imagem"),fonte+fonte,"export default "+fonte,"x".repeat(65537)])
    assert.throws(()=>compilarArteTsx(s));
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test scripts/laboratorio/arte-tsx.test.mjs`. Esperar falta o compilador de autoria.

- [ ] **3. Implementar o contrato**

Ler no máximo 65.536 bytes por documento como árvore TSX usando `ts.createSourceFile`. Reconhecer uma expressão raiz `Cena` sem atributos, uma camada de `Disco`, `Anel`, `Retangulo` ou `Poligono`, e apenas filhos `Chave`. Cor é texto hexadecimal entre aspas. Os demais atributos são literais numéricos decimais entre chaves com sinal negativo opcional. Para `pontos` usar apenas listas literais de pares. Rejeitar erros sintáticos, duplicatas, comentários, espalhamento, instruções, importações, identificadores em valores, funções e elementos desconhecidos. Aplicar os limites do programa antes de devolver os dados. Serializar a fonte canônica a partir da revisão validada, sem precisar armazenar texto executável. Não transpilar nem executar o texto recebido. Usar o módulo apenas no laboratório. Esta entrada, mais restrita que TSX geral, cria um objeto validado. A fonte reaberta vem da versão canônica e preserva as formas, não a formatação de origem. A passagem a um adaptador de produção depende da revisão de custo, isolamento e licença na fase 4.

- [ ] **4. Conferir o resultado**

Rodar `node --test scripts/laboratorio/arte-tsx.test.mjs`. A representação de autoria volta ao programa original sem perda. O estúdio distribuído continua sem compilador TSX ou execução arbitrária.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- scripts/laboratorio/arte-tsx.mjs scripts/laboratorio/arte-tsx.test.mjs docs/CINETIC.md
git commit -m "Prototype constrained TSX authoring as a separate offline compiler test"
```

## Critério de entrega e reversão

Conservar os seis desenhos existentes e controles antigos. Não deixar uma forma provisória no vídeo quando a programação falhar. Avisar que a prévia é parcial, oferecer correção ou descarte do passo e recusar entrega como se a cena estivesse completa. A chave `motion` só controla a escrita. Reverter ao último leitor compatível mantém o projeto disponível. A versão 1.1.0 abre o original anterior à criação da cópia.

### O que o laboratório ainda precisa provar

A autoria em TSX é limitada ao subconjunto descrito acima. Para composição React livre, Canvas, HTML, CSS, Three.js e shaders, tratar execução como outra decisão de arquitetura. Avaliar um processo de render separado com acesso restrito no sistema operacional, sem rede, credenciais, projetos, captura da tela ou DOM do editor. Entrada máxima de parâmetros geométricos e instante. Saída de quadros ou clipe já validado. Exigir limite de tempo, memória, GPU, cancelamento e limpeza em Windows e Linux. Um iframe isolado pode servir à prévia, mas por si só não prova essas restrições. Sem essa evidência, manter os programas de dados e os adaptadores nativos revisados.
