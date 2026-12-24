"""Três trilhas originais da galeria de laboratório. O único arquivo escrito é o WAV pedido.

Percussão, baixo e efeitos sintetizados aqui. As quatro falas usam o sintetizador
local eSpeak NG 1.52.0 (GPL-3.0-or-later), voz nativa pt-br, sem MBROLA.
Os tempos de palavras e fonemas dos HTMLs foram medidos com essa versão.
"""

import io
from pathlib import Path
import subprocess
import wave

import numpy as np


TAXA = 48_000
AMOSTRAS = TAXA * 5
VOLTA = 2 * np.pi
ESPEAK = Path(r"C:\Program Files\eSpeak NG\espeak-ng.exe")

# Início em segundos, fala, palavras por minuto, altura e variação melódica.
FALAS = {
    "grupo-narrado": (
        (0.240, "Fone sem fio.", 145, 51, 48),
        (1.850, "No grupo, só quarenta reais!", 145, 56, 61),
    ),
    "dublagem": (
        (0.380, "Eu sei de tudo!", 124, 58, 74),
        (2.450, "Qual era a pergunta?", 122, 44, 58),
    ),
}


def _tempo(duracao):
    return np.arange(round(duracao * TAXA)) / TAXA


def _somar(pista, inicio, som):
    i = round(inicio * TAXA)
    if i < 0 or i + len(som) > len(pista):
        raise ValueError("O trecho de áudio excede os cinco segundos da peça.")
    pista[i:i + len(som)] += som


def _envoltoria(t, queda, ataque=0.003):
    fim = np.minimum(1, (t[-1] - t) / 0.018)
    return np.minimum(1, t / ataque) * np.exp(-queda * t) * fim


def _nota(pista, inicio, hz, ganho, duracao, deslize=0):
    """Som curto de tecla com dois harmônicos e glissando opcional."""
    t = _tempo(duracao)
    fase = VOLTA * (hz * t + deslize * t * t / (2 * duracao))
    timbre = np.sin(fase) + 0.23 * np.sin(2 * fase) + 0.09 * np.sin(3 * fase)
    _somar(pista, inicio, ganho * timbre * _envoltoria(t, 3.5 / duracao, 0.006))


def _batida(pista):
    """120 BPM, duas barras de 4/4. O acorde de resolução ataca no segundo 4."""
    rng = np.random.default_rng(120)
    for i, baixo in enumerate((82.41, 98, 110, 123.47, 130.81, 123.47, 98, 146.83, 82.41)):
        inicio = i * 0.5
        t = _tempo(0.38)
        fase = VOLTA * (53 * t + 3.6 * (1 - np.exp(-39 * t)))
        bumbo = np.sin(fase) + 0.19 * np.sin(2 * fase)
        _somar(pista, inicio, 0.58 * bumbo * _envoltoria(t, 11, 0.0015))
        _nota(pista, inicio + 0.042, baixo, 0.33, 0.86 if i == 8 else 0.40)
        if i == 8:
            for hz in (329.63, 493.88, 659.25, 783.99):
                _nota(pista, inicio, hz, 0.125, 0.94)
            break
        # Palmas nos tempos pares e chimbal no contratempo.
        if i % 2:
            t = _tempo(0.22)
            ruido = rng.standard_normal(t.size)
            palma = np.convolve(ruido, [0.28, 0.5, 0.28, -0.12, -0.46, -0.48], mode="same")
            for atraso, nivel in ((0, 0.20), (0.014, 0.14), (0.028, 0.11)):
                _somar(pista, inicio + atraso, nivel * palma * _envoltoria(t, 22, 0.001))
        t = _tempo(0.11)
        chimbal = np.diff(rng.standard_normal(t.size + 1))
        _somar(pista, inicio + 0.25, 0.058 * chimbal * _envoltoria(t, 42, 0.001))
        _nota(pista, inicio + 0.25, baixo * 4, 0.15, 0.22)
        if i in (3, 7):
            _nota(pista, inicio + 0.375, baixo * 6, 0.10, 0.12)


