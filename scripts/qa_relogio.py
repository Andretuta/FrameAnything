"""FA-08/09. Confere MP4 existentes a partir da arte vetorial salva, sem renderizar a cena.

python -B scripts/qa_relogio.py --plano plano.json --video vertical.mp4 \
    --video retrato.mp4 --video horizontal.mp4 --saida G:/ensaios/relogio

O primeiro formato é a referência de pixels. A posição e a rotação vêm do plano,
independentemente dos MP4. --forma segue a numeração do editor, iniciada em 1.
"""

import argparse
from contextlib import closing
from fractions import Fraction
import json
import math
import os
from pathlib import Path
import re
import subprocess as sp
import sys
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image


FORMATOS = {(1080, 1920): "9x16", (1080, 1350): "4x5", (1920, 1080): "16x9"}
FPS, TOTAL = 30, 150
AMOSTRAS = (0, 37, 75, 112, 149)
BUSCAS = (112, 37, 149, 0, 75, 37)
LIMITE_ANGULO, LIMITE_PASSO = 1.5, 1.25
LIMITE_MAE, LIMITE_DIVERGENTES = 3.0, .018


def exigir(condicao, mensagem):
    if not condicao:
        raise ValueError(mensagem)


def hexadecimal(valor):
    exigir(isinstance(valor, str) and re.fullmatch(r"#?[0-9a-fA-F]{6}", valor),
           "Informe a cor do ponteiro em #RRGGBB.")
    return "#" + valor[-6:].upper()


def vetor(graus):
    a = math.radians(graus)
    return complex(math.cos(a), math.sin(a))


def eixo_da_forma(forma):
    """Centroide, eixo e área pelos momentos exatos do polígono. Sem imagem de referência."""
    if forma["tipo"] == "retangulo":
        a, b = forma["largura"] / 2, forma["altura"] / 2
        pontos = [(-a, -b), (a, -b), (a, b), (-a, b)]
    else:
        exigir(forma["tipo"] == "poligono", "O ponteiro precisa ser retângulo ou polígono orientável.")
        pontos = forma["pontos"]
    z = np.array([complex(x, y) for x, y in pontos])
    vizinho = np.roll(z, -1)
    produto = z.conj() * vizinho
    cruz = produto.imag
    dobro = cruz.sum()
    exigir(abs(dobro) > 1e-5, "Ponteiro sem área mensurável.")
    centro = np.sum((z + vizinho) * cruz) / (3 * dobro)
    segundo = np.sum((z*z + z*vizinho + vizinho*vizinho) * cruz) / (6 * dobro) - centro**2
    total = np.sum((abs(z)**2 + produto.real + abs(vizinho)**2) * cruz) / (6 * dobro) - abs(centro)**2
    exigir(total > 0 and abs(segundo) > .5 * total,
           "Não há um eixo alongado inequívoco. Confira a geometria ou indique outra --forma.")
    eixo = np.exp(.5j * np.angle(segundo))
    projecao = (centro * eixo.conjugate()).real
    if projecao < 0:
        eixo = -eixo
    return dict(centro=centro, eixo=eixo, area=abs(dobro)/2, raio=max(abs(z)),
                desvio=math.sqrt((total + abs(segundo)) / 2),
                orientado=abs(projecao) > .12 * max(abs(z)))


