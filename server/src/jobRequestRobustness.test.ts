import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Server } from 'node:http'
import { createApp } from './app.js'
import { buildJobForm, startTestServer } from './testSupport.js'

let server: Server
let baseUrl: string

beforeAll(async () => {
  ;({ server, baseUrl } = await startTestServer(createApp()))
})

afterAll(() => {
  server.close()
})

describe('POST /api/jobs malformed input', () => {
  it('rejects malformed JSON in the profiles field with a 400, not a 500', async () => {
    const form = new FormData()
    form.append('profiles', '{not valid json')
    form.append('namingPattern', 'photo_[sequential]')
    form.append('images', new Blob([new Uint8Array([0])]), 'photo.jpg')

    const response = await fetch(`${baseUrl}/api/jobs`, { method: 'POST', body: form })

    expect(response.status).toBe(400)
  })

  it('rejects a Profile whose name is not a string with a 400, not a 500', async () => {
    const response = await fetch(`${baseUrl}/api/jobs`, {
      method: 'POST',
      body: buildJobForm({
        profiles: [{ name: 123, width: 50, height: 50, format: 'jpeg', compressionLevel: 80 }],
      }),
    })

    expect(response.status).toBe(400)
  })
})

describe('POST /api/jobs duplicate and blank Profile names', () => {
  it('rejects two named Profiles sharing the same name', async () => {
    const response = await fetch(`${baseUrl}/api/jobs`, {
      method: 'POST',
      body: buildJobForm({
        profiles: [
          { name: 'dup', width: 50, height: 50, format: 'jpeg', compressionLevel: 80 },
          { name: 'dup', width: 60, height: 60, format: 'jpeg', compressionLevel: 80 },
        ],
      }),
    })

    expect(response.status).toBe(400)
  })

  it('rejects a Profile with an empty-string name', async () => {
    const response = await fetch(`${baseUrl}/api/jobs`, {
      method: 'POST',
      body: buildJobForm({
        profiles: [{ name: '', width: 50, height: 50, format: 'jpeg', compressionLevel: 80 }],
      }),
    })

    expect(response.status).toBe(400)
  })

  it('rejects a Profile whose name is blank/whitespace-only', async () => {
    const response = await fetch(`${baseUrl}/api/jobs`, {
      method: 'POST',
      body: buildJobForm({
        profiles: [{ name: '   ', width: 50, height: 50, format: 'jpeg', compressionLevel: 80 }],
      }),
    })

    expect(response.status).toBe(400)
  })
})
