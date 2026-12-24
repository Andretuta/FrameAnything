"""Exercise the standalone Pages artifact with local files and a clean Chrome profile.

Runs every part, or only the ones named: python scripts/qa-pages.py pages films previews gallery
"""
import os
import re
import subprocess
import sys
import time
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urldefrag, urlsplit
from urllib.request import url2pathname

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://andretuta.github.io/FrameAnything/"
WIDTHS = (320, 375, 390, 768, 865, 1024, 1090, 1280, 1440, 1920)
HOME = {"en": "index.html", "pt-BR": "pt-BR/index.html"}
GALLERY = {"en": "styles/index.html", "pt-BR": "pt-BR/estilos/index.html"}
# Counted from the preview files, not from the lists the generator reads.
STYLES = sum(len([*(ROOT / "motion_pacotes" / name).glob("*.mp4")]) for name in ("_externos", "_vitrine"))


def audit(page):
    page.evaluate((ROOT / "node_modules/axe-core/axe.min.js").read_text(encoding="utf8") + "\n;void 0")
    violations = page.evaluate("""async () => {
      const runOnly = ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'];
      // Use the rendered styles. Refetching local CSS via XHR violates the offline policy.
      const result = await axe.run(document, {runOnly, preload: false});
      return result.violations.map(v => [v.id, v.nodes.map(n => n.target.join(' '))]);
    }""")
    assert not violations, violations


def open_site(browser, url, *, width=1280, motion="reduce", js=True, saver=False, touch=False):
    page = browser.new_page(viewport={"width": width, "height": 810}, java_script_enabled=js, reduced_motion=motion,
                            has_touch=touch, is_mobile=touch)
    page.set_default_timeout(10000)
    # Copy buttons write here, never to the clipboard of whoever runs the test.
    page.add_init_script("""Object.defineProperty(navigator, 'clipboard', {value: {writeText: async text => {
      if (window.denied) throw Error('denied');
      window.copied = text;
    }}});
    document.execCommand = () => false;""")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("request", lambda req: errors.append(req.url) if req.url.startswith(("https:", "http:")) else None)
    page.route("http**://**/*", lambda route: route.abort())
    if saver:
        page.add_init_script("Object.defineProperty(navigator.connection,'saveData',{get: () => true})")
    page.goto(url)
    return page, errors


def settled(page):
    page.evaluate("() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")


def loaded(page):
    page.evaluate("document.fonts.ready")
    settled(page)
    expect(page.locator("#monitor")).to_have_class("monitor ready")


def shots(page):
    return page.locator("[data-start]")


def fits(page, place):
    """Nothing scrolls sideways, touches its neighbour or gets too small to press, at any width."""
    for width in WIDTHS:
        page.set_viewport_size({"width": width, "height": 840})
        settled(page)
        result = page.evaluate("""() => {
          const bad = [];
          const blocks = 'body, .hero, h1, .deck, .lead, .links, .watch, footer, summary, .prints, .info, ' +
            '.race .wrap, .race-copy, .race-mark, .race-player, .race-cuts, .roll, .race h2, ' +
            'h2, .mast .wrap, .finder-bar, .eras, .mosaic, .index, .window, .window span, .requests li, ' +
            '.stage, .stage label, .pair, .needs, .ais, .must, .back-it, .search, .cards, .cards b, .credits';
          for (const el of document.querySelectorAll(blocks)) {
            if (el.scrollWidth > el.clientWidth + 1) bad.push(el.className || el.tagName);
          }
          // The page clips what sticks out, so also look for anything visible past the edges.
          for (const el of document.querySelectorAll('body *')) {
            const box = el.getBoundingClientRect();
            if (box.width && (box.left < -1 || box.right > innerWidth + 1) &&
              !el.closest('.finder, .chapters ol, .filters nav ul, .unseen')) bad.push('outside ' + (el.className || el.tagName));
          }
          const row = [...document.querySelectorAll('.deck button')].map(b => b.getBoundingClientRect());
          if (row.some(r => r.width < 44 || r.height < 44 || r.y !== row[0].y)) bad.push('player controls');
          for (const b of document.querySelectorAll('.race-cuts button, .roll')) {
            if (b.offsetWidth < 44 || b.offsetHeight < 44) bad.push('trailer controls');
          }
          for (const b of document.querySelectorAll('.step, .hush, .copy, .back-it, .window span, .mast .get, #search')) {
            if (b.offsetParent && (b.offsetWidth < 44 || b.offsetHeight < 44)) bad.push('small ' + b.className);
          }
          // Safari drops a click when the text under the finger is rewritten mid-press.
          for (const text of document.querySelectorAll('.watch span, .copy span, .hush span, .caption span')) {
            if (getComputedStyle(text).pointerEvents !== 'none') bad.push('text takes the press ' + text.parentElement.className);
          }
          const bar = [...document.querySelectorAll('.mast .wrap > *')].filter(e => e.offsetParent)
            .map(e => e.getBoundingClientRect()).sort((a, b) => a.left - b.left);
          if (bar.some((r, i) => i && r.left - bar[i - 1].right < 4)) bad.push('header spacing');
          return bad;
        }""")
        assert not result, (place, width, result)
        if width in [320, 1280]:
            audit(page)


