"""Importa as demonstrações que os autores publicam para os estilos da aba Novos.

Uso: python -X utf8 scripts/importar-previas-estilos.py [pasta de destino]
Refaz motion_pacotes/_externos e a galeria do README. Precisa de internet, Pillow e FFmpeg.
As marcadas com "gravada" em previas.json foram filmadas com o código do autor (docs/ESTILOS-VIDEO.md) e ficam como estão.
Só baixa mídia dos endereços abaixo; nenhum código dos repositórios é executado.
"""
import io
import json
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
DESTINO = Path(sys.argv[1]) if len(sys.argv) > 1 else RAIZ / "motion_pacotes" / "_externos"
BRUTO = "https://raw.githubusercontent.com/"
EXPLAINER = BRUTO + "doorlessai/explainer-video/54a75ec737d3f184998b5efeff1e823d6253c048/docs/cards/"
LEMO = "https://lemomo-ai.github.io/lemo-opuscar/media/clip/"
ARTEM = "https://novitckii.com/lib/animation-skills/"
ARTEM_GIF = BRUTO + "artemnovitckii/claude-animation-skills/e225238a715e5533c0c8f1579eb159a2b849760a/docs/all-styles.gif"
CINEMA = BRUTO + "moh4696/cinematic-skill/bf435561c6203f90f971300efe952b68b5ec3417/examples/film-cold-open.webp"
HUASHU = "https://github.com/alchaincyf/huashu-art-motion/releases/download/v1.0.0/art-motion-35-styles.mp4"
LICENCAS = {"explainer": "doorlessai/explainer-video · MIT", "lemo": "Lemo-Opuscar by Lemomo (LemoLab) · CC BY 4.0",
            "animacao": "artemnovitckii/claude-animation-skills · MIT", "cinema": "Moh4696/cinematic-skill · MIT",
            "huashu": "alchaincyf/huashu-art-motion · MIT", "site": "Artem Novitckii · novitckii.com"}
AUTORES = {"memphis-diorama": "Memphis Diorama by EianLu, in ", "crayon-world": "Crayon World 3D by 2nd1st, in "}

# Na grade do GIF, da esquerda para a direita e de cima para baixo.
GRADE = ["ps2", "sims", "roblox", "anthropic", "vox", "low-poly", "minecraft", "zach-d-films", "kurzgesagt", "dan-koe",
         "stick-figure", "map-route", "breakdown", "graph", "minimalistic-graphics"]
NO_SITE = {"breakdown", "graph", "map-route", "minimalistic-graphics", "stick-figure", "zach-d-films"}
# Primeiro dos 12 quadros parados de cada estilo, entre duas transições do filme do autor.
FILME = dict(zip(
    "01 02 03 04 20 34 05 06 32 17 08 29 09 19 10 28 36 18 11 12 22 33 23 24 30 13 21 27 31 14 25 15 26 35 16".split(),
    [12, 40, 68, 96, 124, 152, 180, 210, 238, 265, 294, 322, 352, 380, 405, 433, 464, 492, 518, 546, 574, 602, 632, 660,
     688, 716, 742, 768, 797, 823, 852, 880, 909, 938, 976]))


def baixar(url):
    pedido = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    for tentativa in range(3):
        try:
            with urllib.request.urlopen(pedido, timeout=60) as r:
                return r.read()
        except OSError:
            if tentativa == 2:
                raise


def ffmpeg(*args, entrada=None):
    return subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-threads", "1", *map(str, args)],
                          input=entrada, stdout=subprocess.PIPE, check=True).stdout


