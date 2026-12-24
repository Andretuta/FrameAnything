"""Chamado por npm run test:interface. Perfil novo, dados de teste e rede restrita à porta efêmera."""
import functools
import os
import re
import sys
from html import escape
from urllib.parse import urlsplit, parse_qs, urlencode
from playwright.sync_api import Error, expect, sync_playwright

BASE = sys.argv[1]
if not re.fullmatch(r"http://127\.0\.0\.1:\d+", BASE):
    raise ValueError("Use o servidor isolado iniciado por npm run test:interface.")
TELAS = {
    "/": "Que vídeo vamos criar?",
    "/campanhas": "Grupo Motos de Exemplo",
    "/ads/editor/ad-02": "AdNarrado Garagem",
    "/estilos": "Estilos de vídeo",
    "/vozes": "Vozes",
    "/oraculo": "Oráculo de referências",
    "/aprendeu": "Regras do estúdio",
    "/ads/higgsfield": "Higgsfield MCP",
    "/configuracoes": "Provedores",
    "/configuracoes/instrucoes": "Instruções da IA",
    "/configuracoes/aplicativo": "Idioma e atualizações",
    "/configuracoes/motores": "Motores",
    "/ajustes": "Estúdio e fila",
}
erros = []


def rede(rota):
    url = rota.request.url
    if url.startswith(BASE + "/") and not any(t in url.lower() for t in ["/api/ads/", "/@fs/", "adstudio.css", "adplayer.jsx"]):
        rota.continue_()
    else:
        erros.append("Solicitação externa ou bloqueada")
        rota.abort()


def janela(browser, largura, registros=None, *, primeira=False):
    log = erros if registros is None else registros
    pag = browser.new_page(viewport={"width": largura, "height": 840}, locale="pt-BR", reduced_motion="reduce")
    if not primeira:
        pag.add_init_script("""{
          localStorage.setItem('frameanything.locale', 'pt-BR');
          localStorage.setItem('frameanything.tour.v1', 'done');
        }""")
    pag.set_default_timeout(8000)
    # Só leituras repetem se a conexão cair (ECONNRESET); POST e afins não.
    pag.request.get = functools.partial(pag.request.get, max_retries=2)
    pag.route("**/*", rede)
    pag.on("pageerror", lambda e: erros.append(str(e)))
    # Sem placa, como nas máquinas do GitHub, o Chrome avisa que ler o WebGL é lento. Não é falha da tela.
    pag.on("console", lambda m: log.append(m.text[:180]) if m.type in ["warning", "error"]
           and "GL Driver Message (OpenGL, Performance" not in m.text else None)
    pag.on("response", lambda r: log.append([r.status, r.url]) if r.status >= 400 else None)
    return pag


def botao(pag, nome):
    return pag.get_by_role("button", name=nome, exact=True)


def abrir(pag, rota):
    pag.goto(BASE + "/#" + rota, wait_until="domcontentloaded")
    main = pag.get_by_role("main")
    expect(main).to_contain_text(TELAS[rota])
    destino = "/configuracoes" if rota.startswith("/configuracoes/") or rota == "/ajustes" else rota
    if destino.startswith("/ads/editor/"):
        destino = "/ads/editor"
    ativo = pag.locator("header.studio-topbar [aria-current=page]")
    expect(ativo).to_have_count(1)
    expect(ativo).to_have_attribute("href", "#" + destino)
    if rota.startswith("/configuracoes") or rota == "/ajustes":
        expect(main.locator(".st-tabs [aria-current=page]")).to_have_text(TELAS[rota])
    pag.evaluate("() => document.fonts.ready")


def auditar(pag):
    expect(pag.locator("#st-conversa")).to_have_count(1)
    # Ao mudar de largura, a conversa só se ajusta no quadro seguinte. Reprova o que continuar transbordando.
    pag.wait_for_function("""() => {
        const ids = Array.from(document.querySelectorAll('[id]'), el => el.id);
        return document.documentElement.scrollWidth <= innerWidth &&
          new Set(ids).size === ids.length &&
          Array.from(document.querySelectorAll('main, header.studio-topbar, .st-conversa, dialog[open]'))
            .every(el => el.scrollWidth <= el.clientWidth + 1);
    }""")
    if not pag.evaluate("() => !!window.axe"):
        pag.add_script_tag(path="node_modules/axe-core/axe.min.js")
    falhas = pag.evaluate("""async () => {
        const r = await axe.run(document, {runOnly:{type:'tag', values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
        const aria = r.incomplete.filter(v => v.id === 'aria-prohibited-attr');
        return [...r.violations, ...aria].map(v => [v.id, v.nodes.map(n => [n.target,n.failureSummary])]);
    }""")
    assert not falhas, (pag.url, falhas)


def alvos_do_chat(pag):
    controles = pag.locator('a,button,input,textarea,select,[role=button],summary')
    pequenos = controles.evaluate_all("""els => els.filter(el => el.checkVisibility() && !el.disabled).filter(el => {
        const { width, height } = el.getBoundingClientRect();
        return Math.min(width, height) < 43.9;
    }).map(el => [el.tagName, el.getAttribute('aria-label') || el.className || el.innerText.slice(0,36), el.offsetWidth, el.offsetHeight])""")
    assert not pequenos, pequenos


def acabamento(pag, rota):
    """Verifica o CSS efetivo, inclusive depois de carregar os estilos da aba."""
    alvo = {
        "/": ".st-conv-form.st-compositor",
        "/campanhas": ".st-story-card",
        "/ads/editor/ad-02": ".st-gates-bar",
        "montagem": ".st-cena-faixas button",
        "/estilos": ".st-estilo-item",
        "/vozes": ".st-voz-linha",
        "/oraculo": ".st-panel-box",
        "/aprendeu": ".st-panel-box",
        "/ads/higgsfield": ".st-clip-item",
        "/configuracoes": ".st-contas-grupo",
        "/configuracoes/instrucoes": ".st-textarea",
        "/configuracoes/aplicativo": ".st-app-preferences",
        "/configuracoes/motores": ".st-engines",
        "/ajustes": ".st-kpi-strip",
    }[rota]
    expect(pag.locator(alvo).first).to_be_visible()
    falhas = pag.evaluate("""alvo => {
        const erros = [];
        const visivel = el => el.checkVisibility({visibilityProperty:true,opacityProperty:true});
        const grao = (el,pseudo) => getComputedStyle(el,pseudo).backgroundImage.includes("feTurbulence");
        const superficies = `.studio-topbar, ${alvo}, .st-btn-primary, .st-voz-alvo .st-btn,
            .st-estilos-destino .st-btn, .st-clip-item, .st-bloco-leitura, .st-stage-panel,
            .st-cores-legenda button, .st-nle-clip, .st-cena-faixas button, .st-monitor-head,
            .st-inspector .st-tabs, .st-tab[aria-selected=true]`;
        for (const el of document.querySelectorAll(superficies)) {
          if (!visivel(el)) continue;
            if (!grao(el) && !grao(el,"::after")) erros.push(el.className || el.parentElement.className);
        }
        for (const el of document.querySelectorAll(".st-mini-frame,.st-phone-viewport,.st-cena-janela,.st-estilo-capa,.st-swatch,.st-cores-legenda i")) {
          if (grao(el) || grao(el,"::after") || grao(el,"::before")) erros.push(el.className);
        }
        for (const grupo of document.querySelectorAll(".st-compositor-barra,.st-inspector,.st-mesa-rodape")) {
          if ([...grupo.children].some(el=>getComputedStyle(el).order!=="0")) erros.push(grupo.className);
        }
        for (const grupo of document.querySelectorAll(".st-page,.st-panel-box,.st-story-foot,.st-estilo-acoes,.st-conta-linha,.st-conv-form")) {
          if (visivel(grupo) && grupo.scrollWidth>grupo.clientWidth+1) erros.push(grupo.className+" extrapola a largura");
        }
        return erros;
    }""", alvo)
    assert not falhas, (rota, falhas)


def teclado_inspetor(pag):
    abas = pag.get_by_role("tablist", name="Inspetor de propriedades do criativo")
    teclas = abas.get_by_role("tab")
    expect(teclas).to_have_count(5)
    assert abas.evaluate("el=>el.parentElement.firstElementChild===el")
    teclas.first.focus()
    for tecla, destino in [("ArrowRight",1), ("End",4), ("ArrowRight",0),
                           ("ArrowLeft",4), ("Home",0)]:
        pag.keyboard.press(tecla)
        aba = teclas.nth(destino)
        expect(aba).to_be_focused()
        expect(aba).to_have_attribute("aria-selected", "true")
        expect(abas.locator("[tabindex='0']")).to_have_count(1)
        expect(pag.locator(".st-inspector [role=tabpanel]")).to_have_attribute(
            "aria-labelledby", aba.get_attribute("id"))
        if tecla == "End":
            expect(pag.locator(".st-inspector .st-bloco-leitura").first).to_be_visible()
            acabamento(pag, "/ads/editor/ad-02")


def fontes_locais(pag):
    instaladas = pag.evaluate("""async () => {
        const locais = [...document.fonts].filter(f => f.family !== 'Pinyon Script');
        await Promise.all(locais.map(f => f.load()));
        return locais.filter(f => f.status === "loaded").map(f => f.family.replaceAll('"', ''));
    }""")
    familias = {"Anton", "Archivo Black", "Arimo", "Baloo 2", "Bangers", "Bebas Neue", "JetBrains Mono",
                "Luckiest Guy", "Montserrat", "Oswald", "Permanent Marker", "Poppins", "Rubik", "Sora",
                "TikTok Sans", "Titan One"}
    assert not familias.difference(instaladas), familias.difference(instaladas)


def abrir_menu_contexto(pag):
    botao(pag, "Adicionar contexto").click()
    conferir_menu_contexto(pag)


def conferir_menu_contexto(pag):
    mais = botao(pag, "Adicionar contexto")
    menu = pag.locator(".st-compositor-menu:popover-open")
    expect(menu).to_be_visible()
    # Um menu visível pode estar longe do botão se herdar as coordenadas do cabeçalho.
    b, m = mais.bounding_box(), menu.bounding_box()
    assert b["y"] + b["height"] <= pag.viewport_size["height"], b
    assert abs(m["x"] - b["x"]) <= 1, (b, m)
    assert 4 <= b["y"] - m["y"] - m["height"] <= 10, (b, m)
    assert m["y"] >= 0 and m["x"] + m["width"] <= pag.viewport_size["width"], m
    expect(menu.get_by_role("button")).to_have_count(3)


def vitrine_sem_rolagem_horizontal(pag):
    assert pag.evaluate("""() => document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('main, .st-estilos-grade, dialog[open], .st-receita-corpo')]
          .every(el => el.scrollWidth <= el.clientWidth + 1)"""), (pag.url, pag.viewport_size)


def falha_de_amostra(browser, largura, estilo):
    # Página nova para que a reprodução anterior não responda pelo cache de mídia.
    registros, bloqueados = [], []
    pag = janela(browser, largura, registros)
    url = BASE + estilo["video"]

    def indisponivel(rota):
        bloqueados.append(rota.request.url)
        rota.abort("failed")

    pag.route(url, indisponivel)
    abrir(pag, "/estilos")
    botao(pag, "Vídeos").click()
    cartao = pag.locator(f'.st-estilo-item[data-estilo="{estilo["id"]}"]')
    cartao.locator(".st-estilo-capa").click()
    dialogo = pag.locator("dialog.st-receita-dialogo[open]")
    aviso = dialogo.locator(".st-receita-exemplo").get_by_role("status")
    expect(aviso).to_have_text("Vídeo de exemplo indisponível.")
    expect(aviso).to_be_visible()
    expect(dialogo.locator("video")).to_have_count(0)
    assert bloqueados and set(bloqueados) == {url}, bloqueados
    assert estilo["cenas"] > 0
    expect(dialogo.locator(".st-receita-lista li")).to_have_count(estilo["cenas"])
    dialogo.get_by_text("Origem e skills", exact=True).click()
    expect(dialogo.locator(".st-receita-conteudo details[open] small")).to_be_visible()
    expect(dialogo.locator(".st-dialog-foot .st-btn-primary")).to_be_enabled()
    vitrine_sem_rolagem_horizontal(pag)
    botao(dialogo, "Fechar").click()
    expect(dialogo).to_have_count(0)
    pag.close()
    assert all(isinstance(m, str) and "ERR_FAILED" in m for m in registros), registros


def amostras_da_vitrine(browser):
    # Só o catálogo distribuído. O servidor descartável não recebe as pastas do usuário.
    for largura in (1280, 320):
        pag = janela(browser, largura)
        capas, pedidos, abertos = {}, set(), set()

        def registrar_capa(resposta):
            if urlsplit(resposta.url).path.endswith("/capa"):
                capas[resposta.url] = resposta.headers.get("content-type", "").split(";")[0]

        # Uma reprodução pode pedir vários intervalos do mesmo arquivo.
        pag.on("response", registrar_capa)
        pag.on("request", lambda r: pedidos.add(r.url) if urlsplit(r.url).path.endswith("/video") else None)
        abrir(pag, "/estilos")
        estilos = pag.request.get(BASE + "/api/studio/estilos").json()["estilos"]
        assert len(estilos) == len({e["id"] for e in estilos}) == 39
        assert all(e.get("video") and e.get("capa") and e["duracao"] == 5 for e in estilos)
        expect(pag.locator(".st-estilo-item")).to_have_count(39)
        expect(pag.locator("main video")).to_have_count(0)
        assert not pedidos, pedidos

        for colecao, pacote, total in (("Vídeos", False, 21), ("Motion", True, 18)):
            itens = [e for e in estilos if e["pacote"] == pacote]
            assert len(itens) == total, colecao
            botao(pag, colecao).click()
            expect(pag.locator(".st-estilo-item")).to_have_count(total)
            expect(pag.locator(".st-estilo-item .st-estilo-tempo")).to_have_text(["0:05"] * total)
            for e in itens:
                estilo = e["id"]
                if pacote:
                    filme, tamanho_capa = [1920, 1080], [512, 288]
                elif estilo == "colagem":
                    filme, tamanho_capa = [1280, 720], [640, 360]
                else:
                    filme, tamanho_capa = [720, 1280], [360, 640]
                cartao = pag.locator(f'.st-estilo-item[data-estilo="{estilo}"]')
                cartao.scroll_into_view_if_needed()
                capa = cartao.locator("img.st-capa-receita")
                expect(capa).to_have_attribute("data-pronta", "sim")
                assert capa.evaluate("i=>[i.currentSrc,i.naturalWidth,i.naturalHeight]") == [
                    BASE + e["capa"], *tamanho_capa], estilo
                assert capas.get(BASE + e["capa"]) == "image/webp", estilo
                vitrine_sem_rolagem_horizontal(pag)
                assert pedidos == abertos, (estilo, pedidos - abertos)

                cartao.locator(".st-estilo-capa").click()
                video = pag.locator(".st-receita-exemplo video")
                expect(video).to_have_count(1)
                no = video.element_handle()  # Se der erro, a janela troca o vídeo pelo aviso.
                try:
                    pag.wait_for_function("""() => {
                        const v=document.querySelector('.st-receita-exemplo video');
                        return v?.readyState >= 2 && v.currentTime > 0 && !v.paused;
                    }""", timeout=30000)
                except Error as falha:
                    # Causa não provada no GitHub: a falha precisa contar como o vídeo estava.
                    estado = no.evaluate("""v => ({readyState:v.readyState, networkState:v.networkState,
                        erro:v.error?.code, paused:v.paused, visibilidade:document.visibilityState,
                        aviso:document.querySelector('.st-receita-exemplo [role=status]')?.textContent})""")
                    raise AssertionError((estilo, estado, erros[-5:])) from falha
                assert video.evaluate("v=>[v.currentSrc,v.poster,v.videoWidth,v.videoHeight,v.duration,v.muted]") == [
                    BASE + e["video"], BASE + e["capa"], *filme, 5, True], estilo
                abertos.add(BASE + e["video"])
                assert pedidos == abertos, (estilo, pedidos ^ abertos)
                expect(pag.locator("main video, .st-receita-exemplo video")).to_have_count(1)
                vitrine_sem_rolagem_horizontal(pag)
                pag.keyboard.press("Escape")
                expect(pag.locator("main video, .st-receita-exemplo video")).to_have_count(0)
        assert len(abertos) == 39
        pag.close()
        falha_de_amostra(browser, largura, next(e for e in estilos if e["id"] == "grupo-pov"))
    print("Galeria local com 39 capas WebP e 39 prévias de 5 s em 1280 e 320 px. Receita acessível com falha do vídeo.")


