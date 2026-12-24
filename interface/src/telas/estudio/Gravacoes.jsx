import { tr, regional } from "../../i18n/locale.js";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Check, CircleAlert, CircleCheck, Clock3, Cpu, Download, FileJson, Film, HardDrive, ListVideo, LoaderCircle, Lock, RefreshCw, Settings, ShieldCheck, Volume2, VolumeX, X } from "lucide-react";
import { abrirGravacao, arquivosPara, artesElegiveis, avaliarMotorCena, bloqueiosMotoresFicha, carregarFichas, etapas, identificarMotor, linkSaida, MOTORES_OPCIONAIS, motoresCenaParaFicha, motoresTrabalho, nomeMotor, normalizarVersao, pedir, quadroReal, resumoMotoresTrabalho, temArtesElegiveis, voltarAoCinetic } from "../../studio/gravacao.js";
import { ID_EXEMPLO } from "../../studio/exemploCinetic.js";
import { FORMATOS } from "../../studio/montagem.js";
import { avisoAtivo, prepararSom } from "../../studio/sonsEstudio.js";
import "../../estilo/gravacoes.css";

const redondo = n=>n.toLocaleString(regional(),{maximumFractionDigits:2});
const tempo = n=>redondo(n)+" s";
const data = iso => new Date(iso).toLocaleString(regional(),{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});
const contar = (n,um,muitos)=>n+" "+(n===1?um:muitos);
const tamanhos=() => ({"9:16":tr("Portrait"),"4:5":"Feed","16:9":tr("Landscape")});
const prontos = lista => lista.filter(f=>!f.bloqueios.length);

function Formatos({formatos,mudar,varios}) {
  return <fieldset className="st-grv-formatos"><legend>{tr("Output formats")}</legend>
    <div>{Object.entries(FORMATOS).map(([f,[largura,altura]])=><button type="button" key={f}
      aria-pressed={formatos.includes(f)} onClick={()=>mudar(formatos.includes(f)?formatos.filter(v=>v!==f):[...formatos,f])}>
      <span className="st-grv-moldura"><i style={{aspectRatio:f.replace(":","/")}}/></span>
      <span><strong>{tamanhos()[f]} · {f}</strong><small>{largura} × {altura} px</small></span>
      <Check aria-hidden="true" size={15}/>
    </button>)}</div>
    {varios && <button className="st-grv-link" aria-pressed={!formatos.length} type="button" onClick={()=>mudar([])}>
      {!formatos.length && <Check size={14}/>}{tr("Match each edit’s aspect ratio")}</button>}
  </fieldset>;
}

function Protecao({grupo,outras,valor,mudar}) {
  const {modo,todas,faixa}=valor;
  const ativa=grupo || todas;
  const ajustar=opcoes=>mudar(v=>({...v,...opcoes}));
  return <section className="st-grv-privacidade" aria-label={tr("Phone number protection")}>
    <strong><ShieldCheck size={18} aria-hidden="true"/>{grupo?tr("Automatic group protection"):tr("Phone number protection")}</strong>
    {outras && <label className="st-grv-termo">
      <input type="checkbox" checked={todas} onChange={e=>ajustar({todas:e.target.checked})}/>
      {grupo?tr("Also protect other videos and images"):tr("Protect videos and images in this export")}
    </label>}
    {ativa && <>
      <small>{tr("The studio covers phone numbers before applying effects and checks every MP4 frame locally. Protected clips are muted.")}</small>
      <div className="st-grv-opcoes" role="group" aria-label={tr("What to cover in protected media")}>
        {["numeros","texto"].map(m=><button className="st-btn st-btn-sm" key={m} type="button" aria-pressed={modo===m}
          onClick={()=>ajustar({modo:m})}>{modo===m && <Check size={15} aria-hidden="true"/>}{m==="texto"?tr("All text"):tr("Phone numbers")}</button>)}
      </div>
      <small>{modo==="texto"?tr("Cover detected text lines, including messages and prices."):tr("Uncertain lines may also be covered. Names and photos may still be visible.")}</small>
      <label className="st-grv-termo"><input type="checkbox" checked={!!faixa}
        onChange={e=>ajustar({faixa:e.target.checked?[0,15]:undefined})}/>{tr("Also cover a fixed band")}</label>
      {faixa && <div className="st-grv-limites">
        <div aria-hidden="true" className="st-grv-diagrama"><i style={{top:faixa[0]+"%",height:faixa[1]-faixa[0]+"%"}}/></div>
        <div>
          <label>{tr("From the top ·")} {faixa[0]}%<input type="range" min="0" max="99" value={faixa[0]} aria-valuetext={faixa[0]+tr("% from the top")}
            onChange={e=>{const a=+e.target.value; ajustar({faixa:[a,Math.max(a+1,Math.min(a+90,faixa[1]))]});}}/></label>
          <label>{tr("To ·")} {faixa[1]}%<input type="range" min="1" max="100" value={faixa[1]} aria-valuetext={faixa[1]+tr("% from the top")}
            onChange={e=>{const b=+e.target.value; ajustar({faixa:[Math.min(b-1,Math.max(b-90,faixa[0])),b]});}}/></label>
        </div>
        <small>{tr("Across the full width of the original media before cropping. Applies to all protected files in this selection.")}</small>
      </div>}
    </>}
  </section>;
}

