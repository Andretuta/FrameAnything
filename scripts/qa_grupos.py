"""Confere os pixels do MP4 baixado sem usar o detector para definir a resposta."""
import base64
import os
from pathlib import Path
import re
import subprocess as sp
import sys
import tempfile
import time
from uuid import uuid4

from PIL import Image, ImageDraw, ImageFont
import numpy as np
from playwright.sync_api import expect

TELEFONE = "+55 (11) 90000-0000"
COMPACTO = "11900000000"
TAMANHOS = {"9x16": (1080, 1920), "4x5": (1080, 1350), "16x9": (1920, 1080)}


def fonte(tamanho):
    return ImageFont.truetype("arial.ttf" if os.name == "nt" else "DejaVuSans.ttf", tamanho)


def tela(y=300, luz=False, txt=TELEFONE, size=28):
    fundo, mensagem, tinta = (
        ("#e9eff1", "#fff", "#243438") if luz else ("#0c171d", "#1f2c34", "#f1f2f2")
    )
    im = Image.new("RGB", (720, 1280), fundo)
    d = ImageDraw.Draw(im)

    def linha(x, y, s, tamanho=29, cor=tinta):
        d.text((x, y), s, fill=cor, font=fonte(tamanho), anchor="lt")

    d.rectangle((0, 0, 719, 110), fill="#00644b")
    linha(110, 28, "Ofertas de teste", 34, "white")
    linha(110, 74, "Apenas administradores", 20, "white")
    d.rounded_rectangle((42, 160, 630, 950), radius=19, fill=mensagem)
    linha(72, 187, "Kit da semana")
    linha(72, 235, "R$ 199,90")
    d.rounded_rectangle((72, 400, 600, 820), radius=15, fill="#e2a050")
    d.ellipse((118, 455, 550, 795), fill="#0c6a74")
    linha(72, 860, "CUPOM CASA", 28)
    linha(72, 905, "Saiba mais", 24)
    if txt:
        linha(88, y, txt, size)
    return im


