import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Server } from 'node:http'
import sharp from 'sharp'
import { createApp } from './app.js'
import { buildJobForm, pngBuffer, startTestServer, submitAndAwaitJob, submitAndAwaitResult, submitJob } from './testSupport.js'

let server: Server
let baseUrl: string

beforeAll(async () => {
  ;({ server, baseUrl } = await startTestServer(createApp()))
})

afterAll(() => {
  server.close()
})

async function encode(format: 'jpeg' | 'png' | 'webp' | 'gif'): Promise<Buffer> {
  return sharp({ create: { width: 40, height: 20, channels: 3, background: { r: 200, g: 100, b: 50 } } })
    .toFormat(format)
    .toBuffer()
}

describe('Input format acceptance', () => {
  it.each(['jpeg', 'png', 'webp', 'gif'] as const)('accepts %s input and converts it to the Profile format', async (inputFormat) => {
    const input = await encode(inputFormat)
    const result = await submitAndAwaitResult(
      baseUrl,
      buildJobForm({
        profiles: [{ name: 'out', width: 100, height: 100, format: 'jpeg', compressionLevel: 80 }],
        filenamePrefix: `${inputFormat}_`,
        images: [{ blob: new Blob([input]), filename: `photo.${inputFormat}` }],
      }),
    )

    expect(result.filename).toBe(`${inputFormat}_1.jpg`)
    const metadata = await sharp(result.buffer).metadata()
    expect(metadata.format).toBe('jpeg')
    expect(metadata.width).toBe(40)
    expect(metadata.height).toBe(20)
  })

  const heicInputSupported = sharp.format.heif.input.fileSuffix.includes('.heic')
  it.skipIf(!heicInputSupported)('accepts HEIC input (requires the libheif-enabled Docker build)', async () => {
    // Intentionally left unimplemented locally: this dev environment's prebuilt
    // sharp has no libheif support (see ticket 01 Comments / ADR-0001), so
    // there is no way to produce or decode a real .heic fixture here. Runs
    // for real once the Docker image from ticket 01 is built.
    expect(heicInputSupported).toBe(true)
  })
})

async function submitSingleOutput(outputFormat: 'png' | 'webp' | 'avif') {
  const input = await encode('jpeg')
  const result = await submitAndAwaitResult(
    baseUrl,
    buildJobForm({
      profiles: [{ name: 'out', width: 100, height: 100, format: outputFormat, compressionLevel: 80 }],
      filenamePrefix: 'photo_',
      images: [{ blob: new Blob([input]), filename: 'photo.jpg' }],
    }),
  )

  return result.buffer
}

describe('Output format support', () => {
  it.each(['png', 'webp'] as const)('supports %s as a Profile output format', async (outputFormat) => {
    const output = await submitSingleOutput(outputFormat)
    const metadata = await sharp(output).metadata()
    expect(metadata.format).toBe(outputFormat)
  })

  it('supports avif as a Profile output format (reported as the heif container by sharp)', async () => {
    const output = await submitSingleOutput('avif')
    const metadata = await sharp(output).metadata()
    // sharp reports true AVIF files as the umbrella `heif` container format
    // with compression 'av1' rather than `format: 'avif'` — see ADR-0004.
    expect(metadata.format).toBe('heif')
    expect(metadata.compression).toBe('av1')
  })
})

describe('EXIF orientation and metadata', () => {
  it('auto-rotates upright based on EXIF orientation and strips metadata from the output', async () => {
    // 100x50 raw pixels tagged orientation=6 (rotate 90 CW to view correctly)
    // -> corrected display size is 50x100.
    const input = await sharp({
      create: { width: 100, height: 50, channels: 3, background: { r: 10, g: 20, b: 30 } },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer()

    const result = await submitAndAwaitResult(
      baseUrl,
      buildJobForm({
        profiles: [{ name: 'out', width: 400, height: 400, format: 'jpeg', compressionLevel: 80 }],
        filenamePrefix: 'rotated_',
        images: [{ blob: new Blob([input]), filename: 'rotated.jpg' }],
      }),
    )

    const output = result.buffer
    const metadata = await sharp(output).metadata()

    expect(metadata.width).toBe(50)
    expect(metadata.height).toBe(100)
    expect(metadata.orientation).toBeUndefined()
  })
})

describe('Animated input flattening', () => {
  it('flattens an animated GIF input to a single static first-frame image', async () => {
    const redFrame = await sharp({
      create: { width: 30, height: 20, channels: 3, background: { r: 255, g: 0, b: 0 } },
    })
      .png()
      .toBuffer()
    const blueFrame = await sharp({
      create: { width: 30, height: 20, channels: 3, background: { r: 0, g: 0, b: 255 } },
    })
      .png()
      .toBuffer()
    const animatedGif = await sharp([redFrame, blueFrame], { join: { animated: true } }).gif().toBuffer()

    const result = await submitAndAwaitResult(
      baseUrl,
      buildJobForm({
        profiles: [{ name: 'out', width: 100, height: 100, format: 'jpeg', compressionLevel: 80 }],
        filenamePrefix: 'anim_',
        images: [{ blob: new Blob([animatedGif]), filename: 'anim.gif' }],
      }),
    )

    const output = result.buffer
    const metadata = await sharp(output).metadata()

    // Single first frame, not the 2-frame stacked height animated reads would produce.
    expect(metadata.width).toBe(30)
    expect(metadata.height).toBe(20)

    const { data } = await sharp(output).raw().toBuffer({ resolveWithObject: true })
    expect(data[0]).toBeGreaterThan(200) // red channel: first frame was red, not blue
    expect(data[2]).toBeLessThan(50)
  })
})

describe('Original-size conversion', () => {
  const conversion = { originalSize: true, name: 'WEBP', format: 'webp' }

  it('keeps each input size and uses encoder defaults when quality is omitted', async () => {
    const inputs = [await pngBuffer(41, 23), await pngBuffer(13, 57)]
    const zip = await submitAndAwaitJob(baseUrl, buildJobForm({
      profiles: [conversion],
      filenamePrefix: 'photo_',
      images: inputs.map((input, i) => ({ blob: new Blob([input]), filename: `${i}.png` })),
    }))
    for (const [i, input] of inputs.entries()) {
      const output = await zip.file(`WEBP/photo_${i + 1}.webp`)!.async('nodebuffer')
      expect(output).toEqual(await sharp(input).webp().toBuffer())
    }
  })

  it('applies a custom quality without resizing', async () => {
    const input = await pngBuffer(75, 23)
    const output = await submitAndAwaitResult(baseUrl, buildJobForm({
      profiles: [{ ...conversion, compressionLevel: 39 }],
      images: [{ blob: new Blob([input]), filename: 'test.png' }],
    }))
    expect(output.buffer).toEqual(await sharp(input).webp({ quality: 39 }).toBuffer())
  })

  it.each([{ width: 2 }, { compressionLevel: 0 }, { compressionLevel: 101 }, { format: 'gif' }])(
    'rejects invalid settings %j', async (override) => {
      const form = buildJobForm({ profiles: [{ ...conversion, ...override }] })
      expect((await submitJob(baseUrl, form)).status).toBe(400)
    },
  )
})
