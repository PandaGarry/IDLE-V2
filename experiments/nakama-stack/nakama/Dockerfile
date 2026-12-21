FROM node:22.23.5-alpine AS runtime-builder
WORKDIR /runtime
RUN apk add --no-cache git
COPY package.json tsconfig.json ./
RUN npm install --ignore-scripts
COPY src ./src
RUN mkdir -p build && npm run build

FROM heroiclabs/nakama:3.43.0@sha256:359bb0cde46bb925f49abd3ba6cfd1f58b2e2ef0a38f4218105417867050d09
COPY --from=runtime-builder /runtime/build/index.js /nakama/data/modules/index.js