def _fala(texto, velocidade, altura, variacao):
    args = [str(ESPEAK), "-v", "pt-br", "-b", "1", "-D", "-z", "-a", "92",
            "-s", str(velocidade), "-p", str(altura), "-P", str(variacao),
            "--stdin", "--stdout"]
    resultado = subprocess.run(args, input=texto.encode("utf-8"), capture_output=True,
                               check=True, timeout=12, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    with wave.open(io.BytesIO(resultado.stdout), "rb") as wav:
        if (wav.getnchannels(), wav.getsampwidth()) != (1, 2):
            raise ValueError("O eSpeak NG deve fornecer PCM mono de 16 bits.")
        origem = wav.getframerate()
        # No stdout o eSpeak informa um tamanho provisório no cabeçalho.
        som = np.frombuffer(wav.readframes(5 * origem), dtype="<i2").astype(float) / 32768
    # Janelas nas bordas para interpolar a fala no domínio da frequência sem estalos.
    borda = np.linspace(0, 1, round(0.005 * origem))
    som[:len(borda)] *= borda
    som[-len(borda):] *= borda[::-1]
    n = round(len(som) * TAXA / origem)
    espectro = np.fft.rfft(som)
    hz = np.fft.rfftfreq(len(som), 1 / origem)
    espectro *= np.clip((hz - 60) / 65, 0, 1) * np.clip((8400 - hz) / 2400, 0, 1)
    voz = np.fft.irfft(espectro, n=n) * n / len(som)
    # Compressão suave para manter a fala à frente dos efeitos.
    rms = np.sqrt(np.mean(voz ** 2))
    if rms < 0.0001:
        raise ValueError("O eSpeak NG retornou silêncio.")
    return 0.73 * np.tanh(voz * 0.34 / rms)


def _locucao(pista, item_id):
    for inicio, texto, velocidade, altura, variacao in FALAS[item_id]:
        voz = _fala(texto, velocidade, altura, variacao)
        if item_id == "dublagem":
            # Pequena modulação para destacar o timbre eletrônico do personagem.
            voz *= 1 + 0.105 * np.sin(VOLTA * 36 * np.arange(len(voz)) / TAXA)
            _somar(pista, inicio + 0.031, 0.11 * voz)
        _somar(pista, inicio, voz)
    if item_id == "dublagem":
        sinais = [(0.02, 440, 0.15, 220), (0.16, 660, 0.17, 220),
                  (1.68, 880, 0.16, -115), (1.91, 660, 0.28, -385),
                  (4.34, 440, 0.20, 80), (4.52, 554.37, 0.36, 185)]
    else:
        sinais = [(0.015, 523.25, 0.20, 0), (0.10, 783.99, 0.23, 0),
                  (1.43, 659.25, 0.31, 0), (1.55, 987.77, 0.28, 0),
                  (4.24, 523.25, 0.41, 0), (4.35, 659.25, 0.42, 0),
                  (4.46, 783.99, 0.48, 0)]
    for inicio, hz, duracao, deslize in sinais:
        _nota(pista, inicio, hz, 0.19, duracao, deslize)


def gerar_som(item_id: str, destino: Path) -> None:
    """Grava os cinco segundos da amostra escolhida em WAV PCM16 mono a 48 kHz."""
    pista = np.zeros(AMOSTRAS)
    if item_id == "grupo-direto":
        _batida(pista)
    elif item_id in FALAS:
        _locucao(pista, item_id)
    else:
        raise ValueError(f"Amostra sem trilha de laboratório: {item_id}")
    pico = np.max(np.abs(pista))
    rms = np.sqrt(np.mean(pista ** 2))
    pista *= min(0.76 / pico, 0.135 / rms)
    pcm = np.rint(pista * 32767).astype("<i2")
    with wave.open(str(destino), "wb") as arquivo:
        arquivo.setnchannels(1)
        arquivo.setsampwidth(2)
        arquivo.setframerate(TAXA)
        arquivo.writeframes(pcm.tobytes())