def referencia(dados, indice=None, cor=None):
    plano = dados.get("plano", dados)
    exigir(plano.get("fps") == FPS and len(plano.get("cenas", [])) == 1,
           "Esperado um plano com uma única cena a 30 fps.")
    cena = plano["cenas"][0]
    arte = cena.get("composicao", {})
    exigir(cena.get("segundos") == 5 and arte.get("v") == 1,
           "A cena deve ter 5 segundos e uma composição vetorial v1.")
    formas = arte["formas"]
    cores = [hexadecimal(f["cor"]) for f in formas]
    if cor is not None:
        cor = hexadecimal(cor)
    opcoes = []
    for n, forma in enumerate(formas, 1):
        if (indice is not None and n != indice) or (cor and cores[n-1] != cor):
            continue
        if forma["tipo"] in ("retangulo", "poligono") and len({k["graus"] for k in forma["chaves"]}) > 1:
            opcoes.append(n)
    if len(opcoes) > 1:
        voltas = []
        for n in opcoes:
            chaves = formas[n-1]["chaves"]
            if abs(abs(chaves[-1]["graus"] - chaves[0]["graus"]) - 360) < .01:
                voltas.append(n)
        if len(voltas) == 1:
            opcoes = voltas
    exigir(len(opcoes) == 1, f"Ponteiro ambíguo ou ausente. Formas com giro: {opcoes}. "
           "Indique --forma (a partir de 1) ou --cor #RRGGBB.")
    n = opcoes[0]
    forma, cor = formas[n-1], cores[n-1]
    exigir(cores.count(cor) == 1 and cor != str((plano.get("visual") or {}).get("fundo", "")).upper(),
           f"Cor {cor} compartilhada com outra forma ou o fundo. A medição exige cor única.")
    chaves = forma["chaves"]
    t = np.array([k["t"] for k in chaves])
    exigir(t[0] == 0 and t[-1] <= 1000 and np.all(np.diff(t) > 0), "Tempos de chaves inválidos.")
    # O editor inclui o último quadro na curva, inclusive quando há mais de uma volta.
    amostras = np.linspace(0, 1000, TOTAL)
    trilha = {k: np.interp(amostras, t, [c[k] for c in chaves])
              for k in ("x", "y", "graus", "escala", "alpha")}
    exigir(all(np.isfinite(v).all() for v in trilha.values()), "Chave não finita.")
    exigir(trilha["alpha"].min() >= .95 and trilha["escala"].min() > 0,
           "O ponteiro precisa permanecer visível e opaco para a medição por cor.")
    geometria = eixo_da_forma(forma)
    passo = np.diff(trilha["graus"])
    exigir(np.any(abs(passo) > .01), "O plano não apresenta giro mensurável.")
    exigir(max(abs(passo)) < (178 if geometria["orientado"] else 88),
           "O giro entre dois quadros é ambíguo para esta geometria.")
    return dict(**geometria, **trilha, cena=cena, visual=plano.get("visual") or {},
                forma=n, cor=cor, rgb=tuple(bytes.fromhex(cor[1:])))


def palco(ref, tamanho, i):
    """Centro e lado da caixa de ArteProgramada.jsx após os movimentos de PalcoMontagem.jsx."""
    w, h = tamanho
    cena, visual = ref["cena"], ref["visual"]
    efeito = cena.get("efeito", "corte")
    p = i / TOTAL
    intensidade = 1 - visual.get("naturalidade", 0) / 100
    movimento = visual.get("movimento", 100) / 100 * (.45 + .55 * intensidade)
    ampliacao = {"aproximar": .22 * p, "recuar": .22 * (1-p), "panorama": .2,
                 "expandir": -.17 * max(0, 1 - 2*i/FPS)**3}.get(efeito, 0)
    zoom = cena.get("zoom", 1) * (1 + movimento * ampliacao)
    deslocamento = w * (p - .5) * .18 * movimento if efeito == "panorama" else 0
    angulo = 0
    if efeito == "recorte":
        angulo = -.8 if math.floor(i/FPS * 12) % 2 else .3
        zoom *= 1.05
    origem = complex(w*cena.get("x", 50)/100, h*cena.get("y", 50)/100)
    centro = origem + deslocamento + (complex(w/2, .4*h) - origem) * zoom * vetor(angulo)
    lado = .78 * min(tamanho) * zoom
    return centro, lado, angulo


def medir_nuvem(pontos, ref, i, pivo, escala, giro):
    """Estima o eixo pela covariância dos pixels, sem impor a orientação prevista à seleção."""
    area = ref["area"] * escala**2
    exigir(len(pontos) >= max(15, .35 * area) and len(pontos) < 1.6 * area,
           f"Área na cor {ref['cor']} incompatível, {len(pontos)} pixels para {area:.1f} esperados.")
    centro = pontos.mean()
    deslocados = pontos - centro
    segundo = np.mean(deslocados**2)
    total = np.mean(abs(deslocados)**2)
    exigir(abs(segundo) > .4 * total, "Pixels do ponteiro sem eixo identificável.")
    desvio = math.sqrt((total + abs(segundo)) / 2)
    esperado = escala * ref["desvio"]
    exigir(.65 * esperado <= desvio <= 1.35 * esperado, "Comprimento do ponteiro divergente.")
    eixo = np.exp(.5j * np.angle(segundo))
    if ref["orientado"] and ((centro - pivo) * eixo.conjugate()).real < 0:
        eixo = -eixo
    rotacao = vetor(ref["graus"][i] + giro)
    eixo_plano = ref["eixo"] * rotacao
    erro = math.degrees(np.angle(eixo / eixo_plano))
    if not ref["orientado"]:
        erro = (erro + 90) % 180 - 90
    centro_plano = pivo + rotacao * ref["centro"] * escala
    diferenca = (centro - centro_plano) / eixo_plano
    # A tampa do eixo pode encobrir a base. A folga longitudinal não se aplica à lateral.
    exigir(abs(diferenca.real) < max(4, .14 * ref["raio"] * escala) and
           abs(diferenca.imag) < max(3, .035 * esperado),
           f"Centro do ponteiro divergente, desvios longitudinal/lateral de {diferenca.real:.2f}/{diferenca.imag:.2f} px.")
    exigir(abs(erro) <= LIMITE_ANGULO, f"Ângulo divergiu do plano em {erro:.3f}°.")
    return dict(quadro=i, graus=float(ref["graus"][i]), graus_medidos=float(ref["graus"][i] + erro),
                erro_graus=erro, centro_px=[float(centro.real), float(centro.imag)],
                centro_plano_px=[float(centro_plano.real), float(centro_plano.imag)], pixels=len(pontos))


