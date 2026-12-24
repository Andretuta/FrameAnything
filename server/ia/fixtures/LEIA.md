# Eventos dos programas instalados

As quatro amostras originais de turno e retomada usam Claude Code 2.1.346 e Codex 0.177.3 no Windows. Os dois executáveis reais
abriram a ponte e chamaram `ver_estado`. Um servidor de teste em 127.0.0.1 forneceu as respostas
“pronto” e “ok” com credenciais fictícias, perfis temporários e sem usar assinaturas.
A segunda execução de cada programa retomou a sessão da primeira. Estes arquivos comprovam o
formato dos eventos das CLIs, sem atestar a disponibilidade dos provedores ou a qualidade do modelo.

Uma verificação posterior com as duas assinaturas confirmou a chamada de `ver_estado`, o
identificador de sessão preservado na retomada e as respostas “pronto.” e “ok.”. O diagnóstico
agora aceita ponto ou exclamação ao final da palavra e usa o mesmo leitor do chat.

O arquivo `codex-andamento.jsonl` reproduz a sequência observada na consulta real. O identificador
e o texto de andamento foram substituídos e os dados da ferramenta foram omitidos. O Codex
enviou uma mensagem `commentary` antes de consultar a campanha e uma `final_answer` depois.
O painel mostra o andamento ao vivo e guarda a resposta final no histórico.

Os exemplos guardam só campos de protocolo. Os identificadores foram substituídos, os dados
da máquina e da campanha foram descartados. Os erros são exercitados com dados sintéticos.

| Programa | Sessão | Texto | Fim | Falha |
|---|---|---|---|---|
| Claude Code | system.init, session_id | stream_event, event.delta.text | result, result | result com is_error |
| Codex | thread.started, thread_id | item.completed de agent_message, item.text | turn.completed | turn.failed, error ou mcp_tool_call com status failed |

O Codex recusou a chamada no modo padrão sem interação. Autorizar apenas as ferramentas
do servidor `estudio` funcionou. A pasta de instruções delimita a raiz para evitar carregar
as regras de programação do repositório. O Claude em modo restrito manteve só as nove
ferramentas do estúdio. O modo de segurança desativaria também a ponte.

O diagnóstico opcional `node server/ia/sondar.js claude --usar-cota` ou
`node server/ia/sondar.js codex --usar-cota` usa dois turnos reais da assinatura escolhida.
Só execute com autorização. As amostras de diagnóstico ficam em `dados/sondagem`, fora do Git.