function mensagemBloqueioMotor(estado) {
  const esperado = identificarMotor({ motor: estado.motor, versao: estado.versaoEsperada });
  const instalado = identificarMotor({ motor: estado.motor, versao: estado.versaoInstalada });
  switch (estado.bloqueio) {
    case "carregando":
      return tr("Checking {0} before exporting…", nomeMotor(estado.motor));
    case "indisponivel":
      return estado.tridimensional
        ? tr("Couldn’t verify {0}. Open Settings before exporting this 3D scene.", esperado)
        : tr("Couldn’t verify {0}. Open Settings or choose another 2D engine.", esperado);
    case "incompativel":
      return estado.tridimensional
        ? tr("{0} is unavailable on this computer. 3D scenes require RAEA.", esperado)
        : tr("{0} is unavailable on this computer. Choose another 2D engine to export.", esperado);
    case "ausente":
      return estado.tridimensional
        ? tr("{0} is not installed. Install and verify it in Settings to export this 3D scene.", esperado)
        : tr("{0} is not installed. Install it in Settings or choose another 2D engine.", esperado);
    case "nao_verificado":
      return estado.tridimensional
        ? tr("{0} is not verified yet. Verify it in Settings to export this 3D scene.", esperado)
        : tr("{0} is not verified yet. Verify it in Settings or choose another 2D engine.", esperado);
    case "versao_diferente":
      return estado.tridimensional
        ? tr("AI chose {0}, but {1} is installed. Switch versions in Settings to export this 3D scene.", esperado, instalado)
        : tr("AI chose {0}, but {1} is installed. Switch versions in Settings or choose another 2D engine.", esperado, instalado);
    default:
      return "";
  }
}

// A prévia do editor é aproximada no 3D. Aqui o motor escolhido desenha um instante, na fila da placa.
function QuadroReal({ficha,arte,escolhas,estadoMotores}) {
  const [n,mover]=useState(()=>Math.floor(arte.quadros/2));
  const [foto,mostrar]=useState(null);
  const [erro,falhar]=useState("");
  const [espera,esperar]=useState(null);
  useEffect(()=>()=>espera?.abort(),[espera]);
  useEffect(()=>()=>{ if (foto) URL.revokeObjectURL(foto.url); },[foto]);
  async function desenhar() {
    const controle=new AbortController();
    esperar(controle);
    falhar("");
    try {
      const url=URL.createObjectURL(await quadroReal(ficha,arte.inicio+n,escolhas,estadoMotores,controle.signal));
      if (controle.signal.aborted) return URL.revokeObjectURL(url);
      mostrar({url,n});
    } catch (e) { if (!controle.signal.aborted) falhar(e.message); }
    esperar(atual=>atual===controle?null:atual);
  }
  const instante=q=>tempo(q/ficha.fps);
  return <details className="st-grv-quadro" data-quadro-real={arte.cena}>
    <summary>{tr("See a real frame")}</summary>
    <div className="st-grv-quadro-controles">
      <label><span>{tr("Moment")} · {instante(n)}</span>
        <input type="range" min={0} max={arte.quadros-1} value={n} aria-valuetext={instante(n)} disabled={!!espera}
          onChange={e=>mover(Number(e.target.value))}/></label>
      {espera
        ? <button type="button" className="st-btn st-btn-sm" onClick={()=>{espera.abort();esperar(null);}}><X size={14} aria-hidden="true"/>{tr("Cancel")}</button>
        : <button type="button" className="st-btn st-btn-sm" onClick={desenhar}>{tr("Render this frame")}</button>}
    </div>
    <small role="status">{espera ? tr("Rendering with the scene’s engine. It waits for its turn if an export is running.")
      : foto ? tr("Frame at {0}, rendered by the export engine.",instante(foto.n)) : ""}</small>
    {erro && <small role="alert">{erro}</small>}
    {foto && <img src={foto.url} alt={tr("Scene {0} at {1}",arte.cena,instante(foto.n))} style={{aspectRatio:ficha.formato.replace(":","/")}}/>}
  </details>;
}

