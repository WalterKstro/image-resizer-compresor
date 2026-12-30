#!/usr/bin/env bash
# Exercise the production stack without touching an existing Compose project.
set -euo pipefail
cd "$(dirname "$0")/.."

export COMPOSE_PROFILES=prod WEB_PORT=127.0.0.1:0
export APP_USER=smoke APP_PASSWORD=smoke-password
compose=(docker compose -p "resizer-smoke-$$")
cleanup() {
  if [[ $? != 0 ]]; then
    "${compose[@]}" logs --tail=50 || true
  fi
  "${compose[@]}" down --volumes --rmi all
}
trap cleanup EXIT

"${compose[@]}" up --build --wait --wait-timeout 120
# Run from the API container so the host needs only Docker.
"${compose[@]}" exec -T api bun - <<'JS'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import sharp from 'sharp'

const authorization = 'Basic ' + btoa('smoke:smoke-password')
async function request(path, options) {
  const response = await fetch('http://web:8080' + path, {
    signal: AbortSignal.timeout(10000), headers: { authorization }, ...options,
  })
  if (!response.ok) throw Error(path + ' ' + response.status + ' ' + await response.text())
  return response
}

// Everything but the health check needs the password.
for (const [path, headers, status] of [
  ['/', {}, 401],
  ['/api/health', {}, 401],
  ['/api/health', { authorization: 'Basic ' + btoa('smoke:wrong') }, 401],
  ['/health', {}, 200],
]) {
  const response = await fetch('http://web:8080' + path, { headers, signal: AbortSignal.timeout(10000) })
  assert.equal(response.status, status, path)
}

const html = await (await request('/')).text()
assert.match(html, /id="app"/)
const script = html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
assert.ok(script)
assert.match((await request(script)).headers.get('content-type'), /javascript/)
assert.equal((await (await request('/api/health')).json()).status, 'ok')

const png = await sharp({
  create: { width: 100, height: 100, channels: 3, background: '#112233' },
}).png().toBuffer()
const body = new FormData()
body.append('images', new Blob([png], { type: 'image/png' }), 'input.png')
body.append('filenamePrefix', 'smoke_')
body.append('profiles', JSON.stringify([
  { name: 'thumbnail', width: 50, height: 50, format: 'jpeg', compressionLevel: 80 },
]))
const { jobId } = await (await request('/api/jobs', { method: 'POST', body })).json()
const path = '/api/jobs/' + jobId
for (let attempt = 0; ; attempt++) {
  const job = await (await request(path)).json()
  if (job.status === 'completed') break
  if (job.status === 'failed' || attempt >= 100) throw Error(JSON.stringify(job))
  await sleep(100)
}
const result = await request(path + '/download')
const { width, height, format } = await sharp(Buffer.from(await result.arrayBuffer())).metadata()
assert.deepEqual([width, height, format], [50, 50, 'jpeg'])
console.log('Passed: password, Vue assets, Caddy proxy, API and PNG to 50x50 JPEG conversion.')
JS
