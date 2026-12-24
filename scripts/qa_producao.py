"""Arte vetorial no quadro isolado e na edição, com o mesmo corte sintético."""
import os
import json
import re
from io import BytesIO
from math import ceil
from PIL import Image
from playwright.sync_api import expect


def medir_quadros(pag, video):
    """Tempo do componente e intervalo de apresentação no navegador local, sem IA ou gravação."""
    for nivel in ("base", "arte", "foco"):
        medidas = pag.evaluate("""async ([v,nivel])=>{
          if (nivel === "base") for (const c of v.montagem.cenas) {
            delete c.composicao;
            c.desenho = "circulo";
          }
          if (nivel !== "foco") v.montagem.cenas[1].efeito = "corte";
          const proximo = () => new Promise(resolve => requestAnimationFrame(resolve));
          window.composicao.preparar(v, [], {});
          const tempos = [], intervalos = [];
          await proximo();
          for (let i=-5; i<30; i++) {
            const inicio=performance.now();
            await window.composicao.mostrar(90 + (i < 0 ? i+5 : i));
            const pronto=performance.now();
            await proximo();
            if (i>=0) {
              intervalos.push(performance.now()-inicio);
              tempos.push(pronto-inicio);
            }
          }
          return [tempos, intervalos];
        }""", [video, nivel])
        def p95(valores):
            assert len(valores) == 30
            return sorted(valores)[ceil(.95 * len(valores)) - 1]
        print(f"Quadros · {video['montagem']['formato']} · {nivel} · 30 amostras · "
              f"p95 local {p95(medidas[0]):.2f} ms · até o próximo quadro {p95(medidas[1]):.2f} ms")


def testar_quadro_vinil(browser, janela, base, *, comparar_png):
    pag = janela(browser, 1080)
    refs = {}
    for formato, w, h in [("9:16",1080,1920),("4:5",1080,1350),("16:9",1920,1080)]:
        pag.set_viewport_size({"width":w,"height":h})
        pag.goto(base + "/quadro.html")
        v = pag.request.get(base + "/qa/vinil.json").json()
        v["montagem"]["formato"] = formato
        if not comparar_png and os.environ.get("ESTUDIO_QA_MEDIR") == "1":
            medir_quadros(pag, v)
        meta = pag.evaluate("v => window.composicao.preparar(v, [], {})", v)
        assert meta["quadros"] == 180
        svg = pag.locator("svg.st-arte-programada")
        def mostrar(frame):
            pag.evaluate("f => window.composicao.mostrar(f)", frame)
            expect(svg).to_have_count(1, timeout=3000)
            assert svg.locator("[href],script,style,image").count() == 0
        # Aqueça a rasterização do Chrome em cada tamanho antes da comparação.
        # Até um desenho parado pode trocar de antialiasing nos primeiros frames.
        def imagem():
            if comparar_png:
                return svg.screenshot()
            return svg.evaluate("e=>e.innerHTML")
        if comparar_png:
            for f in range(5):
                mostrar(f)
                imagem()
        mostrar(17)
        a = imagem()
        mostrar(38)
        assert a != imagem()
        mostrar(179)
        mostrar(17)
        assert a == imagem(), formato
        for frame in [0,17,89,90,179]:
            mostrar(frame)
            refs.setdefault(formato, {})[frame] = svg.evaluate("e=>e.outerHTML")
            if frame in [89,179]:
                box = svg.bounding_box()
                assert abs(box["width"]-box["height"]) < 1, box
                assert box["width"] <= .78*min(w,h)+1, box
                assert abs(box["y"] + box["height"]/2 - h*.4) < 2, box
                legenda = pag.locator(".st-cena-legenda")
                expect(legenda).to_have_text("Noite Orbital" if frame == 89 else "Hoje, 20h")
                b = legenda.bounding_box()
                assert b["y"] >= box["y"] + box["height"] - 1, (formato, b, box)
                assert b["x"] >= -1 and b["x"]+b["width"] <= w+1 and b["y"]+b["height"] <= h+1, b
    if comparar_png:
        pag.close()
        return
    pag.set_viewport_size({"width":1440, "height":900})
    entrada = pag.request.get(base+"/qa/entrada.json").json()
    for formato, quadros in refs.items():
        entrada["plano"]["formato"] = formato
        r = pag.request.post(base+"/api/studio/chat/montagens", data={"edicao":entrada,"aprovar":False})
        assert r.ok, r.text()[:200]
        pag.goto(base+"/#/ads/editor/"+r.json()["id"])
        expect(pag.get_by_test_id("st-live-player")).to_have_attribute("data-formato", formato)
        controle = pag.locator(".st-nle-deck input.st-range")
        svg = pag.get_by_test_id("st-live-player").locator("svg.st-arte-programada")
        expect(svg).to_be_visible()
        expect(pag.locator(".st-cena-ordem button").last).to_be_disabled()
        expect(pag.locator(".st-cena-config input[type=file]")).to_have_count(0)
        for frame, referencia in quadros.items():
            controle.fill(f"{ceil(frame*100/30)/100:g}")
            expect(svg).to_have_attribute("data-frame",str(frame))
            assert svg.evaluate("e=>e.outerHTML") == referencia, frame
    testar_escolha_de_motores(pag, base)
    pag.close()
    testar_mesa_3d(browser, janela, base)


def testar_escolha_de_motores(pag, base):
    # A fila e os executáveis são testados separadamente pelo ensaio de MP4.
    # Aqui interrompemos a gravação no POST para inspecionar a escolha da tela.
    api = base+"/api/studio/"
    motores = [dict(id="hyperframes", instalada="0.10.58", pronto=True),
               dict(id="raea", instalada="0.2.0", pronto=True)]
    pag.route(api+"motores/opcionais",lambda rota:rota.fulfill(json=dict(compativel=True,motores=motores)))
    pag.route(api+"gravacoes",lambda rota:rota.fulfill(status=202,json=dict(etapa="na_fila", trabalhoId="teste-motores"))
              if rota.request.method=="POST" else rota.continue_())
    pag.get_by_role("button",name="Gravar MP4",exact=True).click()
    modal = pag.locator("dialog.st-grv[open]")
    seletores = modal.locator(".st-grv-motor-cena select")
    expect(seletores).to_have_count(2)
    expect(modal.locator(".st-grv-motor-chip[data-pronto=true]")).to_have_count(2)
    expect(seletores.first).to_have_value("cinetic")
    seletores.first.select_option("hyperframes")
    modal.get_by_role("button",name="Voltar ao Cinetic",exact=True).click()
    expect(seletores.first).to_have_value("cinetic")
    for largura in (320,390,1280):
        pag.set_viewport_size({"width":largura,"height":840})
        assert modal.evaluate("e => e.scrollWidth<=e.clientWidth+1")
        assert modal.locator(".st-grv-motores").evaluate("e => e.scrollWidth<=e.clientWidth+1")
    seletores.first.select_option("hyperframes")
    seletores.last.select_option("raea")
    testar_quadro_real(pag, modal, api)
    with pag.expect_request(lambda req:req.method=="POST" and req.url==api+"gravacoes") as envio:
        modal.get_by_role("button",name="Gravar MP4",exact=True).click()
    corpo = envio.value.post_data_json
    assert corpo["motoresCena"] == [{"cena":1,"motor":"hyperframes"},{"cena":2,"motor":"raea"}]
    assert "motoresPorFicha" not in corpo


