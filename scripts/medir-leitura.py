"""Compara a busca real do compositor com decodificação CUDA contínua.

Usa somente um vídeo sintético marcado quadro a quadro. Não altera o gravador.
Imagens de referência duram até o final do ensaio. Memória limitada a alguns
quadros. Inclui a transferência da imagem, mas exclui OCR, composição e áudio.
"""
import argparse
import base64
import io
import json
import os
from pathlib import Path
import subprocess as sp
import sys
import tempfile
from time import perf_counter

import numpy as np
from PIL import Image, ImageDraw

RAIZ = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(RAIZ), str(RAIZ / "scripts"), str(RAIZ / "server/motores/cinetic")]
from composicao import navegador
from qa_grupos import gerar
from leitura import abrir

FPS, W, H = 24, 720, 1280


def marcar(imagem, i):
    # Marcador binário de 10 casas no cabeçalho, longe de números do teste.
    d = ImageDraw.Draw(imagem)
    for k in range(10):
        x = 8 + k * 20
        d.rectangle((x, 8, x+15, 23), fill="white" if (i >> k) & 1 else "black")


def conferir(rgb, i):
    bits = rgb[16, 16:216:20, 0]
    if rgb.shape != (H,W,3) or any(48 < b < 208 for b in bits) or sum(
            (int(b >= 208) << k) for k,b in enumerate(bits)) != i:
        raise ValueError(f"Ordem ou tamanho incorreto no quadro {i}")


def referencia(base, total):
    # Usa o mesmo módulo JS, sem publicar servidor ou aceitar scripts do chat.
    modulo = (RAIZ / "interface/src/studio/posicionarMidia.js").read_text(encoding="utf8")
    tempos = np.zeros(5)
    with navegador() as browser:
        pag = browser.new_page()
        pag.route("**/*", lambda rota: rota.abort())
        pag.set_content('<input type="file"><video muted preload="auto"></video>')
        pag.locator("input").set_input_files(str(base / "grupo.mp4"))
        pag.evaluate("""async fonte => {
          const {posicionar} = await import(URL.createObjectURL(new Blob([fonte], {type:'text/javascript'})));
          const el = document.querySelector('video');
          el.src = URL.createObjectURL(document.querySelector('input').files[0]);
          window.ler = async t => {
            const a = performance.now();
            await posicionar(el,t);
            const b = performance.now();
            const cv = document.createElement('canvas');
            cv.width = el.videoWidth; cv.height = el.videoHeight;
            cv.getContext('2d',{alpha:false,willReadFrequently:true}).drawImage(el,0,0);
            const c = performance.now();
            const img = cv.toDataURL('image/png').split(',')[1];
            const d = performance.now();
            return {img, fases:[b-a,c-b,d-c]};
          };
        }""", modulo)
        for i in range(total):
            t = perf_counter()
            resposta = pag.evaluate("t => window.ler(t)", i / FPS)
            recebido = perf_counter()
            dados = base64.b64decode(resposta["img"], validate=True)
            with Image.open(io.BytesIO(dados), formats=["PNG"]) as im:
                rgb = np.asarray(im.convert("RGB"))
            fim = perf_counter()
            interno = np.array(resposta["fases"]) / 1000
            tempos[:3] += interno
            tempos[3] += recebido-t-sum(interno)
            tempos[4] += fim-recebido
            conferir(rgb,i)
            (base / f"{i}.png").write_bytes(dados)
    return tempos


def sequencial(base, total, perfil):
    # Um único decodificador. Sem busca individual e sem arquivo RGB no disco.
    filtro = "hwdownload,format=nv12"
    if perfil == "bt709":
        filtro += ",scale=in_color_matrix=bt709:flags=bilinear+accurate_rnd+full_chroma_int"
    cmd = ["ffmpeg","-nostdin","-hide_banner","-v","error","-xerror","-hwaccel","cuda",
           "-hwaccel_output_format","cuda","-i",str(base/"grupo.mp4"),"-an","-map","0:v:0",
           "-filter_threads","1","-vf",filtro,"-fps_mode","passthrough",
           "-pix_fmt","rgb24","-f","rawvideo","pipe:1"]
    rgb = np.empty((H,W,3),np.uint8)
    iguais, pico, soma = 0, 0, 0
    def consumir(comparar):
        nonlocal iguais, pico, soma
        inicio = perf_counter()
        with sp.Popen(cmd,stdout=sp.PIPE) as proc:
            try:
                for i in range(total):
                    if proc.stdout.readinto(rgb) != rgb.nbytes:
                        raise ValueError("Quadro incompleto")
                    conferir(rgb,i)
                    if comparar:
                        with Image.open(base / f"{i}.png",formats=["PNG"]) as im:
                            dif = np.abs(np.asarray(im.convert("RGB"),dtype=np.int16)-rgb)
                        maior = int(dif.max())
                        iguais += int(maior == 0)
                        pico = max(pico,maior)
                        soma += int(dif.sum())
                if proc.stdout.read(1) or proc.wait(timeout=15):
                    raise ValueError("Quantidade de quadros inesperada")
            finally:
                if proc.poll() is None:
                    proc.kill()
        return perf_counter()-inicio
    duracao = consumir(False)
    consumir(True)
    return {"leitura_cuda_s":round(duracao,3), "iguais":iguais, "pico_rgb":pico,
            "diferenca_media":round(soma/(total*rgb.size),5)}


def medir(segundos):
    with tempfile.TemporaryDirectory(prefix="fa-sequencial-") as tmp:
        os.environ["PANDORA_DADOS"] = tmp
        from pandora.nucleo.util import TravaGPU
        with TravaGPU("FrameAnything · leitura de teste"):
            base = Path(tmp)
            gerar(base,segundos,marcar)
            n = segundos*FPS
            leitor = abrir(base / "grupo.mp4",FPS)
            assert leitor
            try:
                for i in range(n):
                    conferir(leitor.quadro(i/FPS,lambda:None), i)
                for t,i in [(segundos-.0004,n-1),(segundos,0),(.5,12),(13/FPS,13),(23/FPS,23),
                            (segundos+.5,12),(.5,12),(0,0)]:
                    conferir(leitor.quadro(t, lambda:None), i)
            finally:
                leitor.fechar()
            tempos = referencia(base,n)
            valores = dict(zip(("busca_s","canvas_s","png_s","transporte_s","converter_s"),tempos.round(3).tolist()))
            for perfil in ("padrao","bt709"):
                valores[perfil] = sequencial(base,n,perfil)
            return dict(quadros=n, ordem_conferida=True, cortes_e_voltas=True, leitura_chrome_s=round(float(tempos.sum()),3), **valores)


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--segundos",type=int,choices=[3,5,15,30],default=5)
    print(json.dumps(medir(cli.parse_args().segundos)))
