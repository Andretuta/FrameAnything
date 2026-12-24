# Conversa com IA dentro do estúdio (projeto 1 de 3) — desenho

Data: 2026-12-14 · Estado: **escrito a pedido do dono para acompanhar o plano; ainda não aprovado linha a linha por ele.**
Plano que implementa este desenho: `docs/superpowers/plans/2026-12-14-conversa-ia-no-estudio.md`.

## Para quê

O dono (criador de conteúdo, não programador) quer comandar o AdStudio Local conversando com uma IA
**dentro do próprio estúdio**. Nas palavras dele, o estúdio precisa ter: "um conjunto de roteiros e mostrador
visual do que a IA está fazendo para ir acompanhando, e a capacidade de conseguir mexer na própria aplicação
através de tools internas", com "tudo sendo comandado pela IA".

Hoje nada disso existe: o lote de roteiros é texto fixo de moto, as "conexões" são de mentira, o estado some
quando o servidor reinicia e não há conversa. O PANDORA original (mesmo repositório, em Python) tem as duas
metades separadas e nunca juntou: a conversa de dentro do programa só sugere botões
(`pandora/nucleo/servidor/rotas_chat.py`), e o controle completo só existe para uma IA de fora
(`pandora/nucleo/servidor/mcp.py`). Este projeto junta as duas no estúdio novo (Node).

Este é o primeiro de três projetos, na ordem que o dono escolheu: **conversa, depois vídeo, depois busca**.

## O que o dono decidiu (palavras dele)

1. A IA mora **no estúdio**, não numa ferramenta de fora.
2. Caminho: "chama claude code e codex", e a ligação tem que ser "não só com api mas com a conta oauth",
   com "uma configuração similar ao que o t3 code tem de oauth com as CLI e ter o systemprompt delas e tudo
   ajeitado".
3. Os problemas críticos da revisão de 14/12 não seriam consertados na hora ("Nada agora"): entram neste plano.
4. Ordem dos projetos: "Chat, depois vídeo, depois busca".
5. Rust: não agora (o estudo de tempos mostrou que não compensa em nenhuma parte).

## Objetivos

- Uma conversa fixa ao lado de todas as telas, em português, com a resposta aparecendo enquanto é escrita.
- A IA opera o estúdio por **ações internas** (uma lista só, no servidor): ler o estado, escrever um conjunto
  de roteiros, editar variações, corrigir bloqueios, mudar a campanha, abrir uma tela.
- **Mostrador ao vivo**: cada ação aparece na conversa no momento em que começa ("Escrevendo 5 roteiros…"),
  com o resultado (feito, erro, esperando aprovação), e a tela aberta se atualiza sozinha.
- **Cérebro = as CLIs oficiais deste PC** (Claude Code e Codex), usando o login que cada uma já tem
  (assinatura ou chave). Uma tela "IAs deste PC" mostra se cada uma está instalada e logada, deixa escolher
  modelo, esforço e qual vem primeiro, e guarda as instruções da IA do estúdio.
- O trabalho não se perde: campanha, variações, conversa e ajustes ficam em disco.
- Fechar os quatro críticos da revisão: servidor aberto na rede, dados pessoais no repositório público,
  editor que perde edições, simulação apresentada como coisa real.

## Fora deste projeto (não fazer)

- Render de verdade (MP4) e vídeo modular: projeto 2. O render continua sendo simulação, agora com selo.
- Buscador de vídeos (Agent Reach, OpenCLI, yt-dlp para X, YouTube, Reddit): projeto 3.
- 9Router, Gemini, Antigravity, Copilot, Ollama e qualquer outra IA além das duas CLIs.
- Várias campanhas ao mesmo tempo (o estúdio continua com uma).
- Enviar ao GitHub, tornar o repositório privado, reescrever o histórico: só com o "sim" do dono.
- Os itens "importantes" da revisão que não tocam na conversa (NaN no Gate 4, UTM, falso positivo de caixa
  alta, fontes do Google, limpeza de CSS antigo): ficam anotados para depois.

## O que seria fracasso mesmo funcionando

