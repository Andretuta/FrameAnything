"""Processo local descartável de gravação. Entrada JSON privada, saída por eventos."""
import json
import hashlib
import os
from pathlib import Path
import shutil
import subprocess as sp
import sys
import time

BASE = Path(__file__).resolve().parent
PASTA = Path.cwd().resolve()
os.environ["PANDORA_DADOS"] = str(PASTA)
sys.path[:0] = [str(BASE), str(BASE.parents[2])]
FORMATOS = {"9:16": (1080, 1920), "4:5": (1080, 1350), "16:9": (1920, 1080)}
pai = None
fase = "iniciando"


def evento(etapa, **dados):
    global fase
    fase = etapa
    print(json.dumps(dict(etapa=etapa, **dados), allow_nan=False), flush=True)


def conferir():
    # Não manter uma leitura de stdin pendurada no Windows. Ela pode travar o
    # carregamento de DLLs do NumPy e impedir que o processo finalmente saia.
    if (PASTA / ".cancelar").exists() or pai is None or not pai.is_running():
        raise InterruptedError("CANCELADO")


def espaco(minimo=350_000_000):
    if shutil.disk_usage(PASTA).free < minimo:
        raise OSError("ESPACO")


def verificar_motor(dist):
    if not (dist / "quadro.html").is_file():
        raise RuntimeError("INTERFACE")
    for nome in ("ffmpeg", "ffprobe"):
        if not shutil.which(nome):
            raise RuntimeError("FFMPEG")
    encoder = sp.check_output(["ffmpeg", "-hide_banner", "-encoders"], timeout=10)
    if b"h264_nvenc" not in encoder:
        raise RuntimeError("NVENC")


