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
  it('rejects a Job whose naming pattern is missing the [sequential] token', async () => {
    const response = await fetch(`${baseUrl}/api/jobs`, {
      method: 'POST',
      body: buildJobForm({ namingPattern: 'banner_event' }),
    })

    expect(response.status).toBe(400)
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
        profiles: [{ name: 'thumbnail', maxWidth: 50, maxHeight: 50, format: 'jpeg', compressionLevel: 80 }],
        namingPattern: 'banner_event_[sequential]',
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
        profiles: [{ name: 'archive', maxWidth: 100, maxHeight: 100, format: 'jpeg', compressionLevel: 80 }],
        namingPattern: 'photo_[sequential]',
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
