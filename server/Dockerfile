FROM node:22-bookworm-slim AS builder

ENV DEBIAN_FRONTEND=noninteractive

# Build deps for compiling libvips with libheif (HEIC) support.
# Prebuilt sharp binaries don't reliably include libheif — see docs/adr/0001.
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    pkg-config \
    meson \
    ninja-build \
    python3 \
    wget \
    xz-utils \
    ca-certificates \
    libglib2.0-dev \
    libexpat1-dev \
    libjpeg62-turbo-dev \
    libpng-dev \
    libwebp-dev \
    libtiff-dev \
    liborc-0.4-dev \
    libheif-dev \
    libde265-dev \
    libaom-dev \
    libgsf-1-dev \
  && rm -rf /var/lib/apt/lists/*

ARG VIPS_VERSION=8.15.3
RUN wget -q "https://github.com/libvips/libvips/releases/download/v${VIPS_VERSION}/vips-${VIPS_VERSION}.tar.xz" \
  && tar xf "vips-${VIPS_VERSION}.tar.xz" \
  && cd "vips-${VIPS_VERSION}" \
  && meson setup build --prefix=/usr/local --buildtype=release -Dheif=enabled -Dheif-module=enabled \
  && meson compile -C build \
  && meson install -C build \
  && ldconfig \
  && cd .. && rm -rf "vips-${VIPS_VERSION}" "vips-${VIPS_VERSION}.tar.xz"

RUN npm install -g bun

WORKDIR /app
COPY package.json bun.lock* ./
# Force sharp to link against the global libvips build above instead of
# downloading a prebuilt binary that lacks libheif support.
ENV SHARP_IGNORE_GLOBAL_LIBVIPS=false
ENV PKG_CONFIG_PATH=/usr/local/lib/pkgconfig
RUN bun install --production

COPY tsconfig.json ./
COPY src ./src
RUN bun install typescript --no-save && bunx tsc --build

# Dev target (docker compose `dev` profile): reuses the builder's
# libvips+libheif stack, adds devDependencies and runs `tsx watch`; src/ is
# bind-mounted by compose. It sits before `runtime` on purpose: builders that
# don't pick a target (Railway) build the last stage, which must stay `runtime`.
FROM builder AS dev
ENV NODE_ENV=development
RUN bun install
EXPOSE 3000
CMD ["bun", "run", "dev"]

FROM node:22-bookworm-slim AS runtime

ENV DEBIAN_FRONTEND=noninteractive

# Runtime shared libs matching the builder's compiled libvips/libheif stack.
RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 \
    libexpat1 \
    libjpeg62-turbo \
    libpng16-16 \
    libwebp7 \
    libwebpdemux2 \
    libwebpmux3 \
    libtiff6 \
    liborc-0.4-0 \
    libheif1 \
    libde265-0 \
    libaom3 \
    libgsf-1-114 \
  && rm -rf /var/lib/apt/lists/*

COPY --from=builder /usr/local/lib /usr/local/lib
RUN ldconfig

WORKDIR /app
COPY --from=builder /app/package.json /app/bun.lock* ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist

ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "dist/index.js"]
