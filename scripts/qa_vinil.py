"""Prova de gravação do roteiro Noite Orbital, só com dados sintéticos."""
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from time import perf_counter
from unittest.mock import patch

from playwright.sync_api import expect

FORMATOS = {"9:16": (1080, 1920), "4:5": (1080, 1350), "16:9": (1920, 1080)}
AMOSTRAS = (0, 17, 89, 90, 179)


def _comparar_mp4(pagina, url, destino, resultado):
    """Decodificar na placa e comparar com o quadro de referência fora do MP4."""
    import numpy as np
    from PIL import Image

    from qa_grupos import audio_decodificado

    largura, altura = FORMATOS[resultado["formato"]]
    assert destino.stat().st_size == resultado["bytes"]
    with destino.open("rb") as arq:
        assert hashlib.file_digest(arq, "sha256").hexdigest() == resultado["sha256"]
    meta = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_streams",
        "-of", "json", str(destino)
    ], timeout=20))["streams"][0]
    assert (meta["codec_name"], int(meta["nb_frames"]), meta["avg_frame_rate"], float(meta["duration"]),
            meta["width"], meta["height"]) == ("h264", 180, "30/1", 6, largura, altura)
    # Mesmo no modo mudo há uma faixa AAC. Decodificar também o preenchimento final.
    som = audio_decodificado(destino)
    assert 6 * 48000 * 2 <= som.size <= 6 * 48000 * 2 + 4096
    assert not np.count_nonzero(som), "A entrega deveria ter silêncio digital"
    selecionar = "+".join(f"eq(n\\,{n})" for n in AMOSTRAS)
    saida = subprocess.check_output([
        "ffmpeg", "-v", "error", "-nostdin", "-xerror", "-hwaccel", "cuda",
        "-hwaccel_output_format", "cuda", "-i", str(destino), "-map", "0:v:0",
        "-an", "-filter_threads", "2", "-vf",
        "hwdownload,format=nv12,select=" + selecionar + ",scale=in_color_matrix=bt709",
        "-fps_mode", "passthrough", "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1",
    ], timeout=60)
    imagens = np.frombuffer(saida, np.uint8).reshape((len(AMOSTRAS), altura, largura, 3))
    pagina.set_viewport_size({"width": largura, "height": altura})
    pagina.goto(url + "/quadro.html")
    referencia = pagina.request.get(url + "/qa/vinil.json").json()
    referencia["montagem"]["formato"] = resultado["formato"]
    assert pagina.evaluate("v => window.composicao.preparar(v, [], {})", referencia)["quadros"] == 180

    def reduzir(im):
        return np.asarray(im.convert("RGB").resize((128, 128), Image.Resampling.BOX), dtype=np.int16)

    erros = []
    for i, frame in enumerate(AMOSTRAS):
        pagina.evaluate("f => window.composicao.mostrar(f)", frame)
        expect(pagina.locator(".st-arte-programada")).to_have_attribute("data-frame", str(frame))
        esperado = reduzir(Image.open(io.BytesIO(pagina.screenshot())))
        obtido = Image.fromarray(imagens[i])
        erro = float(np.abs(esperado - reduzir(obtido)).mean())
        assert erro <= 9, (resultado["formato"], frame, erro)
        erros.append(round(erro, 3))
        if os.environ.get("ESTUDIO_CAPTURAS_TESTE"):
            obtido.save(destino.with_name(f"{destino.stem}-{frame:03}.png"))
    return erros


