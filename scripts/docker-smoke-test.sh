#!/usr/bin/env bash
# Builds the backend Docker image and verifies sharp/libvips works inside the
# container. This is deliberately not a Vitest test — the Docker/libheif
# build is a build/deployment concern (see docs/adr/0001 and
# .scratch/batch-image-processing/issues/01-backend-docker-scaffold.md).
set -euo pipefail

cd "$(dirname "$0")/.."

IMAGE_TAG="image-resizer-server:smoke-test"

echo "Building Docker image..."
docker build -t "$IMAGE_TAG" ./server

echo "Running container smoke test..."
docker run --rm "$IMAGE_TAG" node --input-type=module -e "
import sharp from 'sharp'

const input = await sharp({
  create: { width: 10, height: 10, channels: 3, background: { r: 0, g: 0, b: 0 } },
})
  .png()
  .toBuffer()

const output = await sharp(input).resize(5, 5).toBuffer()
const metadata = await sharp(output).metadata()

if (metadata.width !== 5 || metadata.height !== 5) {
  console.error('Smoke test FAILED: unexpected output dimensions', metadata)
  process.exit(1)
}

console.log('Smoke test passed: sharp resize works inside the container.')
"
