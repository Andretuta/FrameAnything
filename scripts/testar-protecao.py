"""Regressões determinísticas da proteção. Não precisa de vídeo, GPU ou rede."""
from pathlib import Path
import base64
import io
import sys
import unittest
from unittest.mock import patch

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"server/motores/cinetic"))
import detector
import pixels
from protecao import Protecao, fontes, unir


class Numeros(unittest.TestCase):
    def test_telefones(self):
        for t in ["11 90000-0000", "(11) 90000 0000", "١١–٩٠٠٠٠–٠٠٠٠", "00 000 00",
                  "+55 (11) 9OOO0-OO0O", "１１９００００００００", "11 9.0000.0000"]:
            self.assertTrue(detector.suspeita(t, .99, True))
            self.assertTrue(detector.suspeita(t, .99))

    def test_precos_e_incertezas(self):
        self.assertFalse(detector.suspeita("R$ 199,90", .995))
        self.assertFalse(detector.suspeita("CUPOM CASA", .99))
        for t in ["+1", "9999", "123", "(11)", ""]:
            self.assertTrue(detector.suspeita(t, .99))
        self.assertTrue(detector.suspeita("R$ 19,90", .3))
        self.assertFalse(detector.suspeita("1999", .99, True))

    def test_mapa_conexo_e_margens(self):
        m = np.zeros((32, 80), dtype=bool)
        m[5:9, 1:11] = m[5:9, 15:24] = m[9:12, 3:21] = True
        m[19:23, 8:16] = True
        self.assertEqual(detector.componentes(m), [(1, 5, 24, 12), (8, 19, 16, 23)])
        self.assertEqual(detector.agrupar([(2, 3, 8, 9), (10, 4, 25, 10)]), [(2, 3, 25, 10)])
        self.assertEqual(detector.ampliar((0, 0, 10, 10), 10, 10, 3, 2), (0, 0, 10, 10))
        self.assertEqual(unir([(2, 9), (10, 15), (1, 4), (22, 25)]), [[1, 15], [22, 25]])

    def test_ruido_excessivo_falha(self):
        with self.assertRaisesRegex(ValueError, "OCR_INCERTO"):
            detector.componentes(np.indices((540, 900))[1] % 2 == 0)
        with self.assertRaisesRegex(ValueError, "OCR_INCERTO"):
            detector.agrupar([(0, 1, 2, 3)] * 451)


class Regioes(unittest.TestCase):
    def test_mesma_ordem_e_mesmas_conexoes(self):
        rng = np.random.default_rng(20261221)
        for a, b in ((1, 1), (1, 37), (67, 1), (2, 5), (73, 98), (64, 63), (137, 79)):
            for densidade in (0., .01, .1, .35, .5, .79, .99, 1.):
                m = rng.random((a, b)) < densidade
                for mascara in (m, m[::-1], m.T):
                    self.assertEqual(detector.componentes(mascara), detector.componentes_numpy(mascara))
        # Regiões conectadas apenas na diagonal, um vão e várias fusões.
        m = np.zeros((31, 65), dtype=bool)
        m[:8, ::2] = m[8, :] = m[9:14, 7::3] = True
        m[17:20, 16:22] = m[20:23, 22:29] = True
        self.assertEqual(detector.componentes(m), [(0, 0, 65, 14), (16, 17, 29, 23)])

    def test_capacidade_e_guarda_do_destino(self):
        if not detector._regioes:
            self.skipTest("Rust opcional indisponível")
        import ctypes
        localizar = pixels._biblioteca().regioes_v1
        localizar.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t,
                             ctypes.c_size_t, ctypes.c_void_p, ctypes.c_size_t]
        localizar.restype = ctypes.c_int
        m = np.ones((5, 7), dtype=bool)
        blocos = np.full((5+2)*4*5+2, 0xffffffff, dtype=np.uint32)
        destino = blocos[1:-1]
        p, q, n = m.ctypes.data, destino.ctypes.data, destino.size
        for args in [(None,35,7,5,q,n), (p,34,7,5,q,n), (p,35,0,5,q,n),
                     (p,35,7,5,q+1,n), (p,35,7,5,q,n-1), (p,35,7,5,None,n)]:
            self.assertEqual(localizar(*args), -1)
        self.assertTrue((blocos == 0xffffffff).all())
        self.assertEqual(localizar(p,35,7,5,q,n), 1)
        self.assertEqual(destino[:4].tolist(), [0,0,7,5])
        self.assertEqual(blocos[[0,-1]].tolist(), [0xffffffff,0xffffffff])

    def test_limite_de_segmentos(self):
        m = np.zeros((601, 400), dtype=bool)
        m[:, ::2] = True
        self.assertEqual(detector.componentes(m[:600]), [])
        with self.assertRaisesRegex(ValueError, "OCR_INCERTO"):
            detector.componentes(m)

    def test_alternativa_portatil(self):
        m = np.ones((3, 10), dtype=bool)
        with patch.object(detector, "_regioes", None):
            self.assertEqual(detector.componentes(m), [(0, 0, 10, 3)])
        with patch.object(pixels.ctypes, "CDLL", side_effect=OSError()):
            self.assertIsNone(pixels.nativo())
            self.assertIsNone(pixels.regioes_nativas())
        with patch.object(pixels.ctypes, "CDLL", return_value=object()):
            self.assertIsNone(pixels.regioes_nativas())


