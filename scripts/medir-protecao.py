"""Microteste com dados sintéticos. Não mede o tempo do vídeo nem executa os modelos."""
import argparse
from pathlib import Path
import json
from time import perf_counter_ns
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server/motores/cinetic"))
import pixels
import detector


def medir(funcoes, n):
    ordem = list(funcoes.items())
    rng = np.random.default_rng(42)
    coletas = {k: [] for k in funcoes}
    for i in range(n + 4):
        rng.shuffle(ordem)
        for nome, f in ordem:
            inicio = perf_counter_ns()
            f()
            ms = (perf_counter_ns() - inicio) / 1e6
            if i >= 4:
                coletas[nome].append(ms)
    return {k: dict(zip(("mediana_ms", "p95_ms"), np.round(np.percentile(v, [50, 95]), 3).tolist()))
            for k, v in coletas.items()}


def executar(n):
    nativo = pixels.nativo()
    rng = np.random.default_rng(27)
    for h, w in ((2, 1), (17, 353), (720, 1280), (1280, 720)):
        rgb = rng.integers(0, 256, (h, w, 3), np.uint8)
        lote = np.zeros((1, 3, (h + 31) // 32 * 32, (w + 31) // 32 * 32), dtype=np.float32)

        def original():
            lote[0, :, :h, :w] = ((rgb[:, :, ::-1] - pixels.MEDIA) * pixels.FATOR).transpose(2, 0, 1)

        funcoes = {"numpy_expressao": original, "numpy_canais": lambda: pixels.numpy_rgb(rgb, lote)}
        if nativo:
            funcoes["rust"] = lambda: nativo(rgb, lote)
        original()
        ref = lote.copy()
        for funcao in funcoes.values():
            lote.fill(0)
            funcao()
            np.testing.assert_array_equal(lote, ref)
    mapa = np.zeros((1280, 720), np.float32)
    for y in range(20, 1250, 62):
        for x in range(16, 600, 165):
            mapa[y:y + 17, x:x + 135] = .93
    resultado = medir(funcoes, n)
    denso = np.zeros_like(mapa, dtype=bool)
    for y in range(10, 1260, 21):
        for x in range(10, 700, 12):
            denso[y:y+12, x:x+7] = True
    for caso, mascara in (("componentes", mapa > .12), ("denso", denso)):
        if detector.componentes(mascara) != detector.componentes_numpy(mascara):
            raise AssertionError("Divergência entre as regiões detectadas")
        metodos = {caso + "_numpy": lambda: detector.componentes_numpy(mascara)}
        if detector._regioes:
            metodos[caso + "_rust"] = lambda: detector.componentes(mascara)
        resultado.update(medir(metodos, n))
    return {"rgb": [w, h], "amostras_por_metodo": n, "igualdade_exata": True,
            "rust_ativo": bool(nativo), "regioes_rust": bool(detector._regioes), "tempos": resultado}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--amostras", type=int, default=40, choices=range(5, 501), metavar="5..500")
    print(json.dumps(executar(parser.parse_args().amostras), ensure_ascii=False, indent=2))
