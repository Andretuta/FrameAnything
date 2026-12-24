"""Cenários fixos do ensaio manual de autoria. O relatório não inclui o texto da conversa."""
import json
import sys
import time
from urllib.parse import urlencode
from playwright.sync_api import sync_playwright, expect

base, painel, caso = sys.argv[1:]
pedido = ("Crie uma prévia de uma única cena de 5 segundos, em 9:16, 30 fps. "
          "Sem mídia externa, voz, música, cartela, explicação ou pergunta. "
          "Planeje e programe a arte do rascunho. Siga o formato que a ferramenta programar_cena pede neste teste. ")
pedido += ("Um disco laranja pulsa sobre azul-marinho e volta ao tamanho inicial." if caso == "curto" else
           "Um relógio minimalista sobre fundo azul-marinho. Um aro claro, exatamente 12 marcações simples "
           "igualmente espaçadas, um ponteiro laranja que completa uma volta de 360 graus em sentido horário "
           "e um pequeno eixo redondo. Todas as peças visíveis do começo ao fim. Use uma forma por peça.")
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True, chromium_sandbox=True)
    pag = browser.new_page(viewport={"width": 1280, "height": 800}, locale="pt-BR")
    pag.add_init_script("""localStorage.setItem('frameanything.locale','pt-BR');
                         localStorage.setItem('frameanything.tour.v1','done');""")
    pag.goto(base + "/#/")
    botao = pag.get_by_role("button", name="Um pedido", exact=True)
    expect(botao).to_be_enabled(timeout=45000)
    if botao.get_attribute("aria-pressed") != "true":
        botao.click()
    campo = pag.get_by_label("Mensagem para a IA", exact=True)
    campo.fill(pedido)
    expect(pag.get_by_role("button", name="Enviar", exact=True)).to_be_enabled(timeout=30000)
    with pag.expect_response(lambda r: r.url.endswith("/studio/chat") and r.request.method == "POST") as recebido:
        campo.press("Enter")
    assert recebido.value.status == 202, recebido.value.status
    marca = recebido.value.json()["medicao"]
    print("Enviado", caso, flush=True)
    inicio = time.monotonic()
    estado = None
    ultimo = -1
    def publico():
        dados = pag.request.get(painel + "/relatorio.json").json()
        return next((x for x in [dados.get("pedidoAtual"), *dados["pedidos"]] if x and x["medicao"] == marca), None)
    while time.monotonic() - inicio < 540:
        pag.wait_for_timeout(450)
        atual = publico()
        if atual and atual["fim"] and atual["tempos"]["primeiraPreviaMs"] is not None:
            break
        if atual and atual["fim"] and time.time()*1000 - atual["fim"] > 3000:
            break
        if int(time.monotonic() - inicio) // 30 != ultimo:
            ultimo = int(time.monotonic() - inicio) // 30
            print("Intervalo", ultimo*30, "s", atual and atual["tempos"], flush=True)
    estado = pag.request.get(base + "/api/studio/chat").json()
    if estado.get("turno"):
        pag.request.post(base + "/api/studio/chat/cancelar", data={"turnoId":estado["turno"]["id"]})
        raise RuntimeError("O ensaio não terminou no intervalo de medição.")
    dados = publico()
    assert dados and dados["modelo"].startswith("Claude Opus 5.5"), "Medição ou modelo inesperado"
    print(json.dumps({k:dados[k] for k in ("modelo","tempos","ferramentas","programarCena")},ensure_ascii=False),flush=True)
    print("Ações",[(x["nome"],x.get("ok")) for x in estado["mensagens"][-1].get("atividades",[]) if "nome" in x],flush=True)
    assert dados["tempos"]["primeiraPreviaMs"] is not None and estado["producao"]["fase"] == "previa"
    registro = pag.request.get(base + "/api/studio/chat/producao?" + urlencode({"conversaId":estado["conversaId"]})).json()
    plano = registro["entrada"]["plano"]
    assert len(plano["cenas"]) == 1 and plano["fps"] == 30 and plano["formato"] == "9:16"
    cena = plano["cenas"][0]
    assert cena["segundos"] == 5
    formas = cena["composicao"]["formas"]
    voltas = sum(f["chaves"][-1]["graus"]-f["chaves"][0]["graus"] == 360 for f in formas)
    print("Formas",len(formas),"voltas completas",voltas,flush=True)
    if caso != "curto":
        assert dados["programarCena"]["ultimoFormato"] == caso
        assert len(formas) == 15 and voltas == 1
    browser.close()
