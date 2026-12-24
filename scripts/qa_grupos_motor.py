"""Ensaio opcional FA-22: arte do HyperFrames ou do RAEA na montagem do grupo fictício.

O produto não aceita arte programada e mídia de grupo no mesmo plano. A arte sai
pelo motor externo como MP4 conferido e entra na montagem do grupo como vídeo comum.
Ativado por ESTUDIO_QA_MOTOR_GRUPO=hyperframes|raea com ESTUDIO_QA_PASTA_MOTORES.
"""
import time
from uuid import uuid4

import numpy as np
from playwright.sync_api import expect

from qa_grupos import TAMANHOS, quadros

DISCO, QUADRADO = np.array([208, 48, 106]), np.array([32, 224, 232])
X0, X1, QUADROS = -380, 380, 24


def programa(escolha=None):
    parado = dict(t=0, x=0, y=0, graus=0, escala=1, alpha=1)
    p = dict(v=1, formas=[
        dict(tipo="disco", raio=300, cor="#d0306a", chaves=[parado]),
        # Um quadrado anda da esquerda para a direita: a posição prova a ordem dos quadros.
        dict(tipo="retangulo", largura=120, altura=120, cor="#20e0e8",
             chaves=[dict(parado, x=X0, y=400), dict(parado, t=1000, x=X1, y=400)]),
    ])
    if escolha:
        p["escolha"] = escolha
    return p


def caixa(w, h, fonte=None):
    """Centro e lado da arte no quadro (ArteProgramada: 50% x 40%, 78% do menor lado)."""
    if fonte:  # clipe da arte encaixado com "conter" em outro formato
        k = min(w/fonte[0], h/fonte[1])
        cx, cy, s = caixa(*fonte)
        return (w-fonte[0]*k)/2 + cx*k, (h-fonte[1]*k)/2 + cy*k, s*k
    return w/2, .4*h, .78*min(w, h)


def conferir_quadro(img, j, n, cx, cy, s):
    m = round(.05*s)
    centro = img[round(cy)-m:round(cy)+m, round(cx)-m:round(cx)+m].astype("int16")
    faixa = img[round(cy+.37*s):round(cy+.43*s)].astype("int16")
    colunas = np.nonzero(np.all(np.abs(faixa - QUADRADO) < 60, axis=2).any(axis=0))[0]
    if not colunas.size or np.max(np.abs(centro - DISCO)) > 40:
        return False, None
    passo = s*(X1-X0)/(n-1)/1000
    esperado = cx + s*(X0 + (X1-X0)*j/(n-1))/1000
    medido = float(colunas.mean())
    return abs(medido - esperado) < .4*passo, round(medido, 1)


def conferir_mp4(arq):
    w, h = TAMANHOS["9x16"]
    posicoes = []
    for j, img in enumerate(quadros(arq, w, h)):
        ok, x = conferir_quadro(img, j, QUADROS, *caixa(w, h))
        assert ok, ("Quadro de arte fora do previsto", j, x)
        posicoes.append(x)
    assert len(posicoes) == QUADROS and all(b > a for a, b in zip(posicoes, posicoes[1:])), posicoes
    print("Arte do motor ·", QUADROS, "quadros em ordem", flush=True)


