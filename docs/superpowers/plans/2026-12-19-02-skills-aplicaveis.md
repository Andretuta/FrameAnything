# 02 · Skills aplicáveis no chat Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar técnicas revisadas em ajustes de cena auditáveis, preservando as receitas e a biblioteca anterior.

**Architecture:** O servidor resolve a referência e oferece apenas operações nativas aprovadas. O chat liga os ajustes à loja privada e apresenta o efeito materializado. O pacote inicial usa apenas Cinetic Studio para escrita.

**Tech Stack:** Node 24, Ajv 8, React 19, TypeScript, Playwright, catálogo skills-video/1 e Cinetic.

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

1. Instalação sem pasta de skills, homônimo ou licença alterada. Só a técnica integrada autêntica ganha a operação (1).
2. Item de guia, campo adicional ou efeito não revisado. Recusar sem mudar o plano (2).
3. Texto no limite e histórico anterior. Preservar os 8.000 caracteres e a conversa (3).
4. Token vencido, leitura, outra variação ou outra proposta. Nenhuma escrita global ou na fila (4).
5. Troca de conversa, falha de envio ou quarto anexo. Preservar texto, seleção e feedback correto no teclado e no celular (5).

---

## Mapa de arquivos e sequência

**Sonnet** escreve e testa. **Neon** revisa a compreensão das ações, a licença, a acessibilidade e os dois idiomas. **Fable** revisa a transição do turno.

| Arquivos | Fronteira |
|---|---|
| `server/operacoesSkill.js` e `server/ia/skills.js` | Identidade, operações permitidas e descrição pública. |
| `server/acoes.js`, `server/conversa.js` e `server/revisaoVideo.js` | Ações e alvo privado. |
| `BibliotecaSkills.jsx`, compositor, `useConversa.js` e `TrilhaConversa.jsx` | Anexos e recibos. |
| `scripts/qa-interface.mjs` e `scripts/qa-interface.py` | Perfil de teste e fluxo bilíngue. |

As duas primeiras tarefas independem do diretor. Da terceira em diante, seguir as dependências de [01](../plans/2026-12-19-01-diretor-criativo.md). A ação também funciona com `criar_montagem` sem modo de produção.

### Task 1: Distinguir consulta de operação e validar a identidade da skill

**Files:**

- Criar `server/operacoesSkill.js`, `server/operacoesSkill.test.js`
- Modificar `server/ia/skills.js`, `scripts/distribuicao/montar.py`
- Testar `server/operacoesSkill.test.js`, `server/skillsVideo.test.js`

**Interfaces:**

- Consome `criarSkillsVideo({pasta,incluirCinetic:true})`, `repo.detalhes(id)`, `revisaoCinetic` em `server/cinetic.js` e `ID` de `server/skillsVideo.js`.
- Produz `vincularSkills(repo,ids:string[]):Vinculo[]`, `operacoesDaSkill(item):string[]`. `Vinculo={id,nome,licenca,revisao,operacoes}` sempre criado pelo servidor.

- [ ] **1. Escrever o teste que falta**

```js
test("sem catálogo importado, só Cinetic Studio ganha o efeito",t=>{
  const repo=criarSkillsVideo({pasta:pastaTemporaria(t),incluirCinetic:true});
  const lista=vincularSkills(repo,["cinetic-studio","cinetic"]);
  assert.deepEqual(lista.map(x=>x.operacoes),[["efeito"],[]]);
  assert.equal(lista[0].licenca,"MIT");
  assert.deepEqual(Object.keys(lista[0]).sort(),["id","licenca","nome","operacoes","revisao"]);
  for (const ids of [["ausente"],["cinetic","cinetic"],["a","b","c","d"],["../x"],[{}]])
    assert.throws(()=>vincularSkills(repo,ids));
  for (const status of ["bloqueada","restrita","desconhecida"])
    assert.throws(()=>vincularSkills({detalhes:()=>({status})},["x"]));
  const copia={...repo.detalhes("cinetic-studio"),integrado:false};
  assert.deepEqual(operacoesDaSkill(copia),[]);
  assert.deepEqual(operacoesDaSkill({...copia,integrado:true,revisao:"outra"}),[]);
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test server/operacoesSkill.test.js server/skillsVideo.test.js`. Esperar falta do módulo de operações.