def atalhos_e_estilos(pag):
    campo = pag.get_by_label("Mensagem para a IA")
    alvos_do_chat(pag)
    abrir_menu_contexto(pag)
    pag.keyboard.press("Escape")
    expect(pag.locator(".st-compositor-menu")).to_be_hidden()
    assert pag.evaluate("""() => {
        const titulo = document.querySelector('.st-conv-vazia h1').getBoundingClientRect();
        const capas = [...document.querySelectorAll('.st-amostras .st-cartao-desenho')];
        return capas.length === 3 && capas.every(img =>
            !img.checkVisibility() || img.getBoundingClientRect().bottom + 6 <= titulo.top);
    }"""), "A capa invade o título da abertura"
    pedidos = []
    pag.on("request", lambda r: pedidos.append(r.post_data_json)
           if r.url.endswith("/chat") and r.method == "POST" else None)
    teste = "quero um video em 2D algo de 5 segundos de teste"
    campo.fill(teste)
    expect(botao(pag, "Enviar")).to_be_enabled()
    campo.press("Enter")
    pergunta = pag.locator(".st-pergunta h2")
    expect(pergunta).to_have_text("O que você quer animar nesse teste?")
    expect(pergunta).to_be_focused()
    assert len(pedidos) == 1 and pedidos[0]["texto"] == teste
    expect(pag.get_by_text("Vender um produto", exact=True)).to_have_count(0)
    botao(pag, "Formas geométricas").press("Space")
    expect(botao(pag, "Formas geométricas")).to_have_attribute("aria-pressed", "true")
    alvos_do_chat(pag)
    auditar(pag)
    # Uma resposta livre pode começar com o texto exato de uma sugestão.
    livre = pag.get_by_label("Outra resposta")
    livre.fill("Uma palavra")
    expect(botao(pag, "Uma palavra")).to_have_attribute("aria-pressed", "false")
    livre.press_sequentially(" em azul")
    expect(livre).to_have_value("Uma palavra em azul")
    botao(pag, "Continuar").click()
    botao(pag, "Voltar").click()
    expect(livre).to_have_value("Uma palavra em azul")
    pag.keyboard.press("Escape")
    expect(campo).to_be_focused()
    expect(campo).to_have_value("")
    campo.fill("Rascunho separado")
    botao(pag, "Retomar briefing").click()
    expect(livre).to_have_value("Uma palavra em azul")
    botao(pag, "Continuar").click()
    assert len(pedidos) == 1
    botao(pag, "Pular e enviar").click()
    expect(pag.locator(".st-conv-msg")).to_have_count(4)
    expect(campo).to_have_value("Rascunho separado")
    botao(pag, "Briefing · 2 perguntas").click()
    expect(pag.locator(".st-trilha").first).to_contain_text("O que você quer animar nesse teste?")
    expect(pag.locator(".st-trilha").first).to_contain_text("Como a animação deve terminar?")
    auditar(pag)
    assert len(pedidos) == 2 and pedidos[-1]["respostas"] == ["Uma palavra em azul", None]
    campo.fill("")
    botao(pag, "Nova conversa").click()
    expect(pag.locator(".st-amostras")).to_be_visible()
    pag.get_by_role("link", name="Estilos", exact=True).click()
    itens = pag.locator(".st-estilo-item")
    expect(itens).to_have_count(39)
    botao(pag, "Motion").click()
    expect(itens).to_have_count(18)
    expect(pag.get_by_role("img", name=re.compile("^Paleta de "))).to_have_count(18)
    botao(pag, "Vídeos").click()
    expect(itens).to_have_count(21)
    botao(pag, "Todos").click()
    expect(itens).to_have_count(39)
    pag.get_by_role("searchbox", name="Buscar estilos").fill("curiosidade")
    expect(itens).to_have_count(1)
    expect(pag.locator("main video")).to_have_count(0)


def trocar_durante_carga(browser, largura):
    pag = janela(browser, largura)
    pag.add_init_script("""{
        window.transicoes = 0;
        if (document.startViewTransition) {
            const iniciar = document.startViewTransition.bind(document);
            document.startViewTransition = (...args) => { window.transicoes++; return iniciar(...args); };
        }
    }""")
    atrasadas = []
    pag.route(BASE + "/assets/MotionEstilosStudio-*.js", lambda r: atrasadas.append(r))
    try:
        abrir(pag, "/")
        campo = pag.get_by_label("Mensagem para a IA")
        campo.fill("Rascunho antes de mudar")
        estilos = pag.get_by_role("link", name="Estilos", exact=True)
        estilos.click()
        expect(pag.get_by_text("Abrindo tela…", exact=True)).to_be_visible()
        expect(campo).to_have_value("Rascunho antes de mudar")
        pag.get_by_role("link", name="Vozes", exact=True).click()
        expect(pag.get_by_role("main")).to_contain_text(TELAS["/vozes"])
        # A conclusão atrasada de Estilos não pode desfazer a última escolha.
        assert len(atrasadas) == 1
        modulo = atrasadas.pop()
        with pag.expect_request_finished(lambda r: r.url == modulo.request.url):
            modulo.continue_()
        pag.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
        expect(pag.get_by_role("main")).to_contain_text(TELAS["/vozes"])
        estilos.click()
        expect(pag.locator(".st-estilo-item")).to_have_count(39)
        pag.locator(".studio-brand").click()
        expect(campo).to_have_value("Rascunho antes de mudar")
        pag.go_back()
        expect(pag.locator(".st-estilo-item")).to_have_count(39)
        pag.go_forward()
        expect(campo).to_have_value("Rascunho antes de mudar")
        assert pag.evaluate("window.transicoes") == 0, "Movimento reduzido deve impedir transições de tela"
    finally:
        for rota in atrasadas:
            rota.continue_()
        pag.close()


def recuperar_rascunho(browser, largura):
    log = []
    pag = janela(browser, largura, log)
    abrir(pag, "/")
    campo = pag.get_by_label("Mensagem para a IA")
    texto = "Rascunho em andamento"
    campo.fill(texto)
    modulo = BASE + "/assets/BibliotecaSkills-*.js"
    pag.route(modulo, lambda rota: rota.abort("failed"))
    botao(pag, "Skills de vídeo").click()
    botao(pag, "Fechar aviso").click()
    expect(campo).to_have_value(texto)
    expect(botao(pag, "Enviar")).to_be_enabled()
    pag.unroute(modulo)
    pag.reload(wait_until="domcontentloaded")
    botao(pag, "Skills de vídeo").click()
    expect(pag.locator(".st-skill-itens button").first).to_be_visible()
    pag.keyboard.press("Escape")

    chat = BASE + "/api/studio/chat"
    pag.route(chat, lambda r: r.fulfill(status=403, json={"erro": "Chat somente local."}))
    pag.reload(wait_until="domcontentloaded")
    expect(botao(pag, "Reconectar")).to_be_visible()
    campo.fill(texto)
    expect(botao(pag, "Enviar")).to_be_disabled()
    pag.unroute(chat)
    botao(pag, "Reconectar").click()
    expect(botao(pag, "Enviar")).to_be_enabled()
    expect(campo).to_have_value(texto)

    def desconectadas(rota):
        res = rota.fetch(max_retries=1)
        dados = res.json()
        for conta in dados["ias"]:
            conta.update(logada=False, ativo=False)
        rota.fulfill(response=res, json=dados)

    contas = BASE + "/api/studio/ias"
    pag.route(contas, desconectadas)
    pag.reload(wait_until="domcontentloaded")
    expect(botao(pag, "Gerenciar contas")).to_be_visible()
    campo.fill(texto)
    expect(botao(pag, "Enviar")).to_be_disabled()
    botao(pag, "Gerenciar contas").click()
    botao(pag, "Voltar ao estúdio").click()
    expect(campo).to_have_value(texto)
    pag.unroute(contas)
    mensagem = "Envio recusado pelo perfil de teste."
    pag.route(chat, lambda r: r.fulfill(status=409, json={"erro": mensagem})
              if r.request.method == "POST" else r.fallback())
    # O usuário pode começar a escrever antes de o servidor identificar a conversa.
    # Mantenha o cursor no meio da frase enquanto chega a primeira resposta.
    pendentes = []
    pag.route(chat, lambda r: pendentes.append(r), times=1)
    try:
        with pag.expect_request(lambda r: r.method == "GET" and r.url == chat):
            pag.reload(wait_until="domcontentloaded")
        campo.fill("Rascunho andamento")
        campo.evaluate("(el, pos) => el.setSelectionRange(pos, pos)", len("Rascunho "))
        expect(botao(pag, "Enviar")).to_be_disabled()
        assert len(pendentes) == 1
    finally:
        for rota in pendentes:
            rota.continue_()
    expect(botao(pag, "Enviar")).to_be_enabled()
    expect(campo).to_be_focused()
    pag.keyboard.insert_text("em ")
    expect(campo).to_have_value(texto)
    botao(pag, "Enviar").click()
    expect(pag.get_by_text(mensagem, exact=True)).to_be_visible()
    expect(campo).to_have_value(texto)
    pag.close()

    # Somente os três erros injetados são esperados. Erros de página continuam globais.
    for item in log:
        if isinstance(item, list):
            assert item in [[403, chat], [409, chat]], item
        else:
            assert ("Failed to fetch dynamically imported module" in item and "BibliotecaSkills-" in item
                    or item.startswith("Failed to load resource:") and
                    re.search(r"net::ERR_FAILED|status of (403|409)\b", item)), item


def briefing_no_painel(browser):
    pag = janela(browser, 1440)
    abrir(pag, "/")
    pedidos = []
    pag.on("request", lambda r: pedidos.append(r.post_data_json)
           if r.url.endswith("/chat") and r.method == "POST" else None)
    campo = pag.get_by_label("Mensagem para a IA")
    campo.fill("Quero um vídeo de teste. Só um círculo vermelho subindo, sem perguntas.")
    botao(pag, "Enviar").click()
    expect(pag.locator(".st-conv-msg")).to_have_count(2)
    expect(pag.locator(".st-pergunta")).to_have_count(0)
    abrir_menu_contexto(pag)
    for largura, altura in [(1920, 919), (844, 390), (320, 350), (1440, 840)]:
        pag.set_viewport_size({"width": largura, "height": altura})
        conferir_menu_contexto(pag)
    pag.keyboard.press("Escape")
    botao(pag, "Estúdio · abrir ferramentas").click()
    ferramentas = pag.locator("#studio-tools-popover:popover-open")
    expect(ferramentas).to_be_visible()
    assert ferramentas.bounding_box()["y"] < 100
    pag.keyboard.press("Escape")
    pag.get_by_role("link", name="Campanhas", exact=True).click()
    # O mesmo botão continua clicável na conversa central enquanto Campanhas carrega.
    # Só meça a âncora depois de o chat passar para o painel lateral.
    expect(pag.locator("#st-conversa")).to_have_attribute("role", "complementary")
    expect(pag.get_by_role("main")).to_contain_text(TELAS["/campanhas"])
    abrir_menu_contexto(pag)
    botao(pag, "Pedir briefing à IA").click()
    expect(botao(pag, "Enviar")).to_be_disabled()
    expect(campo).to_be_focused()
    assert len(pedidos) == 1
    campo.fill("Trilha de encerramento")
    botao(pag, "Enviar").click()
    expect(pag.locator(".st-pergunta h2")).to_have_text("Como a música termina?")
    assert len(pedidos) == 2 and pedidos[1]["briefing"] and pedidos[1]["texto"] == "Trilha de encerramento"
    auditar(pag)
    pag.reload(wait_until="domcontentloaded")
    botao(pag, "Aos poucos").click()
    botao(pag, "Ampliar conversa").click()
    expect(botao(pag, "Aos poucos")).to_have_attribute("aria-pressed", "true")
    botao(pag, "Enviar resposta").click()
    expect(pag.locator(".st-conv-msg")).to_have_count(6)
    assert len(pedidos) == 3 and pedidos[2]["respostas"] == ["Aos poucos"]
    limpar_conversa(pag)


def abrir_editor_pela_ia(browser, largura):
    pag = janela(browser, largura)
    pag.add_init_script("localStorage.setItem('estudio.conversa.aberta', 'false')")
    abrir(pag, "/")
    campo = pag.get_by_label("Mensagem para a IA")
    campo.fill("abra o editor e pergunte onde mostrar o produto")
    botao(pag, "Enviar").click()
    pag.wait_for_url("**/#/ads/editor/ad-02")
    expect(botao(pag, "No grupo")).to_be_visible()
    expect(pag.locator("header .st-conv-alternar")).to_have_attribute("aria-expanded", "true")
    assert pag.evaluate("localStorage.getItem('estudio.conversa.aberta')") == "false"
    botao(pag, "No grupo").click()
    botao(pag, "Enviar resposta").click()
    expect(pag.locator(".st-conv-msg")).to_have_count(4)
    botao(pag, "Nova conversa").click()
    expect(campo).to_be_visible()
    botao(pag, "Fechar conversa").click()
    expect(pag.get_by_role("main")).to_contain_text(TELAS["/ads/editor/ad-02"])
    pag.close()


def limpar_conversa(pag):
    botao(pag, "Nova conversa").click()
    expect(pag.locator(".st-amostras")).to_be_visible()
    expect(pag.locator(".st-folha")).to_have_count(0)
    pag.close()


def opcoes_de_video(browser):
    pag = janela(browser, 1440)
    pedidos = []
    pag.on("request", lambda r: pedidos.append(r.post_data_json)
           if r.url.endswith("/chat") and r.method == "POST" else None)
    abrir(pag, "/")
    campo = pag.get_by_label("Mensagem para a IA")
    folhas = pag.locator(".st-folha")
    expect(folhas).to_have_count(0)
    campo.fill("Me dê três aberturas para o grupo de capacetes.")
    botao(pag, "Enviar").click()
    opcoes = folhas.first.locator(".st-tomada")
    expect(opcoes).to_have_count(3)
    nomes = opcoes.locator(".st-tomada-nome").all_text_contents()
    assert nomes == ["Na estrada", "Detalhe do produto", "Na oficina"], nomes
    codigo = opcoes.nth(1).locator(".st-tomada-codigo").inner_text()
    alvo = codigo.lower()
    base = BASE + "/api/studio/"

    def variacoes():
        return {v["id"]: v["hookPhrase1"] for v in pag.request.get(base + "state").json()["variations"]}

    antes = variacoes()
    foto = opcoes.first.locator(".st-tomada-foto")
    for proporcao, razao in [("4:5", .8), ("9:16", .5625)]:
        botao(pag, proporcao).click()
        expect(botao(pag, proporcao)).to_have_attribute("aria-pressed", "true")
        caixa = foto.bounding_box()
        assert abs(caixa["width"] / caixa["height"] - razao) < .01, caixa
    opcoes.first.press("ArrowRight")
    expect(opcoes.nth(1)).to_be_focused()
    pag.keyboard.press("Space")
    expect(opcoes.nth(1)).to_have_attribute("aria-pressed", "true")
    expect(campo).to_have_attribute("placeholder", re.compile(codigo))
    botao(pag,"Assistir").click()
    expect(pag.locator(".st-previa-resposta .st-monitor-chat")).to_be_visible()
    botao(pag,"Fechar prévia").click()
    botao(pag,"Editar no chat").click()
    expect(pag.get_by_label("Nome da montagem")).to_have_value(nomes[1])
    botao(pag,"Fechar montagem").click()
    opcoes.nth(1).click()
    botao(pag, "Escrever pedido").click()
    expect(campo).to_be_focused()
    campo.fill("Encurte a primeira frase")
    assert len(pedidos) == 1 and "opcao" not in pedidos[0] and antes == variacoes()
    auditar(pag)
    botao(pag, "Abrir no editor · " + codigo).click()
    pag.wait_for_url("**/#/ads/editor/" + alvo)
    expect(pag.get_by_label("Trocar variação aberta no editor")).to_have_value(alvo)
    expect(campo).to_have_value("Encurte a primeira frase")
    expect(opcoes.nth(1)).to_have_attribute("aria-pressed", "true")
    auditar(pag)
    botao(pag, "Ampliar conversa").click()
    expect(campo).to_have_value("Encurte a primeira frase")
    botao(pag, "Enviar").click()
    expect(folhas).to_have_count(2)
    expect(folhas.last.locator(".st-tomada")).to_have_count(1)
    expect(opcoes.nth(1)).to_contain_text("Olha esse capacete")
    expect(folhas.last).to_be_in_viewport(ratio=.99)
    assert len(pedidos) == 2 and pedidos[-1]["opcao"]["id"] == alvo
    assert set(pedidos[-1]["opcao"]) == {"id", "mensagemId", "versao"}
    assert variacoes() == {**antes, alvo: "Olha esse capacete"}
    auditar(pag)
    botao(pag, "Desfazer esta resposta").click()
    expect(folhas).to_have_count(1)
    expect(opcoes.nth(1)).to_contain_text(antes[alvo])
    assert antes == variacoes()
    pag.reload(wait_until="domcontentloaded")
    expect(opcoes).to_have_count(3)
    opcoes.nth(1).click()
    campo.fill("Guarde meu rascunho")
    url = base + "variations/" + alvo
    assert pag.request.patch(url, data={"hookPhrase1": "Edição manual"}).ok
    contexto = pag.locator(".st-opcao-marcada")
    expect(contexto).to_contain_text("Mudou.")
    expect(botao(pag, "Enviar")).to_be_disabled()
    expect(campo).to_have_value("Guarde meu rascunho")
    opcoes.nth(1).click()
    expect(opcoes.nth(1)).to_contain_text("Edição manual")
    expect(botao(pag, "Enviar")).to_be_enabled()
    assert pag.request.delete(url).ok
    expect(opcoes).to_have_count(2)
    expect(contexto).to_contain_text("Indisponível")
    expect(botao(pag, "Enviar")).to_be_disabled()
    botao(pag, "Remover seleção de " + codigo).click()
    expect(campo).to_have_value("Guarde meu rascunho")
    expect(botao(pag, "Enviar")).to_be_enabled()
    assert len(pedidos) == 2
    pag.goto(BASE + "/#/ads/editor/" + alvo)
    expect(pag.get_by_role("main")).to_contain_text("Essa opção não está mais na campanha")
    pag.goto(BASE + "/#/")
    limpar_conversa(pag)


