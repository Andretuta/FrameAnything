# PANDORA (versão gratuita) - Copyright (C) 2026 Suavi
# SPDX-License-Identifier: LicenseRef-PANDORA-Gratuito
"""IAs de texto instaladas como aplicativo, fora do npm e do PATH: onde o Windows as guarda.

O aplicativo do Codex vem da Loja da Microsoft e traz dentro dele o codex.exe de verdade (app/resources), o mesmo da linha
de comando e com o mesmo login (~/.codex). A pasta da Loja não deixa listar e troca de nome a cada atualização, então o
caminho sai do registro de pacotes do usuário. O aplicativo do Antigravity (o editor) não traz o agy, a linha de comando que
o PANDORA usa: o agy é instalado à parte, e aqui só se descobre se o aplicativo está no PC, para o aviso dizer o que falta.
"""
from __future__ import annotations

import os
import re
import shutil
from pathlib import Path

PACOTES = r"Software\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppModel\Repository\Packages"
CODEX_PACOTE = "OpenAI.Codex_"  # com o "_": o pacote de apoio (OpenAI.CodexPrimaryRuntime...) fica de fora
CODEX_AUSENTE = ("Codex não encontrado. Instale o aplicativo Codex (Loja da Microsoft) ou a linha de comando "
                 "('npm i -g @openai/codex') e entre com a sua conta.")
AGY_INSTALAR = "irm https://antigravity.google/cli/install.ps1 | iex"
ANTIGRAVITY_SO_O_APP = ("O aplicativo Antigravity está instalado, mas o PANDORA conversa com ele pela linha de comando dele, o agy, "
                        f"que é instalada à parte. No PowerShell: {AGY_INSTALAR}. Depois rode agy uma vez para entrar com a "
                        "conta Google e volte aqui.")
ANTIGRAVITY_AUSENTE = f"Antigravity (agy) não encontrado. No PowerShell: {AGY_INSTALAR}. Depois rode agy uma vez para entrar com a conta."


def _pacotes(prefixo: str) -> list[tuple[str, Path]]:
    """(nome completo, pasta) dos aplicativos da Loja deste usuário com o nome começando pelo prefixo; vazio fora do Windows
    ou sem acesso ao registro."""
    try:
        import winreg
        raiz = winreg.OpenKey(winreg.HKEY_CURRENT_USER, PACOTES)
    except (ImportError, OSError):
        return []
    achados = []
    with raiz:
        for i in range(winreg.QueryInfoKey(raiz)[0]):
            try:
                nome = winreg.EnumKey(raiz, i)
                if nome.startswith(prefixo):
                    with winreg.OpenKey(raiz, nome) as pacote:
                        achados.append((nome, Path(str(winreg.QueryValueEx(pacote, "PackageRootFolder")[0]))))
            except OSError:  # pacote sem a pasta registrada ou removido no meio da leitura: os outros continuam
                continue
    return achados


def _versao(nome: str) -> tuple[int, ...]:
    """OpenAI.Codex_26.1209.5187.0_x64__2p2nqsd0c76g0 → (26, 1209, 5187, 0)."""
    return tuple(int(n) for n in re.findall(r"\d+", nome.split("_")[1]))


def codex_do_aplicativo() -> str | None:
    """O codex.exe de dentro do aplicativo Codex da Loja (o da versão mais nova); None sem o aplicativo."""
    do_codex = sorted(_pacotes(CODEX_PACOTE), key=lambda p: _versao(p[0]), reverse=True)
    return next((str(exe) for _, pasta in do_codex if (exe := pasta / "app" / "resources" / "codex.exe").is_file()), None)


def antigravity_aplicativo() -> bool:
    """O editor do Antigravity está no PC (instalação do usuário ou de todos)?"""
    pastas = (Path(os.environ.get("LOCALAPPDATA", "")) / "Programs", Path(os.environ.get("ProgramFiles", "")))
    return any((p / "Antigravity" / "Antigravity.exe").is_file() for p in pastas)


def agy_candidato(configurado: str | None) -> str | None:
    """O agy da config, do PATH ou da pasta do instalador oficial, sem conferir se abre; None se não há nenhum."""
    padrao = Path(os.environ.get("LOCALAPPDATA", "")) / "agy" / "bin" / "agy.exe"
    return configurado or shutil.which("agy") or (str(padrao) if padrao.is_file() else None)


def aviso_sem_agy() -> str:
    """O erro quando não há nenhum agy: com o editor no PC, explica que o agy é instalado à parte."""
    return ANTIGRAVITY_SO_O_APP if antigravity_aplicativo() else ANTIGRAVITY_AUSENTE


def antigravity_so_o_app(configurado: str | None) -> str | None:
    """O aviso da tela: só o editor no PC e nenhum agy (um agy que não abre tem o aviso dele, "instalado com defeito")."""
    return None if agy_candidato(configurado) or not antigravity_aplicativo() else ANTIGRAVITY_SO_O_APP
