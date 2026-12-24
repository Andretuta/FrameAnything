import { tr } from "../../i18n/locale.js";
import { useState } from "react";
import { contaPronta } from "../../studio/conversaEstado.js";
import { destinoDaConta, editaCampanha } from "../../studio/provedores.js";
import { Dialogo } from "./ControlesIA.jsx";
import MarcaIA from "./MarcaIA.jsx";

const instrucoes = () => ({
  codex: tr("Sign in with ChatGPT to use Codex models, including Astra when available."),
  claude: tr("Claude Code uses your Claude subscription."),
  gemini: tr("Sign in with Google through Antigravity to use Gemini."),
  opencode: tr("FrameAnything checks the accounts connected through OpenCode on this computer."),
  kiro: tr("Use the account signed in to the Kiro app."),
  pi: tr("Enter /login in the Pi window to use your subscription."),
  muse: tr("Use your Meta account in Muse Code."),
  grok: tr("Signing in creates a credential in Cursor. Replies may use credits from your plan."),
});

export default function AdicionarProvedor({ controle, fechar, tipoInicial, verPerfil }) {
  const { dados, ocupado, erro, adicionar } = controle;
  const [tipo, escolher] = useState(tipoInicial || dados.catalogo[0].id);
  const [preferencia, separar] = useState(tipoInicial ? true : undefined);
  const [nome, renomear] = useState(null);
  const [dispositivo, usarDispositivo] = useState(false);
  const { programa, podeSeparar, isolado, existente, nome: sugestao } = destinoDaConta(dados, tipo, preferencia);
  const conectado = existente && contaPronta(dados, existente.id);
  const titulo = nome ?? sugestao;
  const ausente = existente?.instalada === false;
  function enviar(conectar) {
    if (conectado || ausente) { verPerfil(existente.id); return; }
    adicionar({ tipo, id: existente?.id, campos: existente ? {} : { nome: titulo.trim() }, conectar, dispositivo }, fechar);
  }
  const acao = conectado || ausente ? tr("View profile") : existente ? tr("Connect") : tr("Add and connect");
  return <Dialogo titulo={tr("Add account")} fechar={fechar} ocupado={ocupado} erro={erro}
    confirmar={() => enviar(true)} acao={acao} bloqueado={!titulo.trim()}
    alternativa={!existente && <button disabled={ocupado || !titulo.trim()} className="st-btn"
      onClick={() => enviar(false)}>Salvar sem conectar</button>}>
    <label className="st-field">
      <span className="st-field-label">{tr("Provider")}</span>
      <span className="st-conta-escolha">
        <MarcaIA ia={tipo} size={21} />
        <select className="st-select" aria-label={tr("Provider")} disabled={ocupado} value={tipo} onChange={e => {
          escolher(e.target.value); separar(undefined); renomear(null); usarDispositivo(false);
        }}>
          {dados.catalogo.map(p => <option key={p.id} value={p.id}>
            {p.id === "gemini" ? "Antigravity · Gemini" : p.id === "claude" ? "Claude Code" : p.nome}
          </option>)}
        </select>
      </span>
    </label>
    <p>{instrucoes()[tipo]} {editaCampanha(tipo) ? tr("Can edit campaigns in chat.") : tr("Text replies only.")}</p>
    {podeSeparar && <div className="st-segmented" role="group" aria-label={tr("Account source")}>
      <button aria-pressed={!isolado} disabled={ocupado} onClick={() => { separar(false); renomear(null); }}>{tr("On this computer")}</button>
      <button aria-pressed={isolado} disabled={ocupado} onClick={() => { separar(true); renomear(null); }}>{tr("Another account")}</button>
    </div>}
    {!existente && <label className="st-field"><span className="st-field-label">{tr("Display name")}</span>
      <input className="st-input" value={titulo} placeholder={sugestao} maxLength={42}
        disabled={ocupado} onChange={e => renomear(e.target.value)} />
    </label>}
    {isolado ? <p>{tr("This profile will use a separate folder. Sign in again to keep your current session separate.")}</p>
      : conectado ? <p>{tr("The profile")} <strong>{existente.nome}</strong> {tr("is already connected.")}</p>
      : ausente ? <p>{tr("Install the app before connecting. See the profile for instructions.")}</p>
      : <p>{tr("If you’re already signed in on this computer, the studio will use that account.")}</p>}
    {tipo === "codex" && !conectado && !ausente &&
      <label className="st-conta-check"><input type="checkbox" disabled={ocupado} checked={dispositivo}
        onChange={e => usarDispositivo(e.target.checked)} />{tr("Use a device code if sign-in is required")}</label>}
  </Dialogo>;
}