def medir(rgb, ref, i, caixa):
    centro, lado, giro = caixa
    pivo = centro + complex(ref["x"][i], ref["y"][i]) * vetor(giro) * lado / 1000
    escala = lado * ref["escala"][i] / 1000
    raio = ref["raio"] * escala + 5
    x, y = max(0, math.floor(pivo.real - raio)), max(0, math.floor(pivo.imag - raio))
    corte = rgb[y:math.ceil(pivo.imag + raio), x:math.ceil(pivo.real + raio)]
    # A subamostragem de crominância do H.264 afeta principalmente as bordas.
    mascara = np.ones(corte.shape[:2], dtype=bool)
    for canal, valor in enumerate(ref["rgb"]):
        mascara &= abs(corte[:, :, canal].astype(np.int16) - valor) <= 48
    linhas, colunas = np.nonzero(mascara)
    pontos = (x + colunas + .5) + 1j * (y + linhas + .5)
    return medir_nuvem(pontos, ref, i, pivo, escala, giro)


def movimento(anterior, atual):
    passo = atual["graus"] - anterior["graus"]
    erro = atual["erro_graus"] - anterior["erro_graus"]
    observado = passo + erro
    if abs(passo) >= .55:
        exigir(observado / passo > .2, "Ponteiro congelado ou girando ao contrário.")
    exigir(abs(erro) <= LIMITE_PASSO, f"Salto de movimento. Passo medido {observado:.3f}°, esperado {passo:.3f}°.")
    return abs(erro)


def fracao_comum(ref, i, tamanhos):
    # Zoom e panorâmica podem cortar uma margem diferente em cada formato.
    fracao = 1
    for w, h in tamanhos:
        centro, lado, _ = palco(ref, (w, h), i)
        sobra = min(centro.real, w - centro.real, centro.imag, h - centro.imag)
        fracao = min(fracao, 2 * sobra / lado)
    exigir(fracao >= .60, "Área comum insuficiente para comparar a arte entre formatos.")
    return fracao


def normalizar(rgb, caixa, fracao):
    centro, lado, _ = caixa
    raio = .5 * lado * fracao
    x, y = centro.real, centro.imag
    h, w = rgb.shape[:2]
    regiao = (max(0, x-raio), max(0, y-raio), min(w, x+raio), min(h, y+raio))
    return np.asarray(Image.fromarray(rgb).resize((224, 224), Image.Resampling.BOX, box=regiao))


def comparar(imagem, referencia):
    erro = abs(imagem.astype(np.int16) - referencia)
    mae = float(erro.mean())
    fracao = float((erro.max(axis=2) > 40).mean())
    exigir(mae <= LIMITE_MAE and fracao <= LIMITE_DIVERGENTES,
           f"Arte divergente do primeiro formato. Erro médio RGB {mae:.2f}, {fracao:.2%} de pixels fora da tolerância.")
    return mae, fracao