class Transporte(unittest.TestCase):
    def test_faixas_no_png_e_original_intacto(self):
        rng = np.random.default_rng(102)
        for h, w, faixas in [(1,1,[]), (1,1,[[0,1]]), (25,17,[[0,1],[3,7],[9,25]]),
                              (1280,720,[[0,4],[63,165],[900,1280]])]:
            rgb = rng.integers(0,256,(h,w,3),np.uint8)
            original = rgb.copy()
            esperado = rgb.copy()
            for de, ate in faixas:
                esperado[de:ate] = (34,41,47)
            for func in (pixels._filtrar, None):
                with patch.object(pixels, "_filtrar", func):
                    dados = pixels.png_coberto(rgb,faixas)
                    with Image.open(io.BytesIO(dados),formats=["PNG"]) as imagem:
                        self.assertEqual(imagem.mode,"RGB")
                        np.testing.assert_array_equal(imagem, esperado)
                    np.testing.assert_array_equal(rgb,original)

    def test_entrada_incoerente_nunca_e_enviada(self):
        rgb = np.full((7,11,3),70,np.uint8)
        for faixas in [[[-1,1]],[[0,8]],[[2,2]],[[4,6],[2,3]],[[2,5],[4,6]],[[True,2]],[[0,1.2]]]:
            with self.assertRaisesRegex(ValueError, "PROTECAO"):
                pixels.png_coberto(rgb,faixas)
        for a in (rgb[:,::2],rgb.astype(np.uint16),rgb[:,:,0],rgb[:0]):
            with self.assertRaisesRegex(ValueError, "PROTECAO"):
                pixels.png_coberto(a,[])
        with patch.object(pixels.ctypes,"CDLL",return_value=object()):
            self.assertIsNone(pixels.filtro_nativo())

    def test_limites_do_filtro_antes_de_escrever(self):
        if not pixels._filtrar:
            self.skipTest("Rust opcional indisponível")
        import ctypes
        f = pixels._biblioteca().cobrir_png_v1
        f.argtypes = [ctypes.c_void_p,ctypes.c_size_t]*2 + [ctypes.c_size_t]*2 + [ctypes.c_void_p,ctypes.c_size_t]
        f.restype = ctypes.c_int
        src = np.zeros(18,np.uint8)
        dest = np.full(23,133,np.uint8)
        pares = np.array([[0,2],[1,3]],np.uint32)
        a,b,c = src.ctypes.data,dest.ctypes.data+1,pares.ctypes.data
        for args in [(None,18,b,21,2,3,c,1),(a,17,b,21,2,3,c,1),(a,18,b,20,2,3,c,1),
                     (a,18,b,21,2,3,c,2),(a,18,b,21,2,3,c+1,1),(a,18,b,21,2,3,None,1)]:
            self.assertEqual(f(*args),0)
            self.assertTrue((dest==133).all())
        self.assertEqual(f(a,18,b,21,2,3,c,1),1)
        self.assertEqual(dest[[0,-1]].tolist(),[133,133])


