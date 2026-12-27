// Keeps the other players moving evenly, however unevenly the news about them arrives.
import { DT, move } from './shared/arcade.js';

const EVERY = 2 * DT * 1000; // ms between two states from the server
const REMEMBER = 90; // states, about three seconds
const LONGEST = 150; // ms; waiting longer than this for late news would feel worse than a small jump
const GUESS = 6; // ticks to walk on when the news is late

/**
 * Every state gets its place on the server's own clock, so states that arrive bunched up are still shown
 * one after the other. We show the server's clock a little in the past: just enough for the late ones.
 */
export function createFlow() {
  let states = []; // { stamp, state }, stamp in ms on the server's clock
  let last = null; // { tick, at, stamp }
  let base = 0; // our clock minus the server's, for news that came without delay
  let late = []; // how late the newest ones were
  let behind = 0; // what we take off our clock to get the moment to show

  const wanted = () => {
    const sorted = [...late].sort((a, b) => a - b);
    return Math.min(LONGEST, EVERY + sorted[Math.floor((sorted.length - 1) * 0.97)] + 4);
  };

  return {
    clear() { states = []; last = null; },
    push(state, at) {
      const ticks = last ? state.tick - last.tick : 0;
      if (!last || ticks <= 0 || at - last.at > 1000) {
        last = { tick: state.tick, at, stamp: 0 };
        states = [];
        late = [0];
        base = at;
        behind = base + EVERY + 20;
      } else {
        const passed = ticks * DT * 1000;
        // When only bots are left the server plays at high speed; then the clock on the wall counts.
        last = { tick: state.tick, at, stamp: last.stamp + (ticks > 8 ? Math.min(at - last.at, passed) : passed) };
        base = Math.min(at - last.stamp, base + 0.02); // creeps up, because two clocks never run alike
        late.push(at - last.stamp - base);
        if (late.length > REMEMBER) late.shift();
      }
      states.push({ stamp: last.stamp, state });
      if (states.length > 12) states.shift();
    },
    get delay() { return behind - base; },
    /** The players to show now. `dt` is the time since the last picture, in seconds. */
    players(now, dt) {
      if (!states.length) return [];
      behind += (base + wanted() - behind) * (1 - Math.exp(-dt * 1.5)); // too slowly to notice
      const moment = now - behind;
      let i = states.length - 1;
      while (i > 0 && states[i].stamp > moment) i -= 1;
      const a = states[i];
      const b = states[i + 1];
      if (!b) return ahead(a.state, (moment - a.stamp) / 1000 / DT);
      const k = Math.max(0, Math.min(1, (moment - a.stamp) / (b.stamp - a.stamp)));
      return b.state.players.map((q, n) => between(a.state.players[n], q, k));
    },
  };
}

/** Whoever comes back does so at their tower, and does not fly there. */
const between = (p, q, k) => (p && q && p.alive === q.alive ? { ...q, x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k } : q);

/** The news is late: whoever was walking walks on for a moment, by the same rules. */
function ahead(state, ticks) {
  const far = Math.max(0, Math.min(GUESS, ticks));
  return state.players.map((p) => {
    if (!p?.alive || !p.moving || state.tick < 0 || state.over !== null) return p;
    const next = { ...p };
    let before = next;
    for (let n = 0; n < far; n += 1) { before = { ...next }; move(state, next, p.dir); }
    return between(before, next, far ? far - Math.ceil(far) + 1 : 0);
  });
}