function MotoresArte({fichas,varios,estadoMotores,carregandoMotores,erroMotores,escolhas,mudar,voltarIA,voltarTodasIA,limpar,fechar}) {
  const prefixoId=useId();
  if (!fichas.length) return null;
  const mapaMotores=new Map((estadoMotores?.motores ?? []).map(m=>[m.id,m]));
  const compativel=estadoMotores?.compativel !== false;
  const opcoesEstado={carregando:carregandoMotores,erro:erroMotores};
  const abrirConfiguracoes=()=>{fechar();location.hash="/configuracoes/motores";};
  const grupos=fichas.map(f=>{
    const selecionados=escolhas[f.id] || {};
    const cenas=artesElegiveis(f).map(arte=>{
      const estado=avaliarMotorCena(arte,selecionados[arte.cena],estadoMotores,opcoesEstado);
      const base=avaliarMotorCena(arte,undefined,estadoMotores,opcoesEstado);
      return { arte, estado, base };
    });
    return { ficha:f, cenas, selecionados };
  });
  const todasCenas=grupos.flatMap(g=>g.cenas);
  const temEscolhaIA=todasCenas.some(c=>!!c.arte.escolha);
  const tem3D=todasCenas.some(c=>c.estado.tridimensional);
  const tem2DExterno=todasCenas.some(c=>!c.estado.tridimensional && c.estado.motor!=="cinetic");
  const totalSobrescritasIA=todasCenas.filter(c=>!!c.arte.escolha && c.estado.manualAtivo).length;
  const bloqueios=todasCenas.map(c=>c.estado).filter(e=>e.bloqueio && e.bloqueio!=="carregando");
  const temEscolhaExternaOu3D=todasCenas.some(c=>c.estado.tridimensional || (c.estado.motorIA && MOTORES_OPCIONAIS.includes(c.estado.motorIA)));
  const tem2DComEscolhaExterna=todasCenas.some(c=>!c.estado.tridimensional && c.estado.motorIA && MOTORES_OPCIONAIS.includes(c.estado.motorIA));
  function rotuloOpcao(id, arte, base) {
    const info=mapaMotores.get(id);
    const nome=info?.nome || nomeMotor(id);
    if (arte?.escolha?.motor===id) {
      const rotuloIA=identificarMotor(arte.escolha);
      if (base?.bloqueio==="carregando") return tr("{0} · Checking…",rotuloIA);
      if (base?.bloqueio==="versao_diferente") return tr("{0} · Different version",rotuloIA);
      if (base?.bloqueio==="nao_verificado") return tr("{0} · Verify first",rotuloIA);
      if (base?.bloqueio==="incompativel") return tr("{0} · Unavailable on this PC",rotuloIA);
      if (base?.bloqueio==="ausente" || base?.bloqueio==="indisponivel") return tr("{0} · Not installed",rotuloIA);
      return tr("{0} · AI choice",rotuloIA);
    }
    if (carregandoMotores) return tr("{0} · Checking…",nome);
    if (info?.pronto===true) {
      const versao=normalizarVersao(info.instalada || info.versao);
      return versao ? tr("{0} v{1} · Experimental",nome,versao) : tr("{0} · Experimental",nome);
    }
    if (!compativel) return tr("{0} · Unavailable on this PC",nome);
    if (info?.instalada) return tr("{0} · Verify first",nome);
    return tr("{0} · Not installed",nome);
  }
  function estadoChip(id) {
    const info=mapaMotores.get(id);
    const nome=info?.nome || nomeMotor(id);
    if (info?.pronto===true) {
      const versao=normalizarVersao(info.instalada || info.versao);
      return { pronto:true, texto:versao ? tr("{0} v{1} · Ready",nome,versao) : tr("{0} · Ready",nome) };
    }
    if (!compativel) return { pronto:false, texto:tr("{0} · Unavailable on this PC",nome) };
    if (info?.instalada) return { pronto:false, texto:tr("{0} · Verify in Settings",nome) };
    return { pronto:false, texto:tr("{0} · Not installed",nome) };
  }
  return <section className="st-grv-motores" aria-label={tem3D?tr("Scene art engines"):tr("Vector art engine")}>
    <div className="st-grv-motores-topo">
      <strong>
        <Cpu size={17} aria-hidden="true"/>
        {tem3D?tr("Scene art engines"):tr("Vector art engine")}
        <span className="st-grv-tag">{tr("Experimental")}</span>
      </strong>
      {(tem2DExterno || totalSobrescritasIA>1) && <div className="st-grv-motores-acoes">
        {totalSobrescritasIA>1 && <button type="button" className="st-grv-link" data-acao="voltar-ia-todas" onClick={voltarTodasIA}>
          {tr("Restore AI choices")}
        </button>}
        {tem2DExterno && <button type="button" className="st-grv-link" data-acao="voltar-cinetic"
          title={tem3D?tr("Switches 2D scenes to Cinetic. 3D scenes stay on RAEA."):undefined}
          onClick={limpar}>{tr("Reset to Cinetic")}</button>}
      </div>}
    </div>
    <small className="st-grv-motores-nota">
      {temEscolhaIA || tem3D
        ? tr("The AI pre-selects each scene’s engine. You can override 2D scenes for this export; 3D scenes stay on RAEA. Final assembly, audio and captions stay on Cinetic.")
        : tr("Experimental engines for vector art scenes. Applies only to this export, without changing the project. Final assembly, audio and captions stay on Cinetic.")}
    </small>
    {carregandoMotores ? (
      <small className="st-grv-motores-status" role="status">{tr("Checking optional engines…")}</small>
    ) : (
      <div className="st-grv-motores-estado">
        {erroMotores ? (
          <small role="status">{temEscolhaExternaOu3D
            ? (tem2DComEscolhaExterna ? tr("Couldn’t check optional engines. Open Settings or switch 2D scenes to Cinetic.") : tr("Couldn’t check optional engines."))
            : tr("Couldn’t check optional engines. Exporting with Cinetic.")}</small>
        ) : (
          <div className="st-grv-motores-chips">
            {MOTORES_OPCIONAIS.map(id=>{
              const chip=estadoChip(id);
              return <span key={id} className="st-grv-motor-chip" data-motor={id} data-pronto={chip.pronto}>{chip.texto}</span>;
            })}
          </div>
        )}
        <small className="st-grv-motores-caminho">
          {tr("Install or verify in")}{" "}
          <a className="st-grv-link st-grv-motores-atalho" href="#/configuracoes/motores"
            onClick={e=>{e.preventDefault();abrirConfiguracoes();}}>
            {tr("Settings → Engines")}
          </a>
        </small>
      </div>
    )}
    <div className="st-grv-motores-lista">
      {grupos.map(({ficha:f,cenas,selecionados},idx)=><div className="st-grv-motor-grupo" key={f.id}>
        {(varios || fichas.length>1) && <div className="st-grv-motor-video"><b>{f.nome}</b><small>{f.code}</small></div>}
        {cenas.map(({arte:a,estado,base})=>{
          const idCampo=`${prefixoId}-${idx}-${a.cena}`;
          const idAviso=`${idCampo}-aviso`;
          const duracao=a.quadros>0 && f.fps>0 ? tempo(a.quadros/f.fps) : "";
          const detalhe=!!(a.escolha || a.tridimensional || estado.bloqueio);
          const aviso=mensagemBloqueioMotor(estado);
          const versao3D=a.escolha?.versao || mapaMotores.get("raea")?.instalada || mapaMotores.get("raea")?.versao || "";
          const rotulo3D=identificarMotor({motor:"raea",versao:versao3D});
          return <div className="st-grv-motor-cena" key={a.cena} data-ficha={f.id} data-cena={a.cena}
            data-detalhe={detalhe || undefined} data-tridimensional={a.tridimensional || undefined}
            data-bloqueado={estado.bloqueio ? "true" : undefined}>
            {a.tridimensional ? (
              <div className="st-grv-motor-cena-rotulo">
                <span>{tr("Scene {0}",a.cena)}</span>
                <span className="st-grv-tag st-grv-tag-3d">3D</span>
                {duracao && <small>{duracao}</small>}
              </div>
            ) : (
              <label htmlFor={idCampo}>
                <span>{tr("Scene {0}",a.cena)}</span>
                {duracao && <small>{duracao}</small>}
              </label>
            )}
            {a.tridimensional ? (
              <div className="st-grv-motor-travado" data-ficha={f.id} data-cena={a.cena}
                data-motor="raea" data-travado="true" aria-label={tr("Scene {0} locked to RAEA (3D)",a.cena)}>
                <Lock size={14} aria-hidden="true"/>
                <span>{rotulo3D} · {tr("3D only")}</span>
              </div>
            ) : (
              <select id={idCampo} className="st-select" data-ficha={f.id} data-cena={a.cena}
                aria-describedby={aviso ? idAviso : undefined}
                value={estado.motor} onChange={e=>mudar(f.id,a.cena,e.target.value)}>
                <option value="cinetic">
                  {a.escolha?.motor==="cinetic" ? tr("{0} · AI choice",identificarMotor(a.escolha)) : tr("Cinetic (default)")}
                </option>
                {MOTORES_OPCIONAIS.map(id=>{
                  const ehEscolhaIA=a.escolha?.motor===id;
                  const pronto=ehEscolhaIA ? !base.bloqueio : mapaMotores.get(id)?.pronto===true;
                  return <option key={id} value={id} disabled={!pronto}>{rotuloOpcao(id,a,base)}</option>;
                })}
              </select>
            )}
            {a.escolha && <div className="st-grv-motor-escolha" data-motor-ia={a.escolha.motor}>
              <div className="st-grv-motor-escolha-topo">
                <span className="st-grv-motor-ia-badge">{tr("Chosen by AI")}</span>
                <span className="st-mono st-grv-motor-ia-id">{identificarMotor(a.escolha)}</span>
                {estado.manualAtivo && <>
                  <span className="st-grv-motor-manual">{tr("Manual override")}</span>
                  <button type="button" className="st-grv-link st-grv-motor-voltar-ia"
                    data-acao="voltar-ia" data-ficha={f.id} data-cena={a.cena}
                    onClick={()=>voltarIA(f.id,a.cena)}>{tr("Restore AI choice")}</button>
                </>}
              </div>
              {a.escolha.motivo && <p className="st-grv-motor-motivo">{a.escolha.motivo}</p>}
            </div>}
            {aviso && <p id={idAviso} className="st-grv-motor-bloqueio" data-motivo={estado.bloqueio}
              role={estado.bloqueio==="carregando" ? "status" : "alert"}>{aviso}</p>}
            {!estado.bloqueio && a.quadros>0 && a.inicio>=0 && !f.bloqueios.length &&
              <QuadroReal key={estado.motor} ficha={f} arte={a} escolhas={selecionados} estadoMotores={estadoMotores}/>}
          </div>;
        })}
      </div>)}
    </div>
    {!!bloqueios.length && <div className="st-grv-motores-bloqueio" role="alert">
      <div className="st-grv-motores-bloqueio-texto">
        <CircleAlert size={16} aria-hidden="true"/>
        <span>{bloqueios.some(b=>b.tridimensional)
          ? tr("Export is blocked until the required engine version is ready in Settings.")
          : tr("Export is blocked until the AI-selected engine is ready in Settings, or until you choose another 2D engine.")}</span>
      </div>
      <button type="button" className="st-btn st-btn-sm st-grv-btn-config" data-acao="abrir-configuracoes"
        onClick={abrirConfiguracoes}>
        <Settings size={14} aria-hidden="true"/>
        {tr("Settings")}
      </button>
    </div>}
  </section>;
}

