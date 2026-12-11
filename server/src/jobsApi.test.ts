import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Server } from 'node:http'
import sharp from 'sharp'
import { createApp } from './app.js'
import {
  awaitJobEnd,
  buildJobForm,
  pngBuffer,
  startTestServer,
  submitAndAwaitResult,
  submitJob,
} from './testSupport.js'

let server: Server
let baseUrl: string

beforeAll(async () => {
  ;({ server, baseUrl } = await startTestServer(createApp()))
})

afterAll(() => {
  server.close()
})

describe('POST /api/jobs validation', () => {
  it('rejects a request with no body as a client error, not a crash', async () => {
    const response = await fetch(`${baseUrl}/api/jobs`, { method: 'POST' })

    expect(response.status).toBe(400)
  })

  it('rejects a Job whose filename prefix is blank', async () => {
    const response = await fetch(`${baseUrl}/api/jobs`, {
      method: 'POST',
      body: buildJobForm({ filenamePrefix: '   ' }),
    })

    expect(response.status).toBe(400)
  })

  it('rejects a filename prefix that would not be a plain filename, and says why', async () => {
    for (const filenamePrefix of ['photos/event_', 'a\\b', 'what?', 'x:y']) {
      const response = await fetch(`${baseUrl}/api/jobs`, {
        method: 'POST',
        body: buildJobForm({ filenamePrefix }),
      })

      expect(response.status).toBe(400)
      const body = (await response.json()) as { error: string }
      expect(body.error).toContain('can’t contain')
    }
  })

  it('accepts a bare filename prefix and appends the sequential number', async () => {
    const result = await submitAndAwaitResult(
      baseUrl,
      buildJobForm({
        profiles: [{ name: 'thumbnail', width: 50, height: 50, format: 'jpeg', compressionLevel: 80 }],
        filenamePrefix: 'banner_event',
        images: [{ blob: new Blob([await pngBuffer(80, 80)]), filename: 'photo.png' }],
      }),
    )

    expect(result.filename).toBe('banner_event1.jpg')
  })

  it.each(['a/b', '../../evil', '..', 'x:y'])(
    'rejects the Profile name %s, which would not be a plain folder name in the ZIP',
    async (name) => {
      const response = await fetch(`${baseUrl}/api/jobs`, {
        method: 'POST',
        body: buildJobForm({
          profiles: [{ name, width: 50, height: 50, format: 'jpeg', compressionLevel: 80 }],
        }),
      })

      expect(response.status).toBe(400)
      expect((await response.json()).error).toMatch(/Profile name/)
    },
  )

  it('rejects a Job submitted with no Profiles', async () => {
    const response = await fetch(`${baseUrl}/api/jobs`, {
      method: 'POST',
      body: buildJobForm({ profiles: [] }),
    })

    expect(response.status).toBe(400)
  })
})

describe('Job processing (happy path)', () => {
  it('contain-resizes one image against one named Profile', async () => {
    const input = await pngBuffer(200, 100)
    const result = await submitAndAwaitResult(
      baseUrl,
      buildJobForm({
        profiles: [{ name: 'thumbnail', width: 50, height: 50, format: 'jpeg', compressionLevel: 80 }],
        filenamePrefix: 'banner_event_',
        images: [{ blob: new Blob([input]), filename: 'photo.png' }],
      }),
    )

    expect(result.filename).toBe('banner_event_1.jpg')
    const metadata = await sharp(result.buffer).metadata()

    // 200x100 input, 50x50 box, min(50/200, 50/100) = 0.25 -> 50x25, never padded to 50x50.
    expect(metadata.width).toBe(50)
    expect(metadata.height).toBe(25)
    expect(metadata.format).toBe('jpeg')
  })

  it('never upscales an image smaller than the Profile box', async () => {
    const input = await pngBuffer(20, 10)
    const result = await submitAndAwaitResult(
      baseUrl,
      buildJobForm({
        profiles: [{ name: 'archive', width: 100, height: 100, format: 'jpeg', compressionLevel: 80 }],
        filenamePrefix: 'photo_',
        images: [{ blob: new Blob([input]), filename: 'small.png' }],
      }),
    )

    const metadata = await sharp(result.buffer).metadata()

    expect(metadata.width).toBe(20)
    expect(metadata.height).toBe(10)
  })
})

describe('Job Result download', () => {
  it('serves the output image itself, named from the Filename Prefix, for one image against one Profile', async () => {
    const result = await submitAndAwaitResult(
      baseUrl,
      buildJobForm({
        profiles: [{ name: 'web', width: 50, height: 50, format: 'webp', compressionLevel: 80 }],
        filenamePrefix: 'banner_event_',
        images: [{ blob: new Blob([await pngBuffer(80, 80)]), filename: 'photo.png' }],
      }),
    )

    expect(result.contentType).toBe('image/webp')
    expect(result.filename).toBe('banner_event_1.webp')
    expect((await sharp(result.buffer).metadata()).format).toBe('webp')
  })

  it('serves a ZIP named from the Filename Prefix when the Job has more than one image', async () => {
    const image = await pngBuffer(80, 80)
    const result = await submitAndAwaitResult(
      baseUrl,
      buildJobForm({
        filenamePrefix: 'banner_event_',
        images: [
          { blob: new Blob([image]), filename: 'a.png' },
          { blob: new Blob([image]), filename: 'b.png' },
        ],
      }),
    )

    expect(result.contentType).toBe('application/zip')
    expect(result.filename).toBe('banner_event.zip')
  })

  it('fails a one-image, one-Profile Job whose image cannot be processed, with the reason and nothing to download', async () => {
    const { jobId } = await submitJob(
      baseUrl,
      buildJobForm({ images: [{ blob: new Blob([Buffer.from('not an image')]), filename: 'broken.png' }] }),
    )

    const final = await awaitJobEnd(baseUrl, jobId!)

    expect(final.status).toBe('failed')
    expect(final.error).toEqual(expect.any(String))
    expect(final.error).not.toBe('')
    const download = await fetch(`${baseUrl}/api/jobs/${jobId}/download`)
    expect(download.status).toBe(404)
  })
})
