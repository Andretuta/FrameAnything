"""Contratos locais do transporte de arte e de vídeo. Sem rede, placa ou instalação."""
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch
import io
import json
import subprocess
import sys
import time
import unittest

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"server/motores/cinetic"))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"server/motores"))
import arte
import isolamento
import leitura
import preparar


def ficha():
    return dict(streams=[dict(codec_name="h264",width=720,height=1280,pix_fmt="yuv420p",field_order="progressive",
                              r_frame_rate="24/1",avg_frame_rate="24/1",time_base="1/12288",start_time="0",
                              duration="1.000000",nb_frames="24")],format=dict(duration="1.000000"),
                packets=[dict(pts=i*512,duration=512) for i in reversed(range(24))])


class Cena3D(unittest.TestCase):
    def test_apenas_geometria_3d_projetada_no_runtime(self):
        programa = dict(v=2,escolha=dict(motor="raea",versao="0.2.0",motivo="Texto privado"),
            cena3d=dict(camera=dict(de=[0,1,6],orbita=135),
                        luzes=[dict(tipo="sol",posicao=[1,4,3],cor="#FF0000",intensidade=10000)],
                        objetos=[dict(tipo="anel",tamanho=[2,2,2],espessura=.1,posicao=[0,0,0],
                                      cor="#BBCCFF",repetir=12,opacidade=.5)]))
        dados = arte.cena3d.projetar(programa, "#101010", 150, 30)
        self.assertNotIn("Texto privado",json.dumps(dados))
        self.assertIn("Canvas3D",arte.cena3d.TSX)
        self.assertEqual(dados["n"],150)
        self.assertEqual(set(dados), {"cena3d","n","fps","fundo"})
        for trocar in (lambda p:p.update(formas=[]),lambda p:p["escolha"].update(motor="hyperframes"),
                       lambda p:p["cena3d"]["camera"].update(ate=[0,1,-1]),
                       lambda p:p["cena3d"]["objetos"][0].update(textura="foto"),
                       lambda p:p["cena3d"]["objetos"][0].update(cor="url(...)"),
                       lambda p:p["cena3d"]["objetos"][0].update(repetir=True),
                       lambda p:p["cena3d"]["luzes"][0].update(intensidade=float("nan"))):
            q=deepcopy(programa)
            trocar(q)
            with self.assertRaisesRegex(ValueError,"CENA_3D"):
                arte.cena3d.projetar(q,"#101010",150,30)


class Leitura(unittest.TestCase):
    def test_memoria_reduzida_conserva_leitor_do_navegador(self):
        with patch.object(leitura.psutil,"virtual_memory") as mem:
            mem.return_value.available = 1024**3
            self.assertFalse(leitura.ha_memoria([{"fonte":"grupo"}]))
            mem.return_value.available = 2*1024**3
            self.assertTrue(leitura.ha_memoria([{"fonte":"grupo"}]))
            self.assertFalse(leitura.ha_memoria([{"fonte":"dupla"}]))

    def test_exige_cadencia_completa(self):
        dados = ficha()
        self.assertEqual(leitura.perfil(dados,24),(720,1280,24))
        self.assertIsNone(leitura.perfil(dados,30))
        for outro in (dict(field_order="tt"),dict(start_time="0.02"),dict(pix_fmt="yuv420p10le"),
                      dict(color_range="pc"),dict(color_space="bt601"),dict(color_transfer="smpte2084"),
                      dict(width=4096),dict(sample_aspect_ratio="4:3"),dict(side_data_list=[dict(rotation=90)])):
            teste = deepcopy(dados)
            teste["streams"][0].update(outro)
            self.assertIsNone(leitura.perfil(teste,24))
        for outro in (dict(duration=511),dict(pts=0),dict(pts=511)):
            teste = deepcopy(dados)
            teste["packets"][1].update(outro)
            self.assertIsNone(leitura.perfil(teste,24))
        dados["format"]["duration"]="1.01"
        self.assertIsNone(leitura.perfil(dados,24))
        with patch.object(leitura.sp,"check_output",return_value=b"{}"):
            self.assertIsNone(leitura.abrir(Path("x.mp4"),24))

    def test_fim_corte_flash_e_volta(self):
        leitor = leitura.Leitor(Path("x.mp4"),24,2,2,24)
        with patch.object(leitura.sp,"Popen") as popen:
            def abrir(*args,**kwargs):
                from unittest.mock import Mock
                processo = Mock(stdout=io.BytesIO(b"".join(bytes([i])*12 for i in range(24))))
                processo.poll.return_value = None
                processo.wait.return_value = 0
                return processo
            popen.side_effect = abrir
            try:
                for t, i in ((0,0),(13/24,13),(14/24,14),(.5,12),(23/24,23),(.9996,23),(1,0)):
                    self.assertTrue((leitor.quadro(t,lambda:None)==i).all())
                self.assertEqual(popen.call_count,3)
            finally:
                leitor.fechar()
        self.assertIsNone(leitor.rgb)

    def test_quadro_incompleto_ou_cancelado(self):
        leitor = leitura.Leitor(Path("x.mp4"),24,2,2,24)
        with patch.object(leitura.sp,"Popen") as popen:
            proc = popen.return_value
            proc.stdout = io.BytesIO(b"corte")
            proc.poll.return_value = None
            try:
                def cancelar():
                    raise InterruptedError()
                with self.assertRaises(InterruptedError):
                    leitor.quadro(0,cancelar)
                with self.assertRaisesRegex(ValueError,"PROTECAO"):
                    leitor.quadro(0,lambda:None)
            finally:
                leitor.fechar()
            proc.kill.assert_called_once()
            self.assertTrue(proc.stdout.closed)


