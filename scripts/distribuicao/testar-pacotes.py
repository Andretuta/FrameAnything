"""Testes de formato e de leitura. Não executam binários ou fazem downloads."""
import hashlib
import http.server
import io
import json
import os
import ssl
import subprocess
import shutil
from pathlib import Path
import runpy
import sys
import tarfile
import tempfile
import threading
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from urllib.error import HTTPError, URLError
import zipfile

BASE = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE))
from arquivos_linux import conferir, gerar
from dependencias import seguro
from montar import validar, canal_publico
from empacotar import conferir_soma, concluir_pacote
from assinaturas import windows_options, sign_windows
import fontes

sys.path.insert(0, str(BASE.parents[1] / "server/motores"))
import preparar as motores

pacote = runpy.run_path(str(BASE.parent/"preparar-protecao.py"))["pacote"]


class Integridade(unittest.TestCase):
    def setUp(self):
        temporaria = tempfile.TemporaryDirectory()
        self.addCleanup(temporaria.cleanup)
        self.dir = Path(temporaria.name)

    def test_cache_repete_falhas_transitorias_sem_misturar_arquivos(self):
        corpo = b"arquivo valido"
        url = "https://github.com/example/test.zip"
        fonte = {"url": url, "sha256": hashlib.sha256(corpo).hexdigest()}

        class Resposta(io.BytesIO):
            def geturl(self):
                return url

        class Parcial(Resposta):
            def read(self, n=-1):
                if self.tell():
                    raise ConnectionResetError()
                return super().read(n)

        with patch.dict(fontes.FONTES, {"qa": fonte}), patch.object(fontes, "sleep") as pausa, \
             patch.object(fontes, "urlopen", side_effect=[URLError(TimeoutError()), Parcial(b"incompleto" * 8),
                                                          Resposta(corpo)]) as http, \
             patch.object(fontes.shutil, "disk_usage", return_value=SimpleNamespace(free=5*10**9)):
            arquivo = fontes.obter("qa", self.dir)
            self.assertEqual(arquivo.read_bytes(), corpo)
            self.assertEqual(fontes.obter("qa", self.dir), arquivo)
            self.assertEqual(http.call_count, 3)
            self.assertEqual(pausa.call_count, 2)
            # Windows may expose the same temp folder as RUNNER~1 and runneradmin.
            self.assertEqual(list(self.dir.resolve().iterdir()), [arquivo])

    def test_cache_nao_repete_erro_de_certificado_acesso_ou_integridade_e_limita_espera(self):
        url = "https://github.com/example/test.zip"
        fonte = {"url": url, "sha256": "0" * 64}
        alterado = io.BytesIO(b"conteudo diferente")
        alterado.geturl = lambda: url
        casos = [(URLError(ssl.SSLCertVerificationError()), URLError, 1),
                 (HTTPError(url, 403, "Forbidden", {}, None), HTTPError, 1),
                 (alterado, ValueError, 1), (URLError(TimeoutError()), URLError, 3)]
        for resposta, erro, tentativas in casos:
            with self.subTest(erro=erro), patch.dict(fontes.FONTES, {"qa": fonte}), patch.object(fontes, "sleep"), \
                 patch.object(fontes, "urlopen", side_effect=[resposta]*tentativas) as http, \
                 patch.object(fontes.shutil, "disk_usage", return_value=SimpleNamespace(free=5*10**9)):
                with self.assertRaises(erro):
                    fontes.obter("qa", self.dir)
                self.assertEqual(http.call_count, tentativas)
                self.assertEqual(list(self.dir.iterdir()), [])

    def test_manifesto_acumula_os_quatro_pacotes_e_detecta_alteracoes(self):
        lista = self.dir / "SHA256SUMS.txt"
        tmp = self.dir / "em-construcao"
        esperados = []
        for nome in ["Windows.zip", "Windows.exe", "Linux.tar.gz", "Linux.deb"]:
            dados = nome.encode("ascii")
            tmp.write_bytes(dados)
            concluir_pacote(tmp, self.dir / nome)
            esperados.append(hashlib.sha256(dados).hexdigest() + "  " + nome)
        self.assertEqual(sorted(lista.read_text().splitlines()), sorted(esperados))
        for nome in ["Windows.zip", "Windows.exe", "Linux.tar.gz", "Linux.deb"]:
            conferir_soma(self.dir / nome)
        (self.dir / "Windows.zip").write_bytes(b"outra versao")
        with self.assertRaises(ValueError):
            conferir_soma(self.dir / "Windows.zip")
        with self.assertRaises(ValueError):
            conferir_soma(self.dir / "sem-soma.exe")

    def test_manifesto_preserva_arquivo_estranho_e_atualizacao_concorrente(self):
        tmp = self.dir / "em-construcao"
        tmp.write_bytes(b"novo")
        lista = self.dir / "SHA256SUMS.txt"
        trava = self.dir / "SHA256SUMS.txt.tmp"
        lista.write_bytes(b"preservar")
        saida = self.dir / "Windows.zip"
        with self.assertRaises(ValueError):
            concluir_pacote(tmp, saida)
        self.assertEqual(lista.read_bytes(), b"preservar")
        trava.write_bytes(b"outro processo")
        with self.assertRaises(FileExistsError):
            concluir_pacote(tmp, saida)
        self.assertEqual(trava.read_bytes(), b"outro processo")
        self.assertFalse(saida.exists())

    def test_signing_is_explicit_and_fails_closed(self):
        tool = self.dir/"signtool.exe"
        app = self.dir/"app.exe"
        tool.write_bytes(b"not a real tool")
        app.write_bytes(b"test")
        self.assertIsNone(windows_options(None, None, None))
        for invalid in [(tool, None, None), (tool, "0"*40, "http://test/"),
                        (tool, "12", "https://test/"), (None, "1"*40, "https://test/")]:
            with self.assertRaises(ValueError):
                windows_options(*invalid)
        opts = windows_options(tool, "a"*40, "https://test.invalid/time")
        with patch("assinaturas.subprocess.run") as run:
            sign_windows(opts, app)
            self.assertEqual(run.call_count, 2)
            sign, verify = run.call_args_list
            self.assertEqual(sign.args[0].count("SHA256"), 2)
            self.assertIn("/tr", sign.args[0])
            self.assertIn("verify", verify.args[0])
            self.assertTrue(sign.kwargs["check"] and verify.kwargs["check"])
        with patch("assinaturas.subprocess.run", side_effect=RuntimeError), self.assertRaises(RuntimeError):
            sign_windows(opts, app)

    def test_channel_accepts_only_the_public_release_record(self):
        path = self.dir/"channel.json"
        key = subprocess.run(["node", "-p", "require('node:crypto').generateKeyPairSync('ed25519').publicKey"
                              ".export({format:'der',type:'spki'}).toString('base64url')"],
                             check=True, capture_output=True, text=True).stdout.strip()
        config = {"url": None, "publicKey": key}
        path.write_text(json.dumps(config), "utf8")
        self.assertEqual(json.loads(canal_publico(path)), config)
        for invalid in [dict(config, privateKey="rejected"), dict(config, url="http://not-https.invalid/"),
                        dict(config, publicKey="invalid")]:
            path.write_text(json.dumps(invalid), "utf8")
            with self.assertRaises(subprocess.CalledProcessError):
                canal_publico(path)
        path.write_bytes(b"x" * 4096)
        with self.assertRaises(ValueError):
            canal_publico(path)

    @unittest.skipUnless(sys.platform == "linux" and shutil.which("gpg"), "Linux runner with GnuPG required")
    def test_sign_checksums_with_a_disposable_identity(self):
        home = self.dir/"identity"
        home.mkdir(mode=0o700)
        env = dict(os.environ, GNUPGHOME=str(home), HOME=str(home), LC_ALL="C")
        gpg = shutil.which("gpg")
        def call(*args):
            return subprocess.run([gpg, "--homedir", str(home), "--batch", "--no-options", *args],
                                  env=env, check=True, capture_output=True, text=True)
        try:
            call("--pinentry-mode", "loopback", "--passphrase", "", "--quick-generate-key",
                 "Test only <qa@example.invalid>", "ed25519", "sign", "1d")
            fpr = next(line.split(":")[9] for line in call("--with-colons", "--list-keys").stdout.splitlines()
                       if line.startswith("fpr:"))
            tmp = self.dir/"stage"
            tmp.write_bytes(b"isolated package")
            concluir_pacote(tmp, self.dir/"preview.zip")
            subprocess.run([sys.executable, "-I", "-B", str(BASE/"assinaturas.py"),
                            "--gpg", gpg, "--fingerprint", fpr, "--folder", str(self.dir)],
                           check=True, env=env)
            call("--verify", str(self.dir/"SHA256SUMS.txt.asc"), str(self.dir/"SHA256SUMS.txt"))
            with (self.dir/"SHA256SUMS.txt").open("ab") as out:
                out.write(b"changed")
            with self.assertRaises(subprocess.CalledProcessError):
                call("--verify", str(self.dir/"SHA256SUMS.txt.asc"), str(self.dir/"SHA256SUMS.txt"))
        finally:
            if shutil.which("gpgconf"):
                subprocess.run(["gpgconf", "--homedir", str(home), "--kill", "gpg-agent"], env=env, check=False)

    def test_signed_release_is_sealed(self):
        (self.dir/"SHA256SUMS.txt.asc").write_text("signature", "ascii")
        new = self.dir/"staged"
        new.write_bytes(b"data")
        with self.assertRaises(FileExistsError):
            concluir_pacote(new, self.dir/"new.exe")
        self.assertTrue(new.is_file())

    def test_debian_e_portatil(self):
        for instalado in (False, True):
            for n in range(1, 9):
                arq = self.dir/f"teste-{instalado}-{n}"
                prefixo = "./opt/adstudio/" if instalado else "AdStudio/"
                dados = bytes(range(n))
                lista = {prefixo + "AdStudio": (b"#!/bin/sh\n", 0o755),
                         prefixo + "app/pasta com espaço/teste": (dados, 0o644)}
                gerar(arq, lista, instalado)
                conferir(arq, lista, instalado)
                with self.assertRaises(ValueError):
                    conferir(arq, {**lista, prefixo+"AdStudio": (b"#!/bin/sh\n", 0o644)}, instalado)
                with self.assertRaises(ValueError):
                    conferir(arq, {**lista, prefixo+"app/pasta com espaço/teste": (bytes([23])*n, 0o644)}, instalado)
                if instalado:
                    original = arq.read_bytes()
                    arq.write_bytes(original[:-1])
                    with self.assertRaises(ValueError):
                        conferir(arq, lista, instalado)

    def test_separa_arquivos_de_dados(self):
        for tentativa in ["../fora", "pasta/../../outra", "/absoluto", "C:/outra", "raiz\\arquivo"]:
            with self.assertRaises(ValueError):
                seguro(self.dir, tentativa)
        self.assertTrue(validar(self.dir))
        for nome in [".env.local", "auth.json", "estudio.json", "chave.dpapi", "pessoal.log", "config.json"]:
            arquivo = self.dir/nome
            arquivo.write_text("exemplo", encoding="utf8")
            with self.assertRaises(ValueError):
                validar(self.dir)
            arquivo.unlink()

    def test_download_em_blocos_e_cache(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("exemplo", b"."*(2*1024*1024+5))
        corpo = buf.getvalue()
        digest = hashlib.sha256(corpo).hexdigest()
        meta = dict(url="https://files.pythonhosted.org/exemplo.whl", size=len(corpo), digests={"sha256": digest})
        chamadas = []

        class Resposta(io.BytesIO):
            def read(self, n=-1):
                if not 0 < n <= 1024*1024:
                    raise AssertionError("O instalador deve ler em blocos de no máximo 1 MiB.")
                return super().read(n)

        def abrir(url, timeout):
            chamadas.append(url)
            if url.endswith("/json"):
                return io.BytesIO(json.dumps({"urls":[meta]}).encode())
            return Resposta(corpo)

        with patch.dict(pacote.__wrapped__.__globals__, {"urlopen": abrir}):
            with pacote("exemplo", "1", digest, self.dir) as z:
                self.assertIsNone(z.testzip())
            self.assertEqual(len(chamadas), 2)
            for alteracao in ({"size":len(corpo)-1}, {"size":len(corpo)+1}, {"size":1024**3},
                              {"url":"https://example.invalid/arquivo"}):
                with patch.dict(meta, alteracao), self.assertRaises(ValueError):
                    with pacote("exemplo", "1", digest, None):
                        self.fail("Dependência não verificada")
            original = corpo
            corpo = bytes([13]) + original[1:]
            with self.assertRaises(ValueError):
                with pacote("exemplo", "1", digest, None):
                    self.fail("Arquivo divergente")
            chamadas.clear()
            (self.dir/"exemplo-1-teste.whl").write_bytes(original)
            with pacote("exemplo", "1", digest, self.dir) as z:
                self.assertIsNone(z.testzip())
            self.assertEqual(chamadas, [])


class MotoresOpcionais(unittest.TestCase):
    def setUp(self):
        temporaria = tempfile.TemporaryDirectory()
        self.addCleanup(temporaria.cleanup)
        self.dir = Path(temporaria.name)

    def test_diagnostico_memoria_do_hyperframes(self):
        info = {"versao":"0.10.58","win32":{"arvore":"ok"}}
        versao = SimpleNamespace(returncode=0, stdout=b"0.10.58")
        for item, motivo in [("Memory", "memoria"), ("Other", "diagnostico")]:
            checks = [dict(name=k,ok=True) for k in ("Node.js", "FFmpeg", "FFprobe", "Chrome")]
            falhou = SimpleNamespace(returncode=1, stdout=json.dumps(
                dict(ok=False, checks=checks + [dict(name=item,ok=False)])).encode())
            with patch.object(motores,"executar",side_effect=[versao,falhou]), patch.object(motores,"arvore",return_value="ok"):
                with self.assertRaisesRegex(motores.Falha, "^" + motivo + "$"):
                    motores.examinar("hyperframes","win32",self.dir,self.dir,"node",info)

    def test_deps_fixadas(self):
        self.assertEqual(motores.NPM["hyperframes"][0], motores.CATALOGO["hyperframes"]["versao"])
        for so in ("linux", "win32"):
            arquivos = list(motores.arquivos("hyperframes", so))
            self.assertGreater(len(arquivos), 70)
            self.assertEqual(len(arquivos), len({p for p, _, _, _ in arquivos}))
            self.assertTrue(all(u.startswith("https://registry.npmjs.org/") and len(d) == 64
                                for _, u, d, _ in arquivos))
            self.assertIn("node_modules/@esbuild/" + so + "-x64", {p for p, *_ in arquivos})
            [(_, url, sha, n)] = list(motores.arquivos("raea", so))
            self.assertTrue(url.startswith("https://github.com/shinyobjectz/raea/releases/download/v0.2.0/"))
            self.assertEqual(len(sha), 32)
            self.assertGreater(n, 300_000_000)
            for item in motores.CATALOGO.values():
                self.assertEqual(len(bytes.fromhex(item[so]["arvore"])), 32)

    def test_arquivo_externo_recusado(self):
        for caminho in ("raea/../fora", "raea//teste", "raea/c:/dir", "raea/dir\\escape", "raea/con",
                        "outro/bin/raea", "raea/dir./teste"):
            with self.assertRaises(motores.Falha):
                motores.saida(self.dir, caminho, False)
        arq = self.dir / "fora.zip"
        with zipfile.ZipFile(arq, "w") as z:
            z.writestr("raea/../fora", b"abc")
        with self.assertRaises(motores.Falha):
            motores.extrair(arq, self.dir / "teste", False, True)
        self.assertFalse((self.dir / "fora").exists())

    def test_espaco_pouco_antes_de_qualquer_download(self):
        with patch.object(motores.shutil, "disk_usage", return_value=SimpleNamespace(free=10)):
            with self.assertRaisesRegex(motores.Falha, "espaco"):
                motores.preparar(self.dir, "hyperframes", "instalar", "node", "linux", self.fail)

    def test_interrupcao_arquivo_alterado_nova_tentativa_e_retorno_sem_internet(self):
        # Dois pacotes sintéticos permitem testar a troca sem baixar ou executar binários.
        pasta = self.dir / "raea"
        antigo = pasta / "0.1.0"
        antigo.mkdir(parents=True)
        (antigo / "anterior").write_bytes(b"antes")
        marca = pasta / "ativa.json"
        marca.write_bytes(b'{"versao":"0.1.0"}')
        modelo = self.dir / "modelo"
        modelo.mkdir()
        (modelo / "novo").write_bytes(b"depois")
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("raea/novo", b"depois")
        zipado = buf.getvalue()
        anterior = dict(versao="0.1.0", win32=dict(arvore=motores.arvore(antigo)))
        atual = dict(versao="0.2.0", anteriores=[anterior], reserva=0, win32={
            "arvore": motores.arvore(modelo), "bytes": len(zipado), "sha256": hashlib.sha256(zipado).hexdigest()})

        def interromper(url, arquivo, limite):
            arquivo.write_bytes(b"parcial")
            raise ConnectionError()

        def preparar(acao, obter):
            motores.preparar(self.dir, "raea", acao, "node", "win32", obter)

        with patch.dict(motores.CATALOGO, raea=atual), patch.object(motores, "anunciar"), \
                patch.object(motores, "executar") as executar, patch.object(motores, "testar_quadro") as quadro:
            with self.assertRaises(ConnectionError):
                preparar("instalar", interromper)
            with self.assertRaisesRegex(motores.Falha, "integridade"):
                preparar("instalar", lambda u, a, n: a.write_bytes(b"x" * n))
            self.assertEqual(json.loads(marca.read_bytes()), {"versao": "0.1.0"})
            self.assertFalse(list(pasta.glob(".preparo-*")))
            executar.assert_not_called()
            executar.return_value = SimpleNamespace(returncode=0, stdout=b"0.2.0")
            quadro.side_effect = motores.Falha("gpu")
            with self.assertRaisesRegex(motores.Falha, "gpu"):
                preparar("instalar", lambda u, a, n: a.write_bytes(zipado))
            self.assertEqual(json.loads(marca.read_bytes()), {"versao": "0.1.0"})
            quadro.side_effect = None
            preparar("instalar", lambda u, a, n: a.write_bytes(zipado))
            self.assertEqual(json.loads(marca.read_bytes()), {"versao": "0.2.0", "anterior": "0.1.0"})
            preparar("verificar", self.fail)
            (pasta / "0.2.0" / "novo").write_bytes(b"modificado")
            executar.reset_mock()
            with self.assertRaisesRegex(motores.Falha, "integridade"):
                preparar("verificar", self.fail)
            executar.assert_not_called()
            executar.return_value = SimpleNamespace(returncode=0, stdout=b"0.1.0")
            preparar("voltar", self.fail)
            self.assertEqual(json.loads(marca.read_bytes()), {"versao": "0.1.0", "anterior": "0.2.0"})

    def test_instalar_repara_copia_corrompida_limpa_preparo_orfao_e_aceita_ativa_desconhecida(self):
        pasta = self.dir / "raea"
        antigo = pasta / "0.1.0"
        antigo.mkdir(parents=True)
        (antigo / "anterior").write_bytes(b"antes")
        corrompida = pasta / "0.2.0"
        corrompida.mkdir()
        (corrompida / "novo").write_bytes(b"modificado")
        orfao = pasta / ".preparo-orfao"
        orfao.mkdir()
        (orfao / "sobra").write_bytes(b"lixo")
        marca = pasta / "ativa.json"
        marca.write_bytes(b'{"versao":"0.1.0","anterior":"0.2.0"}')
        modelo = self.dir / "modelo"
        modelo.mkdir()
        (modelo / "novo").write_bytes(b"depois")
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("raea/novo", b"depois")
        zipado = buf.getvalue()
        anterior = dict(versao="0.1.0", win32=dict(arvore=motores.arvore(antigo)))
        atual = dict(versao="0.2.0", anteriores=[anterior], reserva=0, win32={
            "arvore": motores.arvore(modelo), "bytes": len(zipado), "sha256": hashlib.sha256(zipado).hexdigest()})

        with patch.dict(motores.CATALOGO, raea=atual), patch.object(motores, "anunciar"), \
                patch.object(motores, "executar", return_value=SimpleNamespace(returncode=0, stdout=b"0.2.0")), \
                patch.object(motores, "testar_quadro"):
            # Se o novo download falhar, a versão anterior continua ativa e a pasta corrompida não é promovida.
            with self.assertRaisesRegex(motores.Falha, "integridade"):
                motores.preparar(self.dir, "raea", "instalar", "node", "win32", lambda u, a, n: a.write_bytes(b"ruim"))
            self.assertEqual(json.loads(marca.read_bytes()), {"versao": "0.1.0", "anterior": "0.2.0"})
            self.assertFalse(orfao.exists())
            # Download válido substitui a cópia corrompida de 0.2.0 e reativa 0.2.0.
            motores.preparar(self.dir, "raea", "instalar", "node", "win32", lambda u, a, n: a.write_bytes(zipado))
            self.assertEqual(json.loads(marca.read_bytes()), {"versao": "0.2.0", "anterior": "0.1.0"})
            self.assertEqual((pasta / "0.2.0" / "novo").read_bytes(), b"depois")
            # ativa.json com versão antiga fora de `anteriores` não pode bloquear `instalar`.
            marca.write_bytes(b'{"versao":"0.0.1"}')
            motores.preparar(self.dir, "raea", "instalar", "node", "win32", lambda u, a, n: a.write_bytes(zipado))
            self.assertEqual(json.loads(marca.read_bytes()), {"versao": "0.2.0"})
            # Mas `verificar` e `voltar` continuam recusando versão desconhecida.
            marca.write_bytes(b'{"versao":"0.0.1","anterior":"0.1.0"}')
            for acao in ("verificar", "voltar"):
                with self.assertRaisesRegex(motores.Falha, "integridade"):
                    motores.preparar(self.dir, "raea", acao, "node", "win32", self.fail)


class Servidor(http.server.BaseHTTPRequestHandler):
    """Servidor local sem internet. `modo`: faixa, ignora, corta, errado ou longo."""
    def log_message(self, *a):
        pass

    def do_GET(self):
        srv, corpo = self.server, self.server.corpo
        srv.pedidos.append(self.headers.get("Range"))
        inicio = int(self.headers["Range"][6:-1]) if self.headers.get("Range") else 0
        if srv.modo == "longo":
            corpo = corpo + b"!" * 10
        if inicio and srv.modo in ("faixa", "errado"):
            if inicio >= len(corpo):
                self.send_response(416)
                self.end_headers()
                return
            self.send_response(206)
            de = inicio + (1 if srv.modo == "errado" else 0)
            self.send_header("Content-Range", f"bytes {de}-{len(corpo)-1}/{len(corpo)}")
            corpo = corpo[inicio:]
        else:
            self.send_response(200)
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo[:len(corpo) // 2] if srv.modo == "corta" else corpo)


class Retomada(unittest.TestCase):
    def setUp(self):
        temporaria = tempfile.TemporaryDirectory()
        self.addCleanup(temporaria.cleanup)
        self.dir = Path(temporaria.name)
        self.srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Servidor)
        self.srv.corpo, self.srv.modo, self.srv.pedidos = os.urandom(300_000), "faixa", []
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.addCleanup(self.srv.server_close)
        self.addCleanup(self.srv.shutdown)
        self.url = f"http://127.0.0.1:{self.srv.server_port}/raea.zip"

    def baixar(self, modo, parte, limite=None):
        self.srv.modo, self.srv.pedidos = modo, []
        motores.baixar(self.url, parte, limite or len(self.srv.corpo))
        return self.srv.pedidos

    def test_dois_estudios_nao_disputam_o_mesmo_motor(self):
        pasta = self.dir / "raea"
        pasta.mkdir()
        comando = [sys.executable, "-I", "-B", str(Path(motores.__file__).resolve()),
                   str(self.dir), "raea", "verificar", "node"]

        def solicitar():
            proc = subprocess.run(comando, capture_output=True, check=False, timeout=20)
            self.assertEqual(proc.returncode, 1)
            return json.loads(proc.stdout)["falha"]

        with motores.reservar(pasta):
            self.assertEqual(solicitar(), "ocupado")
        # Quando a outra instância sai, o acesso volta sem apagar a trava.
        self.assertEqual(solicitar(), "ausente")
        trava = pasta / ".preparo.lock"
        outro = self.dir / "usuario"
        outro.hardlink_to(trava)
        self.assertEqual(solicitar(), "integridade")
        self.assertEqual(outro.read_bytes(), b"")

    def test_progresso_de_retomada_e_arquivo_compartilhado(self):
        corpo, parte = self.srv.corpo, self.dir / "x.parte"
        parte.write_bytes(corpo[:100_000])
        progressos = []
        motores.baixar(self.url, parte, len(corpo), progressos.append)
        self.assertEqual(progressos, [99])
        self.assertEqual(parte.read_bytes(), corpo)
        outro = self.dir / "outra-copia"
        outro.hardlink_to(parte)
        with self.assertRaises(motores.Falha):
            motores.abrir_cache(parte, 0)
        self.assertEqual(outro.read_bytes(), corpo)

    def test_faixa_conferida_ou_reinicio_integral(self):
        corpo, parte = self.srv.corpo, self.dir / "x.parte"
        metade = f"bytes={len(corpo) // 2}-"
        with self.assertRaises(URLError):
            motores.baixar("http://127.0.0.1:1/sem-rede", parte, 10)
        self.assertFalse(parte.exists())
        with self.assertRaises(ConnectionError):
            self.baixar("corta", parte)
        self.assertEqual(parte.read_bytes(), corpo[:len(corpo) // 2])
        self.assertEqual(self.baixar("faixa", parte), [metade])
        self.assertEqual(parte.read_bytes(), corpo)
        for modo, pedidos in (("ignora", [metade]), ("errado", [metade, None])):
            parte.write_bytes(corpo[:len(corpo) // 2])
            self.assertEqual(self.baixar(modo, parte), pedidos)
            self.assertEqual(parte.read_bytes(), corpo)
        parte.write_bytes(corpo)
        self.assertEqual(self.baixar("faixa", parte, len(corpo) + 1), [f"bytes={len(corpo)}-", None])
        self.assertEqual(parte.read_bytes(), corpo)
        with self.assertRaises(motores.Falha):
            self.baixar("longo", parte)

    def test_instalacao_retoma_corrige_corrupcao_e_limpa(self):
        pasta = self.dir / "raea"
        antigo = pasta / "0.1.0"
        antigo.mkdir(parents=True)
        (antigo / "anterior").write_bytes(b"antes")
        marca = pasta / "ativa.json"
        marca.write_bytes(b'{"versao":"0.1.0"}')
        modelo = self.dir / "modelo"
        modelo.mkdir()
        (modelo / "novo").write_bytes(self.srv.corpo)
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("raea/novo", self.srv.corpo)
        zipado = self.srv.corpo = buf.getvalue()
        atual = dict(versao="0.2.0", reserva=len(zipado), anteriores=[dict(versao="0.1.0", win32={})], win32={
            "arvore": motores.arvore(modelo), "bytes": len(zipado), "sha256": hashlib.sha256(zipado).hexdigest()})
        obter = lambda u, a, n: motores.baixar(self.url, a, n)
        fora = self.dir / "fora"
        fora.mkdir()
        (fora / "pessoal").write_bytes(b"intocado")

        def preparar(modo):
            self.srv.modo = modo
            motores.preparar(self.dir, "raea", "instalar", "node", "win32", obter)

        with patch.dict(motores.CATALOGO, raea=atual), patch.object(motores, "anunciar") as anunciar, \
                patch.object(motores, "executar", return_value=SimpleNamespace(returncode=0, stdout=b"0.2.0")), \
                patch.object(motores, "testar_quadro"):
            with self.assertRaises(ConnectionError):
                preparar("corta")
            self.assertEqual(json.loads(marca.read_bytes()), {"versao": "0.1.0"})
            [parte] = (pasta / ".baixados").iterdir()
            self.assertEqual(parte.stat().st_size, len(zipado) // 2)
            with parte.open("r+b") as f:
                f.write(b"corrompido")
            ligacao = pasta / ".baixados" / "atalho"
            if os.name == "nt":
                import _winapi
                _winapi.CreateJunction(str(fora), str(ligacao))
            else:
                ligacao.symlink_to(fora)
            # Metade já recebida: o espaço livre só precisa cobrir o resto.
            livre = SimpleNamespace(free=len(zipado) - parte.stat().st_size)
            with patch.object(motores.shutil, "disk_usage", return_value=livre):
                self.srv.pedidos = []
                preparar("faixa")
            anunciar.assert_any_call("retomando")
            self.assertEqual(self.srv.pedidos, [f"bytes={len(zipado) // 2}-", None])
            self.assertEqual(json.loads(marca.read_bytes()), {"versao": "0.2.0", "anterior": "0.1.0"})
            self.assertEqual(sorted(p.name for p in pasta.iterdir()), [".preparo.lock", "0.1.0", "0.2.0", "ativa.json"])
            self.assertEqual((pasta / ".preparo.lock").read_bytes(), b"")
            self.assertEqual((fora / "pessoal").read_bytes(), b"intocado")
            self.assertEqual((antigo / "anterior").read_bytes(), b"antes")

    def test_pacotes_hyperframes_recebidos_sao_reaproveitados_e_reconferidos(self):
        alvos = []
        for nome in ("a", "b"):
            buf = io.BytesIO()
            with tarfile.open(fileobj=buf, mode="w:gz") as t:
                info = tarfile.TarInfo("package/index.js")
                info.size = 1
                t.addfile(info, io.BytesIO(nome.encode()))
            corpo = buf.getvalue()
            alvos.append(("node_modules/" + nome, f"https://registry.npmjs.org/{nome}.tgz",
                          hashlib.sha512(corpo).digest(), 0, corpo))
        cache = self.dir / ".baixados"
        cache.mkdir()
        pedidos = []

        def obter(url, parte, limite, falhar=()):
            pedidos.append(url)
            corpo = next(c for _, u, _, _, c in alvos if u == url)
            if url in falhar:
                raise ConnectionError()
            parte.write_bytes(corpo)

        def montar(base, falhar=()):
            base.mkdir()
            motores.montar("hyperframes", "win32", base, cache, lambda u, p, n: obter(u, p, n, falhar),
                           alvos=[a[:4] for a in alvos])

        with self.assertRaises(ConnectionError):
            montar(self.dir / "t1", falhar={alvos[1][1]})
        self.assertEqual(len(list(cache.iterdir())), 1)
        pedidos.clear()
        montar(self.dir / "t2")
        self.assertEqual(pedidos, [alvos[1][1]])
        self.assertEqual((self.dir / "t2/node_modules/a/index.js").read_bytes(), b"a")
        for arquivo in cache.iterdir():
            arquivo.write_bytes(b"adulterado")
        pedidos.clear()
        montar(self.dir / "t3")
        self.assertEqual(sorted(pedidos), [a[1] for a in alvos])


if __name__ == "__main__":
    unittest.main()
