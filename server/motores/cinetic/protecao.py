"""Proteção da origem e segunda leitura dos quadros efetivamente codificados."""
import base64
import hashlib
import io
import math
import subprocess as sp
from bisect import bisect_right
from collections import OrderedDict
from PIL import Image
from detector import Detector


def unir(faixas):
    saida = []
    for t, b in sorted(faixas):
        if saida and t <= saida[-1][1] + 1:
            saida[-1][1] = max(b, saida[-1][1])
        else:
            saida.append([t, b])
    return saida


def fontes(montagem, privadas):
    cenas = []
    for c in montagem["cenas"]:
        itens = [c["arquivo"]]
        if c["fonte"] == "dupla":
            itens.append(c["segundo"])
        if c["fonte"] in ("dupla", "grupo") and itens[-1]["id"] not in privadas:
            raise ValueError("PROTECAO")
        cenas.append([a["id"] for a in itens if a and a["id"] in privadas])
    return cenas


class Protecao:
    def __init__(self, pedido, arquivos):
        self.privadas = {k: a["tipo"] for k, a in arquivos.items() if a["protegido"]}
        self.modo = pedido["protecao"]["modo"]
        self.banda = pedido["protecao"].get("faixa")
        self.lacre = pedido["protecao"]["lacre"]
        self.cortes = [c["frame"] for c in pedido["plano"]["mapa"]]
        self.cenas = fontes(pedido["video"]["montagem"], self.privadas)
        if self.modo not in ("numeros", "texto") or not self.privadas:
            raise ValueError("PROTECAO")
        self.detector = Detector()
        # Somente coordenadas e hashes efêmeros. A política e os modelos são
        # constantes neste processo. Nenhuma reutilização entre dois pedidos.
        self.cache = OrderedDict()
        self.reiniciar()

    def reiniciar(self):
        self.lidos, self.cobertos, self.sem_leitura, self.sequenciais = 0, 0, 0, 0
        self.historico = {}
        self.reconhecidas = set()
        self.ultimo = -1

    def _origem(self, q):
        rgb = q.get("rgb")
        if rgb is not None:
            self.sequenciais += 1
            chave = (rgb.shape, hashlib.sha256(rgb).digest())
        else:
            dados = base64.b64decode(q["png"], validate=True)
            chave = hashlib.sha256(dados).digest()
        if chave not in self.cache:
            if rgb is not None:
                foto = Image.fromarray(rgb)
            else:
                with Image.open(io.BytesIO(dados), formats=["PNG"]) as imagem:
                    if max(imagem.size) > 2160:
                        raise ValueError("PROTECAO")
                    foto = imagem.convert("RGB")
            h = foto.height
            n, caixas = self.detector.analisar(foto, todo_texto=self.modo == "texto")
            margem = max(3, round(.005*h))
            faixas = [(max(0, y-margem), min(h, b+margem)) for _, y, _, b in caixas]
            if self.banda:
                faixas.append((int(self.banda[0]*h/100), math.ceil(self.banda[1]*h/100)))
            self.cache[chave] = h, n, unir(faixas)
            if len(self.cache) > 4096:
                self.cache.popitem(last=False)
        self.cache.move_to_end(chave)
        return self.cache[chave]

    def cobrir(self, i, quadros):
        cena = bisect_right(self.cortes, i) - 1
        if (i != self.ultimo + 1 or cena < 0 or
                [q["id"] for q in quadros] != self.cenas[cena]):
            raise ValueError("PROTECAO")
        self.ultimo = i
        saida = []
        for k, q in enumerate(quadros):
            id_ = q["id"]
            h, n, faixas = self._origem(q)
            self.lidos += 1
            if n:
                self.reconhecidas.add(id_)
            else:
                # Uma transição ou rolagem ilegível recebe uma cobertura total,
                # jamais um quadro liberado por ausência de evidência.
                self.sem_leitura += 1
            anterior = self.historico.get((cena, k), [])
            # A cada quadro há uma leitura própria. A margem temporal é adicional,
            # não uma interpolação que possa saltar um número muito breve.
            proteger = unir(faixas + anterior) if n else [[0, h]]
            self.historico[cena, k] = faixas
            self.cobertos += int(bool(proteger))
            saida.append({"id": id_, "faixas": proteger})
        return saida

    def verificar(self, arquivo, largura, altura, total, conferir, progresso):
        if self.ultimo != total-1 or self.reconhecidas != set(self.privadas):
            raise ValueError("OCR_INCERTO")
        # Lê o MP4 definitivo já comprimido em cada proporção. Não amostra por
        # tempo. Mantém em memória apenas o quadro sob verificação.
        escala = min(1, 1280/max(largura, altura), 736/min(largura, altura))
        w, h = (2*round(x*escala/2) for x in (largura, altura))
        tamanho = w*h*3
        comando = [
            "ffmpeg", "-nostdin", "-hide_banner", "-v", "error", "-xerror",
            "-hwaccel", "cuda", "-hwaccel_output_format", "cuda", "-i", str(arquivo),
            "-map", "0:v:0", "-an", "-filter_threads", "1",
            "-vf", f"scale_cuda={w}:{h}:format=nv12,hwdownload,format=nv12,scale=in_color_matrix=bt709",
            "-fps_mode", "passthrough", "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1"
        ]
        conferidos = set()
        with sp.Popen(comando, stdout=sp.PIPE, stderr=sp.DEVNULL) as proc:
            try:
                for i in range(total):
                    conferir()
                    pixels = proc.stdout.read(tamanho)
                    if len(pixels) != tamanho:
                        raise ValueError("PROTECAO")
                    chave = hashlib.sha256(pixels).digest()
                    if chave not in conferidos:
                        _, risco = self.detector.analisar(Image.frombytes("RGB", (w, h), pixels), final=True)
                        if risco:
                            raise TelefoneVisivel(i)
                        conferidos.add(chave)
                    progresso(i)
                if proc.stdout.read(1) or proc.wait(timeout=15):
                    raise ValueError("PROTECAO")
            finally:
                if proc.poll() is None:
                    proc.kill()
        return {"versao": 1, "modo": self.modo, "lacre": self.lacre, "origens": len(self.privadas),
                "analisados": self.lidos, "cobertos": self.cobertos, "integrais": self.sem_leitura,
                "conferidos": total, "sequenciais": self.sequenciais}


class TelefoneVisivel(ValueError):
    def __init__(self, quadro):
        super().__init__("OCR_RESIDUAL")
        self.quadro = quadro
