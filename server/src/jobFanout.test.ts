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

describe('POST /api/jobs reserved-name and Open Profile validation', () => {
  it('rejects a named Profile called "custom"', async () => {
    const response = await fetch(`${baseUrl}/api/jobs`, {
      method: 'POST',
      body: buildJobForm({
        profiles: [{ name: 'custom', width: 50, height: 50, format: 'jpeg', compressionLevel: 80 }],
      }),
    })

    expect(response.status).toBe(400)
  })

  it('rejects a named Profile called "open"', async () => {
    const response = await fetch(`${baseUrl}/api/jobs`, {
      method: 'POST',
      body: buildJobForm({
        profiles: [{ name: 'open', width: 50, height: 50, format: 'jpeg', compressionLevel: 80 }],
      }),
    })

    expect(response.status).toBe(400)
  })

  it('rejects more than one Open Profile (unnamed entry) per Job', async () => {
    const response = await fetch(`${baseUrl}/api/jobs`, {
      method: 'POST',
      body: buildJobForm({
        profiles: [
          { width: 50, height: 50, format: 'jpeg', compressionLevel: 80 },
          { width: 60, height: 60, format: 'jpeg', compressionLevel: 80 },
        ],
      }),
    })

    expect(response.status).toBe(400)
  })
})

describe('Job fan-out across multiple Profiles and the Open Profile', () => {
  it('runs every image against every selected Profile, splitting the Open Profile into a "custom" folder', async () => {
    const imageA = await pngBuffer(200, 100, { r: 255, g: 0, b: 0 })
    const imageB = await pngBuffer(200, 100, { r: 0, g: 255, b: 0 })

    const zip = await submitAndAwaitJob(
      baseUrl,
      buildJobForm({
        profiles: [
          { name: 'thumbnail', width: 50, height: 50, format: 'jpeg', compressionLevel: 80 },
          { name: 'web', width: 150, height: 150, format: 'jpeg', compressionLevel: 80 },
          { width: 30, height: 30, format: 'jpeg', compressionLevel: 80 },
        ],
        namingPattern: 'photo_[sequential]',
        images: [
          { blob: new Blob([imageA]), filename: 'a.png' },
          { blob: new Blob([imageB]), filename: 'b.png' },
        ],
      }),
    )

    const filenames = Object.keys(zip.files).filter((name) => !zip.files[name]!.dir)
    expect(filenames.sort()).toEqual(
      ['thumbnail/photo_1.jpg', 'thumbnail/photo_2.jpg', 'web/photo_1.jpg', 'web/photo_2.jpg', 'custom/photo_1.jpg', 'custom/photo_2.jpg'].sort(),
    )
  })

  it('zero-pads sequential numbers to the batch digit count across a 12-image batch', async () => {
    const images = await Promise.all(
      Array.from({ length: 12 }, (_, i) => pngBuffer(10, 10, { r: i, g: 0, b: 0 })),
    )

    const zip = await submitAndAwaitJob(
      baseUrl,
      buildJobForm({
        profiles: [{ name: 'thumbnail', width: 10, height: 10, format: 'jpeg', compressionLevel: 80 }],
        namingPattern: 'img_[sequential]',
        images: images.map((buffer, i) => ({ blob: new Blob([buffer]), filename: `img-${i}.png` })),
      }),
    )

    expect(zip.file('thumbnail/img_01.jpg')).not.toBeNull()
    expect(zip.file('thumbnail/img_12.jpg')).not.toBeNull()
  })
})
