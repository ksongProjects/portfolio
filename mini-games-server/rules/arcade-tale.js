// Pebble's tale: the story of Puddle Kings, told in the evening beside the fountain, and played stop by stop.
// Here is everything there is to tell and to show; how a stop goes is in arcade-tale-run.js, on the server only.

/**
 * A stop: id, name, map, goal, what comes, and what is said.
 * goal: { kind } and
 *   clear: soak everybody (every boss too) | stay: `secs` | fetch: carry `n` things home, `thing` is what they are called
 *   valves: stand `secs` at each of `n` places | hold: stand `secs` in the ring, which moves every `moves` seconds if given
 *   walk: bring `who` to `n` flags, one after the other | guard: clear, but `who` must stay dry | smash: `n` machines, `what` says which | hunt: catch `n` before `secs` are over
 * waves: who comes, one text for each wave: 'drip*3 popper boss^12' is three Drips, a Popper and a boss with 12 hearts.
 *   Where something else than soaking is the goal, they go on coming, and the last wave comes again and again.
 *   The last wave of a few stops is one of the giants of arcade-giants.js, which older apps never meet.
 * crowd: how many of them are there at once; the easiest way to make a stop harder or easier. hard: what they add to their hearts and skill.
 * events: { kind, wave, after: seconds into that wave, lasts }, see EVENTS. A boss may have `stages`: { at: the part of its hearts, call: who comes, event }.
 * floor: 'cloud' for a floor that breaks where water hits it. lend: a weapon for this stop. pals: who fights beside you.
 * scene: what is said in the clip before, which says what we want here. after: what is said once it is won, which says what has changed; one line, or a list of them.
 * says: what somebody says when a part of the goal is done. stars: two more things to do, as in arcade-story.js.
 */
const stop = (id, name, map, goal, more) => ({ id, name, map, goal, waves: [], crowd: 3, events: [], pals: [], says: [], stars: [{ kind: 'safe', n: 2 }, { kind: 'fast', n: 100 }], ...more });

