FROM node:24.22.3-alpine
WORKDIR /app/cms
COPY cms/package.json ./
RUN npm install --no-audit --no-fund \
    && ln -s /app/cms/node_modules /app/node_modules
ENV NODE_PATH=/app/cms/node_modules
COPY cms/ ./
COPY contracts ../contracts
COPY content ../content
COPY shared ../shared
COPY scripts ../scripts
ENV NODE_ENV=development
ARG PAYLOAD_BUILD_SECRET=build-only-placeholder-secret-not-for-runtime
ARG PAYLOAD_BUILD_DATABASE_URL=postgresql://cms:cms@127.0.0.1:5432/payload
RUN PAYLOAD_SECRET="$PAYLOAD_BUILD_SECRET" DATABASE_URL="$PAYLOAD_BUILD_DATABASE_URL" npm run generate:importmap && PAYLOAD_SECRET="$PAYLOAD_BUILD_SECRET" DATABASE_URL="$PAYLOAD_BUILD_DATABASE_URL" npm run generate:types
EXPOSE 3000
CMD ["npm", "run", "dev"]
