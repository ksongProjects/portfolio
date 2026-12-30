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

## Look and released projects

- There are two themes. Black is the default and has the greys of the ksongProjects logo, with no colours of any one game. Blue is chosen with the switch in the navigation and kept in the visitor's browser (`src/lib/theme.ts`).
- The colours of both are variables at the top of `src/app/globals.css`, and for the sky of Night Sky in `src/lib/sky/palette.ts`. Stars, the moon and the Mini Games demo look the same in both.
- The logo is `public/brand/ksongprojects.svg`, the mark alone `ksongprojects-mark.svg`. Its light letters need a dark background. The tab icons in `src/app` (`icon.svg`, `favicon.ico`, `apple-icon.png`) show the mark.
- `releasedProjects` in `src/lib/portfolio-content.ts` is the list of released projects with their links. `isComingSoon` marks one that only has a demo so far. Their repositories, named in `repos`, are left out of the list that comes from GitHub.
- In the list from GitHub, the link to a project's website only shows when that website answers with 200. This is checked again every hour, and with the refresh button.

## Mini games

- Puddle Kings is a phone game. The full game is a React Native app in its own private repo, `insane-arcade-mobile`. The website only has a demo: one map, the first weapon and three easy bots. `public/games` holds nothing of the full game except three pictures of it, `app-*.jpg`, because everything there can be read by anyone who opens the page.
- The demo is `public/games/arcade.html` with `arcade.js`. `demo-rules.js` has just the rules it needs, `arcade-draw.js` paints it without image files, with the 3D models of `arcade-model.js`, and `arcade-flow.js` keeps the other players moving evenly on an uneven connection. The controls are those of the app: a tap or the Space key shoots at the rival you face, a drag towards a rival does too, and the mouse aims freely. `demo-aim.js` does that aiming, a short copy of `src/game/aim.js` in the app for the one weapon of the demo. The test `demo-rules.test.js` compares the rules with those of the server, so change both together, and tries the aiming. The music in `music/` is CC0, see `music/CREDITS.md`. The font is Sometype Mono (SIL Open Font License, in `fonts/`).
- `app-links.js` holds the store addresses and how to find the app. While the store addresses are empty, the buttons say "Coming in 2027".
- Invitations are links like `/play/K7MPQ`. The page opens the app in that room, or leads to the store. `games/invite.png` is the picture that Messenger and others show below the link. Phones open the app without that page once `app-links.js` has the fingerprint of the Android signing key and the Apple team id: `/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association` are made from them.
- `/puddle-kings/terms` and `/puddle-kings/privacy` are the terms and the privacy policy, in `src/app/puddle-kings`. The app and the demo link to them, and the stores ask for them; `/puddle-kings/delete-account` is the page about deleting an account that Google Play wants, with a form that reaches us through `/arcade/support` of the game server. They say what the server really keeps, so change them, and the date in `legal-page.tsx`, together with it.
- The rules of the full game are in `mini-games-server/rules`: `arcade.js` (movement, water, pick-ups, maps), `arcade-gear.js` (weapons, ammo, prices, levels, rewards), `arcade-story.js` (who takes part, what they say, and the rules, goals and stars of each level) and `arcade-bot.js`. The app has a copy, made with `npm run rules` there. Maps with `siege: true` are for team games only, and those with `crown: true` for Crown Hill.
- A room with its lobby is `mini-games-server/arcade-room.js`. Players can show each other four emojis in a match; there is no text chat. Gold, experience, gear and stars are kept by `arcade-profiles.js`, under the fingerprint of a random key in the player's phone. The server decides every purchase and reward.
- The weekly challenge is in `rules/arcade-weekly-run.js` (its stages and what a run is worth) and `weekly.js` (what the app shows). `accounts.js` keeps the runs and who has signed in, and `sign-in.js` checks the tokens of Google and Apple. It keeps fingerprints only, no names or mail addresses from there.
- The daily rewards are in `daily.js`: the list of thirty, and a day that begins at 12am UTC-7 all year (07:00 UTC). A player has only a count and the day of the last one, so a missed day loses nothing, and after the thirtieth a new round begins. The app asks with `POST /arcade/daily`. Outfits come from there alone; they are in `rules/arcade-looks.js`.
- The server gives a website nothing but the demo. The app says who it is with the origin `puddlekings://app`. A program can claim that too, so this keeps browsers out, not attackers.
- The server also keeps the tower records of the standalone game Gladiator (repo `the_gladiator`), in `mini-games-server/towers.js`. The game sends `POST /gladiator` with JSON: `player`, a random key of 16 to 64 letters or digits that the game makes once and keeps; `tower`, such as `iron`; and, to save a climb, `climb` with `id` (a UUID, new for each climb), `name`, `floor`, `ticks` (60ths of a second so far), `weapon` and `version`. Send the climb again after every floor, with the same `id`. The answer is `{ "top": [{ "place", "name", "floor", "ticks", "weapon", "mine" }] }`: the ten best and your own place. 400 means the message makes no sense, 429 too many at once, and 503 that the database is away, so try again later. The server cannot check that a record is honest.
- `mini-games-server` runs the matches. It keeps them in memory, so run exactly one copy. It cannot run on Vercel, which closes long connections and may put two friends on different machines.
- The live server runs on Railway, project `mini-games`. Deploy a new version from the repo root with `railway up --service mini-games-server`. This ends matches in progress.
- The site uses that server by default, but it only accepts the live site. For local work, run your own and set `MINI_GAMES_SERVICE_URL=http://localhost:4600`.

```bash
cd mini-games-server
npm install
npm start             # port 4600
npm test              # small tests, a few seconds
npm run test:release  # all tests, with whole games played by bots
```

Run the small tests while you work on something, or only those of one file: `npm test -- test/army.test.js`. Run all of them once for each release pull request from `dev` to `main`. A test that plays whole games or needs about a second or more has a name that begins with `long:`, which keeps it out of the small ones.

Server settings: `PORT`, `HOST` (`0.0.0.0` when hosted), `ALLOWED_ORIGINS`, the comma-separated site addresses that may connect, and `DATABASE_URL`, the Postgres database that keeps the tower records of Gladiator and the gold, gear and stars of Puddle Kings players. The server makes its own tables there. Live, that is the Postgres service in the same Railway project. People sign in to Puddle Kings on the page of Google or Apple in their browser, which sends its answer to `/arcade/sign-in/google` or `/arcade/sign-in/apple` of this server. `GOOGLE_CLIENT_IDS` holds the id of the web client there (the first one, if there are more) and `APPLE_SERVICE_ID` the one of the Services ID; no client secret is needed. `PUBLIC_URL` is the `https` address of this server; on Railway it is known without it. Without these nobody can sign in, and guests are on the lists too. `APPLE_CLIENT_IDS`, comma-separated, is only for apps up to version 1.0.13. `RESEND_API_KEY` and `SUPPORT_EMAIL` turn on "Contact support" in the app: the key of an account at [Resend](https://resend.com), which sends the mails, and the address they go to. The app never learns that address, and it does not belong in the code either. Mails come from `onboarding@resend.dev`, which only reaches the address the Resend account was opened with; for another one, add a domain there and set `SUPPORT_FROM`. `STATS_PASSWORD`, at least 16 letters, turns on `/stats` on this server: a private page with the play data of those players who have agreed to share it (any name will do, and this password). Single events are deleted after 90 days, and sums for each day stay, see `stats.js`. Results from the Hydrochamber, a room for testing builds, need a second agreement of their own, see `chamber.js`. Without `DATABASE_URL` all of this is kept in memory and start empty after every restart. Its `Dockerfile` builds from the repo root:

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