function Preparar({fichas,janela,iniciar,envio,fechar}) {
  const varios=fichas.length>1;
  const disponiveis=prontos(fichas), pendentes=fichas.filter(f=>f.bloqueios.length);
  const [ids,selecionar]=useState(()=>prontos(fichas).map(f=>f.id));
  const [formatos,mudar]=useState(()=>{
    if (varios) return [];
    const previstos = Array.isArray(janela.formatos)
      ? [...new Set(janela.formatos.filter(f=>typeof f === "string" && Object.hasOwn(FORMATOS,f)))] : [];
    if (previstos.length) return previstos;
    return [Object.hasOwn(FORMATOS,janela.formato) ? janela.formato : fichas[0].formato].filter(Boolean);
  });
  const [semSom,silenciar]=useState(janela.semSom === true), [telaConferida,conferir]=useState(false);
  const [protecao,proteger]=useState({modo:"numeros",todas:false});
  const [discos,definirDiscos]=useState([]), [disco,escolherDisco]=useState("local");
  const algumaComArtes=temArtesElegiveis(fichas);
  const [estadoMotores,definirMotores]=useState(null);
  const [carregandoMotores,definirCarregandoMotores]=useState(algumaComArtes);
  const [erroMotores,falharMotores]=useState(false);
  const [motoresEscolhidos,definirMotoresEscolhidos]=useState({});
  useEffect(()=>{
    const controle=new AbortController();
    pedir("/api/studio/gravacoes/discos",undefined,controle.signal).then(itens=>{
      if (controle.signal.aborted || !Array.isArray(itens)) return;
      definirDiscos(itens);
    }).catch(()=>{}); // A gravação ainda valida o espaço pelo servidor.
    return ()=>controle.abort();
  },[]);
  useEffect(()=>{
    if (!algumaComArtes) {
      definirCarregandoMotores(false);
      return;
    }
    const controle=new AbortController();
    definirCarregandoMotores(true);
    falharMotores(false);
    pedir("/api/studio/motores/opcionais",undefined,controle.signal).then(dados=>{
      if (controle.signal.aborted) return;
      definirMotores(dados && Array.isArray(dados.motores) ? dados : { compativel:false, motores:[] });
      definirCarregandoMotores(false);
    }).catch(()=>{
      if (controle.signal.aborted) return;
      definirMotores({ compativel:false, motores:[] });
      falharMotores(true);
      definirCarregandoMotores(false);
    });
    return ()=>controle.abort();
  },[algumaComArtes]);
  const espaco=discos.find(d=>d.id===disco)?.livre;
  const lista=fichas.filter(f=>ids.includes(f.id) && !f.bloqueios.length);
  const fichasComArtes=lista.filter(f=>artesElegiveis(f).length>0);
  const alterada=janela.revisaoEdicao && janela.revisaoEdicao!==fichas[0].revisaoEdicao;
  const qtd=lista.length*Math.max(formatos.length,1);
  const grupo=lista.some(f=>f.grupo);
  const outras=lista.some(f=>f.arquivos.some(a=>!a.grupo && a.tipo!=="audio"));
  const tela=lista.some(f=>f.tela) && !protecao.todas;
  const fontes=lista.reduce((n,f)=>n+arquivosPara(f,semSom).length,0);
  const temSom=lista.some(f=>f.efeitos || f.trilha || (!protecao.todas && f.audioClipes));
  const bloqueiosMotores=lista.flatMap(f=>bloqueiosMotoresFicha(f,motoresEscolhidos[f.id],estadoMotores,{carregando:carregandoMotores,erro:erroMotores}));
  const gravavel=qtd>0 && (varios || formatos.length>0) && (!tela || telaConferida) && !alterada && !(espaco<400) && !bloqueiosMotores.length;
  function mudarMotor(fichaId,cena,motor) {
    const fichaAlvo=fichas.find(f=>f.id===fichaId);
    const arte=fichaAlvo ? artesElegiveis(fichaAlvo).find(a=>a.cena===cena) : null;
    if (arte?.tridimensional) return;
    const motorBase=arte?.escolha?.motor || "cinetic";
    definirMotoresEscolhidos(atual=>{
      const daFicha={...(atual[fichaId] || {})};
      if (!motor || motor===motorBase) delete daFicha[cena];
      else daFicha[cena]=motor;
      const proximo={...atual};
      if (Object.keys(daFicha).length) proximo[fichaId]=daFicha;
      else delete proximo[fichaId];
      return proximo;
    });
  }
  function voltarEscolhaIA(fichaId,cena) {
    definirMotoresEscolhidos(atual=>{
      if (!atual[fichaId] || !(cena in atual[fichaId])) return atual;
      const daFicha={...atual[fichaId]};
      delete daFicha[cena];
      const proximo={...atual};
      if (Object.keys(daFicha).length) proximo[fichaId]=daFicha;
      else delete proximo[fichaId];
      return proximo;
    });
  }
  function voltarTodasEscolhasIA() {
    definirMotoresEscolhidos(atual=>{
      const proximo={...atual};
      for (const f of fichasComArtes) {
        const daFicha={...(proximo[f.id] || {})};
        for (const a of artesElegiveis(f)) {
          if (a.escolha) delete daFicha[a.cena];
        }
        if (Object.keys(daFicha).length) proximo[f.id]=daFicha;
        else delete proximo[f.id];
      }
      return proximo;
    });
  }
  function limparParaCinetic() {
    definirMotoresEscolhidos(atual=>voltarAoCinetic(fichasComArtes,atual));
  }
  function gravar() {
    if (!gravavel) return;
    if (avisoAtivo()) prepararSom();
    const motoresPorFicha={};
    for (const f of lista) {
      const overrides=motoresCenaParaFicha(f,motoresEscolhidos[f.id],estadoMotores);
      if (overrides.length) motoresPorFicha[f.id]=overrides;
    }
    const opcoes={formatos,semSom:semSom || !temSom,telaConferida,protecao,disco};
    if (Object.keys(motoresPorFicha).length) opcoes.motoresPorFicha=motoresPorFicha;
    iniciar(lista,opcoes);
  }
  function ficha(f) {
    const bloqueada=!!f.bloqueios.length;
    return <div className="st-grv-ficha" key={f.id}>
      <label>
        {varios && !bloqueada && <input type="checkbox" checked={ids.includes(f.id)}
          onChange={e=>selecionar(e.target.checked?[...ids,f.id]:ids.filter(id=>id!==f.id))}/>}
        <span><strong>{f.nome}</strong>
          <small>{f.code}{f.quadros ? " · "+contar(f.cenas,tr("scene"),tr("scenes"))+" · "+tempo(f.segundos)+" · "+f.quadros+tr(" frames at ")+f.fps+" fps" : ""}</small></span>
        {bloqueada?<CircleAlert size={17}/>:!varios && <CircleCheck size={17}/>}
      </label>
      {f.bloqueios.map((b,i)=><p className="st-grv-problema" key={i}>{b}</p>)}
      {!!f.avisos.length && <details><summary>{contar(f.avisos.length,tr("warning"),tr("warnings"))} {tr("to review")}</summary>
        {f.avisos.map((b,i)=><p key={i}>{b}</p>)}</details>}
    </div>;
  }
  return <>
    <div className="st-grv-corpo">
      {alterada && <p className="st-grv-problema" role="alert">{tr("The video changed after you opened it. Reopen the current version to export.")}</p>}
      {varios && <div className="st-grv-titulo"><b>{tr("Batch edits ·")} {lista.length} {tr("of")} {fichas.length}</b>
        {!!disponiveis.length && <button className="st-grv-link" type="button" onClick={()=>selecionar(lista.length?[]:disponiveis.map(f=>f.id))}>
          {lista.length?tr("Clear selection"):tr("Select available")}</button>}</div>}
      <div className={"st-grv-fichas"+(varios?" st-grv-lote":"")}>
        {disponiveis.map(ficha)}
        {!!pendentes.length && (disponiveis.length ? <details className="st-grv-pendentes">
          <summary>{contar(pendentes.length,tr("edit needs attention"),tr("edits need attention"))}</summary>
          {pendentes.map(ficha)}
        </details> : pendentes.map(ficha))}
      </div>
      {!disponiveis.length && fichas[0].id!==ID_EXEMPLO && <div className="st-grv-titulo">
        <small>{tr("Try the exporter without changing your campaign")}</small>
        <button className="st-btn st-btn-sm" type="button" onClick={()=>abrirGravacao(ID_EXEMPLO)}>{tr("Prepare example")}</button>
      </div>}
      {!!lista.length && <>
        <Formatos {...{formatos,mudar,varios}}/>
        <div className="st-grv-som">
          {semSom || !temSom ? <VolumeX size={20}/> : <Volume2 size={20}/>}
          <div><strong>{temSom?tr("Edit audio"):tr("Silent video")}</strong>
            <small>{!temSom?tr("This edit has no audio sources."):semSom?tr("Audio will be left out of this video."):
              tr("Clips, music and effects enabled · target −14 LUFS")}</small></div>
          {temSom && <button className="st-grv-switch" aria-label={tr("Include audio")} type="button"
            role="switch" aria-checked={!semSom} onClick={()=>silenciar(!semSom)}><span/></button>}
        </div>
        {!!fichasComArtes.length && <MotoresArte fichas={fichasComArtes} varios={varios}
          estadoMotores={estadoMotores} carregandoMotores={carregandoMotores} erroMotores={erroMotores}
          escolhas={motoresEscolhidos} mudar={mudarMotor} voltarIA={voltarEscolhaIA}
          voltarTodasIA={voltarTodasEscolhasIA} limpar={limparParaCinetic} fechar={fechar}/>}
        {(grupo || outras) && <Protecao grupo={grupo} outras={outras} valor={protecao} mudar={proteger}/>}
        {tela && <label className="st-grv-termo"><input type="checkbox" checked={telaConferida} onChange={e=>conferir(e.target.checked)}/>
          {tr("I checked the screenshots. They contain no group data or phone numbers.")}</label>}
        {discos.length>1 && <label className="st-grv-disco">{tr("Save export")}
          <select className="st-select" value={disco} onChange={e=>escolherDisco(e.target.value)}>
            {discos.map(d=><option key={d.id} value={d.id}>{d.nome} · {d.livre<1000?d.livre+" MB":redondo(d.livre/1000)+" GB"} {tr("free")}</option>)}
          </select>
          {disco!=="local" && <small>{tr("The MP4 and temporary copies go in AdStudio-Gravacoes on this drive. Use a private drive.")}</small>}
        </label>}
        {espaco<1500 && <p className="st-grv-problema" role="status">{espaco<400?tr("Not enough space."):tr("Low disk space.")}
          {discos.length>1?tr(" Choose a different drive or free up space."):""} {tr("Allow 400 MB in addition to the media and output file.")}</p>}
        <p className="st-grv-nota"><HardDrive size={16}/>{fontes ?
          tr("The exporter uses ")+contar(fontes,tr("local file"),tr("local files"))+". As cópias temporárias ficam neste PC e são removidas no fim." :
          tr("Export locally on your NVIDIA GPU. No AI credits required.")}</p>
      </>}
    </div>
    <footer className="st-grv-rodape">
      <small>H.264 · AAC · 48 kHz</small>
      <button type="button" className="st-btn st-btn-ghost" onClick={fechar}>{tr("Close")}</button>
      <button type="button" className="st-btn st-btn-primary" disabled={!gravavel || !!envio} onClick={gravar}>
        <Film size={16}/>{envio || (qtd>1?tr("Export ")+qtd+tr(" files"):tr("Export MP4"))}</button>
    </footer>
  </>;
}

