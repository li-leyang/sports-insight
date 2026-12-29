/**
 * Cuts a stretch out of an MP3 by its frames, so a take's moment can be listened to again on its own (verify.ts)
 * without decoding or a media tool. Pure, unit tested in tests/unit/takes-mp3.test.ts.
 *
 * An MP3 is a run of frames, each with a 4-byte header that gives its length and how many samples it holds; an
 * ID3 tag may come first. Frames are independent enough that any run of them plays.
 */

const BITRATES: Record<string, number[]> = {
  // [version][layer]: kbps by index 1..14.
  "1-1": [32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
  "1-2": [32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
  "1-3": [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  "2-1": [32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
  "2-2": [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
  "2-3": [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const SAMPLE_RATES: Record<number, number[]> = {
  1: [44100, 48000, 32000],
  2: [22050, 24000, 16000],
  25: [11025, 12000, 8000],
};

export interface Frame {
  length: number;
  /** Seconds of audio it holds. */
  seconds: number;
}

/** The frame whose header starts at `at`, or undefined when there isn't one. */
export function frameAt(buf: Uint8Array, at: number): Frame | undefined {
  if (at + 4 > buf.length || buf[at] !== 0xff || (buf[at + 1] & 0xe0) !== 0xe0) return undefined;
  const versionBits = (buf[at + 1] >> 3) & 3;
  const layerBits = (buf[at + 1] >> 1) & 3;
  const bitrateIndex = buf[at + 2] >> 4;
  const rateIndex = (buf[at + 2] >> 2) & 3;
  const padding = (buf[at + 2] >> 1) & 1;
  if (versionBits === 1 || layerBits === 0 || bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3)
    return undefined;
  const version = versionBits === 3 ? 1 : versionBits === 2 ? 2 : 25;
  const layer = 4 - layerBits;
  const kbps = BITRATES[`${version === 1 ? 1 : 2}-${layer}`][bitrateIndex - 1];
  const rate = SAMPLE_RATES[version][rateIndex];
  const samples = layer === 1 ? 384 : layer === 3 && version !== 1 ? 576 : 1152;
  const length =
    layer === 1
      ? (Math.floor((12 * kbps * 1000) / rate) + padding) * 4
      : Math.floor(((samples / 8) * kbps * 1000) / rate) + padding;
  return length >= 4 ? { length, seconds: samples / rate } : undefined;
}

/** Where the audio starts: after an ID3v2 tag, if there is one. */
function audioStart(buf: Uint8Array): number {
  if (buf.length < 10 || buf[0] !== 0x49 || buf[1] !== 0x44 || buf[2] !== 0x33) return 0;
  const size = ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f);
  const footer = buf[5] & 0x10 ? 10 : 0;
  return 10 + size + footer;
}

/** A header that the next frame's header follows (or that ends the file): not a stray 0xFF in the audio. */
function realFrameAt(buf: Uint8Array, at: number): Frame | undefined {
  const f = frameAt(buf, at);
  if (!f) return undefined;
  const next = at + f.length;
  return next >= buf.length || frameAt(buf, next) ? f : undefined;
}

/**
 * The byte offsets where the audio reaches each of `times` (seconds), in one pass over the frames. A time past
 * the end maps to the end. Undefined when the bytes aren't MP3.
 */
export function offsetsAt(buf: Uint8Array, times: number[]): number[] | undefined {
  const order = times.map((t, i) => ({ t, i })).sort((a, b) => a.t - b.t);
  const out = new Array<number>(times.length).fill(buf.length);
  let at = audioStart(buf);
  let clock = 0;
  let frames = 0;
  let k = 0;
  while (at < buf.length && k < order.length) {
    const f = realFrameAt(buf, at);
    if (!f) {
      at++;
      // Lost in something that isn't audio: give up rather than scan a whole file byte by byte.
      if (frames === 0 && at > 1_000_000) return undefined;
      continue;
    }
    while (k < order.length && order[k].t <= clock) out[order[k++].i] = at;
    frames++;
    clock += f.seconds;
    at += f.length;
  }
  return frames > 0 ? out : undefined;
}

/** The audio from `start` to `end` seconds, as MP3 bytes; undefined when the bytes aren't MP3. */
export function mp3Slice(buf: Uint8Array, start: number, end: number): Uint8Array | undefined {
  const offsets = offsetsAt(buf, [Math.max(0, start), end]);
  if (!offsets || offsets[1] <= offsets[0]) return undefined;
  return buf.subarray(offsets[0], offsets[1]);
}
