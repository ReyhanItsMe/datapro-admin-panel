FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/security/package.json packages/security/package.json
COPY packages/adapters/mysql/package.json packages/adapters/mysql/package.json
COPY packages/adapters/postgresql/package.json packages/adapters/postgresql/package.json
COPY packages/adapters/sqlite/package.json packages/adapters/sqlite/package.json
COPY packages/adapters/mongodb/package.json packages/adapters/mongodb/package.json
COPY packages/adapters/redis/package.json packages/adapters/redis/package.json

RUN npm ci

COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app /app
EXPOSE 8080

CMD ["npm", "run", "start", "--workspace=@datapro/server"]
