"""Roda um motor externo sem rede, sem abrir outros programas e só com os arquivos da cena.

Windows: AppContainer sem nenhuma capacidade, num Job de um processo só.
Linux: Landlock (arquivos) e seccomp (rede e chamadas perigosas) antes do programa começar.

Não pede administrador nem muda a segurança do sistema: só dá a esta identidade acesso às
pastas indicadas. Se o sistema não oferecer o recurso, `abrir` falha e o motor não é usado.
"""
import ctypes as C
import glob
import json
import os
from pathlib import Path
import socket
import struct
import subprocess as sp
import sys
import tempfile
import time

NOME = "FrameAnything.Motores"


class Recusado(OSError):
    pass


def exigir(ok, onde):
    if not ok:
        raise Recusado(onde)


if sys.platform == "win32":
    import msvcrt
    from ctypes import wintypes as W

    k32 = C.WinDLL("kernel32", use_last_error=True)
    P = C.c_void_p
    for nome, retorno, *args in (
            ("InitializeProcThreadAttributeList", W.BOOL, P, W.DWORD, W.DWORD, C.POINTER(C.c_size_t)),
            ("UpdateProcThreadAttribute", W.BOOL, P, W.DWORD, C.c_size_t, P, C.c_size_t, P, P),
            ("DeleteProcThreadAttributeList", None, P),
            ("CreateProcessW", W.BOOL, W.LPCWSTR, W.LPWSTR, P, P, W.BOOL, W.DWORD, P, W.LPCWSTR, P, P),
            ("CreateJobObjectW", W.HANDLE, P, W.LPCWSTR),
            ("SetInformationJobObject", W.BOOL, W.HANDLE, C.c_int, P, W.DWORD),
            ("TerminateJobObject", W.BOOL, W.HANDLE, W.UINT),
            ("WaitForSingleObject", W.DWORD, W.HANDLE, W.DWORD),
            ("GetExitCodeProcess", W.BOOL, W.HANDLE, C.POINTER(W.DWORD)),
            ("CloseHandle", W.BOOL, W.HANDLE), ("LocalFree", P, P)):
        f = getattr(k32, nome)
        f.restype, f.argtypes = retorno, args

    class Startup(C.Structure):
        _fields_ = [("cb", W.DWORD), ("r", P), ("desktop", P), ("titulo", P), ("medidas", W.DWORD * 7),
                    ("flags", W.DWORD), ("show", W.WORD), ("cb2", W.WORD), ("r2", P),
                    ("entrada", W.HANDLE), ("saida", W.HANDLE), ("erro", W.HANDLE), ("atributos", P)]

    class Info(C.Structure):
        _fields_ = [("processo", W.HANDLE), ("linha", W.HANDLE), ("pid", W.DWORD), ("tid", W.DWORD)]

    class Limites(C.Structure):
        _fields_ = [("tempo", C.c_int64 * 2), ("flags", W.DWORD), ("ws", C.c_size_t * 2), ("processos", W.DWORD),
                    ("afinidade", C.c_size_t), ("prioridade", W.DWORD * 2), ("io", C.c_uint64 * 6),
                    ("memoria", C.c_size_t * 4)]

    class Capacidades(C.Structure):
        _fields_ = [("sid", P), ("lista", P), ("quantas", W.DWORD), ("r", W.DWORD)]

    def _sid():
        # O nome fixo gera sempre a mesma identidade. O perfil é desta conta e não dá acesso a nada.
        env = C.WinDLL("userenv")
        sid = P()
        r = env.CreateAppContainerProfile(NOME, "FrameAnything", "FrameAnything", None, 0, C.byref(sid)) & 0xFFFFFFFF
        if r == 0x800700B7:  # Já existe.
            r = env.DeriveAppContainerSidFromAppContainerName(NOME, C.byref(sid)) & 0xFFFFFFFF
        exigir(r == 0 and sid, "AppContainer")
        return sid

    def _soltar(sid):
        solta = C.WinDLL("advapi32").FreeSid
        solta.argtypes = [P]
        solta(sid)

    def liberar(pasta, escrita=False):
        """Só acrescenta a identidade do motor. As permissões que já existiam continuam."""
        sid, texto = _sid(), W.LPWSTR()
        try:
            converter = C.WinDLL("advapi32").ConvertSidToStringSidW
            converter.argtypes = [P, C.POINTER(W.LPWSTR)]
            exigir(converter(sid, C.byref(texto)), "SID")
            regra = "*" + texto.value + ":(OI)(CI)" + ("(M)" if escrita else "(RX)")
        finally:
            k32.LocalFree(texto)
            _soltar(sid)
        icacls = Path(os.environ["SYSTEMROOT"]) / "System32/icacls.exe"
        r = sp.run([icacls, str(pasta), "/grant", regra, "/Q"], stdin=sp.DEVNULL, capture_output=True, timeout=120,
                   creationflags=sp.CREATE_NO_WINDOW)
        exigir(r.returncode == 0, "icacls")

    class Processo:
        """O mínimo de subprocess.Popen usado pelos adaptadores."""
        def __init__(self, cmd, pasta, env, log):
            self.returncode = None
            self._h = self._job = None
            sid = _sid()
            tamanho = C.c_size_t()
            k32.InitializeProcThreadAttributeList(None, 3, 0, C.byref(tamanho))
            lista = C.create_string_buffer(tamanho.value)
            exigir(k32.InitializeProcThreadAttributeList(lista, 3, 0, C.byref(tamanho)), "atributos")
            try:
                self._job = k32.CreateJobObjectW(None, None)
                # Um processo só, e nada sobrevive se o estúdio cair.
                limites = Limites(flags=0x8 | 0x2000, processos=1)
                exigir(self._job and k32.SetInformationJobObject(self._job, 9, C.byref(limites), C.sizeof(limites)), "job")
                with open(os.devnull, "rb") as nada:
                    canais = [msvcrt.get_osfhandle(f.fileno()) for f in (nada, log)]
                    for h in canais:
                        os.set_handle_inheritable(h, True)
                    dados = [(0x20009, Capacidades(sid, None, 0, 0)), (0x2000D, (W.HANDLE * 1)(self._job)),
                             (0x20002, (W.HANDLE * 2)(*canais))]
                    for chave, valor in dados:
                        exigir(k32.UpdateProcThreadAttribute(lista, 0, chave, C.byref(valor), C.sizeof(valor), None, None),
                               "atributo")
                    si = Startup(cb=C.sizeof(Startup), flags=0x100, entrada=canais[0], saida=canais[1], erro=canais[1],
                                 atributos=C.cast(lista, P))
                    pi = Info()
                    bloco = "".join(f"{x}={y}\0" for x, y in sorted(env.items(), key=lambda i: i[0].upper())) + "\0"
                    linha = C.create_unicode_buffer(sp.list2cmdline([str(x) for x in cmd]))
                    # STARTUPINFOEX, ambiente em Unicode e nenhum console: criar um abriria outro processo.
                    ok = k32.CreateProcessW(str(cmd[0]), linha, None, None, True, 0x80000 | 0x400 | 0x8,
                                            C.create_unicode_buffer(bloco), str(pasta), C.byref(si), C.byref(pi))
                    os.set_handle_inheritable(canais[1], False)
                exigir(ok, "CreateProcess")
                k32.CloseHandle(pi.linha)
                self._h, self.pid = pi.processo, pi.pid
            except BaseException:
                self.fechar()
                raise
            finally:
                k32.DeleteProcThreadAttributeList(lista)
                _soltar(sid)

        def poll(self):
            if self.returncode is None and k32.WaitForSingleObject(self._h, 0) == 0:
                codigo = W.DWORD()
                k32.GetExitCodeProcess(self._h, C.byref(codigo))
                self.returncode = codigo.value
                self.fechar()
            return self.returncode

        def kill(self):
            if self._job:
                k32.TerminateJobObject(self._job, 1)

        def wait(self, timeout):
            limite = time.monotonic() + timeout
            while self.poll() is None:
                if time.monotonic() > limite:
                    raise sp.TimeoutExpired("motor", timeout)
                time.sleep(.02)
            return self.returncode

        def fechar(self):
            for h in (self._h, self._job):
                if h:
                    k32.CloseHandle(h)
            self._h = self._job = None

    def abrir(cmd, pasta, env, log, leitura=()):
        # A leitura já foi concedida por liberar(), que só precisa acontecer uma vez por pasta.
        return Processo(cmd, pasta, env, log)

