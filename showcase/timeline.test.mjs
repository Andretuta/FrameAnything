import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { track, taps, presses, value, volumeAt, studioFrame, filmFrame } from "./events.mjs";

test("The brief is typed one key at a time and corrected before Enter", () => {
  const chat = presses.filter(p => p.field === "chat");
  const correction = chat.findIndex(p => p.type === "delete");
  assert.ok(correction > 0);
  const frame = chat[correction].frame;
  assert.equal(value("chat", chat[0].frame - 1), "");
  assert.equal(value("chat", frame - 1), "Make a 5");
  assert.equal(value("chat", frame), "Make a ");
  assert.equal(value("chat", chat[correction + 1].frame), "Make a 6");
  const enter = presses.filter(p => p.key === "Enter");
  assert.equal(enter.length, 1);
  assert.ok(chat.at(-1).frame < enter[0].frame && enter[0].frame < taps[0].frame);
  assert.equal(value("chat", enter[0].frame), "Make a 6s teaser for Orbit Vinyl Night.");
});

test("The caption and the rendered cut agree before the export click", () => {
  const steps = ["pick", "send", "edit", "focus", "seam", "matte", "bands", "volume", "compare", "save", "feed", "export"];
  assert.deepEqual(taps.map(e => e.name), steps);
  const at = Object.fromEntries(taps.map(e => [e.name, e.frame]));
  assert.equal(value("caption", at.focus), "FRIDAY");
  const keys = presses.filter(e => e.field === "caption");
  assert.ok(keys.every(e => at.focus < e.frame && e.frame < at.save));
  assert.deepEqual(keys.map(e => value("caption", e.frame)), [
    "FRIDAY ", "FRIDAY 8", "FRIDAY 8 ", "FRIDAY 8 P", "FRIDAY 8 PM",
  ]);
  assert.equal(value("caption", at.export), "FRIDAY 8 PM");
  assert.ok(at.bands < at.volume && at.compare < at.save && at.export < 44 * 60);
});

test("The click and Foley cues share a monotonic 60 fps timebase", () => {
  let last = -1;
  for (const event of track) {
    assert.ok(Number.isInteger(event.frame));
    assert.ok(event.frame >= last && event.frame < 52 * 60);
    last = event.frame;
  }
  for (const { frame, key, type } of presses) {
    const down = track.filter(e => e.frame === frame && e.key);
    assert.equal(down.length, 1);
    assert.ok(type === "enter" || type === "delete" || key.length === 1);
    if (type === "space") assert.equal(key, " ");
  }
  assert.ok(track.some(e => e.type === "confirm" && e.frame > taps.at(-1).frame));
});

test("The music and the animated fader share a gain envelope", () => {
  const changes = track.filter(e => e.type === "gain");
  assert.equal(changes.length, 121);
  assert.deepEqual([1800, 1872, 1920, 1939, 1992, 2030].map(volumeAt), [1, 1, .28, .28, 1, 1]);
  for (const {frame, value} of changes) {
    assert.equal(volumeAt(frame), value);
    assert.ok(value >= .28 && value <= 1);
  }
});

test("Both caption tracks fit the film and share every cue boundary", () => {
  const source = readFileSync(new URL("./FrameAnything.en.vtt", import.meta.url), "utf8");
  const [header, ...cues] = source.trim().split(/\r?\n\r?\n/);
  assert.equal(header, "WEBVTT");
  const stamp = time => {
    assert.match(time, /^00:00:\d{2}\.\d{3}$/);
    return Number(time.slice(6));
  };
  let previous = 0;
  for (const cue of cues) {
    const [span, ...lines] = cue.split(/\r?\n/);
    const [start, end] = span.split(" --> ").map(stamp);
    assert.ok(start >= previous && end > start && end <= 52);
    assert.ok(lines.length > 0 && lines.length <= 2);
    previous = end;
  }
  assert.ok(previous > 51.5);
  assert.match(cues.at(-1), /FrameAnything\. From chat to final cut\.$/);
  const translation = readFileSync(new URL("./FrameAnything.pt-BR.vtt", import.meta.url), "utf8");
  const [ptHeader, ...ptCues] = translation.trim().split(/\r?\n\r?\n/);
  assert.equal(ptHeader, header);
  assert.equal(ptCues.length, cues.length);
  for (const [index, cue] of ptCues.entries()) {
    const [span, ...lines] = cue.split(/\r?\n/);
    assert.equal(span, cues[index].split(/\r?\n/)[0]);
    assert.ok(lines.length > 0 && lines.length <= 2 && lines.every(line => line.length <= 44));
  }
  assert.match(ptCues.at(-1), /FrameAnything\. Do chat ao corte final\.$/);
});

test("Editorial inserts keep the studio actions and both MP4s on their original frames", () => {
  for (let f = 0; f < 32 * 60; f++) assert.equal(studioFrame(filmFrame(f)), f);
  for (let f = 0; f < 360; f++) assert.equal(studioFrame(44 * 60 + f), 24 * 60 + f);
  assert.equal(studioFrame(52 * 60 - 1), 32 * 60 - 1);
});

test("The six FOILRUSH shots have matching English and Portuguese captions", () => {
  const times = ["00.000", "02.500", "04.000", "06.000", "07.500", "09.500", "12.000"];
  for (const lang of ["en", "pt-BR"]) {
    const file = new URL("./FOILRUSH." + lang + ".vtt", import.meta.url);
    const [header, ...cues] = readFileSync(file, "utf8").trim().split(/\r?\n\r?\n/);
    assert.equal(header, "WEBVTT");
    assert.equal(cues.length, times.length - 1);
    for (const [i, cue] of cues.entries()) {
      const [span, ...lines] = cue.split(/\r?\n/);
      assert.equal(span, "00:00:" + times[i] + " --> 00:00:" + times[i + 1]);
      assert.ok(lines.length > 0 && lines.length <= 2 && lines.every(line => line.length <= 44));
    }
    assert.match(cues.at(-1), /FOILRUSH/);
  }
});

test("Offline playback has the same captions as the download and no remote assets", () => {
  const read = path => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const player = read("./watch.html");
  const captions = player.match(/<script type="text\/vtt" id="english">([\s\S]*?)<\/script>/);
  assert.equal(captions?.[1].trim(), read("./FrameAnything.en.vtt").trim());
  assert.match(player, /<source src="FrameAnything\.mp4" type="video\/mp4">/);
  assert.doesNotMatch(player, /(?:src|href)="(?:https?:)?\/\//i);
  assert.match(player, /prefers-reduced-motion/);
});