def inspect(page, lang):
    expect(page.locator("html")).to_have_attribute("lang", lang)
    expect(page.locator("header .brand span")).to_have_css("color", "rgb(255, 150, 62)")
    expect(page.locator("#notes li")).to_have_count(3)
    expect(shots(page)).to_have_count(8)
    expect(page.locator(".race-cuts button")).to_have_count(3)
    expect(page.locator("#trailer")).to_have_js_property("readyState", 0)
    fits(page, lang)
    page.set_viewport_size({"width": 375, "height": 810})
    page.locator("#menu").click()
    expect(page.locator("#sections")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("#sections")).to_be_hidden()
    expect(page.locator("#menu")).to_be_focused()
    page.locator("#next").click()
    expect(page.locator("#prev")).to_be_enabled()
    page.locator("#prev").click()
    expect(page.locator("#prev")).to_be_disabled()
    page.locator("#menu").click()
    page.locator('#sections a[href="#notes"]').click()
    expect(page.locator("#sections")).to_be_hidden()
    expect(page.locator("#release")).to_be_in_viewport()
    expect(page.locator(".backup")).to_be_visible()
    expect(page.locator("details[open] strong").last).to_have_text(
        "Check for updates" if lang == "en" else "Verificar atualizações")
    for summary in page.locator("summary").all():
        summary.focus()
        was_open = summary.locator("..").evaluate("details => details.open")
        page.keyboard.press("Enter")
        expect(summary.locator("..").locator("p").first).to_be_visible(visible=not was_open)
        page.keyboard.press("Enter")
    expect(page.locator("#film")).to_have_js_property("readyState", 0)


def playing(film, start):
    # Wait for an actual decoded frame, without relaxing the site's script policy.
    film.evaluate("""(v, t) => new Promise((resolve, reject) => {
      const limit = performance.now() + 8000;
      function frame() {
        if (!v.paused && !v.seeking && v.currentTime > t && v.readyState >= 2) return resolve(true);
        if (performance.now() > limit) return reject(Error('No playback at ' + t));
        requestAnimationFrame(frame);
      }
      frame();
    })""", start)