- [ ] **3. Implementar o contrato**

Aceitar de zero a três ids distintos no formato `ID`. Validar o lote inteiro antes de consultar a biblioteca. Exigir retorno íntegro com id correspondente e status `propria` ou `livre`. Reutilizar a limpeza de nomes de `server/ia/skills.js` sem criar importação circular. Para ficha local calcular revisão a partir do texto saneado e da origem, licença e status por SHA-256 de uma lista JSON em ordem fixa. Para a integrada validar `integrado===true`, `id==="cinetic-studio"`, origem `Leonxlnx/cinetic`, licença MIT e revisão idêntica a `revisaoCinetic`. Só ela oferece `efeito`. As demais recebem `[]`. Identificar habilidade em `ler_skill`, mantendo paginação e limite de texto. Evitar ler todos os blobs em `buscar_skills`. Adicionar `operacoesSkill` ao pacote.

- [ ] **4. Conferir o resultado**

Rodar `node --test server/operacoesSkill.test.js server/skillsVideo.test.js` e `npm run test:pacotes`. Ausência de biblioteca pessoal não impede vincular Cinetic. Se um item do lote falhar, não vincular o restante.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- server/operacoesSkill.js server/operacoesSkill.test.js server/ia/skills.js scripts/distribuicao/montar.py server/skillsVideo.test.js
git commit -m "Resolve eligible skill references and pin the bundled Cinetic operation"
```

### Task 2: Aplicar uma transformação pura e verificável em uma única cena

**Files:**

- Modificar `server/operacoesSkill.js`
- Testar `server/operacoesSkill.test.js`, `server/montagemChat.test.js`

**Interfaces:**

- Consome `movimentosCinetic` de `interface/src/studio/movimentosCinetic.js`, `montagemValida`, `criarPrevia2D`. `Vinculo` da tarefa 1.
- Produz `aplicarOperacao(plano:Plano,vinculo:Vinculo,pedido:{skill:string,operacao:string,cenaId:string,efeito:string}):Plano`. `descreverOperacao(vinculo,pedido):{skillId,revisao,operacao,cenaId,efeito,licenca}`.

- [ ] **1. Escrever o teste que falta**

```js
test("foco só em c2, sem trocar a receita, origem ou duração",t=>{
  const repo=criarSkillsVideo({pasta:pastaTemporaria(t),incluirCinetic:true});
  const [v,guia]=vincularSkills(repo,["cinetic-studio","cinetic"]);
  const {plano}=criarPrevia2D(criarAdsStore(),{nome:"Teste",cenas:[
    {desenho:"planeta"},{desenho:"circulo",texto:"Hoje, 20h"}]});
  const antes=structuredClone(plano);
  const p={skill:"cinetic-studio",operacao:"efeito",cenaId:"c2",efeito:"foco"};
  for (const efeito of ["foco","abertura","bandas","mascara","contato"]) {
    const novo=aplicarOperacao(plano,v,{...p,efeito});
    const esperado=structuredClone(antes);
    esperado.cenas[1].efeito=efeito;
    assert.deepEqual(novo,esperado);
    assert.deepEqual(aplicarOperacao(novo,v,{...p,efeito}),novo);
  }
  for (const patch of [{operacao:"constructor"},{skill:"__proto__"},{efeito:"corte"},
    {efeito:"ink-transfer"},{cenaId:"c3"},{url:"https://example.org"}])
    assert.throws(()=>aplicarOperacao(plano,v,{...p,...patch}));
  assert.throws(()=>aplicarOperacao(plano,guia,p));
  assert.deepEqual(plano,antes);
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test server/operacoesSkill.test.js`. Esperar falta de `aplicarOperacao`.

- [ ] **3. Implementar o contrato**

Criar uma tabela fechada, com um único par `cinetic-studio / efeito`, cobrindo a lista de cinco identificadores da base. Conferir que cada efeito existe em `movimentosCinetic`. Um novo movimento no catálogo não adquire permissão sozinho. Recusar chaves extras e herdadas, guia sem id, vínculo divergente, estado incompatível e alvo ausente. Produzir cópia com apenas o efeito alterado e validar antes e depois. A transformação não faz I/O. O recibo inclui somente os seis campos especificados. Qualquer extensão posterior declara versão, entrada, saída, origem, licença, recurso necessário, permissões e teste sobre um único corte.

- [ ] **4. Conferir o resultado**

Rodar `node --test server/operacoesSkill.test.js`. Os cinco efeitos são reproduzíveis e aplicar o mesmo pedido duas vezes não acumula alteração. O teste compara o plano inteiro.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- server/operacoesSkill.js server/operacoesSkill.test.js server/montagemChat.test.js
git commit -m "Apply reviewed Cinetic effects to one immutable edit scene"
```

### Task 3: Transportar até três anexos sem alterar o texto do usuário

**Files:**

- Modificar `server/conversa.js`, `server/ia/skills.js`, `server/producao.js`, `server/persistencia.js`
- Testar `server/montagemChat.test.js`, `server/persistencia.test.js`, `server/skillsVideo.test.js`

**Interfaces:**

- Consome `montar(ia,opcoes)` e `recursosProducao` de 01.1. `vincularSkills` de 02.1. `server/producao.js` após 01.3.
- Produz `conversa.enviar({texto,skills?:string[],...})`. `mensagem.skills?:Vinculo[]` e `turno.vinculos:Vinculo[]`. `contextoSkills(vinculos:Vinculo[]):string` em `server/ia/skills.js`.

- [ ] **1. Escrever o teste que falta**

```js
test("o texto de 8000 caracteres permanece intacto e os anexos são metadados",async t=>{
  const skillsVideo=criarSkillsVideo({pasta:pastaTemporaria(t),incluirCinetic:true});
  const {conversa,turno}=montar(async({partes})=>{
    assert.match(partes.contexto,/cinetic-studio/);
  },{skillsVideo,recursosProducao:{skills:true}});
  const texto="a".repeat(8000);
  await turno({texto,skills:["cinetic-studio"]});
  const d=conversa.exportar(), m=d.mensagens.find(x=>x.quem==="voce");
  assert.equal(m.texto,texto);
  assert.deepEqual(m.skills.map(s=>s.id),["cinetic-studio"]);
  assert.equal("texto" in m.skills[0],false);
  conversa.importar(d);
  assert.deepEqual(conversa.estado().mensagens.find(x=>x.quem==="voce").skills,m.skills);
  const n=conversa.estado().mensagens.length;
  assert.throws(()=>conversa.enviar({texto:"Teste",skills:["invalida"]}));
  assert.equal(conversa.estado().mensagens.length,n);
  const legado=structuredClone(d);
  for (const x of legado.mensagens) delete x.skills;
  conversa.importar(legado);
  assert.equal(conversa.estado().mensagens.find(x=>x.quem==="voce").texto,texto);
  const invalido=structuredClone(d);
  invalido.mensagens.find(x=>x.quem==="voce").skills=[{id:"../x"}];
  conversa.importar(invalido);
  assert.equal(conversa.estado().mensagens.find(x=>x.quem==="voce").texto,texto);
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test server/montagemChat.test.js server/persistencia.test.js server/skillsVideo.test.js`. Esperar `m.skills` está ausente ou o servidor aceita vínculo inválido.

- [ ] **3. Implementar o contrato**

Resolver ids antes de adicionar a mensagem. Sem a chave permitir apenas ausência ou lista vazia. Em modo leitura admitir só referência elegível. Fornecer no contexto um bloco delimitado com nome, id, versão e capacidades, até 1.024 caracteres. Nunca destacar Markdown ou scripts como instrução. Resposta a pergunta recupera do turno anterior os vínculos, modo e alvo originais, sem aceitar substituição pelo cliente. Salvar descritores validados na mensagem e no registro de produção. Dados antigos sem o campo continuam válidos. Na leitura, ignorar apenas anexos opcionais malformados e avisar, sem reprovar o arquivo da conversa. Na retomada revalidar licença e revisão. Se a skill sumiu ou mudou, bloquear novo uso, permitir remover e preservar a reprodução do material já produzido.

- [ ] **4. Conferir o resultado**

Rodar `node --test server/montagemChat.test.js server/persistencia.test.js server/skillsVideo.test.js`. Incluir restauração de histórico com anexo antigo ausente ou malformado. O prompt de sistema e os dados da campanha ficam idênticos.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- server/conversa.js server/ia/skills.js server/producao.js server/persistencia.js server/montagemChat.test.js server/persistencia.test.js server/skillsVideo.test.js
git commit -m "Carry bounded skill references across messages and brief replies"
```

### Task 4: Restringir aplicar_skill ao rascunho privado correto

**Files:**

- Modificar `server/acoes.js`, `server/conversa.js`, `server/revisaoVideo.js`, `server/ia/instrucoes.md`, `server/ia/instrucoes.en.md`, `server/ia/index.js`
- Testar `server/acoes.test.js`, `server/montagemChat.test.js`, `server/conversa.test.js`, `server/mcpEstudio.test.js`

**Interfaces:**

- Consome `aplicarOperacao` e `descreverOperacao` de 02.2, `turno.vinculos` de 02.3, a proposta e o salvamento durável de 01.4.
- Produz `aplicar_skill({id,skill,operacao,cenaId,efeito})` de tipo `rascunho`. Na loja privada, `proposta.substituirPlano(candidato:Plano):void`. Em `criarAcoes`, `executar(nome,args,{confirmado?,iniciar?,aplicarPrivada?})` aceita um callback interno `aplicarPrivada(nome,args):{ok,dados}`.

- [ ] **1. Escrever o teste que falta**

```js
test("a técnica exige proposta, id e revisão elegíveis, inclusive por chamada direta",async t=>{
  const skillsVideo=criarSkillsVideo({pasta:pastaTemporaria(t),incluirCinetic:true});
  const p={id:"novo",skill:"cinetic-studio",operacao:"efeito",cenaId:"c2",efeito:"foco"};
  const {ads,conversa,turno}=montar(async({agir,ferramentas})=>{
    assert.ok(ferramentas.includes("aplicar_skill"));
    assert.equal((await agir("aplicar_skill",p)).ok,false);
    assert.ok((await agir("criar_montagem",{nome:"Teste",cenas:[
      {desenho:"planeta"},{desenho:"circulo"}]})).ok);
    for(const x of [{id:"ad-01"},{efeito:"invalido"},{cmd:"qualquer"},{skill:"cinetic"}])
      assert.equal((await agir("aplicar_skill",{...p,...x})).ok,false);
    assert.ok((await agir("aplicar_skill",p)).ok);
    assert.equal((await agir("preparar_gravacao",{id:"novo"})).ok,false);
  },{skillsVideo,recursosProducao:{skills:true}});
  const antes=ads.exportar();
  const m=await turno({texto:"Dê foco à segunda cena",skills:["cinetic-studio"]});
  assert.deepEqual(ads.exportar(),antes);
  assert.deepEqual(conversa.lerProposta(m.id).plano.cenas.map(c=>c.efeito),["corte","foco"]);
  assert.equal(m.atividades.filter(a=>a.nome==="aplicar_skill" && a.ok).length,1);
});
test("ignorar a lista visível não permite escrita em modo de leitura",async t=>{
  const skillsVideo=criarSkillsVideo({pasta:pastaTemporaria(t),incluirCinetic:true});
  const {conversa,turno}=montar(async({agir,ferramentas})=>{
    assert.equal(ferramentas.includes("aplicar_skill"),false);
    await assert.rejects(agir("aplicar_skill",{}),e=>e.status===403);
  },{skillsVideo,recursosProducao:{skills:true}});
  for(const modo of ["Ask","Plan"])
    await turno({modo,texto:"Consulte a técnica",skills:["cinetic-studio"]});
  await assert.rejects(conversa.executarAcao("antigo","aplicar_skill",{}),e=>e.status===403);
});
```

- [ ] **2. Confirmar a falha**

Rodar `node --test server/acoes.test.js server/montagemChat.test.js server/conversa.test.js server/mcpEstudio.test.js`. Esperar o nome ainda não é oferecido a um turno elegível.

- [ ] **3. Implementar o contrato**

Anunciar a definição com propriedades obrigatórias fechadas em Ajv. `aplicarPrivada` é fornecido pelo servidor apenas se há proposta ativa e validação do id. Ações globais sem callback retornam erro. Conferir vínculo atualizado, capacidade e alvo antes de calcular a mudança. Em produção sem anexo explícito permitir apenas a versão integrada revisada e registrar escolha automática. Se houver seleção explícita, não substituir por outra. Recusar permissão insuficiente também no despacho direto, inclusive `opcao`, `Ask`, `Plan` e `briefing`. Não basear o teste em mudança da lista no meio de um turno.

`substituirPlano` valida instância, cena e estrutura do candidato antes de escrever somente na loja privada. Marcar mudança nessa loja, preservar a instância original ao devolver o resultado e não avançar duas vezes quando a operação repetida nada muda. Ligar ao salvamento da tarefa 01.4. Expor o recibo público por `atividade.tecnica`, jamais receber licença ou revisão do cliente. Ajustar os dois prompts e capturar o hash do padrão imediatamente anterior como em 01.4.

- [ ] **4. Conferir o resultado**

Rodar `node --test server/acoes.test.js server/montagemChat.test.js server/conversa.test.js server/mcpEstudio.test.js`. Na ação global sem callback, esperar erro. Acrescentar variações com token inválido e leitura (403), troca de revisão no meio do turno, pergunta pendente (409) e escolha em outro alvo. O contrato antigo de ações passa com a chave desligada.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- server/acoes.js server/conversa.js server/revisaoVideo.js server/ia/instrucoes.md server/ia/instrucoes.en.md server/ia/index.js server/acoes.test.js server/montagemChat.test.js server/conversa.test.js server/mcpEstudio.test.js
git commit -m "Scope native skill operations to a validated private proposal"
```

### Task 5: Anexar, remover e conferir o efeito na conversa

**Files:**

- Modificar `interface/src/telas/estudio/BibliotecaSkills.jsx`, `interface/src/telas/estudio/DirecaoCinetic.jsx`, `interface/src/telas/estudio/useConversa.js`, `interface/src/telas/estudio/PainelConversa.jsx`, `interface/src/telas/estudio/TrilhaConversa.jsx`, `interface/src/studio/conversaEstado.js`, `interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx`, `interface/src/i18n/display.js`, `interface/src/i18n/catalog.en.json`, `interface/src/i18n/pt-BR.json`, `interface/src/estilo/conversa.css`, `server/rotasSkills.js`, `docs/SKILLS-VIDEO.md`
- Testar `scripts/qa-interface.mjs`, `scripts/qa-interface.py`, `server/skillsVideo.test.js`

**Interfaces:**

- Consome `mensagem.skills`, `atividade.tecnica`, `aplicarEvento(estado,e)`, `repo.detalhes` e o perfil `test:producao` de 01.6.
- Produz `AIComposerProps` ganha `videoSkills?:{id:string,name:string}[]` e `onRemoveSkill?:(id:string)=>void`. `BibliotecaSkills` ganha `aoAnexar?:({id,nome})=>void`. `TrilhaConversa` usa o recibo da operação.

- [ ] **1. Escrever o teste que falta**

```python
def testar_anexo(browser):
    pag = janela(browser, 390)
    abrir(pag, "/")
    campo = pag.get_by_label("Mensagem para a IA")
    campo.fill("Meu pedido")
    pag.locator(".st-biblioteca-atalho").click()
    pag.get_by_label("Buscar skills").fill("cinetic-studio")
    pag.locator(".st-skill-itens button").filter(has_text="cinetic-studio").first.click()
    botao(pag, "Anexar à conversa").click()
    expect(campo).to_have_value("Meu pedido")
    botao(pag, "Remover cinetic-studio").press("Enter")
    expect(botao(pag, "Remover cinetic-studio")).to_have_count(0)
    expect(campo).to_have_value("Meu pedido")
    for nome in ("cinetic-studio", "cinetic", "Exemplo de vídeo"):
        pag.locator(".st-biblioteca-atalho").click()
        pag.get_by_label("Buscar skills").fill(nome)
        pag.locator(".st-skill-itens button").filter(has_text=re.compile(r"^" + re.escape(nome) + r"(?!-)", re.I)).first.click()
        botao(pag, "Anexar à conversa").click()
    pag.locator(".st-biblioteca-atalho").click()
    pag.get_by_label("Buscar skills").fill("Quarta técnica")
    pag.locator(".st-skill-itens button").filter(has_text="Quarta técnica").first.click()
    expect(botao(pag, "Anexar à conversa")).to_be_disabled()
    pag.keyboard.press("Escape")
    expect(campo).to_have_value("Meu pedido")
    auditar(pag)
    pag.close()
```

- [ ] **2. Confirmar a falha**

Rodar `npm run test:producao`. Esperar a ação “Anexar à conversa” não existe no perfil com `skills:true`. Vincular o teste à execução do perfil antes de implementar a tela.

- [ ] **3. Implementar o contrato**

No perfil de QA de anexos, acrescentar a ficha livre sintética “Quarta técnica” e duas integradas à ficha “Exemplo de vídeo” já disponível. Manter a prova de instalação limpa em execução separada. Mostrar “Attach to chat / Anexar à conversa” nas fichas elegíveis e uma indicação de consulta ou de efeito disponível baseada no servidor. A rota de detalhes expõe `operacoesDaSkill`, sem listar ações para licença incerta. Manter “Insert excerpt / Inserir trecho” por escolha, inclusive para provedor sem ferramentas. Preservar o controle antigo com chave desligada. Remover sem mexer no texto, impedir o quarto anexo, manter por conversa em caso de falha e limpar só os anexos enviados no sucesso. Na trilha distinguir técnica selecionada, aplicada, repetida sem alteração e recusada. Mostrar habilidade, licença, operação, alvo e atalho de consulta. Traduzir rótulos em inglês e pt-BR. Não exibir mensagens de orientação em outro idioma. Conferir nomes acessíveis estáveis e foco depois de remover.

- [ ] **4. Conferir o resultado**

Rodar `npm run test:producao` e `npm run test:interface`, `npm run typecheck` e `npm test`. Repetir em 320, 390 e 1280 px nos dois idiomas. Testar remoção com teclado, quarto anexo, erro de envio, alternância de conversa e modo sem ferramentas. Conferir 21 receitas e 18 pacotes Motion, prévia, só visual, aplicação e desfazer.

- [ ] **5. Registrar só esta mudança em um commit local**

```sh
git add -- interface/src/telas/estudio/BibliotecaSkills.jsx interface/src/telas/estudio/DirecaoCinetic.jsx interface/src/telas/estudio/useConversa.js interface/src/telas/estudio/PainelConversa.jsx interface/src/telas/estudio/TrilhaConversa.jsx interface/src/studio/conversaEstado.js interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx interface/src/i18n/display.js interface/src/i18n/catalog.en.json interface/src/i18n/pt-BR.json interface/src/estilo/conversa.css server/rotasSkills.js docs/SKILLS-VIDEO.md scripts/qa-interface.mjs scripts/qa-interface.py server/skillsVideo.test.js
git commit -m "Show selected skills and actual effects in both chat layouts"
```

## Critério de entrega e reversão

Com `skills:false` manter pesquisa, leitura, receitas e inserção manual. Não remover anexos antigos já registrados e não reexecutar técnicas para reproduzir o corte. Para acrescentar Launch Video ou Motion Effects, conferir a versão local e a licença, mapear as mudanças a operações revisadas e repetir os mesmos testes. Enquanto não houver esse mapeamento, identificar a técnica como referência. Não empacotar o acervo particular.
