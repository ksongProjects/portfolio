// How a climb travels to the server: every input frame and every choice, in order.
// A message is { t: 'climbLog', at, f } with frames, or { t: 'climbLog', at, c, s } with one choice.
// `at` counts everything sent before it, so nothing can be lost or used twice.
import { ANGLES } from './fight.js';
import { TAU } from './math.js';

export const FRAMES_PER_MESSAGE = 12;
const PITCH = ANGLES / 4;
const WALK = 8; // steps from standing still to full speed

export function makeFrame({ yaw, pitch, right, forward, buttons }) {
  const whole = (a) => Math.round((a / TAU) * ANGLES);
  const step = (n) => Math.max(-WALK, Math.min(WALK, Math.round(n * WALK)));
  return [((whole(yaw) % ANGLES) + ANGLES) % ANGLES, Math.max(-PITCH, Math.min(PITCH, whole(pitch))), step(right), step(forward), buttons];
}

/** Three numbers a frame: turned, tilted, and the keys in one. */
export function packFrames(frames) {
  let yaw = 0;
  let pitch = 0;
  return frames.flatMap(([y, p, right, forward, buttons]) => {
    const out = [y - yaw, p - pitch, right + WALK + (forward + WALK) * 17 + buttons * 289];
    yaw = y;
    pitch = p;
    return out;
  });
}

/** Never trust the browser. Returns null unless every number is one the game could have made. */
export function unpackFrames(list) {
  if (!Array.isArray(list) || list.length % 3 || !list.length || list.length > FRAMES_PER_MESSAGE * 3 || !list.every(Number.isInteger)) return null;
  const frames = [];
  let yaw = 0;
  let pitch = 0;
  for (let i = 0; i < list.length; i += 3) {
    yaw += list[i];
    pitch += list[i + 1];
    const keys = list[i + 2];
    if (yaw < 0 || yaw >= ANGLES || Math.abs(pitch) > PITCH || keys < 0 || keys >= 289 * 16) return null;
    frames.push([yaw, pitch, (keys % 17) - WALK, (Math.floor(keys / 17) % 17) - WALK, Math.floor(keys / 289)]);
  }
  return frames;
}

/** The server's copy of a climb. Give it messages; `bad` says that they do not fit the rules. */
export class Replay {
  constructor(climb) { Object.assign(this, { climb, count: 0, bad: false }); }

  /** Returns false if the message was not used. */
  add({ at, f, c, s }) {
    if (this.bad || at !== this.count) return false;
    if (f) {
      const frames = unpackFrames(f);
      this.bad = !frames || !frames.every((frame) => this.climb.step(frame));
      this.count += frames?.length ?? 0;
    } else {
      this.bad = !Array.isArray(c) || s !== this.climb.sum || !this.climb.choose(c[0], c[1]);
      this.count += 1;
    }
    return !this.bad;
  }
}
