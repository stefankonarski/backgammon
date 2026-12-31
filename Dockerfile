FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src src
COPY test test
RUN npm run build
COPY public public
RUN cp node_modules/three/build/three.core.js node_modules/three/build/three.module.js public/
RUN cp node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js public/ && cp node_modules/three/LICENSE public/three-license.txt
RUN cp node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2 public/dm.woff2
RUN cp node_modules/@fontsource-variable/dm-sans/LICENSE public/dm-license.txt

FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
RUN apt-get update && apt-get install -y --no-install-recommends gnubg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/public public
COPY --from=build /app/dist dist
COPY package.json ./
USER node
RUN mkdir -p "$HOME/.gnubg"
RUN node --test dist/test/*.js
EXPOSE 8080
CMD ["node", "dist/src/server.js"]
