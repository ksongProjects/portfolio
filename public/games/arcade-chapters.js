// The screens around the story: the levels to choose from, what people say before one, and how it ended.
import { CAST, CHAPTERS, STORY, goalText, isOpen, levelNo, nextOf, starsIn } from './shared/arcade-story.js';
import { GUNS } from './shared/arcade-gear.js';
import { drawAvatar } from './arcade-draw.js';
import { askGear, myGear, onStory } from './arcade-shop.js';
import { play } from './arcade-sound.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const story = () => myGear().story ?? {};
const starRow = (n) => { const s = el('span', { className: 'stars' }, ...[1, 2, 3].map((k) => el('i', { textContent: '★', className: k <= n ? 'on' : '' }))); s.setAttribute('role', 'img'); s.setAttribute('aria-label', `${n} of 3 stars`); return s; };
const goalsOf = (level) => [level.goal, ...level.stars.map(goalText)];
const goalList = (level, done) => level && goalsOf(level).map((text, i) => el('li', { className: done?.[i] ? 'on' : '', textContent: text }));
function face(who, size) {
  const { seat, hat } = CAST[who];
  const c = el('canvas', { width: size, height: size, className: 'avatar' });
  c.setAttribute('aria-hidden', 'true');
  drawAvatar(c, seat, false, hat);
  return c;
}

/** `show` changes the screen, `enter` goes to the server, `quit` leaves it, and `picture` draws a map. */
export function createChapters({ show, enter, quit, picture }) {
  let picked = STORY[0].id;
  let speaking = null; // { level, line }

  const cards = STORY.map((level, i) => {
    const b = el('button', { type: 'button', onclick: () => { picked = level.id; draw(); } }, picture(level.map), el('b', { textContent: i + 1 }), el('span'));
    return b;
  });
  $('levels').append(...cards);
  const [chapter] = CHAPTERS;
  $('chapterName').textContent = chapter.name;

  /** Everything that depends on the stars. */
  function draw() {
    const has = story();
    const sum = `${starsIn(has)} / ${STORY.length * 3} ★`;
    $('storyStars').textContent = sum;
    const next = STORY.find((l) => isOpen(has, l.id) && !has[l.id]);
    $('openStory').replaceChildren(el('b', { textContent: 'Story' }), el('span', { textContent: next ? `${levelNo(next.id) + 1}. ${next.name}` : chapter.name }), el('em', { textContent: sum }));
    STORY.forEach((level, i) => {
      const open = isOpen(has, level.id);
      cards[i].disabled = !open;
      cards[i].setAttribute('aria-pressed', String(level.id === picked));
      cards[i].setAttribute('aria-label', `Level ${i + 1}, ${level.name}${open ? `, ${has[level.id] ?? 0} of 3 stars` : ', locked'}`);
      cards[i].lastChild.replaceChildren(open ? starRow(has[level.id] ?? 0) : '🔒');
    });
    const level = STORY[levelNo(picked)];
    $('levelName').textContent = `${levelNo(picked) + 1}. ${level.name}`;
    $('levelGoals').replaceChildren(...goalList(level));
    $('levelNote').textContent = level.lend ? `You play with a ${GUNS[level.lend.gun].name}.` : 'You play with your own gear.';
  }
  onStory(draw);

  function open(id) {
    const has = story();
    picked = id ?? (STORY.find((l) => isOpen(has, l.id) && !has[l.id]) ?? STORY.at(-1)).id;
    draw();
    show('story');
    askGear();
  }

  /** The people of the story talk, then the level starts. */
  function tell(id) {
    speaking = { level: STORY[levelNo(id)], line: 0 };
    speak();
    show('scene');
    $('sceneNext').focus();
  }
  function speak() {
    const { level, line } = speaking;
    const [who, text] = level.scene[line];
    $('scene').style.setProperty('--side', CAST[who].seat < 3 ? 'row' : 'row-reverse');
    $('sceneFace').replaceChildren(face(who, 320));
    $('sceneWho').textContent = CAST[who].name;
    $('sceneText').textContent = text;
    $('sceneNext').textContent = line === level.scene.length - 1 ? 'Start!' : 'Go on';
    $('sceneSkip').hidden = line === level.scene.length - 1;
  }
  const start = (id) => { play('start'); enter({ t: 'arcade', story: id }); };
  $('sceneNext').onclick = () => {
    speaking.line += 1;
    if (speaking.line < speaking.level.scene.length) speak();
    else start(speaking.level.id);
  };
  $('sceneSkip').onclick = () => start(speaking.level.id);
  $('sceneBack').onclick = () => open(speaking.level.id);
  $('levelPlay').onclick = () => tell(picked);
  $('openStory').onclick = () => open();

  /** After a level: { story, done: [won, second star, third star] }. The server has nothing more to say. */
  function end({ story: id, done }) {
    quit();
    const level = STORY[levelNo(id)];
    const [won] = done;
    const next = won ? nextOf(id) : null;
    $('results').classList.add('tale');
    $('resultTitle').textContent = won ? (next ? 'Level done!' : 'Chapter done!') : 'Not this time';
    $('endStars').replaceChildren(starRow(done.filter(Boolean).length));
    const [who, text] = won ? level.after : ['pebble', 'So close! Shake off the water and try again.'];
    $('endSays').replaceChildren(face(who, 160), el('p', {}, el('b', { textContent: CAST[who].name }), text));
    $('endGoals').replaceChildren(...goalList(level, done));
    $('endNext').hidden = !next;
    $('endNext').onclick = () => tell(next.id);
    $('endAgain').textContent = won ? 'Play again' : 'Try again';
    $('endAgain').classList.toggle('main', !next);
    $('endAgain').onclick = () => start(id);
    $('endLevels').onclick = () => open(next?.id ?? id);
    play(won ? 'win' : 'lose');
    show('results');
  }
  return { end };
}