- A IA dizer que fez algo que não fez. Toda resposta de ação diz o que aconteceu de verdade.
- O estúdio guardar, ler ou repassar o login/token da assinatura. O login é da CLI oficial, sempre.
- Gastar a cota do dono sem ele pedir (por exemplo: a CLI usar uma chave de API paga em silêncio, ou alguém
  na rede local disparar a IA).
- Uma ação da IA apagar algo sem o dono poder voltar atrás.
- Quebrar as regras de "não regredir" do estúdio (nomes neutros, Vite sem WebSocket, chaves só no servidor).

## Caminhos considerados

1. **CLIs oficiais como cérebro, ligadas a um registro único de ações** (escolhido). O servidor do estúdio
   chama `claude -p` e `codex exec` como processos, e cada CLI enxerga as ações do estúdio por um servidor
   MCP local. Usa a assinatura que o dono já paga, sem o estúdio tocar no token; as duas CLIs trazem o próprio
   laço de agente, memória de sessão e instruções de sistema. Custo: depende do formato de saída de dois
   programas de terceiros (por isso há uma sondagem com amostra real antes dos adaptadores).
2. Laço de agente próprio com chave de API. Controle total, mas cobra por uso além da assinatura e o dono
   pediu explicitamente a conta, não só a API.
3. Uma chamada por mensagem que devolve um plano de botões (jeito do PANDORA original). Simples, mas a IA só
   sugere; não atende "tudo sendo comandado pela IA".

O 9Router foi descartado: ele guarda e renova tokens de assinatura por conta própria, o que os termos da
Anthropic e do Google vetam para aplicativos de terceiros.

## Como funciona

```
 navegador (React)                      servidor do estúdio (Express, só 127.0.0.1)
 ┌───────────────────────┐  POST /api/studio/chat        ┌────────────────────────────┐
 │ telas do estúdio      │ ────────────────────────────▶ │ conversa (um turno por vez) │
 │ + painel da conversa  │ ◀──── eventos ao vivo (SSE) ── │  cópia de segurança do estado│
 └───────────────────────┘                               └──────────┬─────────────────┘
                                                          abre o processo da CLI │
                                                          ┌─────────▼──────────┐
                                                          │ claude -p / codex   │  (login da própria CLI)
                                                          └─────────┬──────────┘
                                                    MCP por stdio   │
                                                          ┌─────────▼──────────┐   POST /api/studio/acoes/<nome>
                                                          │ server/mcpEstudio.js│ ─────────────────────────▶ ações → estado
                                                          └────────────────────┘   (com a senha do turno)
```

- **Ações** (`server/acoes.js`): lista única. Três tipos: *leitura* (roda direto), *edição* (roda direto e
  entra no desfazer do turno) e *confirmar* (não roda: vira um pedido que o dono aprova ou recusa na tela).
  Toda resposta traz `proximo_passo` e, quando há, `armadilhas` (ideia do PANDORA original).
- **Turno**: uma mensagem do dono abre um turno. Só um por vez. Cada turno tem uma senha aleatória; a ponte
  MCP só consegue chamar ações com a senha do turno em andamento.
- **Desfazer**: antes do turno o servidor guarda uma cópia do estado. "Desfazer esta resposta" volta essa
  cópia. Vale só para a última resposta e some se o dono editar à mão depois (para não apagar o trabalho dele).
- **Queda de uma IA**: se a primeira da ordem não está instalada, não está logada ou ficou sem cota, e ainda
  não fez nenhuma ação naquele turno, o estúdio tenta a seguinte e avisa na conversa.
- **Conta x chave**: por padrão o estúdio abre a CLI sem as variáveis de chave de API no ambiente, para ela
  usar o login da assinatura. A chave só é usada se o dono marcar isso na tela, e ela vem do `.env.local` do
  servidor, nunca de um campo da interface.

### O painel (esboço)