def gravar_vinil(browser, url, janela, botao, auditar, captura):
    api = url + "/api/studio/"
    p = janela(browser, 1280)
    assert p.request.post(api + "chat/nova", data={}).ok
    p.goto(url + "/#/")
    chamadas = []
    p.on("request", lambda r: chamadas.append(r.url) if r.method == "POST" else None)
    botao(p, "Um pedido").click()
    campo = p.get_by_label("Mensagem para a IA", exact=True)
    campo.fill("Noite Orbital em 6 segundos")
    campo.press("Enter")
    plano = p.get_by_role("region", name="Plano de produção", exact=True)
    expect(plano).to_contain_text("Hoje, 20h")
    expect(p.locator(".st-trilha-tecnica")).to_have_count(1)
    assert chamadas.count(api + "chat") == 1
    botao(plano, "Salvar uma cópia").click()
    abrir = botao(plano, "Preparar MP4")
    expect(abrir).to_be_enabled()
    estado = p.request.get(api + "chat").json()
    recibo = estado["producao"]["salva"]
    ficha = p.request.get(api + "gravacoes/ficha/" + recibo["id"]).json()
    assert ficha["revisaoEdicao"] == recibo["versao"]
    assert [ficha[k] for k in ("fps", "quadros", "cenas", "bloqueios")] == [30, 180, 2, []]
    assert not any("/gravacoes" in u for u in chamadas)
    gravador = p.locator("dialog.st-grv[open]")
    dados = []
    with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, PANDORA_DADOS=tmp):
        with patch.object(sys, "path", [str(Path(__file__).resolve().parents[1]), *sys.path]):
            from pandora.nucleo.util import TravaGPU
        pasta = Path(os.environ.get("ESTUDIO_CAPTURAS_TESTE", tmp))
        comparar = janela(browser, 1080)
        for formatos in [("9:16", "4:5"), ("16:9",)]:
            abrir.click()
            expect(gravador).to_contain_text("180 quadros a 30 fps")
            for f in FORMATOS:
                b = gravador.locator(".st-grv-formatos").get_by_role("button", name=f)
                expect(b).to_have_attribute("aria-pressed", str(f != "16:9").lower())
                if formatos == ("16:9",):
                    b.click()
            ini = perf_counter()
            botao(gravador, "Gravar 2 arquivos" if len(formatos) == 2 else "Gravar MP4").click()
            expect(gravador).to_contain_text(re.compile(
                "Arquivo conferido|Não concluído|Interrompido"), timeout=240000)
            expect(gravador).to_contain_text("Arquivo conferido")
            tempo = round(perf_counter() - ini, 2)
            expect(gravador).to_contain_text("Sem som")
            j = p.request.get(api+"gravacoes").json()["trabalhos"][0]
            assert j["id"] == recibo["id"] and j["revisaoEdicao"] == recibo["versao"]
            assert j["etapa"] == "concluido" and not j["anterior"]
            assert tuple(r["formato"] for r in j["resultados"]) == formatos
            mapa = p.request.get(api+"saida/"+j["trabalhoId"]+"/edit.json").json()
            assert [c["frame"] for c in mapa] == [0, 90]
            assert [c["line"] for c in mapa] == ["Noite Orbital", "Hoje, 20h"]
            for r in j["resultados"]:
                formato = r["formato"]
                if len(formatos) == 2:
                    botao(gravador, formato).click()
                assert r["fps"] == 30 and r["quadros"] == 180 and r["segundos"] == 6
                assert (r["largura"], r["altura"]) == FORMATOS[formato]
                assert not r["som"] and r["erroMaximo"] <= 9 and r["amostras"] >= 3
                with p.expect_download() as baixa:
                    gravador.get_by_role("link", name=re.compile("Baixar MP4")).click()
                arquivo = pasta / ("Noite-Orbital-" + formato.replace(":", "x") + ".mp4")
                baixa.value.save_as(arquivo)
                with TravaGPU("FrameAnything · conferir cinco quadros do MP4"):
                    erros = _comparar_mp4(comparar, url, arquivo, r)
                prova = {"trabalho":j["trabalhoId"], "revisao":j["revisaoEdicao"], **r,
                         "segundosDoLote":tempo, "errosPorQuadro":dict(zip(AMOSTRAS, erros))}
                dados.append(prova)
                print("Vinil", json.dumps(prova, ensure_ascii=False), flush=True)
                captura(p, "saida-" + formato.replace(":", "x"))
            auditar(p)
            botao(gravador, "Fechar gravador").click()
        assert chamadas.count(api + "gravacoes") == 2
        (pasta / "vinil.json").write_text(json.dumps(dados, ensure_ascii=False, indent=2), encoding="utf8")
        comparar.close()
    p.close()


def conferir_reabertura(url):
    # Um segundo processo de navegador lê somente os bytes da fila restaurada.
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.environ.get("ESTUDIO_CHROME", "chrome") or None,
                                     headless=True, args=["--mute-audio", "--disable-background-networking"])
        p = browser.new_page()
        p.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url+"/") else r.abort())
        p.goto(url+"/api/studio/gravacoes")
        trabalhos = p.request.get(url+"/api/studio/gravacoes").json()["trabalhos"]
        total = 0
        for j in trabalhos:
            for r in j["resultados"]:
                arquivo = url + "/api/studio/saida/" + j["trabalhoId"] + "/" + r["arquivo"]
                info = p.evaluate("""async src=>{
                    const v = document.createElement('video');
                    v.muted = true;
                    document.body.append(v);
                    v.src = src;
                    try {
                        await v.play();
                        await new Promise((ok, fail) => {
                            const limite = setTimeout(() => fail(Error('MP4')), 6000);
                            v.ontimeupdate = () => { if(v.currentTime > 0) {clearTimeout(limite);ok();} };
                        });
                        return [v.videoWidth, v.videoHeight, v.duration];
                    } finally { v.pause(); v.remove(); }
                }""", arquivo)
                assert info[:2] == [r["largura"], r["altura"]] and abs(info[2] - r["segundos"]) < .05
                total += 1
        assert total == 6
        print("Após reabrir com os recursos desligados, reprodução confirmada em", total, "arquivos")
        browser.close()


if __name__ == "__main__":
    conferir_reabertura(sys.argv[1])
