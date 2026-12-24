"""Cria um estágio novo e isolado para teste privado. Nunca lê a pasta de dados."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import runpy
import shutil
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from dependencias import RAIZ, ambiente, dependencias_node, seguro

# Relação positiva de origens. Não copiar a árvore de desenvolvimento, uma
# instalação prévia, os projetos ou a pasta de dependências do desenvolvedor.
FONTES = {
    "server": """acervo acoes adsStore api bibliotecaVideo briefing categoriasSkills cinetic conversa
        direcaoCriativa escolhaSkills historicoConversa interfaceEstatica maquina mcpEstudio montagem operacoesSkill pacote persistencia producao programaCompacto quadrosConversa
        receitasVideo recursosProducao rede revisaoVideo revisaoVisual rotasSkills skillEdicao skillsVideo store""",
    "server/ia": """ambiente briefingTexto claude codex contas gemini index login outros perfis revisaoVisual revisaoVisualCodex revisaoVisualGemini revisaoVisualPi revisaoVisualAcp rodar
        runtime sdk skills sondar stdio""",
    "server/midia": "base cofre elevenlabs higgsfield oauthHiggsfield rotas segredosLinux",
    "server/updates": "apply current manifest routes service stage swap",
    "server/motores": "arquivos capturaVisual cinetic discos fila opcionais plano privacidade rotas",
    "shared": "adsEngine",
    "interface/src/studio": """amostrarReferencia briefing conversaEstado engine ensaioCinetic exemploCinetic
        folhaContato gravacao midiaCenas modelos montagem movimentosCinetic mudancas perfilReferencia
        cena3d programaVisual provedores revisao sinaisReferencia sonsEstudio titulosSkills""",
    "interface/src/telas": "rotas",
    "server/motores/cinetic": "arte captura_visual cena3d composicao conferencia detector gravar isolamento leitura midia pixels protecao stage",
    "pandora": "__init__",
    "pandora/nucleo": "__init__ caminhos util ram_baixa frase_ram vigia espera_ram nucleos_cpu",
}
BASE = """server.js server/ia/instrucoes.md server/ia/instrucoes.en.md LICENSE.md LICENCAS.md VERSAO.txt NOVIDADES.md
    server/motores/preparar.py server/motores/opcionais.json server/motores/hyperframes.lock.json server/estilosExternos.json
    recursos/skills/edit-by-handoff/SKILL.md recursos/skills/edit-by-handoff/references/brief.md
    recursos/skills/edit-by-handoff/references/decisoes.md recursos/skills/eight-minutes/SKILL.md
    beta_cortes.json motores/palito-historia/motor/vendor/LICENSE-three.txt recursos/cinetic/LICENSE recursos/cinetic/cinetic.json.gz recursos/cinetic/cinetic-studio.json.gz"""
# Amostras públicas das receitas (vídeo e capa .webp pronta). As do dono nunca entram.
VITRINE = json.loads(Path(__file__).with_name("vitrine.json").read_text("utf8"))
if len(VITRINE) != 21 or any(not re.fullmatch(r"[a-z][a-z0-9-]*", nome) for nome in VITRINE):
    raise ValueError("Confira a lista pública de amostras das receitas.")
VERSAO = json.loads((RAIZ/"package.json").read_text(encoding="utf8"))["version"]


def copiar(origem, saida, base=RAIZ):
    if not origem.is_file() or origem.is_symlink() or not origem.resolve().is_relative_to(base.resolve()):
        raise ValueError("Origem ausente ou fora do estágio: " + origem.name)
    saida.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(origem, saida)


def programa(app, dist, so, nativo):
    arquivos = BASE.split()
    for pasta, itens in FONTES.items():
        ext = ".py" if pasta.startswith("pandora") or pasta.endswith("/cinetic") else ".js"
        arquivos.extend(pasta + "/" + n + ext for n in itens.split())
    cortes = json.loads((RAIZ/"beta_cortes.json").read_text("utf-8-sig"))
    for nome, _ in cortes["estilos"]:
        if not re.fullmatch(r"[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*", nome):
            raise ValueError("Identificador inválido")
        arquivos.append("motion_pacotes/" + nome + "/pacote.json")
        if (RAIZ/"motion_pacotes"/nome/"receita.md").is_file():
            arquivos.append("motion_pacotes/" + nome + "/receita.md")
    for nome in [n for n, _ in cortes["estilos"]] + list(VITRINE):
        arquivos.extend("motion_pacotes/_vitrine/" + nome + ext for ext in (".mp4", ".webp"))
    externos = "motion_pacotes/_externos/"
    arquivos.append(externos + "previas.json")
    for nome, previa in json.loads((RAIZ/externos/"previas.json").read_text("utf-8")).items():
        arquivos.extend(externos + nome + ext for ext in ((".mp4", ".webp") if previa["duracao"] else (".webp",)))
    for p in (RAIZ/"licencas").rglob("*"):
        if p.is_file() and p.suffix.lower() in (".md", ".txt"):
            arquivos.append(p.relative_to(RAIZ).as_posix())
    for nome in arquivos:
        copiar(RAIZ/nome, seguro(app, nome))
    copiar(RAIZ/"scripts/distribuicao/verificar.mjs", app/"verificar.mjs")
    copiar(RAIZ/"interface/src/estilo/marca.svg", app/"marca.svg")
    (app/"package.json").write_text(json.dumps({
        "name": "frameanything", "type": "module", "private": True, "version": VERSAO,
    }, indent=2), encoding="utf8")
    for nome in ("index.html", "quadro.html"):
        copiar(dist/nome, app/"dist"/nome, dist)
    for p in (dist/"assets").iterdir():
        if not re.fullmatch(r"[\w.-]+\.(js|css|woff2?|ttf|svg|png|webp)", p.name):
            raise ValueError("Recurso inesperado na interface: " + p.name)
        copiar(p, app/"dist/assets"/p.name, dist)
    if nativo:
        nome = "texto.dll" if so == "win32" else "libtexto.so"
        copiar(nativo/nome, app/"recursos/protecao/nativo"/nome, nativo)
        copiar(RAIZ/"nativo/texto.rs", app/"licencas/texto.rs")
    print("FrameAnything", VERSAO, so, len(arquivos), "arquivos do projeto e", len(cortes["estilos"]) + len(VITRINE), "exemplos.")


def resumo(arquivo):
    with arquivo.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def validar(pasta):
    if pasta.is_symlink() or not pasta.is_dir():
        raise ValueError("Estágio inválido.")
    for p in pasta.rglob("*"):
        rel = p.relative_to(pasta)
        if p.is_symlink() or getattr(p, "is_junction", lambda: False)():
            raise ValueError("Link no pacote: " + str(rel))
        if p.name.lower().startswith(".env") or p.name.lower() in {
            "config.json", "estudio.json", "login.json", "auth.json", ".git", "credenciais",
            "dados", "projetos", "__pycache__", "trabalho", "entrega", "qa-grupos-181226",
        } or p.suffix.lower() in (".pfx", ".pem", ".key", ".p12", ".dpapi", ".servico", ".log"):
            raise ValueError("Item não distribuível: " + str(rel))
    return True


def canal_publico(channel):
    if not channel.is_file() or channel.is_symlink() or channel.stat().st_size >= 4096:
        raise ValueError("Use a public channel.json from the release tool.")
    verified = subprocess.run(["node", str(RAIZ/"scripts/distribuicao/release.mjs"), "check-channel",
                               str(channel.resolve())], check=True, capture_output=True)
    public = json.loads(verified.stdout)
    if set(public) != {"publicKey", "url"}:
        raise ValueError("Invalid release channel.")
    return json.dumps(public, indent=2) + "\n"


def montar(args):
    if args.destino.exists():
        raise ValueError("Use uma pasta de saída nova para preservar qualquer versão anterior.")
    channel = canal_publico(args.channel) if args.channel else None
    app = args.destino/"AdStudio/app"
    (app/"licencas").mkdir(parents=True)
    programa(app, args.dist, args.so, args.nativo)
    if channel:
        (app/"update-channel.json").write_text(channel, encoding="utf8")
    ambiente(args.cache, app/"runtime", args.so)
    dependencias_node(args.cache, app, args.so)
    preparar = runpy.run_path(str(RAIZ/"scripts/preparar-protecao.py"))["preparar"]
    preparar(app/"recursos/protecao", args.so, "313", args.cache_ocr or args.cache)
    validar(app.parent)
    print("Estágio pronto. Teste-o antes de compactar.")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--destino", type=Path, required=True)
    cli.add_argument("--so", choices=["linux", "win32"], required=True)
    cli.add_argument("--cache", type=Path, required=True)
    cli.add_argument("--cache-ocr", type=Path)
    cli.add_argument("--dist", type=Path, required=True)
    cli.add_argument("--nativo", type=Path)
    cli.add_argument("--channel", type=Path, help="Public release key and optional HTTPS channel (channel.json)")
    montar(cli.parse_args())