def testar_quadro_real(pag, modal, api):
    foto = BytesIO()
    Image.new("RGB",(108,192),"#ff7735").save(foto,"JPEG")
    pedidos, presas = [], []
    def responder(rota):
        pedidos.append(rota.request.post_data_json)
        if len(pedidos)==1:
            presas.append(rota)  # Fica sem resposta até a pessoa cancelar.
        else:
            rota.fulfill(content_type="image/jpeg",body=foto.getvalue())
    pag.route(api+"gravacoes/quadro",responder)
    real = modal.locator('details[data-quadro-real="2"]')
    real.locator("summary").click()
    pag.set_viewport_size({"width":320,"height":840})
    assert modal.evaluate("e => e.scrollWidth<=e.clientWidth+1")
    instante = real.get_by_role("slider")
    instante.fill("7")
    desenhar = real.get_by_role("button",name="Desenhar este quadro",exact=True)
    desenhar.click()
    expect(instante).to_be_disabled()
    real.get_by_role("button",name="Cancelar",exact=True).click()
    presas.pop().abort()
    # Pela rede, o 503 simulado entraria no registro de falhas desta página.
    pag.evaluate("""() => {
      const original = window.fetch;
      window.fetch = (url,opcoes) => {
        if (!String(url).endsWith("/gravacoes/quadro")) return original(url,opcoes);
        window.fetch = original;
        return Promise.resolve(new Response('{"erro":"O RAEA não conseguiu renderizar a cena."}',{status:503}));
      };
    }""")
    desenhar.click()
    expect(real.get_by_role("alert")).to_contain_text("não conseguiu renderizar")
    expect(real.locator("img")).to_have_count(0)
    desenhar.click()
    expect(real.locator("img")).to_be_visible()
    expect(real.get_by_role("alert")).to_have_count(0)
    assert modal.evaluate("e => e.scrollWidth<=e.clientWidth+1")
    pag.set_viewport_size({"width":1280,"height":840})
    assert len(pedidos)==2 and all(set(p)=={"id","revisaoEdicao","formato","quadro","motoresCena"} and
        p["motoresCena"]==[{"cena":1,"motor":"hyperframes"},{"cena":2,"motor":"raea"}] for p in pedidos), pedidos
    # O instante é contado na linha do tempo do vídeo, a partir do começo da cena.
    assert len({p["quadro"] for p in pedidos})==1 and pedidos[0]["quadro"]>7, pedidos


_PESQUISA = ["buscar_skills", "ler_skill", "ler_skill", "selecionar_skills"]


def conferir_referencias(pag, en, *, manual=False):
    bloco = pag.locator(".st-trilha-referencias")
    expect(bloco).to_be_visible()
    anotacoes = bloco.locator(".st-trilha-referencia")
    expect(anotacoes).to_have_count(1 if manual else 2)
    if manual:
        expect(bloco).to_contain_text("From your attachments" if en else "Dos seus anexos")
    else:
        expect(bloco).to_contain_text("Chosen by AI" if en else "Escolha da IA")
        expect(anotacoes.last).to_contain_text("Match the orbit" if en else "Manter a órbita")
    expect(anotacoes.first).to_contain_text("Bring the time" if en else "Revelar o horário")
    expect(anotacoes.first).to_contain_text("MIT")
    expect(bloco).not_to_contain_text("SKILL.md")
    return anotacoes.first.get_by_role("button")


def testar_revisores_extras(pag, base, botao, plano, posts, conversa):
    """A mesma arte continua aberta ao trocar de conta. Nenhum aceite de edição."""
    chat = base + "/api/studio/chat"
    endpoint = chat + "/revisao-visual/"
    visual = plano.locator(".st-rv")
    monitor = plano.locator(".st-monitor-chat")
    gatilho = pag.locator(".st-modelo-gatilho")
    seletor = pag.locator("#st-lista-modelos:popover-open")
    modelos = {
        "pi": ("Pi", "Astra", "openai-codex/gpt-6.3-astra"),
        "opencode": ("OpenCode", "Nemotron", "opencode/nemotron-3.5-super-vl-free"),
        "kiro": ("Kiro", "Kiro Texto", "kiro-texto"),
    }

    def producao():
        r = pag.request.get(chat + "/producao", params={"conversaId": conversa})
        assert r.ok, r.status
        return r.json()

    inicial = producao()
    assert inicial["fase"] == "previa" and not inicial.get("revisoesVisuais")

    def conferir(total):
        atual = producao()
        for campo in ("producaoId", "revisao", "fase", "entrada"):
            assert atual[campo] == inicial[campo], campo
        assert atual.get("revisoesVisuais", []) == ([{"cenaId": "c2", "total": total}] if total else [])
        assert posts.count(endpoint + "analisar") == total
        assert posts.count(chat) == 1 and not any(u.endswith(("/refinar", "/aceitar")) for u in posts)
        expect(monitor).to_be_visible()
        expect(botao(plano, "4:5")).to_have_attribute("aria-pressed", "true")

    def selecionar(ia):
        conta, nome, modelo = modelos[ia]
        gatilho.click()
        seletor.get_by_role("combobox").fill(modelo)
        opcao = seletor.locator(f'.st-opcao-modelo[title="{conta} · {nome}"]')
        expect(opcao.locator("small")).to_contain_text("Somente texto")
        expect(seletor.locator(".st-opcao-modelo[data-revisao-visual=true]")).to_have_count(0 if ia == "kiro" else 1)
        opcao.click()
        expect(opcao).to_have_attribute("aria-pressed", "true")
        expect(seletor.locator(".st-resposta-permissao")).to_have_count(0)
        expect(seletor.locator(".st-selo-visual")).to_have_count(0 if ia == "kiro" else 1)
        botao(seletor, "Concluir").click()
        expect(gatilho).to_contain_text(nome)
        expect(botao(pag, "Um pedido")).to_have_count(0)

    def resposta(acao):
        return pag.expect_response(lambda r: r.url == endpoint + acao and r.request.method == "POST",
                                   timeout=65000)

    def preparar(ia, tentativa):
        conta, nome, modelo = modelos[ia]
        expect(visual).to_have_attribute("data-elegivel", "true")
        expect(visual).to_have_attribute("data-etapa", "ocioso")
        expect(visual.locator(".st-rv-analisar")).to_have_count(0)
        visual.locator(".st-rv-seletor").select_option("c2")
        with resposta("preparar") as preparo:
            visual.locator(".st-rv-preparar").click()
        r = preparo.value
        assert r.ok, (ia, r.status)
        assert r.request.post_data_json == dict(conversaId=conversa, producaoId=inicial["producaoId"],
            revisao=inicial["revisao"], cenaId="c2", formato="4:5", selecao=dict(ia=ia, modelo=modelo, esforco=""))
        dados = r.json()
        assert dados["modelo"] == f"{conta} · {nome}" and dados["tentativa"] == tentativa
        expect(visual).to_have_attribute("data-etapa", "preparado")
        expect(visual.locator('[data-destino="conta"]')).to_have_text(conta)
        expect(visual.locator('[data-destino="modelo"]')).to_have_text(nome)
        expect(visual.locator(".st-rv-aviso")).to_contain_text("Cada envio exige sua confirmação")
        expect(visual.locator(".st-rv-meta")).to_contain_text(f"Tentativa {tentativa} de 2")
        expect(visual.locator(".st-rv-analisar")).to_be_enabled()
        fotos = visual.locator(".st-rv-quadro img")
        expect(fotos).to_have_count(4)
        for i in range(4):
            expect(fotos.nth(i)).to_have_js_property("naturalWidth", 576)
        conferir(tentativa - 1)
        return dados["chave"]

    def confirmar(ia, chave, tentativa):
        with resposta("analisar") as envio:
            visual.locator(".st-rv-analisar").click()
        r = envio.value
        assert r.ok, (ia, r.status)
        assert r.request.post_data_json == dict(conversaId=conversa, chave=chave, autorizar=True)
        parecer = modelos[ia][0] + " conferiu o vinil."
        assert r.json()["parecer"] == parecer and r.json()["alterou"] is False
        expect(visual).to_have_attribute("data-etapa", "analisado")
        expect(visual.locator(".st-rv-parecer")).to_have_text(parecer)
        expect(visual.locator(".st-rv-mantida")).to_contain_text("A prévia atual foi mantida.")
        expect(visual.locator(".st-rv-aceitar, .st-rv-refinar")).to_have_count(0)
        conferir(tentativa)
        with resposta("cancelar") as fechar:
            visual.locator(".st-rv-fechar").click()
        assert fechar.value.ok
        expect(visual).to_have_attribute("data-etapa", "ocioso")

    botao(plano, "Assistir").click()
    expect(monitor.locator(".st-arte-programada")).to_have_count(1)
    # Somente leitura é uma restrição da pessoa. Somente texto descreve as ações
    # de chat do conector e não impede a revisão de uma arte já criada.
    gatilho.click()
    botao(seletor, "Somente leitura").click()
    expect(visual).to_have_attribute("data-motivo", "leitura")
    expect(visual.locator(".st-rv-preparar")).to_have_count(0)
    botao(seletor, "Editar campanha").click()
    botao(seletor, "Concluir").click()
    selecionar("pi")
    antiga = preparar("pi", 1)
    with resposta("cancelar") as cancelamento:
        selecionar("opencode")
    r = cancelamento.value
    assert r.ok and r.request.post_data_json == dict(conversaId=conversa, chave=antiga)
    expect(visual.locator(".st-rv-status")).to_contain_text("quadros preparados foram descartados")
    expect(visual.locator(".st-rv-quadro, .st-rv-analisar")).to_have_count(0)
    conferir(0)
    nova = preparar("opencode", 1)
    assert nova != antiga
    confirmar("opencode", nova, 1)
    selecionar("kiro")
    expect(visual).to_have_attribute("data-motivo", "sem_suporte")
    expect(visual.locator(".st-rv-selo")).to_have_text("Só conferência estrutural")
    expect(visual.locator(".st-rv-nota")).to_contain_text("nenhuma imagem é enviada")
    expect(visual.locator("button")).to_have_count(0)
    conferir(1)
    selecionar("pi")
    ultima = preparar("pi", 2)
    assert ultima not in (antiga, nova)
    confirmar("pi", ultima, 2)
    conferir(2)
    assert posts.count(endpoint + "preparar") == 3
    print("Prévia 4:5 preservada, troca de destino, revisão OpenCode e Pi e conferência estrutural Kiro OK")