export const TALE = [
  {
    id: 'a', name: 'The Big Dry', about: 'One evening the fountain stops, and everybody’s bombs with it', stops: [
      stop('a1', 'Main Street', 'town', { kind: 'clear' }, {
        waves: ['drip*2', 'drip*4', 'snatcher drip*2 snatcher'], crowd: 2,
        events: [{ kind: 'dry', wave: 2, after: 5, lasts: 12 }],
        scene: [
          ['dot', 'Tell it again! From the very start!'],
          ['pebble', 'For the two of you? All right.'],
          ['pebble', 'The fountain sang that evening.'],
          ['pebble', 'Then the Dust Gang took the Everdrop, and the water stopped.'],
          ['pebble', 'One last drop fell. And out of it climbed YOU.'],
        ],
        after: [
          ['pebble', 'Everybody’s bombs went pfft. Only yours still flew.'],
          ['granny', 'Then bring the Everdrop back, child. Before we all dry out.'],
        ],
      }),
      stop('a2', 'The Candy Shop', 'candy', { kind: 'fetch', n: 4, thing: 'bucket' }, {
        waves: ['drip*2 snatcher', 'drip popper snatcher', 'popper drip*2 snatcher'], crowd: 2,
        events: [{ kind: 'quarrel', wave: 2, after: 3, lasts: 10 }],
        stars: [{ kind: 'safe', n: 2 }, { kind: 'fast', n: 110 }],
        scene: [
          ['pebble', 'They had dripped. So we followed the drips to the candy shop.'],
          ['pebble', 'Four buckets of our water. They still hummed a little.'],
          ['crumb', 'You wanted to eat candy. That is not a plan. That is lunch.'],
        ],
        after: [
          ['pebble', 'Under every bucket was a stamp: Old Harbor.'],
          ['pebble', 'So that was where our water went.'],
        ],
      }),
      stop('a3', 'The Old Harbor', 'harbor', { kind: 'valves', n: 4, secs: 4 }, {
        waves: ['drip*2 popper', 'drip*2 popper*2', 'drip*2 popper*2 frosty'], crowd: 2,
        stars: [{ kind: 'safe', n: 2 }, { kind: 'fast', n: 80 }],
        scene: [
          ['pebble', 'A pump was drinking the harbor dry, day and night.'],
          ['granny', 'Four valves, child. Stay with each of them until it squeaks.'],
        ],
        after: [
          ['granny', 'I know this pump. I had a student who used to draw it.'],
          ['granny', 'He was the best I ever had.'],
        ],
      }),
      stop('a4', 'The Corn Field', 'corn', { kind: 'stay', secs: 45 }, {
        waves: ['sneak drip', 'sneak drip popper', 'sneak*2 popper'], crowd: 2,
        events: [{ kind: 'flood', wave: 2, after: 4 }],
        stars: [{ kind: 'safe', n: 2 }, { kind: 'kos', n: 5 }],
        scene: [
          ['pebble', 'By now they knew that one of us could still throw. They sent the Sneaks.'],
          ['granny', 'You only see them when they are wet. So get them wet.'],
        ],
        after: [
          ['baron', 'Somebody still throws? Without the crystal?'],
          ['baron', 'Close the road over the lake. And bring me that drop.'],
        ],
      }),
      stop('a5', 'The Frozen Lake', 'ice', { kind: 'walk', who: 'pebble', n: 4, hearts: 9 }, {
        waves: ['popper drip', 'frosty popper', 'frosty popper drip'], crowd: 2,
        stars: [{ kind: 'safe', n: 2 }, { kind: 'fast', n: 60 }],
        scene: [
          ['pebble', 'The road to his castle was closed. So we went over the ice.'],
          ['dot', 'Were you scared?'],
          ['pebble', 'I was careful. I only walked when you were close.'],
        ],
        after: [
          ['pebble', 'I walked over the whole lake. On my own feet.'],
          ['pebble', 'And close to you, even MY bombs held together.'],
        ],
      }),
      stop('a6', 'The Lemonade War', 'forest', { kind: 'clear' }, {
        waves: ['drip*2 snatcher*2', 'twig^2 crumb^3'], crowd: 3,
        stars: [{ kind: 'safe', n: 2 }, { kind: 'fast', n: 90 }],
        scene: [
          ['crumb', 'Lemonade! Three buckets a glass!'],
          ['twig', 'Do not tell them it is a trap.'],
          ['pebble', 'They were guarding the way to the castle. Badly.'],
        ],
        after: [
          ['crumb', 'The boss gets a castle. We get lemons.'],
          ['twig', 'And the humming thing is not even for HIM.'],
        ],
      }),
      stop('a7', 'The Beach', 'shore', { kind: 'hold', secs: 30 }, {
        waves: ['drip*2 umbrella', 'umbrella popper', 'umbrella drip popper'], crowd: 2,
        stars: [{ kind: 'safe', n: 2 }, { kind: 'fast', n: 70 }],
        scene: [
          ['pebble', 'Not for him? Then for whom? Even the sea was gone by now.'],
          ['granny', 'Stand in the ring and hum. If the Everdrop is near, it answers.'],
          ['pebble', 'And the ones with umbrellas only get wet from behind.'],
        ],
        after: [
          ['granny', 'It answered! From the castle.'],
          ['granny', 'But it answered YOU. In forty years it never answered me.'],
        ],
      }),
      stop('a8', 'The Pump Works', 'works', { kind: 'smash', n: 5, what: 'pump' }, {
        waves: ['drip*2 mender', 'lobber drip mender', 'lobber drip*2 mender'], crowd: 2,
        events: [{ kind: 'dark', wave: 1, after: 14, lasts: 16 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 110 }],
        scene: [
          ['pebble', 'These pumps fed the castle. While they ran, no gate would open.'],
          ['pebble', 'Catch the ones with the towels first, or you never finish.'],
        ],
        after: [
          ['pebble', 'On the barrels stood an address: Nimbus, top floor.'],
          ['pebble', 'Granny read it, and said nothing for a long time.'],
        ],
      }),
      stop('a9', 'The Castle Gate', 'gate', { kind: 'clear' }, {
        waves: ['umbrella drip*2', 'captain drip popper*2', 'tank mender drip captain', 'marshal^12'], crowd: 3,
        events: [{ kind: 'help', wave: 3, after: 2, who: ['pebble', 'granny'] }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 170 }],
        scene: [
          ['pebble', 'Behind this gate was the Everdrop. In front of it stood everybody he had.'],
          ['granny', 'Soak the Captain, and they forget which way is forward.'],
        ],
        after: [
          ['granny', 'Out of my way, dears. I built this gate.'],
          ['pebble', 'But a rocket went up behind it, and the hum went with it.'],
        ],
      }),
      stop('a10', 'The Moon', 'moon', { kind: 'clear' }, {
        waves: ['boss^14'], crowd: 5,
        stages: [{ at: 0.75, call: 'drip*2' }, { at: 0.5, call: 'popper*2 drip' }, { at: 0.25, call: 'umbrella popper' }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 130 }],
        scene: [
          ['pebble', 'There was a second rocket. It was beige. We took it.'],
          ['baron', 'No rain, no puddles, no drips. Perfect.'],
          ['baron', 'WET FEET! On MY carpet!'],
        ],
        after: [
          ['pebble', 'Where is the Everdrop?'],
          ['baron', 'Sold. So that it never rains on me again.'],
          ['baron', 'That was HER throw. She taught it to me, too.'],
          ['baron', 'Look up, little king. Look up.'],
        ],
      }),
    ],
  },
  {
    id: 'b', name: 'Look Up', about: 'You follow the water into the sky', stops: [
      stop('b1', 'Up the Spout', 'shore', { kind: 'hold', secs: 20, moves: 12 }, {
        waves: ['drip cloudling', 'cloudling popper', 'cloudling drip umbrella'], crowd: 2,
        events: [{ kind: 'wind', wave: 2, after: 3, lasts: 12 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 80 }],
        scene: [
          ['dot', 'How do you get up into the sky?'],
          ['pebble', 'With a waterspout. You stand where it stands.'],
          ['pebble', 'And it never stands still.'],
        ],
        after: [
          ['pebble', 'I did not scream. That was the wind.'],
          ['pebble', 'And there it was: a city in the clouds.'],
        ],
      }),
      stop('b2', 'Cloud Nine', 'cloud', { kind: 'clear' }, {
        waves: ['cloudling*3', 'cloudling*2 drip*2', 'captain cloudling frosty'], crowd: 3, floor: 'cloud',
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 100 }],
        scene: [
          ['pebble', 'We only had to cross the cloud. But water makes holes in it.'],
          ['dot', 'Did somebody fall through?'],
          ['pebble', 'Only my sandwich.'],
        ],
        after: [
          ['pebble', 'The city was white, and high, and very, very dusty.'],
          ['dot', 'Dusty? In the CLOUDS?'],
        ],
      }),
      stop('b3', 'The Wind Market', 'market', { kind: 'fetch', n: 5, thing: 'bottle' }, {
        waves: ['cloudling drip snatcher', 'cloudling popper snatcher', 'umbrella drip snatcher'], crowd: 2,
        events: [{ kind: 'wind', wave: 1, after: 6, lasts: 9 }, { kind: 'wind', wave: 2, after: 2, lasts: 10, way: 4 }, { kind: 'wind', wave: 3, after: 2, lasts: 12, way: 3 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 110 }],
        scene: [
          ['pebble', 'In Nimbus you buy rain in bottles. One sip each.'],
          ['pebble', 'Five of the bottles hummed. That was OUR water. So we took them.'],
        ],
        after: [
          ['pebble', 'Then we saw who had stood in line for a sip.'],
          ['dot', 'So this time WE were the ones who took the water?'],
        ],
      }),
      stop('b4', 'Crumb Changes Sides', 'cloud', { kind: 'guard', who: 'twig', hearts: 8 }, {
        waves: ['drip*3', 'drip*2 popper*2', 'captain drip*2 popper'], crowd: 4, pals: ['crumb'],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 100 }],
        scene: [
          ['crumb', 'They left Twig behind. Too slow, they said.'],
          ['crumb', 'He IS slow. But he is MY slow. Please?'],
        ],
        after: [
          ['twig', 'You came back for me? With THEM? …Did you bring lemonade?'],
          ['crumb', 'We know where she keeps your crystal. We carried it in.'],
        ],
      }),
      stop('b5', 'The Thunder Post', 'storm', { kind: 'clear' }, {
        waves: ['cloudling drip*2', 'umbrella cloudling*2', 'captain cloudling lobber', 'undertow^9'], crowd: 3,
        events: [{ kind: 'rain', wave: 1, after: 6, lasts: 9 }, { kind: 'rain', wave: 2, after: 5, lasts: 12 }, { kind: 'rain', wave: 3, after: 5, lasts: 14 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 160 }],
        scene: [
          ['pebble', 'The way to her palace went through the thunder. It falls on everybody.'],
          ['dot', 'So let THEM stand in it!'],
          ['pebble', 'Who is telling this story?'],
        ],
        after: [
          ['mirage', 'I have put the heart back in its place.'],
          ['mirage', 'So why does it still not rain?'],
        ],
      }),
      stop('b6', 'The Bottling Hall', 'works', { kind: 'valves', n: 5, secs: 4 }, {
        waves: ['sneak*2 cloudling', 'sneak*2 mender umbrella', 'sneak*2 lobber mender'], crowd: 2,
        events: [{ kind: 'dark', wave: 1, after: 15, lasts: 18 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 100 }],
        scene: [
          ['pebble', 'This hall paid for all her guards. So we had to turn it off.'],
          ['twig', 'I worked here. One day.'],
          ['crumb', 'He put his FOOT in here, and it came out there with a label.'],
        ],
        after: [
          ['twig', 'See? I am a useful person.'],
          ['pebble', 'The doors opened. And behind them nobody fought.'],
        ],
      }),
      stop('b7', 'The Empty Nursery', 'hall', { kind: 'valves', n: 4, secs: 2, thing: 'cradle' }, {
        stars: [{ kind: 'safe', n: 1 }, { kind: 'fast', n: 60 }],
        says: [
          ['mirage', 'Every drop that falls is born up here. Did nobody tell you?'],
          ['mirage', 'This one was for the spring rain. It was to be called April.'],
          ['mirage', 'Our heart fell out of the sky, long ago, and landed in your fountain. We asked for it back.'],
          ['mirage', 'She said no.'],
        ],
        scene: [
          ['pebble', 'Little cradles. All of them made. All of them empty.'],
          ['mirage', 'Every drop that falls is born up here.'],
          ['mirage', 'Then our heart fell from the sky, into your fountain.'],
          ['mirage', 'We asked for it back. She said no.'],
        ],
        after: [
          ['granny', 'I said no. I was the Puddle King, and I was wrong.'],
          ['granny', 'I climbed all this way to say so. Forty years late.'],
        ],
      }),
      stop('b8', 'The Palace Stairs', 'hall', { kind: 'clear' }, {
        waves: ['umbrella cloudling*2', 'captain umbrella mender', 'tank mender cloudling', 'captain tank umbrella'], crowd: 3,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 140 }],
        scene: [
          ['pebble', 'Now we did not want to fight. We wanted to talk.'],
          ['pebble', 'Try to say that to forty guards with umbrellas.'],
          ['dot', 'FORTY?'],
          ['pebble', 'It is my story.'],
        ],
        after: [
          ['pebble', 'The last one held the door for us.'],
          ['pebble', '“She has waited forty years for this,” he said.'],
        ],
      }),
      stop('b9', 'Thief of a Thief', 'market', { kind: 'hunt', n: 6, secs: 90 }, {
        waves: ['cloudling*2', 'cloudling*2 frosty', 'cloudling*2 frosty popper'],
        events: [{ kind: 'wind', wave: 1, after: 15, lasts: 12 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 50 }],
        scene: [
          ['mirage', 'You have come to take it a second time. Run, my swift ones!'],
          ['pebble', 'One of the six had it under the coat. So we thought.'],
        ],
        after: [
          ['pebble', 'The last coat hummed. But it was only a bottle.'],
          ['pebble', 'She had kept the Everdrop herself.'],
        ],
      }),
      stop('b10', 'Mirage', 'hall', { kind: 'clear' }, {
        waves: ['mirage^8'], crowd: 6,
        stages: [{ at: 0.75, call: 'cloudling*2' }, { at: 0.5, call: 'frosty', event: { kind: 'wind', lasts: 10 } }, { at: 0.25, call: 'cloudling*2' }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 110 }],
        scene: [
          ['mirage', 'Tell me again who the thief is.'],
          ['pebble', 'And then there were four of her.'],
          ['granny', 'Watch the floor! Only the real one has wet feet!'],
        ],
        after: [
          ['mirage', 'I put it back, and it does not rain. A piece is missing.'],
          ['pebble', 'It leaned towards you. She pulled. You pulled.'],
          ['pebble', 'And it cracked.'],
        ],
      }),
    ],
  },
  {
    id: 'c', name: 'The Hollow', about: 'Something drinks the world from below', stops: [
      stop('c1', 'Falling', 'cloud', { kind: 'stay', secs: 40 }, {
        waves: ['husk*2', 'husk cloudling', 'husk*2 cloudling'], crowd: 2, floor: 'cloud',
        events: [{ kind: 'drink', wave: 1, after: 10, rings: 4 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'kos', n: 3 }],
        scene: [
          ['pebble', 'Then something breathed in, and the clouds let go of us.'],
          ['pebble', 'Husks came out of the crack. They drink every bomb that misses.'],
        ],
        after: [
          ['dot', 'I do not like this part.'],
          ['pebble', 'We can stop here.'],
          ['dot', '…No. Go on.'],
        ],
      }),
      stop('c2', 'Puddleton, Grey', 'grey', { kind: 'clear' }, {
        waves: ['husk popper*2', 'husk popper*3', 'husk*2 mender', 'maw^9'], crowd: 2,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 160 }],
        scene: [
          ['pebble', 'Main Street. But somebody had drunk the colors.'],
          ['granny', 'It is called the Thirst. It is what stays when water goes.'],
        ],
        after: [
          ['pebble', 'We splashed one door red again. Just one.'],
          ['pebble', 'So it could be undone.'],
        ],
      }),
      stop('c3', 'Whispers', 'hollow', { kind: 'valves', n: 5, secs: 3, thing: 'lamp' }, {
        waves: ['sneak husk', 'sneak husk', 'sneak*2 husk'], crowd: 2,
        events: [{ kind: 'dark', wave: 1, after: 1, lasts: 600 }],
        says: [['pebble', 'One lamp. I can see my feet!'], ['pebble', 'Two. I can see YOUR feet!'], ['pebble', 'Three! …I liked it better when I could not see that.'], ['pebble', 'Four. It has stopped whispering.'], ['pebble', 'Five! Ha! Look at it! It is just a room!']],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 100 }],
        scene: [
          ['pebble', 'It had come from under the town. So we went down, with five lamps.'],
          ['pebble', 'It whispered: “Are you not thirsty?” And I WAS.'],
        ],
        after: [
          ['pebble', 'I said out loud: “No. But thank you.”'],
          ['pebble', 'And on the wall somebody had painted a river.'],
        ],
      }),
      stop('c4', 'The Baron’s Bathtub', 'cellar', { kind: 'guard', who: 'tub', hearts: 10 }, {
        waves: ['twins*2 drip', 'twins*2 popper*2', 'husk*2 twins*2 popper'], crowd: 3, pals: ['baron'],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 100 }],
        scene: [
          ['pebble', 'The last clean water in town was in the Baron’s cellar.'],
          ['baron', 'If you tell anyone about this I will deny it.'],
          ['baron', 'The duck is private.'],
        ],
        after: [
          ['baron', 'I carried the crystal out of the great flood. I nearly washed away.'],
          ['baron', 'My teacher took it from my hands. She never said thank you.'],
          ['baron', '…You are standing on my mat.'],
        ],
      }),
      stop('c5', 'The Day She Said No', 'square', { kind: 'stay', secs: 55 }, {
        waves: ['cloudling*2 kite', 'kite*2 umbrella*2', 'captain cloudling kite*2 umbrella'], crowd: 4, lend: { gun: 'bowler', ammo: ['quick', 'heart'] },
        stars: [{ kind: 'safe', n: 4 }, { kind: 'kos', n: 8 }],
        scene: [
          ['granny', 'I was that teacher. Come, I will show you what I did.'],
          ['mirage', 'Puddle King! Our children have no rain.'],
          ['granny', 'And I said: come and take it.'],
        ],
        after: [
          ['granny', 'I won. And Nimbus threw all its rain at us. That was the flood.'],
          ['granny', 'After that no rain ever came, and our river died.'],
          ['granny', 'That is what it is like, to win the wrong thing.'],
        ],
      }),
      stop('c6', 'The Dry River', 'gate', { kind: 'fetch', n: 5, thing: 'drop' }, {
        waves: ['husk popper', 'husk popper snatcher', 'husk*2 snatcher'], crowd: 2,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 120 }],
        scene: [
          ['pebble', 'So this was the river. A road, and on it lay five drops.'],
          ['dot', 'Was one of them ME?'],
          ['pebble', 'You were the loudest.'],
        ],
        after: [
          ['dot', 'I was VERY brave. I told you who it is!'],
          ['dot', 'The river never left. It is only very, very thirsty.'],
        ],
      }),
      stop('c7', 'The Nests', 'hollow', { kind: 'smash', n: 6, what: 'nest' }, {
        waves: ['popper*2 husk', 'husk*2 lobber', 'husk*2 mender popper'], crowd: 2,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 130 }],
        scene: [
          ['pebble', 'It builds nests out of all that it has lost. Even my glove.'],
          ['pebble', 'From every nest come Husks. So do not count Husks. Count nests.'],
        ],
        after: [
          ['pebble', 'I left the glove. It did not feel like mine any more.'],
          ['pebble', 'Then the floor shook. It was coming up.'],
        ],
      }),
      stop('c8', 'Under the Castle', 'cellar', { kind: 'walk', who: 'twig', n: 4, hearts: 9 }, {
        waves: ['husk popper', 'husk*2 popper', 'sponge popper'], crowd: 2,
        events: [{ kind: 'dark', wave: 1, after: 8, lasts: 20 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 60 }],
        scene: [
          ['crumb', 'The way out is through there. I hold the gate.'],
          ['twig', 'I will not go without you.'],
          ['crumb', 'You go first and you go slowly. You are good at slowly. GO.'],
        ],
        after: [
          ['crumb', 'Told you. Standing. It is an art.'],
          ['granny', 'Now the town. Everybody out, before it is here.'],
        ],
      }),
      stop('c9', 'Granny Stays', 'gate', { kind: 'hold', secs: 32 }, {
        waves: ['husk*2 sponge', 'sponge captain popper*2', 'husk*2 sponge popper'], crowd: 2, pals: ['granny'],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 80 }],
        scene: [
          ['granny', 'The whole town has to get through this gate.'],
          ['granny', 'Hum, all of you! When it hears that, it stops and listens.'],
        ],
        after: [
          ['granny', 'Somebody has to hold it shut from inside. I built it.'],
          ['granny', 'Out you go, child!'],
          ['pebble', 'And she was on the other side.'],
        ],
      }),
      stop('c10', 'The Dry King', 'hollow', { kind: 'clear' }, {
        waves: ['king^9'], crowd: 4,
        stages: [{ at: 0.66, call: 'husk' }, { at: 0.33, call: 'husk popper', event: { kind: 'dark', lasts: 14 } }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 100 }],
        scene: [
          ['pebble', 'We went back for her. But it had put on her crown, and your face.'],
          ['thirst', 'You hum. Why do you hum?'],
          ['pebble', 'Because it came from inside.'],
        ],
        after: [
          ['pebble', 'One drop of the Everdrop had never left the town. The missing piece.'],
          ['pebble', 'YOU.'],
          ['thirst', 'So THAT is where you are.'],
        ],
      }),
    ],
  },
  {
    id: 'd', name: 'The Last Rain', about: 'Everyone who fought each other fights together', stops: [
      stop('d1', 'Everybody Up', 'grey', { kind: 'valves', n: 3, secs: 6, thing: 'friend', joins: ['pebble', 'twig'] }, {
        waves: ['twins*2 bucketeer', 'husk*2 bucketeer popper*2', 'twins*2 husk bucketeer captain'], crowd: 4,
        says: [['pebble', 'I am up! I was up the whole time. I was resting my eyes.'], ['twig', 'Five more minutes. …Fine. FINE.'], ['crumb', 'I bring the lemonade.']],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 90 }],
        scene: [
          ['pebble', 'Granny was gone. And now it listened for your hum.'],
          ['pebble', 'You could have kept quiet. Nobody would have been angry.'],
          ['pebble', 'And then somebody hummed. Badly.'],
        ],
        after: [
          ['dot', 'It is thirsty! So why do we not give it something to drink?'],
          ['pebble', 'All the water of two towns, in one fountain. That was the plan.'],
        ],
      }),
      stop('d2', 'The Dust Storm', 'corn', { kind: 'stay', secs: 55 }, {
        waves: ['sneak*2 mole', 'mole popper*2', 'sneak*2 mole husk'], crowd: 3,
        events: [{ kind: 'wind', wave: 1, after: 8, lasts: 14 }, { kind: 'rain', wave: 2, after: 6, lasts: 14 }, { kind: 'wind', wave: 3, after: 8, lasts: 16, way: 4 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'kos', n: 6 }],
        scene: [
          ['pebble', 'The last water was at the Baron’s. It blew dust at us, to stop us.'],
          ['pebble', '“Do not stand against the wind,” Granny used to say. “Lean on it.”'],
        ],
        after: [
          ['pebble', 'The corn stood up again. Every stalk.'],
          ['pebble', 'So we did too, and there stood the Baron, with his bathtub.'],
        ],
      }),
      stop('d3', 'The Baron Walks on Water', 'ice', { kind: 'walk', who: 'baron', n: 4 }, {
        waves: ['popper drip', 'husk popper', 'frosty husk popper'], crowd: 2,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 60 }],
        scene: [
          ['pebble', 'His tub was the first water for the plan. But he had to come along.'],
          ['baron', 'That is a lake with a LID. I do not walk on lids.'],
          ['baron', 'Stay BESIDE me. And do not let anything drip.'],
        ],
        after: [
          ['baron', 'Something dripped. I have decided that I will live.'],
          ['baron', 'Take the water. All of it. The duck stays with me.'],
        ],
      }),
      stop('d4', 'A Gift for Nimbus', 'cloud', { kind: 'fetch', n: 5, thing: 'bucket' }, {
        waves: ['kite*2 husk', 'husk*2 snatcher', 'kite*2 snatcher popper', 'husk*2 kite snatcher'], floor: 'cloud', pals: ['crumb'], crowd: 2,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 140 }],
        scene: [
          ['pebble', 'Five buckets. And the first thing we did was give them away.'],
          ['crumb', 'We carry water UP to somebody. It feels strange.'],
          ['twig', 'Something is chasing us.'],
        ],
        after: [
          ['mirage', 'You bring it back? After everything?'],
          ['mirage', 'Forty years I waited for that. You shall have every cloud I own.'],
        ],
      }),
      stop('d5', 'The Swift Ones', 'market', { kind: 'hunt', n: 8, secs: 100 }, {
        waves: ['siren', 'siren husk cloudling', 'siren*2 husk'], pals: ['twig'],
        events: [{ kind: 'wind', wave: 1, after: 12, lasts: 14 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 55 }],
        scene: [
          ['mirage', 'My runners must call the clouds. But they are too frightened to stop.'],
          ['pebble', 'So we caught eight people, to tell them that nobody was after them.'],
          ['twig', 'I know how THAT feels.'],
        ],
        after: [
          ['mirage', 'Now they will fetch every cloud there is.'],
          ['mirage', 'To YOUR fountain. I never thought I would say that.'],
        ],
      }),
      stop('d6', 'The Mother Nest', 'works', { kind: 'smash', n: 6, what: 'nest' }, {
        waves: ['siren husk lobber', 'sponge*2 bucketeer lobber', 'siren husk*2 bucketeer captain'], pals: ['pebble'], crowd: 4,
        events: [{ kind: 'dark', wave: 1, after: 12, lasts: 16 }, { kind: 'rain', wave: 2, after: 8, lasts: 10 }],
        stars: [{ kind: 'safe', n: 4 }, { kind: 'fast', n: 130 }],
        scene: [
          ['pebble', 'But it sat in our old pumps, and drank whatever we collected.'],
          ['baron', 'I built that straw. I would like to apologize to it. With a mortar.'],
        ],
        after: [
          ['baron', 'Neat. Dry. And, for once, exactly the right things broken.'],
        ],
      }),
      stop('d7', 'The Parade of the Soaked', 'hall', { kind: 'clear' }, {
        waves: ['twig^5 crumb^6', 'boss^9', 'mirage^8', 'boss^7 twig^5'], crowd: 5, pals: ['crumb'],
        stars: [{ kind: 'safe', n: 4 }, { kind: 'fast', n: 170 }],
        scene: [
          ['pebble', 'Now it was afraid. It painted everyone we had ever fought.'],
          ['twig', 'That one is ME. Do I look like that?'],
          ['crumb', 'Hit yours. I hit mine. This will be good for us.'],
        ],
        after: [
          ['mirage', 'Mine was so angry. Was I that angry?'],
          ['crumb', 'Yes. But you looked great.'],
        ],
      }),
      stop('d8', 'Hold the Fountain', 'square', { kind: 'guard', who: 'fountain', hearts: 20 }, {
        waves: ['husk*2 mole popper', 'captain sponge popper*3', 'tank kite*2 popper', 'captain twins*2 siren popper*2'], crowd: 4, pals: ['mirage'],
        stars: [{ kind: 'safe', n: 4 }, { kind: 'fast', n: 150 }],
        scene: [
          ['mirage', 'I had pictured it bigger.'],
          ['pebble', 'The clouds needed one night to fill it.'],
          ['pebble', 'So for one night we had to hold it.'],
        ],
        after: [
          ['pebble', 'In the morning it was full. Almost.'],
          ['pebble', 'One drop was missing. It hummed the same note as you.'],
        ],
      }),
      stop('d9', 'The Crack', 'hollow', { kind: 'stay', secs: 60 }, {
        waves: ['husk*2 kite', 'mole*2 popper*2', 'siren husk*2 sneak*2'], crowd: 5,
        events: [{ kind: 'drink', wave: 1, after: 16, rings: 4 }, { kind: 'help', wave: 2, after: 3, who: ['granny'] }],
        stars: [{ kind: 'safe', n: 4 }, { kind: 'kos', n: 8 }],
        scene: [
          ['pebble', 'Somebody had to call it up. And there was one thing it wanted: you.'],
          ['thirst', 'Come closer. I was a river once.'],
          ['pebble', 'And then, in the dark, somebody bowled.'],
        ],
        after: [
          ['granny', 'Who has moved my crown?'],
          ['granny', 'Up, child! Run! It is right behind us!'],
        ],
      }),
      stop('d10', 'The Thirst', 'square', { kind: 'clear' }, {
        waves: ['thirst^26'], crowd: 5, feed: 16,
        stages: [
          { at: 0.7, call: 'husk*2', event: { kind: 'drink', rings: 2 } },
          { at: 0.45, call: 'husk*2 popper*2', event: { kind: 'help', who: ['granny', 'baron'] } },
          { at: 0.25, call: 'husk*2', event: { kind: 'hum' } },
        ],
        stars: [{ kind: 'safe', n: 4 }, { kind: 'fast', n: 150 }],
        scene: [
          ['thirst', 'All that water. And you. At last.'],
          ['granny', 'Then let it drink, until it cannot move!'],
        ],
        after: [
          ['pebble', 'It drank two towns empty, and it was still one drop short.'],
          ['pebble', 'You looked at us. And you let go.'],
          ['pebble', 'Three days of rain. And where the Thirst had stood, a river ran.'],
          ['granny', 'Thank you, my boy. For the crystal. I am forty years late.'],
          ['pebble', 'He hated the rain. He stayed.'],
          ['dot', 'And our hero?'],
          ['pebble', 'Gave away the drop that remembered. So I tell it. Every evening.'],
        ],
      }),
    ],
  },
  {
    id: 'e', name: 'The Clockwork Sea', about: 'The rain ran down to the sea, and there something held it still', stops: [
      stop('e1', 'The Dark Lighthouse', 'lighthouse', { kind: 'valves', n: 4, secs: 4, thing: 'lamp' }, {
        waves: ['drip*2 kite', 'kite*2 popper', 'sneak kite*2 popper'],
        says: [['pip', 'One! The gulls can see again!'], ['pip', 'Two! Is that a ship? It is a rock. Hello, rock.'], ['pip', 'Three! I was NOT asleep.'], ['pip', 'Four! There is the sea! …Why is it not moving?']],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 90 }],
        scene: [
          ['pebble', 'One evening you looked at the river and said: “It hums.”'],
          ['pebble', 'It was YOUR hum. So we followed it down to the sea.'],
          ['pip', 'Halt! I am Pip. I keep the light. I am not tired at… all.'],
        ],
        after: [
          ['pip', 'No waves. Nine nights, and not one wave.'],
          ['pebble', 'And a river that cannot flow gets thirsty again.'],
        ],
      }),
      stop('e2', 'The Toy Attic', 'attic', { kind: 'fetch', n: 4, thing: 'gear' }, {
        waves: ['twins*2', 'drip snatcher', 'sponge snatcher'], crowd: 2,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 130 }],
        scene: [
          ['plug', 'Professor Plug, inventor. Do not touch anything!'],
          ['plug', 'Without my four gears I cannot show you what I did.'],
          ['plug', 'And I would rather not show you what I did.'],
        ],
        after: [
          ['plug', 'I built a clock. A very large one.'],
          ['plug', 'I only wanted the rain to come on time.'],
        ],
      }),
      stop('e3', 'Through the Marsh', 'marsh', { kind: 'walk', who: 'plug', n: 4 }, {
        waves: ['drip kite', 'mole drip', 'mole kite'], crowd: 2,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 65 }],
        scene: [
          ['plug', 'We must stop it. The leaves will carry us. Briefly.'],
          ['dot', 'Did the Professor fall in?'],
          ['pebble', 'We taught a professor to hurry.'],
        ],
        after: [
          ['plug', 'I was wrong by half a second. I am never wrong.'],
          ['plug', 'Perhaps the clock is wrong, too.'],
        ],
      }),
      stop('e4', 'The Standing Sea', 'harbor', { kind: 'smash', n: 5, what: 'pump' }, {
        waves: ['bucketeer drip*2', 'bucketeer siren popper', 'siren mole*2 bucketeer'],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 120 }],
        scene: [
          ['pebble', 'The sea lay flat as a plate. You could have put a spoon on it.'],
          ['plug', 'My pumps hold it until the clock lets go. It never lets go.'],
          ['pip', 'Then we break the pumps. I brought a spoon.'],
        ],
        after: [
          ['pip', 'It moved! It came up to my boots and said sorry.'],
          ['pebble', 'And under the ticking you heard it: your own note.'],
        ],
      }),
      stop('e5', 'Inside the Clock', 'clockwork', { kind: 'clear' }, {
        waves: ['twins*2 drip*2', 'captain twins*2 bucketeer', 'clockmaker^13'], crowd: 4,
        stars: [{ kind: 'safe', n: 4 }, { kind: 'fast', n: 170 }],
        scene: [
          ['pebble', 'In here it ticked so loudly that nobody could hear a hum.'],
          ['plug', 'It found out that nobody is ever on time. It wants to change that.'],
        ],
        after: [
          ['plug', 'It stopped. Its first mistake ever, and I am proud of it.'],
          ['pebble', 'It was quiet. Too quiet. Out in the sea, something woke up.'],
        ],
      }),
      stop('e6', 'The Sky Station', 'station', { kind: 'guard', who: 'pip', hearts: 7 }, {
        waves: ['kite*3', 'captain kite*2 cloudling*2', 'tank kite*2 siren mole'], crowd: 4, pals: ['plug'],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 100 }],
        scene: [
          ['pip', 'From up here my light finds it. I only have to hold still.'],
          ['mirage', 'My clouds will turn the wind, as gently as they can.'],
        ],
        after: [
          ['pip', 'I saw it! It is as long as the coast! It IS the coast!'],
        ],
      }),
      stop('e7', 'The Tenth Night', 'lighthouse', { kind: 'stay', secs: 65 }, {
        waves: ['siren sneak*2', 'siren husk*2 mole', 'sponge siren sneak*2 husk'], crowd: 4, pals: ['pip'],
        stars: [{ kind: 'safe', n: 4 }, { kind: 'kos', n: 9 }],
        scene: [
          ['granny', 'The Everdrop used to sing it to sleep. Then the ticking did.'],
          ['pebble', 'And we had stopped both.'],
          ['dot', 'Oops.'],
          ['granny', 'Keep the light on until morning, child.'],
        ],
        after: [
          ['pip', 'Morning. TEN nights. Can somebody else hold the ladder now?'],
        ],
      }),
      stop('e8', 'The Leviathan', 'shore', { kind: 'clear' }, {
        waves: ['siren kite*2', 'captain sponge popper', 'leviathan^12'], crowd: 4, hard: 8,
        events: [{ kind: 'help', wave: 2, after: 3, who: ['pip', 'plug'] }],
        stars: [{ kind: 'safe', n: 4 }, { kind: 'fast', n: 190 }],
        scene: [
          ['pebble', 'And then the horizon stood up.'],
          ['plug', 'It does not want to hurt us! It only cannot sleep!'],
          ['granny', 'Make it tired, child. And then sing. You know the song.'],
        ],
        after: [
          ['pebble', 'You had no crystal any more. You hummed anyway. Badly.'],
          ['pebble', 'It yawned, and the tide went out and in. So it does to this day.'],
          ['pebble', 'And the song came from you. You remembered.'],
          ['dot', 'Tell it again!'],
          ['pebble', 'Tomorrow. And then YOU tell it.'],
        ],
      }),
    ],
  },
];