def gravar(quadros, fps, arquivo):
    larg, alt = (n // 2 * 2 for n in quadros[0].size)
    bruto = b"".join(q.crop((0, 0, larg, alt)).tobytes() for q in quadros)
    ffmpeg("-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{larg}x{alt}", "-r", fps, "-i", "pipe:0",
           "-c:v", "libx264", "-threads", "1", "-preset", "slow", "-crf", "27", "-pix_fmt", "yuv420p",
           "-movflags", "+faststart", arquivo, entrada=bruto)


def animacao(dados, corte=None):
    im = Image.open(io.BytesIO(dados))
    quadros, total = [], 0
    for i in range(im.n_frames):
        im.seek(i)
        im.load()
        total += im.info.get("duration") or 100
        quadros.append((im.crop(corte) if corte else im).convert("RGB"))
    return quadros, round(len(quadros) * 1000 / total, 3)


def importar(estilo, comuns):
    partes = estilo["doc"].split("/")
    nome = partes[2]
    video, capa = DESTINO / (estilo["id"] + ".mp4"), DESTINO / (estilo["id"] + ".webp")
    if "explainer-video" in partes[0]:
        origem, url = "explainer", EXPLAINER + nome + ".webp"
        gravar(*animacao(baixar(url)), video)
    elif "lemo-opuscar" in partes[0]:
        origem, url = "lemo", LEMO + nome + ".mp4"
        video.write_bytes(baixar(url))
    elif "cinematic-skill" in partes[0]:
        origem, url = "cinema", CINEMA
        gravar(*animacao(baixar(url)), video)
    elif "claude-animation" in partes[0]:
        origem = "animacao"
        if nome in NO_SITE:
            origem, url = "site", ARTEM + nome + ".mp4"
            video.write_bytes(baixar(url))
        else:
            url, i = ARTEM_GIF, GRADE.index(nome)
            x, y = 10 + 186 * (i % 5), 10 + 352 * (i // 5)
            gravar(*animacao(comuns["gif"], (x, y, x + 176, y + 312)), video)
    elif "huashu-art-motion" in partes[0]:
        origem, numero = "huashu", partes[-1][:2]
        if numero in FILME:
            # Meio segundo de cena parada: vai e volta em metade da velocidade para não piscar na repetição.
            url, a = HUASHU, FILME[numero]
            ffmpeg("-i", comuns["filme"], "-an", "-filter_complex",
                   f"[0:v]trim=start_frame={a}:end_frame={a + 12},setpts=PTS-STARTPTS,scale=640:-2,split[i][v];"
                   "[v]reverse[r];[i][r]concat=n=2:v=1,setpts=2*PTS[s]", "-map", "[s]", "-r", "12",
                   "-c:v", "libx264", "-threads", "1", "-preset", "slow", "-crf", "25", "-pix_fmt", "yuv420p",
                   "-movflags", "+faststart", video)
        else:
            return None
    else:
        raise ValueError("origem sem demonstração cadastrada: " + partes[0])
    duracao = float(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(video)],
        capture_output=True, text=True, check=True).stdout)
    imagem = Image.open(io.BytesIO(ffmpeg("-ss", duracao / 2, "-i", video, "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "pipe:1")))
    imagem.thumbnail((480, 480))
    imagem.convert("RGB").save(capa, quality=78, method=6)
    return estilo["id"], {"formato": "9:16" if imagem.height > imagem.width else "16:9", "duracao": round(duracao, 2),
                          "credito": AUTORES.get(nome, "") + LICENCAS[origem], "fonte": url}


def galeria(estilos, prontas):
    linhas = ["# Galeria de estilos · Style gallery", "",
              f"{len(estilos)} estilos da aba **Novos**, com a demonstração de cada autor. Clique na imagem para abrir o vídeo e no nome para ler o guia.", "",
              "Demos by each author. Click a picture for its video and a name for its guide.", "",
              "Página gerada por `scripts/importar-previas-estilos.py`. Origem e crédito de cada arquivo em [previas.json](previas.json).", ""]
    for area in dict.fromkeys(e["area"] for e in estilos):
        grupo = [e for e in estilos if e["area"] == area]
        linhas += [f"## {area}", "", "| | | | |", "| :-: | :-: | :-: | :-: |"]
        for i in range(0, len(grupo), 4):
            celulas = []
            for e in grupo[i:i + 4]:
                p, repo, _, caminho = prontas.get(e["id"]), *e["doc"].partition("/")
                medida = 'height="170"' if p and p["formato"] == "9:16" else 'width="200"'
                imagem = f'<img src="{e["id"]}.webp" {medida} alt="{e["nome"]}">' if p else "<sub>sem demonstração</sub>"
                if p and p["duracao"]:
                    imagem = f'<a href="{e["id"]}.mp4">{imagem}</a>'
                guia = f"https://github.com/{repo.replace('__', '/')}/blob/HEAD/{urllib.parse.quote(caminho, safe='/#')}"
                celulas.append(f'{imagem}<br>[**{e["nome"]}**]({guia})<br><sub>{e["original"]}</sub><br><sub>{e["resumo"]}</sub>'.replace("|", "\\|"))
            linhas.append("| " + " | ".join(celulas + [""] * (4 - len(celulas))) + " |")
        linhas.append("")
    linhas += ["## Autores", "", *[f"- {c}" for c in sorted({p["credito"] for p in prontas.values()})], ""]
    (DESTINO / "README.md").write_text("\n".join(linhas), encoding="utf-8", newline="\n")


def principal():
    estilos = json.loads((RAIZ / "server" / "estilosExternos.json").read_text(encoding="utf-8"))
    DESTINO.mkdir(parents=True, exist_ok=True)
    lista = DESTINO / "previas.json"
    antes = json.loads(lista.read_text(encoding="utf-8")) if lista.exists() else {}
    falhas, prontas, sem = [], {}, []
    with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(6) as fila:
        gif, filme = fila.map(baixar, (ARTEM_GIF, HUASHU))
        comuns = {"gif": gif, "filme": Path(tmp) / "filme.mp4"}
        comuns["filme"].write_bytes(filme)
        prontas.update((i, p) for i, p in antes.items() if p.get("gravada"))  # filmadas à parte: vêm com o repositório
        for estilo, tarefa in [(e, fila.submit(importar, e, comuns)) for e in estilos if e["id"] not in prontas]:
            try:
                item = tarefa.result()
                if item:
                    prontas[item[0]] = item[1]
                else:
                    sem.append(estilo["id"])
            except Exception as erro:
                falhas.append(f"{estilo['id']}: {erro}")
                if estilo["id"] in antes:
                    prontas[estilo["id"]] = antes[estilo["id"]]
    prontas = {e["id"]: prontas[e["id"]] for e in estilos if e["id"] in prontas}
    lista.write_text(json.dumps(prontas, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    galeria(estilos, prontas)
    videos = sum(p["duracao"] > 0 for p in prontas.values())
    print(f"{videos} vídeos e {len(prontas) - videos} imagens em {DESTINO}")
    print("Sem demonstração na origem:", ", ".join(sem) or "nenhum")
    if falhas:
        sys.exit("Falhas:\n" + "\n".join(falhas))


if __name__ == "__main__":
    principal()
