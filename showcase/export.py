"""Use the same editor, controls, queue and downloads as a local user."""
from pathlib import Path
import json
import re
import sys
import subprocess
from playwright.sync_api import expect, sync_playwright


WORK=Path(__file__).resolve().parent/".work"


def button(p,name):
    return p.get_by_role("button",name=name,exact=True)


def export(page):
    page.set_default_timeout(11000)
    page.goto(sys.argv[1]+"/#/")
    page.locator(".st-compositor [type=file]").set_input_files(WORK/"orbit.mp4")
    desk=page.locator(".st-mesa-chat")
    expect(desk.locator("video")).to_be_visible(timeout=30000)
    desk.get_by_label("Nome da montagem",exact=True).fill("Orbit Vinyl Night")
    button(desk,"Vídeo").click()
    button(desk,"60 fps").click()
    length=page.get_by_label("Duração total em segundos",exact=True)
    length.fill("6")
    length.press("Enter")
    expect(page.get_by_label("Tempo da prévia no chat")).to_have_attribute("max","6")
    button(desk,"Visual").click()
    desk.locator("summary").get_by_text("Tipografia",exact=True).click()
    desk.locator('label.st-atributo',has_text="Fonte das legendas").locator("select").select_option("estúdio")
    desk.locator('label.st-atributo',has_text="Caixa de texto").locator("select").select_option("simples")
    desk.get_by_label("Tamanho da letra",exact=True).fill("135")
    button(desk,"Cena").click()
    desk.get_by_label("Nome da cena",exact=True).fill("Vinyl Night")
    desk.locator('label.st-atributo',has_text=re.compile("^Efeito")).locator("select").select_option("bandas")
    desk.get_by_text("Texto e posição",exact=True).click()
    desk.get_by_label("Posição vertical",exact=True).fill("84")
    desk.get_by_text("Texto e posição",exact=True).click()
    caption=desk.locator("label.st-atributo",has_text="Legenda da cena").locator("textarea")
    caption.fill("FRIDAY")
    caption.press("End")
    caption.press_sequentially(" 8 PM",delay=85)
    expect(caption).to_have_value("FRIDAY 8 PM")
    seek=page.get_by_label("Tempo da prévia no chat")
    seek.fill("4.8")
    caption.focus()
    page.wait_for_function("() => {const v=document.querySelector('.st-mesa-chat video');return v?.readyState>=2 && !v.seeking && v.currentTime>4}")
    page.screenshot(path=WORK/"editor.png")
    button(desk,"Salvar e gravar MP4").click()
    dialog=page.locator("dialog.st-grv[open]")
    expect(dialog).to_contain_text("360 quadros a 60 fps")
    dialog.get_by_role("button",name=re.compile("Feed · 4:5")).click()
    expect(button(dialog,"Gravar 2 arquivos")).to_be_enabled()
    page.screenshot(path=WORK/"export.png")
    button(dialog,"Gravar 2 arquivos").click()
    expect(dialog).to_contain_text("Arquivo conferido",timeout=520000)
    for name,w,h in (("9:16",1080,1920),("4:5",1080,1350)):
        button(dialog,name).click()
        expect(dialog).to_contain_text(f"{w} × {h}")
        with page.expect_download() as pending:
            dialog.get_by_role("link",name=re.compile("Baixar MP4")).click()
        file=WORK / ("orbit-"+name.replace(":","x")+".mp4")
        pending.value.save_as(file)
        streams=json.loads(subprocess.check_output(["ffprobe","-v","error","-of","json","-show_entries",
              "stream=width,height,duration,nb_frames,codec_name,avg_frame_rate",str(file)]))["streams"]
        v,a=streams
        assert (v["width"],v["height"],v["nb_frames"],v["avg_frame_rate"])==(w,h,"360","60/1")
        assert (v["codec_name"],a["codec_name"])==("h264","aac") and abs(float(a["duration"])-6)<.024
        print(file.name, file.stat().st_size, streams, flush=True)


if __name__=="__main__":
    if not re.fullmatch(r'http://127\.0\.0\.1:\d+',sys.argv[1]):
        raise ValueError("Expected a loopback test instance")
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="chrome",headless=True,chromium_sandbox=True,
              args=["--enable-gpu","--disable-extensions","--disable-background-networking","--mute-audio"])
        try:
            page=browser.new_page(viewport={"width":1600,"height":1024},locale="pt-BR",service_workers="block",
                                  reduced_motion="reduce",accept_downloads=True)
            page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(sys.argv[1]+"/") else r.abort())
            export(page)
        except Exception:
            page.screenshot(path=WORK/"edit-error.png")
            print(page.locator("body").inner_text()[-1150:])
            raise
        finally:
            browser.close()
