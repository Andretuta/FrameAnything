# 04 · Escolha de skills pela IA conectada

Plano de execução que complementa [02 · Skills aplicáveis](2026-12-19-02-skills-aplicaveis.md).

O usuário descreve a intenção. A IA conectada avalia quais referências ajudam, decide a composição e usa as ferramentas que o estúdio liberou. O mesmo pedido pode ter soluções distintas. O motor conserva a prévia editável e a exportação existente.

## Global Constraints

- Manter um único turno e o modelo escolhido pela pessoa. Evitar chamadas auxiliares a outras contas.
- Funcionar no chat local com suporte a ferramentas, incluindo o modo comum. Preservar a opção de anexar até três referências e remover a seleção. Respeitar o modo de leitura.
- Separar a lista de ferramentas do turno, o índice de nomes do catálogo e as fichas lidas sob demanda. Conteúdo externo permanece dado de consulta, sem execução.
- Manter a escolha de referência independente da permissão de aplicar efeitos. Toda alteração usa as permissões e as confirmações existentes.
- Manter ElevenLabs e Higgsfield opcionais. Nenhuma busca ou escolha deve chamar os serviços de mídia.
- Preservar as chaves experimentais, o texto personalizado de até 8.000 caracteres, os projetos anteriores e a proteção dos vídeos de grupo. Manter a distribuição sem dependências extras.
- Usar apenas dados sintéticos nos testes automatizados. Sem envio, publicação ou uso de contas reais como parte da suíte.

## Review Focus

1. Um resultado de busca, uma leitura de guia ou o turno anterior não comprovam a consulta da ficha nesta mensagem.
2. A cada turno, o prompt e a ponte devem refletir os mesmos limites, inclusive na retomada e na falta de ferramentas.
3. Um recibo de escolha descreve o uso planejado. Só uma ação confirmada permite mostrar uma alteração efetiva.
4. A ausência de uma boa referência permite seguir a partir do pedido. Nenhum assunto ou palavra do pedido escolhe uma skill no servidor.

### Task 1: Registrar a escolha de referências lidas

A cargo do Sonnet, no servidor.

- [x] Exercitar primeiro a tentativa de selecionar uma skill sem ler, uma alterada ou uma que saiu da lista de anexos.
- [x] Integrar `selecionar_skills({escolhas:[{id,uso}]})` com `buscar_skills` e `ler_skill` em `server/ia/skills.js`, `server/acoes.js`, `server/conversa.js` e `server/revisaoVideo.js`.
- [x] Validar de uma a três referências por turno. Revalidar identidade e licença. Emitir somente nome, id, revisão, licença e uso previsto. Proteger recarga e histórico.
- [x] Conferir `node --test server/montagemChat.test.js server/operacoesSkill.test.js server/persistencia.test.js` e os novos testes.

### Task 2: Orientar a IA e apresentar as ferramentas disponíveis

Coordenação e integração do prompt. O Helium confere o caminho da instalação limpa.

- [x] Testar prompt real dos adaptadores simulados nos dois idiomas com e sem anexos, um provedor de texto e o modo de leitura.
- [x] Atualizar `server/ia/index.js` e `server/ia/skills.js`. Apresentar as capacidades efetivas e guiar a pesquisa pelo pedido. Diferenciar orientação criativa, operação nativa e ações que exigem confirmação.
- [x] Verificar a lista de ações da ponte e as fichas recuperáveis em uma instalação com apenas o acervo distribuído.
- [x] Rodar `node --test server/ia/rodar.test.js server/ia/perfis.test.js server/cinetic.test.js server/mcpEstudio.test.js`.

### Task 3: Mostrar no chat o que a IA escolheu

Neon implementa a trilha. A coordenação confere o percurso inteiro.

- [x] Em `TrilhaConversa.jsx` e no catálogo de idiomas, apresentar o nome da skill, a origem da escolha e a decisão criativa. Abrir a ficha por teclado. Preservar os recibos antigos.
- [x] Em `scripts/qa-interface.mjs` e `scripts/qa_producao.py`, verificar uma seleção autônoma no chat comum, uma seleção manual, uma recarga e um efeito realmente aplicado.
- [x] Rodar `npm run test:producao` e verificar 320, 390 e 1280 px nos dois idiomas.

### Task 4: Finalizar e verificar

- [x] Atualizar a documentação para a instalação limpa e o piloto. Conferir a diferença entre biblioteca local e distribuída.
- [x] Rodar testes Node 24, lint, tipos, compilação, interface, desempenho e distribuição no Windows. Verificar a inicialização instalada e portátil com diretórios temporários.
- [x] Revisar o conjunto com o Fable e corrigir desvios comprovados. Manter as alterações no ramo local.
