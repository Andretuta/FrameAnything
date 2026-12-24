# Orbit Vinyl Night

[![An orange record sleeve with the words Edit video in chat](poster.jpg)](FrameAnything.mp4)

**[Play or download the full film](https://github.com/Andretuta/FrameAnything/raw/refs/heads/main/showcase/FrameAnything.mp4)** &nbsp; · &nbsp; [English captions](FrameAnything.en.vtt) &nbsp; · &nbsp; [Legendas em português](FrameAnything.pt-BR.vtt) &nbsp; · &nbsp; [Shot plan](BEATS.md)

For offline playback, open `showcase/watch.html` in your browser after cloning the repository. Choose any of the eight chapters, turn on sound or enable English captions in the video controls. No server or sign-in is needed.

The [website](https://andretuta.github.io/FrameAnything/) opens with Orbit Vinyl Night. Select **Watch with sound** to hear the new mix from the start. The captions follow the page language.

The 52-second launch film follows a fictional record night from a one-line brief to two local files. The poster inside it is a separate six-second motion piece. Both cuts use the same record and orange stock.

## Visual transcript

There is no spoken dialogue. The instrumental uses a 120 BPM pulse. Mechanical keys, mouse clicks and sweeps mark the edits.

| Time | What happens |
| --- | --- |
| 00:00 | A vinyl record turns under the FrameAnything stylus. **Edit video in chat** appears on the sleeve. |
| 00:02 | The keys light up as a request is typed. Backspace changes a 5 to a 6. The final request reads “Make a 6s teaser for Orbit Vinyl Night.” Enter sends it. |
| 00:08 | The studio asks “Which look fits Orbit Vinyl Night?” The cursor selects **Bold poster** between **Minimal type** and **After dark**, then sends the choice. |
| 00:12 | Sleeves fan out as the count rolls up to 39 styles. The print changes through moving type, a rotating line pattern, folded paper and orange vinyl artwork. |
| 00:18 | A draft appears in the conversation. **Edit in chat** opens the cut around the same poster. |
| 00:21 | The view moves in on the caption. Typing **8 PM** after **FRIDAY** updates the image. |
| 00:25 | **Preview motion.** The cursor tries Open a seam, Advancing matte and Moving bands. Each transition reveals a different treatment of the artwork. |
| 00:30 | **Mix the sound.** The music drops as the fader moves to 28%, then returns to full level. |
| 00:34 | **Compare edits.** A divider moves across the playing record. A monochrome version says **FRIDAY**. The color version adds **8 PM**. |
| 00:39 | **Save & export MP4** opens the export sheet. The cursor adds **Feed 4:5** to **Portrait 9:16** and confirms both. Render time is condensed. |
| 00:44 | The two exported files play together for six seconds. **One cut. Two sizes.** |
| 00:50 | The FrameAnything mark returns with **From chat to final cut**. |

## What the film demonstrates

The English conversation is choreographed for this film. The studio now opens in English and also supports Brazilian Portuguese. The brief, sleeves and look options are illustrations. The effect gallery, fader and comparison are enlarged motion graphics based on the controls. The demonstration uses scripted choices, with no AI response-time claims.

The insert is made in three passes.

1. [The poster animation](art.mjs) draws the grooves, label, typography and moving cover. [Cinetic Studio](../server/motores/cinetic/stage.py) renders it to a six-second portrait clip.
2. [The isolated studio run](export.mjs) imports that file through [the real chat editor](export.py), sets **Moving bands**, types the caption, saves the edit, queues both ratios and downloads the MP4s. The process checks both files for dimensions, frame rate, audio and duration. Provider calls are disabled.
3. [The launch composition](film.mjs) seeks those two MP4s frame by frame for the paired playback. [One event track](events.mjs) controls 47 key presses, 12 clicks and the cues for the [guide score](score.py). The [feature shots](features.mjs) call the editor's Cinetic masks and draw the sampled waveform. The web cut pairs this picture with the reviewed studio mix.

## FOILRUSH

[Watch the racing trailer](https://andretuta.github.io/FrameAnything/#use-cases) · [MP4](FOILRUSH.mp4) · [English captions](FOILRUSH.en.vtt) · [Legendas em português](FOILRUSH.pt-BR.vtt)

FOILRUSH is an original racing game concept. We animated the boats, course, spray and camera moves in WebGL with [Three.js](https://threejs.org/) ([MIT](../motores/palito-historia/motor/vendor/LICENSE-three.txt)). We synthesized the music, turbine and water sounds for this sequence. We imported the finished 3D animation into FrameAnything as one clip and exported it through Cinetic at 1080p, 60 fps with stereo audio. The web copy keeps all 720 frames. The player links to the chase at 0:00, the overhead view at 0:06 and the title at 0:09.5.

## Rebuild Orbit

Start at the repository root with [the studio and render tools installed](../README.md#render-tools), the Python environment activated and no other render running. The web preview step needs FFmpeg with `scale_cuda` and `libwebp_anim`. Run the commands in order.

```sh
npm run build
node --test showcase/timeline.test.mjs
python -I -B -X utf8 showcase/render.py plate
node --test showcase/export.mjs
python -I -B -X utf8 showcase/render.py film
python -I -B -X utf8 showcase/package_film.py
```

Intermediate clips, the full master, individual proofs and verification reports stay in `showcase/.work/`. Keep the checked-in `FrameAnything.mp4` in place. The last command copies its approved AAC track to the new picture and checks the audio digest before and after packaging. An intentional soundtrack replacement requires reviewing the mix and updating `MIX_SHA256` and the site waveform. Only the web MP4, poster and looping preview are replaced after validation. Keep the captions in `watch.html` in sync with `FrameAnything.en.vtt`. To proof the edit without rendering the full movie again, keep the two studio downloads in place and run

```sh
python -I -B -X utf8 showcase/render.py film --stills 1.35 7.08 13.6 23.2 27.5 32.1 35.6 48.8 51.5 --scale 0.5
```

The scene loader serves only named local resources inside an isolated Chrome context. The export test creates its own temporary loopback service and browser profile. No commercial media generator, user credentials or imported private skills are needed.

## Credits

- **Direction and editing** — the studio's [DemoUI and event poster recipes](../server/receitasVideo.js), Cinetic Studio's product and edit guides, Launch Video and Motion Effects (03, 06 and 09). [Recent's launch video gallery](https://recent.design/launch-videos) was a format reference. No external launch footage is included.
- **Motion** — original FrameAnything artwork and animation for this demo. [Cinetic](https://github.com/Leonxlnx/cinetic/tree/ba59853731b5c1a8053fcdc979120f62921ce040), [Cinetic Studio](../recursos/cinetic/LICENSE) and the studio's [motion functions](../interface/src/studio/movimentosCinetic.js).
- **Orbit music and effects** — ElevenLabs Music v2.5 and Sound Effects v2. See the provider’s [music terms](https://elevenlabs.io/music-terms) and [creative terms](https://elevenlabs.io/creative-terms). Check the applicable plan before licensing the film.
- **Orbit recordings** — [mechanical keys by mccreery](https://freesound.org/people/mccreery/sounds/509171/), [Enter by alpinemesh](https://freesound.org/people/alpinemesh/sounds/627647/), spacebar samples by [UberBosser](https://freesound.org/people/UberBosser/sounds/421582/) and [GreenHaam](https://freesound.org/people/GreenHaam/sounds/350935/), [mouse clicks by avreference](https://freesound.org/people/avreference/sounds/572333/), switches by [kamgam](https://freesound.org/people/kamgam/sounds/788044/) and [cookies+policy](https://freesound.org/people/cookies%2Bpolicy/sounds/556630/). The recordings were listed under [CC0](https://creativecommons.org/publicdomain/zero/1.0/) on Freesound.
- **Type** — [Apfel Grotezk](../licencas/Apfel-Grotezk.txt), [Plus Jakarta Sans](../interface/src/estilo/marca/OFL-PlusJakartaSans.txt), [Anton](../licencas/fontes/anton.txt) and [JetBrains Mono](../licencas/fontes/jetbrains-mono.txt), all under the SIL Open Font License.