function Entrega({j}) {
  const [escolha,mudar]=useState(j.resultados[0]);
  const url=linkSaida(j,escolha.arquivo);
  const [falhou,falhar]=useState(false);
  return <div className="st-grv-entrega">
    <div className="st-grv-reprodutor">
      {!falhou ? <video key={url} controls playsInline preload="none" src={url}
        poster={escolha.capa ? linkSaida(j,escolha.capa) : undefined}
        style={{aspectRatio:escolha.largura+"/"+escolha.altura}}
        aria-label={tr("Video saved to ")+escolha.formato} onError={()=>falhar(true)}/> :
        <p role="alert">{tr("Couldn’t open this MP4. Check the file on disk.")}</p>}
    </div>
    <div className="st-grv-recibo">
      <strong><CircleCheck size={16}/>{tr("File verified")}</strong>
      {j.resultados.length>1 && <div role="group" className="st-grv-alternar" aria-label={tr("Play another format")}>
        {j.resultados.map(r=><button key={r.formato} type="button" className="st-btn st-btn-sm" aria-pressed={escolha.formato===r.formato}
          onClick={()=>{mudar(r);falhar(false);}}>{r.formato}</button>)}</div>}
      <dl>
        <div><dt>{tr("Image")}</dt><dd>{escolha.largura} × {escolha.altura}</dd></div>
        <div><dt>{tr("Duration")}</dt><dd>{tempo(escolha.segundos)} · {escolha.fps} fps</dd></div>
        <div><dt>{tr("Frames")}</dt><dd>{escolha.quadros}</dd></div>
        <div><dt>{tr("Audio")}</dt><dd>{escolha.som?redondo(escolha.lufs)+" LUFS":tr("Muted")}</dd></div>
        {escolha.som && <div><dt>{tr("Peak")}</dt><dd>{redondo(escolha.pico)} dBTP</dd></div>}
      </dl>
      {escolha.protecao && <div className="st-grv-privacidade">
        <strong><ShieldCheck aria-hidden="true" size={16}/>{tr("Protection applied")}</strong>
        <small>{escolha.protecao.conferidos} {tr("of")} {escolha.quadros} {tr("frames reviewed in the MP4.")} {escolha.protecao.cobertos} {tr("of")} {escolha.protecao.analisados} {tr("source images were masked.")}</small>
        {!!escolha.protecao.integrais && <small>{tr("Full frame covered on")} {escolha.protecao.integrais} {tr("uncertain readings.")}</small>}
        <small>{tr("Watch before sharing. Automatic detection can miss details.")}</small>
      </div>}
      <a className="st-btn st-btn-primary" href={url+"?baixar=1"} download><Download size={16}/>
        {tr("Download MP4 ·")} {redondo(escolha.bytes/1e6)} MB</a>
      <a className="st-grv-link" href={linkSaida(j,"edit.json")+"?baixar=1"} download><FileJson size={15}/>{tr("Cut map")}</a>
    </div>
  </div>;
}