def gravar(pedido):
    global pai
    from pandora.nucleo.util import TravaGPU
    import numpy as np
    import psutil
    from PIL import Image
    from composicao import navegador, palco
    from arte import arte_das_cenas
    from conferencia import conferir_mp4, medir, miniatura
    from midia import inspecionar, mixar
    import stage

    pai = psutil.Process().parent()
    dist = Path(pedido["dist"]).resolve()
    verificar_motor(dist)
    if pedido.get("diagnostico"):
        from detector import dependencias, _regioes
        import pixels
        try:
            dependencias()
            ocr = True
        except Exception:
            ocr = False
        evento("presente", versao=np.__version__, protecao=ocr,
               rustRGB=pixels.preparar_rgb is not pixels.numpy_rgb, rustRegioes=_regioes is not None,
               rustCobertura=pixels._filtrar is not None)
        return
    evento("esperando_placa")
    video = pedido["video"]
    m = video["montagem"]
    fps = m["fps"]
    saida = PASTA / "final"
    with TravaGPU("AdStudio · Cinetic"):
        conferir()
        evento("preparando")
        arquivos = {}
        protecao = None
        for item in pedido["arquivos"]:
            conferir()
            info = inspecionar(PASTA, item)
            info["protegido"] = bool(item.get("protegido"))
            if info["protegido"]:
                if info["tipo"] == "audio":
                    raise ValueError("PROTECAO")
                # Não vazar conversas ou números falados na faixa de origem.
                info["audio"] = False
            if pedido.get("protecao"):
                with info["caminho"].open("rb") as f:
                    if hashlib.file_digest(f, "sha256").hexdigest() != item["sha256"]:
                        raise ValueError("PROTECAO")
            arquivos[item["id"]] = info
        if pedido.get("protecao"):
            evento("protegendo")
            from protecao import Protecao
            protecao = Protecao(pedido, arquivos)
            protecao.detector.preparar(conferir)
        elif any(a["protegido"] for a in arquivos.values()) or any(
                c["fonte"] in ("grupo", "dupla") for c in m["cenas"]):
            raise ValueError("PROTECAO")
        resultados = []
        mapa = None
        master = PASTA / "som.m4a"
        espaco()
        # O Chrome cria o perfil descartável só depois da preparação da placa.
        # Falhar antes do navegador caso a pasta reservada não seja mais nossa.
        temporaria = Path(os.environ["TEMP"])
        if temporaria.parent.resolve() != PASTA or not temporaria.name.startswith("exec-"):
            raise RuntimeError("PASTA")
        temporaria.mkdir(exist_ok=True)
        if temporaria.resolve().parent != PASTA or temporaria.is_symlink():
            raise RuntimeError("PASTA")
        ultimo = 0

        def pulsar(i=None):
            # Sem número: começou outra cena e o preparo pode demorar. Com número: saiu mais um quadro.
            nonlocal ultimo
            agora = time.monotonic()
            if i is None or agora - ultimo > .35:
                evento("montando", formato=pedido["formatos"][0], pulso=i is not None)
                ultimo = agora

        with navegador() as browser, arte_das_cenas(browser, pedido, conferir, pulsar) as externas:
            if "quadro" in pedido:
                # Um instante de uma cena de arte. Montagens com arte programada não têm mídia.
                evento("montando", formato=pedido["formatos"][0])
                m["formato"] = pedido["formatos"][0]
                with palco(browser, dist, video, {}, *FORMATOS[m["formato"]], None, externas, conferir) as (plano, desenhar):
                    if plano != pedido["plano"]:
                        raise ValueError("REVISAO")
                    Image.fromarray(desenhar(0, pedido["quadro"])).save(PASTA / "quadro.jpg", quality=91, subsampling=0)
                evento("verificado", resultados=[])
                return
            for formato in pedido["formatos"]:
                conferir()
                evento("montando", formato=formato)
                largura, altura = FORMATOS[formato]
                m["formato"] = formato
                bruto = PASTA / "imagem.mp4"
                destino = saida / ("video-" + formato.replace(":", "x") + ".mp4")
                if protecao:
                    protecao.reiniciar()
                with palco(browser, dist, video, arquivos, largura, altura, protecao, externas, conferir) as (plano, desenhar):
                    total = plano["quadros"]
                    segundos = total / fps
                    if plano != pedido["plano"]:
                        raise ValueError("REVISAO")
                    if mapa is None:
                        mapa = plano["mapa"]
                        cortes = [x["frame"] for x in mapa]
                        if psutil.virtual_memory().available < 300_000_000 + segundos*stage.RATE*2*4*8:
                            raise MemoryError("MEMORIA")
                        evento("mixando", formato=formato)
                        cama, notas, silencio = mixar(m, arquivos, cortes, total, pedido["semSom"], conferir)
                        stage.audio_master(master, segundos, fps, cama, notas, medir, conferir, silent=silencio)
                        del cama, notas
                        # O primeiro carregamento do DirectML pode levar minutos.
                        # Crie a saída somente ao ter o primeiro arquivo para gravar.
                        try:
                            saida.mkdir()
                        except OSError as erro:
                            raise RuntimeError("PASTA") from erro
                        (saida / "edit.json").write_text(
                            json.dumps(mapa, indent=2, ensure_ascii=False), encoding="utf-8")
                    amostras = {0, total//2, total-1, *cortes}
                    # Capa de um momento de leitura da primeira cena. Não avança o
                    # relógio do player, mesmo quando o quadro inicial tem animação.
                    limite = cortes[1] if len(cortes) > 1 else total
                    capa = min(limite-1, max(round(limite*.76), mapa[0].get("readable", 0)+1))
                    amostras.add(capa)
                    referencias = {}
                    ultimo = 0

                    def andamento(i):
                        nonlocal ultimo
                        conferir()
                        agora = time.monotonic()
                        if i == 0 or i == total-1 or agora - ultimo > .35:
                            evento("gravando", formato=formato, quadro=i, quadros=total)
                            ultimo = agora

                    def cena(t, i):
                        img = desenhar(t, i)
                        if i == capa:
                            foto = Image.fromarray(img)
                            foto.thumbnail((640, 768), Image.Resampling.LANCZOS)
                            foto.save(saida / destino.name.replace("video-", "capa-").replace(".mp4", ".jpg"),
                                      quality=91, subsampling=0)
                        if i in amostras:
                            referencias[i] = miniatura(img)
                        return img

                    stage.render(cena, bruto, segundos, largura, altura, fps, cuts=cortes, check=andamento)
                conferir()
                espaco(bruto.stat().st_size * 2 + 350_000_000 + round(segundos*42000))
                evento("acabamento", formato=formato)
                stage.finish(bruto, destino, segundos, fps, master)
                bruto.unlink()
                conferir()
                evento("conferindo", formato=formato)
                dados = conferir_mp4(destino, largura, altura, fps, total, referencias, silencio)
                if protecao:
                    ultimo = 0

                    def revisao(i):
                        nonlocal ultimo
                        agora = time.monotonic()
                        if i == 0 or i == total-1 or agora - ultimo > .5:
                            evento("revisando", formato=formato, quadro=i, quadros=total)
                            ultimo = agora

                    revisao(0)
                    dados["protecao"] = protecao.verificar(destino, largura, altura, total, conferir, revisao)
                resultados.append(dict(formato=formato, **dados))
        conferir()
    evento("verificado", resultados=resultados)


if __name__ == "__main__":
    try:
        dados = json.loads(sys.stdin.buffer.readline(2_000_000))
        gravar(dados)
    except Exception as erro:
        # Nunca transmitir mensagens de stderr (conteúdo do roteiro, caminhos ou vídeos).
        causa = str(erro)
        codigo = causa if causa.isupper() and causa.isidentifier() and len(causa) <= 24 else {
            "iniciando": "DEPENDENCIAS", "preparando": "MIDIA", "montando": "COMPOSICAO",
            "mixando": "AUDIO", "gravando": "GRAVACAO", "acabamento": "ACABAMENTO",
            "conferindo": "CONFERENCIA", "esperando_placa": "GPU",
        }.get(fase, "GRAVACAO")
        if isinstance(erro, BrokenPipeError):
            codigo = "NVENC"
        if isinstance(erro, OSError) and (erro.errno == 28 or "300 MB" in causa):
            codigo = "ESPACO"
        if type(erro).__module__.startswith("playwright"):
            if fase == "preparando":
                codigo = "CHROME"
            else:
                codigo = next((c for c in ("MIDIA", "TEMPO", "FONTE", "TAMANHO") if c in causa), "COMPOSICAO")
        evento("erro", codigo=codigo, quadro=getattr(erro, "quadro", None))
        sys.exit(1)
