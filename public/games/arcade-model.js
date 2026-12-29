// The app has a copy of this file that paints its triangles with the phone. Here `mesh` does that.
// Small models made of rounded blocks, in the style of the blocks on the map: a pale flat top, a thin bright bevel, and a
// front that gets darker towards the floor. A model is a list of parts: { at, half, r, ... } as described at `part`.
// In a model x goes to its left hand, y goes up and z goes where it looks. The floor is at y = 0. The unit is one cell.

/** How much of the depth and of the height you see from above. */
export const [DEEP, HIGH] = [0.56, 0.83];
const SHADE = [20, 33, 63];
const numbers = new Map();
const rgbOf = (hex) => { let found = numbers.get(hex); if (!found) { found = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); numbers.set(hex, found); } return found; };

const SAME = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** a, then b. */
const times = (b, a) => [0, 1, 2].flatMap((r) => [0, 1, 2].map((k) => b[r * 3] * a[k] + b[r * 3 + 1] * a[k + 3] + b[r * 3 + 2] * a[k + 6]));
const move = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
/** So that a model looks along `angle`: 0 is to the right on the screen, a quarter turn is at you. */
const facing = (angle) => { const [c, s] = [Math.cos(angle), Math.sin(angle)]; return [s, 0, c, 0, 1, 0, -c, 0, s]; };
/** Tips forward (x), turns around (y) and leans to the side (z). */
export function tip(x = 0, y = 0, z = 0) {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return times([cy, 0, sy, 0, 1, 0, -sy, 0, cy], times([1, 0, 0, 0, cx, -sx, 0, sx, cx], [cz, -sz, 0, sz, cz, 0, 0, 0, 1]));
}
/** A rounded bar between two places. */
export function bar(from, to, thick, color, more = {}) {
  const d = to.map((v, i) => v - from[i]);
  const long = Math.hypot(...d) || 0.001;
  const [x, y, z] = d.map((v) => v / long);
  const flat = Math.hypot(x, z);
  const turn = flat < 0.001 ? SAME : [z / flat, x, -x * y / flat, 0, y, flat, -x / flat, z, -z * y / flat]; // its length is its height
  return { at: from.map((v, i) => v + d[i] / 2), half: [thick, long / 2 + thick * 0.6, thick], r: [thick, thick * 0.8], turn, color, ...more };
}
/** Puts parts somewhere else, and turned. */
export const place = (parts, [x, y, z], turn = SAME, big = 1) => parts.map((p) => {
  const [a, b, c] = move(turn, p.at.map((v) => v * big));
  return { ...p, at: [a + x, b + y, c + z], big: (p.big ?? 1) * big, turn: times(turn, p.turn ?? SAME) };
});
export const looking = (parts, angle) => place(parts, [0, 0, 0], facing(angle));

const SIDES = { // where a picture on a side lies: its middle, what is right there, what is down there
  front: [[0, 0, 1], [1, 0, 0], [0, -1, 0]], back: [[0, 0, -1], [-1, 0, 0], [0, -1, 0]],
  right: [[1, 0, 0], [0, 0, -1], [0, -1, 0]], left: [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], top: [[0, 1, 0], [1, 0, 0], [0, 0, 1]],
};
const STEPS = [2, 3, 4].map((n) => Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * Math.PI / 2), Math.sin((i / n) * Math.PI / 2)]));

