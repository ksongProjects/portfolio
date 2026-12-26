// Everything the page shows for Gladiator: arena, fighters, health bars and power cards.
import { ANSWERS, POWERS, RULES } from './shared/gladiator.js';

const $ = (id) => document.getElementById(id);

export const INFO = {
  name: 'Gladiator',
  rules: 'Quick strike beats a slow one. Shield stops quick. Heavy breaks shield. Roll dodges all.',
  controls: 'WASD move, left click strike (hold for heavy), right click shield, Space roll, E power.',
  touch: 'Drag on the left to move. Hold Strike for a heavy hit.',
};

const ICONS = {
  hook: 'M12 3v9a4 4 0 1 1-4 4M9 3h6',
  rush: 'M3 6c0 5 3 7 6 7h6c3 0 6-2 6-7M9 13v4l3 4 3-4v-4',
  echo: 'M6 20V10a6 6 0 0 1 12 0v10l-3-2-3 2-3-2zM10 10h.01M14 10h.01',
  glass: 'M12 2l4 6-2 8h-4L8 8zM8 18h8M12 18v4',
  blood: 'M12 3s6 7 6 12a6 6 0 0 1-12 0c0-5 6-12 6-12z',
  boots: 'M8 3h6v10l6 3v4H8z',
  spikes: 'M12 5l6 2v5c0 4-3 6-6 8-3-2-6-4-6-8V7zM12 1v4M2 9l4 1M22 9l-4 1',
  hands: 'M13 2L5 14h6l-1 8 9-13h-6z',
  eater: 'M4 8c4-4 12-4 16 0l-2 10H6zM8 8l1 4 3-3 3 3 1-4',
  poison: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8',
};
const icon = (id) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[id]}"/></svg>`;

// ---------- health bars and cards ----------

const setWidth = (id, part) => { $(id).style.width = `${Math.max(0, Math.min(1, part)) * 100}%`; };

export function hud(s, seat) {
  for (const [who, p] of [['you', s.players[seat]], ['foe', s.players[1 - seat]]]) {
    setWidth(`${who}Hp`, p.hp / RULES.hp);
    $(`${who}HpText`).textContent = Math.ceil(p.hp);
    const key = p.powers.join();
    const list = $(`${who}Powers`);
    if (list.dataset.key !== key) {
      list.dataset.key = key;
      list.innerHTML = p.powers.map((id) => `<li title="${POWERS[id].text}">${icon(id)}${POWERS[id].name}</li>`).join('');
    }
  }
  const me = s.players[seat];
  setWidth('stamina', me.stamina / RULES.stamina);
  setWidth('skill', me.skill / 100);
  $('skillText').textContent = me.skill >= 100 ? 'New cards ready' : 'Skill';
  $('powerBar').hidden = !me.active;
  if (me.active) {
    setWidth('power', me.ready);
    $('powerText').textContent = me.ready >= 1 ? `${POWERS[me.active].name} ready` : POWERS[me.active].name;
  }
  const next = RULES.picks[s.pickNumber];
  const left = (t) => Math.max(0, Math.ceil(t - s.clock));
  if (next) return `Next power in ${left(next)} s`;
  return s.clock < RULES.zone.from ? `Arena closes in ${left(RULES.zone.from)} s` : 'Arena is closing';
}

let shownAt = 0;

/** Shows the three cards while the fight is paused for a pick. */
export function cards(s, seat, send) {
  const open = s.phase === 'pick' && s.away < 0 && !s.hold;
  const box = $('cards');
  if (!open) { box.hidden = true; box.dataset.key = ''; return; }
  const key = `${s.pickNumber}:${s.cards.map((c) => c.id)}`;
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    shownAt = performance.now();
    $('cardList').replaceChildren(...s.cards.map(({ id, answers }, i) => {
      const card = document.createElement('button');
      const mine = s.players[seat].active;
      const note = answers ? `Answers their ${POWERS[answers].name}`
        : POWERS[id].active && mine ? `Replaces ${POWERS[mine].name}`
          : POWERS[id].active ? 'Use with E' : 'Always on';
      card.className = answers ? 'card answer' : 'card';
      card.innerHTML = `<kbd>${i + 1}</kbd>${icon(id)}<b>${POWERS[id].name}</b><span>${POWERS[id].text}</span><em>${note}</em>`;
      card.onclick = () => choose(i, send);
      return card;
    }));
  }
  box.hidden = false;
  setWidth('pickTime', s.timer / RULES.pickTime);
  $('pickTitle').textContent = s.choice ? 'Locked in. Waiting for your rival' : `Pick a power: ${Math.ceil(s.timer)}`;
  [...$('cardList').children].forEach((card, i) => {
    card.disabled = !!s.choice;
    card.classList.toggle('chosen', s.cards[i].id === s.choice);
  });
  $('reroll').hidden = s.players[seat].skill < 100 || !!s.choice;
  $('reroll').onclick = () => send({ t: 'reroll' });
}