def playback(page, language):
    page.set_viewport_size({"width": 1280, "height": 800})
    film = page.locator("#film")
    page.locator(".watch").click()
    playing(film, 0)
    expect(film).to_have_js_property("muted", False)
    page.locator("#toggle").click()
    expect(film).to_have_js_property("paused", True)
    expect(film).to_have_js_property("duration", 52)
    expect(film).to_have_js_property("videoWidth", 1920)
    page.locator("#sound").click()
    expect(film).to_have_js_property("muted", True)
    page.locator("#cc").click()
    expect(page.locator("#cc")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#film track")).to_have_js_property("readyState", 2)
    cues = film.evaluate("v => [...v.textTracks[0].cues].map(c => c.text)")
    assert len(cues) == 19 and ("Do chat" if language == "pt-BR" else "From chat") in cues[-1], cues[-1:]
    for button in shots(page).all():
        start = int(button.get_attribute("data-start"))
        button.click()
        expect(button).to_have_attribute("aria-current", "true")
        playing(film, start)
        assert start <= film.evaluate("v => v.currentTime") < start + 3
    page.locator("#toggle").click()
    slider = page.locator('input[type="range"]')
    slider.press("Home")
    expect(page.locator("#elapsed")).to_have_text("0:00")
    slider.press("ArrowRight")
    assert abs(film.evaluate("v => v.currentTime") - .1) < .01
    page.locator("#zoom").click()
    expect(page.locator("#monitor:fullscreen")).to_have_count(1)
    page.locator("#zoom").click()
    expect(page.locator("#monitor:fullscreen")).to_have_count(0)
    page.locator(".replay").click()
    expect(page.locator("#film")).to_be_in_viewport()
    expect(shots(page).last).to_have_attribute("aria-current", "true")
    expect(film).to_have_js_property("paused", False)


def trailer_playback(page, lang):
    film, trailer = page.locator("#film"), page.locator("#trailer")
    expect(trailer).to_have_js_property("readyState", 0)
    expect(page.locator("#trailer track")).to_have_attribute("srclang", lang)
    page.locator('#sections a[href="#use-cases"]').click()
    expect(page.locator(".roll")).to_be_in_viewport()
    page.locator(".roll").press("Enter")
    playing(trailer, 0)
    expect(film).to_have_js_property("paused", True)
    expect(trailer).to_have_js_property("controls", True)
    expect(trailer).to_have_js_property("duration", 12)
    expect(trailer).to_have_js_property("videoWidth", 1920)
    expect(page.locator(".roll")).to_be_hidden()
    trailer.evaluate("v => v.textTracks[0].mode = 'showing'")
    expect(page.locator("#trailer track")).to_have_js_property("readyState", 2)
    cues = trailer.evaluate("v => [...v.textTracks[0].cues].map(c => [c.startTime, c.endTime, c.text])")
    assert len(cues) == 6 and "FOILRUSH" in cues[-1][2] and cues[-1][1] == 12
    assert all(c[1] == n[0] for c, n in zip(cues, cues[1:]))
    for button in page.locator(".race-cuts button").all():
        start = float(button.get_attribute("data-cut"))
        button.click()
        playing(trailer, start)
        expect(button).to_have_attribute("aria-current", "true")
        assert start <= trailer.evaluate("v => v.currentTime") < start + 2
    page.locator(".watch").click()
    playing(film, 0)
    expect(trailer).to_have_js_property("paused", True)


def iris_playback(page, lang):
    wide, tall = page.locator(".iris video").all()
    for film, other, size in ((wide, tall, 960), (tall, wide, 720)):
        film.scroll_into_view_if_needed()
        expect(film).to_have_js_property("readyState", 0)
        film.evaluate("v => v.play()")
        playing(film, 0)
        expect(other).to_have_js_property("paused", True)
        expect(page.locator("#film")).to_have_js_property("paused", True)
        expect(film).to_have_js_property("videoWidth", size)
        expect(film.locator("track")).to_have_attribute("srclang", lang)
        film.evaluate("v => v.textTracks[0].mode = 'showing'")
        expect(film.locator("track")).to_have_js_property("readyState", 2)
        assert film.evaluate("v => v.textTracks[0].cues.length") > 3
    page.locator("#needs").scroll_into_view_if_needed()
    expect(tall).to_have_js_property("paused", True)


def films(browser, site):
    root = (site / "index.html").as_uri()
    page, errors = open_site(browser, root)
    for lang in HOME:
        loaded(page)
        inspect(page, lang)
        playback(page, lang)
        expect(page.locator(".locale")).to_have_attribute("href", re.compile(r"#notes$"))
        trailer_playback(page, lang)
        if lang == "en":
            page.locator(".locale").click()
            assert page.url.endswith("/pt-BR/index.html#use-cases"), page.url
        else:
            iris_playback(page, lang)
    page.close()
    assert not errors, errors
    print("EN and PT-BR, 10 widths, keyboard, the films, captions, 8 scenes, 3 cuts, sound, full screen and accessibility passed.")

    page, errors = open_site(browser, root + "#use-cases", width=375, motion="no-preference")
    loaded(page)
    for video in page.locator("video").all():
        expect(video).to_have_js_property("readyState", 0)
    page.locator('[data-cut="6"]').click()
    playing(page.locator("#trailer"), 6)
    expect(page.locator("#film")).to_have_js_property("paused", True)
    page.locator("#notes").scroll_into_view_if_needed()
    expect(page.locator("#trailer")).to_have_js_property("paused", True)
    page.close()
    assert not errors, errors

    page, errors = open_site(browser, root + "#notes", motion="no-preference")
    expect(page.locator("#release")).to_be_in_viewport()
    loaded(page)
    film = page.locator("#film")
    expect(film).to_have_js_property("readyState", 0)
    # The first screen now belongs to the styles, so going back to the top no longer reaches the film.
    page.locator('footer a[href="#top"]').first.click()
    playing(page.locator(".wall video"), 0.1)
    expect(film).to_have_js_property("readyState", 0)
    film.scroll_into_view_if_needed()
    playing(film, 0.1)
    expect(film).to_have_js_property("muted", True)
    page.locator("#toggle").click()
    page.locator("#notes").scroll_into_view_if_needed()
    film.scroll_into_view_if_needed()
    loaded(page)
    expect(film).to_have_js_property("paused", True)
    page.close()
    assert not errors, errors

    page, errors = open_site(browser, root, saver=True, motion="no-preference")
    loaded(page)
    for place in (".hero", ".eras", ".mosaic", ".stage", "#film"):
        page.locator(place).scroll_into_view_if_needed()
        for video in page.locator("video").all():
            expect(video).to_have_js_property("readyState", 0)
    page.close()
    assert not errors, errors

    page, errors = open_site(browser, root, js=False)
    for video in page.locator("video").all():
        expect(video).to_have_attribute("controls", "")
    expect(page.locator("#notes li")).to_have_count(3)
    expect(page.locator(".deck")).to_be_hidden()
    page.close()
    assert not errors, errors
    print("No autoplay on direct notes, reduced motion or data saver. Muted playback, deliberate pause and native fallback passed.")


def local(url):
    return Path(url2pathname(urlsplit(url).path))


def pages(browser, site):
    """Every address, picture, title and link of the four pages, plus their weight."""
    seen, heads = {}, []
    for lang in HOME:
        for kind in (HOME, GALLERY):
            path = kind[lang]
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            weight = {}
            page.on("requestfinished", lambda req, weight=weight: weight.update({req.url: local(req.url).stat().st_size}))
            page.goto((site / path).as_uri(), wait_until="load")
            opened = sum(size for url, size in weight.items() if ".mp4" not in url)
            assert opened < 1.5 * 1024 ** 2, (path, opened)
            found = page.evaluate("""() => {
              const all = (selector, name) => [...document.querySelectorAll(selector)].map(el => el[name]);
              const meta = name => document.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.content;
              const ids = all('[id]', 'id');
              return {
                ids, repeated: ids.filter((id, i) => ids.indexOf(id) !== i), links: all('a[href]', 'href'),
                files: [...all('[src]:not(track)', 'src'), ...all('[poster]', 'poster'), ...all('link[rel=stylesheet], link[rel=icon]', 'href'),
                  ...all('source[srcset]', 'srcset').map(src => new URL(src, location).href)],
                unnamed: all('img:not([alt])', 'src'), text: document.documentElement.outerHTML,
                head: [document.title, meta('description')], share: [meta('og:image'), meta('twitter:image')],
                canonical: [document.querySelector('link[rel=canonical]').href, meta('og:url')],
                langs: Object.fromEntries([...document.querySelectorAll('link[hreflang]')].map(el => [el.hreflang, el.href])),
              };
            }""")
            page.close()
            address = {code: SITE + kind[code].removesuffix("index.html") for code in HOME}
            assert found["canonical"] == [address[lang]] * 2, found["canonical"]
            assert found["langs"] == {**address, "x-default": address["en"]}, found["langs"]
            assert found["share"] == [SITE + "assets/share.jpg"] * 2, found["share"]
            assert not found["repeated"] and not found["unnamed"], (path, found["repeated"], found["unnamed"])
            assert not re.search("pandora", found["text"], re.I), path
            heads += found["head"]
            seen[local((site / path).as_uri())] = found
    assert all(heads) and len(set(heads)) == len(heads) and max(map(len, heads)) <= 170, heads
    outside = set()
    for found in seen.values():
        missing = {url for url in found["files"] if not local(url).is_file()}
        assert not missing, missing
        for url in found["links"]:
            if url.startswith("https://"):
                outside.add(url)
                continue
            file, place = urldefrag(url)
            assert local(file).is_file() and (not place or place in seen[local(file)]["ids"]), url
    assert all(url.startswith("https://github.com/") or url == "https://apoia.se/frameanything" for url in outside)
    total = sum(file.stat().st_size for file in site.rglob("*") if file.is_file())
    assert total < 400 * 1024 ** 2, total
    print(f"4 pages: titles, languages, sharing picture, links and files passed. The site has {total / 1024 ** 2:.0f} MB.")


def live(page):
    """Names of the places whose preview is playing right now."""
    return page.evaluate("""() => [...document.querySelectorAll('video')].filter(v => !v.paused)
      .map(v => v.id || v.closest('.wall, .eras, .mosaic, .stage, .cards, dialog').className || 'detail')""")


def previews(browser, site):
    page, errors = open_site(browser, (site / HOME["en"]).as_uri(), motion="no-preference")
    wall, caption = page.locator(".wall"), page.locator(".caption")
    playing(wall.locator(".on video"), 0.1)
    assert live(page) == ["wall"], live(page)
    # It moves on by itself, or right away with the button. The label always names the style in the frame.
    expect(wall.locator('[data-stop="2"]')).to_have_class("on live", timeout=8000)
    page.locator(".step").click()
    third = wall.locator('[data-stop="3"]')
    playing(third.locator("video"), 0.1)
    expect(caption).to_have_text(third.get_attribute("data-name"))
    expect(caption).to_have_attribute("href", re.compile("styles/index.html#" + third.get_attribute("data-key") + "$"))
    assert live(page) == ["wall"], live(page)
    # One pause button stops every preview on the page, and any of them brings the previews back.
    page.locator(".finder .hush").click()
    expect(page.locator("video[aria-hidden]")).to_have_count(0)
    page.locator(".mosaic").scroll_into_view_if_needed()
    page.wait_for_timeout(300)
    assert not live(page)
    button = page.locator("#styles .hush")
    expect(button).to_have_text("Play previews")
    button.click()
    playing(page.locator(".mosaic video"), 0.1)
    expect(button).to_have_text("Pause previews")
    page.locator(".mosaic a").nth(4).hover()
    playing(page.locator(".mosaic a").nth(4).locator("video"), 0.1)
    assert live(page) == ["mosaic"], live(page)
    # Choosing by keyboard works like any group of radio buttons, and holds the choice.
    page.locator(".eras input").first.focus()
    page.keyboard.press("ArrowDown")
    expect(page.locator(".eras input").nth(1)).to_be_checked()
    playing(page.locator(".eras figure").nth(1).locator("video"), 0.1)
    assert live(page) == ["choice eras"], live(page)
    page.locator("#requests").scroll_into_view_if_needed()
    page.locator("#requests li").last.scroll_into_view_if_needed()
    expect(page.locator("video[aria-hidden]")).to_have_count(0)
    for i in (1, 2, 0):
        page.locator(".stage label").nth(i).click()
        scene = page.locator(".stage figure").nth(i)
        expect(scene).to_be_visible()
        expect(page.locator(".stage figure:visible")).to_have_count(1)
        playing(scene.locator("video"), 0.4)
        assert live(page) == ["choice stage"], live(page)
    # A film someone started has the turn.
    page.locator(".watch").evaluate("button => button.click()")
    playing(page.locator("#film"), 0)
    page.locator("#engines").scroll_into_view_if_needed()
    page.close()
    assert not errors, errors

    for lang in HOME:
        page, errors = open_site(browser, (site / HOME[lang]).as_uri())
        for place in (".eras", ".mosaic", ".stage"):
            page.locator(place).scroll_into_view_if_needed()
            assert not live(page)
        # The orange line shows the time of the preview. With previews paused, it still marks the chosen engine.
        page.locator(".stage label").nth(1).click()
        page.wait_for_function("""() => [...document.querySelectorAll('.stage label')]
          .map(label => new DOMMatrix(getComputedStyle(label, '::before').transform).a).join() === '0,1,0'""")
        labels = page.locator(".window label")
        expect(labels).to_have_count(9)
        for width, size in ((1280, ""), (375, "-phone")):
            page.set_viewport_size({"width": width, "height": 800})
            for i, label in enumerate(labels.all()):
                label.click()
                screen = page.locator(".window figure").nth(i)
                expect(page.locator(".window figure:visible")).to_have_count(1)
                expect(screen.locator("figcaption")).to_have_text(re.compile(r"\w.*\."))
                shown = screen.locator("img").evaluate("img => img.decode().then(() => [img.naturalWidth, img.currentSrc])")
                assert shown[0] and re.search(f"/screens/{lang}-[a-z]+{size}\\.webp$", shown[1]), shown
        expect(page.locator(".requests li")).to_have_count(8)
        done = "Copied" if lang == "en" else "Copiado"
        for item in page.locator(".requests li").all():
            item.locator(".copy").click()
            expect(item.locator(".copy")).to_have_text(done)
            expect(page.locator("#said")).to_have_text(done)
            assert page.evaluate("window.copied") == item.locator(".ask").inner_text()
        expect(page.locator(".requests .done")).to_have_count(0)
        # Without permission to copy, the request stays selected for Ctrl+C.
        page.evaluate("window.denied = true")
        page.locator(".requests .copy").first.click()
        page.wait_for_function("getSelection().toString().trim() === document.querySelector('.requests .ask').textContent")
        expect(page.locator(".requests .done")).to_have_count(0)
        page.locator('footer a[href="https://apoia.se/frameanything"]').scroll_into_view_if_needed()
        expect(page.locator("#support a")).to_have_attribute("href", "https://apoia.se/frameanything")
        page.goto((site / HOME[lang]).as_uri() + "#engines")
        page.locator(".locale").click()
        assert page.url.endswith(("/pt-BR/" if lang == "en" else "/site/") + "index.html#engines"), page.url
        page.close()
        assert not errors, errors

    page, errors = open_site(browser, (site / HOME["en"]).as_uri(), js=False, width=375)
    for control in page.locator(".copy, .hush, .step, #menu, .replay, .roll").all():
        expect(control).to_be_hidden()
    expect(page.locator("#sections a").first).to_be_visible()
    for group in (".eras", ".window", ".stage"):
        page.locator(group + " label").nth(1).click()
        expect(page.locator(group + " figure").nth(1)).to_be_visible()
    page.close()
    assert not errors, errors
    print("Previews: one at a time, pause, pointer, keyboard, 3 engines, 9 screens in 2 languages, 8 requests, "
          "language links and the page without JavaScript passed.")


def gallery(browser, site):
    for lang in GALLERY:
        root = (site / GALLERY[lang]).as_uri()
        page, errors = open_site(browser, root)
        cards, shown = page.locator(".cards > li"), page.locator(".cards > li:visible")
        count, search, dialog = page.locator("#count"), page.locator("#search"), page.locator("#detail")
        expect(cards).to_have_count(STYLES)
        expect(count).to_have_text(re.compile(rf"^{STYLES} "))
        areas = page.locator(".filters nav a")
        numbers = [int(text) for text in areas.locator("sup").all_inner_texts()]
        assert len(numbers) == 24 and numbers[0] == STYLES == sum(numbers[1:]), numbers
        fits(page, GALLERY[lang])

        page.set_viewport_size({"width": 1280, "height": 800})
        chosen = areas.nth(3)
        chosen.click()
        expect(shown).to_have_count(numbers[3])
        expect(count).to_have_text(re.compile(rf"^{numbers[3]} "))
        expect(chosen).to_have_attribute("aria-current", "true")
        expect(page.locator(".filters nav [aria-current]")).to_have_count(1)
        area = page.url.split("#")[1]
        expect(page.locator(".area:visible")).to_have_attribute("id", area)
        page.locator(".locale").click()
        assert page.url.endswith(GALLERY["pt-BR" if lang == "en" else "en"] + "#" + area), page.url
        expect(shown).to_have_count(numbers[3])
        page.go_back()

        # Search ignores accents and capitals, looks inside the category and offers a way out.
        areas.first.click()
        expect(shown).to_have_count(STYLES)  # The address change arrives after the click.
        search.fill("GRÁFICO" if lang == "pt-BR" else "GREEK")
        some = shown.count()
        assert 0 < some < 60, some
        search.fill("grafico" if lang == "pt-BR" else "greek")
        expect(shown).to_have_count(some)
        assert some == sum(int(text) for text in page.locator(".area:visible sup").all_inner_texts())
        search.fill("zzz")
        expect(shown).to_have_count(0)
        expect(page.locator("#nothing h2")).to_have_text(re.compile("zzz"))
        audit(page)
        page.locator("#nothing button").click()
        expect(shown).to_have_count(STYLES)
        expect(search).to_be_focused()
        expect(search).to_have_value("")

        # The detail has its own address, closes with Escape or Back, and walks through the list with the arrows.
        first = cards.first
        key, name = first.get_attribute("id"), first.locator("b").inner_text()
        first.locator("a").first.press("Enter")
        expect(dialog).to_be_visible()
        assert page.url.endswith("#" + key), page.url
        expect(page.locator("#detail-name")).to_have_text(name)
        expect(page.locator("#detail-about")).to_have_text(first.locator("p").text_content())
        expect(page.locator("#detail-credit")).to_have_text(first.locator("small").text_content())
        expect(page.locator("#detail-guide")).to_have_attribute("href", re.compile("^https://github.com/"))
        expect(dialog.locator("video")).to_have_attribute("src", re.compile(rf"/assets/styles/{key}\.mp4$"))
        expect(dialog.locator("video")).to_have_js_property("paused", True)
        audit(page)
        dialog.locator(".copy").click()
        copied = page.evaluate("window.copied")
        assert name in copied and copied == page.locator("#detail-ask").text_content(), copied
        page.keyboard.press("ArrowRight")
        expect(page.locator("#detail-name")).to_have_text(cards.nth(1).locator("b").inner_text())
        assert page.url.endswith("#" + cards.nth(1).get_attribute("id")), page.url
        dialog.locator('[data-go="-1"]').click()
        expect(page.locator("#detail-name")).to_have_text(name)
        page.keyboard.press("Escape")
        expect(dialog).to_be_hidden()
        expect(page).to_have_url(re.compile("^[^#]*$"))
        expect(first.locator("a").first).to_be_focused()
        first.locator("a").first.click()
        expect(dialog).to_be_visible()
        page.go_back()
        expect(dialog).to_be_hidden()

        # A shared address opens its style, even when a search is hiding it.
        search.fill("zzz")
        page.evaluate("location.hash = 'arte-greek'")
        expect(page.locator("#detail-name")).to_have_text("Greek black-figure pottery" if lang == "en" else "Vaso grego")
        dialog.locator("[data-close]").click()
        expect(shown).to_have_count(STYLES)
        page.close()
        assert not errors, errors

    root = (site / GALLERY["en"]).as_uri()
    page, errors = open_site(browser, root, motion="no-preference")
    hosts = page.locator(".cards > li > a")
    for i in (0, 1, 2):
        hosts.nth(i).hover()
    playing(hosts.nth(2).locator("video"), 0.1)
    expect(page.locator(".cards video")).to_have_count(1)
    page.mouse.move(5, 5)
    expect(page.locator(".cards video")).to_have_count(0)
    hosts.nth(2).focus()
    page.keyboard.press("Tab")
    playing(hosts.nth(3).locator("video"), 0.1)
    page.keyboard.press("Enter")
    playing(page.locator("#detail video"), 0.1)
    assert live(page) == ["detail"], live(page)
    page.keyboard.press("Escape")
    page.locator(".hush").click()
    hosts.nth(1).hover()
    page.wait_for_timeout(300)
    expect(page.locator(".cards video")).to_have_count(0)
    page.close()
    assert not errors, errors

    # On a touch screen the card in the middle plays, and it changes as the page scrolls.
    page, errors = open_site(browser, root, motion="no-preference", width=390, touch=True)
    playing(page.locator(".cards video"), 0.1)
    before = page.locator(".cards li:has(video)").get_attribute("id")
    page.evaluate("scrollBy(0, 900)")
    page.wait_for_function("id => { const v = document.querySelector('.cards video'); return v && v.closest('li').id !== id }", arg=before)
    playing(page.locator(".cards video"), 0.1)
    assert live(page) == ["cards"], live(page)
    page.close()
    assert not errors, errors

    page, errors = open_site(browser, root, js=False)
    expect(page.locator(".cards > li:visible")).to_have_count(STYLES)
    assert page.evaluate("""() => [...document.querySelectorAll('.cards > li')].every(card =>
      card.querySelector('b').offsetHeight && card.querySelector('p').offsetHeight && card.querySelector('small a').offsetHeight &&
      card.querySelector('a').href.endsWith('/assets/styles/' + card.id + '.mp4') && card.querySelector('img').alt === '')""")
    expect(page.locator(".search, .hush, #count, #nothing, #detail").first).to_be_hidden()
    page.locator(".filters nav a").nth(2).click()
    expect(page.locator(".area").nth(1).locator("h2")).to_be_in_viewport()
    page.close()
    assert not errors, errors
    print(f"Gallery: {STYLES} styles, 23 categories, search, address, detail, copy, pointer, keyboard, touch, "
          "10 widths, accessibility and the page without JavaScript passed in 2 languages.")


PARTS = {"pages": pages, "films": films, "previews": previews, "gallery": gallery}

if __name__ == "__main__":
    names = sys.argv[1:] or [*PARTS]
    with TemporaryDirectory(prefix="frameanything-pages-") as temporary, sync_playwright() as pw:
        output = Path(temporary).resolve() / "site"
        subprocess.run(["node", "scripts/distribuicao/pages.mjs", str(output)], cwd=ROOT, check=True)
        chrome = pw.chromium.launch(channel=os.environ.get("ESTUDIO_CHROME", "chrome") or None,
                                    headless=True, args=["--mute-audio", "--disable-background-networking"])
        try:
            for name in names:
                start = time.monotonic()
                PARTS[name](chrome, output)
                print(f"{name}: {time.monotonic() - start:.0f} s", flush=True)
        finally:
            chrome.close()
