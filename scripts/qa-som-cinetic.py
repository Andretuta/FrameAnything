"""Regressão no arquivo AAC. Um sinal curto seguido de silêncio pode alterar o nível."""
from pathlib import Path
import os
import sys
import tempfile

raiz = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(raiz / "server" / "motores" / "cinetic"), str(raiz)]


def testar(pasta):
    os.environ["PANDORA_DADOS"] = str(pasta)
    from pandora.nucleo.util import TravaGPU
    import numpy as np
    import stage
    from conferencia import medir
    from midia import entrada_sonora

    with TravaGPU("AdStudio · teste de níveis Cinetic"):
        for duracao, fps, origem in ((5, 30, "efeito"), (12, 24, "pulso"), (.5, 60, "silencio")):
            cama = np.zeros((round(duracao * stage.RATE), 2), dtype="f4")
            notas = []
            silencio = origem == "silencio"
            if origem == "pulso":
                t = np.arange(len(cama)) / stage.RATE
                cama[:, 0] = cama[:, 1] = np.sin(2 * np.pi * 760 * t) * .35 * np.exp(-t * 9)
            if origem == "efeito":
                notas = [(0, entrada_sonora(20))]
            arquivo = pasta / (origem + ".m4a")
            stage.audio_master(arquivo, duracao, fps, cama, notas, medir, lambda: None, silent=silencio)
            nivel, pico = medir(arquivo, duracao)
            if silencio:
                assert (nivel, pico) == (None, None)
            else:
                assert abs(nivel + 14) <= .5 and pico < -1, (origem, nivel, pico)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as destino:
        testar(Path(destino))
