// The weekly challenge: a route of five stages that is the same for everybody, and new every Monday.
// The app shows this part. Which stages there are is in arcade-weekly-run.js, on the server only, so a new week needs no new app.

/** What one stage is worth at most: for the goal, for being fast, and for staying dry. Only your best run of a stage counts. */
export const WORTH = { goal: 500, fast: 300, dry: 200 };
export const STAGE_MOST = WORTH.goal + WORTH.fast + WORTH.dry;

/** Challenge points of all weeks together make your rank. Nobody ever loses one. */
export const RANKS = [
  { id: 'droplet', name: 'Droplet', from: 0 },
  { id: 'puddle', name: 'Puddle', from: 1000 },
  { id: 'brook', name: 'Brook', from: 4000 },
  { id: 'river', name: 'River', from: 10000 },
  { id: 'lake', name: 'Lake', from: 25000 },
  { id: 'sea', name: 'Sea', from: 50000 },
  { id: 'ocean', name: 'Ocean', from: 100000 },
  { id: 'king', name: 'Puddle King', from: 175000 },
];
export const rankOf = (points) => RANKS.findLast((r) => points >= r.from) ?? RANKS[0];
/** The rank after this one, or undefined at the top. */
export const rankAfter = (points) => RANKS.find((r) => r.from > points);
