---
name: eight-minutes
description: Flat illustrated shorts with one warm, glowing hero in a dark violet world. Colours, shapes, timing and movement from "Eight Minutes", by Turner.
---

# Style guide

Give this file to Claude Opus 5.6 before it draws anything. It holds the rules behind "Eight Minutes", with values read from the film's own files.

**How to use it:** put it in your project folder and start with: *"Read style-guide.md. Follow it for every frame. If something I ask for breaks a rule, tell me before you do it."*

**Where the values come from.** Most were chosen while making the film. A few were measured on the reference video and then used: the speed curve of the circle change, the two circle colours (`#F8B521`, `#32EEF0`), the blue label colour (`#2A018E`) and 60 frames a second. They are marked **(measured)**. Pick your own colours for those if you want your film to look like yours.

**The one rule above all others:** use only original artwork. No characters, pictures, names or words from an existing channel or film. This is a way of drawing and moving, not somebody's cast.

---

## 1. The look in five lines

1. A dark violet world with **one** warm, glowing thing in it.
2. Flat shapes with soft shading inside them. No outlines.
3. Big cream eyes do most of the acting.
4. Everything drifts a little. Nothing is ever fully frozen.
5. Scenes change through a flat circle of colour that grows out of the hero.

## 2. Colours

### Backgrounds
| Hex | Use |
|---|---|
| `#120A38` | Behind every scene |
| `#6E0A50` | Laid over the Sun's core in "multiply", 82 to 88 %, so the gold hero stands out |
| `#2C065C` | Shading at the edges, inside the Sun |
| `#14042C` | Shading at the edges, everywhere else |
| `#1A1457` | Night over the bedroom, "multiply", 42 to 62 % |

### The hero
| Hex | Use |
|---|---|
| `#FFFAD0`, `#FFE672`, `#FFBF2E`, `#F4811F` | Body, from the lit side to the shaded side |
| `#FFF6DC` | Eyes and teeth. Never pure white |
| `#1B1147` | Pupils |
| `#4A1550` | Eyebrows and closed eyes. Never black |
| `#FFFDF2`, `#F6E9F0`, `#A98BDA` | Beard, from lit to tip |
| `#D3BBE4` | Lines in the beard |

### Everyone else
| Hex | Use |
|---|---|
| `#FF7A4D`, `#E23A4E`, `#8E1354` | Red crowd member, light to dark |
| `#F0589C`, `#B81E86`, `#5D0F66` | Magenta crowd member |
| `#7DF3E6`, `#23AFC2`, `#1C4A93` | Teal crowd member |
| `#26043A` | The side facing away from the hero |
| `#FFE296` | The edge facing the hero |

### Light and fire
| Hex | Use |
|---|---|
| `#FFBE50`, `#FF7A1E`, `#E2282C`, `#780A5A` | The hero's glow, centre to edge, fading to nothing |
| `#FFF2AE`, `#FFB23C`, `#E8482A` | Flying drops |
| `#FF9A34`, `#E8432E`, `#8E1250` | The eruption |
| `#FFF3C4` | Four-point sparkles |

### Graphics
| Hex | Use |
|---|---|
| `#2A018E` (measured), `#D10079` | Label boxes, one colour per label |
| `#FFFFFF` | Label text. Nearly everything else that looks white is really cream |
| `#F8B521` (measured), `#32EEF0` (measured) | Circle changes, one colour per change |

**Rules**
- One warm light source per scene, and it is the hero.
- Shadows are violet, never black, grey or brown.
- The hero must be the brightest thing in the frame. If the background is as bright as the hero, darken the background, not the hero.

## 3. Shapes and shading

- Large, smooth, rounded shapes. No outlines, no sketchy lines.
- Each shape carries one soft gradient, light side to dark side.
- Add a second, slightly darker shape near the bottom right for form. Keep its edge crisp.
- Light goes *on* objects: the side facing the hero gets a warm edge, the far side goes violet.
- Fine grain over everything: "soft light" at 15 %.
- Shadows sit only where something touches something else.

## 4. Characters

Measured with the body as a circle of radius 150.

- **Body:** one simple shape. The photon is a ball with a flame.
- **Eyes:** cream ovals, taller than wide (about 100 x 120), with tall dark pupils (about 52 x 72) and one small highlight.
- **Eyebrows:** thick rounded bars. They carry most of the mood.
- **Eyelids:** a flat lid that cuts across the eye. Half down is bored, slanted in is angry.
- **Mouth:** small when quiet, very large when laughing.
- **Arms:** soft tubes with simple mitten hands, coming out from *behind* the body.
- **Build them in parts:** body, each eye, pupil, lid, eyebrow, mouth, each arm, beard. A character drawn in one piece cannot act.
- **A crowd needs different people:** at least three colours, three expressions and sizes from about 0.5 to 2. Crop some at the edge and blur the near and far ones.
- **One visible change tells the time.** Here it is the beard: 30 %, 56 %, 80 % and 100 % of its length, one step for each bump.

