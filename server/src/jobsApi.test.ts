import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Server } from 'node:http'
import sharp from 'sharp'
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

  it('accepts a bare filename prefix and appends the sequential number', async () => {
    const zip = await submitAndAwaitJob(
      baseUrl,
      buildJobForm({
        profiles: [{ name: 'thumbnail', width: 50, height: 50, format: 'jpeg', compressionLevel: 80 }],
        filenamePrefix: 'banner_event',
        images: [{ blob: new Blob([await pngBuffer(80, 80)]), filename: 'photo.png' }],
      }),
    )

    expect(zip.file('thumbnail/banner_event1.jpg')).not.toBeNull()
  })

  it('rejects a Job submitted with no Profiles', async () => {
    const response = await fetch(`${baseUrl}/api/jobs`, {
      method: 'POST',
      body: buildJobForm({ profiles: [] }),
    })

    expect(response.status).toBe(400)
  })
})

describe('Job processing (happy path)', () => {
  it('contain-resizes one image against one named Profile and delivers it in the ZIP', async () => {
    const input = await pngBuffer(200, 100)
    const zip = await submitAndAwaitJob(
      baseUrl,
      buildJobForm({
        profiles: [{ name: 'thumbnail', width: 50, height: 50, format: 'jpeg', compressionLevel: 80 }],
        filenamePrefix: 'banner_event_',
        images: [{ blob: new Blob([input]), filename: 'photo.png' }],
      }),
    )

    const entry = zip.file('thumbnail/banner_event_1.jpg')
    expect(entry).not.toBeNull()

    const outputBuffer = Buffer.from((await entry!.async('nodebuffer')) as Buffer)
    const metadata = await sharp(outputBuffer).metadata()

    // 200x100 input, 50x50 box, min(50/200, 50/100) = 0.25 -> 50x25, never padded to 50x50.
    expect(metadata.width).toBe(50)
    expect(metadata.height).toBe(25)
    expect(metadata.format).toBe('jpeg')
  })

  it('never upscales an image smaller than the Profile box', async () => {
    const input = await pngBuffer(20, 10)
    const zip = await submitAndAwaitJob(
      baseUrl,
      buildJobForm({
        profiles: [{ name: 'archive', width: 100, height: 100, format: 'jpeg', compressionLevel: 80 }],
        filenamePrefix: 'photo_',
        images: [{ blob: new Blob([input]), filename: 'small.png' }],
      }),
    )

    const entry = zip.file('archive/photo_1.jpg')
    expect(entry).not.toBeNull()

    const outputBuffer = Buffer.from((await entry!.async('nodebuffer')) as Buffer)
    const metadata = await sharp(outputBuffer).metadata()

    expect(metadata.width).toBe(20)
    expect(metadata.height).toBe(10)
  })
})
