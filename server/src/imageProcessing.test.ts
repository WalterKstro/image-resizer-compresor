import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { resizeImage } from './imageProcessing.js'

describe('resizeImage', () => {
  it('resizes a raster image to the requested dimensions via sharp', async () => {
    const input = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 3,
        background: { r: 255, g: 0, b: 0 },
      },
    })
      .png()
      .toBuffer()

    const output = await resizeImage(input, 40, 40)
    const metadata = await sharp(output).metadata()

    expect(metadata.width).toBe(40)
    expect(metadata.height).toBe(40)
  })
})