### How they act
- Hold nearly still, dip a little, stretch into the new pose, go slightly past it, settle.
- **Eyes move first.** The head follows, then the arms.
- A blink takes 13 frames: 4 down, 2 shut, 7 up.
- Arms, hair and beard arrive later than the body and take longer to settle.
- Even at rest: breathing, a flame that licks, a slow float.

## 5. Backgrounds

- Painted, flat, soft and simple. Keep the area behind the hero plain and darker.
- Three depths: far picture, middle ground with the action, and something blurred close to the camera (blur of 3 to 11 px).
- Dust and small sparkles float in every scene. Most dots have a radius of 2.5 to 10 px. A few are large and soft (12 to 34 px).
- Darken the corners.
- One camera angle for each place. If you zoom in, check that nothing behind a character seems to grow out of its head.
- **Keep sizes true between neighbouring shots.** The photon's body is 16 to 22 % of the cat's head height in every shot they share.

## 6. Text

- Two short labels in 15 seconds. Two words each. The narrator says the rest.
- Montserrat ExtraBold (800), 80 px, in a solid box 146 px tall with 44 px of space left and right.
- White on one flat colour. No shadow, no rounded corners, no outline.
- Wipes on from the left in 10 frames, off to the left in 8.
- It does not move while it is being read. It stays for 1 to 1.4 seconds.
- Nothing may pass under or over it.

## 7. Time

| | |
|---|---|
| Size | 1920 x 1080 |
| Frame rate | 60 frames a second, every frame different (measured) |
| Length | 15 seconds, 900 frames |
| Music | 128 beats a minute: one beat = 28.125 frames, one bar = 112.5 |
| Narration | About 2.4 words a second. 32 words for 15 seconds |

| Scene | Frames | Seconds | Leaves by |
|---|---|---|---|
| Born | 0 to 225 | 3.75 | A bump, on the beat |
| Stuck in the crowd | 225 to 450 | 3.75 | Gold circle |
| Out of the Sun | 450 to 563 | 1.9 | Launching out of the frame |
| Space | 563 to 675 | 1.9 | Cyan circle |
| Bedroom | 675 to 760 | 1.4 | Cut closer |
| One eye | 760 to 816 | 0.9 | Hard cut on the cat's move |
| Turned away | 816 to 900 | 1.4 | Holds to the end |

- The biggest moment is halfway, on a bar line (frame 450).
- Silence is a tool. The music stops exactly when the eye opens.
- Give the last picture time: 56 frames after the landing.

## 8. Movement

**Curves.** `t` runs from 0 to 1. `n` is the number of frames since the move started.

| Name | Formula | Used for |
|---|---|---|
| Ease out | `1 - (1 - t)^3` | Things that arrive: labels, eyes opening |
| Smooth | `3t^2 - 2t^3` | Things that travel from one hold to another |
| Spring | Swings past the target, then settles | Characters changing pose |
| Build-up | `n^2` or `t^2.1` | Launches, dives, a character charging in |

**Spring settings used**
| Move | Swing length | Damping |
|---|---|---|
| Being born | 30 frames | 0.46 (bouncy) |
| Bursting out, body | 34 frames | 0.62 (goes a little past) |
| Bursting out, arms | 26 to 28 frames, starting 3 to 4 later | 0.42 (loose) |
| Beard after a bump | 18 frames | 0.50 |

**Squash and stretch.** On a hit, squash to about 72 % along the line of the hit and widen by about 22 % across it. The burst stretches the body 17 % for five frames. Small acting moves use 3 to 7 %.

**Before any big move, go the other way first.** He coils down for 9 frames before the burst and leans back 74 px before the launch.

**No motion blur.** Speed is shown with stretch, trails and streaks.

**Laughing** bobs on every half beat, about 14 frames.

## 9. Camera

- Always drifting: a push or pull of 3 to 5 % over a scene. Never a full stop.
- On a hit: a short shake of 9 to 13 px that dies away in about 6 frames, with a 1 to 3 % punch in.
- Shake must never show the edge of the picture. Draw backgrounds larger than the frame.
- Different depths move at different speeds. In the space scene, per frame: stars 5.6 px, small planet 6.6 px, big planet 16 px, light streaks 58 to 112 px.

## 10. Scene changes

- **The circle change, twice at most in 15 seconds.** A flat disc grows from the hero. Its radius in pixels is `16.5n + 1.94n^2` (measured). Eight frames later a hole opens in it on the same curve and shows the next scene. It covers the screen at frame 20.
- Place the full cover on a beat.
- What you see through the hole must be readable at once: a face, small and centred.
- Otherwise, cut hard on a beat, or let the hero's own movement carry the cut.
- Avoid the same kind of change twice in a row. This film breaks that once, with two quick cuts on the cat at the end. No fades.

