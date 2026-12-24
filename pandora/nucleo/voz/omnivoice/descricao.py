# PANDORA (versão gratuita) - Copyright (C) 2026 Suavi
# SPDX-License-Identifier: LicenseRef-PANDORA-Gratuito
"""Voz criada por descrição: o motor de voz só entende uma lista fixa de atributos, um de cada grupo.

Qualquer outra palavra (epic, calm, "voz grave") fazia o motor recusar o pedido inteiro com erro 500. Aqui fica só o que
ele entende; o resto volta à parte, para o aviso. A lista é a inglesa do próprio motor (omnivoice/utils/voice_design.py);
as palavras chinesas dele ficam de fora de propósito (o PANDORA é em português). A tela faz a mesma conta em
interface/src/telas/vozes/comum.js (separarDescricao); testes/test_voz_descricao.py trava as três listas iguais.
"""
from __future__ import annotations

import re

GRUPOS = (
    ("male", "female"),
    ("child", "teenager", "young adult", "middle-aged", "elderly"),
    ("very low pitch", "low pitch", "moderate pitch", "high pitch", "very high pitch"),
    ("whisper",),
    ("american accent", "australian accent", "british accent", "canadian accent", "chinese accent", "indian accent",
     "japanese accent", "korean accent", "portuguese accent", "russian accent"),
)


def separar(texto: str | None) -> tuple[str, list[str]]:
    """(o que vai ao motor, o que ficou de fora). Vale o primeiro de cada grupo: os atributos da tela vêm antes da descrição extra."""
    usa, fora, tomados = [], [], set()
    for item in filter(None, (p.strip() for p in re.split(r"[,，]", texto or ""))):
        n = item.lower()
        if n in usa:
            continue
        grupo = next((g for g, opcoes in enumerate(GRUPOS) if n in opcoes), None)
        if grupo is None or grupo in tomados:
            fora.append(item)
        else:
            tomados.add(grupo)
            usa.append(n)
    return ", ".join(usa), fora