def testar_producao(browser, janela, base, botao, auditar, captura, *, perfil="producao"):
    integrado = perfil == "integrado"
    testar_visao = integrado and os.environ.get("ESTUDIO_QA_VISAO") == "1"
    extras = integrado and os.environ.get("ESTUDIO_QA_VISAO") == "extras"
    motion = perfil in ("integrado", "sem-skills")
    skills = perfil in ("integrado", "sem-motion")
    larguras = [(390, False), (1280, True)] + ([(320, False)] if integrado else [])
    if extras:
        larguras = [(1280, False)]
    for largura, en in larguras:
        pag = janela(browser, largura, primeira=en)
        if en:
            pag.add_init_script("""{
                localStorage.setItem('frameanything.locale','en');
                localStorage.setItem('frameanything.tour.v1','done');
            }""")
        if en or largura == 320:
            assert pag.request.post(base + "/api/studio/chat/nova", data={}).ok
        posts, eventos = [], []
        pag.on("request", lambda req: posts.append(req.url) if req.method == "POST" else
               eventos.append(req.url) if "/chat/eventos" in req.url else None)
        if extras:
            escolha = json.dumps(dict(ia="codex", modelo="gpt-6.3-astra", esforco="medium"))
            pag.add_init_script(f'localStorage.setItem("estudio.chat.modelo", JSON.stringify({escolha}))')
        if testar_visao:
            ia, modelo, nome = {1280: ("codex", "gpt-6.3-astra", "GPT-6.3 Astra"),
                                390: ("gemini", "gemini-4-neon", "Gemini Neon"),
                                320: ("claude", "opus", "Opus 5.5")}[largura]
            escolha = json.dumps(dict(ia=ia, modelo=modelo, esforco="medium"))
            pag.add_init_script(f'localStorage.setItem("estudio.chat.modelo", JSON.stringify({escolha}))')
        pag.goto(base + "/#/")
        controle = botao(pag, "One prompt" if en else "Um pedido")
        if perfil == "sem-direcao":
            expect(pag.get_by_label("Message the assistant" if en else "Mensagem para a IA", exact=True)).to_be_visible()
            expect(controle).to_have_count(0)
            campo = pag.get_by_label("Message the assistant" if en else "Mensagem para a IA", exact=True)
            campo.fill("Orbital night in 6 seconds" if en else "Noite Orbital em 6 segundos")
            expect(botao(pag, "Send" if en else "Enviar")).to_be_enabled()
            campo.press("Enter")
            expect(pag.locator(".st-conv-msg").last).to_contain_text("Standard preview ready." if en else "Prévia comum pronta.")
            estado = pag.request.get(base + "/api/studio/chat").json()
            assert estado["producao"] is None and not estado["recursosProducao"]["direcao"]
            assert [a["nome"] for a in estado["mensagens"][-1]["atividades"] if a["ok"]] == ["ver_estado", *_PESQUISA, "criar_montagem"]
            conferir_referencias(pag, en)
            expect(pag.locator(".st-producao")).to_have_count(0)
            assert len(eventos) == 1 and sum(u.endswith("/studio/chat") for u in posts) == 1
            assert not any("/gravacoes" in u for u in posts)
            auditar(pag)
            pag.close()
            print("Criação comum sem o modo Um pedido OK", largura)
            continue
        expect(controle).to_have_attribute("aria-pressed", "false")
        captura(pag, perfil + "-start-" + str(largura))
        controle.click()
        expect(controle).to_have_attribute("aria-pressed", "true")
        campo = pag.get_by_label("Message the assistant" if en else "Mensagem para a IA", exact=True)
        campo.fill("Orbital night in 6 seconds" if en else "Noite Orbital em 6 segundos")
        expect(botao(pag, "Send" if en else "Enviar")).to_be_enabled()
        with pag.expect_response(lambda r: r.url.endswith("/studio/chat/diagnostico")
                                 and r.request.method == "POST") as pintou:
            campo.press("Enter")
        resposta_quadro = pintou.value
        info = resposta_quadro.request.post_data_json
        assert info["evento"] == "previa_visivel" and info["medicao"].startswith("m-")
        assert resposta_quadro.ok and resposta_quadro.json()["registrada"] is True
        assert set(info) == {"evento", "conversaId", "medicao", "revisao", "em"}
        plano = pag.get_by_role("region", name="Production plan" if en else "Plano de produção", exact=True)
        legenda = "Tonight, 8 PM" if en else "Hoje, 20h"
        salvar = botao(plano, "Save a copy" if en else "Salvar uma cópia")
        expect(plano).to_contain_text(legenda)
        expect(salvar).to_be_enabled()
        assert len(eventos) == 1, eventos
        assert sum(u.endswith("/studio/chat") for u in posts) == 1, posts
        assert not any("/gravacoes" in u for u in posts)
        auditar(pag)
        if perfil != "producao":
            cabecas = plano.locator(".st-prod-cenas li")
            expect(cabecas).to_have_count(2)
            expect(pag.locator(".st-trilha-tecnica")).to_have_count(1 if skills else 0)
            expect(cabecas.locator(".st-arte-programada")).to_have_count(2 if motion else 0)
            if motion:
                # A capa deve mostrar o meio da rotação. No primeiro quadro a arte pode estar invisível.
                expect(cabecas.locator(".st-arte-programada g[transform*='rotate(180)'] polygon")).to_have_count(2)
                for i in range(2):
                    expect(cabecas.nth(i)).to_contain_text("Custom motion" if en else "Animação própria")
            else:
                expect(plano).to_contain_text("Built-in drawing" if en else "Desenho de catálogo")
                expect(plano).to_contain_text("Custom motion is off. This draft uses built-in drawings." if en else "A animação própria está desligada. Este rascunho usa desenhos do catálogo.")
            resposta = pag.request.get(base + "/api/studio/chat").json()["mensagens"][-1]
            esperado = ["ver_estado", *_PESQUISA]
            ficha = conferir_referencias(pag, en)
            if integrado:
                # Uma técnica da IA pode ser reutilizada, mas não ocupa o lugar de um anexo da pessoa.
                expect(pag.locator(".st-skills-anexadas")).to_have_count(0)
                consultas = pag.get_by_role("button", name="2 skill lookups" if en else "2 consultas a skills", exact=True)
                consultas.click()
                expect(pag.get_by_role("log")).to_contain_text("cinetic-studio · SKILL.md")
                consultas.click()
                ficha.focus()
                captura(pag, f"ai-references-{largura}")
                ficha.press("Enter")
                expect(pag.locator(".st-skill-ficha")).to_contain_text("cinetic-studio")
                botao(pag, "Close library" if en else "Fechar biblioteca").click()
                expect(ficha).to_be_focused()
                # Desligar e religar sem enviar não cria rascunho fantasma.
                pag.locator(".st-biblioteca-atalho").click()
                escolha = pag.get_by_role("switch", name="Let AI choose skills" if en else "Deixar a IA escolher skills", exact=True)
                expect(escolha).to_have_attribute("aria-checked", "true")
                escolha.press("Space")
                expect(escolha).to_have_attribute("aria-checked", "false")
                escolha.press("Space")
                expect(escolha).to_have_attribute("aria-checked", "true")
                botao(pag, "Close library" if en else "Fechar biblioteca").click()
                expect(pag.locator("#st-conversa")).to_have_attribute("data-unsaved", "false")
            esperado.append("planejar_producao")
            if motion:
                esperado += ["programar_cena", "programar_cena"]
            if skills:
                esperado.append("aplicar_skill")
            if motion or skills:
                esperado += ["ajustar_montagem", "revisar_ritmo"]
            assert [a["nome"] for a in resposta["atividades"] if a["ok"]] == esperado
            captura(pag, perfil + "-draft-" + str(largura))
        else:
            captura(pag, "one-prompt-draft-" + str(largura))
        botao(plano, "4:5").click()
        expect(botao(plano, "4:5")).to_have_attribute("aria-pressed", "true")
        if extras:
            assert resposta["ia"] == "codex" and resposta["modelo"] == "gpt-6.3-astra"
            testar_revisores_extras(pag, base, botao, plano, posts, info["conversaId"])
            pag.close()
            return
        if integrado and not testar_visao:
            expect(plano.locator(".st-rv")).to_have_attribute("data-elegivel", "false")
            expect(plano.locator(".st-rv-selo")).to_have_text("Structural check only" if en else "Só conferência estrutural")
            expect(plano.locator(".st-rv-preparar")).to_have_count(0)
        if testar_visao:
            visual = plano.locator(".st-rv")
            expect(visual).to_have_attribute("data-elegivel", "true")
            visual.locator(".st-rv-seletor").select_option("c2")
            visual.locator(".st-rv-preparar").click()
            expect(visual).to_have_attribute("data-etapa", "preparado", timeout=50000)
            expect(visual.locator('[data-destino="modelo"]')).to_contain_text(nome)
            expect(visual.locator('[data-destino="conta"]')).not_to_be_empty()
            def confirmar_destino_visivel():
                # Conferir antes do clique. O Playwright rolaria o botão automaticamente.
                pag.wait_for_function("""() => {
                    const botao = document.querySelector('.st-rv-analisar');
                    const destino = document.querySelector('.st-rv-destino');
                    return [botao, destino].every(el => {
                        if (!el) return false;
                        const r = el.getBoundingClientRect(), x = (r.left + r.right) / 2;
                        return [r.top + 3, r.bottom - 3].every(y => el.contains(document.elementFromPoint(x, y)));
                    });
                }""", timeout=5000)
            confirmar_destino_visivel()
            captura(pag, "revisor-" + ia + "-" + str(largura))
            fotos = visual.locator(".st-rv-quadro img")
            expect(fotos).to_have_count(4)
            expect(fotos.first).to_have_js_property("naturalWidth", 576)
            legendas = visual.locator(".st-rv-quadro figcaption span:first-child").all_text_contents()
            amostras = [int(re.search(r"\d+", legenda).group()) for legenda in legendas]
            assert len(amostras) == 4 and amostras[0] == 89, amostras
            lista = ", ".join(f"#{n}" for n in amostras)
            chamada = (f"Frames reviewed · {lista}. To check motion, play the preview." if en else
                       f"Quadros analisados · {lista}. Para conferir a fluidez, reproduza a prévia.")
            dica = visual.get_by_text(chamada, exact=True)
            expect(dica).to_have_count(0)
            assert not any("/revisao-visual/analisar" in u for u in posts)
            # Reconsultar o mesmo catálogo não deve cancelar a sessão já preparada.
            antes = fotos.first.get_attribute("src")
            with pag.expect_response(lambda r: f"/ias/{ia}/modelos" in r.url) as releitura:
                pag.evaluate("window.dispatchEvent(new Event('estudio-contas'))")
            assert releitura.value.ok
            expect(visual.locator(".st-rv-analisar")).to_be_enabled()
            expect(visual).to_have_attribute("data-etapa", "preparado")
            assert fotos.first.get_attribute("src") == antes
            assert not any("/revisao-visual/cancelar" in u for u in posts)
            visual.locator(".st-rv-analisar").click()
            expect(visual).to_have_attribute("data-etapa", "analisado", timeout=50000)
            expect(visual.locator(".st-rv-lado img")).to_have_count(2)
            expect(visual.locator(".st-rv-instante[aria-pressed=true]")).not_to_have_text("#89")
            expect(visual.locator(".st-rv-parecer")).to_have_text("QA 4:5")
            expect(dica).to_be_visible()
            assert dica.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), largura
            auditar(pag)
            captura(pag, "visual-comparar-" + str(largura))
            visual.locator(".st-rv-refinar").click()
            expect(visual).to_have_attribute("data-etapa", "conferir")
            confirmar_destino_visivel()
            assert not any("/revisao-visual/refinar" in u for u in posts)
            visual.locator(".st-rv-analisar").click()
            expect(visual).to_have_attribute("data-etapa", "analisado", timeout=50000)
            expect(visual.locator(".st-rv-refinar")).to_have_count(0)
            expect(visual.locator(".st-rv-parecer")).to_have_count(2)
            expect(dica).to_have_count(1)
            expect(dica).to_be_visible()
            aplicado = plano.locator(".st-rv-aplicado")
            expect(aplicado).to_have_count(0)
            if largura == 390:
                visual.locator(".st-rv-manter").click()
            else:
                visual.locator(".st-rv-aceitar").click()
                desfazer = botao(plano, "Discard changes" if en else "Descartar alterações")
                expect(desfazer).to_be_visible()
                # A mudança de revisão remonta o cartão. O aceite precisa sobreviver a esse evento.
                expect(aplicado).to_have_text("Visual proposal applied to the preview." if en else "Proposta visual aplicada à prévia.")
                desfazer.click()
                expect(botao(plano, "Discard draft" if en else "Descartar rascunho")).to_be_visible()
            expect(aplicado).to_have_count(0)
            expect(visual).to_have_attribute("data-etapa", "ocioso")
        botao(plano, "Play" if en else "Assistir").click()
        expect(plano.locator(".st-monitor-chat")).to_be_visible()
        tempo = plano.get_by_label("Chat preview time" if en else "Tempo da prévia no chat")
        expect(tempo).to_have_attribute("max", "6")
        tempo.fill("3.7")
        expect(plano.locator(".st-cena-legenda")).to_contain_text(legenda)
        expect(plano.locator(".st-tela-chat")).to_be_in_viewport(ratio=.99)
        if motion:
            expect(plano.locator(".st-monitor-chat .st-arte-programada")).to_have_count(1)
        captura(pag, ("one-prompt" if perfil == "producao" else perfil) + "-video-" + str(largura))
        pag.reload()
        expect(plano).to_contain_text(legenda)
        assert len(eventos) == 2, eventos
        if perfil != "producao":
            conferir_referencias(pag, en)
        assert sum(u.endswith("/studio/chat") for u in posts) == 1
        if integrado:
            # O ajuste já salvo deve sobreviver à interrupção, à recarga e ao cancelamento do descarte.
            if controle.get_attribute("aria-pressed") == "false":
                controle.click()
            campo.fill("QA interromper depois do ajuste")
            campo.press("Enter")
            pausa = "Paused at the last saved step" if en else "Pausa no último passo salvo"
            expect(plano).to_contain_text(pausa)
            expect(plano).to_contain_text("QA 21h")
            pag.reload()
            expect(plano).to_contain_text(pausa)
            expect(plano).to_contain_text("QA 21h")
            antes = len(posts)
            estado = pag.request.get(base + "/api/studio/chat").json()["producao"]
            assert estado["anterior"] and estado["fase"] == "interrompida"
            # Com duas versões, salvar pela comparação deve preservar o ponto mais
            # recente, sem pedir outra resposta nem alterar o rascunho original.
            botao(plano, "Compare proposal" if en else "Comparar proposta").click()
            mesa = pag.locator(".st-mesa-chat")
            copia = botao(mesa, "Save separate edit" if en else "Salvar edição separada")
            expect(copia).to_be_enabled()
            with pag.expect_response(lambda r: r.url.endswith("/chat/montagens") and r.request.method == "POST") as salvo:
                copia.click()
            assert salvo.value.ok, salvo.value.status
            assert salvo.value.request.post_data_json["producao"] == {
                k: estado[k] for k in ("producaoId", "revisao")
            }
            item = salvo.value.json()
            assert item["id"] != "novo" and item["plano"]["cenas"][1]["texto"] == "QA 21h"
            assert all(c.get("composicao") for c in item["plano"]["cenas"])
            pag.reload()
            expect(plano).to_contain_text(pausa)
            expect(plano).to_contain_text("QA 21h")
            campo.fill("Apenas escrito")
            expect(botao(plano, "Resume and send message" if en else "Retomar e enviar mensagem")).to_be_visible()
            campo.fill("")
            expect(botao(plano, "Resume draft" if en else "Retomar rascunho")).to_be_visible()
            excluir = "Discard changes" if en else "Descartar alterações"
            cancelar = botao(plano, "Cancel" if en else "Cancelar")
            botao(plano, excluir).click()
            expect(cancelar).to_be_focused()
            confirmacao = plano.locator(".st-prod-fim")
            expect(confirmacao).to_contain_text("can’t be undone" if en else "não pode ser desfeita")
            captura(pag, "ajuste-interrompido-" + str(largura))
            cancelar.click()
            expect(botao(plano, excluir)).to_be_focused()
            expect(plano).to_contain_text("QA 21h")
            assert pag.request.get(base + "/api/studio/chat").json()["producao"] == estado
            assert not any(u.endswith(("/studio/chat", "/producao/descartar")) for u in posts[antes:])
            botao(plano, excluir).click()
            botao(confirmacao, excluir).click()
            expect(plano).to_contain_text(legenda)
            expect(plano).not_to_contain_text("QA 21h")
            expect(salvar).to_be_enabled()
            assert sum(u.endswith("/producao/descartar") for u in posts[antes:]) == 1
            assert not any(u.endswith("/studio/chat") for u in posts[antes:])
            auditar(pag)
            print("Interrupção após ajuste, confirmação de descarte e retorno à prévia OK", largura)
        if en:
            if controle.get_attribute("aria-pressed") == "false":
                controle.click()
            campo.fill("Change only the time to 9 PM")
            campo.press("Enter")
            expect(plano).to_contain_text("Tonight, 9 PM")
            botao(plano, "Compare proposal").click()
            mesa = pag.locator(".st-mesa-chat")
            expect(mesa.get_by_label("Compare before and after")).to_be_visible()
            expect(mesa.get_by_label("Chat preview time")).to_have_value("4.5")
            expect(mesa.locator(".st-cena-legenda").first).to_contain_text("Tonight, 9 PM")
            expect(salvar).to_be_disabled()
            captura(pag, ("one-prompt" if perfil == "producao" else perfil) + "-compare")
            mesa.get_by_label("Edit name").fill("Edited by hand")
            expect(botao(mesa, "Save separate edit")).to_be_enabled()
            expect(salvar).to_be_disabled()
            botao(mesa, "Back to proposal").click()
            botao(pag.get_by_role("dialog"), "Discard draft").click()
            expect(mesa).to_have_count(0)
            expect(salvar).to_be_enabled()
            botao(plano, "Discard changes").click()
            expect(plano).to_contain_text(legenda)
            expect(plano).not_to_contain_text("Tonight, 9 PM")
        if not en:
            botao(plano, "Descartar rascunho").click()
            expect(botao(plano, "Encerrar rascunho")).to_be_visible()
            expect(botao(plano, "Cancelar")).to_be_focused()
            botao(plano, "Cancelar").click()
            expect(botao(plano, "Descartar rascunho")).to_be_focused()
        if en:
            # Também prova a transição explícita ligado → salvo sem nova intenção.
            if controle.get_attribute("aria-pressed") == "true":
                controle.click()
            controle.click()
        salvar.click()
        expect(controle).to_have_attribute("aria-pressed", "false")
        botao(plano, "Prepare MP4" if en else "Preparar MP4").click()
        for formato in ("9:16", "4:5"):
            expect(pag.locator(".st-grv-formatos").get_by_role("button", name=formato)).to_have_attribute("aria-pressed", "true")
        assert sum(u.endswith("/producao/salvar") for u in posts) == 1
        assert not any("/gravacoes" in u for u in posts), posts
        auditar(pag)
        if integrado and largura != 320:
            # A última edição confirmada deve sobreviver sem nova cota nem uma retomada por IA.
            assert pag.request.post(base + "/api/studio/chat/nova", data={}).ok
            pag.goto(base + "/#/")
            pag.reload()
            expect(controle).to_have_attribute("aria-pressed", "false")
            controle.click()
            campo.fill("Interromper o vinil após a arte")
            campo.press("Enter")
            pausa = "Paused at the last saved step" if en else "Pausa no último passo salvo"
            expect(plano).to_contain_text(pausa)
            pag.reload()
            expect(plano).to_contain_text(pausa)
            expect(salvar).to_have_count(0)
            expect(botao(plano, "Resume draft" if en else "Retomar rascunho")).to_be_visible()
            estado = pag.request.get(base + "/api/studio/chat").json()
            antes = len(posts)
            botao(plano, "Edit in chat" if en else "Editar no chat").click()
            mesa = pag.locator(".st-mesa-chat")
            copia = botao(mesa, "Save separate edit" if en else "Salvar edição separada")
            expect(copia).to_be_enabled()
            expect(mesa.locator(".st-monitor-chat .st-arte-programada")).to_have_count(1)
            with pag.expect_response(lambda r: r.url.endswith("/chat/montagens") and r.request.method == "POST") as envio:
                copia.click()
            assert envio.value.ok, envio.value.status
            corpo = envio.value.request.post_data_json
            assert corpo.get("conversaId") == estado["conversaId"]
            assert corpo.get("producao") == {k: estado["producao"][k] for k in ("producaoId", "revisao")}
            item = envio.value.json()
            assert item["id"] != "novo" and all(c.get("composicao") for c in item["plano"]["cenas"])
            assert not any(u.endswith("/studio/chat") or "/gravacoes" in u for u in posts[antes:])
            assert pag.request.get(base + "/api/studio/chat").json()["producao"]["fase"] == "interrompida"
            auditar(pag)
            print("Cópia do ponto interrompido sem outro turno ou gravação OK", largura)
        pag.close()
        print("Produção no chat, prévia, recarga, salvamento e formatos OK", largura)


