"""Fresh English first run, Brazilian Portuguese and studio state. Uses disposable data only."""
import os
from pathlib import Path

from playwright.sync_api import expect


def check_wordmark(root):
    expect(root).to_have_text("FrameAnything")
    accent = root.locator(".st-wordmark-accent")
    expect(accent).to_have_text("Anything")
    expect(accent).to_have_css("color", "rgb(255, 150, 62)")



def check_alignment(browser, window, base, audit):
    output = os.environ.get("FRAMEANYTHING_QA_CAPTURE")
    for width in [320, 390, 600, 680, 768, 1024, 1280]:
        p = window(browser, width, primeira=True)
        p.goto(base + "/#/configuracoes/aplicativo")
        p.locator(".st-wt-skip").click()
        p.get_by_role("link", name="View releases on GitHub").wait_for()
        p.evaluate("() => document.fonts.ready")
        original = None
        for lang in ["en", "pt-BR"]:
            p.locator(f'.st-pref-row button[lang="{lang}"]').click()
            expect(p.locator("html")).to_have_attribute("lang", lang)
            p.mouse.move(1, 1)
            p.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            check_wordmark(p.locator(".studio-brand-name"))
            check_wordmark(p.locator(".st-updates .st-pref-row p > span").first)
            if output and width in [320, 390, 1280]:
                p.screenshot(path=str(Path(output) / f"alignment-{width}-{lang}.png"))
            boxes = p.evaluate("""() => {
              const group = selector => [...document.querySelectorAll(selector)].map(el => {
                const {x, y, width:w, height:h} = el.getBoundingClientRect();
                return {x,y,w,h,excess:el.scrollWidth-el.clientWidth};
              }).filter(el=>el.w>0);
              return {tabs:group('.st-config > .st-tabs .st-tab'), row:group('.st-config > .st-tabs'),
                bar:group('.studio-topbar-right > .st-btn'), header:group('.st-config > .st-header > .st-btn'),
                lang:group('.st-pref-row button[lang]'), panel:group('.st-app-preferences'),
                actions:group('.st-app-preferences .st-btn')};
            }""")
            def near(a, b):
                assert abs(a-b) <= 1, (width, lang, a, b, boxes)
            def right(r):
                return r["x"] + r["w"]
            for group in boxes.values():
                assert all(b["excess"] <= 1 for b in group), (width, lang, boxes)
            tabs, langs, bar = boxes["tabs"], boxes["lang"], boxes["bar"]
            assert len(tabs)==5 and len(langs)==2 and len(bar)==4, boxes
            for el in bar[1:]:
                near(el["y"], bar[0]["y"])
                near(el["h"], bar[0]["h"])
            for key in ("y", "w", "h"):
                near(langs[0][key], langs[1][key])
            near(right(boxes["header"][0]), right(boxes["panel"][0]))
            if boxes["row"][0]["w"] <= 680:
                near(tabs[4]["x"], tabs[0]["x"])
                near(right(tabs[4]), right(tabs[1]))
                near(tabs[4]["h"], tabs[0]["h"])
                near(tabs[4]["y"]-tabs[2]["y"], tabs[2]["y"]-tabs[0]["y"])
                for t in tabs[:4]:
                    near(t["w"], tabs[0]["w"])
                    near(t["h"], tabs[0]["h"])
                    assert t["h"] >= 44
                near(tabs[0]["y"], tabs[1]["y"])
                near(tabs[2]["y"], tabs[3]["y"])
                near(tabs[0]["x"], tabs[2]["x"])
                near(tabs[1]["x"], tabs[3]["x"])
                near(tabs[0]["x"], boxes["panel"][0]["x"])
                near(right(tabs[1]), right(boxes["panel"][0]))
                near(tabs[1]["x"]-right(tabs[0]),tabs[2]["y"]-tabs[0]["y"]-tabs[0]["h"])
                for el in boxes["actions"][1:]:
                    near(el["w"], boxes["actions"][0]["w"])
                    near(el["x"], boxes["actions"][0]["x"])
                if original:
                    for before, after in zip(original["tabs"]+original["lang"], tabs+langs):
                        near(before["x"], after["x"])
                        near(before["w"], after["w"])
                        near(before["h"], after["h"])
            original = boxes
            if width == 320:
                audit(p)
        p.close()
    print("Settings alignment, top bar and touch targets verified at 7 widths in both languages.")