def comparar_no_celular(browser, largura):
    pag = janela(browser, largura)
    if largura == 320:
        pag.set_viewport_size({"width": 320, "height": 690})
    abrir(pag, "/")
    pag.get_by_label("Modo da conversa").select_option("Ask")
    campo = pag.get_by_label("Mensagem para a IA")
    campo.fill("Compare as cinco opções")
    botao(pag, "Enviar").click()
    opcoes = pag.locator(".st-tomada")
    expect(opcoes).to_have_count(5)
    assert opcoes.locator(".st-tomada-codigo").all_text_contents() == ["AD-05", "AD-02", "AD-01", "AD-04", "AD-03"]
    expect(botao(pag, "Desfazer esta resposta")).to_have_count(0)
    botao(pag, "Próximas opções").click()
    expect(pag.locator(".st-folha-paginas")).to_contain_text("3–5 de 5")
    expect(botao(pag, "Próximas opções")).to_be_disabled()
    opcoes.last.press("Home")
    expect(opcoes.first).to_be_focused()
    expect(botao(pag, "Opções anteriores")).to_be_disabled()
    pag.keyboard.press("End")
    expect(opcoes.last).to_be_focused()
    pag.keyboard.press("Enter")
    expect(opcoes.last).to_have_attribute("aria-pressed", "true")
    expect(campo).to_have_attribute("placeholder", "O que quer saber sobre AD-03?")
    botao(pag, "4:5").click()
    expect(opcoes.last).to_have_attribute("aria-pressed", "true")
    expect(pag.locator(".st-compositor")).to_contain_text("Somente leitura")
    alvos_do_chat(pag)
    auditar(pag)
    botao(pag, "Abrir no editor · AD-03").click()
    expect(pag.get_by_label("Trocar variação aberta no editor")).to_have_value("ad-03")
    expect(campo).not_to_be_visible()
    pag.goto(BASE + "/#/")
    expect(opcoes.last).to_have_attribute("aria-pressed", "true")
    limpar_conversa(pag)


def conversar(pag):
    pedidos, fluxos, skills, catalogos = [], [], [], []

    def observar(r):
        if r.url.endswith("/chat/eventos"):
            fluxos.append(r.url)
        if r.url.endswith("/chat") and r.method == "POST":
            pedidos.append(r.post_data_json)
        if r.url.endswith("/modelos"):
            catalogos.append(r.url)
        if "/studio/skills" in r.url:
            skills.append(r.url)

    pag.on("request", observar)
    abrir(pag, "/")
    campo = pag.get_by_label("Mensagem para a IA")
    expect(campo).to_be_visible()
    assert not skills and not catalogos
    pag.locator(".st-biblioteca-atalho").click()
    pag.get_by_label("Buscar skills").fill("ajuste.py")
    pag.locator(".st-skill-itens button").filter(has_text="Exemplo de vídeo").click()
    aviso = pag.locator('[data-aviso="true"][role="status"]')
    expect(aviso).to_contain_text("caminhos locais")
    pag.get_by_label("Ler script").select_option(index=1)
    expect(pag.get_by_role("region", name="Código do script")).to_contain_text("Somente leitura")
    expect(aviso).to_contain_text("possíveis credenciais")
    auditar(pag)
    botao(pag, "Instruções").click()
    expect(aviso).to_contain_text("caminhos locais")
    botao(pag, "Usar no chat").click()
    expect(campo).to_have_value(re.compile("Cortes curtos"))
    gatilho = pag.locator(".st-modelo-gatilho")
    gatilho.click()
    seletor = pag.locator("#st-lista-modelos")
    expect(seletor).to_be_visible()
    pesquisa = pag.get_by_role("combobox", name="Pesquisar modelos")
    expect(pag.locator(".st-opcao-modelo").first).to_be_visible()
    pesquisa.fill("astra")
    expect(pag.locator(".st-opcao-modelo")).to_have_count(1)
    pesquisa.press("Enter")
    expect(seletor).to_be_visible()
    expect(pag.locator(".st-opcao-modelo")).to_have_attribute("aria-pressed", "true")
    expect(gatilho).to_contain_text("Astra")
    botao(seletor, "Concluir").click()
    expect(seletor).to_be_hidden()
    expect(gatilho).to_be_focused()
    assert catalogos and len(set(catalogos)) == len(catalogos)
    pag.locator(".st-compositor [type=file]").set_input_files(
        {"name": "legenda.srt", "mimeType": "text/plain", "buffer": b"Trecho local"})
    expect(botao(pag, "Remover legenda.srt")).to_be_visible()
    campo.fill("Use a legenda para abrir com impacto")
    campo.press("Enter")
    expect(pag.locator(".st-pergunta")).to_contain_text("O que destacar na legenda?")
    assert len(pedidos) == 1 and "Trecho local" in pedidos[0]["texto"]
    botao(pag, "Nomes").click()
    botao(pag, "Verbos").click()
    botao(pag, "Continuar").click()
    botao(pag, "Voltar").click()
    for item in ["Nomes", "Verbos"]:
        expect(botao(pag, item)).to_have_attribute("aria-pressed", "true")
    botao(pag, "Continuar").click()
    pag.get_by_label("Sua resposta").fill("Filme com legenda")
    assert len(pedidos) == 1
    pag.get_by_label("Sua resposta").press("Enter")
    expect(pag.locator(".st-conv-msg")).to_have_count(4)
    expect(botao(pag, "Parar resposta")).not_to_be_visible()
    assert pedidos[-1]["respostas"] == [["Nomes", "Verbos"], "Filme com legenda"]
    assert len(pedidos) == 2 and "texto" not in pedidos[1] and pedidos[1]["selecao"] == pedidos[0]["selecao"]
    campo.fill("pergunte qual o enquadramento")
    campo.press("Enter")
    expect(botao(pag, "No grupo")).to_be_visible()
    auditar(pag)
    pag.reload(wait_until="domcontentloaded")
    botao(pag, "No grupo").click()
    botao(pag, "Enviar resposta").click()
    expect(pag.locator(".st-conv-msg")).to_have_count(8)
    expect(botao(pag, "Parar resposta")).not_to_be_visible()
    assert pedidos[-1]["respostaA"] and pedidos[-1]["texto"] == "No grupo"
    campo.fill("edite devagar")
    campo.press("Enter")
    expect(botao(pag, "Parar resposta")).to_be_visible()
    pag.get_by_role("link", name="Campanhas", exact=True).click()
    busca = pag.get_by_label("Filtrar variações")
    busca.fill("AD-02")
    botao(pag, "Tabela").click()
    campo.fill("Próxima ideia")
    expect(botao(pag, "Desfazer esta resposta")).to_be_visible()
    expect(pag.locator(".st-campanhas")).to_contain_text("Ensaio de interface")
    expect(busca).to_have_value("AD-02")
    expect(botao(pag, "Tabela")).to_have_attribute("aria-pressed", "true")
    botao(pag, "Ampliar conversa").click()
    expect(campo).to_have_value("Próxima ideia")
    assert len(fluxos) == 2, "Só a recarga explícita deve reconectar o chat"
    botao(pag, "Desfazer esta resposta").click()
    expect(pag.get_by_text("Alterações desfeitas").last).to_be_visible()


def andamento_do_pedido(browser):
    for en in [False, True]:
        p = janela(browser, 1280, primeira=True)
        idioma = "en" if en else "pt-BR"
        p.add_init_script(f"""localStorage.setItem('frameanything.locale', '{idioma}');
                              localStorage.setItem('frameanything.tour.v1', 'done');""")
        envios = []
        p.on("request", lambda r: envios.append(r.url) if r.method == "POST" and r.url.endswith("/studio/chat") else None)
        p.goto(BASE + "/#/", wait_until="domcontentloaded")
        botao(p, "New chat" if en else "Nova conversa").click()
        expect(p.locator(".st-amostras")).to_be_visible()
        campo = p.get_by_label("Message the assistant" if en else "Mensagem para a IA")
        texto = "Relógio em motion · QA"
        campo.fill(texto)
        campo.press("Enter")
        painel = p.locator(".st-andamento")
        expect(painel).to_contain_text("Preparing an action" if en else "Preparando uma ação")
        expect(p.locator(".st-etapa-titulo")).to_have_count(2)
        expect(p.locator(".st-trilha")).to_contain_text("4 skill searches" if en else "4 buscas de skills")
        expect(p.locator(".st-trilha")).to_contain_text("5 skill lookups" if en else "5 consultas a skills")
        expect(painel).to_contain_text("effects.md")
        p.reload(wait_until="domcontentloaded")
        expect(painel).to_contain_text("effects.md")
        p.evaluate("() => { const real = Date.now; Date.now = () => real() + 32000; }")
        expect(painel).to_have_attribute("data-estado", "espera")
        p.evaluate("() => { const real = Date.now; Date.now = () => real() + 600000; }")
        expect(painel).to_have_attribute("data-estado", "demora")
        expect(painel).to_contain_text("No recent updates" if en else "Sem atualizações recentes")
        p.locator(".st-etapa-titulo").last.click()
        expect(p.locator(".st-trilha time")).to_be_visible()
        for largura in [1280, 320]:
            p.set_viewport_size({"width": largura, "height": 840})
            auditar(p)
            captura(p, "andamento-" + idioma + "-" + str(largura))
        botao(p, "Stop request" if en else "Parar pedido").click()
        expect(painel).to_have_count(0)
        rever = botao(p, "Review request" if en else "Rever pedido")
        expect(rever).to_be_visible()
        campo.fill("Outro texto")
        expect(rever).to_have_count(0)
        campo.fill("")
        rever.click()
        expect(campo).to_have_value(texto)
        assert len(envios) == 1, "Parar, recarregar e rever nunca reenviam o pedido"
        p.close()
    print("Andamento, reconexão, espera e parada em inglês e português passaram.")


def captura(pag, nome):
    pasta = os.environ.get("ESTUDIO_CAPTURAS_TESTE")
    if pasta:
        pag.evaluate("() => document.fonts.ready")
        pag.screenshot(path=os.path.join(pasta, nome + ".png"), animations="disabled")


def cinetic_no_estudio(browser, largura):
    p = janela(browser, largura)
    abrir(p, "/")
    campo = p.get_by_label("Mensagem para a IA")
    campo.fill("Criar uma demonstração do editor.")
    botao(p, "Skills de vídeo").click()
    raiz = p.locator(".st-skills")
    expect(raiz.locator("[data-kit]")).to_have_count(2)
    captura(p, "skills-" + str(largura))
    auditar(p)
    botao(p, "Próxima").click()
    expect(raiz.locator(".st-skill-itens button")).to_have_count(3)
    expect(raiz.locator(".st-skill-itens button").first).to_be_focused()
    botao(p, "Anterior").click()
    expect(raiz.locator("[data-kit=cinetic-studio]")).to_be_focused()
    if largura <= 740:
        expect(raiz.locator(".st-skill-areas")).not_to_be_visible()
        p.get_by_label("Categoria da skill").select_option("remotion")
    else:
        expect(p.get_by_label("Categoria da skill")).not_to_be_visible()
        raiz.locator(".st-skill-areas button").filter(has_text="Remotion e React").click()
    expect(raiz.locator(".st-skill-itens button")).to_have_count(1)
    raiz.locator("[data-kit=cinetic]").click()
    expect(raiz.locator("h3")).to_have_text("Cinetic 2 · Remotion")
    botao(p, "Voltar à lista").click()
    botao(p, "Limpar filtros").click()
    p.get_by_label("Buscar skills").fill("lançamento")
    raiz.locator("[data-kit=cinetic-studio]").click()
    expect(botao(p, "Ver 3 estilos vinculados")).to_be_visible()
    expect(botao(p, "Inserir trecho")).not_to_be_visible()
    raiz.locator("summary").filter(has_text="Revisar o trecho").click()
    expect(botao(p, "Inserir trecho")).to_be_visible()
    raiz.locator("summary").filter(has_text="Revisar o trecho").click()
    raiz.locator(".st-skill-ficha").evaluate("el => el.scrollTop = 0")
    captura(p, "cinetic-" + str(largura))
    auditar(p)
    botao(p, "Gravar exemplo").click()
    gravador = p.locator("dialog.st-grv[open]")
    expect(gravador).to_contain_text("180 quadros a 30 fps")
    captura(p, "formatos-" + str(largura))
    gravador.get_by_role("button", name=re.compile("Feed · 4:5")).click()
    expect(botao(gravador, "Gravar 2 arquivos")).to_be_enabled()
    gravador.get_by_role("switch").click()
    expect(gravador.get_by_role("switch")).to_have_attribute("aria-checked", "false")
    auditar(p)
    p.keyboard.press("Escape")
    expect(gravador).to_have_count(0)
    expect(botao(p, "Gravar exemplo")).to_be_focused()
    p.get_by_label("Ler guia ou material").select_option(label="references/launch.md")
    expect(p.get_by_role("region", name="Conteúdo do material")).to_contain_text(re.compile("launch", re.I))
    p.get_by_label("Ler script").select_option(label="scripts/review.py")
    expect(p.get_by_role("region", name="Código do script")).to_contain_text("def edit_plan")
    botao(p, "Instruções").click()
    botao(p, "Ensaiar exemplo").click()
    ensaio = p.get_by_role("dialog", name="Ensaio de leitura")
    expect(ensaio).to_contain_text("Corte o silêncio.")
    captura(p, "ensaio-" + str(largura))
    auditar(p)
    botao(p, "Reproduzir ensaio").click()
    expect(ensaio.locator("input")).not_to_have_value("0")
    botao(p, "Pausar ensaio").click()
    ensaio.get_by_role("slider").press("End")
    expect(ensaio.locator(".st-ensaio-frase")).to_have_text("FrameAnything")
    ensaio.locator(".st-ensaio-lista button").nth(1).click()
    expect(ensaio.locator(".st-ensaio-frase")).to_have_text("Sem texto na tela")
    with p.expect_download() as arquivo:
        botao(p,"Baixar mapa de cortes").click()
    assert arquivo.value.suggested_filename == "edit.json"
    p.keyboard.press("Escape")
    expect(ensaio).to_have_count(0)
    expect(botao(p, "Ensaiar exemplo")).to_be_focused()
    botao(p, "Demonstração").click()
    seletor = raiz.locator(".st-cinetic-movimento select")
    seletor.select_option(label="Transferência de tinta")
    expect(raiz.get_by_text("Orientação para o roteiro")).to_be_visible()
    expect(raiz.locator(".st-cinetic-amostra")).to_have_count(0)
    seletor.select_option(label="Faixas em sequência")
    expect(raiz.locator(".st-cinetic-tela > div")).to_have_css("clip-path", re.compile("polygon"))
    captura(p, "movimento-" + str(largura))
    auditar(p)
    botao(p, "Ver movimento").click()
    expect(raiz.get_by_label("Examinar movimento")).to_have_value("100")
    expect(raiz.locator(".st-cinetic-tela > div")).to_have_css("clip-path", "none")
    botao(p, "Preparar pedido").click()
    expect(campo).to_have_value(re.compile("Criar uma demonstração do editor"))
    expect(campo).to_have_value(re.compile("cinetic-studio"))
    expect(campo).to_have_value(re.compile("Demonstração"))
    expect(campo).to_have_value(re.compile("Faixas em sequência"))
    botao(p, "Skills de vídeo").click()
    raiz.locator("[data-kit=cinetic-studio]").click()
    botao(p, "Ver 3 estilos vinculados").click()
    expect(p.locator(".st-estilo-item")).to_have_count(3)
    expect(p.get_by_role("searchbox",name="Buscar estilos")).to_have_value("cinetic-studio")
    abrir(p, "/configuracoes/instrucoes")
    p.get_by_text("Ver o texto adicionado automaticamente").click()
    expect(p.get_by_role("region", name="Índice enviado à IA")).to_contain_text("cinetic-studio")
    auditar(p)
    p.close()
    print("Cinetic, filtros, guia, ensaio, arquivo e rascunho passaram em", largura)