class Arte(unittest.TestCase):
    def test_somente_dados(self):
        chave = dict(t=0,x=0,y=0,graus=0,escala=1,alpha=1)
        forma = dict(tipo="disco",raio=2,cor="#ffaa55",chaves=[chave])
        def projetar(f):
            return arte.projetar(dict(v=1,formas=[f]),"#010203",5,30)
        self.assertEqual(projetar(forma)["itens"][0][0],"circle")
        for extra in (dict(texto="nome"),dict(arquivo="foo"),dict(cor="url()"),dict(raio=True),
                      dict(chaves=[dict(chave,t=1)]),dict(chaves=[dict(chave,x=float("inf"))])):
            with self.assertRaisesRegex(ValueError,"MOTOR_CENA"):
                projetar(dict(forma,**extra))

    def test_limite_de_formas(self):
        forma = dict(tipo="disco",raio=2,cor="#ffaa55",chaves=[dict(t=0,x=0,y=0,graus=0,escala=1,alpha=1)])
        def projetar(q):
            return arte.projetar(dict(v=1,formas=[forma]*q),"#010203",5,30)
        self.assertEqual(len(projetar(96)["itens"]),96)
        with self.assertRaisesRegex(ValueError,"MOTOR_CENA"):
            projetar(97)

    def test_bloqueia_quadro_repetido_ou_faltante(self):
        with TemporaryDirectory() as pasta:
            base = Path(pasta)
            def validar():
                arte.validar_arquivos(base,2,lambda:None,"raea")
            foto = Image.new("RGB",(1000,1008))
            foto.putpixel((4,1004),(255,255,255))
            foto.save(base/"frame-00000.png")
            with self.assertRaisesRegex(ValueError,"MOTOR_CENA"):
                validar()
            foto.save(base/"frame-00001.png")
            with self.assertRaisesRegex(ValueError,"MOTOR_CENA"):
                validar()
            foto.putpixel((4,1004),(0,0,0))
            foto.putpixel((12,1004),(255,255,255))
            foto.save(base/"frame-00001.png")
            validar()

    def test_cancelamento_interrompe_subprocesso(self):
        with TemporaryDirectory() as pasta, patch.object(arte.isolamento,"abrir") as abrir, patch.object(arte.psutil,"Process"), \
                patch.object(arte.isolamento,"liberar"), patch.object(arte,"modelo_raea",return_value="desenhar()"):
            proc = abrir.return_value
            proc.poll.return_value = None
            def cancelar():
                raise InterruptedError()
            with self.assertRaises(InterruptedError):
                arte.render_raea(Path(pasta),{"n":4},Path(pasta),cancelar)
            # Sem isto o RAEA recusa a cena inteira quando duas peças se atravessam.
            self.assertEqual(abrir.call_args.args[0][-3:-1],["--despite","clips"])
            self.assertTrue((Path(pasta)/"arte.js").read_text("utf8").endswith(";\ndesenhar()"))
            proc.kill.assert_called_once()
            proc.wait.assert_called_once()

    def test_modelo_guardado_so_volta_inteiro(self):
        with TemporaryDirectory() as raiz:
            base, pasta = Path(raiz)/"raea/0.2.0", Path(raiz)/"cena"
            base.mkdir(parents=True)
            pasta.mkdir()
            def empacotar(cmd, **_):
                (pasta/"modelo.js").write_text("desenhar()",encoding="utf8")
            with patch.object(arte.sp,"Popen",side_effect=empacotar) as popen, patch.object(arte,"vigiar"):
                def pedir():
                    self.assertEqual(arte.modelo_raea(base,False,pasta,{},lambda:None),"desenhar()")
                    return popen.call_count
                self.assertEqual([pedir(),pedir()],[1,1])
                guardado = next((base.parent/".modelos").iterdir())
                guardado.write_text(guardado.read_text("utf8")+"//trocado",encoding="utf8")
                self.assertEqual([pedir(),pedir()],[2,2])