def testar_anexos(browser, janela, base, botao, auditar, captura):
    for largura in (390, 320, 1280):
        for en in (False, True):
            chamadas, log = [], []
            pag = janela(browser, largura, log, primeira=en)
            if en:
                pag.add_init_script("""{
                    localStorage.setItem('frameanything.locale', 'en');
                    localStorage.setItem('frameanything.tour.v1', 'done');
                }""")
            assert pag.request.post(base+"/api/studio/chat/nova", data={}).ok
            pag.on("request", lambda r: chamadas.append(r.post_data_json)
                   if r.method == "POST" and r.url.endswith("/studio/chat") else None)
            pag.goto(base+"/#/")
            campo = pag.get_by_label("Message the assistant" if en else "Mensagem para a IA", exact=True)
            frase = "My prompt" if en else "Meu pedido"
            campo.fill(frase)
            incluir = botao(pag, "Attach to chat" if en else "Anexar à conversa")
            fechar = botao(pag, "Close library" if en else "Fechar biblioteca")
            remover = botao(pag, ("Remove " if en else "Remover ")+"cinetic-studio")

            def abrir_ficha(nome):
                pag.locator(".st-biblioteca-atalho").click()
                pag.get_by_label("Search skills" if en else "Buscar skills", exact=True).fill(nome)
                itens = pag.locator(".st-skill-itens")
                if nome.startswith("cinetic"):
                    itens.locator('[data-kit="'+nome+'"]').click()
                else:
                    itens.get_by_role("button").filter(has_text=nome).first.click()
                expect(incluir).to_be_visible()

            automaticas = pag.get_by_role("switch",name="Let AI choose skills" if en else "Deixar a IA escolher skills",exact=True)
            restaurar = botao(pag, "Restore automatic skill selection" if en else "Reativar a escolha de skills pela IA")
            pag.locator(".st-biblioteca-atalho").click()
            expect(automaticas).to_have_attribute("aria-checked", "true")
            itens = pag.locator(".st-skill-itens")
            expect(itens).to_contain_text("Direction and scripts" if en else "Direção e roteiro")
            expect(itens).to_contain_text("Remotion and React" if en else "Remotion e React")
            if en:
                expect(itens).not_to_contain_text("Ferramentas e produção")
            captura(pag, f"library-choice-{largura}-" + ("en" if en else "pt"))
            automaticas.press("Space")
            expect(automaticas).to_have_attribute("aria-checked", "false")
            fechar.click()
            expect(restaurar).to_be_visible()
            restaurar.click()
            expect(restaurar).to_have_count(0)
            abrir_ficha("cinetic-studio")
            expect(pag.get_by_role("dialog").last).to_contain_text("Native effects" if en else "Efeitos nativos")
            captura(pag, "attach-library-"+str(largura)+("-en" if en else "-pt"))
            incluir.click()
            expect(campo).to_have_value(frase)
            # Ao anexar, o programa devolve o foco à caixa no quadro seguinte; antes disso o Enter cairia nela.
            expect(campo).to_be_focused()
            remover.press("Enter")
            expect(remover).to_have_count(0)
            expect(restaurar).to_be_visible()
            expect(campo).to_be_focused()
            for nome in ("cinetic-studio", "cinetic", "Exemplo de vídeo"):
                abrir_ficha(nome)
                incluir.click()
            expect(campo).to_have_value(frase)
            abrir_ficha("Quarta técnica")
            expect(incluir).to_be_disabled()
            fechar.click()
            captura(pag, "attachments-"+str(largura)+("-en" if en else "-pt"))
            auditar(pag)
            if largura == 1280:
                # Mesmo sem texto, o rascunho com as fichas pertence a esta conversa.
                campo.fill("")
                barra = pag.get_by_role("complementary", name="Chat history" if en else "Histórico de conversas")
                anteriores = barra.locator(".st-hist-abrir").count()
                botao(pag, "New chat" if en else "Nova conversa").click()
                expect(remover).to_have_count(0)
                expect(campo).to_have_value("")
                expect(barra.locator(".st-hist-abrir")).to_have_count(anteriores + 1)
                barra.locator(".st-hist-abrir").first.click()
                expect(remover).to_be_visible()
                expect(campo).to_have_value("")
                campo.fill(frase)
            if largura == 390:
                # Resposta 409 simulada. O envio seguinte deve conter os mesmos ids e o mesmo texto.
                url = "**/api/studio/chat"
                def recusar(route):
                    if route.request.method == "POST":
                        route.fulfill(status=409,json={"erro":"QA409"})
                    else:
                        route.continue_()
                pag.route(url, recusar)
                campo.press("Enter")
                expect(pag.locator(".st-conv-erro").last).to_be_visible()
                expect(campo).to_have_value(frase)
                expect(remover).to_be_visible()
                pag.unroute(url, recusar)
            campo.press("Enter")
            expect(pag.locator(".st-conv-msg .st-skills-enviadas button")).to_have_count(3)
            expect(pag.locator(".st-conv-msg .st-trilha-tecnica")).to_have_count(2)
            ficha = conferir_referencias(pag, en, manual=True)
            ficha.focus()
            captura(pag, f"manual-reference-{largura}-" + ("en" if en else "pt"))
            auditar(pag)
            aplicadas = pag.locator(".st-trilha-tecnica")
            expect(aplicadas.first).to_contain_text("MIT")
            expect(aplicadas.last).to_contain_text("c2")
            expect(pag.get_by_role("log")).to_contain_text("Effect applied" if en else "Efeito aplicado")
            expect(pag.get_by_role("log")).to_contain_text("Already applied" if en else "Já aplicado")
            expect(pag.locator(".st-skills-enviadas button").last).to_have_attribute(
                "title", re.compile("Original$" if en else "Própria$"))
            if largura == 390:
                captura(pag, "activity-skills-" + ("en" if en else "pt"))
                aplicadas.first.locator("button").click()
                expect(incluir).to_be_visible()
                fechar.click()
            expect(campo).to_have_value("")
            expect(remover).to_have_count(0)
            if largura == 1280:
                # Provedor local sem acesso a ferramentas. Um trecho de texto permanece opcional.
                pag.locator(".st-modelo-gatilho").click()
                busca = pag.get_by_role("combobox", name="Search models" if en else "Pesquisar modelos", exact=True)
                busca.fill("Texto QA")
                expect(pag.locator(".st-opcao-modelo")).to_have_count(1)
                busca.press("Enter")
                botao(pag, "Done" if en else "Concluir").click()
                expect(pag.locator(".st-modelo-gatilho")).to_contain_text("Texto QA")
                expect(botao(pag, "One prompt" if en else "Um pedido")).to_have_count(0)
                abrir_ficha("Exemplo de vídeo")
                expect(pag.locator(".st-skill-anexar")).to_contain_text("Text-only provider" if en else "Provedor de texto")
                expect(incluir).to_be_disabled()
                botao(pag, "Insert excerpt" if en else "Inserir trecho").click()
                expect(campo).to_have_value(re.compile("Cortes curtos"))
                assert ("Considere só" not in campo.input_value()) == en
            assert len(chamadas) == (2 if largura == 390 else 1)
            assert all(c["texto"] == frase and c["skills"] == ["cinetic-studio", "cinetic", "amostra"] for c in chamadas)
            if largura == 320 and not en:
                # Uma recusa real do servidor não deve deixar um recibo de sucesso.
                abrir_ficha("cinetic-studio")
                incluir.click()
                campo.fill("Conferir efeito recusado")
                campo.press("Enter")
                expect(pag.get_by_role("log")).to_contain_text("Efeito não aplicado")
                expect(aplicadas).to_have_count(2)
                expect(pag.get_by_role("log")).to_contain_text("Referências não escolhidas")
                expect(pag.locator(".st-trilha-referencia")).to_have_count(1)
                expect(botao(pag,"Parar resposta")).not_to_be_visible()
                abrir_ficha("cinetic-studio")
                incluir.click()
                campo.fill("pergunte qual o enquadramento")
                campo.press("Enter")
                botao(pag,"No grupo").click()
                botao(pag,"Enviar resposta").click()
                expect(pag.locator(".st-conv-msg")).to_have_count(8)
                assert chamadas[-1]["respostaA"] and "skills" not in chamadas[-1]
                assert chamadas[-2]["skills"] == ["cinetic-studio"]
            if largura == 320 and en:
                # Omitir mantém o vínculo. Remover o último item envia a lista vazia.
                abrir_ficha("cinetic-studio")
                incluir.click()
                botao(pag,"One prompt").click()
                campo.fill("Orbital night in 6 seconds")
                campo.press("Enter")
                plano = pag.get_by_role("region", name="Production plan", exact=True)
                expect(plano).to_contain_text("Tonight, 8 PM")
                expect(remover).to_be_visible()
                campo.fill("Change only the time to 9 PM")
                campo.press("Enter")
                expect(plano).to_contain_text("Tonight, 9 PM")
                assert chamadas[-1]["retomar"] and "skills" not in chamadas[-1]
                remover.click()
                campo.fill("Keep this version")
                campo.press("Enter")
                expect(pag.locator(".st-conv-msg")).to_have_count(8)
                assert chamadas[-1]["retomar"] and chamadas[-1]["skills"] == []
                expect(remover).to_have_count(0)
                pag.reload()
                expect(plano).to_contain_text("Tonight, 9 PM")
                expect(remover).to_have_count(0)
                expect(restaurar).to_be_visible()
                restaurar.click()
                expect(restaurar).to_have_count(0)
                campo.fill("Check the pace")
                campo.press("Enter")
                expect(pag.locator(".st-conv-msg")).to_have_count(10)
                assert chamadas[-1]["retomar"] and chamadas[-1]["restaurarReferencias"] and "skills" not in chamadas[-1]
                expect(restaurar).to_have_count(0)
                pag.reload()
                expect(plano).to_contain_text("Tonight, 9 PM")
                expect(restaurar).to_have_count(0)
            assert not [m for m in log if not (isinstance(m,list) and m[0]==409 or "409" in str(m))], log
            pag.close()
            print("Anexos, teclado e preservação do texto OK", largura, "en" if en else "pt-BR")