def criacao_pela_ia(browser):
    p=janela(browser,1440)
    abrir(p,"/")
    api=BASE+"/api/studio/chat/montagens"
    antes=p.request.get(api).json()
    campo=p.get_by_label("Mensagem para a IA")
    p.locator(".st-biblioteca-atalho").click()
    automaticas=p.get_by_role("switch",name="Deixar a IA escolher skills",exact=True)
    expect(automaticas).to_have_attribute("aria-checked","true")
    automaticas.click()
    botao(p,"Fechar biblioteca").click()
    campo.fill("Explique o que é um corte.")
    with p.expect_request(lambda r:r.url.endswith("/studio/chat") and r.method=="POST") as requisicao:
        campo.press("Enter")
    assert requisicao.value.post_data_json["skills"] == []
    expect(p.locator(".st-conv-msg")).to_have_count(2)
    expect(botao(p,"Reativar a escolha de skills pela IA")).to_have_count(0)
    campo.fill("Crie uma vinheta 2D de 5 s em 4:5 com um planeta")
    botao(p,"Enviar").click()
    expect(p.locator(".st-proposta")).to_contain_text("Em órbita")
    from qa_producao import conferir_referencias
    conferir_referencias(p, False)
    expect(p.locator(".st-trilha-tecnica")).to_have_count(0)
    expect(p.locator(".st-proposta-capa svg")).to_be_visible()
    botao(p,"Assistir").click()
    tempo=p.get_by_label("Tempo da prévia no chat")
    tempo.fill("2")
    expect(p.locator(".st-conferir [data-ok=true]")).to_have_count(3)
    captura(p,"vinheta")
    auditar(p)
    botao(p,"Editar no chat").click()
    expect(p.get_by_label("Nome da montagem")).to_have_value("Em órbita")
    expect(p.locator(".st-previa-resposta")).to_have_count(0)
    expect(botao(p,"Comparar")).to_be_disabled()
    botao(p,"Fechar montagem").click()
    botao(p,"Descartar rascunho").click()
    assert p.request.get(api).json()==antes
    limpar_conversa(p)

def briefing_visual(browser):
    p=janela(browser,1440)
    abrir(p,"/")
    campo=p.get_by_label("Mensagem para a IA")
    campo.fill("Mostre três opções de luz para o meu café")
    botao(p,"Enviar").click()
    expect(p.locator(".st-amostra-decisao")).to_have_count(3)
    botao(p,"Fim de tarde").hover()
    expect(p.locator(".st-amostra-decisao[data-rodar=true]")).to_have_count(0)
    p.emulate_media(reduced_motion="no-preference")
    p.reload(wait_until="domcontentloaded")
    botao(p,"Manhã fria").hover()
    expect(p.locator(".st-amostra-decisao[data-rodar=true]")).to_have_count(1)
    botao(p,"Fim de tarde").click()
    captura(p,"briefing")
    auditar(p)
    p.set_viewport_size({"width":390,"height":844})
    expect(p.locator("aside.st-historico")).to_have_count(0)
    expect(p.locator(".st-hist-gatilho")).to_be_visible()
    captura(p,"briefing-celular")
    alvos_do_chat(p)
    auditar(p)
    botao(p,"Continuar").click()
    botao(p,"Pela direita").press("Space")
    botao(p,"Enviar respostas").click()
    expect(p.locator(".st-conv-msg")).to_have_count(4)
    expect(p.locator(".st-conv-msg[data-dono=true]").last).to_contain_text("Fim de tarde")
    limpar_conversa(p)


def montagem_estreita(browser, largura):
    p=janela(browser,largura)
    abrir(p,"/")
    campo=p.get_by_label("Mensagem para a IA")
    expect(p.locator(".st-dot[data-pronta=true]")).to_be_visible()
    campo.fill("Uma vinheta 2D de 5 s em 9:16")
    captura(p,"inicio-"+str(largura))
    if largura<=600:
        alvos_do_chat(p)
    botao(p,"Montar vídeo").click()
    expect(botao(p,"Nova animação 2D")).to_be_visible()
    if largura<=600:
        alvos_do_chat(p)
    auditar(p)
    botao(p,"Nova animação 2D").click()
    mesa = p.locator(".st-mesa-chat")
    expect(mesa.locator(".st-monitor-chat")).to_be_visible()
    botao(p,"Avião de papel").click()
    tempo = p.get_by_label("Tempo da prévia no chat")
    tempo.fill("4.1")
    botao(p,"Marcar uma região").click()
    expect(p.locator(".st-marcar-quadro")).to_be_in_viewport(ratio=.98)
    r=p.locator(".st-marcar-quadro").bounding_box()
    x, y, w, h = r['x'],r['y'],r['width'],r['height']
    assert w>70 and h>130 and abs(w/h-.5625)<.01,r
    p.mouse.move(x+w*.25,y+h*.15)
    p.mouse.down()
    p.mouse.move(x+w*.70,y+h*.33,steps=6)
    p.mouse.up()
    captura(p,"gesto-"+str(largura))
    expect(p.locator(".st-ponto-video[data-retangulo=true]")).to_be_visible()
    captura(p,"regiao-"+str(largura))
    auditar(p)
    if largura<=600:
        alvos_do_chat(p)
    botao(p,"Legendar aqui").click()
    legenda=p.get_by_label("Legenda da cena")
    expect(legenda).to_be_focused()
    legenda.fill("Vamos voar")
    expect(mesa.locator(".st-cena-legenda")).to_contain_text("Vamos voar")
    botao(p,"Pedir à IA").click()
    expect(campo).to_be_focused()
    expect(campo).to_have_value("Uma vinheta 2D de 5 s em 9:16")
    expect(p.locator(".st-alvo-quadro")).to_contain_text("Região")
    captura(p,"conversa-"+str(largura))
    auditar(p)
    if largura<=600:
        alvos_do_chat(p)
    botao(p,"Montagem").click()
    expect(legenda).to_have_value("Vamos voar")
    botao(p,"Fechar montagem").click()
    botao(p,"Descartar rascunho").click()
    expect(campo).to_have_value("Uma vinheta 2D de 5 s em 9:16")
    p.close()


def arquivos_da_montagem(browser):
    import io
    import wave
    pag=janela(browser,1366)
    abrir(pag,"/")
    foto=pag.locator(".st-cartao-desenho").first.screenshot()
    anexo=pag.locator(".st-compositor [type=file]")
    anexo.set_input_files("motion_pacotes/_vitrine/code2mp4.organic.mp4")
    mesa=pag.locator(".st-mesa-chat")
    expect(mesa.locator("video")).to_be_visible()
    pag.wait_for_function("() => document.querySelector('.st-mesa-chat video')?.readyState>=2")
    assert pag.locator(".st-cena-visor").evaluate("el=>!!el.querySelector('video').src.startsWith('blob:')")
    dados=pag.evaluate_handle("""() => {
        const dt=new DataTransfer();
        return dt;
    }""")
    pag.evaluate("""([d,a]) => d.items.add(new File([new Uint8Array(a)],'imagem.png',{type:'image/png'})) && null""",[dados,list(foto)])
    pag.locator(".st-compositor").dispatch_event("drop", {"dataTransfer":dados})
    expect(mesa.locator(".st-planos-tempo button")).to_have_count(2)
    expect(mesa.locator("img.st-cena-midia")).to_be_visible()
    som=io.BytesIO()
    with wave.open(som, "wb") as arquivo:
        arquivo.setnchannels(1)
        arquivo.setsampwidth(2)
        arquivo.setframerate(8000)
        arquivo.writeframes(bytes(16000))
    anexo.set_input_files({"name":"exemplo.wav","mimeType":"audio/wav","buffer":som.getvalue()})
    escutar=botao(pag,"Ouvir trilha e clipes")
    escutar.click()
    expect(mesa.locator("audio")).to_have_count(1)
    botao(pag,"Vídeo").click()
    expect(mesa).to_contain_text("exemplo.wav")
    pag.get_by_label("Duração total em segundos",exact=True).fill("6")
    pag.get_by_label("Duração total em segundos",exact=True).press("Enter")
    expect(pag.get_by_label("Tempo da prévia no chat")).to_have_attribute("max","6")
    auditar(pag)
    botao(pag,"Aplicar").click()
    expect(mesa).to_contain_text("salvo na campanha")
    codigo=mesa.locator(".st-cabecalho-mesa .st-mono").inner_text()
    botao(pag,"Fechar montagem").click()
    pag.reload(wait_until="domcontentloaded")
    botao(pag,"Montar vídeo").click()
    pag.get_by_label("Buscar vídeos e ferramentas").fill(codigo)
    pag.locator(".st-itens-escolha button").first.click()
    expect(mesa.locator("video")).to_be_visible()
    pag.get_by_label("Tempo da prévia no chat").fill("5.9")
    expect(mesa.locator("img.st-cena-midia")).to_be_visible()
    botao(pag,"Vídeo").click()
    expect(mesa).to_contain_text("exemplo.wav")
    botao(pag,"Fechar montagem").click()
    pag.close()
    print("Vídeo, imagem por arrasto, áudio local e reabertura passaram.")


