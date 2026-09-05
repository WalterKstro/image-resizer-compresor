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

async function outputMetadata(
  profiles: unknown,
  image: Buffer,
  entryPath: string,
): Promise<{ buffer: Buffer; meta: sharp.Metadata }> {
  const zip = await submitAndAwaitJob(
    baseUrl,
    buildJobForm({
      profiles,
      namingPattern: 'out_[sequential]',
      images: [{ blob: new Blob([image]), filename: 'src.png' }],
    }),
  )
  const entry = zip.file(entryPath)
  expect(entry).not.toBeNull()
  const buffer = Buffer.from((await entry!.async('nodebuffer')) as Buffer)
  return { buffer, meta: await sharp(buffer).metadata() }
}

describe('Fit Mode: contain (default)', () => {
  it('fits within the box preserving aspect ratio, output smaller than the box', async () => {
    const { meta } = await outputMetadata(
      [{ name: 'p', width: 50, height: 50, fit: 'contain', format: 'png', compressionLevel: 80 }],
      await pngBuffer(200, 100),
      'p/out_1.png',
    )
    expect(meta.width).toBe(50)
    expect(meta.height).toBe(25)
  })

  it('is the behaviour applied when fit is omitted entirely', async () => {
    const { meta } = await outputMetadata(
      [{ name: 'p', width: 50, height: 50, format: 'png', compressionLevel: 80 }],
      await pngBuffer(200, 100),
      'p/out_1.png',
    )
    expect(meta.width).toBe(50)
    expect(meta.height).toBe(25)
  })

  it('never upscales a source smaller than the box', async () => {
    const { meta } = await outputMetadata(
      [{ name: 'p', width: 100, height: 100, fit: 'contain', format: 'png', compressionLevel: 80 }],
      await pngBuffer(20, 10),
      'p/out_1.png',
    )
    expect(meta.width).toBe(20)
    expect(meta.height).toBe(10)
  })
})

describe('Fit Mode: cover', () => {
  it('produces output at exactly width x height, center-cropping the overflow', async () => {
    const { meta } = await outputMetadata(
      [{ name: 'p', width: 100, height: 100, fit: 'cover', format: 'png', compressionLevel: 80 }],
      await pngBuffer(200, 100),
      'p/out_1.png',
    )
    expect(meta.width).toBe(100)
    expect(meta.height).toBe(100)
  })

  it('upscales a source smaller than the box to hit exact dimensions', async () => {
    const { meta } = await outputMetadata(
      [{ name: 'p', width: 100, height: 100, fit: 'cover', format: 'png', compressionLevel: 80 }],
      await pngBuffer(20, 10),
      'p/out_1.png',
    )
    expect(meta.width).toBe(100)
    expect(meta.height).toBe(100)
  })
})

describe('Fit Mode: pad', () => {
  it('produces output at exactly width x height with the pad colour in the padded region', async () => {
    // 200x100 source (red) into a 100x100 box scales to 100x50, leaving a
    // 25px band of padColor top and bottom.
    const { buffer, meta } = await outputMetadata(
      [
        {
          name: 'p',
          width: 100,
          height: 100,
          fit: 'pad',
          padColor: '#0000ff',
          format: 'png',
          compressionLevel: 80,
        },
      ],
      await pngBuffer(200, 100, { r: 255, g: 0, b: 0 }),
      'p/out_1.png',
    )
    expect(meta.width).toBe(100)
    expect(meta.height).toBe(100)

    const { data } = await sharp(buffer).raw().toBuffer({ resolveWithObject: true })
    // top-left corner pixel is in the padded band
    expect([data[0], data[1], data[2]]).toEqual([0, 0, 255])
  })

  it('renders "transparent" as white on a format without an alpha channel', async () => {
    const { buffer } = await outputMetadata(
      [
        {
          name: 'p',
          width: 100,
          height: 100,
          fit: 'pad',
          padColor: 'transparent',
          format: 'jpeg',
          compressionLevel: 90,
        },
      ],
      await pngBuffer(200, 100, { r: 255, g: 0, b: 0 }),
      'p/out_1.jpg',
    )
    const { data } = await sharp(buffer).raw().toBuffer({ resolveWithObject: true })
    expect(data[0]).toBeGreaterThan(240)
    expect(data[1]).toBeGreaterThan(240)
    expect(data[2]).toBeGreaterThan(240)
  })
})

describe('Fit Mode: stretch', () => {
  it('produces output at exactly width x height, changing the aspect ratio', async () => {
    const { meta } = await outputMetadata(
      [{ name: 'p', width: 80, height: 80, fit: 'stretch', format: 'png', compressionLevel: 80 }],
      await pngBuffer(200, 100),
      'p/out_1.png',
    )
    expect(meta.width).toBe(80)
    expect(meta.height).toBe(80)
  })
})

describe('Fit Mode validation', () => {
  const cases: { label: string; profile: Record<string, unknown> }[] = [
    { label: 'an unknown fit value', profile: { name: 'p', width: 10, height: 10, fit: 'bogus', format: 'jpeg', compressionLevel: 80 } },
    { label: 'an invalid padColor', profile: { name: 'p', width: 10, height: 10, fit: 'pad', padColor: 'notacolor', format: 'jpeg', compressionLevel: 80 } },
    { label: 'a missing width', profile: { name: 'p', height: 10, format: 'jpeg', compressionLevel: 80 } },
    { label: 'a non-positive height', profile: { name: 'p', width: 10, height: 0, format: 'jpeg', compressionLevel: 80 } },
    { label: 'an unsupported output format', profile: { name: 'p', width: 10, height: 10, format: 'tiff', compressionLevel: 80 } },
    { label: 'a missing format', profile: { name: 'p', width: 10, height: 10, compressionLevel: 80 } },
    { label: 'a compression level above 100', profile: { name: 'p', width: 10, height: 10, format: 'jpeg', compressionLevel: 150 } },
    { label: 'a negative compression level', profile: { name: 'p', width: 10, height: 10, format: 'jpeg', compressionLevel: -1 } },
    { label: 'a non-numeric compression level', profile: { name: 'p', width: 10, height: 10, format: 'jpeg', compressionLevel: 'high' } },
  ]

  for (const { label, profile } of cases) {
    it(`rejects a Job with ${label}`, async () => {
      const response = await fetch(`${baseUrl}/api/jobs`, {
        method: 'POST',
        body: buildJobForm({ profiles: [profile] }),
      })
      expect(response.status).toBe(400)
    })
  }
})
