// Maths and luck that give the same bits in every browser and on the server.
// The server replays each climb from the player's inputs, so the rules may only use + - * /, Math.sqrt,
// Math.round and the like. Math.sin, Math.atan2, Math.exp and ** may differ between browsers.

export const PI = Math.PI;
export const TAU = PI * 2;

export function sin(x) {
  let a = x - TAU * Math.floor((x + PI) / TAU); // -PI to PI
  if (a > PI / 2) a = PI - a;
  else if (a < -PI / 2) a = -PI - a;
  const q = a * a;
  return a * (1 - (q / 6) * (1 - (q / 20) * (1 - (q / 42) * (1 - (q / 72) * (1 - (q / 110) * (1 - q / 156))))));
}
export const cos = (x) => sin(x + PI / 2);

function atan(x) { // for x from 0 to 1
  const z = x / (1 + Math.sqrt(1 + x * x)); // half the angle, which needs fewer terms
  const q = z * z;
  return 2 * z * (1 - q * (1 / 3 - q * (1 / 5 - q * (1 / 7 - q * (1 / 9 - q * (1 / 11 - q / 13))))));
}
export function atan2(y, x) {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (ax === 0 && ay === 0) return 0;
  let a = ax >= ay ? atan(ay / ax) : PI / 2 - atan(ax / ay);
  if (x < 0) a = PI - a;
  return y < 0 ? -a : a;
}

export const dist = (x, z) => Math.sqrt(x * x + z * z);
export const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
/** The short way round from angle b to angle a. */
export const angleDiff = (a, b) => { const d = a - b; return d - TAU * Math.floor((d + PI) / TAU); };

// Same directions as Three.js: yaw 0 looks along -z, and positive yaw turns left.
export const ahead = (yaw) => [-sin(yaw), -cos(yaw)];
export const aside = (yaw) => [cos(yaw), -sin(yaw)]; // to the right
export const yawTo = (dx, dz) => atan2(-dx, -dz);

/** Repeatable luck. */
export class Luck {
  constructor(seed) { this.a = seed | 0; }

  next() {
    this.a = (this.a + 0x6d2b79f5) | 0;
    let t = Math.imul(this.a ^ (this.a >>> 15), 1 | this.a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  between(low, high) { return low + this.next() * (high - low); }
  int(n) { return Math.floor(this.next() * n); }
  pick(list) { return list[this.int(list.length)]; }

  /** Some different entries from a list. */
  some(list, count) {
    const left = list.slice();
    const out = [];
    while (out.length < count && left.length) out.push(left.splice(this.int(left.length), 1)[0]);
    return out;
  }
}
