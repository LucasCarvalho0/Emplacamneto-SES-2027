FROM node:20-bookworm-slim AS build
WORKDIR /app
ENV DATABASE_URL_POOLED=postgresql://build:build@localhost:5432/build?schema=public \
    DATABASE_URL_DIRECT=postgresql://build:build@localhost:5432/build?schema=public
RUN apt-get update && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json* ./
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm install --ignore-scripts
COPY . .
RUN npm run build:shared && npx prisma generate && npm run build -w @sese/web

FROM node:20-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/package.json ./package.json
ENV PORT=3000 HOSTNAME=0.0.0.0
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && node --import tsx prisma/seed.ts && node apps/web/server.js"]