class Orcamento(unittest.TestCase):
    """Uma falha controlada encerra só o motor da cena, e logo."""
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.pasta = Path(tmp.name)
        self.quadros = self.pasta/"quadros"
        self.quadros.mkdir()
        self.proc = subprocess.Popen([sys.executable,"-I","-c","import time;time.sleep(60)"])
        self.addCleanup(self.proc.wait)
        self.addCleanup(self.proc.kill)

    def parar(self, erro, conferir=lambda:None, limite=30):
        inicio = time.monotonic()
        with open(self.pasta/"log","w+b") as log, self.assertRaises(erro):
            arte.vigiar(self.proc,self.pasta,log,conferir,limite,self.quadros)
        self.assertIsNotNone(self.proc.poll())
        self.assertLess(time.monotonic()-inicio,10)

    def test_memoria(self):
        with patch.object(arte,"MEMORIA",1_000_000):
            self.parar(MemoryError)

    def test_quadro_que_nao_sai(self):
        (self.quadros/"frame-00000.png").touch()
        with patch.object(arte,"ESPERA_QUADRO",.4):
            self.parar(RuntimeError)

    def test_tempo_total(self):
        self.parar(RuntimeError,limite=.4)

    def test_disco(self):
        with patch.object(arte.shutil,"disk_usage",return_value=Mock(free=1)):
            self.parar(OSError)

    def test_botao_de_parada(self):
        self.parar(InterruptedError,Mock(side_effect=[None,InterruptedError]))


