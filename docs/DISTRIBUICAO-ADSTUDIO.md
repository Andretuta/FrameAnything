# FrameAnything · instalação e versão portátil

A partir da prévia 1.1.0, a primeira abertura mostra o tutorial em inglês com opção de português. Acesse **Configurações → Idioma e atualizações** para rever o tutorial, ver a versão e consultar as novidades. Uma versão com chave de verificação pode receber pacotes assinados. Os nomes internos AdStudio e Dados foram mantidos para preservar o acesso aos projetos existentes.

Consulte as [instruções atuais de assinatura, atualização e recuperação](UPDATES.md) e o [guia em português](../README.pt-BR.md). As medições abaixo são da prévia anterior. Não correspondem a uma publicação da versão 1.1.0.

## Galeria da montagem atual

O catálogo reúne 39/39 estilos com vídeo de cinco segundos e capa WebP pré-calculada. Os arquivos ficam em `motion_pacotes/_vitrine`. A montagem usa duas listas públicas, sem depender da biblioteca particular.

- [18 pacotes Motion originais](../beta_cortes.json) com vídeos em 16:9.
- [21 receitas](../scripts/distribuicao/vitrine.json) com 20 vídeos em 9:16 e apenas `colagem` em 16:9.

A aba **Novos** acrescenta 499 estilos externos, cada um com vídeo e capa em `motion_pacotes/_externos` (122 MB). A montagem copia o que está em `previas.json`. Como a mídia faz parte da base fixa, ela chega por um instalador completo, não pela atualização leve.