def metadados(dados):
    videos = [s for s in dados["streams"] if s["codec_type"] == "video"]
    sons = [s for s in dados["streams"] if s["codec_type"] == "audio"]
    exigir("mp4" in dados["format"]["format_name"].split(","), "O contêiner precisa ser MP4.")
    exigir(len(videos) == 1 and videos[0]["codec_name"] == "h264", "Esperada uma faixa de vídeo H.264.")
    exigir(len(sons) <= 1, "Mais de uma faixa de áudio.")
    video = videos[0]
    tamanho = video["width"], video["height"]
    exigir(tamanho in FORMATOS, f"Resolução inesperada {tamanho}.")
    exigir(video.get("sample_aspect_ratio", "1:1") in ("1:1", "N/A"), "Pixels não quadrados.")
    exigir(not any(item.get("rotation", 0) for item in video.get("side_data_list", [])),
           "O arquivo contém rotação de exibição.")
    exigir(Fraction(video["avg_frame_rate"]) == FPS and Fraction(video["r_frame_rate"]) == FPS,
           "Taxa de quadros diferente de 30 fps.")
    exigir(abs(float(video["duration"]) - 5) <= .001 and abs(float(dados["format"]["duration"]) - 5) <= .025,
           "Duração diferente de cinco segundos.")
    tb = Fraction(video["time_base"])
    pts = sorted(int(p["pts"]) for p in dados["packets"] if p["stream_index"] == video["index"])
    exigir(len(pts) == TOTAL and all(abs(pts[i] * tb - Fraction(i, FPS)) <= Fraction(1, 1000)
                                    for i in range(TOTAL)), "Esperados 150 instantes consecutivos a 30 fps.")
    return tamanho, sons[0] if sons else None


def inspecionar(arquivo):
    # Os horários vêm dos pacotes. O ffprobe não precisa decodificar quadros aqui.
    campos = ("stream=index,codec_type,codec_name,width,height,sample_aspect_ratio,avg_frame_rate,"
              "r_frame_rate,time_base,duration,channels,sample_rate:stream_side_data=rotation:"
              "format=format_name,duration:packet=stream_index,pts")
    bruto = sp.check_output(["ffprobe", "-v", "error", "-of", "json", "-show_entries", campos,
                            str(arquivo)], timeout=20)
    return metadados(json.loads(bruto))


def silencio(arquivo, som):
    if som is None:
        return "sem faixa"
    # Manter os canais independentes. O downmix poderia cancelar sons em oposição de fase.
    bruto = sp.check_output(["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", str(arquivo),
                            "-map", "0:a:0", "-vn", "-f", "f32le", "pipe:1"], timeout=25)
    amostras = np.frombuffer(bruto, dtype="<f4")
    canais, taxa = int(som["channels"]), int(som["sample_rate"])
    exigir(canais > 0 and taxa > 0 and 5*taxa <= amostras.size/canais <= 5*taxa + 2048,
           "Duração da faixa de áudio incompatível com cinco segundos.")
    exigir(not np.count_nonzero(amostras), "A faixa de áudio não está em silêncio digital.")
    return "uma faixa em silêncio digital"


def decodificar(arquivo, tamanho, busca=None):
    """A cadeia exige quadros CUDA. Falha de hardware encerra o ensaio."""
    w, h = tamanho
    cmd = ["ffmpeg", "-v", "error", "-nostdin", "-xerror", "-hwaccel", "cuda",
           "-hwaccel_output_format", "cuda", "-noautorotate"]
    if busca is not None:
        # Buscar entre o PTS anterior e o solicitado evita arredondar 1/30 para o quadro seguinte.
        cmd += ["-ss", f"{max(0, busca - .25)/FPS:.9f}"]
    cmd += ["-i", str(arquivo), "-map", "0:v:0", "-an", "-vf",
            "scale_cuda=format=nv12,hwdownload,format=nv12,scale=in_color_matrix=bt709",
            "-fps_mode", "passthrough", "-pix_fmt", "rgb24"]
    if busca is not None:
        cmd += ["-frames:v", "1"]
    cmd += ["-f", "rawvideo", "pipe:1"]
    with sp.Popen(cmd, stdout=sp.PIPE) as proc:
        try:
            for i in range(TOTAL if busca is None else 1):
                dados = proc.stdout.read(w*h*3)
                exigir(len(dados) == w*h*3, f"Quadro {i if busca is None else busca} incompleto na leitura CUDA.")
                yield np.frombuffer(dados, dtype=np.uint8).reshape(h, w, 3)
            exigir(not proc.stdout.read(1), "O vídeo contém quadros excedentes.")
            exigir(proc.wait(timeout=15) == 0, "Falha do FFmpeg na leitura CUDA.")
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait(timeout=10)


