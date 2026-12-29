/** Made-up MP3s for the takes tests: silent frames, an optional ID3 tag, and stray sync bytes like real audio has. */

/** MPEG-1 Layer III, 128 kbps, 44.1 kHz: 417 bytes (418 padded), 1152 samples (about 26 ms) per frame. */
export function frame(padded = false): Uint8Array {
  const f = new Uint8Array(padded ? 418 : 417);
  f.set([0xff, 0xfb, 0x90 | (padded ? 0x02 : 0), 0x64]);
  // Audio that happens to look like a frame sync now and then, as real audio does.
  f[100] = 0xff;
  f[101] = 0xfb;
  return f;
}

export const FRAME_SECONDS = 1152 / 44100;

/** `frames` frames (every third padded, as a 128 kbps stream is), after an ID3 tag of `id3` bytes. */
export function mp3(frames: number, { id3 = 0 } = {}): Uint8Array {
  const parts: Uint8Array[] = [];
  if (id3) {
    const tag = new Uint8Array(10 + id3);
    // "ID3", version 4, no flags, size as four 7-bit bytes.
    tag.set([0x49, 0x44, 0x33, 4, 0, 0, (id3 >> 21) & 0x7f, (id3 >> 14) & 0x7f, (id3 >> 7) & 0x7f, id3 & 0x7f]);
    tag[20] = 0xff; // a stray sync byte in the tag
    tag[21] = 0xfb;
    parts.push(tag);
  }
  for (let i = 0; i < frames; i++) parts.push(frame(i % 3 === 2));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
