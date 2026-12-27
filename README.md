# Portfolio Demo Lab

Next.js 16 app for portfolio landing plus route-based demo apps.

## Routes

- `/` portfolio landing page
- `/night-sky` interactive night sky explorer
- `/mini-games` a small demo of Puddle Kings, a water-bomb game. The full game is a phone app, planned for 2027
- `/finance` placeholder for future live portfolio viewer
- `/budget` placeholder for future budget manager

## Architecture

App use modular monolith shape now:

- `src/app` keeps route entry points
- `src/features/<feature>` owns page components and page data loaders
- `src/server` keeps shared infra like DB access and service registry
- `src/lib` keeps shared types, content, and pure helpers

This keeps one frontend app, one deployment, one auth/session surface, while leaving clean seams for future service splits.

## Microservice-ready seam

Finance and budget placeholders already read optional service URLs from env:

- `FINANCE_SERVICE_URL`
- `BUDGET_SERVICE_URL`

Best practice path:

1. Browser talks to Next.js route handlers or server actions.
2. Next.js acts as BFF/gateway for auth, caching, normalization, and secret handling.
3. Feature services move out only when needed for scale, background jobs, vendor complexity, or team ownership.

## Development

Run local dev server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Mini games

- `public/games` holds the game page and `public/games/shared` the game rules.
- Puddle Kings is `arcade.html`. The phone app ([insane-arcade-mobile](https://github.com/ksongProjects/insane-arcade-mobile)) shows this same page. The page knows the app by its user agent (`PuddleKings/`) and gives everyone else a demo: one map, the first weapon and three easy bots. `stores.js` decides that, and holds the addresses in the App Store and Google Play; while they are empty the buttons say "Coming in 2027". On phones it is played in landscape. Solo is one against one against one against one, won by the last one standing. In Crown Hill, also for up to four, the first to hold the middle for long enough wins. Team games are Core Siege, three against three: each side has a water tower to defend. Players build walls, roofs and turrets with bricks from broken boxes. Its rules and maps are in `shared/arcade.js`. Maps with `siege: true` are for team games only, and those with `crown: true` for Crown Hill. The weapons, ammo, prices, levels and rewards are in `shared/arcade-gear.js`. `arcade-draw.js` paints everything without image files, and `arcade-flow.js` keeps the other players moving evenly on an uneven connection. The room with its lobby and chat is `mini-games-server/arcade-room.js`. Chat is kept in memory only and goes away with the room. Gold, experience and gear are kept by `mini-games-server/arcade-profiles.js`, under the fingerprint of a random key in the player's browser: whoever clears the browser's storage starts anew. `arcade-shop.js` shows them and the shop; the server decides every purchase and reward. The settings page (name, keys, sound, picture) is `arcade-settings.js`, with everything it keeps in the browser in `arcade-options.js`. The music in `music/` is CC0; `music/CREDITS.md` lists where each track comes from. The font is Sometype Mono (SIL Open Font License, in `fonts/`).
- The story is in `shared/arcade-story.js`: who takes part, what they say, and the rules, goals and stars of each level. A new level is one more entry there. `arcade-chapters.js` shows it, and the server decides who won and keeps the stars with the gold.
- The server also keeps the tower records of the standalone game Gladiator (repo `the_gladiator`), in `mini-games-server/towers.js`. The game sends `POST /gladiator` with JSON: `player`, a random key of 16 to 64 letters or digits that the game makes once and keeps; `tower`, such as `iron`; and, to save a climb, `climb` with `id` (a UUID, new for each climb), `name`, `floor`, `ticks` (60ths of a second so far), `weapon` and `version`. Send the climb again after every floor, with the same `id`. The answer is `{ "top": [{ "place", "name", "floor", "ticks", "weapon", "mine" }] }`: the ten best and your own place. 400 means the message makes no sense, 429 too many at once, and 503 that the database is away, so try again later. The server cannot check that a record is honest.
- `mini-games-server` runs the matches. It keeps them in memory, so run exactly one copy. It cannot run on Vercel, which closes long connections and may put two friends on different machines.
- The live server runs on Railway, project `mini-games`. Deploy a new version from the repo root with `railway up --service mini-games-server`. This ends matches in progress.
- The site uses that server by default, but it only accepts the live site. For local work, run your own and set `MINI_GAMES_SERVICE_URL=http://localhost:4600`.

```bash
cd mini-games-server
npm install
npm start      # port 4600
npm test
```

Server settings: `PORT`, `HOST` (`0.0.0.0` when hosted), `ALLOWED_ORIGINS`, the comma-separated site addresses that may connect, and `DATABASE_URL`, the Postgres database that keeps the tower records of Gladiator and the gold, gear and stars of Puddle Kings players. The server makes its own tables there. Live, that is the Postgres service in the same Railway project. Without `DATABASE_URL` both are kept in memory and start empty after every restart. Its `Dockerfile` builds from the repo root:

```bash
docker build -f mini-games-server/Dockerfile .
```

## Data setup

Night sky route can use Supabase-backed catalog data.

```bash
npm run db:push
npm run sky:sync
```

Set `DATABASE_URL`, `POSTGRES_URL`, or `SUPABASE_DB_URL` first.