def testar_mesa_3d(browser, janela, base):
    pag = janela(browser, 1440)
    api = base+"/api/studio/"
    entrada = pag.request.get(base+"/qa/prisma.json").json()
    r = pag.request.post(api+"chat/montagens", data={"edicao":entrada, "aprovar":False})
    assert r.ok, r.text()[:200]
    codigo = r.json()["id"]
    pag.goto(base+"/#/ads/editor/"+codigo)
    canvas = pag.get_by_test_id("st-live-player").locator("canvas[data-arte-3d]")
    expect(canvas).to_be_visible()
    controle = pag.locator(".st-nle-deck input.st-range")
    # Lemos a pintura da prévia local, sem enviá-la a um provedor.
    def amostra(tempo):
        controle.fill(str(tempo))
        return canvas.evaluate("""async e=>{
            await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)));
            const aux = document.createElement("canvas");
            aux.width=e.width; aux.height=e.height;
            const ctx=aux.getContext("2d",{willReadFrequently:true});
            ctx.drawImage(e,0,0);
            const {data}=ctx.getImageData(0,0,e.width,e.height);
            let acesos=0, soma=0;
            for(let i=0;i<data.length;i+=16) {
              if(data[i]>100) acesos++;
              soma=(soma+data[i]*(i+1))%100000007;
            }
            return [acesos,soma];
        }""")
    a = amostra(.2)
    b = amostra(1.4)
    assert min(a[0],b[0])>60 and a!=b and amostra(.2)==a, (a,b)
    motores = [dict(id="hyperframes", instalada="0.10.58", pronto=True),
               dict(id="raea", instalada="0.2.0", pronto=True)]
    pag.route(api+"motores/opcionais", lambda rota:rota.fulfill(json=dict(compativel=True,motores=motores)))
    pag.route(api+"gravacoes",lambda rota:rota.fulfill(status=202,json=dict(etapa="na_fila", trabalhoId="teste-motores"))
              if rota.request.method=="POST" else rota.continue_())
    pag.get_by_role("button",name="Gravar MP4",exact=True).click()
    modal = pag.locator("dialog.st-grv[open]")
    expect(modal.locator('.st-grv-motor-travado[data-motor="raea"]')).to_be_visible()
    expect(modal).to_contain_text("Mostrar os três eixos da peça.")
    seletor=modal.locator(".st-grv-motor-cena select")
    expect(seletor).to_have_count(1)
    expect(seletor).to_have_value("hyperframes")
    for largura in (320,390,1280):
        pag.set_viewport_size({"width":largura,"height":840})
        assert modal.locator(".st-grv-motores").evaluate("e => e.scrollWidth<=e.clientWidth+1")
    seletor.select_option("cinetic")
    modal.locator('button[data-acao="voltar-ia"]').first.click()
    expect(seletor).to_have_value("hyperframes")
    seletor.select_option("cinetic")
    with pag.expect_request(lambda req:req.method=="POST" and req.url==api+"gravacoes") as envio:
        modal.get_by_role("button",name="Gravar MP4",exact=True).click()
    assert envio.value.post_data_json["motoresCena"] == [{"cena":2,"motor":"cinetic"}]
    pag.close()

    pag=janela(browser,1440)
    pag.goto(base+"/#/")
    pag.get_by_role("button",name="Montar vídeo",exact=True).click()
    pag.get_by_label("Buscar vídeos e ferramentas").fill(codigo)
    pag.locator(".st-itens-escolha button").first.click()
    mesa=pag.locator(".st-mesa-chat")
    expect(mesa.locator("canvas[data-arte-3d]")).to_be_visible()
    camera=mesa.locator("section[data-camera-3d]")
    expect(camera).to_be_visible()
    orbita=camera.locator('[data-controle="orbita"]')
    fov=camera.locator('[data-controle="fov"]')
    expect(orbita).to_be_enabled()
    for onde in ("inicio","meio","fim"):
        salto=camera.locator(f'[data-quadro-cena="{onde}"]')
        salto.click()
        expect(salto).to_have_attribute("aria-pressed","true")
        expect(mesa.locator("canvas[data-arte-3d]")).to_be_visible()
    posts=[]
    pag.on("request", lambda req:posts.append(req.url) if req.method=="POST" else None)
    orbita.fill("165")
    fov.fill("32")
    expect(orbita).to_have_value("165")
    expect(fov).to_have_value("32")
    undo=mesa.get_by_role("button",name="Desfazer edição",exact=True)
    undo.click()
    expect(fov).to_have_value("40")
    expect(orbita).to_have_value("165")
    undo.click()
    expect(orbita).to_have_value("0")
    mesa.get_by_role("button",name="Refazer edição",exact=True).click()
    expect(orbita).to_have_value("165")
    undo.click()
    expect(camera.locator("[data-camera-recorte]")).to_have_count(0)
    fov.fill("12")
    expect(camera.locator("[data-camera-recorte]")).to_contain_text("Objetos que podem sair do quadro")
    undo.click()
    expect(camera.locator("[data-camera-recorte]")).to_have_count(0)
    assert not [url for url in posts if url.endswith(("/montagens","/chat","/gravacoes"))]
    for largura in (320,390,1280):
        pag.set_viewport_size({"width":largura,"height":840})
        assert camera.evaluate("e => e.scrollWidth<=e.clientWidth+1")
    pag.close()
    print("RAEA 3D · WebGL, revisão de quadros, troca 2D, órbita, lente e desfazer OK")

