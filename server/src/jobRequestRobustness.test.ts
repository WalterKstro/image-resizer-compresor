import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Server } from 'node:http'
import { createApp } from './app.js'
import { buildJobForm, pngBuffer, startTestServer, submitAndAwaitJob } from './testSupport.js'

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
        profiles: [{ name: 123, maxWidth: 50, maxHeight: 50, format: 'jpeg', compressionLevel: 80 }],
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
          { name: 'dup', maxWidth: 50, maxHeight: 50, format: 'jpeg', compressionLevel: 80 },
          { name: 'dup', maxWidth: 60, maxHeight: 60, format: 'jpeg', compressionLevel: 80 },
        ],
      }),
    })

    expect(response.status).toBe(400)
  })

  it('rejects a reserved name with surrounding whitespace ("custom ")', async () => {
    const response = await fetch(`${baseUrl}/api/jobs`, {
      method: 'POST',
      body: buildJobForm({
        profiles: [{ name: 'custom ', maxWidth: 50, maxHeight: 50, format: 'jpeg', compressionLevel: 80 }],
      }),
    })

    expect(response.status).toBe(400)
  })

  it('treats a Profile with an empty-string name as the Open Profile, filed under "custom"', async () => {
    const image = await pngBuffer(10, 10)
    const zip = await submitAndAwaitJob(
      baseUrl,
      buildJobForm({
        profiles: [{ name: '', maxWidth: 50, maxHeight: 50, format: 'jpeg', compressionLevel: 80 }],
        namingPattern: 'photo_[sequential]',
        images: [{ blob: new Blob([image]), filename: 'a.png' }],
      }),
    )

    expect(zip.file('custom/photo_1.jpg')).not.toBeNull()
    expect(zip.file('photo_1.jpg')).toBeNull()
  })
})