function Trabalho({j,cancelar,retomar,envio}) {
  const espera=j.etapa==="esperando_midias", pronto=j.etapa==="concluido";
  const motoresCena=motoresTrabalho(j);
  return <section className="st-grv-trabalho">
    <h3>{j.nome}</h3>
    <small>{j.code} · {data(j.criadoEm)} · {j.formatos.join(" + ")}{j.disco && j.disco!=="local" && tr(" · Drive ")+j.disco+":"}</small>
    {!!motoresCena.length && <section className="st-grv-motores-usados" aria-label={tr("Scene art engines")}>
      <strong><Cpu size={14} aria-hidden="true"/>{tr("Scene art engines")}</strong>
      <ul>
        {motoresCena.map(item=><li key={item.cena} data-cena={item.cena} data-motor={item.motor}>
          <span>{tr("Scene {0}",item.cena)}</span>
          <span className="st-mono">{identificarMotor(item)}</span>
        </li>)}
      </ul>
    </section>}
    {j.anterior && <p className="st-grv-problema">{tr("This export is from an earlier version.")}</p>}
    {pronto ? <Entrega j={j}/> : <>
      <div className="st-grv-etapa">
        <span role="status">{j.terminou ? <CircleAlert size={18}/> : espera ? <Clock3 size={18}/> :
          <LoaderCircle className="st-grv-giro" size={18}/>} {etapas[j.etapa]}{j.formato && !j.terminou?" · "+j.formato:""}</span>
        {!j.terminou && <span>{j.progresso}%</span>}
      </div>
      {!j.terminou && <progress max="100" value={j.progresso} aria-label={tr("Export progress")}/>}
      {j.etapa==="protegendo" && <small>{tr("First-time GPU setup for protection can take a few minutes. The queue keeps running when you close this panel.")}</small>}
      {["gravando","revisando"].includes(j.etapa) && <small>{tr("Frame")} {j.quadro+1} {tr("of")} {j.quadros}
        {j.privado && j.etapa==="gravando" && tr(" · Phone number protection enabled")}</small>}
      {!!j.erro && <p className="st-grv-problema">{j.erro}</p>}
      {espera && <p>{envio || tr("Open the browser with the original files to resume uploading.")}</p>}
      {!j.terminou && <p>{tr("You can close this panel.")} {espera?tr("Keep this tab open until the upload finishes."):tr("The queue keeps running in the studio.")}</p>}
      <div className="st-grv-comandos">
        {!j.terminou && <button type="button" className="st-btn" disabled={j.etapa==="cancelando"}
          onClick={()=>cancelar(j.trabalhoId)}>{tr("Cancel export")}</button>}
        {espera && !envio && <button type="button" className="st-btn st-btn-primary" onClick={()=>retomar(j)}>{tr("Resume upload")}</button>}
        {j.terminou && <button type="button" className="st-btn" onClick={()=>abrirGravacao(j.id)}>
          <RefreshCw size={14}/>{tr("Review and retry")}</button>}
      </div>
    </>}
  </section>;
}