/** What is said after a stop or a level, always as a list. */
export const afterOf = ({ after }) => (Array.isArray(after[0]) ? after : [after]);

/** What happens in the middle of a stop. `name` is called out, `about` explains it. */
export const EVENTS = {
  dry: { name: 'The fountain stops!', about: 'Their bombs go pfft. Yours do not!' },
  quarrel: { name: 'Twig and Crumb quarrel!', about: 'Their water hits everyone. Keep away!' },
  dark: { name: 'Lights out!', about: 'You only see what is near, and what is wet' },
  flood: { name: 'The water tank bursts!', about: 'Water cuts the map in two. There are two ways across' },
  rain: { name: 'Look up!', about: 'It comes down on everyone. Watch the rings' },
  wind: { name: 'The wind rises!', about: 'It carries everyone along. Lean on it' },
  help: { name: 'Your friends are here!', about: 'They fight on your side now' },
  drink: { name: 'It drinks the edges!', about: 'Get to the middle' },
  hum: { name: 'You hum!', about: 'You ARE the last piece of the Everdrop' },
};

export const STOPS = TALE.flatMap((c, i) => c.stops.map((s, n) => ({ ...s, chapter: i, no: n + 1, last: n === c.stops.length - 1 })));
export const stopOf = (id) => STOPS.find((s) => s.id === id) ?? null;
export const nextStop = (id) => STOPS[STOPS.findIndex((s) => s.id === id) + 1] ?? null;
/** The first stop is open, and every other one once the one before is done. `story` holds the stars by level, as for the other levels. */
export function stopOpen(story, id) {
  const i = STOPS.findIndex((s) => s.id === id);
  return i === 0 || (i > 0 && (story[STOPS[i - 1].id] ?? 0) > 0);
}
export const starsOfTale = (story, chapter) => STOPS.reduce((sum, s) => sum + (chapter === undefined || s.chapter === chapter ? story[s.id] ?? 0 : 0), 0);
/** What was found at the stops of this chapter before this one. It is yours until the chapter ends. */
export const foundBefore = (found, id) => { const now = stopOf(id); return STOPS.filter((s) => s.chapter === now.chapter && s.no < now.no && found[s.id]).map((s) => found[s.id]); };