class Isolamento(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.pasta = Path(tmp.name)
        self.env = preparar.ambiente(self.pasta)

    def test_nao_le_nao_grava_nao_abre_programa_nem_rede(self):
        isolamento.provar(self.pasta,self.env)

    def test_a_prova_reprova_um_processo_solto(self):
        def solto(cmd, pasta, env, log, leitura=()):
            return subprocess.Popen([str(x) for x in cmd],cwd=pasta,env=env,stdin=subprocess.DEVNULL,stdout=log,stderr=log)
        with patch.object(isolamento,"abrir",solto), self.assertRaises(isolamento.Recusado):
            isolamento.provar(self.pasta,self.env)
        self.assertTrue((self.pasta/"dentro/lido.txt").stat().st_size)
        self.assertTrue((self.pasta/"fora/novo.txt").is_file())

    def test_sem_isolamento_o_motor_nao_e_ativado(self):
        with patch.object(isolamento,"abrir",side_effect=isolamento.Recusado("AppContainer")), \
                patch.object(isolamento,"liberar"), patch.object(preparar,"testar_quadro") as quadro, \
                patch.object(preparar,"executar",return_value=Mock(returncode=0,stdout=b"0.2.0",stderr=b"")), \
                patch.object(preparar,"arvore",return_value="a"), patch.object(preparar,"anunciar"):
            with self.assertRaisesRegex(preparar.Falha,"isolamento"):
                preparar.examinar("raea",sys.platform,self.pasta,self.pasta,"node",
                                  dict(versao="0.2.0",**{sys.platform:dict(arvore="a")}))
            quadro.assert_not_called()


class Voltar(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.raiz = Path(tmp.name)
        self.pasta = self.raiz/"raea"
        for v in ("2.0.0","1.0.0"):
            (self.pasta/v).mkdir(parents=True)
        self.marcador = self.pasta/"ativa.json"
        self.gravar(versao="2.0.0",anterior="1.0.0")
        item = dict(versao="2.0.0",reserva=0,anteriores=[dict(versao="1.0.0",reserva=0)])
        for p in (patch.dict(preparar.CATALOGO,{"raea":item}), patch.object(preparar,"anunciar")):
            p.start()
            self.addCleanup(p.stop)
        p = patch.object(preparar,"examinar")
        self.examinar = p.start()
        self.addCleanup(p.stop)
        self.obter = Mock()

    def gravar(self, **dados):
        self.marcador.write_text(json.dumps(dados),encoding="utf8")

    def voltar(self):
        preparar.preparar(self.raiz,"raea","voltar","node","win32",self.obter)
        return json.loads(self.marcador.read_text("utf8"))

    def test_troca_e_retorna(self):
        self.assertEqual(self.voltar(),dict(versao="1.0.0",anterior="2.0.0"))
        self.examinar.assert_called_once()
        self.assertEqual(self.examinar.call_args.args[2],self.pasta/"1.0.0")
        self.assertTrue((self.pasta/"1.0.0").is_dir() and (self.pasta/"2.0.0").is_dir())
        self.assertEqual(self.voltar(),dict(versao="2.0.0",anterior="1.0.0"))
        self.obter.assert_not_called()

    def test_falha_conserva_marcador(self):
        antes = self.marcador.read_bytes()
        self.examinar.side_effect = preparar.Falha("iniciar")
        with self.assertRaises(preparar.Falha) as erro:
            self.voltar()
        self.assertIs(erro.exception,self.examinar.side_effect)
        self.assertEqual(self.marcador.read_bytes(),antes)

    def test_sem_anterior(self):
        self.gravar(versao="2.0.0")
        antes = self.marcador.read_bytes()
        with self.assertRaisesRegex(preparar.Falha,"ausente"):
            self.voltar()
        self.assertEqual(self.marcador.read_bytes(),antes)
        self.examinar.assert_not_called()

    def test_pasta_ativa_e_arquivos_hf_aceitam_versao_anterior_conferida(self):
        from contextlib import ExitStack
        so = sys.platform
        raea_ant = self.pasta / "1.0.0"
        (raea_ant / "bin").mkdir(exist_ok=True)
        (raea_ant / "bin/raea.exe").write_bytes(b"raea-old")
        self.gravar(versao="1.0.0", anterior="2.0.0")
        hf_dir = self.raiz / "hyperframes"
        hf_ant = hf_dir / "0.10.57"
        dist = hf_ant / "node_modules/hyperframes/dist"
        (dist / "vendor/npm/gsap@3.15.0/dist").mkdir(parents=True)
        (dist / "hyperframe.runtime.iife.js").write_bytes(b"runtime-0.10.57")
        (dist / "vendor/npm/gsap@3.15.0/dist/gsap.min.js").write_bytes(b"gsap-0.10.57")
        (hf_dir / "ativa.json").write_text(json.dumps({"versao": "0.10.57", "anterior": "0.10.58"}), encoding="utf8")
        cat = {
            "raea": {"versao": "2.0.0", so: {"arvore": "0"*64},
                     "anteriores": [{"versao": "1.0.0", so: {"arvore": preparar.arvore(raea_ant)}}]},
            "hyperframes": {"versao": "0.10.58", so: {"arvore": "0"*64},
                            "anteriores": [{"versao": "0.10.57", so: {"arvore": preparar.arvore(hf_ant)}}]},
        }
        with patch.dict(preparar.CATALOGO, cat):
            with ExitStack() as st:
                self.assertEqual(arte.pasta_ativa(self.raiz, "raea", "1.0.0", st), raea_ant)
            with ExitStack() as st:
                base_hf = arte.pasta_ativa(self.raiz, "hyperframes", "0.10.57", st)
                self.assertEqual(base_hf, hf_ant)
                arqs = arte.arquivos_hf(base_hf, False)
                self.assertEqual(arqs["runtime.js"], b"runtime-0.10.57")
                self.assertEqual(arqs["gsap.js"], b"gsap-0.10.57")
            # Versão anterior corrompida deve ser rejeitada pela conferência de árvore.
            (dist / "hyperframe.runtime.iife.js").write_bytes(b"adulterado")
            with ExitStack() as st, self.assertRaisesRegex(ValueError, "MOTOR_CENA"):
                arte.pasta_ativa(self.raiz, "hyperframes", "0.10.57", st)


class Reaproveitar(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.raiz = Path(tmp.name)
        self.prontas = self.raiz/"cenas"
        self.desenhadas = []
        self.parar = None
        self.ativa = Mock()
        for p in (patch.dict(arte.os.environ,{"TEMP":tmp.name}), patch.object(arte,"pasta_ativa",self.ativa),
                  patch.object(arte,"arquivos_hf"), patch.object(arte,"render_hf",self.desenhar)):
            p.start()
            self.addCleanup(p.stop)

    def desenhar(self, browser, arquivos, dados, saida, conferir, so, andamento):
        cor = dados["itens"][0][1]["fill"]
        if cor == self.parar:
            raise InterruptedError()
        self.desenhadas.append(cor)
        for i in range(dados["n"]) if so is None else (so,):
            Image.new("RGB",(1000,1000),cor).save(saida/f"frame-{i:05d}.png")

    def gravar(self, *cores, fps=30, fundo="#000000", quadros=2, versao="1", so=None):
        chave = dict(t=0,x=0,y=0,graus=0,escala=1,alpha=1)
        cenas = [dict(fonte="arte",composicao=dict(v=1,formas=[dict(tipo="disco",raio=2,cor=c,chaves=[chave])]))
                 for c in cores]
        total = quadros*len(cores)
        pedido = dict(motoresCena=[dict(cena=i+1,motor="hyperframes",versao=versao) for i in range(len(cores))],
                      pastaMotores=str(self.raiz), pastaCenas=str(self.prontas),
                      plano=dict(mapa=[dict(frame=i) for i in range(0,total,quadros)],quadros=total),
                      video=dict(montagem=dict(cenas=cenas,fps=fps,visual=dict(fundo=fundo))))
        if so is not None:
            pedido = dict(pedido,quadro=so,motoresCena=[m for m in pedido["motoresCena"] if m["cena"]==so//quadros+1])
            del pedido["pastaCenas"]
        self.desenhadas.clear()
        self.ativa.reset_mock()
        with arte.arte_das_cenas(None,pedido,lambda:None) as ler:
            return [ler(i) for i in (range(total) if so is None else [so])]

    def test_so_redesenha_o_que_mudou(self):
        antes = self.gravar("#ff0000","#00ff00")
        self.assertEqual(self.gravar("#ff0000","#00ff00"),antes)
        self.assertEqual(self.desenhadas,[])
        self.ativa.assert_not_called()
        self.gravar("#ff0000","#0000ff")
        self.assertEqual(self.desenhadas,["#0000ff"])
        self.assertEqual(len(list(self.prontas.iterdir())),2)

    def test_quadro_real_desenha_so_a_cena_e_nao_toca_no_que_esta_guardado(self):
        antes = self.gravar("#ff0000","#00ff00")
        self.assertEqual(self.gravar("#ff0000","#00ff00",so=3),[antes[3]])
        self.assertEqual(self.desenhadas,["#00ff00"])
        self.assertEqual(self.gravar("#ff0000","#00ff00"),antes)
        self.assertEqual(self.desenhadas,[])

    def test_quadro_truncado_e_refeito(self):
        antes = self.gravar("#ff0000")
        quadro = next(self.prontas.glob("*/frame-00001.png"))
        quadro.write_bytes(quadro.read_bytes()[:quadro.stat().st_size//2])
        with patch.object(arte.catalogo,"remover",side_effect=PermissionError):
            self.assertEqual(self.gravar("#ff0000"),antes)
        self.assertEqual(self.desenhadas,["#ff0000"])

    def test_cenas_identicas_guardam_uma_pasta(self):
        antes = self.gravar("#ff0000","#ff0000")
        self.assertEqual(self.gravar("#ff0000","#ff0000"),antes)
        self.assertEqual(len(list(self.prontas.iterdir())),1)

    def test_pouco_disco_nao_guarda(self):
        with patch.object(arte.shutil,"disk_usage",return_value=Mock(free=900_000_000)):
            self.gravar("#ff0000")
        self.assertEqual(list(self.prontas.iterdir()),[])

    def test_cancelamento_conserva_o_que_ficou_pronto(self):
        self.parar = "#00ff00"
        with self.assertRaises(InterruptedError):
            self.gravar("#ff0000","#00ff00")
        self.parar = None
        self.gravar("#ff0000","#00ff00")
        self.assertEqual(self.desenhadas,["#00ff00"])
        # Cancelar antes de chegar à cena reaproveitada também não a perde.
        self.parar = "#0000ff"
        with self.assertRaises(InterruptedError):
            self.gravar("#0000ff","#00ff00")
        self.gravar("#00ff00")
        self.assertEqual(self.desenhadas,[])

    def test_nome_muda_com_versao_fps_fundo_e_quadros(self):
        for outro in (dict(versao="2"),dict(fps=60),dict(fundo="#111111"),dict(quadros=3)):
            with self.subTest(**outro):
                self.gravar("#ff0000")
                self.gravar("#ff0000",**outro)
                self.assertEqual(self.desenhadas,["#ff0000"])


if __name__ == "__main__":
    unittest.main()
