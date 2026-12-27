# Build from the repo root.
FROM node:24-slim
WORKDIR /app
COPY mini-games-server/package.json mini-games-server/package-lock.json mini-games-server/
RUN npm ci --omit=dev --prefix mini-games-server
COPY mini-games-server/*.js mini-games-server/
COPY mini-games-server/rules mini-games-server/rules
ENV HOST=0.0.0.0
USER node
CMD ["node", "mini-games-server/server.js"]