def montagem_no_chat(browser):
    pag = janela(browser, 1512)
    pag.set_viewport_size({"width": 1512, "height": 944})
    abrir(pag, "/")
    campo = pag.get_by_label("Mensagem para a IA")
    api = BASE + "/api/studio/chat/montagens"
    antes = pag.request.get(api).json()
    expect(pag.locator(".st-dot[data-pronta=true]")).to_be_visible()
    captura(pag, "inicio")
    campo.fill("Quero uma animação 2D de 4 segundos no formato 9:16")
    botao(pag, "Ajustar duração de 4 s").click()
    pag.get_by_label("Duração solicitada em segundos").fill("5")
    botao(pag, "Confirmar duração").click()
    pag.get_by_label("Formato do pedido").select_option("4:5")
    pag.get_by_label("Técnica do pedido").select_option("3D")
    expect(campo).to_have_value("Quero uma animação 3D de 5 s no formato 4:5")
    pag.get_by_label("Formato do pedido").select_option("9:16")
    pag.get_by_label("Técnica do pedido").select_option("2D")
    abrir_menu_contexto(pag)
    captura(pag, "pedido")
    pag.keyboard.press("Escape")
    pag.keyboard.press("Control+k")
    campo_busca = pag.get_by_label("Buscar vídeos e ferramentas")
    expect(campo_busca).to_be_focused()
    campo_busca.fill("ad-03")
    expect(pag.locator(".st-itens-escolha button")).to_have_count(1)
    campo_busca.fill("")
    captura(pag, "seletor")
    auditar(pag)
    botao(pag, "Nova animação 2D").click()
    mesa = pag.locator(".st-mesa-chat")
    expect(mesa.locator(".st-desenho").first).to_be_visible()
    pag.get_by_label("Nome da montagem").fill("Pausa para o café")
    expect(botao(pag, "Aprovar")).to_be_enabled()
    botao(pag, "Reproduzir prévia").click()
    expect(botao(pag, "Pausar prévia")).to_be_visible()
    botao(pag, "Pausar prévia").click()
    tempo = pag.get_by_label("Tempo da prévia no chat")
    tempo.fill("3.2")
    expect(tempo).to_have_value("3.2")
    visor = mesa.locator(".st-recorte")
    rect = visor.bounding_box()
    captura(pag, "montagem")
    assert rect["height"] > 250 and abs(rect["width"]/rect["height"] - .5625)<.01, rect
    auditar(pag)
    botao(pag, "Marcar uma região").click()
    alvo = pag.locator(".st-marcar-quadro")
    expect(alvo).to_be_focused()
    alvo.press("Shift+ArrowRight")
    alvo.press("Enter")
    expect(pag.locator(".st-alvo-quadro")).to_contain_text("Região 60% × 50%")
    botao(pag, "Pedir à IA").click()
    expect(campo).to_be_focused()
    campo.fill("Coloque o preço aqui em 2D e mantenha o vídeo de 5 segundos em 9:16.")
    captura(pag, "marcacao")
    botao(pag, "Enviar").click()
    expect(botao(pag, "Comparar proposta")).to_be_visible()
    expect(pag.locator(".st-trilha")).to_contain_text("2 consultas")
    expect(pag.locator(".st-texto-formatado table td").last).to_have_text("Elástico")
    expect(pag.locator(".st-texto-formatado li")).to_have_count(2)
    expect(pag.locator(".st-texto-formatado strong")).to_have_text("Café por R$ 12")
    assert pag.request.get(api).json() == antes
    botao(pag, "Comparar proposta").click()
    divisor = pag.get_by_label("Comparar antes e depois")
    expect(divisor).to_be_visible()
    divisor.fill("37")
    expect(divisor).to_have_value("37")
    expect(botao(pag, "Aprovar")).to_be_disabled()
    expect(mesa.locator(".st-cena-legenda span").first).to_have_text("Café por R$ 12")
    captura(pag, "comparacao")
    botao(pag,"Manter anterior").click()
    expect(divisor).not_to_be_visible()
    expect(botao(pag,"Aprovar")).to_be_enabled()
    botao(pag,"Comparar proposta").click()
    expect(divisor).to_be_visible()
    botao(pag, "Rever pedido").click()
    captura(pag, "conferencia")
    auditar(pag)
    botao(pag, "Ajustar ao pedido").click()
    expect(mesa.locator(".st-conferir")).to_contain_text("Confere")
    expect(botao(pag, "Aprovar")).to_be_enabled()
    expect(tempo).to_have_attribute("max","5")
    botao(pag, "Ver nova").click()
    botao(pag, "Cena").click()
    mesa.locator("summary").filter(has_text="Texto e posição").click()
    tempo.fill("2.5")
    botao(pag,"Começar no cursor").click()
    tempo.fill("2.4")
    expect(mesa.locator(".st-cena-legenda")).to_have_count(0)
    tempo.fill("3.6")
    expect(mesa.locator(".st-cena-legenda")).to_be_visible()
    mesa.locator("summary").filter(has_text="Texto e posição").click()
    botao(pag, "Duplicar cena").click()
    expect(mesa.locator(".st-planos-tempo button")).to_have_count(2)
    botao(pag, "Mover cena para trás").click()
    botao(pag, "Remover cena").click()
    botao(pag, "Desfazer edição").click()
    expect(mesa.locator(".st-planos-tempo button")).to_have_count(2)
    botao(pag, "Refazer edição").click()
    expect(mesa.locator(".st-planos-tempo button")).to_have_count(1)
    botao(pag, "Fechar montagem").click()
    botao(pag, "Continuar editando").click()
    pag.reload(wait_until="domcontentloaded")
    expect(pag.get_by_label("Nome da montagem")).to_have_value("Pausa para o café")
    expect(pag.get_by_label("Legenda da cena")).to_have_value("Café por R$ 12")
    assert pag.request.get(api).json() == antes
    botao(pag, "Aprovar").click()
    expect(botao(pag, "Aprovado")).to_be_visible()
    tempo.fill("3.7")
    botao(pag, "Vídeo").click()
    expect(mesa.locator(".st-conferir [data-ok=true]")).to_have_count(3)
    botao(pag, "Ensaiar roteiro").click()
    pag.locator(".st-ensaio-lista button").first.click()
    botao(pag, "Ir à cena 1").click()
    expect(pag.locator(".st-ensaio")).to_have_count(0)
    expect(mesa.locator(".st-cena-legenda")).to_be_visible()
    captura(pag,"aprovado")
    botao(pag,"Cena").click()
    videos = pag.request.get(api).json()
    assert len(videos) == len(antes)+1
    salvo = videos[0]
    assert salvo["segundos"]==5 and salvo["formato"]=="9:16" and salvo["aprovadaEm"]
    atual = api + "/" + salvo["id"]
    plano = pag.request.get(atual).json()["plano"]
    cena = plano["cenas"][0]
    assert cena["legendaX"]==60 and cena["legendaY"]==50 and cena["efeito"]=="elastico"
    assert cena["legendaInicio"]==50
    # O mesmo vídeo reaparece na campanha e transita pelos dois editores
    # sem abrir outra versão, importar material da demonstração ou perder texto.
    outra = janela(browser, 1280)
    abrir(outra, "/campanhas")
    cartaz = outra.get_by_test_id("variation-card-" + salvo["code"])
    expect(cartaz).to_contain_text("Montagem aprovada")
    expect(cartaz.locator(".st-cartaz-desenho")).to_be_visible()
    auditar(outra)
    botao(outra, "Abrir " + salvo["code"] + " no Editor").click()
    seletor = outra.get_by_label("Trocar variação aberta no editor")
    expect(seletor).to_have_value(salvo["id"])
    expect(outra.locator(".st-editor .st-cena-traco").first).to_be_visible()
    expect(outra.locator(".st-cenas-cabecalho")).to_contain_text("1 cena ·")
    botao(outra, "Ensaiar roteiro").click()
    outra.locator(".st-ensaio input").press("End")
    expect(outra.locator(".st-ensaio-frase")).to_have_text("Café por R$ 12")
    botao(outra, "Ir à cena 1").click()
    expect(outra.locator(".st-editor .st-cena-legenda").first).to_be_visible()
    expect(outra.get_by_role("combobox", name="Desenho 2D", exact=True)).to_have_value(cena["desenho"])
    expect(botao(outra, "Exemplo")).to_have_count(0)
    acabamento(outra, "montagem")
    auditar(outra)
    captura(outra,"editor-aprovado")
    botao(outra, "Editar no chat").click()
    expect(outra.get_by_label("Nome da montagem")).to_have_value("Pausa para o café")
    expect(outra.get_by_label("Legenda da cena")).to_have_value("Café por R$ 12")
    expect(botao(outra,"Aprovado")).to_be_visible()
    botao(outra,"Abrir no editor").click()
    expect(seletor).to_have_value(salvo["id"])
    expect(outra.locator(".st-mesa-chat")).to_have_count(0)
    assert pag.request.get(atual).json()["plano"] == plano
    outra.goto(BASE + "/#/", wait_until="domcontentloaded")
    botao(outra, "Comparar proposta").click()
    expect(outra.locator(".st-mesa-chat .st-cena-traco")).to_have_count(2)
    botao(outra,"Manter anterior").click()
    expect(outra.get_by_label("Nome da montagem")).to_have_value("Pausa para o café")
    expect(outra.get_by_label("Tempo da prévia no chat")).to_have_attribute("max","5")
    outra.get_by_label("Nome da montagem").fill("Outro rascunho")
    botao(outra,"Comparar proposta").click()
    botao(outra,"Continuar editando").click()
    expect(outra.get_by_label("Nome da montagem")).to_have_value("Outro rascunho")
    outra.close()
    pag.get_by_label("Legenda da cena").fill("Segunda versão")
    botao(pag, "Aplicar").click()
    expect(mesa).to_contain_text("salvo na campanha")
    assert not pag.request.get(atual).json()["aprovadaEm"]
    botao(pag, "Versões da montagem").click()
    botao_versao = pag.locator(".st-versoes button").last
    expect(botao_versao).to_contain_text("Substituída")
    botao_versao.click()
    expect(divisor).to_be_visible()
    expect(pag.get_by_label("Legenda da cena")).to_have_value("Café por R$ 12")
    botao(pag, "Ver nova").click()
    tempo.fill("4.2")
    botao(pag, "Visual").click()
    pag.get_by_label("Cinematografia",exact=True).fill("52")
    pag.get_by_label("Naturalidade",exact=True).fill("15")
    pag.get_by_label("Efeitos sonoros",exact=True).fill("25")
    botao(pag,"Ouvir trilha e clipes").click()
    expect(botao(pag,"Ouvir trilha e clipes")).to_have_attribute("aria-pressed","true")
    botao(pag,"Recomeçar prévia").click()
    botao(pag,"Reproduzir prévia").click()
    botao(pag,"Pausar prévia").click()
    botao(pag,"Ouvir trilha e clipes").click()
    tempo.fill("4.2")
    mesa.locator(".st-rolar-controles").evaluate("el=>el.scrollTo(0,0)")
    botao(pag, "DNA visual").click()
    expect(pag.locator(".st-dialogo-dna")).to_be_visible()
    ref = pag.locator(".st-dialogo-dna input[type=file]")
    ref.set_input_files("motion_pacotes/_vitrine/code2mp4.organic.mp4")
    expect(pag.locator(".st-leitura-visual")).to_contain_text("quadros", timeout=15000)
    expect(pag.locator(".st-leitura-visual")).to_contain_text("Batida musical")
    pag.get_by_label("Nome do estilo").fill("Café dourado")
    botao(pag, "Salvar estilo").click()
    expect(pag.locator(".st-lista-dna")).to_contain_text("Café dourado")
    captura(pag, "dna")
    auditar(pag)
    botao(pag, "Usar no rascunho").click()
    expect(pag.locator(".st-dialogo-dna")).to_have_count(0)
    botao(pag, "Desfazer edição").click()
    captura(pag, "visual")
    botao(pag,"Estilos").click()
    colecao=pag.locator(".st-dialogo-estilos-chat")
    expect(colecao.locator(".st-colecao-chat article")).to_have_count(39)
    expect(colecao.locator("video")).to_have_count(0)
    # Os 39 estilos têm amostra pública e capa pronta.
    # Revele de fato a coleção distribuída antes de exigir a carga sob demanda.
    motion = botao(colecao, "Motion · 18")
    motion.click()
    capas = colecao.locator(".st-colecao-chat .st-capa-receita")
    expect(capas).to_have_count(18)
    expect(capas.first).to_have_attribute("data-pronta", "sim", timeout=18000)
    assert colecao.locator("img[src]").count() < 18
    for indice in range(10):
        capa = capas.nth(indice)
        capa.scroll_into_view_if_needed()
        expect(capa).to_have_attribute("data-pronta", "sim", timeout=18000)
        assert capa.evaluate("i=>i.naturalWidth>0")
    assert colecao.locator("img[src]:not([data-pronta])").count()<=2
    captura(pag,"estilos-chat")
    auditar(pag)
    motion.click()
    colecao.get_by_label("Buscar estilo").fill("sistema em")
    expect(colecao.locator(".st-colecao-chat article")).to_have_count(1)
    with pag.expect_response("**/chat/prever-estilo",timeout=4000) as previa:
        botao(pag,"Experimentar Sistema em ação").click()
    assert previa.value.ok, previa.value.status
    assert previa.value.json()["nome"]=="Sistema em ação"
    expect(colecao).to_have_count(0)
    expect(pag.locator(".st-aviso-edicao")).to_contain_text("Sistema em ação")
    expect(divisor).to_be_visible()
    expect(tempo).to_have_attribute("max","5")
    botao(pag,"Manter anterior").click()
    expect(divisor).not_to_be_visible()
    botao(pag, "DNA visual").click()
    pag.locator(".st-lista-dna button").first.click()
    expect(pag.locator(".st-amostra-dna")).to_contain_text("Café dourado")
    botao(pag, "Usar no rascunho").click()
    expect(pag.get_by_label("Cinematografia",exact=True)).to_have_value("52")
    botao(pag, "Fechar montagem").click()
    botao(pag, "Descartar rascunho").click()
    expect(mesa).to_have_count(0)
    limpar_conversa(pag)
    print("Montagem no chat, proposta isolada, revisão, aprovação, histórico e DNA visual passaram.")


def menus_da_conversa(browser, largura):
    pag = janela(browser, largura)
    abrir(pag, "/ads/higgsfield")
    modo = pag.get_by_label("Modo da conversa")
    if not modo.is_visible():
        pag.locator(".studio-topbar [aria-controls='st-conversa']").click()
    expect(modo).to_be_enabled()

    def conferir(menu, nome):
        if not menu.evaluate("s=>CSS.supports('appearance:base-select')"):
            return
        assert menu.evaluate("s=>getComputedStyle(s,'::picker(select)').appearance") == "base-select"
        menu.click(force=True)
        pag.wait_for_function("nome=>document.querySelector('[aria-label=\"'+nome+'\"]').matches(':open')", arg=menu.get_attribute("aria-label"))
        assert menu.evaluate("""s=>[...s.options].every(e=>{
            const b=e.getBoundingClientRect();
            return b.height>=32 && b.x>=0 && b.y>=0 && b.right<=innerWidth+1 && b.bottom<=innerHeight+1
        })""")
        captura(pag, nome + "-" + str(largura))
        pag.keyboard.press("Escape")
        expect(menu).to_be_visible()
        assert not menu.evaluate("s=>s.matches(':open')")
    conferir(modo, "modo")
    pag.locator(".st-modelo-gatilho").click()
    seletor = pag.locator("#st-lista-modelos")
    expect(seletor).to_be_visible()
    conta = seletor.get_by_role("radiogroup", name="Filtrar por conta")
    expect(conta).to_be_visible()
    expect(conta.get_by_role("radio")).not_to_have_count(1)
    assert conta.evaluate("""(el, largura) => {
        const minimo = largura <= 600 ? 43.9 : 38;
        const itens = [...el.querySelectorAll('.st-marca')];
        return itens.length >= 2 && itens.every(e => {
            const b = e.getBoundingClientRect();
            return b.width >= minimo && b.height >= minimo && b.x >= 0 && b.y >= 0 &&
                b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1;
        });
    }""", largura)
    assert seletor.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    expect(botao(seletor, "Concluir")).to_be_visible()
    captura(pag, "contas-" + str(largura))
    pag.keyboard.press("Escape")
    expect(conta).to_be_hidden()
    expect(seletor).to_be_hidden()
    pag.close()