function Historico({estado,janela,mostrar,...acoes}) {
  const lista=estado.trabalhos;
  const j=lista.find(t=>t.trabalhoId===janela.selecionado) ?? lista[0];
  return <div className="st-grv-corpo">
    {j ? <div className="st-grv-historico">
      {lista.length>1 && <div className="st-grv-lista" role="group" aria-label={tr("Exports on this computer")}>
        {lista.map(t=>{
          const resumoMotores=resumoMotoresTrabalho(t);
          return <button key={t.trabalhoId} type="button" aria-pressed={j===t}
            onClick={()=>mostrar(a=>({...a,selecionado:t.trabalhoId}))}>
            <b>{t.nome}</b><small>{t.code} · {data(t.criadoEm)}</small>
            <span>{etapas[t.etapa]}{!t.terminou && " · "+t.progresso+"%"}</span>
            {!!resumoMotores.length && <small className="st-grv-lista-motores st-mono">{resumoMotores.join(" · ")}</small>}
          </button>;
        })}
      </div>}
      <Trabalho key={j.trabalhoId} j={j} {...acoes}/>
    </div> : <div className="st-grv-vazia">
      <Film size={32}/><h3>{tr("No MP4 exports yet")}</h3>
      <p>{tr("Export a cut from chat or the editor. To try Cinetic, use the six-second sample.")}</p>
      <button type="button" className="st-btn st-btn-primary" onClick={()=>abrirGravacao(ID_EXEMPLO)}>{tr("Prepare example")}</button>
    </div>}
  </div>;
}

