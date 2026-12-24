# FrameAnything updates and package signing

[English guide](../README.md) · [Guia em português](../README.pt-BR.md) · [Recuperação em português](#recuperar-em-português)

## What the owner sees

Open **Settings → Language and updates**. The studio reads the version and notes shipped with this copy. It contacts the configured release site only when you ask. A signature check runs before the studio shows remote notes.

| Copy | Check | Install |
| --- | --- | --- |
| Windows installer or extracted portable build, Windows or Linux x64 | **Check for updates** with a pinned HTTPS channel or **Open update file** with a trusted release key | **Review update → Update and restart** for a compatible app update |
| Debian package | Local notes and signed release information when configured | Use the system package manager for the new signed repository release |
| Git checkout | Check the public version on GitHub Pages, open [GitHub Releases](https://github.com/Andretuta/FrameAnything/releases) or inspect a configured signed release | Commit or back up work, update with Git, rebuild and restart |
| Build without a release key | Local notes and a public version check, with a link to the bilingual website when a new version is available | Obtain a trusted full build first. The site cannot supply its own verification key. |

The studio checks only on request. It never uploads project files, reads GitHub credentials, starts itself at login or installs an update silently. An unpublished GitHub Pages channel returns a distinct message. A failed check cannot establish that you are up to date. For a private beta, deliver signed files to the testers directly. A public Pages site makes every file included in its deployment public.

## Data and recovery

1. Finish any chat, upload, export or sign-in. Close other studio tabs. Save edits and send or clear chat drafts and attachments. Keep the same browser profile, address and installed or portable mode.
2. Review the version, release date, size and notes. Confirm only if they match the release you expect. The confirmation ticket expires in ten minutes. The server checks the signature again, then the size, hash, target, compatible version and runtime.
3. The updater builds the replacement next to `app` on the same drive. Allow room for another copy of the installed application and the backup. The studio saves and validates `estudio.json`, writes a separate byte-checked backup and then hands the swap to a helper outside `app`. A failed preparation leaves the current program in place.
4. The helper waits for the old process to exit. It renames `app` to `app.anterior`, moves the replacement into `app` and opens the launcher. It requires a local health response from a new process with the expected version and operation ID. If the new server cannot start, the helper attempts to restore and launch the previous program. The check confirms server startup, not every possible editor or GPU operation.
5. Reopen a chat, check the last edit, play linked footage and inspect previous exports. Keep your backups. Only one previous program stays on disk. The next update removes a recognized `app.anterior` before keeping the version it replaces. That cleanup never touches the data folder.

| Mode | Project data folder |
| --- | --- |
| Windows installed | `%LOCALAPPDATA%\AdStudio\dados` |
| Linux installed | `$XDG_DATA_HOME/adstudio/dados` or `~/.local/share/adstudio/dados` |
| Portable | `Dados` beside `app` |
| Source | `dados` in the checkout unless the operator set `ESTUDIO_DADOS` |

The snapshot is `backups/before-update-<version>-<time>-<id>.json` under the project data folder. It covers the saved studio state. Browser files, source clips, exports, separately stored histories and account secrets are not copied into it. Keep separate backups of original media, project folders and important exports. Preserve browser storage. Avoid running the preview in a shared session. The local API trusts processes running on this computer.

If the app is missing after a power loss, first make sure the studio and helper have stopped. Preserve the data folder and all program directories. If `app` is absent and `app.anterior` exists, rename the latter to `app` and reopen. If both exist, move the failed `app` to a unique unused sibling name before restoring `app.anterior`. Do not merge program folders. To restore the saved state, close the studio, keep the current `estudio.json` under another name, and **copy** the chosen snapshot back as `estudio.json`. Restore only when necessary because this reverts later edits. Two filesystem renames do not form a single atomic transaction.

## Operator guide

The three signatures serve separate purposes. Authenticode identifies the Windows publisher. An OpenPGP signature authenticates a checksum list or repository metadata. An Ed25519 release key verifies the in-app update. A hash alone establishes file integrity only when its source is trusted.

On the maintainer’s Windows computer, `npm run publicar` runs steps 2 to 4 for `win32-x64` and stops before anything leaves the machine. `npm run publicar -- --enviar` then creates the GitHub release, pushes the site and verifies the signature at the public address. It reads the key, build parts and site clone from the folder named by `FRAMEANYTHING_OFICINA`. See [Publicar uma versão nova](DISTRIBUICAO-ADSTUDIO.md#publicar-uma-versão-nova). The steps below describe each part and cover Linux and publisher signatures.

### 1. Establish release trust

Run the release commands on a controlled build workstation with Node.js 24. Use a fresh, restricted directory outside the checkout, build tree and artifacts. Set `FRAMEANYTHING_RELEASE_PASSWORD` for the signing process only using a secret manager or a masked prompt. Use a strong unique value of at least 16 characters. Do not enter it as a command argument, put it in a repository file, or log it. Clear it after signing.

```sh
node scripts/distribuicao/release.mjs init /secure/frameanything-keys pages
```

`pages` pins `https://andretuta.github.io/FrameAnything/updates/`. Choose `offline` instead for file-only distribution or use an HTTPS base URL ending in `/` for your own server. The directory must not exist yet. Back up the encrypted PKCS#8 `release.private.pem` and the passphrase separately. Keep both off the update server. Only `channel.json`, containing the public verification key and optional URL, is passed to packaging. Reuse the same key for compatible releases. Changing the trusted key or URL requires a new trusted installation.

### 2. Build trusted packages

Start from a reviewed commit, clean output directories, and the [packaging prerequisites](DISTRIBUICAO-ADSTUDIO.md#reproduzir-a-montagem-dos-pacotes). Use a single consistent `package.json` version (`X.Y.Z`), lockfile version, release notes for both languages in [current.js](../server/updates/current.js), installer metadata and launcher version. Use the same optional native runtime on both sides of a patch. Here is a Windows build using operator-provided paths in PowerShell.

```powershell
npm ci
npm run build
python -I -B -X utf8 scripts/distribuicao/montar.py --so win32 --destino "$Build\win32" --cache "$Build\cache" --dist dist --nativo "$Build\nativo-win32" --channel "$Keys\channel.json"
python -I -B -X utf8 scripts/distribuicao/empacotar.py --so win32 --estagio "$Build\win32" --destino "$Build\packages" --nsis "$MakeNSIS" --signtool "$SignTool" --thumbprint "$CertificateThumbprint" --timestamp "$TimestampURL"
python -I -B -X utf8 scripts/distribuicao/testar-windows.py --estagio "$Build\win32" --destino "$Build\packages"
```

For Windows, obtain a trusted code-signing certificate with its private key accessible to the current signing identity in `CurrentUser\My`. Use the Windows SDK `signtool.exe`, the full 40-hex certificate thumbprint and the issuer’s HTTPS RFC 3161 timestamp service. The thumbprint selects the certificate. The file and timestamp digests use SHA-256. The build signs and verifies the launcher before archiving, then signs and verifies the setup executable before hashing it. An unavailable certificate, timestamp or verification failure stops the signed build. Omitting all three flags creates an unsigned local test build. Never describe it as publisher-signed. The Windows uninstaller is a separate NSIS-generated artifact and is outside this signing path. See [Microsoft SignTool](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool).

For Linux, use the Linux runtime and native library. Supply the same public channel record. These commands build files and do not install anything.

```sh
python -I -B -X utf8 scripts/distribuicao/montar.py --so linux --destino "$BUILD/linux" --cache "$BUILD/cache" --dist dist --nativo "$BUILD/nativo-linux" --channel "$KEYS/channel.json"
python -I -B -X utf8 scripts/distribuicao/empacotar.py --so linux --estagio "$BUILD/linux" --destino "$BUILD/packages"
```

Use a single final output folder for one release, with the platforms built sequentially. If builders are separate, gather the outputs on a trusted machine and verify each hash before assembling a single `SHA256SUMS.txt` with one line per final package. Once the set is complete, sign the checksum list with an existing release identity and verify its fingerprint.

```sh
python -I -B -X utf8 scripts/distribuicao/assinaturas.py --gpg /usr/bin/gpg --fingerprint "$SIGNING_FINGERPRINT" --folder "$BUILD/packages"
```

The command rechecks every file, produces `SHA256SUMS.txt.asc` and verifies it. Give reviewers the expected key fingerprint through a separate trusted channel. From the packages folder, verify with `gpg --verify SHA256SUMS.txt.asc SHA256SUMS.txt` and then `sha256sum --check SHA256SUMS.txt`. A detached checksum signature does not turn a directory of Debian packages into a trusted APT service. For a repository, sign `InRelease` or `Release.gpg` and bind its public key using `Signed-By`. See [Debian apt-secure](https://manpages.debian.org/trixie/apt/apt-secure.8.en.html).

### 3. Prepare a small app update

Use the newer staged **app** directory from the trusted build. Set the minimum compatible **older** version explicitly. If a part that small updates cannot replace has changed, use the new version itself as that minimum, and the button asks for the full installer. Never publish an update with a reused version. The example uses a baseline of 1.1.0 and therefore needs a newer staged version.

```sh
node scripts/distribuicao/release.mjs build "$BUILD/win32/AdStudio/app" win32 1.1.0 "$KEYS" "$BUILD/updates"
node scripts/distribuicao/release.mjs build "$BUILD/linux/AdStudio/app" linux 1.1.0 "$KEYS" "$BUILD/updates"
```

The result is `<target>/latest.json` and `<target>/FrameAnything-<version>.faupdate` for `win32-x64` or `linux-x64`. Test the actual file on a disposable prior build. Offline recipients need only the signed `.faupdate`. For online distribution place the versioned file first and `latest.json` last under the same HTTPS base URL. Serve them directly with no redirects. No command here uploads files or creates a GitHub release.

The manifest is signed over the exact bytes with [Node.js Ed25519](https://nodejs.org/api/crypto.html). It includes the target, version, minimum compatible version, timestamp, expiry, bilingual notes, runtime digest, payload length and SHA-256. Generated manifests last 170 days. A channel reporting an expired release cannot claim the installation is current. Publish a new valid signed manifest before expiry. The updater rejects older versions, unexpected filenames, symlinks, duplicate paths and incompatible runtime contents. The payload limit is 32 MiB compressed and 64 MiB expanded. Runtime, launcher, dependencies, original motion media, OCR and native files require a full build when they change. Use a new full installer for a breaking data migration. The in-app updater assumes compatible saved-state formats.

### 4. Prepare GitHub Pages

Build into a new directory outside the repository. The parent directory must exist. This command prepares the English and Brazilian Portuguese site: a home page and the full gallery of styles in each language, the films, release notes and version index. It requires no signing key, includes no update packages and uploads nothing.

```sh
npm run build:pages -- "$BUILD/preview-site"
```

Open `preview-site/index.html` in Chrome or Edge. Keep the folder intact for offline playback. Previews are silent, play one at a time, only while visible, and stop with the pause button. They stay off with reduced motion and, when the browser exposes it, data saver. Without JavaScript the pages still show every picture, name, description, author and video link. “Watch with sound” starts the Orbit film from the beginning. The speaker button changes sound in place. The studio links to `#notes` to avoid downloading the film just to read the notes.

Run `npm run test:pages` with the same Python Playwright and Chrome setup as `npm run test:interface`. The check builds a disposable copy and tests both languages, every link and file, keyboard and touch targets, the films with captions and all eight scenes, previews, search, categories, style details, copy buttons, full screen and the native fallback without deploying. Name one or more parts to run only those: `python -I -B -X utf8 scripts/qa-pages.py pages films previews gallery`. Build a fresh output directory for publication so local test reports cannot reach the site.

For a release, use the signed output of step 3 and the original public channel record. The builder verifies the channel, signature, target, expiration, version, notes, byte counts and digest before writing any files. It copies only the verified pairs. Include every supported target in this build, since deploying a partial site can remove a previously published target. Only advertise a version people can actually obtain.

```sh
npm run build:pages -- "$BUILD/site" "$BUILD/updates" "$KEYS/channel.json"
```

| Path under `https://andretuta.github.io/FrameAnything/` | Purpose |
| --- | --- |
| `index.html` and `pt-BR/index.html` | Styles, program tabs, requests, engines and films in both languages. The studio and the READMEs link to `#use-cases`, `#formats`, `#notes` and `#update`, so keep them |
| `styles/index.html` and `pt-BR/estilos/index.html` | Every style with its preview, author and request for the chat. Each style and category has its own address, the same in both languages |
| `assets/`, `mark.svg` and `.nojekyll` | Films, captions, style previews, screens, images, fonts with licenses, stylesheet, scripts and brand mark |
| `updates/version.json` | At most 512 bytes. Only the product name and version, with no install authority |
| `updates/<target>/latest.json` | Signed metadata for builds with the pinned key |
| `updates/<target>/FrameAnything-X.Y.Z.faupdate` | Signed app update downloaded after explicit confirmation |

The asset list in [pages.mjs](../scripts/distribuicao/pages.mjs) is explicit. Both languages share one copy of each file. Texts, featured styles, requests, AI providers and support links are in [content.mjs](../scripts/distribuicao/site/content.mjs). With no support link in the list, the support section and its footer link disappear.

Styles come from the studio's own catalogs through [styles.mjs](../scripts/distribuicao/styles.mjs), so the totals on the pages follow the program. The catalogs describe community styles in Portuguese. Add the English description of a new one to [styles-en.json](../scripts/distribuicao/site/styles-en.json), or the build stops. File names avoid words that ad blockers refuse.

The pictures in `site/screens` are real captures of the studio with a made-up project and accounts, in each language and in two shapes: 16:9 and, for phones, 3:4. Replace them when the interface changes. The clips in `site/engines` were rendered by the engine they present.

The [films](../showcase/README.md) load on demand, and playing one pauses the others. Orbit Vinyl Night runs for 52 seconds. Its poster, eight chapter stills and waveform come from the film. The two format samples are stills at 4.9 seconds from the original exports. The 12-second FOILRUSH trailer at `#use-cases` has shortcuts to three shots, followed by the 45-second IRIS film in two shapes. The MP4s of the films, the stylesheet and the scripts use content hashes in their URLs so a new mix can ship independently of a version change. Keep stills, captions, cut times, waveform samples, duration and playback tests in sync. The local Apfel Grotezk, Plus Jakarta Sans and Anton fonts include their SIL Open Font Licenses.

The site has about 245 MB, most of it previews that load only when someone reaches them. The home page opens with less than 1.5 MB before any video, and `npm run test:pages` fails above that.

The [live site](https://andretuta.github.io/FrameAnything/) is served from [Andretuta/andretuta.github.io](https://github.com/Andretuta/andretuta.github.io/tree/main/FrameAnything) on `main` with **Settings → Pages → Deploy from a branch → / (root)**. The program's code is public at [Andretuta/FrameAnything](https://github.com/Andretuta/FrameAnything). Pushing to its `main` or `gh-pages` branch does not publish a site.

Review the [distribution conditions](../LICENSE.md) before sharing. After approval, keep `.nojekyll` at the root of the public repository and put all other files from the fresh build under `FrameAnything/`, preserving their paths and case. Review the staged paths before pushing. Never copy the application checkout, keys, private data or test artifacts into that repository. Keep full installers and their signed checksums on [GitHub Releases](https://github.com/Andretuta/FrameAnything/releases).

Verify a direct HTTPS 200 for each target from a clean client. Avoid a custom-domain redirect because the updater rejects redirects. Test the button from a disposable, older signed build. If the hosting path changes, distribute a new trusted installer. Monitor traffic against [Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). See [publishing sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Atualizar em português

Em **Configurações → Idioma e atualizações**, clique em **Verificar atualizações**. A consulta ao GitHub Pages é manual. Sem a chave pública incorporada ao programa, ela serve apenas para ver se existe uma versão mais recente. Um canal ainda vazio aparece como tal. As compilações com chave verificam a assinatura das novidades antes de mostrá-las. Para instalar, salve o trabalho, termine as exportações e escolha **Revisar atualização → Atualizar e reiniciar**. Também é possível abrir um arquivo `.faupdate` assinado. O código-fonte continua pelo Git e o pacote Debian pelo gerenciador do sistema.

## Recuperar em português

Feche o estúdio e confira se a troca já terminou. Preserve a pasta de dados e as pastas de programa. No modo portátil, `Dados` fica ao lado de `app`. Na versão instalada do Windows, use `%LOCALAPPDATA%\AdStudio\dados`. No Linux instalado, use `$XDG_DATA_HOME/adstudio/dados` ou `~/.local/share/adstudio/dados`.

Se faltar a pasta `app` depois de uma queda de energia, recupere `app.anterior` renomeando-a para `app`. Se ambas existirem e a nova não abrir, guarde a pasta com falha sob outro nome antes de restaurar a anterior. As duas renomeações podem ser interrompidas por falta de energia.

Se precisar restaurar o projeto, primeiro conserve o `estudio.json` atual sob um nome novo. Copie o arquivo desejado de `backups/before-update-…json` para `estudio.json` na pasta de dados. A restauração volta ao momento da cópia. Guarde as alterações mais recentes, os clipes e os MP4 em separado. O navegador, os históricos externos e as credenciais têm armazenamento próprio.