def seletor_unificado(browser):
    """Regressão FA-17: seletor único de conta, modelo, esforço e permissão em pt-BR e en."""
    textos_por_idioma = {
        "pt-BR": {
            "busca": "Pesquisar modelos",
            "contas": "Filtrar por conta",
            "todas": "Todas as contas",
            "favoritos": "Favoritos",
            "concluir": "Concluir",
            "ajustes": "Ajustes da resposta",
            "raciocinio": "Raciocínio",
            "permissoes": "Permissão no estúdio",
            "editar": "Editar campanha",
            "leitura": "Somente leitura",
            "provedores": "Provedores",
            "adicionar": "Adicionar conta",
            "favoritar": "Favoritar ",
            "remover_favorito": "Remover dos favoritos ",
            "em": " em ",
            "sem_favoritos": "Use a estrela ao lado do modelo para adicioná-lo aqui.",
            "mensagem": "Mensagem para a IA",
            "enviar": "Enviar",
            "nova_conversa": "Nova conversa",
        },
        "en": {
            "busca": "Search models",
            "contas": "Filter by account",
            "todas": "All accounts",
            "favoritos": "Favorites",
            "concluir": "Done",
            "ajustes": "Response settings",
            "raciocinio": "Reasoning",
            "permissoes": "Studio permissions",
            "editar": "Edit campaign",
            "leitura": "Read only",
            "provedores": "Providers",
            "adicionar": "Add account",
            "favoritar": "Favorite ",
            "remover_favorito": "Remove from favorites ",
            "em": " in ",
            "sem_favoritos": "Select the star next to a model to add it here.",
            "mensagem": "Message the assistant",
            "enviar": "Send",
            "nova_conversa": "New chat",
        },
    }

    for idioma in ["pt-BR", "en"]:
        t = textos_por_idioma[idioma]
        for largura, altura in [(1280, 840), (390, 844), (320, 690)]:
            p = janela(browser, largura, primeira=True)
            p.set_viewport_size({"width": largura, "height": altura})
            p.add_init_script(f"""localStorage.setItem('frameanything.locale', '{idioma}');
                                  localStorage.setItem('frameanything.tour.v1', 'done');""")
            pedidos = []
            p.on("request", lambda r: pedidos.append(r.post_data_json)
                 if r.url.endswith("/studio/chat") and r.method == "POST" else None)
            p.goto(BASE + "/#/", wait_until="domcontentloaded")
            expect(p.locator("html")).to_have_attribute("lang", idioma)
            expect(p.locator(".st-dot[data-pronta=true]")).to_be_visible()
            botao(p, t["nova_conversa"]).click()
            expect(p.locator(".st-conv-vazia")).to_be_visible()

            codex_modelos = p.request.get(BASE + "/api/studio/ias/codex/modelos").json()["modelos"]
            claude_modelos = p.request.get(BASE + "/api/studio/ias/claude/modelos").json()["modelos"]
            assert codex_modelos and claude_modelos, (codex_modelos, claude_modelos)
            codex_modelo, claude_modelo = codex_modelos[0], claude_modelos[0]
            assert codex_modelo["esforcos"], codex_modelo

            # Uma única janela unificada sem botão separado de esforço nem <select> interno.
            expect(p.locator(".st-modelo-compositor [popovertarget]")).to_have_count(1)
            expect(p.locator(".st-resposta-gatilho, .st-ajustes-resposta")).to_have_count(0)
            gatilho = p.locator(".st-modelo-gatilho")
            expect(gatilho).to_be_visible()
            expect(gatilho).to_be_enabled()
            gatilho.click()

            seletor = p.locator("#st-lista-modelos")
            expect(seletor).to_be_visible()
            expect(seletor).to_have_attribute("role", "dialog")
            expect(seletor).to_have_attribute("popover", "auto")
            if idioma == "en":
                expect(seletor).to_have_attribute("aria-label", "Model and reasoning")
            else:
                assert (seletor.get_attribute("aria-label") or "").strip(), "Falta aria-label no diálogo do seletor"
            expect(seletor.locator("select")).to_have_count(0)

            pesquisa = seletor.get_by_role("combobox", name=t["busca"])
            expect(pesquisa).to_be_focused()
            expect(seletor.locator("#st-resultados-ia")).to_have_attribute("aria-busy", "false")
            opcoes = seletor.locator(".st-opcao-modelo")
            expect(opcoes.first).to_be_visible()
            assert opcoes.count() >= 3, opcoes.count()
            expect(seletor.locator(".st-modelo-auto")).to_have_attribute("aria-pressed", "true")

            marcas_col = seletor.locator(".st-marcas")
            modelos_col = seletor.locator(".st-seletor-modelos")
            ajustes = seletor.get_by_role("region", name=t["ajustes"])
            expect(marcas_col).to_be_visible()
            expect(modelos_col).to_be_visible()
            expect(ajustes).to_be_visible()
            expect(ajustes.locator(".st-ajustes-vazio")).to_be_visible()

            bm, bmod, baj = marcas_col.bounding_box(), modelos_col.bounding_box(), ajustes.bounding_box()
            assert bm and bmod and baj, (idioma, largura, bm, bmod, baj)
            if largura >= 560:
                expect(seletor).to_have_attribute("data-layout", "lado")
                assert bmod["x"] >= bm["x"] + bm["width"] - 1, (bm, bmod)
                assert baj["x"] >= bmod["x"] + bmod["width"] - 1, (bmod, baj)
                assert abs(bm["y"] - bmod["y"]) <= 2 and abs(bmod["y"] - baj["y"]) <= 2, (bm, bmod, baj)
            else:
                expect(seletor).to_have_attribute("data-layout", "pilha")
                assert bmod["x"] >= bm["x"] + bm["width"] - 1, (bm, bmod)
                assert baj["x"] >= bm["x"] + bm["width"] - 1, (bm, baj)
                assert baj["y"] >= bmod["y"] + bmod["height"] - 1, (bmod, baj)
                assert abs(baj["x"] - bmod["x"]) <= 2, (bmod, baj)

            # Coluna esquerda: marcas SVG acessíveis + navegação por teclado no radiogroup.
            grupo_contas = seletor.get_by_role("radiogroup", name=t["contas"])
            expect(grupo_contas).to_be_visible()
            todas_radio = grupo_contas.get_by_role("radio", name=t["todas"], exact=True)
            fav_radio = grupo_contas.get_by_role("radio", name=t["favoritos"], exact=True)
            codex_radio = grupo_contas.get_by_role("radio", name="Codex", exact=True)
            claude_radio = grupo_contas.get_by_role("radio", name="Claude", exact=True)
            gemini_radio = grupo_contas.get_by_role("radio", name="Antigravity", exact=True)
            expect(todas_radio).to_be_checked()
            for radio in [fav_radio, codex_radio, claude_radio, gemini_radio]:
                expect(radio).to_be_visible()
            assert grupo_contas.evaluate("""el => {
                const itens = [...el.querySelectorAll('.st-marca')];
                return itens.length >= 5 && itens.every(m => {
                    const r = m.querySelector('input[type=radio]');
                    const svg = m.querySelector('svg');
                    const img = m.querySelector('img');
                    return !!(r && r.getAttribute('aria-label') && (svg || (img && img.complete && img.naturalWidth > 0)));
                }) && ['Codex', 'Claude'].every(nome => {
                    const r = el.querySelector(`input[aria-label="${nome}"]`);
                    return !!(r && r.closest('.st-marca')?.querySelector('svg'));
                });
            }"""), (idioma, largura)
            expect(seletor.get_by_role("button", name=t["provedores"], exact=True)).to_be_visible()
            expect(seletor.get_by_role("button", name=t["adicionar"], exact=True)).to_be_visible()

            claude_radio.click()
            expect(claude_radio).to_be_checked()
            expect(seletor).to_be_visible()
            expect(opcoes).to_have_count(len(claude_modelos))
            expect(opcoes.first).to_contain_text(claude_modelo["nome"])

            claude_radio.focus()
            p.keyboard.press("ArrowUp")
            expect(codex_radio).to_be_focused()
            expect(codex_radio).to_be_checked()
            expect(opcoes).to_have_count(len(codex_modelos))
            expect(opcoes.first).to_contain_text(codex_modelo["nome"])

            todas_radio.click()
            expect(todas_radio).to_be_checked()
            assert opcoes.count() >= 3

            # Teclado na busca, grade [role=gridcell] e atalhos Ctrl+número sem fechar a janela.
            pesquisa.focus()
            expect(pesquisa).to_have_attribute("aria-activedescendant", "st-modelo-0")
            pesquisa.press("ArrowDown")
            expect(pesquisa).to_have_attribute("aria-activedescendant", "st-modelo-1")
            expect(seletor.locator(".st-modelo-linha").nth(1)).to_have_attribute("data-foco", "true")
            pesquisa.press("ArrowUp")
            expect(pesquisa).to_have_attribute("aria-activedescendant", "st-modelo-0")
            pesquisa.press("Enter")
            expect(seletor).to_be_visible()
            expect(opcoes.first).to_have_attribute("aria-pressed", "true")

            fav_botoes = seletor.locator(".st-modelo-favorito")
            opcoes.first.focus()
            p.keyboard.press("ArrowRight")
            expect(fav_botoes.first).to_be_focused()
            p.keyboard.press("ArrowDown")
            expect(fav_botoes.nth(1)).to_be_focused()
            p.keyboard.press("ArrowLeft")
            expect(opcoes.nth(1)).to_be_focused()

            if largura > 480:
                expect(seletor.locator(".st-modelo-linha kbd").first).to_be_visible()
            p.keyboard.press("Control+2")
            expect(seletor).to_be_visible()
            expect(opcoes.nth(1)).to_have_attribute("aria-pressed", "true")
            p.keyboard.press("Control+1")
            expect(seletor).to_be_visible()
            expect(opcoes.first).to_have_attribute("aria-pressed", "true")

            # Favoritos: marcar, filtrar, limpar e remarcar dentro da mesma janela.
            fav_codex = fav_botoes.first
            expect(fav_codex).to_have_attribute("aria-pressed", "false")
            expect(fav_codex).to_have_attribute("aria-label", t["favoritar"] + codex_modelo["nome"] + t["em"] + "Codex")
            fav_codex.click()
            expect(seletor).to_be_visible()
            expect(fav_codex).to_have_attribute("aria-pressed", "true")
            expect(fav_codex).to_have_attribute("aria-label", t["remover_favorito"] + codex_modelo["nome"] + t["em"] + "Codex")
            fav_radio.click()
            expect(seletor).to_be_visible()
            expect(opcoes).to_have_count(1)
            expect(opcoes.first).to_contain_text(codex_modelo["nome"])
            seletor.locator(".st-modelo-favorito").first.click()
            expect(seletor).to_be_visible()
            expect(seletor.locator(".st-modelos-vazio")).to_contain_text(t["sem_favoritos"])
            todas_radio.click()
            fav_botoes.first.click()
            expect(fav_botoes.first).to_have_attribute("aria-pressed", "true")

            # Esforço suportado e controle de permissão no mesmo seletor.
            expect(ajustes.locator(".st-ajustes-modelo")).to_contain_text(codex_modelo["nome"])
            expect(ajustes.get_by_role("heading", name=t["raciocinio"])).to_be_visible()
            grupo_esforco = ajustes.get_by_role("radiogroup", name=t["raciocinio"])
            expect(grupo_esforco).to_be_visible()
            radios_esforco = grupo_esforco.locator('input[name="st-esforco"]')
            valores_esforco = radios_esforco.evaluate_all("els => els.map(e => e.value)")
            assert valores_esforco == ["", *codex_modelo["esforcos"]], (valores_esforco, codex_modelo["esforcos"])
            expect(radios_esforco.first).to_be_checked()
            radios_esforco.first.focus()
            p.keyboard.press("ArrowDown")
            expect(radios_esforco.nth(1)).to_be_checked()
            expect(seletor).to_be_visible()
            alvo_esforco = codex_modelo["esforcos"][-1]
            radio_alvo = grupo_esforco.locator(f'input[name="st-esforco"][value="{alvo_esforco}"]')
            radio_alvo.check()
            expect(radio_alvo).to_be_checked()
            expect(seletor).to_be_visible()

            permissoes = ajustes.get_by_role("group", name=t["permissoes"])
            expect(permissoes).to_be_visible()
            btn_editar = botao(permissoes, t["editar"])
            btn_leitura = botao(permissoes, t["leitura"])
            expect(btn_editar).to_have_attribute("aria-pressed", "true")
            expect(btn_leitura).to_have_attribute("aria-pressed", "false")
            btn_leitura.click()
            expect(btn_leitura).to_have_attribute("aria-pressed", "true")
            expect(btn_editar).to_have_attribute("aria-pressed", "false")
            expect(seletor).to_be_visible()
            expect(seletor.locator(".st-modelo-auto")).to_have_count(0)

            concluir = botao(seletor, t["concluir"])
            expect(concluir).to_be_visible()
            problemas = seletor.evaluate("""(el, info) => {
                const erros = [];
                const vpW = window.innerWidth, vpH = window.innerHeight;
                if (document.documentElement.scrollWidth > vpW) {
                    erros.push(`pagina scrollWidth=${document.documentElement.scrollWidth} > ${vpW}`);
                }
                const caixa = el.getBoundingClientRect();
                if (caixa.left < -1 || caixa.top < -1 || caixa.right > vpW + 1 || caixa.bottom > vpH + 1) {
                    erros.push(`popover fora da tela: ${JSON.stringify(caixa)}`);
                }
                const recipientes = [el, ...el.querySelectorAll('.st-seletor-corpo, .st-marcas, .st-marcas-lista, .st-seletor-modelos, .st-modelos-rolagem, .st-seletor-ajustes, footer')];
                for (const r of recipientes) {
                    if (r.checkVisibility() && r.scrollWidth > r.clientWidth + 1) {
                        erros.push(`estouro horizontal em ${r.className || r.tagName}: ${r.scrollWidth} > ${r.clientWidth}`);
                    }
                }
                const btnConcluir = el.querySelector('footer button');
                const bc = btnConcluir?.getBoundingClientRect();
                if (!btnConcluir || !btnConcluir.checkVisibility() || !bc || bc.width < 40 || bc.height < 28 ||
                    bc.top < caixa.top - 1 || bc.bottom > caixa.bottom + 1 ||
                    bc.left < caixa.left - 1 || bc.right > caixa.right + 1 ||
                    bc.bottom > vpH + 1 || bc.right > vpW + 1) {
                    erros.push(`botao Concluir cortado ou invisivel: ${JSON.stringify(bc)}`);
                }
                const textos = el.querySelectorAll('.st-opcao-modelo, .st-nivel, .st-ajustes-grupo h3, .st-resposta-permissao .st-segmented button, footer button');
                for (const item of textos) {
                    if (!item.checkVisibility()) continue;
                    const tam = parseFloat(getComputedStyle(item).fontSize);
                    const r = item.getBoundingClientRect();
                    if (!item.innerText.trim() || tam < 11.5 || r.height < 12) {
                        erros.push(`legibilidade comprometida em ${item.className || item.tagName}: fs=${tam}, h=${r.height}`);
                    }
                    if (item.scrollWidth > item.clientWidth + 1) {
                        erros.push(`texto cortado em ${item.className || item.tagName}: ${item.scrollWidth} > ${item.clientWidth}`);
                    }
                }
                if (info.largura <= 600) {
                    const alvos = el.querySelectorAll('.st-marca, .st-marcas-acoes .st-btn, .st-opcao-modelo, .st-modelo-favorito, .st-nivel, .st-resposta-permissao .st-segmented button, footer button');
                    for (const alvo of alvos) {
                        if (!alvo.checkVisibility()) continue;
                        const r = alvo.getBoundingClientRect();
                        if (Math.min(r.width, r.height) < 43.9) {
                            erros.push(`alvo movel pequeno em ${alvo.className || alvo.tagName}: ${r.width.toFixed(1)}x${r.height.toFixed(1)}`);
                        }
                    }
                }
                return erros;
            }""", {"largura": largura})
            assert not problemas, (idioma, largura, problemas)
            auditar(p)
            captura(p, f"modelo-{idioma}-{largura}")

            # Concluir fecha a janela e devolve foco ao gatilho.
            concluir.click()
            expect(seletor).to_be_hidden()
            expect(gatilho).to_be_focused()
            expect(gatilho).to_have_attribute("aria-label", re.compile(re.escape(codex_modelo["nome"])))
            expect(gatilho).to_have_attribute("aria-label", re.compile(re.escape(t["leitura"])))
            expect(p.locator(".st-compositor [role=status]")).to_contain_text(t["leitura"])

            # Escape fecha sem perder a escolha.
            gatilho.click()
            expect(seletor).to_be_visible()
            p.keyboard.press("Escape")
            expect(seletor).to_be_hidden()

            # Mensagem POST recebe modelo, esforço suportado e permissão de leitura.
            campo = p.get_by_label(t["mensagem"])
            campo.fill(f"Teste seletor {idioma} {largura}")
            botao(p, t["enviar"]).click()
            expect(p.locator(".st-conv-msg")).to_have_count(2)
            assert len(pedidos) == 1
            assert pedidos[-1]["selecao"] == {
                "ia": "codex",
                "modelo": codex_modelo["id"],
                "esforco": alvo_esforco,
                "permissao": "leitura",
            }, pedidos[-1]

            if largura == 1280:
                # Trocar para Claude preserva Somente leitura, limpa esforço anterior e permite voltar a Editar campanha.
                gatilho.click()
                expect(seletor).to_be_visible()
                claude_radio.click()
                opcoes.first.click()
                expect(seletor).to_be_visible()
                expect(btn_leitura).to_have_attribute("aria-pressed", "true")
                if claude_modelo["esforcos"]:
                    expect(ajustes.locator('input[name="st-esforco"]').first).to_be_checked()
                    claude_esforco = claude_modelo["esforcos"][0]
                    ajustes.locator(f'input[name="st-esforco"][value="{claude_esforco}"]').check()
                else:
                    expect(ajustes.locator('input[name="st-esforco"]')).to_have_count(0)
                    expect(ajustes.locator(".st-ajustes-vazio")).to_be_visible()
                    claude_esforco = ""
                btn_editar.click()
                expect(btn_editar).to_have_attribute("aria-pressed", "true")
                concluir.click()
                expect(seletor).to_be_hidden()
                expect(gatilho).to_be_focused()
                campo.fill(f"Teste Claude {idioma}")
                botao(p, t["enviar"]).click()
                expect(p.locator(".st-conv-msg")).to_have_count(4)
                assert len(pedidos) == 2
                assert pedidos[-1]["selecao"] == {
                    "ia": "claude",
                    "modelo": claude_modelo["id"],
                    "esforco": claude_esforco,
                }, pedidos[-1]
                assert "permissao" not in pedidos[-1]["selecao"]

            botao(p, t["nova_conversa"]).click()
            expect(p.locator(".st-conv-vazia")).to_be_visible()
            p.close()
    print("Seletor unificado (FA-17): 320, 390 e 1280 px em pt-BR e en passaram.")


def contas_de_midia(browser, largura):
    pag = janela(browser, largura)
    envios = []
    pag.on("request", lambda r: envios.append(r.url.split("/")[-1]) if r.url.endswith(("/gerar", "/narrar")) else None)
    abrir(pag, "/ads/higgsfield")
    expect(pag.locator(".st-midia-saldo")).to_be_visible()
    descricao = pag.get_by_role("textbox", name="Descrição da cena", exact=True)
    descricao.fill("Uma xícara quente sobre a mesa, luz de fim de tarde pela janela.")
    botao(pag, "Simulação").click()
    expect(pag.locator(".st-clip-item").first).to_be_visible()
    botao(pag, "Minha conta").click()
    expect(descricao).to_have_value(re.compile("Uma xícara"))
    pag.get_by_role("combobox", name="Modelo de vídeo", exact=True).select_option("oficina")
    pag.get_by_role("combobox", name="Duração", exact=True).select_option("10")
    captura(pag, "clipe-" + str(largura))
    await_dialog = pag.get_by_role("dialog")
    botao(pag, "Consultar custo").click()
    expect(await_dialog).to_contain_text("35 créditos")
    captura(pag, "cotacao-" + str(largura))
    auditar(pag)
    pag.keyboard.press("Escape")
    expect(await_dialog).to_have_count(0)
    assert not envios
    botao(pag, "Consultar custo").click()
    botao(pag, "Gerar por 35 créditos").click()
    expect(pag.locator(".st-midia-pedido").first).to_contain_text("Em produção")
    botao(pag, "Consultar pedido").first.click()
    expect(pag.locator(".st-midia-pedido").first).to_contain_text("Concluído")
    assert envios == ["gerar"]
    abrir(pag, "/vozes")
    voz = pag.locator(".st-voz-linha[data-real=true]").first
    expect(voz).to_contain_text("Íris")
    botao(pag, "ElevenLabs 2").click()
    with pag.expect_response("**/elevenlabs/amostra/voz-iris") as resposta:
        botao(pag, "Ouvir Íris").click()
    assert resposta.value.status == 200
    expect(botao(pag, "Ouvir Raul")).to_be_disabled()
    voz.locator(".st-voz-aplicar").click()
    expect(voz.locator(".st-voz-aplicar")).to_have_text("Em uso")
    pag.reload()
    expect(voz.locator(".st-voz-aplicar")).to_have_text("Em uso")
    captura(pag, "vozes-" + str(largura))
    botao(pag, "Narrar com Íris").click()
    expect(pag.get_by_label("Voz da conta")).to_have_value("voz-iris")
    pag.get_by_label("Texto para narrar").fill("A pausa do café.")
    botao(pag, "Revisar narração").click()
    expect(await_dialog).to_contain_text("A pausa do café.")
    auditar(pag)
    botao(pag, "Voltar").click()
    expect(pag.get_by_label("Texto para narrar")).to_have_value("A pausa do café.")
    captura(pag, "narracao-" + str(largura))
    botao(pag, "Revisar narração").click()
    assert envios == ["gerar"]
    botao(pag, "Gerar com créditos").click()
    expect(await_dialog.get_by_role("link", name="Baixar MP3")).to_have_attribute("href", re.compile("^blob:"))
    assert envios == ["gerar", "narrar"]
    pag.keyboard.press("Escape")
    pag.get_by_role("link", name="Gerenciar ElevenLabs").click()
    expect(pag.get_by_role("region", name="Conta ElevenLabs")).to_be_focused()
    expect(pag.get_by_role("region", name="Conta ElevenLabs")).to_be_in_viewport()
    botao(pag, "Desconectar ElevenLabs").click()
    botao(pag, "Cancelar").click()
    expect(botao(pag, "Desconectar ElevenLabs")).to_be_visible()
    botao(pag, "Atualizar Higgsfield").click()
    expect(pag.locator(".st-provedores-midia")).to_contain_text("2 modelos")
    auditar(pag)
    pag.close()


