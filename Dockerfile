# ---- Base image versions ----
FROM node:24-alpine AS base
# apk upgrade picks up Alpine security fixes that are newer than the base image
RUN apk upgrade --no-cache && apk add --no-cache libc6-compat openssl
WORKDIR /app

# ---- Dependencies (cacheable, prod only) ----
FROM base AS deps
COPY package.json ./
COPY package-lock.json ./
RUN npm install -g npm@11.6.4
RUN echo "=== BUILDING WITH UPDATED DOCKERFILE ===" && npm --version
RUN echo "=== FILES COPIED ===" && ls -la
# Avoid dev deps here so Cypress doesn't run in this layer
RUN npm install --ignore-scripts

# ---- Builder (needs dev deps, but skip Cypress binary) ----
FROM base AS builder

ENV CYPRESS_INSTALL_BINARY=0
ENV DATABASE_URL="file:./dummy.db"
COPY package.json ./
COPY package-lock.json ./
RUN npm install -g npm@11.6.4
RUN echo "=== BUILDING WITH UPDATED DOCKERFILE ===" && npm --version
RUN echo "=== FILES COPIED ===" && ls -la
RUN npm install 
COPY . .
# Generate Prisma Client at build time
RUN npx prisma generate
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build
# The runner gets node_modules from this stage: drop test and build tools
RUN npm prune --omit=dev --ignore-scripts

# ---- Runner (slim) ----
FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000

# The app runs with plain node. npm ships with the base image and brings its own
# vulnerable dependencies, so remove it from the runtime image.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

# Your DB is bind-mounted here from the host
ENV DATABASE_URL="file:/app/database/dev.db"

# Copy runtime artifacts (Next.js standalone output recommended)
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
# Prisma 7 config file for CLI commands (migrate deploy, db push)
COPY --from=builder /app/prisma.config.mjs ./

# Default label sheet/template definitions shipped with the image.
# The entrypoint seeds these into database/custom/labels/ on first run
# (existing files are never overwritten, so school customisations survive).
COPY --from=builder /app/database/custom/labels /app/defaults/labels

# Ensure DB directory exists and fix perms
RUN mkdir -p /app/database && chown -R node:node /app

# Add entrypoint that runs Prisma schema sync on first run / on pending migrations
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# Production dependencies only, including the Prisma CLI used by the entrypoint
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules

USER node
EXPOSE 3000

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server.js"]