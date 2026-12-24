import { useEffect, useRef, useState } from "react";
import { ArrowUpFromLine, Check, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";
import { regional, tr } from "../../i18n/locale.js";
import { useLocale } from "../../i18n/useLocale.js";
import { edicoes } from "./studioApi.js";
import Wordmark from "./Wordmark.jsx";

const base = "/api/studio/updates";
const maxFile = 32 * 1024 * 1024 + 16 * 1024 + 1;

async function request(path = "", body) {
  const file = body instanceof File;
  if (file && body.size > maxFile) throw new Error("limit");
  const r = await fetch(base + path, {
    cache: "no-store", mode: "same-origin", redirect: "error",
    ...(body && { method: "POST", headers: {
      "Content-Type": file ? "application/octet-stream" : "application/json",
      "X-FrameAnything-Update": "1",
    }, body: file ? body : JSON.stringify(body) }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(r.status === 403 ? "origin" : data.code ?? "network");
  return data;
}

function message(code) {
  switch (code) {
    case "missing": return tr("This build has no release key. Use a signed distribution to receive updates.");
    case "channel": return tr("The update channel is invalid. Reinstall from a trusted copy.");
    case "unpublished": return tr("No update is published at this address yet. Your installation hasn’t changed.");
    case "offline": return tr("This edition accepts signed update files only.");
    case "expired": return tr("Check your clock or choose a more recent update file.");
    case "ticket": case "changed": return tr("This update changed or timed out. Check again before installing.");
    case "older": return tr("That release is older than your current version.");
    case "platform": return tr("This update is for a different operating system or processor.");
    case "runtime": case "structure": case "installer": return tr("This release needs the full installer. Keep your data folder in place.");
    case "disk": return tr("Free up space on the application drive and check again.");
    case "permissions": return tr("The application folder is read-only. Use the full installer.");
    case "limit": return tr("This update is too large. Use the full installer.");
    case "origin": return tr("Open the studio on this computer to manage updates.");
    case "draft": return tr("Save your edit and send or clear all chat drafts and attachments before restarting.");
    case "busy": return tr("Close other studio tabs and wait for chats, sign-ins and exports to finish.");
    case "backup": return tr("Couldn’t save and verify a project backup. Check disk space and save your changes again.");
    case "previous": return tr("A previous backup needs attention. Keep app.anterior and check the recovery guide.");
    case "invalid": case "signature": case "integrity":
      return tr("Couldn’t verify this release. Nothing was installed.");
    case "prepare": case "helper": return tr("The update couldn’t start. Your current version is still installed.");
    case "restart": return tr("The studio is taking longer than expected. Reopen FrameAnything to check which version is running.");
    default: return tr("Couldn’t reach the update service. Check your connection and try again.");
  }
}

function releaseSummary(release) {
  const date = new Intl.DateTimeFormat(regional(), { dateStyle: "medium" }).format(release.published);
  const size = new Intl.NumberFormat(regional(), { maximumFractionDigits: 1 }).format(release.bytes / 1e6);
  return tr("Version {0} · {1} · {2} MB", release.version, date, size);
}

function Changes({ notes }) {
  const lang = useLocale();
  return <ul className="st-pref-notes">{notes[lang].map(item => <li key={item}>{item}</li>)}</ul>;
}

function InstallDialog({ release, onClose, onFailure, ticket }) {
  const ref = useRef(null);
  const [stage, setStage] = useState("confirm");
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  async function install() {
    if (stage !== "confirm") return;
    setStage("prepare");
    try {
      try { await edicoes.enviarTudo(); } catch { throw new Error("backup"); }
      if (document.querySelector('#st-conversa[data-unsaved="true"]')) throw new Error("draft");
      const next = await request("/install", { ticket, confirm: true });
      setStage("restart");
      // Wait for this exact handoff, not just the next service listening on the same port.
      // Include shutdown, both startup probes and a possible rollback on a slow drive.
      for (const deadline = Date.now() + 510_000; Date.now() < deadline;) {
        await new Promise(resolve => setTimeout(resolve, 1500));
        const state = await request("/health").catch(() => null);
        if (state?.ok && state.swap === next.swap) {
          const info = await request().catch(() => null);
          if (info && !info.working && (state.version === next.version || info.last?.result)) {
            location.reload();
            return;
          }
        }
      }
      throw new Error("restart");
    } catch (e) {
      onFailure(e.message);
      onClose();
    }
  }
  const confirming = stage === "confirm";
  return <dialog ref={ref} className="st-dialog st-update-dialog" aria-labelledby="st-update-title"
    onCancel={e => { e.preventDefault(); if (confirming) onClose(); }}>
    <div className="st-dialog-head">
      <h2 className="st-dialog-title" id="st-update-title">{tr("Update to FrameAnything {0}?", release.version)}</h2>
    </div>
    <div className="st-dialog-body">
      <Changes notes={release.notes} />
      <p>{tr("FrameAnything will save a backup of your current project, replace the app and restart. Your media and accounts stay in place.")}</p>
      <p>{tr("If the new version can’t start, the studio will try to reopen the previous one.")}</p>
      <div role="status">{stage === "prepare" ? tr("Verifying files and saving your backup…") :
        stage === "restart" ? tr("Restarting FrameAnything…") : null}</div>
    </div>
    <div className="st-dialog-foot">
      <button type="button" className="st-btn" disabled={!confirming} onClick={onClose}>{tr("Cancel")}</button>
      <button type="button" className="st-btn st-btn-primary" disabled={!confirming} onClick={install}>
        {tr("Update and restart")}
      </button>
    </div>
  </dialog>;
}

function installType(kind) {
  return kind === "source" ? tr("Source checkout") : kind === "portable" ? tr("Portable app") :
    kind === "managed" ? tr("System package") : tr("Installed app");
}

export default function UpdatePanel() {
  const notesUrl = "https://andretuta.github.io/FrameAnything/" + (useLocale() === "pt-BR" ? "pt-BR/" : "") + "#notes";
  const input = useRef(null);
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setBusy(true);
    setError("");
    request().then(value => { if (active) setInfo(value); })
      .catch(e => { if (active) setError(e.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [retry]);
  async function check(file) {
    if (busy || confirm) return;
    setBusy(true);
    setError("");
    setResult(null);
    try { setResult(await request(file ? "/file" : "/check", file || {})); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  const last = info?.last?.result;
  const release = result?.release;
  const manual = info?.channel === "offline" || info?.channel === "online";
  const publicIndex = info?.channel === "missing";
  return <section className="st-panel-box st-app-preferences st-updates" aria-label={tr("Updates")}>
    <div className="st-pref-row">
      <div>
        <h2>{tr("Updates")}</h2>
        {info && <p><Wordmark /> <span className="st-mono">v{info.version}</span> · {installType(info.kind)}</p>}
      </div>
      <div className="st-update-tools">
        {manual && <>
          <input ref={input} type="file" hidden accept=".faupdate" aria-label={tr("Signed update file")}
            onChange={e => { const file = e.target.files[0]; e.target.value = ""; if (file) check(file); }} />
          <button type="button" className="st-btn" disabled={busy} onClick={() => input.current.click()}>
            <ArrowUpFromLine size={15} aria-hidden />{tr("Open update file")}
          </button>
        </>}
        {(info?.channel === "online" || publicIndex) && <button type="button" className="st-btn st-btn-primary"
          disabled={busy} onClick={() => check()}>
          <RefreshCw size={15} aria-hidden />{tr("Check for updates")}
        </button>}
        {info && (result?.status === "published" ?
          <a className="st-btn" href={notesUrl} target="_blank" rel="noopener noreferrer">
            {tr("Read release notes")}<ExternalLink size={15} aria-hidden />
          </a> :
          <a className="st-btn" href="https://github.com/Andretuta/FrameAnything/releases"
            target="_blank" rel="noopener noreferrer">
            {tr("View releases on GitHub")}<ExternalLink size={15} aria-hidden />
          </a>)}
        {!info && error && <button type="button" className="st-btn" onClick={() => setRetry(n => n + 1)}>{tr("Try again")}</button>}
      </div>
    </div>
    <div role="status" className="st-update-status">
      {busy ? publicIndex ? tr("Checking GitHub Pages…") : info ? tr("Checking the release signature…") : tr("Loading version…") :
        error ? null :
        result?.status === "published" ? (info.kind === "source" ?
          tr("Version {0} is available. Update this checkout with Git.", result.version) :
          tr("Version {0} is available. Use a trusted installer to update this copy.", result.version)) :
        result?.status === "current" ? <><Check size={16} aria-hidden />{tr("You’re up to date.")}</> :
        release ? tr("A new version is available.") :
        info?.working ? tr("An update is in progress.") :
        last === "concluido" ? tr("The update was installed. Your previous version is in app.anterior.") :
        last === "revertido" ? tr("The new version didn’t start. The previous version is running again.") :
        last ? tr("The last update didn’t finish. Check your current version before trying again.") :
        info?.channel === "offline" ? message("offline") :
        info?.channel === "invalid" ? message("channel") :
        publicIndex ? (info.kind === "source" ?
          tr("Check GitHub Pages for a newer version. Source checkouts update through Git.") :
          tr("Check GitHub Pages for a newer version. This copy needs a full installer.")) : null}
    </div>
    {error && <p className="st-update-error" role="alert">{message(error)}</p>}
    {release && <div className="st-release">
      <h3><ShieldCheck aria-hidden size={18} />{releaseSummary(release)}</h3>
      <Changes notes={release.notes} />
      {result.status === "available" ?
        <button className="st-btn st-btn-primary" type="button" onClick={() => setConfirm(true)}>
          {tr("Review update")}
        </button> :
        <p>{info.kind === "managed" ? tr("Update with your Linux package manager using the signed repository.") :
          info.kind === "source" ? tr("Update this checkout through version control.") : message("installer")}</p>}
    </div>}
    {info && <div className="st-pref-row">
      <div><h3>{tr("What’s new in {0}", info.version)}</h3><Changes notes={info.notes} /></div>
    </div>}
    {confirm && <InstallDialog release={release} ticket={result.ticket} onClose={() => setConfirm(false)}
      onFailure={code => { setError(code); if (!["draft", "busy"].includes(code)) setResult(null); }} />}
  </section>;
}
