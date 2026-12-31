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
          ['pebble', 'With a waterspout. You stand where it stands, and it never stands still.'],
          ['pebble', 'Cloudlings came down to look. When they puff up, nothing gets through. Wait until they breathe in.'],
        ],
        after: ['pebble', 'And then our feet were not on the ground any more. I did not scream. That was the wind.'],
      }),
      stop('b2', 'Cloud Nine', 'cloud', { kind: 'clear' }, {
        waves: ['cloudling*3', 'cloudling*2 drip*2', 'captain cloudling frosty'], crowd: 3, floor: 'cloud',
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 100 }],
        scene: [
          ['pebble', 'The floor was cloud. Throw water on it and there is a hole. After a while it grows shut again.'],
          ['dot', 'Did somebody fall through?'],
          ['pebble', 'Only my sandwich.'],
        ],
        after: ['pebble', 'And there it was, over the edge of the cloud: a city. White, and high, and very, very dusty.'],
      }),
      stop('b3', 'The Wind Market', 'market', { kind: 'fetch', n: 5, thing: 'bottle' }, {
        waves: ['cloudling drip snatcher', 'cloudling popper snatcher', 'umbrella drip snatcher'], crowd: 2,
        events: [{ kind: 'wind', wave: 1, after: 6, lasts: 9 }, { kind: 'wind', wave: 2, after: 2, lasts: 10, way: 4 }, { kind: 'wind', wave: 3, after: 2, lasts: 12, way: 3 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 110 }],
        scene: [
          ['pebble', 'In Nimbus you buy rain in bottles. Last week’s drizzle, a little thunder, one glass only.'],
          ['pebble', 'And five of the bottles hummed. So we did not pay for those.'],
        ],
        after: ['pebble', 'All those people stood in line for a sip. Nobody had told us that.'],
      }),
      stop('b4', 'Crumb Changes Sides', 'cloud', { kind: 'guard', who: 'twig', hearts: 8 }, {
        waves: ['drip*3', 'drip*2 popper*2', 'captain drip*2 popper'], crowd: 4, pals: ['crumb'],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 100 }],
        scene: [
          ['crumb', 'They left Twig behind. Too slow, they said. He IS slow. But he is MY slow.'],
          ['crumb', 'You are the only one I know who is good at this. Please.'],
          ['pebble', 'So Crumb stood on our side. And he was much better at it than on the other.'],
        ],
        after: ['twig', 'You came back for me? With THEM? …Did you bring lemonade?'],
      }),
      stop('b5', 'The Thunder Post', 'storm', { kind: 'clear' }, {
        waves: ['cloudling drip*2', 'umbrella cloudling*2', 'captain cloudling lobber', 'undertow^9'], crowd: 3,
        events: [{ kind: 'rain', wave: 1, after: 6, lasts: 9 }, { kind: 'rain', wave: 2, after: 5, lasts: 12 }, { kind: 'rain', wave: 3, after: 5, lasts: 14 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 160 }],
        scene: [
          ['pebble', 'Where the thunder is made it falls on everybody. On you. On them.'],
          ['dot', 'So you let them stand in it!'],
          ['pebble', 'Who is telling this story?'],
        ],
        after: ['pebble', 'The sergeant of the thunder saluted. Then he saw it was the wrong side, and saluted the other way.'],
      }),
      stop('b6', 'The Bottling Hall', 'works', { kind: 'valves', n: 5, secs: 4 }, {
        waves: ['sneak*2 cloudling', 'sneak*2 mender umbrella', 'sneak*2 lobber mender'], crowd: 2,
        events: [{ kind: 'dark', wave: 1, after: 15, lasts: 18 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 100 }],
        scene: [
          ['twig', 'I worked here. One day. You put the puddle in here, and it comes out there with a label.'],
          ['crumb', 'He put his FOOT in here, and it came out there with a label.'],
          ['twig', 'Five valves. I know where they are. Mostly.'],
        ],
        after: ['twig', 'See? I am useful now. I am a useful person.'],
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
          ['pebble', 'Then we came into a room where nobody fought.'],
          ['pebble', 'Little cradles, in rows. All of them made. All of them empty.'],
          ['dot', '…Go on.'],
        ],
        after: ['granny', 'Yes. I said no. I was the Puddle King, I was young, and I was wrong. Now you know it too.'],
      }),
      stop('b8', 'The Palace Stairs', 'hall', { kind: 'clear' }, {
        waves: ['umbrella cloudling*2', 'captain umbrella mender', 'tank mender cloudling', 'captain tank umbrella'], crowd: 3,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 140 }],
        scene: [
          ['pebble', 'We only wanted to talk. But try to say that to forty guards with umbrellas.'],
          ['dot', 'FORTY?'],
          ['pebble', 'It is my story.'],
        ],
        after: ['pebble', 'The last one held the door for us. “She is expecting you,” he said. “She has been for forty years.”'],
      }),
      stop('b9', 'Thief of a Thief', 'market', { kind: 'hunt', n: 6, secs: 90 }, {
        waves: ['cloudling*2', 'cloudling*2 frosty', 'cloudling*2 frosty popper'],
        events: [{ kind: 'wind', wave: 1, after: 15, lasts: 12 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 50 }],
        scene: [
          ['mirage', 'You will not have it. Run, my swift ones. Run!'],
          ['pebble', 'Six runners, and one of them had the Everdrop under the coat. So we had to catch them all.'],
        ],
        after: ['pebble', 'It was in the last coat. It is always in the last coat.'],
      }),
      stop('b10', 'Mirage', 'hall', { kind: 'clear' }, {
        waves: ['mirage^8'], crowd: 6,
        stages: [{ at: 0.75, call: 'cloudling*2' }, { at: 0.5, call: 'frosty', event: { kind: 'wind', lasts: 10 } }, { at: 0.25, call: 'cloudling*2' }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 110 }],
        scene: [
          ['mirage', 'My people are thirsty. Yours have puddles to play in. Tell me again who the thief is.'],
          ['pebble', 'And then there were four of her.'],
          ['granny', 'Watch the floor! Only the real one has wet feet!'],
        ],
        after: ['pebble', 'She knelt. She held it out. And between her hand and ours, the Everdrop… cracked.'],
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
          ['pebble', 'The hum stopped. Hers, ours, everybody’s. Then something breathed in.'],
          ['pebble', 'The cloud broke at the edges, and we fell with it, slowly, like a very bad elevator.'],
          ['pebble', 'And out of the crack came the Husks. If you miss them, they drink it, and they grow. So do not miss.'],
        ],
        after: ['dot', 'I do not like this part.'],
      }),
      stop('c2', 'Puddleton, Grey', 'grey', { kind: 'clear' }, {
        waves: ['husk popper*2', 'husk popper*3', 'husk*2 mender', 'maw^9'], crowd: 2,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 160 }],
        scene: [
          ['pebble', 'Main Street. You know it. But somebody had drunk the colors.'],
          ['granny', 'It is called the Thirst. It is what is left where water used to be. My grandmother only whispered it.'],
          ['dot', 'You can say it. We are here.'],
        ],
        after: ['pebble', 'We splashed one red door red again. Just one. It helped more than you would think.'],
      }),
      stop('c3', 'Whispers', 'hollow', { kind: 'valves', n: 5, secs: 3, thing: 'lamp' }, {
        waves: ['sneak husk', 'sneak husk', 'sneak*2 husk'], crowd: 2,
        events: [{ kind: 'dark', wave: 1, after: 1, lasts: 600 }],
        says: [['pebble', 'One lamp. I can see my feet!'], ['pebble', 'Two. I can see YOUR feet!'], ['pebble', 'Three! …I liked it better when I could not see that.'], ['pebble', 'Four. It has stopped whispering.'], ['pebble', 'Five! Ha! Look at it! It is just a room!']],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 100 }],
        scene: [
          ['pebble', 'Under the town there is another town, and it has no light. Five old lamps. We had to light them.'],
          ['pebble', 'It whispered. It said: “Are you not thirsty?” And I WAS.'],
        ],
        after: ['pebble', 'So I drank my whole bottle, and said out loud: “No. But thank you.”'],
      }),
      stop('c4', 'The Baron’s Bathtub', 'cellar', { kind: 'guard', who: 'tub', hearts: 10 }, {
        waves: ['twins*2 drip', 'twins*2 popper*2', 'husk*2 twins*2 popper'], crowd: 3, pals: ['baron'],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 100 }],
        scene: [
          ['baron', 'If you tell anyone about this I will deny it.'],
          ['pebble', 'In the cellar of Baron Parch, behind three locks, stood a bathtub. Full. With a duck.'],
          ['baron', 'For twenty years. Just in case. A person may change their mind.'],
        ],
        after: ['baron', 'I carried the crystal out of the great flood, once. I nearly washed away. Nobody ever said thank you. …You are standing on my mat.'],
      }),
      stop('c5', 'The Day She Said No', 'square', { kind: 'stay', secs: 55 }, {
        waves: ['cloudling*2 kite', 'kite*2 umbrella*2', 'captain cloudling kite*2 umbrella'], crowd: 4, lend: { gun: 'bowler', ammo: ['quick', 'heart'] },
        stars: [{ kind: 'safe', n: 4 }, { kind: 'kos', n: 8 }],
        scene: [
          ['granny', 'I will tell this one. In this one you are me, and I am young, and I am very sure of myself.'],
          ['mirage', 'Puddle King! We ask only for what fell from us. Our children have no rain.'],
          ['granny', 'I had my crown, my best bowler, and a whole town looking at me. And I said: come and take it.'],
        ],
        after: ['granny', 'I won. I have won that day every night for forty years. That is what it is like, to win the wrong thing.'],
      }),
      stop('c6', 'The Dry River', 'gate', { kind: 'fetch', n: 5, thing: 'drop' }, {
        waves: ['husk popper', 'husk popper snatcher', 'husk*2 snatcher'], crowd: 2,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 120 }],
        scene: [
          ['pebble', 'The river was a road now. And on it lay five drops, all by themselves. Real ones. With faces.'],
          ['dot', 'Was one of them ME?'],
          ['pebble', 'You were the loudest.'],
        ],
        after: ['dot', 'I was VERY brave.'],
      }),
      stop('c7', 'The Nests', 'hollow', { kind: 'smash', n: 6, what: 'nest' }, {
        waves: ['popper*2 husk', 'husk*2 lobber', 'husk*2 mender popper'], crowd: 2,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 130 }],
        scene: [
          ['pebble', 'It builds nests out of dust and missing things. My left glove was in one.'],
          ['pebble', 'From every nest come Husks. So you do not count Husks. You count nests.'],
        ],
        after: ['pebble', 'I left the glove. It did not feel like mine any more.'],
      }),
      stop('c8', 'Under the Castle', 'cellar', { kind: 'walk', who: 'twig', n: 4, hearts: 9 }, {
        waves: ['husk popper', 'husk*2 popper', 'sponge popper'], crowd: 2,
        events: [{ kind: 'dark', wave: 1, after: 8, lasts: 20 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 60 }],
        scene: [
          ['crumb', 'The way out is through there. I hold the gate open. I am good at standing.'],
          ['twig', 'I will not go without you.'],
          ['crumb', 'You go first and you go slowly. You are good at slowly. GO.'],
        ],
        after: ['crumb', 'Told you. Standing. It is an art.'],
      }),
      stop('c9', 'Granny Stays', 'gate', { kind: 'hold', secs: 32 }, {
        waves: ['husk*2 sponge', 'sponge captain popper*2', 'husk*2 sponge popper'], crowd: 2, pals: ['granny'],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 80 }],
        scene: [
          ['granny', 'Somebody has to hold this gate until the town is out. I built it. It listens to me.'],
          ['pebble', 'We stood in the ring together, all of us, and hummed as loud as we could.'],
        ],
        after: ['pebble', 'Then the gate fell shut, and she was on the other side. Her crown came rolling out from under it. It was dry.'],
      }),
      stop('c10', 'The Dry King', 'hollow', { kind: 'clear' }, {
        waves: ['king^9'], crowd: 4,
        stages: [{ at: 0.66, call: 'husk' }, { at: 0.33, call: 'husk popper', event: { kind: 'dark', lasts: 14 } }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 100 }],
        scene: [
          ['pebble', 'It had learned from us. It had put on a crown. And under the crown was OUR face, in grey.'],
          ['thirst', 'You hum. Why do you hum? There is no crystal here.'],
          ['pebble', 'And our hero looked down, and it was true. It came from inside.'],
        ],
        after: ['pebble', 'The night the Everdrop was stolen, one last drop had fallen on it. YOU. A piece of it never left the town at all.'],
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
          ['pebble', 'We sat in the dust, and nobody said anything. That is the end, I thought.'],
          ['pebble', 'And then somebody hummed. Badly. A little too high. And went from door to door.'],
        ],
        after: ['dot', 'I hummed too! From inside the bucket!'],
      }),
      stop('d2', 'The Dust Storm', 'corn', { kind: 'stay', secs: 55 }, {
        waves: ['sneak*2 mole', 'mole popper*2', 'sneak*2 mole husk'], crowd: 3,
        events: [{ kind: 'wind', wave: 1, after: 8, lasts: 14 }, { kind: 'rain', wave: 2, after: 6, lasts: 14 }, { kind: 'wind', wave: 3, after: 8, lasts: 16, way: 4 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'kos', n: 6 }],
        scene: [
          ['pebble', 'It blew. Not air. It blew NOTHING, and the nothing carried us sideways.'],
          ['granny', 'Do not stand against the wind, child. Lean on it.'],
          ['dot', 'But Granny was behind the gate!'],
          ['pebble', 'She said it before. I only remembered it then. That is how it works with grannies.'],
        ],
        after: ['pebble', 'When it was over, the corn stood up again. Every stalk. So we did too.'],
      }),
      stop('d3', 'The Baron Walks on Water', 'ice', { kind: 'walk', who: 'baron', n: 4 }, {
        waves: ['popper drip', 'husk popper', 'frosty husk popper'], crowd: 2,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 60 }],
        scene: [
          ['baron', 'That is a lake. That is a lake with a LID. I do not walk on lids.'],
          ['pebble', 'We need everyone, Baron. Even the beige ones.'],
          ['baron', 'Stay beside me. Not in front. BESIDE. And do not let anything drip.'],
        ],
        after: ['baron', 'Something dripped. I have decided that I will live.'],
      }),
      stop('d4', 'A Gift for Nimbus', 'cloud', { kind: 'fetch', n: 5, thing: 'bucket' }, {
        waves: ['kite*2 husk', 'husk*2 snatcher', 'kite*2 snatcher popper', 'husk*2 kite snatcher'], floor: 'cloud', pals: ['crumb'], crowd: 2,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 140 }],
        scene: [
          ['pebble', 'The Baron’s bathtub makes five buckets. We could have kept them.'],
          ['crumb', 'We carried water UP to somebody. It felt strange. Nobody chased us for it.'],
          ['twig', 'Something is chasing us.'],
          ['crumb', 'Nobody we KNOW.'],
        ],
        after: ['mirage', 'You bring it back? After everything? …Forty years. That is all I ever wanted to hear somebody ask.'],
      }),
      stop('d5', 'The Swift Ones', 'market', { kind: 'hunt', n: 8, secs: 100 }, {
        waves: ['siren', 'siren husk cloudling', 'siren*2 husk'], pals: ['twig'],
        events: [{ kind: 'wind', wave: 1, after: 12, lasts: 14 }],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 55 }],
        scene: [
          ['mirage', 'My runners are so frightened that they run from everyone. I cannot make them stop.'],
          ['pebble', 'So we had to catch eight people to tell them that nobody was after them.'],
          ['twig', 'I know how THAT feels.'],
        ],
        after: ['mirage', 'They will stand with you. We will all stand with you.'],
      }),
      stop('d6', 'The Mother Nest', 'works', { kind: 'smash', n: 6, what: 'nest' }, {
        waves: ['siren husk lobber', 'sponge*2 bucketeer lobber', 'siren husk*2 bucketeer captain'], pals: ['pebble'], crowd: 4,
        events: [{ kind: 'dark', wave: 1, after: 12, lasts: 16 }, { kind: 'rain', wave: 2, after: 8, lasts: 10 }],
        stars: [{ kind: 'safe', n: 4 }, { kind: 'fast', n: 130 }],
        scene: [
          ['pebble', 'It had moved into our old pumps. Of course it had. We had built it the perfect straw.'],
          ['baron', 'I built that straw. I would like to be the one who apologizes to it. With a mortar.'],
        ],
        after: ['baron', 'Neat. Dry. And, for once, exactly the right things broken.'],
      }),
      stop('d7', 'The Parade of the Soaked', 'hall', { kind: 'clear' }, {
        waves: ['twig^5 crumb^6', 'boss^9', 'mirage^8', 'boss^7 twig^5'], crowd: 5, pals: ['crumb'],
        stars: [{ kind: 'safe', n: 4 }, { kind: 'fast', n: 170 }],
        scene: [
          ['pebble', 'It had drunk so many colors that it could paint with them. It painted everyone we ever fought.'],
          ['twig', 'That one is ME. I do not look like that. Do I look like that?'],
          ['crumb', 'Hit yours. I hit mine. This will be good for us.'],
        ],
        after: ['crumb', 'I feel much better about myself.'],
      }),
      stop('d8', 'Hold the Fountain', 'square', { kind: 'guard', who: 'fountain', hearts: 20 }, {
        waves: ['husk*2 mole popper', 'captain sponge popper*3', 'tank kite*2 popper', 'captain twins*2 siren popper*2'], crowd: 4, pals: ['mirage'],
        stars: [{ kind: 'safe', n: 4 }, { kind: 'fast', n: 150 }],
        scene: [
          ['pebble', 'The fountain was dry. But it was OUR fountain, and it was the only place it could still come from.'],
          ['mirage', 'I have wanted to see it all my life. I had pictured it bigger.'],
          ['pebble', 'So had we, when we were small. Then it WAS bigger.'],
        ],
        after: ['pebble', 'It held. One drop hung on the spout. It hummed, very quietly. The same note as you.'],
      }),
      stop('d9', 'The Crack', 'hollow', { kind: 'stay', secs: 60 }, {
        waves: ['husk*2 kite', 'mole*2 popper*2', 'siren husk*2 sneak*2'], crowd: 5,
        events: [{ kind: 'drink', wave: 1, after: 16, rings: 4 }, { kind: 'help', wave: 2, after: 3, who: ['granny'] }],
        stars: [{ kind: 'safe', n: 4 }, { kind: 'kos', n: 8 }],
        scene: [
          ['pebble', 'We climbed down into the crack, to call it out. It drank the edges of the world behind us.'],
          ['thirst', 'Come closer. I was a river once.'],
          ['pebble', 'And then, in the dark, somebody bowled.'],
        ],
        after: ['granny', 'Who has moved my crown?'],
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
          ['thirst', 'I have no hearts for you to take. Throw. I will drink it.'],
          ['granny', 'Then let it drink, child! Until it cannot move!'],
          ['pebble', 'And they all stood at the edge of the square. Everybody. The gang, the clouds, the town. And our hero in the middle, humming.'],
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
          ['pebble', 'Three days of rain have to go somewhere. They go to the sea. So we went to look.'],
          ['pip', 'Halt! I am Pip. I keep the light. I have kept it for nine nights, and I am not tired at… all.'],
          ['pebble', 'Pip was asleep, standing up. So we lit the lamps, and Pip held the ladder.'],
        ],
        after: ['pip', 'No waves. Nine nights, and not one wave. I thought I had only stopped hearing them.'],
      }),
      stop('e2', 'The Toy Attic', 'attic', { kind: 'fetch', n: 4, thing: 'gear' }, {
        waves: ['twins*2', 'drip snatcher', 'sponge snatcher'], crowd: 2,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 130 }],
        scene: [
          ['plug', 'Do not touch anything! Professor Plug, inventor. That train is late, and it has never been late.'],
          ['pebble', 'The attic was full of toys, and all of them were wound up. And somebody was stealing the gears.'],
          ['plug', 'Four gears! Without them I cannot show you what I did. And I would rather not show you what I did.'],
        ],
        after: ['plug', 'I built a clock. A very large one. I only wanted the rain to come on time.'],
      }),
      stop('e3', 'Through the Marsh', 'marsh', { kind: 'walk', who: 'plug', n: 4 }, {
        waves: ['drip kite', 'mole drip', 'mole kite'], crowd: 2,
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 65 }],
        scene: [
          ['plug', 'The clock stands behind the marsh. The leaves will carry us. Briefly. I have calculated how briefly.'],
          ['dot', 'Did the Professor fall in?'],
          ['pebble', 'A leaf sinks when you stand still on it. So we had to teach a professor to hurry.'],
        ],
        after: ['plug', 'I was wrong by half a second. My left shoe would like that written down.'],
      }),
      stop('e4', 'The Standing Sea', 'harbor', { kind: 'smash', n: 5, what: 'pump' }, {
        waves: ['bucketeer drip*2', 'bucketeer siren popper', 'siren mole*2 bucketeer'],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 120 }],
        scene: [
          ['pebble', 'And there lay the sea. Flat as a plate. You could have put a spoon on it.'],
          ['plug', 'My pumps hold the tide until the clock says it may move. The clock never says it.'],
          ['pip', 'Then we break the pumps. I brought a spoon.'],
        ],
        after: ['pip', 'It moved! Only a little one. It came up to my boots and said sorry.'],
      }),
      stop('e5', 'Inside the Clock', 'clockwork', { kind: 'clear' }, {
        waves: ['twins*2 drip*2', 'captain twins*2 bucketeer', 'clockmaker^13'], crowd: 4,
        stars: [{ kind: 'safe', n: 4 }, { kind: 'fast', n: 170 }],
        scene: [
          ['pebble', 'Inside it ticked so loudly that you forgot what you wanted to say.'],
          ['plug', 'It was only meant to count the rain. Then it found out that nobody is ever on time.'],
          ['pebble', 'And it had made up its mind to do something about that.'],
        ],
        after: ['plug', 'It stopped at quarter past. That is the first mistake it ever made, and I am proud of it.'],
      }),
      stop('e6', 'The Sky Station', 'station', { kind: 'guard', who: 'pip', hearts: 7 }, {
        waves: ['kite*3', 'captain kite*2 cloudling*2', 'tank kite*2 siren mole'], crowd: 4, pals: ['plug'],
        stars: [{ kind: 'safe', n: 3 }, { kind: 'fast', n: 100 }],
        scene: [
          ['pip', 'From up here my light reaches the whole sea. I only have to hold it still. In this wind. Easy.'],
          ['mirage', 'My clouds will turn the wind as gently as they can. They are not very good at gently.'],
          ['pebble', 'Because down in the water, where the clock had stood, something had opened an eye.'],
        ],
        after: ['pip', 'I saw it! It is as long as the coast! It IS the coast!'],
      }),
      stop('e7', 'The Tenth Night', 'lighthouse', { kind: 'stay', secs: 65 }, {
        waves: ['siren sneak*2', 'siren husk*2 mole', 'sponge siren sneak*2 husk'], crowd: 4, pals: ['pip'],
        stars: [{ kind: 'safe', n: 4 }, { kind: 'kos', n: 9 }],
        scene: [
          ['pebble', 'It had slept since the very first rain. The ticking was its lullaby. And we had stopped the ticking.'],
          ['dot', 'Oops.'],
          ['granny', 'Keep the light on until morning, child. Big things are afraid of the dark, too.'],
        ],
        after: ['pip', 'Morning. I kept it. TEN nights. Can somebody else hold the ladder now?'],
      }),
      stop('e8', 'The Leviathan', 'shore', { kind: 'clear' }, {
        waves: ['siren kite*2', 'captain sponge popper', 'leviathan^12'], crowd: 4, hard: 8,
        events: [{ kind: 'help', wave: 2, after: 3, who: ['pip', 'plug'] }],
        stars: [{ kind: 'safe', n: 4 }, { kind: 'fast', n: 190 }],
        scene: [
          ['pebble', 'And then the horizon stood up.'],
          ['plug', 'It does not want to hurt us! It wants to turn over! We only live on the side it turns to!'],
          ['pebble', 'So we had to make it tired again. And there is one good way to make a sea monster sleepy.'],
        ],
        after: ['pebble', 'It yawned. The tide went out with that yawn and came back with the next one, and so it does to this day. Pip sleeps at night now, and the lighthouse has a clock that is always a little late. And you, Dot, should be asleep as well.'],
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
