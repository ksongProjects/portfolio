# Portfolio Demo Lab

Next.js 16 app for portfolio landing plus route-based demo apps.

## Routes

- `/` portfolio landing page
- `/night-sky` interactive night sky explorer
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

## Look and released projects

- There are two themes. Black is the default and has the greys of the ksongProjects logo, with no colours of any one game. Blue is chosen with the switch in the navigation and kept in the visitor's browser (`src/lib/theme.ts`).
- The colours of both are variables at the top of `src/app/globals.css`, and for the sky of Night Sky in `src/lib/sky/palette.ts`. Stars and the moon look the same in both.
- The logo is `public/brand/ksongprojects.svg`, the mark alone `ksongprojects-mark.svg`. Its light letters need a dark background. The tab icons in `src/app` (`icon.svg`, `favicon.ico`, `apple-icon.png`) show the mark.
- `releasedProjects` in `src/lib/portfolio-content.ts` is the list of released projects with their links. `isComingSoon` marks one that only has a demo so far. Their repositories, named in `repos`, are left out of the list that comes from GitHub.
- In the list from GitHub, the link to a project's website only shows when that website answers with 200. This is checked again every hour, and with the refresh button.

## Puddle Kings

The game has a website of its own, [puddlekings.ksongprojects.com](https://puddlekings.ksongprojects.com), in the repo [puddlekings-web](https://github.com/ksongProjects/puddlekings-web). Its game server is in the private repo `puddlekings-server`. Both run on Railway, not here. Installed versions of the phone app still ask this site, so some things stay:

- Old addresses lead to the new site, see `next.config.ts`: `/mini-games`, `/games/arcade.html`, `/play/CODE` and everything below `/puddle-kings`. The redirects are temporary ones, because browsers remember permanent ones for good.
- `/api/mini-games` tells the app where the game server is. `MINI_GAMES_SERVICE_URL` is only for another server.
- `/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association` let phones open invitations in the app at once. Phones do not follow redirects there, so this site has to answer itself. The values are in `src/lib/puddle-kings-app.ts`, and the same ones are in `puddlekings-web`: change both together.

## Data setup

Night sky route can use Supabase-backed catalog data.

```bash
npm run db:push
npm run sky:sync
```

Set `DATABASE_URL`, `POSTGRES_URL`, or `SUPABASE_DB_URL` first.