def check(browser, window, base, audit):
    check_alignment(browser, window, base, audit)
    # The test profile deliberately reports pt-BR. A fresh studio must still start in English.
    def button(root, name):
        return root.get_by_role("button", name=name, exact=True)

    for width, height in [(1280, 820), (320, 568), (390, 844), (768, 540)]:
        p = window(browser, width, primeira=True)
        p.set_viewport_size({"width": width, "height": height})
        p.goto(base + "/#/", wait_until="domcontentloaded")
        html, tour = p.locator("html"), p.locator("dialog.st-wt")
        expect(tour).to_be_visible()
        check_wordmark(tour.locator(".st-wt-brand-name"))
        expect(html).to_have_attribute("lang", "en")
        expect(p).to_have_title("FrameAnything · Local video studio")
        expect(button(tour, "English")).to_have_attribute("aria-pressed", "true")
        expect(button(tour, "Back")).to_be_disabled()
        await_ui = p.locator(".st-conv-form textarea")
        expect(await_ui).to_have_count(1)
        await_ui.first.wait_for(state="attached")
        if output := os.environ.get("FRAMEANYTHING_QA_CAPTURE"):
            p.evaluate("() => document.fonts.ready")
            p.screenshot(path=str(Path(output) / f"tour-{width}-en.png"))
        audit(p)
        button(tour, "Next").click()
        button(tour, "Português (Brasil)").click()
        expect(html).to_have_attribute("lang", "pt-BR")
        expect(p).to_have_title("FrameAnything · Estúdio local de vídeo")
        expect(tour.get_by_role("tab").nth(1)).to_have_attribute("aria-selected", "true")
        button(tour, "Voltar").click()
        if output:
            p.screenshot(path=str(Path(output) / f"tour-{width}-pt-BR.png"))
        button(tour, "Pular").click()
        expect(tour).to_have_count(0)
        p.reload(wait_until="domcontentloaded")
        expect(p.get_by_role("main")).to_contain_text("Que vídeo vamos criar?")
        expect(tour).to_have_count(0)
        expect(html).to_have_attribute("lang", "pt-BR")
        draft = "Rascunho · Criar cena 42 / What’s next?"
        await_ui.fill(draft)
        p.locator(".st-language-toggle").click()
        button(p.locator(".st-language-menu"), "English").click()
        expect(html).to_have_attribute("lang", "en")
        expect(await_ui).to_have_value(draft)
        expect(p.get_by_role("main")).to_contain_text("What video will you make?")
        p.locator(".st-config-atalho").click()
        p.get_by_role("link", name="Language and updates").click()
        replay = button(p, "Replay tour")
        replay.click()
        expect(tour).to_be_visible()
        for i in range(5):
            expect(tour.get_by_role("tab").nth(i)).to_have_attribute("aria-selected", "true")
            action = button(tour, "Next" if i < 4 else "Get started")
            expect(action).to_be_in_viewport()
            assert tour.evaluate("d=>d.scrollWidth <= d.clientWidth+1")
            if i < 4:
                action.click()
        if width == 768:
            button(tour, "Connect AI").click()
            expect(p.get_by_role("main")).to_contain_text("AI accounts")
        else:
            action.click()
            expect(replay).to_be_focused()
            replay.click()
            p.keyboard.press("Escape")
            expect(tour).to_have_count(0)
        p.locator(".studio-brand").click()
        expect(await_ui).to_have_value(draft)
        p.reload(wait_until="domcontentloaded")
        expect(p.get_by_role("main")).to_contain_text("What video will you make?")
        expect(tour).to_have_count(0)
        p.close()
    print("First launch, tour, replay, focus and draft preservation passed at 4 sizes.")

    screens = {
        "/": "What video will you make?", "/campanhas": "Cuts",
        "/ads/editor/ad-02": "Edit in chat", "/estilos": "Video styles", "/vozes": "Voices",
        "/oraculo": "Reference library", "/aprendeu": "Studio rules", "/ads/higgsfield": "Higgsfield MCP",
        "/configuracoes": "Providers", "/configuracoes/instrucoes": "AI instructions",
        "/ajustes": "Studio and queue", "/configuracoes/aplicativo": "Language and updates",
        "/configuracoes/motores": "Optional engines",
    }
    for width in [1280, 390]:
        p = window(browser, width, primeira=True)
        p.goto(base + "/#/")
        button(p.locator(".st-wt"), "Skip").click()
        for route, label in screens.items():
            p.goto(base + "/#" + route)
            main = p.get_by_role("main")
            expect(main).to_contain_text(label)
            expect(p.locator("html")).to_have_attribute("lang", "en")
            expect(p.locator(".st-wt")).to_have_count(0)
            if route == "/estilos":
                search = p.get_by_role("searchbox", name="Search styles")
                for label in ["Desk dossier", "Dossiê de Mesa"]:
                    search.fill(label)
                    expect(main).to_contain_text("Desk dossier")
                    expect(main).not_to_contain_text("Documentary noir")
                search.fill("")
            if route == "/configuracoes/motores":
                expect(main).to_contain_text("HyperFrames")
                expect(main).to_contain_text("RAEA")
                chamadas = []
                p.on("request", lambda req: chamadas.append(req.post_data_json) if req.method == "POST"
                     and req.url.endswith("/motores/opcionais") else None)
                instalar = button(main, "Install and verify")
                expect(instalar).to_have_count(2)
                instalar.last.click()
                expect(main).to_contain_text("Download from GitHub")
                button(main, "Cancel").click()
                assert not chamadas
                instalar.first.click()
                expect(main).to_contain_text("Download from npm")
                button(main, "Download and verify").click()
                expect(main).to_contain_text("Download interrupted.")
                esperado = {"id": "hyperframes", "acao": "instalar", "confirmar": True}
                assert chamadas == [esperado]
                button(main, "Resume download").click()
                button(main, "Cancel").click()
                assert chamadas == [esperado]
                button(main, "Resume download").click()
                button(main, "Download and verify").click()
                expect(main).to_contain_text("Another studio window is preparing this engine.")
                expect(instalar).to_have_count(2)
                assert chamadas == [esperado, esperado]
            if route == "/configuracoes/aplicativo":
                expect(p.get_by_role("link", name="View releases on GitHub")).to_have_attribute(
                    "href", "https://github.com/Andretuta/FrameAnything/releases")
                expect(main).to_contain_text("What’s new in ")
            audit(p)
        p.close()
        print(f"English UI and accessibility checks passed on {len(screens)} screens at {width}px.")

    # An unkeyed build may consult the public index, never install or trust a URL from it.
    for width in [320, 1280]:
        requests = []
        def index(route):
            req = route.request
            assert req.method == "POST" and req.post_data_json == {}
            requests.append(req.url)
            if len(requests) == 1:
                return route.fulfill(status=404, json={"code": "unpublished"})
            return route.fulfill(json={"status": "published", "version": "1.2.0"})
        # The first 404 is expected and is asserted in the status message.
        errors = []
        p = window(browser, width, errors, primeira=True)
        p.route("**/api/studio/updates/check", index)
        p.goto(base + "/#/configuracoes/aplicativo")
        button(p.locator(".st-wt"), "Skip").click()
        panel = p.locator(".st-updates")
        button(panel, "Check for updates").click()
        expect(panel.get_by_role("alert")).to_contain_text("No update is published")
        button(panel, "Check for updates").click()
        expect(panel.get_by_role("status")).to_contain_text("1.2.0")
        link = panel.get_by_role("link", name="Read release notes")
        site = "https://andretuta.github.io/FrameAnything/"
        expect(link).to_have_attribute("href", site + "#notes")
        expect(panel.locator(".st-release")).to_have_count(0)
        button(p.locator(".st-app-preferences").first, "Português (Brasil)").click()
        expect(panel.get_by_role("link")).to_have_attribute("href", site + "pt-BR/#notes")
        expect(panel.get_by_role("status")).to_contain_text("1.2.0")
        assert len(requests) == 2, requests
        assert all("404" in str(error) for error in errors), errors
        audit(p)
        p.close()
    print("Public version checks, unpublished status and release links verified in both languages.")

    # The source runner may never update itself. Exercise the packaged UI with a local transport.
    # Independent server tests check the actual signature, rollback and snapshot on disk.
    for width in [1280, 390]:
        calls = []
        notes = {"en": ["Test release notes"], "pt-BR": ["Notas de teste"]}
        release = {"version": "1.2.0", "bytes": 1750600, "published": 1766846500000, "notes": notes}
        def updates(route):
            req = route.request
            path = req.url.split("/api/studio/updates")[-1]
            calls.append(path)
            if path == "":
                assert req.method == "GET"
                return route.fulfill(json={"version": "1.1.0", "notes": notes, "kind": "portable",
                                           "working": False, "channel": "online"})
            assert req.method == "POST" and req.headers["x-frameanything-update"] == "1"
            if path == "/file":
                assert req.post_data_buffer == b"test" and req.headers["content-type"] == "application/octet-stream"
                return route.fulfill(json={"status": "current"})
            if path == "/install":
                assert req.post_data_json == {"ticket": "single-use", "confirm": True}
                return route.fulfill(json={"status": "restarting", "version": "1.2.0", "swap": "fixture"})
            assert path == "/check" and req.post_data_json == {}
            return route.fulfill(json={"status": "available", "release": release, "ticket": "single-use"})
        p = window(browser, width, primeira=True)
        p.route("**/api/studio/updates**", updates)
        p.goto(base + "/#/")
        button(p.locator(".st-wt"), "Skip").click()
        draft = p.locator(".st-conv-form textarea")
        draft.fill("Preserve this draft.")
        p.goto(base + "/#/configuracoes/aplicativo")
        panel = p.locator(".st-updates")
        button(panel, "Check for updates").click()
        expect(panel.locator(".st-release")).to_contain_text("Test release notes")
        expect(panel).to_contain_text("1.2.0")
        button(panel, "Review update").click()
        dialog = p.locator("dialog.st-update-dialog")
        expect(dialog).to_be_visible()
        audit(p)
        button(dialog, "Cancel").click()
        expect(dialog).to_have_count(0)
        button(p.locator(".st-app-preferences").first, "Português (Brasil)").click()
        expect(panel.locator(".st-release")).to_contain_text("Notas de teste")
        button(panel, "Revisar atualização").click()
        button(dialog, "Atualizar e reiniciar").click()
        expect(panel.get_by_role("alert")).to_contain_text("rascunhos")
        assert calls == ["", "/check"], calls
        p.locator(".studio-brand").click()
        expect(draft).to_have_value("Preserve this draft.")
        draft.fill("")
        p.goto(base + "/#/configuracoes/aplicativo")
        button(p.locator(".st-app-preferences").first, "English").click()
        with p.expect_file_chooser() as fc:
            button(panel, "Open update file").click()
        fc.value.set_files({"name":"test.faupdate", "mimeType":"application/octet-stream", "buffer": b"test"})
        expect(panel).to_contain_text("You’re up to date.")
        button(panel, "Check for updates").click()
        button(panel, "Review update").click()
        button(dialog, "Update and restart").click()
        expect(dialog).to_contain_text("Restarting FrameAnything")
        assert calls[-3:] == ["/file", "/check", "/install"], calls
        p.close()
    print("Update controls, release language, cancel, draft protection and confirmation passed.")
