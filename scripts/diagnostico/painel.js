const $ = id => document.getElementById(id);
const hora = new Intl.DateTimeFormat("pt-BR", {hour:"2-digit", minute:"2-digit", second:"2-digit", fractionalSecondDigits:3});
const normalizar = s => s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
const urgente = l => l.tipo === "erro" || l.tipo === "aviso";
const duracao = ms => ms == null ? "—" : ms < 1000 ? ms.toLocaleString("pt-BR",{maximumFractionDigits:3})+" ms" : ms < 60000 ? (ms/1000).toFixed(1).replace(".",",")+" s" : tempo(ms);
const bytesTexto = b => b == null ? "—" : b < 1024 ? b + " B" : (b / 1024).toFixed(1).replace(".", ",") + " KiB (" + b + " B)";
const rotulosFormato = [["completo", "completo"], ["compacto", "compacto"], ["edicao", "edição"], ["3d", "3D"], ["motor", "troca de motor"], ["desconhecido", "desconhecido"]];
const rotulosMotivoRecusa = [
  ["tamanho_excedido", "tamanho"], ["quantidade_formas_chaves", "formas/chaves"],
  ["ordem_chaves", "ordem de chaves"], ["cena_alvo", "cena/alvo"],
  ["formato_invalido", "formato"], ["motor_invalido", "motor"],
  ["permissao_turno", "turno"], ["desconhecido", "outro"],
];
function resumoMotivosPrograma(pc) {
  if (!pc?.porMotivoRecusa) return "";
  const partes = [];
  for (const [chave, rotulo] of rotulosMotivoRecusa) {
    const n = pc.porMotivoRecusa[chave];
    if (n > 0) partes.push(rotulo + " " + n + "×");
  }
  return partes.join(", ");
}
function resumoMotivosTxt(pc) {
  if (!pc?.porMotivoRecusa) return "nenhum";
  const partes = [];
  for (const [chave] of rotulosMotivoRecusa) {
    const n = pc.porMotivoRecusa[chave];
    if (n > 0) partes.push(chave + ":" + n);
  }
  return partes.length ? partes.join(",") : "nenhum";
}
function resumoFormatosPrograma(pc) {
  if (!pc?.porFormato) return "";
  const partes = [];
  for (const [chave, rotulo] of rotulosFormato) {
    const f = pc.porFormato[chave];
    if (f?.chamadas > 0) partes.push(rotulo + " " + f.chamadas + "× (" + f.bytesTotal + " B)");
  }
  if (pc.recusadas > 0) {
    const motivos = resumoMotivosPrograma(pc);
    partes.push("recusadas " + pc.recusadas + "× (" + pc.bytesRecusadas + " B" + (motivos ? ": " + motivos : "") + ")");
  }
  return partes.join(" · ");
}
function resumoFormatosTxt(pc) {
  if (!pc?.porFormato) return "nenhum";
  const partes = [];
  for (const [chave] of rotulosFormato) {
    const f = pc.porFormato[chave];
    if (f?.chamadas > 0) partes.push(chave + ":" + f.chamadas + "(" + f.bytesTotal + "B)");
  }
  return partes.length ? partes.join(",") : "nenhum";
}
function tempo(ms) {
  const s = Math.max(0,Math.floor(ms/1000));
  const dois = n => String(n).padStart(2,"0");
  return (s >= 3600 ? dois(Math.floor(s/3600))+":" : "") + dois(Math.floor(s/60)%60)+":"+dois(s%60);
}

