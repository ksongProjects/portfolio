# Portfolio Demo Lab

Next.js 16 app for portfolio landing plus route-based demo apps.

## Routes

- `/` portfolio landing page
- `/night-sky` interactive night sky explorer
- `/mini-games` real-time browser games against friends or bots: 1v1 duels, an 8-player kart race and the 8-player bubble game Insane Arcade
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
- The kart race is `kart.html`. Its rules in `shared/kart.js` run on the server and in every browser, which predicts the present from the last server update. `vendor/three.js` holds the used parts of Three.js; rebuild it with `npm run games:three`.
- Insane Arcade is `arcade.html`. Its rules, items and maps are in `shared/arcade.js`, and `arcade-draw.js` paints everything without image files. The room with its lobby and chat is `mini-games-server/arcade-room.js`. Chat is kept in memory only and goes away with the room.
- `mini-games-server` runs the matches. It keeps them in memory, so run exactly one copy. It cannot run on Vercel, which closes long connections and may put two friends on different machines.
- The live server runs on Railway, project `mini-games`. Deploy a new version from the repo root with `railway up --service mini-games-server`. This ends matches in progress.
- The site uses that server by default, but it only accepts the live site. For local work, run your own and set `MINI_GAMES_SERVICE_URL=http://localhost:4600`.

```bash
cd mini-games-server
npm install
npm start      # port 4600
npm test
```

Server settings: `PORT`, `HOST` (`0.0.0.0` when hosted) and `ALLOWED_ORIGINS`, the comma-separated site addresses that may connect. Its `Dockerfile` builds from the repo root:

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
