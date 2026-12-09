# ==============================================================================
# Base Image (Debian Slim for native glibc support - Tailwind v4 & Prisma)
# ==============================================================================
FROM node:22-slim AS base

# Install OpenSSL, CA Certificates, and Curl (required for Prisma engines & Healthcheck)
RUN apt-get update -y && \
  apt-get install -y --no-install-recommends openssl ca-certificates curl && \
  rm -rf /var/lib/apt/lists/*

WORKDIR /app

# ==============================================================================
# 1. Dependencies Stage
# ==============================================================================
FROM base AS deps

# Copy dependency manifests and Prisma schema for deterministic installation
COPY package.json package-lock.json* ./
COPY prisma ./prisma/

# Install exact dependencies using clean install
RUN npm ci

# ==============================================================================
# 2. Build Stage
# ==============================================================================
FROM base AS builder

WORKDIR /app

# Copy cached dependencies from deps stage
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Disable Next.js telemetry during build
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# Generate Prisma Client for the target runtime
RUN npx prisma generate

# Build Next.js standalone application
RUN npm run build

# ==============================================================================
# 3. Production Runner Stage
# ==============================================================================
FROM base AS runner

WORKDIR /app

# Configure production environment variables
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Create a non-root dedicated system user and group for security (Debian syntax)
RUN addgroup --system --gid 1001 nodejs && \
  adduser --system --uid 1001 --ingroup nodejs nextjs

# Create uploads directory for runtime file uploads with non-root ownership
RUN mkdir -p /app/uploads && \
  chown -R nextjs:nodejs /app/uploads

# Copy public static assets and standalone build output
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/polyfill.js ./polyfill.js
COPY --from=builder --chown=nextjs:nodejs /app/docker-entrypoint.sh ./docker-entrypoint.sh

# Copy Prisma CLI + engines (needed for prisma migrate deploy at runtime)
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/prisma ./node_modules/prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma

# Switch to non-root user
USER nextjs

# Expose default Next.js production port
EXPOSE 3000

# Container healthcheck using curl
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -f http://localhost:3000/ || exit 1

# Run migrations and start the standalone Next.js server
ENTRYPOINT ["./docker-entrypoint.sh"]