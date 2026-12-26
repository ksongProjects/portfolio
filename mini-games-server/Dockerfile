# Build from the repo root: the server shares the game rules with the page.
FROM node:24-slim
WORKDIR /app
COPY mini-games-server/package.json mini-games-server/package-lock.json mini-games-server/
RUN npm ci --omit=dev --prefix mini-games-server
COPY public/games/package.json public/games/
COPY public/games/shared public/games/shared
COPY mini-games-server/server.js mini-games-server/arcade-room.js mini-games-server/kart-room.js mini-games-server/
ENV HOST=0.0.0.0
USER node
CMD ["node", "mini-games-server/server.js"]
