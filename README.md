# Portfolio Demo Lab

Next.js 16 app for portfolio landing plus route-based demo apps.

## Routes

- `/` portfolio landing page
- `/night-sky` interactive night sky explorer
- `/mini-games` browser games: Gladiator, a first-person roguelike climb with a global leaderboard, and three games against friends or bots: Kart Race for up to 8 players, Insane Arcade for up to 6, and the 1v1 duel Recoil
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
- Gladiator is `gladiator.html`, with its rules in `shared/gladiator` and everything you see and hear in `gladiator/`. A climb runs in the browser, so no blow waits for the network. The browser sends every input to the server, which plays the same climb again (`mini-games-server/climbs.js`) and puts only the floors it saw cleared on the leaderboard. Every fight is one against one, and the view locks on to the opponent (Q switches that off). Before bosses, special games and some hard fights, a gambler takes bets on how you will win (`BETS` and `EVENTS` in `data.js`). If you change the rules, raise `VERSION` in `shared/gladiator/data.js` and deploy the server and the site together: they have to agree exactly.
- Gladiator draws its own stand-in models. [public/games/gladiator/ASSETS.md](public/games/gladiator/ASSETS.md) is the brief for real ones. `npm run games:assets` checks them, and `/games/gladiator-viewer.html` shows them.
- Gladiator's settings and key binds are in `gladiator/settings.js` and stay in the player's browser. Its music is by Kevin MacLeod under CC BY 4.0, which asks for his name on the settings page: see [music/CREDITS.md](public/games/gladiator/music/CREDITS.md) before you change a piece.
- The kart race is `kart.html`. Its rules in `shared/kart.js` run on the server and in every browser, which predicts the present from the last server update. `vendor/three.js` holds the used parts of Three.js; rebuild it with `npm run games:three`.
- Insane Arcade is `arcade.html`. Solo is one against one against one against one, won by the last one standing. In Crown Hill, also for up to four, the first to hold the middle for long enough wins. Team games are Core Siege, three against three: each side has a water tower to defend. Players build walls, roofs and turrets with bricks from broken boxes. Its rules and maps are in `shared/arcade.js`. Maps with `siege: true` are for team games only, and those with `crown: true` for Crown Hill. The weapons, ammo, prices, levels and rewards are in `shared/arcade-gear.js`. `arcade-draw.js` paints everything without image files, and `arcade-flow.js` keeps the other players moving evenly on an uneven connection. The room with its lobby and chat is `mini-games-server/arcade-room.js`. Chat is kept in memory only and goes away with the room. Gold, experience and gear are kept by `mini-games-server/arcade-profiles.js`, under the fingerprint of a random key in the player's browser: whoever clears the browser's storage starts anew. `arcade-shop.js` shows them and the shop; the server decides every purchase and reward. The settings page (name, keys, sound, picture) is `arcade-settings.js`, with everything it keeps in the browser in `arcade-options.js`. The music in `music/` is CC0; `music/CREDITS.md` lists where each track comes from. The font is Sometype Mono (SIL Open Font License, in `fonts/`).
- `mini-games-server` runs the matches. It keeps them in memory, so run exactly one copy. It cannot run on Vercel, which closes long connections and may put two friends on different machines.
- The live server runs on Railway, project `mini-games`. Deploy a new version from the repo root with `railway up --service mini-games-server`. This ends matches in progress.
- The site uses that server by default, but it only accepts the live site. For local work, run your own and set `MINI_GAMES_SERVICE_URL=http://localhost:4600`.

```bash
cd mini-games-server
npm install
npm start      # port 4600
npm test
```

Server settings: `PORT`, `HOST` (`0.0.0.0` when hosted), `ALLOWED_ORIGINS`, the comma-separated site addresses that may connect, and `DATABASE_URL`, the Postgres database that keeps the Gladiator leaderboard and the gold and gear of Insane Arcade players. The server makes its own tables there. Live, that is the Postgres service in the same Railway project. Without `DATABASE_URL` both are kept in memory and start empty after every restart. Its `Dockerfile` builds from the repo root:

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
