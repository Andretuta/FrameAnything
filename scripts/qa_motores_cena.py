import io, os, sys, subprocess as sp, math, time
import numpy as np
from contextlib import suppress
from pathlib import Path
from tempfile import TemporaryDirectory
sys.path[:0]=[str(Path(__file__).resolve().parents[1]),str(Path(__file__).resolve().parent)]

def conferir(arquivo):
    erros = [[], [], []]
    cmd = ["ffmpeg","-v","error","-nostdin","-xerror","-hwaccel","cuda","-hwaccel_output_format","cuda",
           "-i",str(arquivo),"-an","-vf","scale_cuda=360:640:format=nv12,hwdownload,format=nv12,scale=in_color_matrix=bt709",
           "-fps_mode","passthrough","-pix_fmt","rgb24","-f","rawvideo","pipe:1"]
    with sp.Popen(cmd,stdout=sp.PIPE) as proc:
        try:
            for i in range(450):
                rgb = np.frombuffer(proc.stdout.read(640*360*3),np.uint8).reshape(640,360,3)
                r,g,b = rgb[156:356,80:280].transpose(2,0,1)
                y,x = np.nonzero((r > 165) & (g < 161) & (g > 65) & (b < 115))
                assert len(x)>20,(i,len(x))
                angulo = math.degrees(math.atan2(x.mean()-99.5,99.5-y.mean()))%360
                erro = abs((angulo-360*(i%150)/149+180)%360-180)
                erros[i//150].append(erro)
            assert not proc.stdout.read(1) and proc.wait(timeout=10)==0
        finally:
            if proc.poll() is None:
                proc.kill()
    print("Erro máximo de rotação por cena, em graus", [round(max(e),3) for e in erros])
    assert all(max(e)<1 for e in erros)
    from qa_grupos import audio_decodificado
    som = audio_decodificado(arquivo)
    assert 15*48000*2 <= som.size <= 15*48000*2 + 4096
    if "--som" in sys.argv:
        # Um único sinal curto na entrada de cada cena. Não há trilha externa.
        faixa = np.abs(som).reshape(-1,2).max(axis=1)
        # O AAC cria pré-eco fraco perto dos cortes. Permitir até 2 ms antes do
        # corte e exigir três ataques distintos no primeiro quadro das cenas.
        audiveis = np.flatnonzero(faixa>.01)
        grupos = np.split(audiveis, np.flatnonzero(np.diff(audiveis)>1600)+1)
        assert len(grupos)==3
        silencio = faixa.copy()
        for i, grupo in enumerate(grupos):
            inicio = i*5*48000
            assert inicio <= grupo[0] < inicio+1600 and grupo[-1] < inicio+12000
            silencio[max(0,inicio-96):inicio+12000]=0
        assert np.max(silencio)<.001
        print("Ataques (s)",[round(float(g[0])/48000,5) for g in grupos])
    else:
        assert not np.count_nonzero(som), "Esperado silêncio digital"

def derrubar(motores):
    import psutil
    limite = time.monotonic()+50
    vistos = set(psutil.pids())
    while time.monotonic() < limite:
        # Só os processos novos: ler a linha de comando de todos demora mais que um quadro.
        for pid in set(psutil.pids())-vistos:
            vistos.add(pid)
            with suppress(psutil.Error):
                p = psutil.Process(pid)
                if p.name().startswith("raea") and Path(p.exe()).is_relative_to(motores) and "render" in p.cmdline():
                    time.sleep(.3)
                    p.kill()
                    return
        time.sleep(.05)
    raise AssertionError("O RAEA não chegou a abrir")

def comparar(arquivo, resto):
    from PIL import Image
    for n, foto in zip(map(int,resto[:len(resto)//2]), resto[len(resto)//2:]):
        rgb = sp.run(["ffmpeg","-v","error","-nostdin","-i",arquivo,"-vf",
                      f"select=between(n\\,{n-1}\\,{n+1}),scale=in_color_matrix=bt709","-fps_mode","passthrough",
                      "-pix_fmt","rgb24","-f","rawvideo","pipe:1"],stdout=sp.PIPE,check=True).stdout
        video = np.frombuffer(rgb,np.uint8).reshape(3,1920,1080,3).astype(np.int16)
        avulso = np.asarray(Image.open(foto).convert("RGB"),np.int16)
        # O MP4 arredonda as cores do fundo. O contorno do ponteiro é que diz se o instante é o mesmo.
        errados = [int((np.abs(v-avulso).max(axis=2)>40).sum()) for v in video]
        print("Quadro",n,"avulso x MP4, pixels diferentes no anterior, no mesmo e no seguinte",errados)
        assert errados[1]*2 < min(errados[0],errados[2])

if __name__ == "__main__":
    if sys.argv[1] == "--derrubar":
        derrubar(Path(sys.argv[2]))
        sys.exit()
    if "--quadros" in sys.argv:
        comparar(sys.argv[1], sys.argv[3:])
        sys.exit()
    with TemporaryDirectory() as pasta:
        os.environ["PANDORA_DADOS"]=pasta
        from pandora.nucleo.util import TravaGPU
        with TravaGPU("FrameAnything · conferir mostradores"):
            conferir(Path(sys.argv[1]))