As prévias começam sem som. Três receitas têm [áudio original](../LICENCAS.md#componentes-da-prévia-local-do-adstudio). Ao conferir uma montagem, verifique se cada estilo das duas listas tem um MP4 e um WebP.

Em 21/12/2026, o teste local do Windows decodificou os 5.850 quadros das 39 prévias. Os 21 vídeos adicionais e as 39 capas somam 9.824.276 bytes antes da compactação. A verificação em pasta limpa e no ZIP portátil começou com zero criativos pessoais, três skills internas e 39 estilos com prévia. A reabertura recuperou o único criativo fictício salvo no teste. A instalação pelo executável final e a verificação desta montagem no Linux continuam pendentes.

## Registro da prévia anterior

Prévia privada 1.0.5 de 18/12/2026, para computadores x64. Os quatro arquivos foram montados localmente. Os dois pacotes Windows foram exercitados em pastas temporárias. Os pacotes Linux passaram por verificação do conteúdo e por teste parcial de componentes na VPS. A instalação Linux com interface gráfica e placa NVIDIA continua pendente.

## Abrir pela primeira vez

1. Escolha uma das opções abaixo. No Windows deste projeto, há também uma pasta **AdStudio** já extraída ao lado dos quatro pacotes. Para abrir essa cópia, dê dois cliques em **AdStudio.exe**.
2. A primeira abertura leva a **Configurações → Provedores**. Escolha **Codex** e entre com a conta pelo navegador. O programa Codex acompanha as quatro versões. Não é preciso instalar Node, Python, Rust ou FFmpeg para usar a prévia. Licença, autenticação e saldo de cada serviço continuam dependendo do titular.
3. Volte ao chat pela marca **AdStudio**. Selecione a conta junto à caixa de mensagem. Higgsfield e ElevenLabs são opcionais e têm uma área própria em [Vídeo e voz](INTEGRACOES-MIDIA.md).
4. Antes de usar material particular, experimente **Skills de vídeo → Cinetic Studio → Gravar exemplo**. Confira o arquivo em **Estúdio → Gravações**. Consulte o [guia para grupos](CINETIC.md#proteção-ao-gravar-uma-tela-de-grupo).
5. Para encerrar, use **Configurações** ou o ícone perto do relógio no Windows. Fechar a aba do navegador deixa o processo ativo. Aguarde a gravação terminar antes de desligar.

| Arquivo | Como abrir | Espaço e requisitos |
|---|---|---|
| `AdStudio-1.0.5-previa-Windows-x64-Instalar.exe` | Execute o instalador, escolha uma pasta nova em disco local e abra pelo menu Iniciar. Se a unidade do sistema estiver cheia, escolha outra com espaço. | 459,3 MB para baixar. Aproximadamente 1,18 GB de arquivos instalados, mais dados, temporários e vídeos. Usa o .NET Framework do Windows. |
| `AdStudio-1.0.5-previa-Windows-x64-Portatil.zip` | Extraia o ZIP inteiro para uma pasta curta com permissão de escrita. Abra `AdStudio/AdStudio.exe`. | 484,9 MB compactados. Mesmos programas da versão instalada. Não execute de dentro do ZIP. |
| `AdStudio-1.0.5-previa-Linux-amd64.deb` | Em um sistema compatível com pacotes Debian, abra pelo instalador de programas. Depois, procure **AdStudio Local** no menu. | 2,43 GB compactados, cerca de 4,20 GB após extração. O pacote declara dependências do sistema. O gerenciador pode pedir autorização e internet. |
| `AdStudio-1.0.5-previa-Linux-amd64-Portatil.tar.gz` | Extraia com preservação de permissões. Abra o executável `AdStudio/AdStudio` em um volume onde possa gravar e executar. | 2,43 GB compactados. Requer bibliotecas básicas do sistema, ambiente gráfico, `xdg-open`, navegador e cofre de usuário para credenciais de mídia. |

Os tamanhos são decimais, arredondados. Reserve ainda espaço para os arquivos de entrada, temporários, formatos de saída e pelo menos 400 MB de margem para o gravador. Selecione a unidade Windows em **Gravar MP4 → Salvar gravação**. O disco escolhido recebe o MP4 e as cópias de trabalho.

## Dados e limites

- A versão instalada usa o navegador padrão e a porta local 31722. A portátil usa 31723. As duas ficam restritas a `127.0.0.1`. O ambiente de desenvolvimento habitual em 3000 é independente.
- Instalado no Windows, o destino padrão é `%LOCALAPPDATA%\Programs\AdStudio` e os dados ficam em `%LOCALAPPDATA%\AdStudio\dados`. No Linux instalado, o programa fica em `/opt/adstudio` e os dados em `$XDG_DATA_HOME/adstudio/dados` ou `~/.local/share/adstudio/dados`.
- Na versão portátil, **Dados** acompanha o aplicativo. Contas adicionais, credenciais de mídia e o perfil dedicado do Codex permanecem na máquina do usuário, separados entre o modo instalado e o portátil. Não envie a pasta Dados a terceiros.
- **Portabilidade da mídia é parcial.** Os arquivos originais importados são armazenados pelo navegador, separados por perfil e porta. Mantenha os originais e os resultados baixados. Mover a pasta portátil para outro computador pode exigir escolher a mídia novamente e entrar de novo na conta.
- O programa inclui os dois kits Cinetic e o guia de edição por referências. A base da instalação existente, as contas, as campanhas do dono, as gravações e as prévias particulares não foram adicionadas aos pacotes. Alguns provedores opcionais dependem dos programas instalados pelo usuário. Os SDKs opcionais de Cursor e Muse não fazem parte desta prévia.
- Para renderizar, use NVIDIA com NVENC, CUDA e driver compatível. Chrome ou Edge são necessários no Windows. O Linux também aceita Chromium e requer sessão gráfica acelerada. A existência de um codificador no FFmpeg não comprova que o driver ou a placa o executem. Na ausência de um recurso obrigatório, a gravação protegida é bloqueada.
- A proteção de telefones usa [DirectML](https://onnxruntime.ai/docs/execution-providers/DirectML-ExecutionProvider.html) no Windows e [CUDA](https://onnxruntime.ai/docs/execution-providers/CUDA-ExecutionProvider.html) no Linux. As bibliotecas de GPU explicam boa parte do peso adicional do Linux. Nenhuma versão instala drivers. Para guardar credenciais de mídia no Linux é preciso `secret-tool` e um serviço de chaves da sessão. A revisão humana do MP4 continua necessária.

## Atualização, remoção e procedência

A prévia Windows recusa uma pasta já ocupada. Feche o programa, faça uma cópia dos dados e desinstale a versão instalada anterior antes de trocar o programa. A remoção usa uma lista de arquivos do aplicativo e leva junto as pastas criadas pelo botão de atualização. Para uma versão portátil nova, use outra pasta, preserve os originais e faça backup de Dados antes da troca. A partir da 1.1.0, as atualizações pequenas chegam pelo botão em **Configurações → Idioma e atualizações**. O instalador completo só é necessário quando o estúdio pedir.

O empacotador gera `SHA256SUMS.txt` ao lado dos arquivos e preserva as entradas das duas plataformas. Use uma pasta nova por compilação. O teste Windows confere o resumo antes de extrair o ZIP ou executar o instalador. No Linux, na pasta completa, use `sha256sum -c SHA256SUMS.txt`. Para verificar a procedência, compare também com uma cópia confiável do manifesto obtida separadamente. Os executáveis ainda não têm assinatura de editor, por isso o Windows mostra um aviso ao abrir o instalador. Não desative controles do sistema para executá-los.

Mantenha o crédito de origem no fim dos READMEs do GitHub em [inglês](../README.md#credits-and-terms) e [português](../README.pt-BR.md). Preserve a [licença original](../LICENSE.md) e os avisos de autoria do código. Antes da distribuição, confira [as licenças das dependências](../LICENCAS.md), inclusive as [condições do FFmpeg](https://ffmpeg.org/legal.html) e os termos dos componentes da NVIDIA.

## Evidência desta avaliação

| Verificação | Resultado | O que falta |
|---|---|---|
| Windows portátil | 4.623 arquivos comparados por SHA-256 com a árvore de origem. Iniciador, perfis descartáveis, duas aberturas, persistência, reconhecimento de texto e gravação real em três proporções. | Conferir em outra máquina Windows com perfil de usuário comum. |
| Windows instalado | Instalação silenciosa isolada com `/TESTE`. Conferidos os mesmos 4.623 arquivos mais os metadados de instalação. Tentativas com pasta ocupada, reinstalação e caminho longo foram recusadas. A remoção manteve um arquivo alheio. Uma miniatura do instalador rejeitou espaço insuficiente simulado. | O teste não registrou a aplicação na conta do dono. Atalhos, navegação visual do instalador e desinstalação pelo painel do Windows ainda exigem teste em sistema descartável. |
| Conta limpa no Windows | O painel de provedores encontrou apenas o Codex 0.179.0 empacotado na busca por Codex e mostrou a conta desconectada nas duas aberturas. O armazenamento de mídia aceitou, recuperou e removeu uma credencial fictícia. | Concluir login externo e chamada real em uma instalação nova. Nenhuma conta real foi usada nesta avaliação. |
| Linux portátil e instalado | Conferidos 5.566 e 5.570 arquivos, respectivamente. Releitura de cada entrada, modos e SHA-256. Análise de cabeçalhos e dependências dos binários x86-64. A maior versão de símbolo GLIBC encontrada foi 2.28. | O formato e a integridade foram verificados em arquivos. Os pacotes finais não foram instalados nem executados em um desktop Linux. |
| Componentes Linux na VPS | O teste temporário confirmou Node 24.24.0, Python 3.13.18, NumPy, Pillow, psutil, FFmpeg, ffprobe, Codex, isolamento de caminhos, persistência do acervo e a biblioteca Rust. O servidor de teste respondeu no endereço local, bloqueou quatro acessos e encerrou. | Na VPS não havia NVIDIA identificada nem `secret-tool`. Não houve interface gráfica, autenticação, instalação, geração de vídeo ou mudança de serviço. A pasta de teste foi removida. |

O [mapa funcional](MAPA-ADSTUDIO.md) registra os resultados da proteção, os limites das simulações e as próximas verificações.

## Publicar uma versão nova

Esta parte é para quem mantém o canal, no Windows. A **oficina** é uma pasta fora do projeto com a chave de assinatura, as peças da montagem e uma cópia do site. Indique o caminho dela em `FRAMEANYTHING_OFICINA`, no arquivo `.env.local`.

1. Suba o número com `npm version 1.2.3 --no-git-tag-version` e escreva as novidades em inglês e português em [current.js](../server/updates/current.js).
2. Faça o commit e rode `npm run publicar`. O comando monta, assina e testa a versão na pasta `versoes` da oficina. Nada sai do computador.
3. Envie o commit para a `main` e espere os testes do GitHub passarem.
4. Rode `npm run publicar -- --enviar`. O comando cria a página em Releases, atualiza o site e confere a assinatura no endereço público. Se a internet cair no meio, rode de novo.

| O que mudou | O que acontece |
|---|---|
| Só o programa | Sai uma atualização pequena. O botão instala sozinho. |
| Node, dependências, modelos ou vídeos de exemplo | O comando percebe e gera o instalador completo. O botão leva à página de download. |
| O iniciador `AdStudio.exe`, o instalador ou uma pasta nova na raiz do programa | O comando não percebe. Use `npm run publicar -- --completa` no passo 2. |

Cada assinatura vale 170 dias. Publique outra versão antes disso. Depois do prazo, o botão recusa a informação vencida e não confirma mais se a pessoa está em dia.

**Guarde uma cópia da chave.** Conecte um pendrive e rode `npm run publicar -- --copia-da-chave "pasta nova no pendrive"`. O comando copia a chave cifrada e deixa a senha na área de transferência. Cole a senha em um gerenciador de senhas, longe do pendrive. Sem essa cópia, trocar de computador ou reinstalar o Windows encerra o canal, e as pessoas precisariam baixar um instalador novo.

## Reproduzir a montagem dos pacotes

Esta parte é para manutenção. O usuário final só precisa do pacote da plataforma escolhida. Use uma pasta nova, com espaço para cache, estágios, arquivos finais e extração temporária. Nesta versão, prefira pelo menos 20 GB livres para montar os dois sistemas na mesma unidade. Não misture os artefatos com a pasta de dados em uso.

A compilação de referência usa Windows x64, Node 24, Python 3.13, dependências npm do arquivo de trava, compilador C# do .NET Framework, [NSIS 3.13](https://sourceforge.net/projects/nsis/files/NSIS%203/3.13/nsis-3.13.zip/download) e o compilador Rust com o alvo MSVC x64. A CPU de destino do Linux é x86-64 GNU. O compilador Windows pode gerar a biblioteca desse alvo usando a biblioteca padrão da mesma versão do Rust em um diretório separado. Os parâmetros abaixo usam o PowerShell. Defina `ADSTUDIO_BUILD` como uma pasta nova, `ADSTUDIO_NSIS` como o caminho de `makensis.exe` e `RUST_LINUX_SYSROOT` como a raiz extraída que contém `lib/rustlib/x86_64-unknown-linux-gnu`.

```powershell
$ErrorActionPreference = "Stop"
$b = $env:ADSTUDIO_BUILD
if (!$b -or (Test-Path -LiteralPath $b)) { throw "Defina uma pasta nova para a compilação." }
New-Item -ItemType Directory -Path $b | Out-Null
$env:TEMP = $env:TMP = $b
npm.cmd run build -- --outDir "$b\interface"
if ($LASTEXITCODE) { throw "Falha na interface" }
python -I -B -X utf8 scripts/compilar-texto.py --destino "$b\nativo-win32"
if ($LASTEXITCODE) { throw "Falha no Rust para Windows" }
python -I -B -X utf8 scripts/compilar-texto.py --linux-sysroot "$env:RUST_LINUX_SYSROOT" --destino "$b\nativo-linux"
if ($LASTEXITCODE) { throw "Falha no Rust para Linux" }
foreach ($so in @("win32", "linux")) {
    python -I -B -X utf8 scripts/distribuicao/montar.py --destino "$b\$so" --so $so --cache "$b\cache" --dist "$b\interface" --nativo "$b\nativo-$so"
    if ($LASTEXITCODE) { throw "Falha no estágio de $so" }
    python -I -B -X utf8 scripts/distribuicao/empacotar.py --estagio "$b\$so" --destino "$b\pacotes" --so $so --nsis "$env:ADSTUDIO_NSIS"
    if ($LASTEXITCODE) { throw "Falha no pacote de $so" }
}
python -I -B -X utf8 scripts/distribuicao/testar-windows.py --estagio "$b\win32" --destino "$b\pacotes" --tipo ambos --grupos
if ($LASTEXITCODE) { throw "Falha nos testes de entrega" }
```

Os testes de interface usam Python com Playwright, NumPy e Pillow e as dependências de desenvolvimento do projeto. O teste de grupo gera as próprias fontes de teste e usa a fila da placa. O pacote inclui os componentes de execução. O autoteste do iniciador, `--validar`, usa perfil temporário. Para reprovar destinos inválidos, o teste do instalador usa `/TESTE` e uma pasta exclusiva, sem atalhos nem registro da instalação.

- [montar.py](../scripts/distribuicao/montar.py) copia apenas fontes selecionadas, recursos da interface construída, licenças e exemplos autorizados. Não copie a árvore inteira do repositório para um pacote.
- Os [arquivos fixados](../scripts/distribuicao/dependencias.json), os hashes do `package-lock.json` e os [modelos verificados](../scripts/preparar-protecao.py) definem os downloads. Não aceite um hash diferente em um novo download sem examinar a mudança.
- [empacotar.py](../scripts/distribuicao/empacotar.py) recusa arquivos de destino já existentes. [arquivos_linux.py](../scripts/distribuicao/arquivos_linux.py) relê o conteúdo dos arquivos segundo o [formato deb](https://manpages.debian.org/bookworm/dpkg-dev/deb.5.en.html) e verifica permissões, tamanhos e hashes sem executar o ambiente Linux.
- Os hashes externos da prévia identificam os quatro arquivos entregues. A data de compilação de executáveis e carimbos do ZIP podem variar numa compilação futura.
