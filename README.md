<h1 align="center">
  <a href="https://andretuta.github.io/FrameAnything/"><img src="docs/marca/banner.webp" width="100%" alt="FrameAnything"></a>
</h1>

<p align="center">
  <b>Edit video in your own words.</b><br>
  Bring in a clip, say what to change and watch the cut update.<br>
  The finished MP4 is rendered on your own computer.
</p>

<p align="center">
  <b>English</b> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="https://andretuta.github.io/FrameAnything/#notes">What’s new</a>
</p>

<p align="center">
  <a href="https://github.com/Andretuta/FrameAnything/releases/latest"><img src="docs/marca/en/baixar.webp" width="270" alt="Download for Windows. Free, about 590 MB."></a>
  <a href="https://andretuta.github.io/FrameAnything/"><img src="docs/marca/en/site.webp" width="270" alt="Visit the website. Styles, films and updates."></a>
  <a href="https://apoia.se/frameanything"><img src="docs/marca/en/apoio.webp" width="270" alt="Support the project at apoia.se/frameanything."></a>
</p>

## Watch it work

<p align="center">
  <a href="showcase/iris/FrameAnything-IRIS.mp4"><img src="docs/marca/en/iris.webp" width="270" alt="Watch Cut on red, a 45-second camera ad."></a>
  <a href="showcase/FrameAnything.mp4"><img src="docs/marca/en/orbit.webp" width="270" alt="Watch Orbit Vinyl Night, one record in four looks, 52 seconds."></a>
  <a href="https://andretuta.github.io/FrameAnything/#use-cases"><img src="docs/marca/en/foilrush.webp" width="270" alt="Watch FOILRUSH, a 12-second racing game trailer."></a>
</p>

The request typed into chat in **Cut on red**:

> Cut my IRIS clips to 8s. Match the shutter. End on “Pocket cinema.”

<details>
<summary><b>About these films</b></summary>

**Cut on red** runs for 45 seconds, with a [vertical version](showcase/iris/FrameAnything-IRIS-9x16.mp4) and [captions and editing notes](showcase/iris/README.md). At 00:16.50, the whole camera ad plays. Its last frame turns into an edit in chat. Watch just the words change, then [see the revised spot](showcase/iris/IRIS-01.mp4). The film uses prepared 3D shots and shows a condensed session with the local pilot. The [editing skill](recursos/skills/edit-by-handoff/SKILL.md) ships with the studio. The pilot tools are off in packaged previews.

**Orbit Vinyl Night** follows a record sleeve through four looks. Compare transitions, ride the volume fader and see the final vertical and portrait exports. [Explore the chapters and motion source](showcase/README.md).

**FOILRUSH** is a racing game concept trailer exported with Cinetic. Jump from the chase camera to the overhead shot or the title reveal.

</details>

## What you can do

<p align="center">
  <a href="#work-with-the-studio"><img src="docs/marca/en/chat.webp" width="270" alt="Edit in chat. Say it, compare it, apply it."></a>
  <a href="motion_pacotes/_externos/README.md"><img src="docs/marca/en/estilos.webp" width="270" alt="538 styles, each one with a video preview."></a>
  <a href="#work-with-the-studio"><img src="docs/marca/en/editor.webp" width="270" alt="Scene editor. Timing, captions, clips and motion."></a>
  <a href="#engines"><img src="docs/marca/en/motores.webp" width="270" alt="Three engines: Cinetic, HyperFrames and RAEA."></a>
  <a href="#work-with-the-studio"><img src="docs/marca/en/vozes.webp" width="270" alt="Voices and clips with ElevenLabs and Higgsfield, both optional."></a>
  <a href="#render-tools"><img src="docs/marca/en/gravar.webp" width="270" alt="Export MP4 in 9:16, 4:5 and 16:9 on your PC."></a>
</p>

## Download