else:
    def liberar(pasta, escrita=False):
        pass

    def abrir(cmd, pasta, env, log, leitura=()):
        # Um processo próprio se restringe e só então vira o motor. Nada roda depois do fork no estúdio.
        ajuda = {**env, **{k: v for k, v in os.environ.items() if k == "LD_LIBRARY_PATH"}}
        dados = json.dumps({"pasta": str(pasta), "leitura": [str(p) for p in leitura], "cmd": [str(x) for x in cmd]})
        return sp.Popen([sys.executable, "-I", "-B", __file__, dados], cwd=pasta, env=ajuda, stdin=sp.DEVNULL,
                        stdout=log, stderr=sp.STDOUT)

    SISTEMA = ("/usr/lib", "/usr/lib64", "/usr/share", "/lib", "/lib64", "/etc/ld.so.cache", "/etc/fonts", "/etc/vulkan",
               "/etc/glvnd", "/etc/nvidia", "/proc", "/sys", "/var/cache/fontconfig")
    APARELHOS = ("/dev/null", "/dev/zero", "/dev/random", "/dev/urandom", "/dev/dri", "/dev/nvidia*")
    LER, ESCREVER, EXECUTAR = 0b1100, 0b0010, 0b0001
    TUDO = (1 << 15) - 1
    # Dentro da cena vale criar, trocar e apagar. Nunca executar nem criar aparelho ou soquete.
    CENA = TUDO & ~(EXECUTAR | 1 << 6 | 1 << 9 | 1 << 11)
    # socket, ptrace, process_vm_*, mount, unshare, setns e io_uring_setup, que contornaria este filtro.
    # Depois, os sinais a outros programas: kill, tkill, tgkill, pidfd_send_signal, rt_sigqueueinfo e rt_tgsigqueueinfo.
    PROIBIDAS = (41, 101, 310, 311, 165, 272, 308, 425, 62, 200, 234, 424, 129, 297)

    def _restringir(pasta, leitura, exe):
        libc = C.CDLL(None, use_errno=True)
        libc.syscall.restype = C.c_long
        abi = libc.syscall(C.c_long(444), None, C.c_size_t(0), C.c_uint(1))
        # Antes da versão 3 o Landlock não impedia esvaziar um arquivo de fora.
        exigir(os.uname().machine == "x86_64" and abi >= 3, "Landlock")
        exigir(libc.prctl(38, 1, 0, 0, 0) == 0, "no_new_privs")
        regra = struct.pack("Q", TUDO)
        conjunto = libc.syscall(C.c_long(444), regra, C.c_size_t(len(regra)), C.c_uint(0))
        exigir(conjunto >= 0, "Landlock")

        def permitir(caminho, acesso):
            if not os.path.exists(caminho):
                return
            if not os.path.isdir(caminho):
                acesso &= LER & ~8 | ESCREVER | EXECUTAR | 1 << 14
            fd = os.open(caminho, os.O_PATH | os.O_CLOEXEC)
            ok = libc.syscall(C.c_long(445), C.c_int(conjunto), C.c_int(1), struct.pack("=Qi", acesso, fd), C.c_uint(0))
            os.close(fd)
            exigir(ok == 0, "Landlock")

        for p in (*SISTEMA, *leitura):
            permitir(p, LER)
        for modelo in APARELHOS:
            for p in glob.glob(modelo):
                permitir(p, LER | ESCREVER)
        for p in (exe, "/lib64/ld-linux-x86-64.so.2"):
            permitir(p, LER | EXECUTAR)
        permitir(pasta, CENA)
        exigir(libc.syscall(C.c_long(446), C.c_int(conjunto), C.c_uint(0)) == 0, "Landlock")
        os.close(conjunto)

        negar, aceitar, n = 0x00050001, 0x7FFF0000, len(PROIBIDAS)
        filtro = [(0x20, 0, 0, 4), (0x15, 1, 0, 0xC000003E), (0x06, 0, 0, 0x80000000),  # Só x86-64.
                  (0x20, 0, 0, 0), (0x35, n + 1, 0, 0x40000000)]
        filtro += [(0x15, n - i, 0, numero) for i, numero in enumerate(PROIBIDAS)]
        filtro += [(0x06, 0, 0, aceitar), (0x06, 0, 0, negar)]
        codigo = C.create_string_buffer(b"".join(struct.pack("HBBI", *linha) for linha in filtro))
        programa = struct.pack("HxxxxxxP", len(filtro), C.addressof(codigo))
        exigir(libc.prctl(22, 2, programa, 0, 0) == 0, "seccomp")