```
┌───────────────────────── barra do estúdio ──────────────────────────[ IA ]┐
│                                                     │ Claude Code · assinatura │
│   tela aberta (Campanhas, Editor, …)                │ ───────────────────────── │
│                                                     │ você: escreve 5 roteiros  │
│                                                     │       de capacete         │
│                                                     │ IA:  ✓ Lendo a campanha   │
│                                                     │      ✓ Escrevendo 5 roteiros
│                                                     │      ✓ Abrindo o editor   │
│                                                     │  Criei AD-06 a AD-10. O   │
│                                                     │  AD-08 ficou bloqueado…   │
│                                                     │  [Desfazer esta resposta] │
│                                                     │ ┌───────────────────────┐ │
│                                                     │ │ Excluir AD-03?        │ │
│                                                     │ │ [Aprovar] [Recusar]   │ │
│                                                     │ └───────────────────────┘ │
│                                                     │ [ escreva aqui…  ][Enviar]│
└─────────────────────────────────────────────────────┴───────────────────────────┘
```

## Restrições

- Tudo o que o usuário lê é em português do Brasil, simples, com sigla explicada.
- Nomes neutros no navegador: arquivos em `telas/estudio/`, classes `.st-*`, chamadas em `/api/studio/*`.
  Nunca `adstudio`, `AdPlayer`, `adsEngine`, `.ad-*` nem `/api/ads/` vindos da interface (bloqueador de
  anúncio deixa a tela branca). As rotas `#/ads/*` no endereço continuam.
- Vite com `hmr: false` e `ws: false`; o servidor responde `GET /@vite/client` com o substituto atual.
- Chaves de API nunca em campo da interface; só variáveis de ambiente no servidor (`.env.local`).
- Visual: escuro fosco em oklch, um só destaque âmbar (`--st-accent`), números tabulares, sem roxo/neon.
- Todo pacote novo registra origem e licença em `LICENCAS.md`.
- Gastar cota do dono, publicar ou apagar do repositório público: só com o "sim" dele.

## Minhas escolhas (o dono pode corrigir qualquer uma)

| Escolha | Por quê |
|---|---|
| O painel fica à direita, em todas as telas, com as ações dentro da própria conversa | É onde o dono já está olhando; um painel separado de "atividade" dividiria a atenção |
| "System prompt delas" = manter as instruções de fábrica de cada CLI e **acrescentar** as do estúdio | Trocar as de fábrica tira o que faz cada CLI funcionar bem com ferramentas |
| As CLIs rodam sem as ferramentas próprias (sem terminal, sem arquivos): só as ações do estúdio | O dono quer a IA mexendo no aplicativo, não no computador; é mais seguro |
| As CLIs rodam sem as configurações pessoais do dono (plugins, regras, servidores MCP dele) | As regras de programação dele atrapalhariam uma IA que escreve anúncio |
| Só "excluir variação" pede aprovação por enquanto | É a única ação que destrói; render e geração paga só chegam no projeto 2 |
| A tela aberta recarrega inteira quando a IA muda algo | Mais simples que um estado compartilhado; troca-se se piscar incomodar |
| A lista de "Conexões 9Router" some e dá lugar a "IAs deste PC" | Eram conexões de mentira mostradas como reais |
| Um arquivo só de dados, `dados/estudio.json` | Um usuário, um PC; banco de dados seria peso sem ganho |
| Servidor só atende `127.0.0.1`; com `--host` (AI Studio) ele abre, mas a IA fica desligada | Ninguém na rede pode gastar a conta do dono |

## Decisões que só o dono pode tomar (não travam o começo)

1. Dar o "sim" para a sondagem das CLIs (Tarefa 6 do plano): são duas perguntas curtas a cada IA, que gastam
   um pouco da cota dele.
2. Os arquivos pessoais em `public/assets/aistudio/` saem do repositório na Tarefa 12, mas continuam no
   histórico do GitHub. Tornar o repositório privado ou reescrever o histórico é escolha dele.
3. A licença do PANDORA (Suavi) exige, para compartilhar versão modificada, manter o `LICENSE.md`, dar o
   crédito e publicar antes um vídeo explicando a origem marcando @SidSuavi. O crédito volta ao código e à
   tela na Tarefa 12; o vídeo é com ele.

## O que fica para quem implementa

Os nomes internos de funções auxiliares, o CSS exato do painel dentro do tema, o texto das mensagens de erro
não fixadas no plano e a forma de guardar o intervalo de consulta do estado das CLIs.
