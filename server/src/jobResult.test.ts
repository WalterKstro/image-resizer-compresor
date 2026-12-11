import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import sharp from 'sharp'
import { buildJobResult, type NamedProfile } from './jobResult.js'
import { pngBuffer } from './testSupport.js'

// buildJobResult is the pure core of a Job run — no server, no store, no
// polling. These tests exercise fan-out, folder naming, _failures.txt, and the
// progress callback directly through its interface.

async function image(name: string, width = 60, height = 40) {
  return { buffer: await pngBuffer(width, height), filename: name }
}

const profile = (overrides: Partial<NamedProfile> = {}): NamedProfile => ({
  name: 'web',
  width: 30,
  height: 20,
  format: 'jpeg',
  compressionLevel: 80,
  ...overrides,
})

describe('buildJobResult', () => {
  it('returns the output image itself, not a ZIP, for one image against one Profile', async () => {
    const { result, failures } = await buildJobResult(
      [await image('a.png')],
      [profile({ name: 'web', format: 'webp' })],
      'banner_event_',
    )

    expect(failures).toEqual([])
    expect(result).toMatchObject({ filename: 'banner_event_1.webp', contentType: 'image/webp' })
    expect((await sharp(result!.buffer).metadata()).format).toBe('webp')
  })

  it('runs every image against every Profile, filing each under its name', async () => {
    const { result } = await buildJobResult(
      [await image('a.png'), await image('b.png')],
      [profile({ name: 'web' }), profile({ name: 'thumbnail' })],
      'photo_',
    )

    const unzipped = await JSZip.loadAsync(result!.buffer)
    const names = Object.keys(unzipped.files)
      .filter((n) => !unzipped.files[n]!.dir)
      .sort()

    expect(names).toEqual(
      ['thumbnail/photo_1.jpg', 'thumbnail/photo_2.jpg', 'web/photo_1.jpg', 'web/photo_2.jpg'].sort(),
    )
  })

  it('has no Job Result when the only image of a one-image, one-Profile Job fails', async () => {
    const { result, failures } = await buildJobResult(
      [{ buffer: Buffer.from('not an image'), filename: 'broken.png' }],
      [profile({ name: 'web' })],
      'out_',
    )

    expect(result).toBeNull()
    expect(failures).toHaveLength(1)
    expect(failures[0]).toMatchObject({ image: 'broken.png', profile: 'web' })
    expect(failures[0]!.reason).not.toBe('')
  })

  it('keeps a ZIP for one image against several Profiles', async () => {
    const { result } = await buildJobResult(
      [await image('a.png')],
      [profile({ name: 'web' }), profile({ name: 'thumbnail' })],
      'banner_event_',
    )

    expect(result).toMatchObject({ filename: 'banner_event.zip', contentType: 'application/zip' })
    const unzipped = await JSZip.loadAsync(result!.buffer)
    expect(unzipped.file('web/banner_event_1.jpg')).not.toBeNull()
    expect(unzipped.file('thumbnail/banner_event_1.jpg')).not.toBeNull()
  })

  it.each([
    ['banner_event_', 'banner_event.zip'],
    ['  banner-event- ', 'banner-event.zip'],
    ['banner.', 'banner.zip'],
    ['banner', 'banner.zip'],
    ['___', '___.zip'],
  ])('names the ZIP from Filename Prefix %j as %j', async (prefix, expected) => {
    const { result } = await buildJobResult([await image('a.png'), await image('b.png')], [profile()], prefix)

    expect(result!.filename).toBe(expected)
  })

  it('collects a per-pair failure into _failures.txt and keeps going', async () => {
    const { result, failures } = await buildJobResult(
      [{ buffer: Buffer.from('not an image'), filename: 'broken.png' }, await image('ok.png')],
      [profile({ name: 'web' })],
      'out_',
    )

    expect(failures).toHaveLength(1)
    expect(failures[0]).toMatchObject({ image: 'broken.png', profile: 'web' })

    const unzipped = await JSZip.loadAsync(result!.buffer)
    expect(unzipped.file('web/out_2.jpg')).not.toBeNull()
    expect(await unzipped.file('_failures.txt')!.async('string')).toContain('broken.png / web')
  })

  it('reports progress once per pair, monotonically', async () => {
    const readings: number[] = []
    await buildJobResult(
      [await image('a.png'), await image('b.png'), await image('c.png')],
      [profile({ name: 'web' })],
      'p_',
      (done) => readings.push(done),
    )

    expect(readings).toEqual([1, 2, 3])
  })
})