def analisar(arquivo, tamanho, ref, saida, base, fracoes):
    formato = FORMATOS[tamanho]
    primeira = not base
    medicoes, passos, amostras = [], [], {}
    anterior = None
    with closing(decodificar(arquivo, tamanho)) as quadros:
        for i, rgb in enumerate(quadros):
            try:
                caixa = palco(ref, tamanho, i)
                medicao = medir(rgb, ref, i, caixa)
                if medicoes:
                    passos.append(movimento(medicoes[-1], medicao))
                imagem = normalizar(rgb, caixa, fracoes[i])
                if anterior is not None and abs(ref["graus"][i] - ref["graus"][i-1]) >= .1:
                    exigir(not np.array_equal(imagem, anterior), "Arte congelada durante o giro.")
                anterior = imagem
                if primeira:
                    base.append(imagem)
                else:
                    mae, fracao = comparar(imagem, base[i])
                    medicao.update(mae_rgb=mae, fracao_divergente=fracao)
                medicoes.append(medicao)
                if i in AMOSTRAS:
                    amostras[i] = rgb
                    Image.fromarray(rgb).save(saida / f"{formato}-{i:03d}.png")
            except ValueError as erro:
                raise ValueError(f"{formato}, quadro {i}: {erro}") from erro
    exigir(len(medicoes) == TOTAL, "Leitura incompleta da sequência.")
    for i in BUSCAS:
        (novamente,) = decodificar(arquivo, tamanho, i)
        exigir(np.array_equal(novamente, amostras[i]), f"{formato}, busca divergente no quadro {i}.")
    erros = [m["erro_graus"] for m in medicoes]
    resumo = dict(quadros=len(medicoes), erro_angular_max=max(map(abs, erros)),
                  erro_passo_max=max(passos), buscas_identicas=list(BUSCAS),
                  giro_medido=float(ref["graus"][-1] - ref["graus"][0] + erros[-1] - erros[0]))
    if not primeira:
        resumo.update(mae_rgb_max=max(m["mae_rgb"] for m in medicoes),
                      fracao_divergente_max=max(m["fracao_divergente"] for m in medicoes))
    print(formato, json.dumps(resumo, ensure_ascii=False), flush=True)
    return dict(**resumo, medicoes=medicoes)


def executar(args):
    exigir(args.saida.is_absolute(), "--saida deve ser um caminho absoluto.")
    ref = referencia(json.loads(args.plano.read_text(encoding="utf-8-sig")), args.forma, args.cor)
    videos = {}
    for arquivo in args.video:
        arquivo = arquivo.resolve(strict=True)
        exigir(arquivo.is_file() and arquivo.suffix.lower() == ".mp4", "Informe um arquivo .mp4 local.")
        tamanho, som = inspecionar(arquivo)
        exigir(tamanho not in videos, "Formato repetido: " + FORMATOS[tamanho])
        videos[tamanho] = (arquivo, som)
    exigir(args.parcial or videos.keys() == FORMATOS.keys(),
           "Informe um --video para cada formato: 9:16, 4:5 e 16:9. Use --parcial só para um ensaio incompleto.")
    fracoes = [fracao_comum(ref, i, videos) for i in range(TOTAL)]
    relatorio = dict(forma=ref["forma"], cor=ref["cor"], eixo_orientado=bool(ref["orientado"]),
                     formato_referencia=FORMATOS[next(iter(videos))], fracao_comum_min=min(fracoes),
                     giro_plano=float(ref["graus"][-1] - ref["graus"][0]),
                     formatos_completos=len(videos) == 3, videos={})
    print("Referência", json.dumps(relatorio, ensure_ascii=False), flush=True)
    args.saida.mkdir(exist_ok=True, parents=True)
    base = []
    with TemporaryDirectory() as pasta:
        os.environ["PANDORA_DADOS"] = pasta
        sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
        from pandora.nucleo.util import TravaGPU
        with TravaGPU("FrameAnything · conferir relógio da IA"):
            for tamanho, (arquivo, som) in videos.items():
                audio = silencio(arquivo, som)
                resultado = analisar(arquivo, tamanho, ref, args.saida, base, fracoes)
                relatorio["videos"][FORMATOS[tamanho]] = dict(audio=audio, **resultado)
    (args.saida / "inspecao-relogio.json").write_text(
        json.dumps(relatorio, indent=2, ensure_ascii=False, allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--plano", type=Path, required=True)
    parser.add_argument("--video", type=Path, action="append", required=True)
    parser.add_argument("--saida", type=Path, required=True)
    parser.add_argument("--forma", type=int, help="Índice do ponteiro no editor, a partir de 1.")
    parser.add_argument("--cor", help="Cor original do ponteiro, em #RRGGBB.")
    parser.add_argument("--parcial", action="store_true", help="Aceitar apenas os formatos informados.")
    try:
        executar(parser.parse_args())
    except (KeyError, IndexError, TypeError, ValueError, OSError, sp.SubprocessError) as falha:
        sys.exit(f"Falha na inspeção do relógio: {falha}")