export default function Gravacoes(props) {
  const {janela,mostrar,fechar,estado,mensagens}=props;
  const ref=useRef(null), titulo=useId();
  const [fichas,definir]=useState(null), [erro,falhar]=useState("");
  const [teste,testar]=useState("");
  const fila=janela.fila || !janela.ids.length;
  useLayoutEffect(()=>{
    const d=ref.current;
    const anterior=document.activeElement;
    d.showModal();
    return ()=>{
      d.close();
      if (anterior?.isConnected) anterior.focus({preventScroll:true});
    };
  },[]);
  useEffect(()=>{
    if (fila || fichas) return;
    const controle=new AbortController();
    carregarFichas(janela.ids,controle.signal).then(lista=>{if (!controle.signal.aborted) definir(lista);})
      .catch(e=>{if(!controle.signal.aborted) falhar(e.message);});
    return ()=>controle.abort();
  },[fila,fichas,janela.ids]);
  async function conferir() {
    testar(tr("Checking files…"));
    try {
      const motor=await pedir("/api/studio/motores/conferir",{});
      const a = motor.aceleracao;
      const detalhe = a && motor.ocr ? " " + tr("Pixels · {0} / Text regions · {1}",
        a.pixels ? "Rust" : "NumPy", a.regioes ? "Rust" : "NumPy") +
        (a.cobertura===undefined ? "" : " · " + tr("Privacy mask · {0}",a.cobertura ? "Rust" : "NumPy")) : "";
      testar(motor.ocr===false?tr("Cinetic is ready. Phone protection components are missing."):
        tr("Local components found. Export a cut to verify the GPU.")+(motor.ocr?tr(" Phone number protection available."):"")+detalhe);
    }
    catch(e){testar(e.message);}
  }
  return <dialog ref={ref} aria-labelledby={titulo} className="st-dialog e-gravacoes st-grv"
    data-fila={fila} onCancel={e=>{e.preventDefault();fechar();}} onKeyDown={e=>e.stopPropagation()}>
    <header className="st-dialog-head">
      <div><small>Cinetic Studio</small><h2 id={titulo}>{fila?tr("Exports"):tr("Export MP4")}</h2></div>
      <div className="st-grv-comandos">
        {fila && janela.ids.length>0 && <button className="st-btn st-btn-sm" type="button" onClick={()=>mostrar(a=>({...a,fila:false}))}>
          <ArrowLeft size={15}/>{tr("Prepare")}</button>}
        {!fila && <button type="button" className="st-btn st-btn-sm" onClick={()=>mostrar(a=>({...a,fila:true}))}>
          <ListVideo size={16}/>{tr("Exports")}{estado.trabalhos.length?" · "+estado.trabalhos.length:""}</button>}
        <button className="st-btn st-btn-ghost" type="button" onClick={fechar} aria-label={tr("Close exporter")}><X size={18}/></button>
      </div>
    </header>
    {!!(mensagens.length || erro) && <div className="st-grv-avisos" role="alert">{[...mensagens,erro].filter(Boolean).map((m,i)=><p key={i}>{m}</p>)}</div>}
    {fila ? <Historico {...props}/> : fichas ? <Preparar {...props} fichas={fichas}/> : <div className="st-grv-corpo" role="status">{tr("Checking the edit…")}</div>}
    {fila && <footer className="st-grv-rodape">
      <small role="status">{teste || props.envio || tr("Saved on this computer")}</small>
      <button type="button" className="st-grv-link" disabled={teste==="Conferindo…"} onClick={conferir}>{tr("Check engine")}</button>
      <button className="st-btn" type="button" onClick={fechar}>{tr("Close")}</button>
    </footer>}
  </dialog>;
}
