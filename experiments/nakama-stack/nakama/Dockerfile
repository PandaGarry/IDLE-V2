FROM node:22.23.5-alpine AS runtime-builder
WORKDIR /runtime/nakama
RUN apk add --no-cache git
COPY nakama/package.json nakama/tsconfig.json ./
RUN npm install --ignore-scripts
ENV NODE_PATH=/runtime/nakama/node_modules
COPY nakama/src ./src
COPY scripts ../scripts
COPY shared ../shared
COPY tests ../tests
COPY contracts ../contracts
COPY content ../content
RUN mkdir -p build && npm run test:content && npm run build:content && npm run build

FROM heroiclabs/nakama:3.43.0
COPY --from=runtime-builder /runtime/nakama/build/index.js /nakama/data/modules/index.js
