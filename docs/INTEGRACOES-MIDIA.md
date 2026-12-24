# Vídeo e voz no FrameAnything

Em **Configurações → Provedores → Vídeo e voz**, cada conta mostra se há uma credencial local e se a última consulta funcionou. A ação **Verificar** consulta o provedor. **Atualizar** refaz essa consulta. O ícone de ajustes em Vozes ou Higgsfield leva à conta correspondente. Os modelos de conversa continuam no seletor do chat.

## Higgsfield

1. Abra **Estúdio → Higgsfield MCP → Minha conta**. Quando não houver sessão, clique em **Conectar Higgsfield** e autorize o FrameAnything na página oficial. Se a nova janela não abrir, clique em **Abrir login**. Ao terminar, feche essa janela e volte ao estúdio. Nunca cole o endereço de retorno no chat.
2. Escreva a cena. O estúdio filtra os modelos que informam uma duração e uma das proporções oferecidas. O serviço ainda pode restringir uma combinação. O nome **Automático** identifica a escolha do provedor.
3. Clique em **Consultar custo**. Isso envia a descrição ao Higgsfield. Confira o modelo, a duração, o formato, os ajustes do serviço e o valor. **Voltar** encerra a revisão sem gerar. O botão **Gerar por … créditos** faz um pedido de um clipe com a referência daquela cotação.
4. Em **Pedidos neste PC**, use **Consultar pedido**. O estúdio mantém os últimos 60 identificadores e dados básicos do pedido. Quando o provedor devolve um link de saída válido, **Assistir** abre o clipe. Se não houver link, consulte o arquivo na conta. O clipe não entra automaticamente na campanha.
5. Em **Simulação**, o saldo, os modelos e os clipes são exemplos locais. **Levar descrição para Minha conta** transfere o texto para revisão. Essa ação não cria um pedido.

**Desconectar neste PC** remove a sessão e a lista local de pedidos. Os clipes continuam no Higgsfield. Para revogar o acesso no provedor, use as configurações da própria conta.

## ElevenLabs

Abra **Vozes → ElevenLabs** para ver as vozes da conta. O botão de reprodução usa a amostra do catálogo, quando disponível. Os perfis locais continuam disponíveis e usam a voz do navegador para exemplificar o ritmo.

- **Usar voz** grava a escolha no criativo.
- **Narrar** abre a frase com a voz selecionada. **Criar narração** também permite escolher outra voz. Escolha o modelo e confira a fala, com até 2.500 caracteres.
- **Revisar narração** confere o catálogo e prepara a revisão. A fala só segue para o serviço em **Gerar com créditos**. O custo depende da conta, da voz e do modelo. O estúdio não faz uma estimativa em reais.
- **Baixar MP3** guarda o áudio. Baixe antes de gerar outra narração ou sair da tela. O áudio temporário não é incorporado automaticamente à montagem.

### Configurar ou trocar a chave no FrameAnything

1. Abra **Configurações → Provedores → Vídeo e voz** ou **Vozes**. Clique em **Conectar ElevenLabs**.
2. Cole sua chave no campo oculto e clique em **Conectar**. O link [Obter chave na ElevenLabs](https://elevenlabs.io/app/developers/api-keys) abre o painel oficial. Habilite a leitura de vozes. Para narrar, permita também a leitura de modelos e a síntese de fala.
3. Em Configurações, **Trocar chave** permite repetir a verificação. Se a validação falhar, o FrameAnything mantém a chave anterior. O campo sempre abre vazio.

**Desconectar neste PC** apaga a cópia local da chave e desativa o acesso inclusive quando há uma configuração de ambiente anterior. A chave continua válida no provedor.

## Conversa e limites de uso

No modo **Criar**, peça ao chat que prepare uma cena no Higgsfield ou uma narração na ElevenLabs. O estúdio oferece `consultar_integracao` para listar opções e `preparar_midia` para levar a sugestão à tela local. Os modos de leitura não aplicam a sugestão. O chat não tem ferramenta de pagamento, de geração ou de leitura de credenciais.

As confirmações duram até três minutos, só podem ser usadas uma vez e guardam a referência ou o texto no servidor. Se uma operação ficar sem resposta, consulte o histórico no serviço antes de fazer outro pedido. **Simular exportação** e o gerador de exemplos usam dados de demonstração. Para exportar uma montagem salva, use [Gravar MP4](CINETIC.md#gravar-o-vídeo-completo) no estúdio.

## Operação e testes

- Os [adaptadores locais](../server/midia/rotas.js) atendem em `/api/studio/midia`. Em modo de rede, as operações ficam bloqueadas. O gerador antigo continua separado em `/api/studio/higgsfield` para manter os exemplos.
- O [login do Higgsfield](../server/midia/oauthHiggsfield.js) usa o SDK MCP já instalado, um receptor temporário em `127.0.0.1`, estado aleatório, PKCE S256 e renovação de sessão. A [proteção do Windows](../server/midia/cofre.js) cifra as credenciais para o usuário atual em `dados/credenciais`, fora do Git. O estúdio usa [@primno/dpapi 2.0.1](https://github.com/primno/dpapi) e [node-gyp-build](https://github.com/prebuild/node-gyp-build), ambos sob licença MIT com uso comercial permitido e preservação dos respectivos avisos.
- As [consultas de voz](../server/midia/elevenlabs.js) enviam a chave apenas à API da ElevenLabs. O servidor verifica o destino e os bytes das amostras. As ferramentas do [cliente MCP](../server/midia/higgsfield.js) são limitadas a saldo, catálogo, cotação, geração confirmada e estado dos pedidos.
- `npm test` cobre as contas, permissões e tratamento de falhas. `npm run test:interface` usa dados descartáveis e [serviços de teste](../scripts/apoio-midia.mjs). Esses testes não gastam créditos. Uma cotação bem-sucedida não comprova que uma geração paga tenha sido concluída.

### Referências

A integração segue a [entrada do Higgsfield para agentes](https://higgsfield.ai/creator-hub/help-center/integrations/how-do-i-connect-higgsfield-to-ai-agent) e o [fluxo de autorização do MCP](https://modelcontextprotocol.io/specification/latest/basic/authorization). Para voz, as referências são a [pesquisa de vozes](https://elevenlabs.io/docs/api-reference/voices/search), a [consulta de perfil](https://elevenlabs.io/docs/api-reference/user/get) e a [síntese de fala](https://elevenlabs.io/docs/api-reference/text-to-speech/convert) da ElevenLabs. Os menus usam [seletores personalizáveis do navegador](https://developer.chrome.com/blog/a-customizable-select) com alternativa nativa.
