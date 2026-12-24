"""Mede até o segundo quadro depois do input. Não é INP de usuários reais."""
from math import ceil
import os

from playwright.sync_api import expect


def testar(browser, janela, abrir, botao):
    pag = janela(browser, 1440)
    pag.emulate_media(reduced_motion="no-preference")
    envios, fluxos = [], []

    def contar(req):
        if req.url.endswith("/chat") and req.method == "POST":
            envios.append(req.post_data_json["texto"])
        if req.url.endswith("/chat/eventos"):
            fluxos.append(req.url)

    pag.on("request", contar)
    abrir(pag, "/")
    campo = pag.get_by_label("Mensagem para a IA")
    com_cartao = os.environ.get("ESTUDIO_QA_CARTAO") == "1"
    if com_cartao:
        botao(pag, "Um pedido").click(timeout=5000)
    campo.fill("Teste de fluidez")
    expect(botao(pag, "Enviar")).to_be_enabled()
    pag.evaluate("""() => {
      window.qa = {inicio: [], durante: [], grupo: 'inicio', longas: [], atualizacoes: 0};
      new PerformanceObserver(list => {
        for (const e of list.getEntries()) qa.longas.push(Math.round(e.duration));
      }).observe({type:'longtask'});
      addEventListener('input', e => {
        if (!e.target.closest('.st-compositor')) return;
        const inicio = performance.now(), grupo = qa[qa.grupo];
        requestAnimationFrame(() => requestAnimationFrame(() => grupo.push(Math.round(performance.now()-inicio))));
      }, true);
      new MutationObserver(registros => {
        if (registros.some(r => r.target.parentElement?.closest('.st-conv-texto'))) qa.atualizacoes++;
      }).observe(document.body, {subtree: true,characterData: true});
    }""")
    campo.press("Enter")
    expect(botao(pag, "Parar resposta")).to_be_visible()
    expect(pag.locator(".st-conv-msg").last).to_contain_text("f1 f2 f3")
    rascunho = "Quero cortes no ritmo, legenda grande e um final curto."
    campo.press_sequentially(rascunho, delay=9)
    expect(campo).to_have_value(rascunho)
    if com_cartao:
        expect(pag.locator(".st-producao")).to_be_visible()
    # Referência do próprio fluxo, sem atrasar a primeira interação para mascarar a partida.
    expect(pag.locator(".st-conv-msg").last).to_contain_text("f240 f241", timeout=20000)
    expect(botao(pag, "Parar resposta")).to_be_visible()
    pag.evaluate("qa.grupo = 'durante'")
    detalhe = " Corte ao som da batida."
    campo.press_sequentially(detalhe, delay=9)
    expect(campo).to_have_value(rascunho + detalhe)
    pag.get_by_role("link", name="Campanhas", exact=True).click()
    expect(pag.get_by_label("Filtrar variações")).to_be_visible()
    pag.locator(".studio-brand").click()
    expect(campo).to_have_value(rascunho + detalhe)
    expect(botao(pag, "Parar resposta")).not_to_be_visible(timeout=30000)
    resposta = " ".join("f" + str(i) for i in range(1, 481))
    expect(pag.locator(".st-conv-msg").last).to_contain_text(resposta)
    assert len(fluxos) == 1 and envios == ["Teste de fluidez"], (len(fluxos), len(envios))
    if com_cartao:
        expect(botao(pag, "Salvar uma cópia")).to_be_enabled()
        expect(pag.locator(".st-prod-cenas .st-arte-programada")).to_have_count(2)
    print("Com cartão" if com_cartao else "Chat comum")
    dados = pag.evaluate("qa")
    for fase, texto in [("inicio", rascunho), ("durante", detalhe)]:
        tempos = sorted(dados[fase])
        assert len(tempos) == len(texto), (fase, len(tempos), len(texto))
        print(f"{fase} · {len(tempos)} teclas, do input ao segundo quadro em ms · mediana {tempos[len(tempos)//2]}, "
              f"p95 {tempos[ceil(.95*len(tempos))-1]}, máximo {max(tempos)}.")
    print(f"480 fragmentos, um envio, uma conexão. Atualizações observadas no texto {dados['atualizacoes']}. "
          f"Tarefas acima de 50 ms {dados['longas']}.")
    pag.close()