class Cobertura(unittest.TestCase):
    def setUp(self):
        self.fonte = {"id":"x", "tipo":"imagem"}
        cena = {"fonte":"grupo", "arquivo":self.fonte}
        p = {"protecao":{"modo":"numeros", "lacre":"ensaio"}, "plano":{"mapa":[{"frame":0}]},
             "video":{"montagem":{"cenas":[cena]}}}
        with patch("protecao.Detector") as modelo:
            self.prot = Protecao(p, {"x":dict(self.fonte, protegido=True)})
            self.analise = modelo.return_value.analisar

    def quadro(self, valor=0):
        f = io.BytesIO()
        Image.new("RGB", (160, 200), (valor, 40, 55)).save(f, "PNG")
        return {"id":"x", "png":base64.b64encode(f.getvalue()).decode("ascii")}

    def test_sem_texto_cobre_tudo_e_trava_a_entrega(self):
        self.analise.return_value = (0, [])
        self.assertEqual(self.prot.cobrir(0, [self.quadro()]), [{"id":"x", "faixas":[[0, 200]]}])
        with self.assertRaisesRegex(ValueError, "OCR_INCERTO"):
            self.prot.verificar(None, 1, 1, 1, None, None)

    def test_tempo_e_identificador_sao_obrigatorios(self):
        for i, dados in [(1, [self.quadro()]), (0, []), (0, [{"id":"z"}])]:
            self.prot.reiniciar()
            with self.assertRaisesRegex(ValueError, "PROTECAO"):
                self.prot.cobrir(i, dados)
        with self.assertRaisesRegex(ValueError, "PROTECAO"):
            fontes({"cenas":[{"fonte":"dupla", "arquivo":self.fonte, "segundo":{"id":"y"}}]}, {"x"})

    def test_quadro_rapido_nao_escapa_entre_dois_iguais(self):
        a, b = self.quadro(), self.quadro(1)
        self.analise.side_effect = [(1, []), (1, [(10, 150, 110, 175)])]
        self.prot.banda = [0, 12]
        resultado = [self.prot.cobrir(i, [q])[0]["faixas"] for i, q in enumerate((a, b, a, a))]
        self.assertEqual(resultado, [
            [[0,24]], [[0,24],[147,178]], [[0,24],[147,178]], [[0,24]],
        ])
        self.assertEqual(self.analise.call_count, 2)
        self.assertEqual(self.prot.lidos, 4)
        self.prot.reiniciar()
        self.assertEqual(self.prot.cobrir(0, [a])[0]["faixas"], [[0,24]])

    def test_todo_texto_e_leitura_final(self):
        self.prot.modo = "texto"
        self.analise.return_value = (1, [(0, 0, 30, 25)])
        self.assertEqual(self.prot.cobrir(0, [self.quadro()])[0]["faixas"], [[0,28]])
        self.assertEqual(self.analise.call_args.kwargs, {"todo_texto":True})
        self.prot.detector.analisar.return_value = (1, [(0, 0, 10, 10)])
        with patch("protecao.sp.Popen") as proc:
            filho = proc.return_value.__enter__.return_value
            filho.stdout = io.BytesIO(b"\0" * 48)
            with self.assertRaisesRegex(ValueError, "OCR_RESIDUAL") as erro:
                self.prot.verificar("teste.mp4", 4, 4, 1, lambda:None, lambda i:None)
            self.assertEqual(erro.exception.quadro, 0)
            self.assertEqual(self.analise.call_args.kwargs, {"final":True})

    def lido(self):
        self.analise.return_value = (1, [])
        for i in range(3):
            self.prot.cobrir(i, [self.quadro()])
        self.assertEqual((self.prot.ultimo, self.prot.reconhecidas), (2, set(self.prot.privadas)))
        self.analise.return_value = (0, [])

    def test_cancelamento_na_leitura_final(self):
        self.lido()
        falha, chamadas, resultado = InterruptedError(), [], []
        def conferir():
            chamadas.append(1)
            if len(chamadas) == 2:
                raise falha
        with patch("protecao.sp.Popen") as proc:
            filho = proc.return_value.__enter__.return_value
            filho.stdout = io.BytesIO(b"\0" * 144)
            filho.poll.return_value = None
            with self.assertRaises(InterruptedError) as erro:
                resultado.append(self.prot.verificar("teste.mp4", 4, 4, 3, conferir, lambda i:None))
            self.assertIs(erro.exception, falha)
            filho.kill.assert_called_once()
            self.assertEqual(resultado, [])

    def test_video_incompleto_ou_sobrando(self):
        self.lido()
        for tamanho in (143, 145):
            with patch("protecao.sp.Popen") as proc:
                filho = proc.return_value.__enter__.return_value
                filho.stdout = io.BytesIO(b"\0" * tamanho)
                filho.poll.return_value = None
                filho.wait.return_value = 0
                with self.assertRaisesRegex(ValueError, "PROTECAO"):
                    self.prot.verificar("teste.mp4", 4, 4, 3, lambda:None, lambda i:None)
                filho.kill.assert_called_once()


class Preparacao(unittest.TestCase):
    def test_valores_exatos(self):
        rng = np.random.default_rng(183)
        for w, h in [(1, 1), (17, 17), (49, 75), (720, 180)]:
            fonte = rng.integers(0, 256, (h, w, 3), dtype=np.uint8)
            dest = np.zeros((1, 3, h+2, w+7), np.float32)
            esperado = dest.copy()
            pixels.numpy_rgb(fonte, esperado)
            pixels.preparar_rgb(fonte, dest)
            np.testing.assert_array_equal(dest.view(np.uint32), esperado.view(np.uint32))

    def test_rejeita_buffer_invalido(self):
        nativo = pixels.nativo()
        if not nativo:
            self.skipTest("Rust opcional indisponível")
        fonte = np.zeros((10, 10, 3), dtype=np.uint8)
        for buf in [np.zeros((1, 3, 10, 8), np.float32), np.zeros((1, 3, 10, 10), np.uint8)]:
            with self.assertRaisesRegex(ValueError, "PROTECAO"):
                nativo(fonte, buf)


if __name__ == "__main__":
    if "--exigir-nativo" in sys.argv:
        sys.argv.remove("--exigir-nativo")
        if pixels.preparar_rgb is pixels.numpy_rgb or detector._regioes is None or pixels._filtrar is None:
            raise RuntimeError("O módulo Rust não foi carregado ou divergiu do NumPy.")
    unittest.main()
