FROM node:22.23.5-alpine AS runtime-builder
WORKDIR /runtime
RUN apk add --no-cache git
COPY package.json tsconfig.json ./
RUN npm install --ignore-scripts
COPY src ./src
RUN mkdir -p build && npm run build

FROM registry.heroiclabs.com/heroiclabs/nakama:3.43.0
COPY --from=runtime-builder /runtime/build/index.js /nakama/data/modules/index.js