/** Works out what one part looks like, and adds it to the mesh. */
function build(p, mesh) {
  const { at, big = 1, turn = SAME, taper = [0, 0], color, shade = 0, rim = 1, fine = Math.max(...p.half) < 0.075 ? 0 : 1 } = p;
  const [hx, hy, hz] = p.half.map((v) => v * big);
  const rh = Math.min(p.r[0] * big, hx, hz); // how round it is as seen from above
  const rv = Math.min(p.r[1] * big, rh, hy); // how round its edges are
  const steps = STEPS[fine];
  const n = steps.length - 1;
  const base = rgbOf(color);
  const [cols, rows] = [4 * (n + 1), 2 * (n + 1)];
  const spots = [];
  let [low, up] = [Infinity, -Infinity];
  const add = (x, y, z, nx, ny, nz) => {
    const k = 0.5 - y / (2 * hy); // 0 at the top, 1 at the bottom
    const v = move(turn, [x * (1 + taper[0] * k), y, z * (1 + taper[1] * k)]);
    const slope = Math.abs(ny) < 0.9 ? (hx * taper[0] * nx * nx + hz * taper[1] * nz * nz) / (2 * hy) : 0; // wider below: its sides look up a little
    const long = Math.hypot(1, slope);
    const m = move(turn, [nx / long, (ny + slope) / long, nz / long]);
    low = Math.min(low, v[1]); up = Math.max(up, v[1]);
    spots.push([v[0] + at[0], (v[2] + at[2]) * DEEP - (v[1] + at[1]) * HIGH, v[1], m]);
  };
  for (let row = 0; row < rows; row += 1) {
    const above = row <= n;
    const [side, over] = above ? [steps[n - row][0], steps[n - row][1]] : [steps[row - n - 1][0], -steps[row - n - 1][1]];
    const [out, y] = [rh - rv + rv * side, (above ? hy - rv : rv - hy) + rv * over];
    for (let q = 0; q < 4; q += 1) for (let i = 0; i <= n; i += 1) {
      const [a, b] = steps[i];
      const [cx, cz] = [[a, b], [-b, a], [-a, -b], [b, -a]][q];
      add((q === 0 || q === 3 ? 1 : -1) * (hx - rh) + out * cx, y, (q < 2 ? 1 : -1) * (hz - rh) + out * cz, side * cx, over, side * cz);
    }
  }
  add(0, hy, 0, 0, 1, 0); add(0, -hy, 0, 0, -1, 0);
  const places = new Int16Array(spots.length).fill(-1);
  const put = (i) => {
    if (places[i] >= 0) return places[i];
    const [x, y, v, [nx, ny]] = spots[i];
    const down = up - low > 0.001 ? (up - v) / (up - low) : 0;
    const top = Math.max(0, ny);
    const pale = 0.31 * top ** 1.6 * (1 - 0.35 * shade) + rim * 0.62 * Math.max(0, 1 - Math.abs(top - 0.64) / 0.34); // the bevel catches the light
    const dark = Math.min(1, (1 - top) * (0.05 + 0.15 * Math.abs(nx) + 0.36 * down * down) + 0.35 * Math.max(0, -ny) + shade * (1 - 0.5 * top));
    const c = [0, 0, 0];
    const warm = base[0] > base[2] ? 1 - dark * 0.16 : 1; // yellow gets browner, not greener
    for (let j = 0; j < 3; j += 1) { const deep = base[j] * (1 - dark * 0.72) * (j === 1 ? warm : 1); const tint = deep + (SHADE[j] - deep) * dark * 0.1; c[j] = (tint + (255 - tint) * Math.min(0.85, pale)); }
    mesh.at.push({ x, y }); mesh.colors.push(c);
    places[i] = mesh.at.length - 1;
    return places[i];
  };
  const face = (a, b, c) => {
    const [A, B, C] = [spots[a], spots[b], spots[c]];
    if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < -1e-9) mesh.corners.push(put(a), put(b), put(c));
  };
  for (let k = 0; k < cols; k += 1) {
    const next = (k + 1) % cols;
    face(cols * rows, next, k); // the top
    for (let row = 0; row < rows - 1; row += 1) {
      const [a, b, c, d] = [row * cols + k, row * cols + next, (row + 1) * cols + next, (row + 1) * cols + k];
      face(a, b, c); face(a, c, d);
    }
    face(cols * rows + 1, (rows - 1) * cols + k, (rows - 1) * cols + next);
  }
}

