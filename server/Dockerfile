FROM oven/bun:1.4.2 AS base
WORKDIR /app
COPY package.json bun.lock ./
EXPOSE 3000

FROM base AS dev
RUN bun install --frozen-lockfile
COPY tsconfig.json ./
COPY src ./src
CMD ["bun", "run", "dev"]

# Keep runtime last for deployments that build without an explicit target.
FROM base AS runtime
RUN bun install --production --frozen-lockfile
COPY src ./src
ENV NODE_ENV=production
USER bun
CMD ["bun", "src/index.ts"]
