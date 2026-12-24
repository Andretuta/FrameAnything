import { tr } from "../../i18n/locale.js";
import { useState } from "react";
import { ExternalLink, LoaderCircle } from "lucide-react";
import { Dialogo } from "./ControlesIA.jsx";

const guias = {
  codex: "https://developers.openai.com/codex/cli/",
  claude: "https://code.claude.com/docs/en/setup",
  gemini: "https://antigravity.google/docs/cli/",
  opencode: "https://opencode.ai/docs/",
  grok: "https://cursor.com/docs/sdk/typescript",
  kiro: "https://kiro.dev/docs/cli/",
  pi: "https://pi.dev/",
  muse: "https://dev.meta.ai/docs/muse-code",
};

export function AguardarLogin({ controle }) {
  const { dados, espera, ocupado, erro, interromper } = controle;
  const conta = dados.ias.find(p => p.id === espera.id);
  return <Dialogo titulo={tr("Connect ") + (conta?.nome || tr("account"))} fechar={interromper}
    ocupado={ocupado} erro={erro} cancelar="Cancelar login"
    alternativa={espera.url && <a href={espera.url} target="_blank" rel="noreferrer" className="st-btn st-btn-primary">
      Abrir login <ExternalLink size={14} /></a>}>
    <p>{espera.manual ? tr("In a terminal, run ") + espera.manual : espera.instrucao || (espera.url
      ? tr("Open the official page and sign in. The studio will verify the account automatically.")
      : tr("Sign in in the app window. Return here after authorizing the account."))}</p>
    {espera.codigo && <p>{tr("Use this code only on the official ChatGPT page.")}<strong className="st-mono st-conta-codigo">{espera.codigo}</strong></p>}
    <div className="st-status st-status-warn" role="status"><LoaderCircle size={15} className="st-girar" />{tr("Waiting for confirmation…")}</div>
  </Dialogo>;
}

export function ConfirmarConta({ tipo, perfil, controle, fechar }) {
  const { dados, desligar, remover, conectar, ocupado, atualizar, atualizarRuntime, erro } = controle;
  const [global, definir] = useState(false);
  const [dispositivo, usarDispositivo] = useState(false);
  const { id, nome, versao, isolado, podeSair } = perfil;
  const programa = dados.catalogo.find(c => c.id === perfil.tipo);
  const podeAtualizar = programa.atualizavel && perfil.ativo && !perfil.desconectada && perfil.instalada && versao;
  const textos = {
    sair: [tr("Disconnect ") + nome + "?", tr("This profile will disappear from the model list. Your conversations and scripts will stay saved."),
      global ? tr("Sign out of the app") : tr("Disconnect from FrameAnything"), () => desligar(id, global)],
    trocar: [tr("Switch account for ") + nome + "?", isolado ? tr("Sign in with another account for this profile.") :
      tr("Other apps on this computer may share this login. Switching accounts may change their account too."),
      tr("Continue"), () => conectar(id, true, dispositivo)],
    remover: [tr("Remove ") + nome + "?", tr("Removes the profile from the studio. Its local folder and history remain. To sign out, disconnect the account first."),
      tr("Remove profile"), () => remover(id)],
    programa: podeAtualizar ? [tr("Refresh ") + programa.nome + "?", tr("Installed version ") + versao +
      ". O atualizador oficial pode mudar o programa usado por outras contas e aplicativos. Encerre as tarefas em andamento antes de continuar.",
      tr("Update on this computer"), () => atualizarRuntime(perfil)] :
      [tr("Install ") + programa.nome, tr("Follow the publisher’s instructions. Return here to verify the installation when you’re done."),
        tr("Verify installation"), () => atualizar(id)],
  };
  const [titulo, descricao, acao, executar] = textos[tipo];
  return <Dialogo titulo={titulo} fechar={fechar} ocupado={ocupado} erro={erro} acao={acao}
    confirmar={async () => { if (await executar()) fechar(); }}>
    <p>{descricao}</p>
    {tipo === "trocar" && perfil.tipo === "codex" && <label className="st-conta-check">
      <input type="checkbox" disabled={ocupado} checked={dispositivo} onChange={e => usarDispositivo(e.target.checked)} />
      {tr("Sign in with a code on another device")}
    </label>}
    {tipo === "sair" && podeSair && <label className="st-conta-check">
      <input type="checkbox" disabled={ocupado} checked={global} onChange={e => definir(e.target.checked)} />
      {isolado ? tr("Also sign out of this profile") : tr("Also sign out of the app on this computer")}
    </label>}
    {global && !isolado && <p className="st-conta-cuidado">{tr("Other apps using this account may ask you to sign in again.")}</p>}
    {tipo === "programa" && <a className="st-btn st-btn-sm" href={guias[perfil.tipo]} target="_blank" rel="noreferrer">
      {tr("Installation instructions")} <ExternalLink size={13} /></a>}
  </Dialogo>;
}