def amostra(t, continuo=False):
    if continuo:
        # Força movimento a cada quadro e um salto de uma única imagem em
        # cada segundo. A posição independe do resultado do reconhecimento.
        return (314 if t % 24 == 13 else 980 + t * 7 % 257,
                COMPACTO if (t // 24) % 2 else TELEFONE, 24 if (t // 24) % 2 else 30)
    if t is None:
        return 300, TELEFONE, 28
    # O quadro 13 salta para o alto por apenas 1/24 s.
    return (315 if t == 13 else 975 + t % 8 * 32, COMPACTO if t % 2 else TELEFONE, 24 if t % 2 else 30)


def audio_decodificado(arq):
    bruto = sp.check_output([
        "ffmpeg", "-v", "error", "-nostdin", "-i", str(arq), "-map", "0:a:0",
        "-ac", "2", "-ar", "48000", "-f", "f32le", "pipe:1",
    ], timeout=30)
    return np.frombuffer(bruto, dtype="<f4")


def gerar(base, segundos=1, marcar=None):
    tela().save(base/"grupo.png")
    Image.new("RGB", (720, 640), "#b9b049").save(base/"produto.png")
    # Varia apenas a codificação da fonte sintética nos ensaios de duração.
    # O gravador recebe o mesmo pedido e continua verificando cada quadro.
    intra = segundos > 1 and os.environ.get("ESTUDIO_MEDIR_INTRA") == "1"
    cmd = [
        "ffmpeg", "-hide_banner", "-v", "error", "-f", "rawvideo", "-pixel_format", "rgb24",
        "-video_size", "720x1280", "-framerate", "24", "-i", "pipe:0", "-f", "lavfi",
        "-i", f"sine=frequency=400:duration={segundos}", "-map", "0:v", "-map", "1:a",
        "-c:v", "h264_nvenc", *(["-g", "0", "-bf", "0"] if intra else []),
        "-preset", "p5", "-pix_fmt", "yuv420p", "-c:a", "aac",
        "-shortest", "-y", str(base/"grupo.mp4"),
    ]
    with sp.Popen(cmd, stdin=sp.PIPE) as f:
        for i in range(24 * segundos):
            y, numero, tamanho = amostra(i, segundos > 1)
            claro = i >= 12 if segundos == 1 else bool((i // 48) % 2)
            imagem = tela(y, claro, numero, tamanho)
            if marcar is not None:
                marcar(imagem, i)
            f.stdin.write(imagem.tobytes())
        f.stdin.close()
        assert f.wait(timeout=30) == 0
    # A fonte precisa ter um tom audível para a prova de silêncio ser válida.
    assert np.max(np.abs(audio_decodificado(base/"grupo.mp4"))) > .02
    if segundos > 1:
        arquivo = base/"grupo.mp4"
        pacotes = sp.check_output([
            "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "packet=flags",
            "-of", "csv=p=0", str(arquivo),
        ], timeout=15).splitlines()
        chaves = sum(b"K" in p for p in pacotes)
        assert len(pacotes) == segundos*24 and 0 < chaves <= len(pacotes)
        if intra:
            assert chaves == len(pacotes), "A placa não gerou todos os quadros independentes"
        print(f"Fonte sintética · {chaves} de {len(pacotes)} quadros-chave · {arquivo.stat().st_size} bytes", flush=True)


def quadros(arq, w, h):
    """Decodifica o MP4 na placa e entrega cada quadro RGB até o fim do fluxo."""
    cmd = [
        "ffmpeg", "-v", "error", "-nostdin", "-hwaccel", "cuda", "-hwaccel_output_format", "cuda",
        "-i", str(arq), "-vf", "hwdownload,format=nv12,scale=in_color_matrix=bt709",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1",
    ]
    with sp.Popen(cmd, stdout=sp.PIPE) as proc:
        try:
            while dados := proc.stdout.read(w*h*3):
                assert len(dados) == w*h*3
                yield np.frombuffer(dados, np.uint8).reshape(h, w, 3)
            assert proc.wait(timeout=15) == 0
        finally:
            if proc.poll() is None:
                proc.kill()


def conferir_saida(arq, base, continuo=0, comarte=False):
    w, h = TAMANHOS[arq.stem[6:]]
    # Com o motor, 12 quadros de arte entram depois do primeiro vídeo do grupo.
    arte = 12 if comarte else 0
    total = 24 * (continuo or 2) + arte
    if arte:
        from qa_grupos_motor import caixa, conferir_quadro
        geometria = caixa(w, h, TAMANHOS["9x16"])
    erros = []
    precos = cupons = vistos = 0
    montagem = Image.new("RGB", (340*4, 420), "#121212")
    destaques = (1, 13, 30, 42) if arte else (1, 13, 24, 38)
    for i, img in enumerate(quadros(arq, w, h)):
        assert i < total, (arq.stem, "quadros a mais")
        vistos += 1
        if i in destaques:
            reduz = Image.fromarray(img)
            reduz.thumbnail((338, 419))
            montagem.paste(reduz, (destaques.index(i)*340+(340-reduz.width)//2, 0))
        if arte and 24 <= i < 36:
            ok, x = conferir_quadro(img, i-24, 24, *geometria)
            if not ok:
                erros.append(("arte", i, x))
            continue
        q = i - arte if i >= 36 else i  # mesmo quadro do ensaio sem arte
        # A segunda cena recorta os últimos 12 quadros do primeiro vídeo.
        y, numero, tamanho = (amostra(q, True) if continuo else
                              amostra(q if q < 24 else (q-12 if q < 36 else None)))
        altura = h//2 if not continuo and 24 <= q < 36 else h
        k = min(altura/1280, w/720)
        ox, oy = (w-720*k)/2, h-altura+(altura-k*1280)/2

        def reg(esq, topo, direita, baixo):
            return img[round(oy+topo*k):round(oy+baixo*k),
                       round(ox+esq*k):round(ox+direita*k)].astype("int16")

        # Região integral do texto na fonte de teste, incluindo os últimos dígitos.
        l, t, r, b = fonte(tamanho).getbbox(numero, anchor="lt")
        alvo = reg(88+l, y+t, 88+r, y+b)
        diferenca = int(np.max(np.abs(alvo - np.array([34, 41, 47]))))
        if diferenca > 24:
            erros.append((i, y, diferenca))
        precos += int(reg(72, 235, 180, 253).std() > 25)
        cupons += int(reg(72, 860, 180, 878).std() > 25)
    if os.environ.get("ESTUDIO_CAPTURAS_TESTE"):
        pasta = Path(os.environ["ESTUDIO_CAPTURAS_TESTE"])
        montagem.save(pasta/("conferencia-"+arq.stem+".png"))
    assert vistos == total and not erros and precos == cupons == total - arte, (arq.stem, vistos, erros[:3], precos, cupons)
    # O MP4 mantém uma faixa AAC mesmo no modo mudo. Verificar a forma de
    # onda entregue, sem confiar apenas no rótulo ou no recibo da gravação.
    som = audio_decodificado(arq)
    previsto = total * 4000  # 48 kHz, estéreo, 24 quadros por segundo
    assert previsto <= som.size <= previsto + 4096
    assert not np.count_nonzero(som), "O som protegido chegou à entrega"
    print(arq.stem, total, "quadros, telefone coberto, preço e cupom visíveis, silêncio digital"
          + (", arte do motor em ordem" if arte else ""), flush=True)


def testar(browser, url, janela, botao, auditar, captura):
    continuo = int(os.environ.get("ESTUDIO_MEDIR_GRUPO", "0"))
    if continuo not in (0, 15, 30, 60):
        raise ValueError("Duração de medição inválida")
    motor = os.environ.get("ESTUDIO_QA_MOTOR_GRUPO", "")
    if motor not in ("", "hyperframes", "raea") or (motor and continuo):
        raise ValueError("Use ESTUDIO_QA_MOTOR_GRUPO=hyperframes|raea, sem ESTUDIO_MEDIR_GRUPO")
    with tempfile.TemporaryDirectory() as tmp:
        base = Path(tmp)
        os.environ["PANDORA_DADOS"] = tmp
        sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
        from pandora.nucleo.util import TravaGPU
        with TravaGPU("AdStudio · fonte sintética"):
            gerar(base, continuo or 1)
        p = janela(browser, 1280)
        p.goto(url, wait_until="domcontentloaded")
        api = url + "/api/studio/"
        def salvar(rota, dados):
            r = p.request.post(api+rota, data=dados)
            assert r.ok, (r.status,r.text()[:200])
            return r.json()

        # Mesma referência opaca em duas posições da linha do tempo.
        refs = []
        def cena(arquivo, dupla=False, segundos=.5):
            return dict(id=str(uuid4()), nome="Rolagem", segundos=segundos, inicio=.5 if dupla else 0,
                        fonte="dupla" if dupla else "grupo", efeito="corte", zoom=1, x=50, y=50,
                        campo="nenhum", texto="", nota="", dica="", volume=100,
                        som="segundo" if dupla else "principal", ajuste="conter",
                        arquivo=arquivo, segundo=refs[0] if dupla else None)
        if motor:
            from qa_grupos_motor import ensaiar
            ensaiar(p, url, base, motor, botao, cena, auditar, captura)
        for nome, tipo in [("grupo.mp4","video"), ("produto.png","imagem"), ("grupo.png","imagem"),
                           *([("arte.mp4","video")] if motor else [])]:
            media = dict(id=str(uuid4()), nome=nome, tipo=tipo)
            refs.append(media)
            p.evaluate("""([m,b])=>new Promise((ok,erro)=>{
              const q=indexedDB.open("estudio.midia.v1",1);
              q.onupgradeneeded=()=>q.result.createObjectStore("arquivos");
              q.onsuccess=()=>{
                const tx=q.result.transaction("arquivos","readwrite");
                const arquivo=new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],m.nome,
                  {type:m.tipo==="video"?"video/mp4":"image/png"});
                tx.objectStore("arquivos").put(arquivo,m.id);
                tx.oncomplete=()=>{q.result.close();ok()};
                tx.onabort=()=>erro(tx.error);
              };
              q.onerror=()=>erro(q.error);
            })""", [media,base64.b64encode((base/nome).read_bytes()).decode("ascii")])
        v = p.request.get(api+"chat/montagens/novo").json()
        plano = v["plano"]
        cenas = ([cena(refs[0], segundos=continuo)] if continuo else
                 [cena(refs[0], segundos=1), cena(refs[1], True), cena(refs[2])])
        if motor:
            # Arte do motor, sem som próprio, entre o vídeo do grupo e a tela dividida.
            cenas.insert(1, dict(cena(refs[3]), fonte="video", som="mudo", volume=0))
        plano.update(fps=24, formato="9:16", cenas=cenas)
        edicao = dict(id=v["id"], versao=v["versao"], nome="Grupo de teste", plano=plano)
        salvo = salvar("chat/montagens", dict(aprovar=False, edicao=edicao))
        p.goto(url + "/#/ads/editor/" + salvo["id"])
        if motor:
            p.reload()  # fecha o diálogo da arte antes da montagem do grupo
        botao(p, "Gravar MP4").click()
        g = p.locator("dialog.st-grv[open]")
        expect(g).to_contain_text("Proteção automática do grupo")
        botao(g,"Todo o texto").click()
        expect(botao(g,"Todo o texto")).to_have_attribute("aria-pressed","true")
        extra = g.get_by_label("Cobrir uma faixa fixa adicional")
        extra.check()
        g.get_by_role("slider").last.press("ArrowRight")
        expect(g).to_contain_text("Até · 16%")
        for w in [1280, 390, 320]:
            p.set_viewport_size(dict(width=w,height=840))
            captura(p,"grupo-opcoes-"+str(w))
            auditar(p)
        p.set_viewport_size(dict(width=1280,height=880))
        extra.uncheck()
        botao(g,"Telefones").click()
        if not continuo:
            for f in ["Feed","Horizontal"]:
                g.get_by_role("button",name=re.compile(f+" ·")).click()
        ini=time.perf_counter()
        botao(g, "Gravar MP4" if continuo else "Gravar 3 arquivos").click()
        if continuo:
            import psutil
            anterior = None
            # Amostra o processo do gravador e seus filhos em intervalos
            # regulares. Exclui a aba que conduz o teste e a placa de vídeo.
            servidor = psutil.Process().parent()
            pico = 0
            while time.perf_counter() - ini < 810:
                try:
                    for proc in servidor.children(recursive=True):
                        if any(s.endswith("gravar.py") for s in proc.cmdline()):
                            rss = sum(a.memory_info().rss for a in [proc, *proc.children(recursive=True)])
                            pico = max(rss, pico)
                            break
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    pass
                itens = p.request.get(api+"gravacoes").json()["trabalhos"]
                if itens and itens[0]["etapa"] != anterior:
                    anterior = itens[0]["etapa"]
                    print(round(time.perf_counter() - ini, 2), anterior, flush=True)
                    if anterior in ("concluido", "cancelado", "interrompido", "falhou"):
                        break
                p.wait_for_timeout(200)
        if continuo:
            print("Pico amostrado do gravador e filhos (MiB)", round(pico/1024**2,1),flush=True)
        expect(g).to_contain_text(re.compile("Proteção aplicada|Não concluído|Interrompido"), timeout=810000)
        expect(g).to_contain_text("Proteção aplicada", timeout=1000)
        print("Tempo total até a entrega local",round(time.perf_counter()-ini,2),"s")
        total = 24 * (continuo or 2) + (12 if motor else 0)
        resultados = p.request.get(api+"gravacoes").json()["trabalhos"][0]["resultados"]
        assert len(resultados) == (1 if continuo else 3)
        for r in resultados:
            quantos = r["protecao"].get("sequenciais",0)
            esperado = (total if continuo else 36) if os.environ.get("ESTUDIO_QA_LEITURA")=="1" else 0
            assert quantos == esperado, (r["formato"],quantos,esperado)
            print(r["formato"], quantos, "quadros por leitura sequencial", flush=True)
        expect(g).to_contain_text(f"{total} de {total}")
        expect(g).to_contain_text("Sem som")
        auditar(p)
        captura(p,"grupo-concluido")
        for formato in (["9:16"] if continuo else ["9:16","4:5","16:9"]):
            if not continuo:
                botao(g,formato).click()
            with p.expect_download() as arq:
                g.get_by_role("link",name=re.compile("Baixar MP4")).click()
            arquivo=base/("video-"+formato.replace(":","x")+".mp4")
            arq.value.save_as(arquivo)
            with TravaGPU("AdStudio · verificar pixels de saída"):
                conferir_saida(arquivo,base,continuo,bool(motor))
        p.close()