1. Open the **[latest release](https://github.com/Andretuta/FrameAnything/releases/latest)** and run the `Setup.exe`. It is for Windows x64 and takes about 590 MB.
2. Choose an empty folder on a local drive. You don't need an account or administrator access.
3. Open **FrameAnything** and follow the five-step tour.

> [!NOTE]
> To export MP4s, use an NVIDIA GPU with its driver, plus Chrome or Edge.

> [!IMPORTANT]
> The installer has no publisher signature yet, so Windows may show “Windows protected your PC”. Check that you downloaded it from this repository and that its SHA-256 matches `SHA256SUMS.txt`. Then choose **More info → Run anyway**.

Later versions arrive inside the studio, in **Settings → Language and updates → Check for updates**.

### First launch

Choose **Next**, **Back** or **Skip** in the tour, or use **Connect AI** on the last step. The tour also works with the keyboard. For a portable build, extract the entire archive and run the included launcher.

<details>
<summary><b>Language and tour settings</b></summary>

- Switch languages from the globe in the toolbar or **Settings → Language and updates**. **Replay tour** opens the guide again.
- Your language and tour preference stay in this browser profile at the same local address. Switching languages preserves the current chat draft, project names, media, captions and custom instructions.
- The assistant follows the selected interface language for new replies and questions. You can request a different spoken or written language for a video. Existing chats and original recipe documents keep their own text.

</details>

### Your first minute, without an AI account

1. In the conversation, open **Video skills → Cinetic Studio → Rehearse example**. On a small screen, look under **+**. Scrub the six-second example to inspect a cut.
2. Return to chat and use **+** to bring in a local clip. In **Scene**, edit **Scene caption** and watch the preview update. Switch to **Video** to change the frame rate.
3. Choose **Save and export MP4**. Select the formats, confirm with **Export MP4** and open **Studio → Exports** to play or download each version. **Cut map** saves its `edit.json`.

For a first export without importing your own footage, use **Cinetic Studio → Export example**. The campaign simulator is a rehearsal. Use **Export MP4** for a file.

### Let your AI choose the references

Connect a tool-capable AI in **Settings → Providers**, pick the model in chat and describe the result you want. Try this one:

> Make a quiet five-second intro for a book club. Open on a blue wave and the word ‘Margin’. End on ‘Meet at 6 PM’. Let the type move with the water.

<details>
<summary><b>How the skill library works</b></summary>

**Video skills → Let AI choose skills** is on by default. The model can search the library, read guides and pick up to three relevant references. Expand the chat activity to see what it consulted and how it intends to use each choice. Edits appear separately. Turn the switch off to skip the library for a request. With a text-only connection, insert an excerpt yourself.

Cinetic Studio and Cinetic 2 ship with the app. Imported collections stay on your computer. The selected AI can receive the index and the material it reads. ElevenLabs and Higgsfield are optional. See [how skill access works](docs/SKILLS-VIDEO.md) (Portuguese).

</details>

## Work with the studio

| Task | Where to go |
| --- | --- |
| **Direct a cut** | Connect a supported account under **Settings → Providers**, then choose the model in chat. Use **Create** to edit, **Plan** to plan or **Ask** for questions. Some providers support text only. |
| **Resume a project** | Reopen a conversation from the history on the left. Select **AI** on other screens to keep that conversation next to the work. |
| **Try a different look** | In **Styles**, compare 21 video recipes and 18 original Motion packs. All 39 include a five-second preview, muted at first. Choose the target cut before applying a recipe. The **New** tab adds 499 more styles and motions, each with a short video, to send to the chat. See the [style gallery](motion_pacotes/_externos/README.md). |
| **Compare and refine** | In **Campaigns**, select a version. Use **Edit in chat** from a response or **Editor** for the timeline, framing, typography and sound. |
| **Add voice or footage** | Connect ElevenLabs or Higgsfield in **Settings → Providers → Video and voice**. Check the provider and cost before generating. A browser voice preview uses the system voice. |
| **Protect group recordings** | Mark the source as **Group recording** or **Video + group** and review the coverage options before export. Local text recognition requires additional models. Check the final video yourself, especially fast scrolls, names and audio. |

### Engines

| Engine | What it draws | Where it comes from |
| --- | --- | --- |
| **Cinetic** | Cuts, captions, motion and sound. It combines every shot into the final MP4. | Included |
| **HyperFrames** | 2D scenes with animated shapes and type | Optional, in **Settings → Engines** |
| **RAEA** | 3D scenes with the final lighting and materials | Optional, in **Settings → Engines** |

In the local [one-prompt pilot](docs/MOTORES-OPCIONAIS.md), your connected AI can pick a verified engine for each scene and explain its choice. You can override a 2D choice in **Export MP4** for that export alone. For 3D scenes, edit the camera in chat and preview the framing locally.

### Export formats

| Output | Size | Typical use |
| --- | --- | --- |
| 9:16 | 1080 × 1920 | Reels and Shorts |
| 4:5 | 1080 × 1350 | Feed posts |
| 16:9 | 1920 × 1080 | Product demos |

The renderer supports 24, 30 and 60 fps and writes H.264 video with stereo AAC audio at 48 kHz. It checks the final file, including frame count and sound levels. Rendering locally requires no model credits.

### What stays local

> [!WARNING]
> Use this preview on a personal computer with a single trusted user. The local API trusts processes on this device. Do not run it on shared hosts, expose the port or forward it through a tunnel.

The server listens on loopback by default. Edits and exports use the local data directory, and linked originals depend on the browser profile. Back up both your project and your media.

A connected provider receives the requests and context you send to it. Review that context before sending. Keep private recordings out of third-party generation requests. Complete sign-in inside the app or on the provider's official page.

The checkout excludes account credentials, private conversations, imported skill libraries, original user media and machine-specific runtimes.

### Check for updates

Go to **Settings → Language and updates** to see the installed version and what changed. Save your edits, finish exports and select **Check for updates**. Review the release notes before choosing **Update and restart**.

<details>
<summary><b>Offline updates, backups and recovery</b></summary>

For an offline update, use **Open update file** and select a signed `.faupdate`.

The updater checks the package signature, system and runtime, saves a verified snapshot of `estudio.json` in the data folder’s `backups` directory, and keeps the previous program in `app.anterior`. If the new server cannot start, it attempts to restore the previous program. Keep your original media and regular project backups.

The studio looks for news and small signed updates on the [project site](https://andretuta.github.io/FrameAnything/). Full installers are on [GitHub Releases](https://github.com/Andretuta/FrameAnything/releases). A build without a verification key can check the public version number only. Update a Git checkout through Git and a Debian installation through the system package manager. [Signing, packaging and recovery](docs/UPDATES.md) covers all four distribution formats.

</details>

## Support the project

<p align="center">
  <a href="https://apoia.se/frameanything"><img src="docs/marca/en/faixa.webp" width="100%" alt="Help FrameAnything keep growing. An independent project, made in Brazil. Support on APOIA.se at apoia.se/frameanything."></a>
</p>

FrameAnything is free. If it helps your work, you can support its maintenance and new features at **[apoia.se/frameanything](https://apoia.se/frameanything)**. A star on this repository and a [report when something breaks](https://github.com/Andretuta/FrameAnything/issues) help too.

## For developers

### Run from source

Use Node.js 24 LTS with npm and a recent Chrome installation. From the root of a fresh checkout, run

```sh
npm ci
npm run build
npm start
```

Open [127.0.0.1:3000](http://127.0.0.1:3000/). If that port is taken, use `npm start -- --port 3080` and open [port 3080](http://127.0.0.1:3080/). Keep the same address and browser profile when returning to linked media.

### Render tools

The browser UI and the MP4 renderer have separate requirements. This source checkout uses Python 3.13, Chrome, FFmpeg and ffprobe on the executable path and a compatible NVIDIA GPU with CUDA and H.264 NVENC. In an activated Python virtual environment install the small set of Python dependencies for normal Cinetic exports.

```sh
python -m pip install numpy==2.5.1 Pillow==12.2.0 psutil==7.2.2 playwright==1.61.0
```

Start the app from that environment. Run **Studio → Exports → Check engine** before a long export. Use a short test to check hardware acceleration. Screen protection also needs the [local OCR runtime and models](docs/CINETIC.md#proteção-ao-gravar-uma-tela-de-grupo).

### Try the one-prompt pilot

After building, run `node server.js --prod --pilot --host 127.0.0.1 --port 31727` and open [the local pilot](http://127.0.0.1:31727/). It keeps its own campaign and chats in `dados/one-prompt-pilot/` and uses the local skills library. The regular launch and packaged releases leave the pilot off.

<details>
<summary><b>What to ask the pilot</b></summary>

In **Create**, choose a tool-capable model and enable **One prompt**. To narrow the choice, use **Video skills → Attach to chat**. Removing the last attachment turns off automatic selection for that request. Try

> Create a six-second promo for Noite Orbital. Spin a vinyl record with an orange label. At three seconds bring ‘Tonight, 8 PM’ into focus. Prepare 9:16 and 4:5 at 30 fps. No voiceover or paid media.

The model draws and animates shapes in a private draft. Play it, request a change or save a copy. Export requires a separate confirmation. See the [chat guide in Portuguese](docs/EDICAO-NO-CHAT.md) for recovery and limitations.

</details>

### Development

Run `npm run dev` for the Vite development server. The production build serves the UI and API from the same local address. Start in [the React interface](interface/src), [the local API](server/api.js) or [the Cinetic renderer](server/motores/cinetic).

<details>
<summary><b>Test commands</b></summary>

| Command | Coverage |
| --- | --- |
| `npm test` | Server, translation coverage, storage, editing, update verification and rollback |
| `node --test scripts/qa-codex.mjs` | Run the packed Codex client against a local model fixture with the real studio bridge. Set `FRAMEANYTHING_QA_CODEX` to the verified 0.179.0 executable. CI prepares it automatically. |
| `npm run typecheck` and `npm run lint` | TypeScript and syntax checks |
| `npm run test:interface` and `npm run test:abas` | Browser flows, keyboard access and responsive layouts with disposable data |
| `npm run test:fluidez` | Type and switch views during a streamed response. Timing is diagnostic, completeness is required. |
| `npm run test:nativo` | Compile and check Rust pixel conversion, text regions and privacy masks against the portable implementation |
| `npm run test:motores-cena` | Check scene inputs, timing, repeated frames and cancellation with synthetic data |
| `npm run test:pacotes` | Packaging safeguards, archive checks and signing contracts |
| `npm run test:cinetic` | Real GPU export, playback, downloads and audio checks |
| `node --test showcase/timeline.test.mjs` | Launch film timing, keystrokes, edit and format selection |

The [Windows and Linux CI](https://github.com/Andretuta/FrameAnything/actions/workflows/ci.yml) runs on updates to `main`, pull requests targeting `main` and manual runs. It uses disposable projects, local provider fixtures and fictitious credentials. A green run covers application contracts, both OS credential stores and the Rust pixel path. Signed-in provider calls, GPU exports and desktop installer checks require separate validation.

</details>

<details>
<summary><b>Guides</b></summary>

These guides are in Portuguese and use the labels from the Portuguese interface: [studio](docs/GUIA-ADSTUDIO.md), [feature map](docs/MAPA-ADSTUDIO.md), [providers](docs/CONTAS-IA.md), [media integrations](docs/INTEGRACOES-MIDIA.md), [rendering](docs/CINETIC.md) and [optional engines](docs/MOTORES-OPCIONAIS.md). Some paths and storage names retain the earlier AdStudio name for compatibility.

</details>

## Credits and terms

[Cinetic and Cinetic Studio](https://github.com/Leonxlnx/cinetic/tree/ba59853731b5c1a8053fcdc979120f62921ce040) are included under their [MIT license](recursos/cinetic/LICENSE). See the [third-party notices](LICENCAS.md) and [film credits](showcase/README.md#credits) for component and asset sources.

[HyperFrames](https://github.com/heygen-com/hyperframes) by HeyGen and contributors · [RAEA](https://github.com/shinyobjectz/raea) by Shane Murphy and contributors.

FrameAnything is an independent adaptation of [PANDORA Gratuito](https://github.com/Suaviiiii/PANDORA-Studio), created by **[Suavi](https://github.com/Suaviiiii)**. The original channel is **[@SidSuavi on YouTube](https://www.youtube.com/@SidSuavi)**.

See the [original license](LICENSE.md) for the terms that apply to the upstream code.
