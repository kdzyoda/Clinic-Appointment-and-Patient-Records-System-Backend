# Stage 1: Compile the NestJS application.
FROM node:26-bookworm-slim AS build

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       python3 \
       make \
       g++ \
       ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./

RUN npm ci --include=dev

COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src

RUN npm run build \
    && test -f dist/main.js \
    && test -f dist/database/data-sources/migration.data-source.js

RUN npm prune --omit=dev


# Stage 2: Production runtime.
FROM node:26-bookworm-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production
ENV APP_HOST=0.0.0.0
ENV APP_TIMEZONE=Asia/Manila
ENV TZ=Asia/Manila
ENV PORT=10000
ENV OPENSSL_PATH=/usr/bin/openssl

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       openssl \
       ca-certificates \
       tzdata \
    && rm -rf /var/lib/apt/lists/*

COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/package-lock.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist

COPY --chown=node:node assets/fonts ./assets/fonts

ENV DOCUMENT_STORAGE_ROOT=/tmp/cliniq-private-documents

RUN install -d -m 0700 -o node -g node \
    /tmp/cliniq-private-documents \
    /tmp/cliniq-private-documents/prescriptions

USER node

EXPOSE 10000

# Recreate private temporary storage on every container startup.
# Retain non-root execution and existing application validation.
CMD ["sh", "-c", "set -eu; umask 077; mkdir -p -m 0700 /tmp/cliniq-private-documents /tmp/cliniq-private-documents/prescriptions; exec node dist/main.js"]