let sheet = null; // where triangles are painted before they go on a picture
/** Paints the triangles of a mesh, each corner with its own colour. A browser's 2D canvas cannot do that, so every pixel is worked out here. Its edges are hard: paint at twice the size and make it smaller. */
function paint(c, { at, colors, corners }) {
  const m = c.getTransform();
  const spots = at.map(({ x, y }) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of spots) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
  [left, top, right, bottom] = [Math.max(0, Math.floor(left)), Math.max(0, Math.floor(top)), Math.min(c.canvas.width, Math.ceil(right)), Math.min(c.canvas.height, Math.ceil(bottom))];
  const [w, h] = [right - left, bottom - top];
  if (w <= 0 || h <= 0) return;
  const image = new ImageData(w, h);
  const { data } = image;
  for (let n = 0; n < corners.length; n += 3) {
    const [i, j, k] = [corners[n], corners[n + 1], corners[n + 2]];
    const [ax, ay, bx, by, cx, cy] = [spots[i][0] - left, spots[i][1] - top, spots[j][0] - left, spots[j][1] - top, spots[k][0] - left, spots[k][1] - top];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-6) continue;
    const [A, B, C] = [colors[i], colors[j], colors[k]];
    // How much of the corners b and c is in a pixel, and how that changes from one to the next.
    const [ub, vb, uc, vc] = [(cy - ay) / area, (ax - cx) / area, (ay - by) / area, (bx - ax) / area];
    const [x0, x1] = [Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), Math.min(w - 1, Math.floor(Math.max(ax, bx, cx) - 0.5))];
    const [y0, y1] = [Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), Math.min(h - 1, Math.floor(Math.max(ay, by, cy) - 0.5))];
    for (let y = y0; y <= y1; y += 1) {
      let b = (x0 + 0.5 - ax) * ub + (y + 0.5 - ay) * vb;
      let g = (x0 + 0.5 - ax) * uc + (y + 0.5 - ay) * vc;
      for (let x = x0, o = (y * w + x0) * 4; x <= x1; x += 1, o += 4, b += ub, g += uc) {
        const a = 1 - b - g;
        if (a < -1e-4 || b < -1e-4 || g < -1e-4) continue;
        data[o] = A[0] * a + B[0] * b + C[0] * g;
        data[o + 1] = A[1] * a + B[1] * b + C[1] * g;
        data[o + 2] = A[2] * a + B[2] * b + C[2] * g;
        data[o + 3] = 255;
      }
    }
  }
  sheet ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (sheet.canvas.width < w || sheet.canvas.height < h) Object.assign(sheet.canvas, { width: Math.max(w, sheet.canvas.width), height: Math.max(h, sheet.canvas.height) });
  sheet.putImageData(image, 0, 0);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(sheet.canvas, 0, 0, w, h, left, top, w, h);
  c.restore();
}

/**
 * Paints parts, the farthest first, with the floor under them at 0,0. A part has:
 * `at` its middle, `half` its size to each side of that, `r` how round it is [from above, at its edges], a `color`,
 * `taper` how much wider it is at the bottom [x, z], `turn` from `tip`, `shade` for what stands in a shadow, `rim` for its bright edge,
 * `on` with pictures for its sides, { front: (c) => ... }, around 0,0 with y down, and `over` to bring it nearer.
 */
export function render(c, parts) {
  const far = (p) => p.at[2] * HIGH + p.at[1] * DEEP + (p.over ?? 0);
  let mesh = null;
  const flush = () => { if (mesh?.corners.length) paint(c, mesh); mesh = null; };
  for (const p of [...parts].sort((a, b) => far(a) - far(b))) {
    mesh ??= { at: [], colors: [], corners: [] };
    build(p, mesh);
    for (const [side, draw] of Object.entries(p.on ?? {})) {
      const [out, right, down] = SIDES[side].map((v) => move(p.turn ?? SAME, v));
      if (out[2] * HIGH + out[1] * DEEP < 0.06) continue; // it looks away
      flush();
      const big = p.big ?? 1;
      const half = big * (side === 'top' ? p.half[1] : side === 'left' || side === 'right' ? p.half[0] : p.half[2]) * (1 + (side === 'top' ? 0 : (p.taper?.[side === 'left' || side === 'right' ? 0 : 1] ?? 0) / 2));
      const [x, y, z] = out.map((v, i) => p.at[i] + v * half);
      c.save();
      c.transform(right[0] * big, (right[2] * DEEP - right[1] * HIGH) * big, down[0] * big, (down[2] * DEEP - down[1] * HIGH) * big, x, z * DEEP - y * HIGH);
      draw(c);
      c.restore();
    }
  }
  flush();
}
