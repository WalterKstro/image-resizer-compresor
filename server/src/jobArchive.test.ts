import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import { buildJobArchive, type NamedProfile } from './jobArchive.js'
import { pngBuffer } from './testSupport.js'

// buildJobArchive is the pure core of a Job run — no server, no store, no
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

describe('buildJobArchive', () => {
  it('runs every image against every Profile, filing the Open Profile under "custom"', async () => {
    const { zip } = await buildJobArchive(
      [await image('a.png'), await image('b.png')],
      [profile({ name: 'web' }), profile({ name: undefined })],
      'photo_[sequential]',
    )

    const unzipped = await JSZip.loadAsync(zip)
    const names = Object.keys(unzipped.files)
      .filter((n) => !unzipped.files[n]!.dir)
      .sort()

    expect(names).toEqual(
      ['custom/photo_1.jpg', 'custom/photo_2.jpg', 'web/photo_1.jpg', 'web/photo_2.jpg'].sort(),
    )
  })

  it('collects a per-pair failure into _failures.txt and keeps going', async () => {
    const { zip, failures } = await buildJobArchive(
      [{ buffer: Buffer.from('not an image'), filename: 'broken.png' }, await image('ok.png')],
      [profile({ name: 'web' })],
      'out_[sequential]',
    )

    expect(failures).toHaveLength(1)
    expect(failures[0]).toMatchObject({ image: 'broken.png', profile: 'web' })

    const unzipped = await JSZip.loadAsync(zip)
    expect(unzipped.file('web/out_2.jpg')).not.toBeNull()
    expect(await unzipped.file('_failures.txt')!.async('string')).toContain('broken.png / web')
  })

  it('reports progress once per pair, monotonically', async () => {
    const readings: number[] = []
    await buildJobArchive(
      [await image('a.png'), await image('b.png'), await image('c.png')],
      [profile({ name: 'web' })],
      'p_[sequential]',
      (done) => readings.push(done),
    )

    expect(readings).toEqual([1, 2, 3])
  })
})