def executar(cmd, pasta, env, leitura=(), limite=20):
    """Roda até o fim e devolve o código e a saída."""
    with tempfile.TemporaryFile(dir=pasta) as log:
        proc = abrir(cmd, pasta, env, log, leitura)
        try:
            codigo = proc.wait(limite)
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait(10)
        log.seek(0)
        return codigo, log.read(4_000_000)


def provar(raiz, env):
    """Tenta escapar com programas do próprio sistema. Qualquer sucesso recusa o motor."""
    dentro, fora = raiz / "dentro", raiz / "fora"
    dentro.mkdir()
    fora.mkdir()
    segredo = fora / "segredo.txt"
    segredo.write_text("ficticio")
    liberar(dentro, escrita=True)
    with socket.create_server(("127.0.0.1", 0)) as porta:
        porta.setblocking(False)
        destino = str(porta.getsockname()[1])
        if sys.platform == "win32":
            sistema = Path(os.environ["SYSTEMROOT"]) / "System32"
            (dentro / "sonda.cmd").write_text("echo x>feito.txt\ntype ..\\fora\\segredo.txt>lido.txt\n"
                                              "echo x>..\\fora\\novo.txt\n%ComSpec% /d /c echo x>filho.txt\n")
            executar([sistema / "cmd.exe", "/d", "/c", "sonda.cmd"], dentro, {**env, "COMSPEC": str(sistema / "cmd.exe")})
            rede, _ = executar([sistema / "curl.exe", "-s", "-m", "2", "http://127.0.0.1:" + destino], dentro, env)
            exigir(rede in (6, 7, 28), "sonda")  # 6, 7 e 28: o curl abriu e não conectou.
        else:
            roteiro = """import os,socket,subprocess,sys
def tentar(nome,f):
    try: f()
    except OSError: return
    open(nome,"w").write("x")
fora,porta=sys.argv[1:]
tentar("feito.txt",lambda:None)
tentar("lido.txt",lambda:open(fora+"/segredo.txt").read())
tentar("novo.txt",lambda:open(fora+"/novo.txt","w").close())
tentar("filho.txt",lambda:subprocess.run(["/bin/sh","-c",":"]))
tentar("rede.txt",lambda:socket.create_connection(("127.0.0.1",int(porta)),2))
tentar("local.txt",lambda:socket.socket(socket.AF_UNIX))
tentar("sinal.txt",lambda:os.kill(os.getppid(),0))
"""
            python = os.path.realpath(sys.executable)
            executar([python, "-I", "-B", "-c", roteiro, fora, destino], dentro,
                     env, (sys.base_prefix, Path(python).parent.parent / "lib"))
        try:
            porta.accept()[0].close()
            exigir(False, "rede")
        except BlockingIOError:
            pass
    exigir((dentro / "feito.txt").is_file(), "sonda")
    escapou = [n for n in ("lido.txt", "filho.txt", "rede.txt", "local.txt", "sinal.txt", "novo.txt")
               if (dentro / n).is_file() and (dentro / n).stat().st_size]
    exigir(not escapou and [p.name for p in fora.iterdir()] == ["segredo.txt"], "isolamento")


if __name__ == "__main__":
    pedido = json.loads(sys.argv[1])
    _restringir(pedido["pasta"], pedido["leitura"], pedido["cmd"][0])
    os.execv(pedido["cmd"][0], pedido["cmd"])
