# PANDORA (versão gratuita) - Copyright (C) 2026 Suavi
# SPDX-License-Identifier: LicenseRef-PANDORA-Gratuito
"""A data de hoje no começo de todo pedido às IAs (relato da comunidade, 13/12/2026).

Uma IA só sabe o que aprendeu até a data de corte dela. Sem a data no pedido, a revisão do roteiro tratou um fato de
outubro de 2026 como "data ainda futura" e mandou refazer. O Claude é chamado com --system-prompt, que troca o pedido de
sistema dele (onde a data viria), e cada outra IA conta ou não a data do seu jeito: a data vai no texto, igual para todas.
"""
from __future__ import annotations

from datetime import date

MESES = ("janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro",
         "dezembro")


def no_pedido(hoje: date | None = None) -> str:
    """A frase que abre o pedido: a data de hoje por extenso e o que ela muda na resposta."""
    d = hoje or date.today()
    return (f"Data de hoje: {d.day} de {MESES[d.month - 1]} de {d.year} ({d:%d/%m/%Y}). O que tem data anterior a hoje já "
            "aconteceu: não trate como futuro.\n\n")
