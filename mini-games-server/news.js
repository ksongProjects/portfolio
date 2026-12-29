import { WEEK_MS, numberOf, weekEnds, weekOf } from './rules/arcade-weekly-run.js';

// What the news page of the app shows. The texts are kept here in every language of the app, so that there can be news without a new version of it.

/** Presents for everyone who opens the app, once each. `until`: when it is over; without it, it never is. */
export const GIFTS = [
  { id: 'alpha-2026-12-29', gold: 10_000, until: Date.parse('2026-12-30T00:00:00-07:00') }, // the day of the alpha test in Vancouver
  { id: 'crystals-500', gems: 500 },
];

const TEXTS = {
  'crystals-500': {
    icon: 'gem', go: 'looks',
    en: ['Crystals are here!', 'A gift for you. Get a hat, new gear or a level'],
    fr: ['Les cristaux arrivent !', 'Un cadeau pour toi. Prends un chapeau, du matériel ou un niveau'],
    es: ['¡Llegan los cristales!', 'Un regalo para ti. Consigue un sombrero, equipo o un nivel'],
    zh: ['水晶来啦！', '送给你的礼物。换顶帽子、新装备或升一级吧'],
    ko: ['크리스털이 나왔어요!', '선물이에요. 모자나 새 장비를 사거나 레벨을 올려 보세요'],
    ja: ['クリスタル登場！', 'プレゼントです。帽子や装備、レベルアップに使えます'],
  },
  'alpha-2026-12-29': {
    icon: 'gift', go: 'shop',
    en: ['Thank you for testing!', 'A gift for everyone in the alpha test'],
    fr: ['Merci d’avoir testé !', 'Un cadeau pour tous ceux du test alpha'],
    es: ['¡Gracias por probar el juego!', 'Un regalo para todos los de la prueba alfa'],
    zh: ['感谢参与测试！', '送给所有参加 Alpha 测试的玩家'],
    ko: ['테스트해 주셔서 고마워요!', '알파 테스트에 참여한 모두에게 드리는 선물이에요'],
    ja: ['テストに参加してくれてありがとう！', 'アルファテストに参加した全員へのプレゼントです'],
  },
  week: {
    icon: 'crown', go: 'weekly',
    en: ['New weekly challenge', 'Five new stages wait for you'],
    fr: ['Nouveau défi de la semaine', 'Cinq nouvelles étapes t’attendent'],
    es: ['Nuevo desafío semanal', 'Te esperan cinco etapas nuevas'],
    zh: ['新的每周挑战', '五个新关卡等着你'],
    ko: ['새 주간 챌린지', '새로운 스테이지 다섯 개가 기다려요'],
    ja: ['新しいウィークリーチャレンジ', '新しい5つのステージが待っています'],
  },
};
const LANGUAGES = ['en', 'fr', 'es', 'zh', 'ko', 'ja'];

/** The news for this player: the presents they have had, the newest first, and the challenge of this week. `ago` is in milliseconds. */
export function newsFor(profile, language, now) {
  const say = (key) => { const { icon, go, ...texts } = TEXTS[key]; const [title, text] = texts[LANGUAGES.includes(language) ? language : 'en']; return { icon, go, title, text }; };
  const week = weekOf(now);
  return [
    ...GIFTS.filter((g) => profile.gifts.includes(g.id)).map(({ id, gold = 0, gems = 0 }) => ({ id, gold, gems, ...say(id) })).reverse(),
    { id: `week-${numberOf(week)}`, ago: now - (weekEnds(week) - WEEK_MS), ...say('week') },
  ];
}
