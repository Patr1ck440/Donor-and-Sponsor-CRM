FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm run worker:build && npm prune --omit=dev

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/messages ./messages
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/dist ./dist
EXPOSE 3000
# Aplică migrările, seed-ul inițial (idempotent), apoi pornește aplicația.
# Worker-ul folosește aceeași imagine cu `node dist/worker.mjs`.
CMD ["sh", "-c", "node dist/migrate.mjs && node dist/seed.mjs && npx next start -p 3000"]
