"""Exercise the standalone Pages artifact with local files and a clean Chrome profile."""
import os
import re
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def audit(page):
    page.evaluate((ROOT / "node_modules/axe-core/axe.min.js").read_text(encoding="utf8") + "\n;void 0")
    violations = page.evaluate("""async () => {
      const runOnly = ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'];
      // Use the rendered styles. Refetching local CSS via XHR violates the offline policy.
      const result = await axe.run(document, {runOnly, preload: false});
      return result.violations.map(v => [v.id, v.nodes.map(n => n.target.join(' '))]);
    }""")
    assert not violations, violations


def open_site(browser, url, *, width=1280, motion="reduce", js=True, saver=False):
    page = browser.new_page(viewport={"width": width, "height": 810}, java_script_enabled=js, reduced_motion=motion)
    page.set_default_timeout(10000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("request", lambda req: errors.append(req.url) if req.url.startswith(("https:", "http:")) else None)
    page.route("http**://**/*", lambda route: route.abort())
    if saver:
        page.add_init_script("Object.defineProperty(navigator.connection,'saveData',{get: () => true})")
    page.goto(url)
    return page, errors


def loaded(page):
    page.evaluate("document.fonts.ready")
    page.evaluate("() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")
    expect(page.locator("#monitor")).to_have_class("monitor ready")


def shots(page):
    return page.locator("[data-start]")


def inspect(page, lang):
    expect(page.locator("html")).to_have_attribute("lang", lang)
    expect(page.locator("header .brand span")).to_have_css("color", "rgb(255, 150, 62)")
    expect(page.locator("#notes li")).to_have_count(3)
    expect(shots(page)).to_have_count(8)
    expect(page.locator(".race-cuts button")).to_have_count(3)
    expect(page.locator("#trailer")).to_have_js_property("readyState", 0)
    for width in (320, 375, 390, 768, 865, 1024, 1090, 1280, 1440, 1920):
        page.set_viewport_size({"width": width, "height": 840})
        result = page.evaluate("""() => {
          const bad = [];
          const blocks = 'body, .hero, h1, .deck, .lead, .links, .watch, footer, summary, .prints, .info, ' +
            '.race .wrap, .race-copy, .race-mark, .race-player, .race-cuts, .roll, .race h2';
          for (const el of document.querySelectorAll(blocks)) {
            if (el.scrollWidth > el.clientWidth + 1) bad.push(el.className || el.tagName);
          }
          const row = [...document.querySelectorAll('.deck button')].map(b => b.getBoundingClientRect());
          if (row.some(r => r.width < 44 || r.height < 44 || r.y !== row[0].y)) bad.push('player controls');
          for (const b of document.querySelectorAll('.race-cuts button, .roll')) {
            if (b.offsetWidth < 44 || b.offsetHeight < 44) bad.push('trailer controls');
          }
          return bad;
        }""")
        assert not result, (lang, width, result)
        if width in [320, 1280]:
            audit(page)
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


def check(browser, site):
    root = (site / "index.html").as_uri()
    page, errors = open_site(browser, root)
    for lang in ("en", "pt-BR"):
        loaded(page)
        inspect(page, lang)
        playback(page, lang)
        expect(page.locator(".locale")).to_have_attribute("href", re.compile(r"#notes$"))
        trailer_playback(page, lang)
        if lang == "en":
            page.locator(".locale").click()
            assert page.url.endswith("/pt-BR/index.html#use-cases"), page.url
    page.close()
    assert not errors, errors
    print("EN and PT-BR, 10 widths, keyboard, both films, captions, 8 scenes, 3 cuts, sound, full screen and accessibility passed.")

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
    page.locator('footer a[href="#top"]').first.click()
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


if __name__ == "__main__":
    with TemporaryDirectory(prefix="frameanything-pages-") as temporary, sync_playwright() as pw:
        output = Path(temporary).resolve() / "site"
        subprocess.run(["node", "scripts/distribuicao/pages.mjs", str(output)], cwd=ROOT, check=True)
        chrome = pw.chromium.launch(channel=os.environ.get("ESTUDIO_CHROME", "chrome") or None,
                                    headless=True, args=["--mute-audio", "--disable-background-networking"])
        try:
            check(chrome, output)
        finally:
            chrome.close()