def midia_no_chat(browser):
    p = janela(browser, 1440)
    for texto, rota in [("o clipe", "/ads/higgsfield"), ("a fala", "/vozes")]:
        p.goto(BASE + "/#/", wait_until="domcontentloaded")
        expect(p.locator("#st-conversa")).to_have_attribute("data-principal", "true")
        p.get_by_label("Mensagem para a IA").fill("Prepare " + texto + " de café")
        botao(p, "Enviar").click()
        p.wait_for_url("**/#" + rota)
        if rota == "/vozes":
            botao(p, "Revisar sugestão").click()
            expect(p.get_by_label("Voz da conta")).to_have_value("voz-iris")
            expect(p.get_by_label("Texto para narrar")).to_have_value("Uma pausa para o café.")
            p.keyboard.press("Escape")
        else:
            expect(p.get_by_role("textbox", name="Descrição da cena", exact=True)).to_have_value("Café em uma xícara de porcelana.")
            expect(p.get_by_role("combobox", name="Formato", exact=True)).to_have_value("4:5")
            expect(p.get_by_role("combobox", name="Duração", exact=True)).to_have_value("7")
    p.close()


def historico_no_chat(browser):
    p = janela(browser, 1440)
    fluxos = []
    p.on("request", lambda r: fluxos.append(r.url) if r.url.endswith("/chat/eventos") else None)
    p.goto(BASE + "/#/", wait_until="domcontentloaded")
    campo = p.get_by_label("Mensagem para a IA")
    barra = p.get_by_role("complementary", name="Histórico de conversas")
    expect(barra).to_be_visible()
    botao(p, "Nova conversa").click()
    expect(p.locator(".st-amostras")).to_be_visible()
    novo = "Anúncio de verão para a cafeteria"
    outro = "Referências visuais de campanha"
    renomeado = "Campanha de café · Verão"
    rascunho = "Revisar só o primeiro plano"
    campo.fill(novo)
    botao(p, "Enviar").click()
    expect(botao(barra, novo)).to_have_attribute("aria-current", "page")
    expect(p.locator(".st-conv-msg")).to_have_count(2)
    campo.fill(rascunho)
    p.locator(".st-compositor [type=file]").set_input_files(
        {"name": "cafe.srt", "mimeType": "text/plain", "buffer": b"Legenda de exemplo"})
    expect(botao(p, "Remover cafe.srt")).to_be_visible()
    botao(p, "Nova conversa").click()
    expect(campo).to_have_value("")
    expect(botao(p, "Remover cafe.srt")).to_have_count(0)
    expect(p.locator(".st-conv-msg")).to_have_count(0)
    expect(botao(barra, novo)).to_be_visible()
    campo.fill(outro)
    botao(p, "Enviar").click()
    expect(p.locator(".st-conv-msg")).to_have_count(2)
    expect(botao(barra, outro)).to_have_attribute("aria-current", "page")
    expect(p.get_by_role("log")).not_to_contain_text(novo)
    botao(barra, "Opções de " + novo).click()
    botao(barra, "Renomear").click()
    editar = p.get_by_label("Título da conversa")
    editar.fill(renomeado)
    editar.press("Enter")
    expect(botao(barra, renomeado)).to_be_visible()
    botao(barra, "Opções de " + renomeado).click()
    botao(barra, "Fixar").click()
    expect(barra.get_by_role("heading", name="Fixadas")).to_be_visible()
    busca = barra.get_by_role("searchbox")
    busca.fill("CAFE")
    expect(botao(barra, outro)).to_have_count(0)
    expect(botao(barra, renomeado)).to_be_visible()
    busca.fill("inexistente")
    expect(barra).to_contain_text("Nenhuma conversa encontrada.")
    busca.press("Escape")
    botao(barra, renomeado).click()
    expect(campo).to_have_value(rascunho)
    expect(botao(p, "Remover cafe.srt")).to_be_visible()
    expect(p.get_by_role("log")).to_contain_text(novo)
    expect(p.get_by_role("log")).not_to_contain_text(outro)
    expect(p.locator("[aria-label='Histórico de conversas'] [aria-current=page]")).to_have_count(1)
    captura(p, "historico-amplo")
    auditar(p)
    botao(barra, "Recolher histórico").click()
    expect(barra).to_have_count(0)
    botao(p, "Abrir histórico de conversas").click()
    expect(barra).to_be_visible()
    p.get_by_role("link", name="Campanhas", exact=True).click()
    expect(barra).to_have_count(0)
    if not botao(p, "Ampliar conversa").is_visible():
        botao(p, "Abrir conversa com IA").click()
    expect(campo).to_have_value(rascunho)
    botao(p, "Ampliar conversa").click()
    expect(barra).to_be_visible()
    expect(campo).to_have_value(rascunho)
    botao(p, "Nova conversa").click()
    expect(campo).to_have_value("")
    expect(p.locator(".st-amostras")).to_be_visible()
    captura(p, "historico-inicio")
    campo.fill("Um pedido ainda sem enviar")
    botao(barra, outro).click()
    expect(p.get_by_role("log")).to_contain_text(outro)
    botao(barra, "Rascunho").first.click()
    expect(campo).to_have_value("Um pedido ainda sem enviar")
    campo.fill("Compare as cinco opções")
    botao(p, "Enviar").click()
    expect(p.locator(".st-tomada").first).to_be_visible()
    expect(botao(barra, "Compare as cinco opções").first).to_be_visible()
    captura(p, "historico-resultados")
    assert len(fluxos) == 1, "Trocar de conversa não deve recriar a assinatura"
    p.reload(wait_until="domcontentloaded")
    expect(barra.get_by_role("heading", name="Fixadas")).to_be_visible()
    expect(botao(barra, renomeado)).to_be_visible()
    expect(p.locator(".st-tomada").first).to_be_visible()
    for largura in [390, 320, 768]:
        p.set_viewport_size({"width": largura, "height": 810})
        expect(barra).to_have_count(0)
        gatilho = botao(p, "Abrir histórico de conversas")
        gatilho.click()
        gaveta = p.get_by_role("dialog", name="Histórico de conversas")
        expect(gaveta).to_be_visible()
        alvos_do_chat(gaveta)
        captura(p, "historico-" + str(largura))
        auditar(p)
        gaveta.get_by_role("searchbox").fill("Cafe")
        alvos_do_chat(gaveta)
        p.keyboard.press("Escape")
        expect(gaveta).to_be_visible()
        p.keyboard.press("Escape")
        expect(gaveta).to_have_count(0)
        expect(gatilho).to_be_focused()
        gatilho.click()
        botao(gaveta, renomeado).click()
        expect(gaveta).to_have_count(0)
        expect(p.get_by_role("log")).to_contain_text(novo)
        capturar = p.locator(".st-conv-msg")
        expect(capturar).to_have_count(2)
        auditar(p)
        gatilho.click()
        botao(gaveta, outro).click()
        expect(p.get_by_role("log")).to_contain_text(outro)
    p.set_viewport_size({"width": 1440, "height": 830})
    p.keyboard.press("Control+k")
    botao(p, "Nova animação 2D").click()
    nome_montagem = p.get_by_label("Nome da montagem")
    nome_montagem.fill("Rascunho de uma montagem separada")
    botao(p, "Nova conversa").click()
    expect(nome_montagem).to_have_count(0)
    expect(p.locator(".st-amostras")).to_be_visible()
    botao(barra, outro).click()
    expect(nome_montagem).to_have_value("Rascunho de uma montagem separada")
    botao(p, "Abrir histórico de conversas").click()
    botao(p.get_by_role("dialog", name="Histórico de conversas"), renomeado).click()
    expect(nome_montagem).to_have_count(0)
    expect(p.get_by_role("log")).to_contain_text(novo)
    auditar(p)
    p.close()
    print("Criação, troca, retorno, busca, fixação, título, anexos, montagem, rascunho e histórico em quatro larguras passaram.")


