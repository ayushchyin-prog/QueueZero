FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json ./
COPY packages/types/package.json packages/types/
COPY packages/shared/package.json packages/shared/
COPY packages/database/package.json packages/database/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm install --ignore-scripts

COPY . .
RUN npx prisma generate --schema=prisma/schema.prisma
RUN npm run build --workspace=@smart-canteen/types && \
    npm run build --workspace=@smart-canteen/shared && \
    npm run build --workspace=@smart-canteen/database && \
    npm run build --workspace=@smart-canteen/server

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/apps/server/dist ./apps/server/dist
COPY --from=builder /app/apps/server/package.json ./apps/server/

EXPOSE 5000
CMD ["sh", "-c", "npx prisma migrate deploy --schema=prisma/schema.prisma && node apps/server/dist/index.js"]