const WHO = { pebble: 'Pebble', twig: 'Twig', baron: 'the Baron', pip: 'Pip', plug: 'Professor Plug', tub: 'the bathtub', fountain: 'the fountain' };
const many = (n, thing) => `${n} ${thing}s`;
const BOSSES = { boss: 'Baron Parch', mirage: 'Mirage', king: 'the Dry King', thirst: 'the Thirst' };
/** What you have to do, in one line. */
export function goalOf({ goal: g, waves }) {
  if (g.kind === 'stay') return `Stay dry for ${g.secs} seconds`;
  if (g.kind === 'fetch') return `Bring ${many(g.n, g.thing)} home`;
  if (g.kind === 'valves') return { cradle: `Look into the ${g.n} cradles`, lamp: `Light ${g.n} lamps`, friend: `Wake ${g.n} friends` }[g.thing] ?? `Turn off ${g.n} valves`;
  if (g.kind === 'hold') return g.moves ? 'Stay in the ring, it moves' : 'Stand in the ring and hum';
  if (g.kind === 'walk') return `Bring ${WHO[g.who]} to ${g.n} flags`;
  if (g.kind === 'guard') return `Keep ${WHO[g.who]} safe from ${waves.length} waves`;
  if (g.kind === 'smash') return `Break ${many(g.n, g.what)}`;
  if (g.kind === 'hunt') return `Catch ${g.n} runaways in time`;
  const boss = waves.length === 1 && Object.keys(BOSSES).find((id) => waves[0].startsWith(id));
  if (waves.length === 1 && !boss) return 'Soak everybody';
  return boss ? `Beat ${BOSSES[boss]}` : `Soak ${waves.length === 2 ? 'both' : `all ${waves.length}`} waves`;
}
/** How it is done, for the first time somebody sees it. */
export const HOW = {
  fetch: 'Walk over one to carry it. You cannot shoot then: tap to put it down',
  valves: 'Stand on it until the ring is full',
  hold: 'It only counts while you stand inside',
  walk: 'They only walk while you are close',
  guard: 'When all its hearts are gone, it is over',
  smash: 'They do not run away, but they spit',
  hunt: 'They run from you, so cut them off in a corner',
};
