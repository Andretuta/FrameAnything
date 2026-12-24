# Contas e modelos do FrameAnything

Use a engrenagem da barra superior para abrir [Configurações → Provedores](http://127.0.0.1:3000/#/configuracoes). A tela separa os provedores que conseguem editar campanhas daqueles que respondem só em texto. A linha de cada conta mostra a conexão e, quando o programa informa, o plano, a versão e a identificação abreviada. O servidor mascara o e-mail.

## Conectar uma conta

1. Se a conta já aparece na lista, clique em **Conectar**. O FrameAnything verifica o login do programa instalado. Se ele estiver ausente, **Como instalar** abre as instruções do distribuidor.
2. Para um perfil novo, use **Adicionar conta** na página de provedores ou no seletor do chat. Escolha o programa. O Astra fica em **Codex** e o Gemini em **Antigravity**.
3. **Conta deste PC** usa a sessão padrão do programa. **Outra conta** cria uma pasta separada e pede outro login. Codex, Claude, Antigravity e Pi aceitam perfis separados. Confira a origem selecionada antes de continuar. **Salvar sem conectar** permite configurar um perfil e entrar depois.
4. Quando solicitado, conclua o login no programa ou na página oficial. No Codex, também é possível marcar a opção de código em outro dispositivo. Use o código somente na página oficial do ChatGPT. O estúdio aguarda a confirmação e permite cancelar.

O FrameAnything não importa as sessões particulares de outros aplicativos. A conta padrão do programa pode ser compartilhada com eles. Para preservar o login atual durante uma troca, use **Outra conta** quando disponível.

## Gerenciar um perfil

Clique no nome ou na seta da conta para ver os detalhes. Para mudar o nome, a cor de identificação, a contagem de respostas ou o programa usado, edite os campos e clique em **Salvar perfil**. O campo do programa aceita o comando padrão ou uma instalação detectada neste computador. Deixe-o vazio para usar o padrão.

| Controle | Efeito |
| --- | --- |
| Pausar no chat | Retira o perfil da seleção de modelos e do modo automático. Use **Reativar** para voltar. |
| Trocar conta | Solicita um novo login para o perfil. A troca na conta deste PC pode afetar outros aplicativos. |
| Desconectar | Por padrão, desvincula o perfil apenas do FrameAnything e mantém a conversa e os roteiros. Nos programas compatíveis, há uma opção separada para encerrar a sessão no programa. |
| Remover perfil | Retira um perfil adicionado e preserva a pasta local. Para encerrar a sessão, desconecte a conta no programa antes de remover. |
| Verificar conta | Consulta novamente o programa deste perfil. **Verificar conexões** consulta todos os perfis ativos e atualiza o catálogo. |
| Atualizar programa | Pede confirmação antes de iniciar o atualizador oficial em uma instalação compatível. |
| Mostrar a contagem de respostas | Conta respostas bem-sucedidas na conversa atual. O saldo da assinatura é controlado pelo provedor. |

Em **Relatórios externos de uso**, adicione um endereço HTTPS ou local que forneça `usage.total_requests` ou `used` e `limit` em JSON. A consulta é manual, parte do navegador e não envia credenciais. O servidor do relatório precisa permitir a consulta. Os endereços ficam neste navegador.

## Escolher quem responde

No [chat do estúdio](http://127.0.0.1:3000/), clique no botão do modelo junto ao botão de enviar para abrir a janela única **Modelo e raciocínio**. O próprio botão já resume o modelo atual e, quando ativos, o nível de raciocínio, o **Modo rápido** e a permissão **Somente leitura**.

- **No computador (telas largas):** a janela mostra três colunas lado a lado — as marcas e contas à esquerda (**Todas as contas**, **Favoritos**, cada conta conectada e os atalhos para **Provedores** e **Adicionar conta**), a busca e a lista de modelos no centro e os **Ajustes da resposta** à direita.
- **No celular ou em telas estreitas:** a faixa de marcas continua à esquerda e os ajustes de raciocínio e permissão ficam logo abaixo da lista de modelos.
- **Navegação e fechamento:** pesquise por modelo ou conta, filtre por marca ou use a estrela para incluir e remover **Favoritos**. Com a busca em foco, use as setas e **Enter**; **Ctrl+1** a **Ctrl+9** selecionam um dos primeiros nove resultados quando o navegador permite o atalho. Escolher um modelo ou mudar um ajuste mantém a janela aberta para combinar tudo de uma vez; clique em **Concluir** (ou pressione **Esc**) para fechar. A seleção e os favoritos ficam neste navegador.

Dentro da área de **Ajustes da resposta**, aparecem apenas as opções compatíveis com o modelo marcado:

- **Raciocínio** exibe somente os níveis aceitos pelo modelo e a opção **Padrão** (com o valor padrão da conta). Se o modelo não oferecer níveis de raciocínio, vale o padrão da conta. **Modo rápido** aparece quando disponível e pode consumir mais cota da assinatura. Trocar de modelo restaura o raciocínio padrão e desliga o modo rápido.
- **Permissão no estúdio** aparece apenas para contas que editam campanhas. **Editar campanha** habilita as ferramentas do estúdio (a exclusão exige aprovação). **Somente leitura** permite consultas à campanha e à biblioteca, inclusive a escolha de referências, mas bloqueia edições e desativa a revisão visual. Essa restrição continua ativa ao trocar de modelo.
- **Automático** segue a ordem de Claude e Codex nas contas disponíveis e usa o padrão da conta, sem ajustes individuais nem revisão visual. Para usar uma conta específica, escolha um modelo. Se ele falhar ou ficar sem cota, o FrameAnything respeita a escolha e informa o erro.
- Modelos compatíveis exibem o selo **Revisão visual** na lista e no cabeçalho dos ajustes. Veja [como funciona a revisão visual no piloto](MOTORES-OPCIONAIS.md#revisar-a-prévia-com-a-ia).

A IA recebe o contexto da campanha e, ao iniciar uma sessão, até oito mensagens recentes. **Nova conversa** recomeça o histórico. Para voltar de Configurações sem perder o rascunho do chat, use **Voltar ao estúdio**.

## Acompanhar um pedido

O chat mostra o tempo total, o tempo desde o último sinal e a última ação concluída. Abra uma etapa para conferir as consultas e o horário. Alguns conectores também avisam quando estão processando o pedido ou preparando uma ação. O estúdio exibe somente a fase.

Depois de 30 segundos sem novidades, aparece um aviso de espera. Aos 90 segundos, o chat lembra que você pode usar outras telas. Uma perda de conexão tem um aviso separado. O FrameAnything não encerra mais o pedido aos 10 minutos. O provedor ainda pode encerrar a resposta ou atingir sua cota.

Quando o Codex avisa que está tentando restabelecer a conexão, o chat mostra **Reconectando à IA**. Aguarde a conclusão ou use **Parar pedido**. Se a produção parou depois de salvar uma etapa, há duas opções.

- **Retomar rascunho** envia outro pedido com a seleção de IA atual. Se houver uma mensagem na caixa, o botão muda para **Retomar e enviar mensagem**. Confira o texto, os anexos e o modelo antes de enviar.
- **Editar no chat** ou **Comparar proposta** abre o editor. Você pode salvar uma cópia separada sem chamar a IA. Se o ajuste foi interrompido, **Descartar alterações** pede confirmação antes de voltar à prévia anterior.

Se um pedido simples parou antes de criar um rascunho, **Rever pedido** devolve o texto à caixa vazia. Nada é reenviado por esse botão.

## Referências no chat

Claude, Codex e Antigravity recebem a lista de ferramentas permitidas para o pedido. O modelo escolhido pode consultar o índice e abrir as fichas liberadas. Em **Skills de vídeo**, desligue **Deixar a IA escolher skills** para trabalhar sem novas consultas à biblioteca. A opção vale para o pedido atual. Ela preserva o histórico da conversa.

Uma conexão só de texto trabalha com os trechos que você inserir. As instruções pessoais ficam em um campo separado. O índice e as regras das ferramentas são acrescentados pelo estúdio quando se aplicam ao pedido. Veja [como a IA escolhe referências](SKILLS-VIDEO.md). ElevenLabs e Higgsfield são opcionais e exigem confirmação separada para gerar mídia.

## Outros ajustes

- [Instruções da IA](http://127.0.0.1:3000/#/configuracoes/instrucoes) guarda o tom dos roteiros e as orientações comuns. **Restaurar padrão** substitui as instruções salvas.
- [Estúdio e fila](http://127.0.0.1:3000/#/ajustes) permite salvar a proporção de filmagens, animações e clipes de IA para orientar os próximos pedidos de cenas. Os criativos existentes permanecem como estão. A preferência de movimento da interface fica no navegador. A fila atual simula a exportação.

## Integrações

Os links da tabela apontam para as referências técnicas do T3 Code usadas nas conexões. O FrameAnything organiza as telas de acordo com a [especificação visual do projeto](../interface/DESIGN.md).

| Programa | Conexão e catálogo | Chat e revisão visual (piloto) |
| --- | --- | --- |
| [Codex](https://github.com/pingdotgg/t3code/blob/main/apps/server/src/provider/CodexProvider.ts) | Login oficial por navegador ou dispositivo, plano com `account/read`, modelos com `model/list` | `codex exec` com ponte do estúdio, modelo, raciocínio e velocidade. Adaptador de revisão visual por assinatura condicionado ao catálogo (suporte a imagem) e ao conector. |
| [Claude](https://github.com/pingdotgg/t3code/blob/main/apps/server/src/provider/ClaudeAuth.ts) | Claude Code, autenticação oficial e catálogo na inicialização | Modo restrito com ponte do estúdio. O acesso por chave requer configuração explícita do servidor. Adaptador de revisão visual apenas por assinatura, condicionado ao catálogo oficial e ao conector. |
| [Antigravity](https://github.com/pingdotgg/t3code/blob/main/apps/server/src/provider/antigravityAuthSupport.ts) | Conta Google, `agy login --status` e `agy models` | Gemini via ACP com confirmação do modelo e ponte do estúdio. Adaptador de revisão visual por assinatura condicionado ao catálogo e ao suporte a imagem do conector. |
| [OpenCode](https://github.com/pingdotgg/t3code/tree/main/packages/provider-opencode) | O adaptador requer a saída JSON do OpenCode 2. Se houver conta e chave no mesmo serviço, apenas modelos identificados como gratuitos do OpenCode são listados. | Chat comum em texto via ACP, sem ferramentas. Revisão visual exclusivamente para `opencode/nemotron-3.5-super-vl-free` (login OAuth sem chave associada), condicionada ao catálogo e ao conector; pode revisar rascunhos criados com outro provedor. |
| [Kiro](https://github.com/pingdotgg/t3code/tree/main/packages/provider-kiro) | `whoami` e lista de modelos do Kiro CLI | Texto via ACP v3. Sem revisão visual (permanece apenas estrutural). |
| [Pi](https://github.com/pingdotgg/t3code/tree/main/packages/provider-pi) | Use `/login` no Pi. O catálogo é limitado a provedores de assinatura reconhecidos. | Chat comum em texto, sem extensões nem ferramentas. Adaptador de revisão visual condicionado à indicação de imagem no catálogo e ao conector; pode revisar rascunhos criados com outro provedor. |
| [Grok Build](https://github.com/pingdotgg/t3code/tree/main/packages/provider-cursor) | SDK opcional da Cursor. O login gera uma credencial própria do SDK e as mensagens podem consumir créditos do plano. | Texto pelo SDK. Sem revisão visual (permanece apenas estrutural). |
| [Muse Code](https://github.com/pingdotgg/t3code/tree/main/packages/provider-muse) | Requer o programa Muse instalado, sessão verificável e SDK compatível. | Texto pelo SDK. Sem revisão visual (permanece apenas estrutural). |

Os programas ausentes exigem instalação pelo distribuidor. O estado das contas fica em cache por até 30 segundos e os catálogos por até cinco minutos. Cada envio confere o login novamente. Ao expor o servidor na rede, o acesso à IA fica desabilitado.

Os perfis adicionais ficam em `dados/perfis/`, fora do controle de versão. Essa pasta pode conter credenciais gerenciadas pelos programas. Não compartilhe a pasta. Preferências e conversa ficam em `dados/estudio.json`. As licenças e origens estão em [licenças das integrações](../licencas/T3-Code.md).

O estúdio fornece à ponte uma autorização temporária pelo ambiente do processo. O Codex recebe as ações do estúdio diretamente. O teste `scripts/qa-codex.mjs` exercita a versão empacotada com um servidor de respostas local e compara os catálogos direto e interno. Ele também exige uma consulta bem-sucedida à campanha de exemplo. A autenticação externa fica fora do CI.

O servidor valida os dados de cada ação pelo contrato publicado, inclusive campos de cenas e listas. O Codex interrompe o turno ao reportar uma ação externa. OpenCode e Kiro interrompem ao reportar uso de ferramentas. Esses avisos dependem de cada programa. Use apenas programas confiáveis em um computador pessoal.

## Verificação local

`npm test` cobre os fluxos com adaptadores de teste. Não envia mensagens às assinaturas. `npm run lint` valida a sintaxe. `npm run build` compila a interface e `npm start` inicia o FrameAnything em [127.0.0.1:3000](http://127.0.0.1:3000/).