def testar_primeiro_uso(browser, janela, base, botao, auditar, captura):
    for largura, pt in [(390, True), (1280, False)]:
        p = janela(browser, largura, primeira=True)
        p.add_init_script("localStorage.setItem('frameanything.locale','" + ("pt-BR" if pt else "en") + "')")
        p.goto(base + "/#/campanhas")
        botao(p, "Próximo" if pt else "Next").click()
        botao(p, "Pular" if pt else "Skip").click()
        criar = "Criar no chat" if pt else "Create in chat"
        expect(botao(p, criar)).to_be_visible()
        expect(p.get_by_text("AD-01", exact=False)).to_have_count(0)
        assert not p.request.get(base + "/api/studio/state").json()["variations"]
        auditar(p)
        captura(p, "inicio-limpo-" + str(largura))
        botao(p, "Explorar estilos" if pt else "Explore styles").click()
        expect(p.locator(".st-estilos .st-estilo-aplicar").first).to_be_disabled()
        expect(p.locator("#estilo-destino")).to_have_count(0)
        botao(p, criar).click()
        expect(p.get_by_label("Mensagem para a IA" if pt else "Message the assistant", exact=True)).to_be_visible()
        p.goto(base + "/#/ads/editor")
        expect(botao(p, criar)).to_be_visible()
        expect(p.locator(".st-wt-skip")).to_have_count(0)
        auditar(p)
        if not pt:
            # Criação em pasta descartável, sem conta real ou gravação.
            novo = p.request.get(base + "/api/studio/chat/montagens/novo").json()
            salvo = p.request.post(base + "/api/studio/chat/montagens",
                data={"edicao": {"id":"novo","versao":"novo","nome":"IRIS 50","plano":novo["plano"]},"aprovar":False})
            assert salvo.ok, salvo.status
            p.goto(base + "/#/estilos")
            expect(p.locator("#estilo-destino")).to_have_value("ad-01")
            expect(p.locator("#estilo-destino")).to_contain_text("IRIS 50")
            expect(p.locator(".st-estilos .st-estilo-aplicar").first).to_be_enabled()
            p.goto(base + "/#/campanhas")
            expect(p.locator(".st-campanhas")).to_contain_text("IRIS 50")
            expect(p.locator(".st-campanhas")).not_to_contain_text("AD-02")
        p.close()
        print("Primeiro uso, tutorial, campanhas, editor e estilos OK", largura)