## 11. Sound

- Choose the music first. The pictures follow it.
- One sound for each visible action, never one per letter. This film has 89 in 15 seconds.
- Use real recordings for real things (a cat, a glass) and cartoon sounds for cartoon things (pops, zips).
- The narrator sits about 9 dB above the music. In the burst nobody speaks, so the music is full.
- Finished loudness: -14.2 LUFS, highest peak -1.9 dBFS.
- If a sound stopping is the joke, the viewer has to notice the sound first. The purr swells just before it stops.

---

## 12. Common mistakes, and the prompt that fixes each

The guide shows these as before and after pictures.

| Mistake | Fix prompt |
|---|---|
| **The big moment is not big.** The hero is hardly larger than in the opening. | `Make this the largest and brightest moment in the film. Scale the hero to at least 1.4 times, let him crop at the edge of the frame, and open a white-gold eruption behind him that the rays start from.` |
| **The important detail is hard to see.** | `The viewer must notice [DETAIL] in half a second. Raise its contrast: dark violet against cream. Move anything that overlaps it, and darken everything else in the frame except a pool of light around it.` |
| **A character changes size between shots.** | `Measure [CHARACTER] against [OBJECT] in every shot they share. Pick the true ratio and match all shots to it before I approve the stills.` |
| **The crowd isn't crowding.** One ball in each corner. | `They must press on him. Push the two largest against his sides and squash both where they touch. Use at least three expressions and sizes from 0.5 to 1.6. Crop some at the frame edge and blur one close to the camera.` |
| **The hair or beard looks like a bib.** | `Break the lower edge into four or five pointed locks, bring it up the cheeks, and add a moustache and the first white hairs in the eyebrows.` |
| **The hole in the circle shows nothing.** | `Start the next scene with the hero small and centred, so the whole face fits inside the hole at 340 px, on a dark background. Let him grow as the hole grows.` |
| **Something slides under a label.** | `List everything that passes through the label's box while it is on screen. Change those paths so they leave the frame without touching it.` |
| **The ending has no time.** | `Take a beat out of the middle and give it to the end. Hold the last picture for at least 50 frames after the last movement, with a look, one blink and a stare.` |
| **A turn is just one picture swapped for another.** | `Animate the turn. Over the last three frames of the old drawing, narrow the head to about half its width towards the neck. Then open the new drawing from half width, go slightly past, and settle.` |
| **Fast travel looks parked.** | `Add streaks of light along the flight line at 60 to 110 px a frame, a few of them in front of him. Double the star drift and make the nearest planet at least twice as fast.` |
| **The edge of the picture shows during a shake.** | `Scan the outer two rows and columns of every frame for a change in colour. Enlarge the background until no shake can uncover its edge.` |
| **A white flash turns pink.** | `Switch off every warm glow on the white frame. Colour laid over white only dirties it.` |
| **Small sounds are buried.** | `Measure each effect against the music and voice at its own moment. Lift only the ones that can't be heard, by 9 dB at most, and keep the narrator on top.` |
| **The voice sounds like someone reading.** | `Direct it as a story: one mood note at the start and one before the joke. Place the pauses in the edit, not in the script.` |

## 13. Checklist before exporting

**Picture**
- [ ] The hero is the brightest thing in every scene
- [ ] The biggest moment is the largest and brightest, and lands on a bar line
- [ ] Nothing passes under or over a label
- [ ] Sizes match between neighbouring shots
- [ ] No outlines, no black shadows, and whites are cream (except label text)
- [ ] No edge of a background shows in any frame
- [ ] Nothing seems to grow out of a character's head
- [ ] The last picture holds for at least 50 frames

**Movement**
- [ ] No frame is completely frozen
- [ ] Eyes move before heads, arms settle after bodies
- [ ] Every big move has a small move the other way first
- [ ] No two scene changes in a row are the same kind (quick cuts inside one place are fine)

**Sound**
- [ ] Every visible action has one sound
- [ ] Every word is clear in the full mix, checked by a speech reader **and by your own ears**
- [ ] Loudness is near -14 LUFS and no peak is above -1 dBFS

**File**
- [ ] 1920 x 1080, 60 frames a second, the exact number of frames you planned
- [ ] No repeated, blank or black frames
- [ ] The colours in the video match the drawn frames (tagged bt709)
- [ ] Sound and picture start together

**Honesty and rights**
- [ ] No picture, character, name or line taken from another film
- [ ] Rounded facts are really just rounded
- [ ] You have read the licence of every font, sound, track and picture
- [ ] You say that AI tools were used