def ensaiar(p, url, base, motor, botao, cena, auditar, captura):
    """Grava a arte pelo motor, prova bloqueios, recusas e cancelamento e devolve o MP4."""
    from pandora.nucleo.util import TravaGPU
    api = url + "/api/studio/"
    origem = {"Origin": url, "Sec-Fetch-Site": "same-origin"}

    def ler(rota):
        r = p.request.get(api+rota)
        assert r.ok, (rota, r.status, r.text()[:200])
        return r.json()

    def motores():
        return {m["id"]: m for m in ler("motores/opcionais")["motores"]}

    def aguardar(tid, segundos):
        limite = time.monotonic() + segundos
        while not (d := ler("gravacoes/"+tid))["terminou"]:
            assert time.monotonic() < limite, ("Tempo esgotado", tid, d["etapa"])
            p.wait_for_timeout(200)
        return d

    info = motores()[motor]
    versao = info["versao"]
    assert info.get("instalada") == versao, (
        "O servidor não vê o motor " + motor + " " + versao + " instalado. "
        "Confira ESTUDIO_QA_PASTA_MOTORES e a injeção no modo grupos.")
    esperado = [dict(cena=1, motor=motor, versao=versao)]

    def montagem(nome, segundos, escolha=None, extra=()):
        v = ler("chat/montagens/novo")
        arte = dict(cena(None, segundos=segundos), fonte="arte", som="mudo", volume=0,
                    composicao=programa(escolha))
        v["plano"].update(fps=24, formato="9:16", cenas=[arte, *extra])
        r = p.request.post(api+"chat/montagens", data=dict(aprovar=False, edicao=dict(
            id=v["id"], versao=v["versao"], nome=nome, plano=v["plano"])))
        return r

    # Limite do produto: arte programada não divide o plano com a tela do grupo.
    privada = dict(id=str(uuid4()), nome="grupo.mp4", tipo="video")
    r = montagem("Arte e grupo no mesmo plano", 1, extra=[cena(privada)])
    assert r.status == 400, ("A montagem mista deveria ser recusada", r.status, r.text()[:200])

    escolha = dict(motor=motor, versao=versao, motivo="Ensaio local de privacidade híbrida.")
    salvos = []
    for nome, segundos, e in [("Arte do grupo", 1, escolha), ("Arte para cancelar", 4, None),
                              ("Arte com versão antiga", 1, dict(escolha, versao="0.0.1"))]:
        r = montagem(nome, segundos, e)
        assert r.ok, (nome, r.status, r.text()[:200], "O modo grupos com motor precisa de motion:true")
        salvos.append(r.json()["id"])
    arte_id, longa_id, antiga_id = salvos
    f = ler("gravacoes/ficha/"+arte_id)
    assert [(a["cena"], a["quadros"], a["escolha"]["motor"]) for a in f["artes"]] == [(1, QUADROS, motor)], f.get("artes")

    def pedir(vid, **extra):
        f = ler("gravacoes/ficha/"+vid)
        assert not f["bloqueios"], f["bloqueios"]
        return p.request.post(api+"gravacoes", data=dict(
            id=vid, revisaoEdicao=f["revisaoEdicao"], pedidoId=str(uuid4()), formatos=["9:16"], **extra))

    def recusado(r, motivo):
        # Sem troca silenciosa para o Cinetic: o pedido volta e nenhum trabalho nasce.
        assert r.status == 409, (motivo, r.status, r.text()[:200])
        assert len(ler("gravacoes")["trabalhos"]) == antes, motivo

    antes = len(ler("gravacoes")["trabalhos"])
    if not info.get("pronto"):
        recusado(pedir(arte_id), "motor sem verificação nesta sessão")
        p.goto(url + "/#/ads/editor/" + arte_id)
        botao(p, "Gravar MP4").click()
        g = p.locator("dialog.st-grv[open]")
        linha = g.locator('.st-grv-motor-cena[data-cena="1"]')
        expect(linha).to_have_attribute("data-bloqueado", "true")
        expect(linha.locator(".st-grv-motor-bloqueio")).to_have_attribute("data-motivo", "nao_verificado")
        expect(botao(g, "Gravar MP4")).to_be_disabled()
        captura(p, "grupo-motor-bloqueado")
        auditar(p)
        r = p.request.post(api+"motores/opcionais", data=dict(id=motor, acao="verificar", confirmar=True), headers=origem)
        assert r.status == 202, ("Verificação recusada", r.status, r.text()[:200])
        limite = time.monotonic() + 900
        while ler("motores/opcionais")["ocupado"]:
            assert time.monotonic() < limite, "A verificação do motor não terminou"
            p.wait_for_timeout(500)
        info = motores()[motor]
        assert info.get("pronto"), ("A verificação real do motor falhou", info.get("falha"))
    else:
        print("Motor já verificado antes do ensaio · bloqueio da interface não conferido", flush=True)

    recusado(pedir(antiga_id), "versão escolhida pela IA diferente da instalada")
    outro = "raea" if motor == "hyperframes" else "hyperframes"
    if not motores()[outro].get("pronto"):
        recusado(pedir(longa_id, motoresCena=[dict(cena=1, motor=outro)]), "troca manual para motor não verificado")

    # Cancelar durante a arte do motor não libera arquivo.
    r = pedir(longa_id, motoresCena=[dict(cena=1, motor=motor)])
    assert r.status == 202, (r.status, r.text()[:200])
    tid = r.json()["trabalhoId"]
    limite = time.monotonic() + 600
    while (d := ler("gravacoes/"+tid))["etapa"] not in ("montando", "gravando"):
        assert not d["terminou"] and time.monotonic() < limite, ("Terminou antes do cancelamento", d["etapa"], d.get("erro"))
        p.wait_for_timeout(50)
    fase = d["etapa"]
    r = p.request.post(api+"gravacoes/"+tid+"/cancelar", data="{}", headers={"Content-Type": "application/json"})
    assert r.ok, (r.status, r.text()[:200])
    d = aguardar(tid, 120)
    assert d["etapa"] == "cancelado" and not d["resultados"], (d["etapa"], d.get("erro"))
    assert d["motoresCena"] == esperado, d["motoresCena"]
    assert not p.request.get(api+"saida/"+tid+"/video-9x16.mp4").ok, "Entrega liberada após cancelar"
    print("Cancelado durante", fase, "· nenhuma entrega", flush=True)

    # Gravação da arte pela interface, com a escolha da IA pré-selecionada.
    p.goto(url + "/#/ads/editor/" + arte_id)
    p.reload()
    botao(p, "Gravar MP4").click()
    g = p.locator("dialog.st-grv[open]")
    linha = g.locator('.st-grv-motor-cena[data-cena="1"]')
    expect(linha.locator("select")).to_have_value(motor)
    expect(linha).not_to_have_attribute("data-bloqueado", "true")
    anteriores = {t["trabalhoId"] for t in ler("gravacoes")["trabalhos"]}
    botao(g, "Gravar MP4").click()
    expect(g.locator(f'.st-grv-motores-usados li[data-cena="1"][data-motor="{motor}"]')).to_be_visible(timeout=60000)
    novos = [t["trabalhoId"] for t in ler("gravacoes")["trabalhos"] if t["trabalhoId"] not in anteriores]
    assert len(novos) == 1, novos
    d = aguardar(novos[0], 900)
    assert d["etapa"] == "concluido", (d["etapa"], d.get("erro"))
    assert d["motoresCena"] == esperado and [r["formato"] for r in d["resultados"]] == ["9:16"], d
    r = p.request.get(api+"saida/"+novos[0]+"/video-9x16.mp4?baixar=1")
    assert r.ok, r.status
    arquivo = base/"arte.mp4"
    arquivo.write_bytes(r.body())
    with TravaGPU("AdStudio · verificar arte do motor"):
        conferir_mp4(arquivo)
    return arquivo
