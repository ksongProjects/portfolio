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
/** What a new version of the app brought. Only an app that has it hears about it: `news` of the app says which version it is. */
const VERSIONS = [
  {
    id: 'army', since: [1, 5], icon: 'army', go: 'army',
    en: ['Your Splash Squad is waiting', 'Finish the story, gather 24 units and free nine isles. The bosses of the story have grown, too'],
    fr: ['Ton Escouade Plouf t’attend', 'Finis l’histoire, réunis 24 unités et libère neuf îles. Les boss de l’histoire ont grandi aussi'],
    es: ['Tu Escuadrón Salpicón te espera', 'Termina la historia, reúne 24 unidades y libera nueve islas. Los jefes de la historia también crecieron'],
    zh: ['你的水花小队在等你', '完成故事，召集 24 种单位，解放九座岛。故事里的首领也变大了'],
    ko: ['물벼락 특공대가 기다려요', '이야기를 끝내고 유닛 24종을 모아 섬 아홉 개를 해방하세요. 이야기의 보스들도 커졌어요'],
    ja: ['水しぶき隊が待っています', '物語を終えて24種のユニットを集め、9つの島を解放しよう。物語のボスも大きくなりました'],
  },
  {
    id: 'daily', since: [1, 5], icon: 'calendar', go: 'daily',
    en: ['Daily rewards', 'Come back on 30 days for gold, crystals and four outfits. A missed day loses nothing'],
    fr: ['Récompenses du jour', 'Reviens 30 jours pour de l’or, des cristaux et quatre tenues. Un jour manqué ne fait rien perdre'],
    es: ['Premios diarios', 'Vuelve 30 días y gana oro, cristales y cuatro trajes. Si faltas un día, no pierdes nada'],
    zh: ['每日奖励', '来玩满 30 天，领取金币、水晶和四套服装。漏掉一天也不会损失什么'],
    ko: ['매일 보상', '30일 동안 찾아와 골드, 크리스털, 의상 네 벌을 받으세요. 하루 빠져도 잃는 건 없어요'],
    ja: ['デイリー報酬', '30日分のゴールド、クリスタル、4つの衣装がもらえます。1日休んでも何もなくなりません'],
  },
  {
    id: 'whip', since: [1, 7], icon: 'faithful', go: 'shop',
    en: ['New weapons, and level 60', 'Hose Whip, Old Faithful, Splitter and Whirl are in the shop. From level 45 on you can have both masteries of your class'],
    fr: ['Nouvelles armes et niveau 60', 'Fouet à eau, Vieux Fidèle, Diviseur et Tourbillon sont en boutique. Dès le niveau 45, tu peux avoir les deux maîtrises de ta classe'],
    es: ['Armas nuevas y nivel 60', 'Látigo de agua, Viejo Fiel, Divisor y Remolino están en la tienda. Desde el nivel 45 caben las dos maestrías de tu clase'],
    zh: ['新武器，等级上限 60', '水管鞭、老忠实、分裂弹和漩涡已在商店上架。45 级起可以同时拥有本职业的两个精通'],
    ko: ['새 무기, 그리고 레벨 60', '호스 채찍, 올드 페이스풀, 분열탄, 소용돌이가 상점에 나왔어요. 레벨 45부터 직업의 마스터리를 둘 다 가질 수 있어요'],
    ja: ['新しい武器とレベル60', 'ホースのムチ、オールド・フェイスフル、ぶんれつ弾、うずまきがショップに登場。レベル45からはクラスの極意を両方持てます'],
  },
  {
    id: 'foes', since: [1, 8], icon: 'crown', go: 'tale',
    en: ['Six new foes, and a metro', 'Sponge, Kite, Mole, Bucketeer, Siren and Twins join chapters 3 and 4. Mind the trains in the new long level'],
    fr: ['Six nouveaux ennemis et un métro', 'Éponge, Cerf-volant, Taupe, Porteur de seaux, Sirène et Jumeaux rejoignent les chapitres 3 et 4. Gare aux trains dans le nouveau niveau long'],
    es: ['Seis enemigos nuevos y un metro', 'Esponja, Cometa, Topo, Cubetero, Sirena y Gemelos llegan a los capítulos 3 y 4. Cuidado con los trenes en el nuevo nivel largo'],
    zh: ['六种新敌人，还有地铁', '海绵怪、风筝怪、鼹鼠、提桶人、塞壬和双胞胎加入第 3、4 章。在新的长关卡里小心列车'],
    ko: ['새로운 적 여섯, 그리고 지하철', '스펀지, 연날이, 두더지, 양동이꾼, 세이렌, 쌍둥이가 3장과 4장에 나와요. 새로운 긴 레벨에서는 열차를 조심하세요'],
    ja: ['新しい敵6種と地下鉄', 'スポンジ、カイト、モグラ、バケツ係、セイレーン、ふたごが第3章と第4章に登場。新しいロングレベルでは電車に注意'],
  },
  {
    id: 'sea', since: [1, 9], icon: 'gear', go: 'tale',
    en: ['Chapter 5: The Clockwork Sea', 'The sea stands still. Eight new stops with Pip, Professor Plug, The Clockmaker and The Leviathan'],
    fr: ['Chapitre 5 : La Mer mécanique', 'La mer ne bouge plus. Huit nouvelles étapes avec Pip, le Professeur Bonde, L’Horloger et Le Léviathan'],
    es: ['Capítulo 5: El mar de relojería', 'El mar se ha parado. Ocho paradas nuevas con Pip, el Profesor Tapón, El Relojero y El Leviatán'],
    zh: ['第 5 章：发条之海', '大海静止了。八个新关卡，还有皮皮、塞子教授、钟表匠和利维坦'],
    ko: ['5장: 태엽 바다', '바다가 멈췄어요. 핍, 마개 교수, 시계공, 리바이어던이 나오는 새로운 스테이지 여덟 개'],
    ja: ['第5章：ゼンマイの海', '海が止まってしまった。ピップ、プラグ教授、時計職人、リヴァイアサンが出てくる新しい8ステージ'],
  },
  {
    id: 'squad', since: [1, 10], icon: 'army', go: 'army',
    en: ['More for Splash Squad', 'Five new units, two new isles, and The Clockmaker and The Leviathan are waiting there'],
    fr: ['Du nouveau pour l’Escouade Plouf', 'Cinq nouvelles unités, deux nouvelles îles, et L’Horloger et Le Léviathan t’y attendent'],
    es: ['Más para el Escuadrón Salpicón', 'Cinco unidades nuevas, dos islas nuevas, y allí esperan El Relojero y El Leviatán'],
    zh: ['水花小队有新内容', '五个新单位，两座新岛，钟表匠和利维坦在那里等着你'],
    ko: ['물벼락 특공대 새 소식', '새 유닛 다섯, 새 섬 둘. 시계공과 리바이어던이 거기서 기다려요'],
    ja: ['水しぶき隊に新しい仲間', '新しいユニットが5体、新しい島が2つ。時計職人とリヴァイアサンが待っています'],
  },
  {
    id: 'chamber', since: [1, 11], icon: 'chamber', go: 'chamber',
    en: ['The Hydrochamber is open', 'Try any weapon and build on dummies, and measure which one soaks them faster'],
    fr: ['L’Hydrochambre est ouverte', 'Essaie toutes les armes et tous les équipements sur des mannequins, et mesure lequel les trempe le plus vite'],
    es: ['La Hidrocámara está abierta', 'Prueba cualquier arma y equipo con muñecos, y mide cuál los empapa antes'],
    zh: ['水压实验室开放了', '用假人试试任意武器和搭配，测出哪一套浇透得更快'],
    ko: ['하이드로 실험실이 열렸어요', '아무 무기와 조합이나 인형에게 써 보고, 어느 쪽이 더 빨리 흠뻑 적시는지 재 보세요'],
    ja: ['ハイドロ実験室がオープン', 'どんな武器や組み合わせもマネキンで試して、どれが早くびしょぬれにできるか測れます'],
  },
];
const LANGUAGES = ['en', 'fr', 'es', 'zh', 'ko', 'ja'];

/** The news for this player: the presents they have had, the newest first, and the challenge of this week. `ago` is in milliseconds. */
export function newsFor(profile, language, now, version = '') {
  const read = ({ icon, go, ...texts }) => { const [title, text] = texts[LANGUAGES.includes(language) ? language : 'en']; return { icon, go, title, text }; };
  const say = (key) => read(TEXTS[key]);
  const [major, minor] = String(version).split('.').map(Number);
  const week = weekOf(now);
  return [
    ...VERSIONS.filter(({ since }) => major > since[0] || (major === since[0] && minor >= since[1])).map(({ id, since, ...text }) => ({ id, ...read(text) })).reverse(),
    ...GIFTS.filter((g) => profile.gifts.includes(g.id)).map(({ id, gold = 0, gems = 0 }) => ({ id, gold, gems, ...say(id) })).reverse(),
    { id: `week-${numberOf(week)}`, ago: now - (weekEnds(week) - WEEK_MS), ...say('week') },
  ];
}