def mensagens_antigas(browser):
    p = janela(browser, 1280)
    base = BASE + "/api/studio/chat"
    dados = p.request.get(base).json()
    def mensagem(i):
        return {"id": str(i), "turnoId": str(i // 2), "quem": "ia" if i % 2 else "voce",
                "quando": "2026-11-17T13:00:00.000Z", "texto": "Trecho " + str(i)}
    dados.update(mensagens=[mensagem(i) for i in range(4, 204)], totalAnterior=4, pedidos=[], quadros={})
    rota = base + "/conversas/" + dados["conversaId"] + "/anteriores?antes=4"
    p.route(base, lambda r: r.fulfill(json=dados))
    p.route(rota, lambda r: r.fulfill(json={"mensagens":[mensagem(i) for i in range(4)], "antes":0}))
    p.goto(BASE + "/#/", wait_until="domcontentloaded")
    textos = p.locator(".st-conv-msg")
    expect(textos).to_have_count(200)
    expect(textos.first).to_contain_text("Trecho 4")
    botao(p, "Ver mensagens anteriores").click()
    expect(textos).to_have_count(204)
    expect(textos.first).to_contain_text("Trecho 0")
    expect(textos.last).to_contain_text("Trecho 203")
    expect(botao(p, "Ver mensagens anteriores")).to_have_count(0)
    p.close()


def conexoes_por_botoes(browser, largura):
    log = []
    p = janela(browser, largura, log)
    abrir(p, "/configuracoes")
    painel = p.get_by_role("region", name="Conta ElevenLabs")
    chave = p.get_by_label("Chave de API da ElevenLabs")
    captura(p, "contas-" + str(largura))
    botao(painel, "Trocar chave").click()
    expect(chave).to_have_attribute("type", "password")
    expect(chave).to_be_focused()
    expect(chave).to_have_value("")
    captura(p, "chave-" + str(largura))
    auditar(p)
    chave.fill("exemplo-que-nao-funciona")
    chave.press("Enter")
    expect(p.get_by_role("dialog")).to_contain_text("recusou a chave")
    expect(chave).to_have_value("")
    expect(chave).to_be_focused()
    expect(p.get_by_role("dialog")).not_to_contain_text("exemplo-que-nao-funciona")
    p.keyboard.press("Escape")
    expect(botao(painel, "Trocar chave")).to_be_focused()
    assert log and all((isinstance(i, list) and i == [401, BASE + "/api/studio/midia/elevenlabs/conectar"]) or
                       (isinstance(i, str) and i.startswith("Failed to load resource:") and "401" in i) for i in log), log
    log.clear()
    painel.get_by_role("button", name=re.compile(r"Atualizar ElevenLabs|Verificar ElevenLabs")).click()
    expect(painel).to_contain_text("2 vozes")
    botao(painel, "Desconectar ElevenLabs").click()
    botao(p, "Desconectar neste PC").click()
    expect(botao(painel, "Conectar ElevenLabs")).to_be_visible()
    if largura == 320:
        abrir(p, "/vozes")
    botao(p, "Conectar ElevenLabs").click()
    expect(p.get_by_role("dialog")).to_contain_text("Conectar ElevenLabs")
    expect(botao(p.get_by_role("dialog"), "Conectar")).to_be_visible()
    chave.fill("segunda-chave-de-teste")
    botao(p.get_by_role("dialog"), "Conectar").click()
    expect(painel).to_contain_text("2 vozes")
    expect(p.get_by_role("dialog")).to_have_count(0)
    if largura == 320:
        p.get_by_role("link", name="Gerenciar ElevenLabs").click()
    botao(painel, "Trocar chave").click()
    expect(chave).to_have_value("")
    chave.fill("exemplo-chave-de-teste")
    botao(p, "Salvar nova chave").click()
    expect(painel).to_contain_text("2 vozes")
    assert p.evaluate("""() => ![document.body.innerText, localStorage, sessionStorage].some(x =>
      /exemplo-chave|segunda-chave|exemplo-que-nao/.test(JSON.stringify(x)))""")
    hf = p.get_by_role("region", name="Conta Higgsfield")
    botao(hf, "Desconectar Higgsfield").click()
    botao(p, "Desconectar neste PC").click()
    expect(botao(hf, "Conectar Higgsfield")).to_be_visible()
    if largura == 320:
        abrir(p, "/ads/higgsfield")
    captura(p, "conectar-higgsfield-" + str(largura))

    def simulador(rota):
        # Impede que o navegador de teste siga a resposta 302 até o site real.
        url = rota.request.url
        if re.fullmatch(r"http://127\.0\.0\.1:\d+/entrar/[\w-]+", url):
            res = rota.fetch(max_redirects=0, max_retries=1)
            assert res.status == 302
            destino = urlsplit(res.headers["location"])
            assert destino.hostname == "higgsfield.ai"
            parametros = parse_qs(destino.query)
            retorno = parametros["redirect_uri"][0]
            assert retorno == url.split("/entrar/")[0] + "/retorno"
            alvo = retorno + "?" + urlencode({"code":"autorizacao-de-teste", "state":parametros["state"][0]})
            rota.fulfill(content_type="text/html", body='<a href="' + escape(alvo) + '">Autorizar AdStudio</a>')
        elif re.fullmatch(r"http://127\.0\.0\.1:\d+/retorno\?.+", url):
            rota.continue_()
        else:
            erros.append("O teste não reconheceu a janela de login")
            rota.abort()

    p.context.route("**/*", simulador)
    if largura == 1440:
        p.evaluate("() => { window.abrirTeste = window.open; window.open = () => null; }")
        botao(hf, "Conectar Higgsfield").click()
        expect(hf.get_by_role("link", name="Abrir login")).to_be_visible()
        p.reload(wait_until="domcontentloaded")
        expect(botao(hf, "Abrir login")).to_be_visible()
        botao(hf, "Cancelar login").click()
        expect(botao(hf, "Conectar Higgsfield")).to_be_visible()
    with p.expect_popup() as entrada:
        botao(hf, "Conectar Higgsfield").click()
    popup = entrada.value
    expect(botao(hf, "Cancelar login")).to_be_visible()
    with popup.expect_event("close", timeout=6000):
        popup.get_by_role("link", name="Autorizar AdStudio").click()
    expect(hf).to_contain_text("Conectado", timeout=8500)
    expect(hf).to_contain_text("2 modelos")
    auditar(p)
    assert not log, log
    p.close()


def testar_midia(browser):
    for largura in [1440, 390, 320]:
        menus_da_conversa(browser, largura)
        contas_de_midia(browser, largura)
    midia_no_chat(browser)
    for largura in [1440, 320]:
        conexoes_por_botoes(browser, largura)
    print("Menus, contas de teste, amostra, clipe, cotação, narração e sugestões pelo chat passaram.")


def gravacao_real(browser):
    def reproduzir(largura, altura):
        video = gravador.locator("video")
        video.evaluate("async v=>{v.muted=true;await v.play()}")
        p.wait_for_function("() => document.querySelector('.st-grv video')?.currentTime > .05")
        assert video.evaluate("v=>{v.pause();return [v.videoWidth,v.videoHeight]}") == [largura, altura]

    p = janela(browser, 1280)
    abrir(p, "/")
    botao(p, "Skills de vídeo").click()
    p.locator("[data-kit=cinetic-studio]").click()
    botao(p, "Gravar exemplo").click()
    gravador = p.locator("dialog.st-grv[open]")
    expect(gravador).to_contain_text("180 quadros")
    botao(gravador, "Gravar MP4").click()
    expect(gravador.locator("progress")).to_be_visible(timeout=12000)
    captura(p, "gravacao-em-curso")
    botao(gravador, "Fechar gravador").click()
    p.keyboard.press("Escape")
    p.reload()
    botao(p, "Estúdio · abrir ferramentas").click()
    p.locator(".st-abrir-gravacoes").click()
    expect(gravador).to_contain_text("Arquivo conferido", timeout=115000)
    expect(gravador.get_by_text("180",exact=True)).to_be_visible()
    p.evaluate("""async ()=>{const i=new Image();i.src=document.querySelector('.st-grv video').poster;await i.decode()}""")
    captura(p, "gravacao-concluida")
    auditar(p)
    with p.expect_download() as arq:
        gravador.get_by_role("link", name=re.compile("Baixar MP4")).click()
    assert arq.value.suggested_filename.endswith("-9x16.mp4")
    mp4 = arq.value.path().read_bytes()
    assert len(mp4) > 10000
    p.set_viewport_size({"width": 360, "height": 740})
    captura(p, "gravacao-concluida-360")
    auditar(p)
    reproduzir(1080, 1920)
    p.close()
    # Reabrir o MP4 produzido pelo próprio teste como mídia da montagem.
    # A primeira transferência é interrompida para verificar a recuperação.
    eventos = []
    p = janela(browser, 1280, eventos)
    abrir(p, "/")
    p.locator(".st-compositor [type=file]").set_input_files({"name":"clipe.mp4","mimeType":"video/mp4","buffer":mp4})
    mesa = p.locator(".st-mesa-chat")
    expect(mesa.locator("video")).to_be_visible()
    botao(mesa, "Vídeo").click()
    botao(mesa, "60 fps").click()
    segundos = p.get_by_label("Duração total em segundos", exact=True)
    segundos.fill("1.2")
    segundos.press("Enter")
    expect(p.get_by_label("Tempo da prévia no chat")).to_have_attribute("max", "1.2")
    botao(mesa, "Salvar e gravar MP4").click()
    gravador = p.locator("dialog.st-grv[open]")
    expect(gravador).to_contain_text("72 quadros a 60 fps")
    expect(gravador).to_contain_text("1 arquivo local")
    gravador.get_by_role("button",name=re.compile("Horizontal · 16:9")).click()
    gravador.get_by_role("switch").click()
    p.route("**/gravacoes/*/midia/*",lambda rota:rota.abort("failed"),times=1)
    botao(gravador, "Gravar 2 arquivos").click()
    expect(botao(gravador,"Retomar envio")).to_be_visible()
    assert all(isinstance(m,str) and "ERR_FAILED" in m for m in eventos), eventos
    eventos.clear()
    botao(gravador,"Retomar envio").click()
    expect(gravador).to_contain_text("Arquivo conferido",timeout=100000)
    expect(gravador).to_contain_text("Sem som")
    botao(gravador, "16:9").click()
    p.evaluate("""async ()=>{const i=new Image();i.src=document.querySelector('.st-grv video').poster;await i.decode()}""")
    expect(gravador).to_contain_text("1920 × 1080")
    captura(p,"gravacao-lote")
    auditar(p)
    reproduzir(1920, 1080)
    botao(gravador,"Fechar gravador").click()
    botao(mesa,"Abrir no editor").click()
    botao(p,"Gravar MP4").click()
    expect(gravador).to_contain_text("72 quadros a 60 fps")
    botao(gravador,"Fechar gravador").click()
    p.get_by_role("link",name="Campanhas",exact=True).click()
    # As duas telas têm um botão Gravar MP4. Espere a troca do editor para o lote.
    expect(p.get_by_role("main")).to_contain_text(TELAS["/campanhas"])
    botao(p.get_by_role("main"),"Gravar MP4").click()
    expect(gravador).to_contain_text("Montagens do lote")
    expect(gravador.get_by_role("checkbox",checked=True)).to_have_count(1)
    captura(p,"gravacao-escolha")
    auditar(p)
    pendentes = gravador.locator(".st-grv-pendentes")
    pendentes.locator("summary").click()
    expect(pendentes).to_contain_text("Salve uma montagem")
    expect(pendentes.locator(".st-grv-problema").first).to_be_visible()
    assert not eventos, eventos[:3]
    p.close()


def aprovacao_no_chat(browser):
    """O código no cartão, a decisão e o efeito na campanha devem coincidir."""
    pag = janela(browser, 1280)
    abrir(pag, "/")

    def variacoes():
        itens = pag.request.get(BASE + "/api/studio/state").json()["variations"]
        return {v["id"]: (v["code"], v["nome"], v["hookPhrase1"]) for v in itens}

    antes = variacoes()
    assert antes["ad-02"][0] == "AD-02"
    for escolha, largura in [("Recusar", 1280), ("Aprovar", 390)]:
        pag.set_viewport_size({"width": largura, "height": 844})
        pag.get_by_label("Mensagem para a IA").fill("Peça para excluir a segunda variação")
        botao(pag, "Enviar").click()
        cartao = pag.locator(".st-conv-pedido")
        expect(cartao).to_be_visible()
        expect(cartao.locator("strong")).to_have_text("Excluir AD-02?")
        expect(botao(cartao, escolha)).to_be_enabled()
        assert cartao.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        assert variacoes() == antes
        botao(cartao, escolha).press("Enter")
        expect(cartao).to_have_count(0)
        if escolha == "Aprovar":
            assert variacoes() == {k: v for k, v in antes.items() if k != "ad-02"}
            desfazer = pag.get_by_role("button", name=re.compile("^Desfazer (esta resposta|exclusão de AD-02)$"))
            with pag.expect_response(lambda r: r.request.method == "POST" and "/chat/desfazer" in r.url) as resposta:
                desfazer.click()
            assert resposta.value.ok
        assert variacoes() == antes
    pag.close()
    print("Exclusão pelo chat em 1280 e 390 px. Alvo, recusa, aprovação por teclado e desfazer conferidos.")


def acervo_e_painel(browser):
    p = janela(browser, 1280)
    abrir(p, "/aprendeu")
    form = p.get_by_role("region", name="Ensinar nova regra")
    form.locator("input").fill("Cortes dos testes")
    expect(botao(p, "Salvar regra")).to_be_disabled()
    form.locator("textarea").fill("Alternar os ângulos das cenas.")
    botao(p, "Salvar regra").click()
    linha = p.get_by_role("row").filter(has_text="Cortes dos testes")
    botao(linha, "Pausar").click()
    expect(botao(linha, "Ativar")).to_be_visible()
    p.reload()
    botao(linha, "Ativar").click()
    expect(botao(linha, "Pausar")).to_be_visible()
    botao(p, "Remover regra Cortes dos testes").click()
    botao(p.get_by_role("dialog"), "Remover regra").click()
    expect(linha).to_have_count(0)
    print("Regras: criar, pausar, recarregar, ativar e remover.")
    abrir(p, "/oraculo")
    p.get_by_placeholder("Ex.: Meta Ads · Suplementos BR").fill("Referência de teste")
    botao(p, "Salvar referência").click()
    expect(p.get_by_role("heading", name="Referência de teste")).to_be_visible()
    nicho = p.get_by_label("Nicho ou oferta", exact=True)
    nicho.fill("Gastronomia")
    with p.expect_response("**/api/oraculo/gravar"):
        botao(p, "Salvar ficha").click()
    p.get_by_placeholder("Ex. Comparação de preços em 2 s").fill("Entrada em corte seco")
    p.get_by_label("Resumo da anotação").fill("Cortar no prato.")
    p.locator("form").filter(has=p.get_by_label("Resumo da anotação")).locator("button[type=submit]").click()
    expect(p.get_by_text("Cortar no prato.", exact=True)).to_be_visible()
    p.reload()
    p.get_by_text("Referência de teste", exact=True).first.click()
    expect(nicho).to_have_value("Gastronomia")
    expect(p.get_by_text("Cortar no prato.", exact=True)).to_be_visible()
    botao(p, "Remover referência Referência de teste").click()
    botao(p.get_by_role("dialog"), "Remover referência").click()
    expect(botao(p, "Remover referência Referência de teste")).to_have_count(0)
    print("Oráculo: referência, edição da ficha, nota, recarga e exclusão.")
    abrir(p, "/vozes")
    favorito = p.get_by_role("button", name=re.compile("^Favoritar ")).first
    expect(favorito).to_be_visible()
    nome = favorito.get_attribute("aria-label").removeprefix("Favoritar ")
    favorito.click()
    desfazer = botao(p, "Remover " + nome + " dos favoritos")
    expect(desfazer).to_be_visible()
    p.reload()
    p.get_by_role("searchbox", name="Buscar vozes").fill(nome)
    desfazer.click()
    expect(botao(p, "Favoritar " + nome)).to_be_visible()
    print("Vozes: marcar, buscar e desmarcar favorita após recarga.")
    abrir(p, "/ajustes")
    material = p.get_by_role("region", name="Mistura de material do estúdio")
    slider = material.get_by_role("slider").first
    valor = slider.input_value()
    slider.press("ArrowLeft")
    novo = slider.input_value()
    assert valor != novo
    botao(material, "Salvar proporção").click()
    expect(p.get_by_text("Proporção salva", exact=False)).to_be_visible()
    p.reload()
    expect(slider).to_have_value(novo)
    print("Ajustes: alteração da mistura pelo teclado e leitura após recarga.")
    abrir(p, "/campanhas")
    botao(p, "Tabela").click()
    expect(p.get_by_test_id("variation-row-AD-01")).to_be_visible()
    botao(p, "Excluir AD-01").click()
    botao(p.get_by_role("dialog"), "Cancelar").click()
    expect(p.get_by_test_id("variation-row-AD-01")).to_be_visible()
    botao(p, "Grade").click()
    expect(p.get_by_test_id("variation-card-AD-01")).to_be_visible()
    print("Campanhas: tabela, cancelamento de exclusão e grade.")
    p.close()


with sync_playwright() as pw:
    canal = os.environ.get("ESTUDIO_CHROME", "chrome")
    args = ["--mute-audio", "--disable-background-networking"]
    if os.environ.get("ESTUDIO_QA_EDICAO") == "producao":
        from qa_producao import testar_quadro_vinil, testar_producao, testar_anexos
        # Só o comparador de PNG usa uma rasterização fixa. A GPU varia o
        # antialiasing por bloco mesmo em capturas repetidas sem nenhuma edição.
        fotos = pw.chromium.launch(channel=canal or None, headless=True,
                                   args=[*args, "--disable-gpu", "--disable-partial-raster"])
        testar_quadro_vinil(fotos, janela, BASE, comparar_png=True)
        fotos.close()
    browser = pw.chromium.launch(channel=canal or None, headless=True, args=args)
    if os.environ.get("ESTUDIO_QA_EDICAO") == "andamento":
        andamento_do_pedido(browser)
        browser.close()
        assert not erros, erros[:3]
        sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO") == "vitrine":
        amostras_da_vitrine(browser)
        browser.close()
        assert not erros, erros[:3]
        sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO") == "seletor":
        seletor_unificado(browser)
        browser.close()
        assert not erros, erros[:3]
        sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO") in [None, "locale"]:
        from qa_locale import check
        check(browser, janela, BASE, auditar)
        if os.environ.get("ESTUDIO_QA_EDICAO") == "locale":
            browser.close()
            assert not erros, erros[:3]
            sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO") == "producao":
        testar_quadro_vinil(browser, janela, BASE, comparar_png=False)
        testar_producao(browser, janela, BASE, botao, auditar, captura)
        testar_anexos(browser, janela, BASE, botao, auditar, captura)
        browser.close()
        assert not erros, erros[:3]
        sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO") == "primeiro-uso":
        from qa_producao import testar_primeiro_uso
        testar_primeiro_uso(browser, janela, BASE, botao, auditar, captura)
        browser.close()
        assert not erros, erros[:3]
        sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO") in ("direcao", "integrado", "sem-direcao", "sem-motion", "sem-skills"):
        from qa_producao import testar_producao
        perfil = os.environ["ESTUDIO_QA_EDICAO"]
        testar_producao(browser, janela, BASE, botao, auditar, captura, perfil=perfil)
        browser.close()
        assert not erros, erros[:3]
        sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO") == "fluidez":
        from qa_fluidez import testar
        testar(browser, janela, abrir, botao)
        browser.close()
        assert not erros, erros[:3]
        sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO") == "abas":
        acervo_e_painel(browser)
        aprovacao_no_chat(browser)
        browser.close()
        assert not erros, erros[:3]
        sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO") == "grupos":
        from qa_grupos import testar
        testar(browser, BASE, janela, botao, auditar, captura)
        browser.close()
        assert not erros, erros[:3]
        sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO") == "gravacao":
        from qa_vinil import gravar_vinil
        gravacao_real(browser)
        gravar_vinil(browser, BASE, janela, botao, auditar, captura)
        browser.close()
        assert not erros, erros[:3]
        sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO") == "vinheta":
        criacao_pela_ia(browser)
        browser.close()
        assert not erros, erros[:3]
        sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO") in [None, "cinetic"]:
        for largura in [1280, 390, 320, 768]:
            cinetic_no_estudio(browser, largura)
        if os.environ.get("ESTUDIO_QA_EDICAO") == "cinetic":
            browser.close()
            assert not erros, erros[:3]
            sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO") == "conexoes":
        for largura in [1440, 320]:
            conexoes_por_botoes(browser, largura)
        browser.close()
        assert not erros, erros[:3]
        sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO") == "historico":
        historico_no_chat(browser)
        mensagens_antigas(browser)
        browser.close()
        assert not erros, erros[:3]
        sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO") == "midia":
        testar_midia(browser)
        browser.close()
        assert not erros, erros[:3]
        sys.exit(0)
    if os.environ.get("ESTUDIO_QA_EDICAO")!="mesa":
        for largura in [390, 320, 768]:
            montagem_estreita(browser, largura)
        briefing_visual(browser)
        criacao_pela_ia(browser)
        arquivos_da_montagem(browser)
    montagem_no_chat(browser)
    if os.environ.get("ESTUDIO_QA_EDICAO") in ["1","mesa"]:
        browser.close()
        assert not erros, erros[:3]
        sys.exit(0)
    for largura in [1280, 390]:
        p = janela(browser, largura)
        for rota in TELAS:
            abrir(p, rota)
            if rota == "/ads/higgsfield":
                expect(p.locator(".st-midia-saldo")).to_be_visible()
                auditar(p)
                botao(p, "Simulação").click()
            acabamento(p, rota)
            if rota == "/ads/editor/ad-02":
                teclado_inspetor(p)
            auditar(p)
            if rota == "/campanhas" and largura == 1280:
                fontes_locais(p)
        if largura == 390:
            abrir(p, "/")
            atalhos_e_estilos(p)
        p.close()
        print(f"{len(TELAS)} telas em {largura} px passaram no axe e no teste de largura.")
    compacto = janela(browser, 320)
    abrir(compacto, "/oraculo")
    acabamento(compacto, "/oraculo")
    compacto.set_viewport_size({"width": 320, "height": 690})
    abrir(compacto, "/")
    atalhos_e_estilos(compacto)
    compacto.close()
    for largura in [390, 1280]:
        trocar_durante_carga(browser, largura)
        recuperar_rascunho(browser, largura)
        abrir_editor_pela_ia(browser, largura)
    print("Troca durante carregamento, histórico e movimento reduzido passaram.")
    print("Rascunho preservado em quatro cenários de falha, em 390 e 1280 px.")
    opcoes_de_video(browser)
    for largura in [320, 390]:
        comparar_no_celular(browser, largura)
    print("Escolha, prévias 9:16 e 4:5, edição, desfazer, conflito e comparação por teclado passaram.")
    briefing_no_painel(browser)
    conversar(janela(browser, 1440))
    testar_midia(browser)
    historico_no_chat(browser)
    mensagens_antigas(browser)
    andamento_do_pedido(browser)
    amostras_da_vitrine(browser)
    seletor_unificado(browser)
    browser.close()
    assert not erros, erros[:3]
    print("Biblioteca, seletor, briefing, perguntas, anexos, troca de tela e desfazer passaram.")