/** Players are still clicking to attack when the pause starts, so ignore the first moment. */
export function choose(i, send) {
  if (!$('cards').hidden && performance.now() - shownAt > 600) send({ t: 'pick', index: i });
}

export function headline(s, seat, rival) {
  if (s.phase === 'reveal') {
    const [mine, theirs] = [s.reveal[seat], s.reveal[1 - seat]];
    const note = ANSWERS[theirs] === mine ? 'Your pick answers theirs.' : ANSWERS[mine] === theirs ? 'Their pick answers yours.' : '';
    return [`You: ${POWERS[mine].name}`, `${rival}: ${POWERS[theirs].name}. ${note}`, `Fight in ${Math.ceil(s.timer)}`];
  }
  if (s.phase === 'fallen') return [s.winner === seat ? `${rival} falls` : 'You fall', s.coin ? 'Both fell together, so a coin flip decided.' : ''];
  return [''];
}

// ---------- events ----------

let floats = [];

export function event(e, { beep, burst, jolt, colorOf, now }) {
  const color = colorOf(e.s);
  const at = [e.x, e.y];
  if (e.k === 'quick') beep(700, 300, 0.07, 'triangle', 0.07);
  if (e.k === 'heavy') beep(300, 110, 0.16, 'sawtooth', 0.05);
  if (e.k === 'hurt') {
    beep(200, 70, 0.14, 'sawtooth', 0.08);
    burst(...at, '#ff5a5a', 8 + e.n, 260);
    jolt(3 + e.n / 3);
    floats.push({ x: e.x, y: e.y - 30, text: `-${e.n}`, color: '#ffffff', at: now });
  }
  if (e.k === 'block') { beep(900, 700, 0.06, 'square', 0.04); burst(...at, '#ffe9a8', 6, 200); }
  if (e.k === 'parry') {
    beep(1200, 1800, 0.18, 'triangle', 0.12);
    burst(...at, '#ffe9a8', 24, 380);
    floats.push({ x: e.x, y: e.y - 40, text: 'Parry', color: '#ffe9a8', at: now });
  }
  if (e.k === 'break') {
    beep(180, 40, 0.3, 'square', 0.08);
    jolt(9);
    floats.push({ x: e.x, y: e.y - 55, text: 'Shield broken', color: '#ffb3a8', at: now });
  }
  if (e.k === 'slam') { beep(110, 40, 0.25, 'triangle', 0.25); burst(...at, '#c9a36a', 20, 320); jolt(11); }
  if (e.k === 'roll') { beep(260, 180, 0.08, 'triangle', 0.05); burst(...at, '#c9a36a', 5, 120); }
  if (['hook', 'rush', 'echo'].includes(e.k)) { beep(220, 660, 0.2, 'triangle', 0.09); burst(...at, color, 14, 240); }
  if (e.k === 'ghost') { beep(400, 90, 0.2, 'triangle', 0.08); burst(...at, color, 12, 220); }
  if (e.k === 'death') { beep(320, 40, 0.6, 'sawtooth', 0.1); burst(...at, color, 44, 460); jolt(14); }
}

// ---------- drawing ----------

const TAU = Math.PI * 2;
const crowd = Array.from({ length: 260 }, (_, i) => {
  const row = i % 3;
  const a = (i / 260) * TAU;
  return [Math.cos(a) * (452 + row * 13), Math.sin(a) * (452 + row * 13), ['#6b5a49', '#80694f', '#574a3e'][(i * 7) % 3]];
});

