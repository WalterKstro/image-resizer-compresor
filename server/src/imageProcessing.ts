import sharp from 'sharp'

export async function resizeImage(input: Buffer, width: number, height: number): Promise<Buffer> {
  return sharp(input).resize(width, height).toBuffer()
}

export interface ProcessingProfile {
  maxWidth: number
  maxHeight: number
  format: keyof sharp.FormatEnum
  compressionLevel: number
}

// Contain: scaled to fit entirely within the box, preserving aspect ratio,
// never cropped, never padded, never upscaled beyond the original size.
// See CONTEXT.md's "Contain" glossary entry.
//
// compressionLevel is a single 0-100 dial: passed straight through as
// `quality` for lossy formats (JPEG/WebP/AVIF), and scaled to PNG's 0-9 zlib
// `compressionLevel` (effort, not visual quality — PNG is always lossless).
export async function processImageForProfile(input: Buffer, profile: ProcessingProfile): Promise<Buffer> {
  const pipeline = sharp(input)
    .autoOrient()
    .resize({
      width: profile.maxWidth,
      height: profile.maxHeight,
      fit: 'inside',
      withoutEnlargement: true,
    })

  if (profile.format === 'png') {
    const compressionLevel = Math.round((profile.compressionLevel / 100) * 9)
    return pipeline.png({ compressionLevel }).toBuffer()
  }

  return pipeline.toFormat(profile.format, { quality: profile.compressionLevel }).toBuffer()
}