let dados, filtro = "Todos", conectado = false, linhas = [], pausa = null, ocultarAte = 0;
function filtradas() {
  const busca = normalizar($("busca").value.trim());
  return (pausa ?? linhas).filter(l => {
    if (filtro === "Alertas" ? !urgente(l) : filtro !== "Todos" && filtro !== l.grupo) return false;
    return !busca || normalizar([l.tipo,l.grupo,l.evento,l.detalhe,l.medicao || "",hora.format(l.hora)].join(" ")).includes(busca);
  });
}
function mostrar() {
  const lista = filtradas();
  const todos = pausa ?? linhas;
  const alertas = todos.filter(urgente).length;
  $("quantos").textContent = alertas;
  $("quantos").dataset.ativo = alertas>0;
  $("contagem").textContent = lista.length + " de " + todos.length + (todos.length===1?" evento":" eventos");
  $("baixar").disabled = !lista.length;
  $("baixar-json").disabled = !todos.length && !dados?.pedido;
  $("limpar").disabled = !todos.length;
  $("vazio").hidden = !!lista.length;
  $("vazio").textContent = todos.length ? "Nenhum evento corresponde ao filtro." : "Aguardando novos eventos…";
  const fragmento = document.createDocumentFragment();
  for (const l of lista) {
    const row = document.createElement("tr");
    row.insertCell().textContent = hora.format(l.hora);
    const grupo = row.insertCell();
    grupo.dataset.grupo = grupo.textContent = l.grupo;
    const evento = document.createElement("span");
    evento.className = "nivel " + l.tipo;
    evento.textContent = l.evento;
    evento.title = {ok:"Concluído",info:"Informação",aviso:"Aviso",erro:"Erro"}[l.tipo];
    row.insertCell().append(evento);
    row.insertCell().textContent = l.detalhe || "—";
    row.insertCell().textContent = duracao(l.ms);
    fragmento.appendChild(row);
  }
  $("log").replaceChildren(fragmento);
}
function atualizar() {
  const p = dados?.pedido;
  const chat = conectado && dados?.canais.chat;
  const video = conectado && dados?.canais.video;
  for (const [id,ok,nome] of [["chat",chat,"Chat"],["video",video,"Gravação"]]) {
    $(id).dataset.ok = ok;
    $(id).textContent = nome + (ok ? (id === "video" ? " conectada" : " conectado") : " sem sinal");
  }
  $("rotulo").textContent = p ? "Pedido " + p.numero : "Pedido atual";
  $("fase").textContent = !chat ? "Sem conexão" : p?.fase ?? "Aguardando pedido";
  $("modelo").hidden = !p?.modelo;
  $("modelo").textContent = p?.modelo ?? "";
  $("medicao").hidden = !p?.medicao;
  $("medicao").textContent = p?.medicao ? "ID efêmero · " + p.medicao : "";
  $("total").textContent = p ? tempo((p.fim ?? Date.now())-p.inicio) : "—";
  $("sinal").textContent = p && !p.fim ? tempo(Date.now()-p.sinal) : "—";
  $("sinal").dataset.alerta = !!(chat && p && !p.fim && dados.alerta);
  const m = p?.marcos, t = p?.tempos, f = p?.ferramentas;
  $("m-envio").textContent = m?.envio ? hora.format(m.envio) : "—";
  $("m-sinal").textContent = duracao(t?.primeiroSinalMs);
  $("m-acao").textContent = duracao(t?.primeiraAcaoMs);
  $("m-rascunho").textContent = duracao(t?.primeiroRascunhoMs);
  $("m-previa").textContent = duracao(t?.primeiraPreviaMs);
  $("m-previa").dataset.ok = t?.primeiraPreviaMs != null;
  const semPrevia = !!(p && p.fim != null && t?.primeiraPreviaMs == null);
  $("m-previa-nota").hidden = !semPrevia && t?.previaAposFimMs == null;
  $("m-previa-nota").textContent = semPrevia ? "Sem evento de prévia visível"
    : t?.previaAposFimMs != null ? "+" + duracao(t.previaAposFimMs) + " após fim" : "";
  $("m-fim").textContent = duracao(t?.fimMs);
  $("f-duracao").textContent = f && f.chamadas ? f.chamadas + "× · " + duracao(f.duracaoTotalMs) : "—";
  $("f-mcp").hidden = !(f && f.idaVoltaMedicoes > 0);
  $("f-mcp").textContent = f && f.idaVoltaMedicoes > 0 ? "MCP ida/volta · " + duracao(f.idaVoltaTotalMs) : "";
  $("f-intervalo").textContent = f && f.intervalos ? f.intervalos + "× · " + duracao(f.intervaloTotalMs) : "—";
  $("f-intervalo-max").hidden = !(f && f.intervalos > 0);
  $("f-intervalo-max").textContent = f && f.intervalos > 0 ? "Maior espera · " + duracao(f.maiorIntervaloMs) : "";
  $("f-recusas").textContent = f ? f.rejeicoes + " / " + f.correcoes : "0 / 0";
  $("f-recusas").dataset.alerta = !!(f && f.rejeicoes > 0);
  const pc = p?.programarCena;
  $("f-programa").textContent = pc && pc.chamadas > 0 ? pc.chamadas + "× · " + bytesTexto(pc.bytesTotal) : "—";
  const tiposTexto = resumoFormatosPrograma(pc);
  $("f-programa-tipos").hidden = !tiposTexto;
  $("f-programa-tipos").textContent = tiposTexto;
  const v = dados?.video;
  $("gravacao").textContent = !video ? "Sem conexão" : !v ? "Livre" :
    v.fase + " · " + v.progresso + "%" + (dados.quantidade>1 ? " (+" + (dados.quantidade-1) + ")" : "");
  const avisos = [];
  if (!chat || !video) avisos.push("Tentando reconectar ao " + (conectado ? "estúdio na porta 31727." : "painel de diagnóstico."));
  else if (dados.alerta && p && !p.fim) avisos.push("O pedido continua aberto. A IA não enviou novos sinais desde o último evento.");
  if (pausa) {
    const novos = linhas.filter(l => l.id > (pausa[0]?.id ?? ocultarAte)).length;
    avisos.push("Lista pausada. A captura continua" + (novos ? " · " + novos + (novos === 1 ? " novo evento." : " novos eventos.") : "."));
  }
  $("aviso").hidden = !avisos.length;
  $("aviso").textContent = avisos.join(" ");
}
function pausar(valor) {
  pausa = valor ? linhas : null;
  $("pausa").setAttribute("aria-pressed",String(valor));
  $("pausa").querySelector("span").textContent = valor ? "Retomar" : "Pausar";
  $("icone-pausa").setAttribute("d",valor?"M7 4l12 8-12 8z":"M8 5v14M16 5v14");
  mostrar();
  atualizar();
}
$("pausa").onclick = () => pausar(!pausa);
$("limpar").onclick = () => {
  ocultarAte = dados?.ultimo ?? 0;
  linhas = [];
  pausar(false);
};
$("filtros").onclick = e => {
  const botao = e.target.closest("button");
  if (!botao) return;
  filtro = botao.id === "alertas" ? "Alertas" : botao.textContent;
  for (const b of $("filtros").children) b.setAttribute("aria-pressed",String(b === botao));
  mostrar();
};
$("busca").oninput = mostrar;
$("baixar").onclick = () => {
  const cabecalho = ["FrameAnything · Diagnóstico · UTC"];
  const p = dados?.pedido;
  if (p) {
    const t = p.tempos, f = p.ferramentas, pc = p.programarCena;
    cabecalho.push([
      "Resumo", "pedido=" + p.numero, "id=" + p.medicao,
      "sinal=" + duracao(t.primeiroSinalMs), "acao=" + duracao(t.primeiraAcaoMs),
      "rascunho=" + duracao(t.primeiroRascunhoMs), "previa=" + duracao(t.primeiraPreviaMs),
      "fim=" + duracao(t.fimMs), "ferramentas=" + duracao(f.duracaoTotalMs),
      "intervalos=" + duracao(f.intervaloTotalMs), "rejeicoes=" + f.rejeicoes, "correcoes=" + f.correcoes,
      "programar_cena_bytes_acao=" + (pc?.bytesTotal ?? 0),
      "programar_cena_chamadas=" + (pc?.chamadas ?? 0),
      "programar_cena_recusadas=" + (pc?.recusadas ?? 0),
      "programar_cena_formatos=" + resumoFormatosTxt(pc),
      "programar_cena_motivos=" + resumoMotivosTxt(pc),
    ].join("\t"));
    cabecalho.push("Nota\tprogramar_cena mede bytes UTF-8 do JSON de argumentos da ação (não são tokens nem toda a resposta da IA).");
  }
  const texto = filtradas().reverse().map(l =>
    [new Date(l.hora).toISOString(), l.medicao || "—", l.tipo, l.grupo, l.evento, l.detalhe, duracao(l.ms)].join("\t"));
  const url = URL.createObjectURL(new Blob([cabecalho.join("\n") + "\n", texto.join("\n")],{type:"text/plain;charset=utf-8"}));
  const a = document.createElement("a");
  a.href = url;
  a.download = "FrameAnything-log-" + new Date().toISOString().slice(0,19).replaceAll(":","-") + ".txt";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
};
$("baixar-json").onclick = async () => {
  try {
    const r = await fetch("/relatorio.json");
    if (!r.ok) return;
    const blob = new Blob([await r.text()], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "FrameAnything-diagnostico-" + new Date().toISOString().slice(0,19).replaceAll(":","-") + ".json";
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  } catch { /* Ignora erro transitório ao baixar relatório local. */ }
};

const fluxo = new EventSource("/eventos");
fluxo.onmessage = e => {
  const { estado, linhas:novas } = JSON.parse(e.data);
  conectado = true;
  if (dados?.sessao !== estado.sessao) {
    linhas = [];
    ocultarAte = 0;
    if (pausa) pausar(false);
    else mostrar();
  }
  dados = estado;
  const desde = linhas[0]?.id ?? ocultarAte;
  const novasLinhas = novas.filter(l=>l.id>desde);
  if (novasLinhas.length) {
    linhas = novasLinhas.reverse().concat(linhas).slice(0,300);
    if (!pausa) mostrar();
  }
  atualizar();
};
fluxo.onerror = () => { conectado = false; atualizar(); };
mostrar();
setInterval(atualizar,1000);