export function draw(ctx, s, { seat, aim, colorOf, now, calm }) {
  const disc = (x, y, r, color) => {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  };

  disc(0, 0, 492, '#2c251f');
  for (const [x, y, color] of crowd) disc(x, y + (calm ? 0 : Math.sin(now / 300 + x) * 1.5), 5, color);
  disc(0, 0, RULES.arena + 8, '#8d7a63');
  disc(0, 0, RULES.arena, s.zone < RULES.arena ? '#7a2f24' : '#5b4a38');
  disc(0, 0, s.zone, '#5b4a38');
  ctx.strokeStyle = '#6d5943';
  ctx.lineWidth = 3;
  for (const r of [90, 250]) {
    if (r > s.zone) continue;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
  }

  for (const b of s.bullets) {
    const owner = s.players[b.s];
    ctx.beginPath();
    ctx.moveTo(owner.x, owner.y);
    ctx.lineTo(b.x, b.y);
    ctx.setLineDash([9, 5]);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#d5d9e2';
    ctx.stroke();
    ctx.setLineDash([]);
    disc(b.x, b.y, 10, colorOf(b.s));
  }

  for (const g of s.ghosts) {
    if (!g.alive) continue;
    ctx.globalAlpha = 0.5;
    fighter(ctx, { ...g, act: g.swing > 0 ? 'swing' : 'idle', k: 1 - g.swing, kind: 'quick' }, colorOf(g.s), false, true);
    ctx.globalAlpha = 1;
  }
  s.players.forEach((p, i) => {
    if (!p.alive) return;
    const mine = i === seat;
    // Your own aim follows the mouse at once, except when the rules slow your turning.
    const free = mine && p.act === 'idle' && !p.guard && s.phase === 'play';
    fighter(ctx, free ? { ...p, aim } : p, colorOf(i), mine, false);
    if (p.poison) disc(p.x + 22, p.y - 30, 6, '#8be36b');
    if (p.burning) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 37, 0, TAU);
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ff5a3c';
      ctx.stroke();
    }
    if (p.act === 'daze' && p.long) {
      for (let n = 0; n < 3; n++) {
        const a = (calm ? 0 : now / 160) + (n * TAU) / 3;
        disc(p.x + Math.cos(a) * 24, p.y - 34 + Math.sin(a) * 8, 5, '#ffe37a');
      }
    }
  });

  ctx.textAlign = 'center';
  ctx.font = '700 24px system-ui, sans-serif';
  floats = floats.filter((f) => {
    const age = (now - f.at) / 900;
    if (age >= 1) return false;
    ctx.globalAlpha = 1 - age;
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#1a1512';
    ctx.strokeText(f.text, f.x, f.y - age * 34);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - age * 34);
    return true;
  });
  ctx.globalAlpha = 1;
}

/** Where the sword points, compared with the way the fighter faces. */
function swordAngle(p) {
  const back = p.kind === 'heavy' ? 1.9 : 1.3;
  if (p.act === 'wind') return 0.6 + (back - 0.6) * p.k;
  if (p.act === 'heavy') return 1.3 + 0.6 * p.k;
  if (p.act === 'swing') return back - (back + 0.9) * p.k;
  if (p.act === 'recover') return -0.9 + 1.5 * p.k;
  return 0.6;
}

function fighter(ctx, p, color, mine, ghost) {
  const r = RULES.radius;
  const heavy = p.act === 'heavy' || (p.act === 'swing' && p.kind === 'heavy');
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.aim);

  if (p.act === 'swing') {
    const { reach, arc } = RULES[p.kind];
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, reach, -arc, arc);
    ctx.closePath();
    ctx.fillStyle = heavy ? '#ffd27a66' : '#ffffff40';
    ctx.fill();
  }

  ctx.save();
  ctx.rotate(swordAngle(p));
  ctx.fillStyle = heavy ? '#ffd27a' : '#e4e8f0';
  ctx.fillRect(r - 4, -4, heavy ? 58 : 46, heavy ? 9 : 7);
  ctx.fillStyle = '#3a2c20';
  ctx.fillRect(r - 4, -9, 6, 18);
  ctx.restore();

  ctx.beginPath();
  if (p.act === 'roll') ctx.ellipse(0, 0, r * 0.8, r * 0.8, 0, 0, TAU);
  else ctx.arc(0, 0, r, 0, TAU);
  ctx.globalAlpha *= p.act === 'roll' ? 0.55 : 1;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = mine ? '#ffffff' : '#1a1512';
  ctx.stroke();
  // Helmet crest shows the front.
  ctx.fillStyle = '#1a1512';
  ctx.fillRect(-r * 0.7, -4, r * 1.4, 8);

  if (!ghost) {
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (p.guard) ctx.arc(0, 0, r + 11, -RULES.guardArc, RULES.guardArc);
    else ctx.arc(0, 0, r + 5, -1.7, -0.9);
    ctx.lineWidth = p.guard ? 11 : 8;
    ctx.strokeStyle = p.guard ? '#ffe9a8' : '#b98d4b';
    ctx.stroke();
  }
  ctx.restore();
}
