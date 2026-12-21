FROM node:24.22.3-alpine
WORKDIR /app/cms
COPY cms/package.json ./
RUN npm install --no-audit --no-fund
ENV NODE_PATH=/app/cms/node_modules
COPY cms/ ./
COPY contracts ../contracts
COPY content ../content
COPY shared ../shared
COPY scripts ../scripts
ENV NODE_ENV=development
RUN npm run generate:importmap && npm run generate:types
EXPOSE 3000
CMD ["npm", "run", "dev"]
