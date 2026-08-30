import sharp from 'sharp'

export async function resizeImage(input: Buffer, width: number, height: number): Promise<Buffer> {
  return sharp(input).resize(width, height).toBuffer()
}

// Per-Profile Fit Mode. See CONTEXT.md's "Fit Mode" glossary entry and
// ADR-0007. Note the vocabulary collision with sharp: our Contain is sharp's
// `fit: 'inside'`, our Pad is sharp's `fit: 'contain'`.
export type FitMode = 'contain' | 'cover' | 'pad' | 'stretch'

export const FIT_MODES: readonly FitMode[] = ['contain', 'cover', 'pad', 'stretch']

export interface ProcessingProfile {
  width: number
  height: number
  format: keyof sharp.FormatEnum
  compressionLevel: number
  fit?: FitMode
  // Only meaningful when fit is 'pad'. A hex colour (#rgb / #rrggbb) or the
  // literal 'transparent'. Defaults to '#ffffff'.
  padColor?: string
}

function formatSupportsAlpha(format: keyof sharp.FormatEnum): boolean {
  return format !== 'jpeg'
}

function resolveBackground(profile: ProcessingProfile): sharp.Color {
  const value = profile.padColor ?? '#ffffff'
  if (value.toLowerCase() === 'transparent') {
    // A transparent pad only makes sense where the output can carry alpha;
    // on JPEG it renders white (see CONTEXT.md's "Pad Colour" entry).
    return formatSupportsAlpha(profile.format) ? { r: 0, g: 0, b: 0, alpha: 0 } : '#ffffff'
  }
  return value
}

// Maps a Profile's Fit Mode to sharp resize options.
//
// - Contain: scaled to fit entirely within the box, preserving aspect ratio,
//   never cropped, never padded, never upscaled. Output dimensions vary.
// - Cover: scaled to fill the box, preserving aspect ratio, center-cropping
//   the overflow. Output is exactly width x height. Upscales when needed.
// - Pad: scaled to fit within the box, preserving aspect ratio, then padded
//   with the Pad Colour. Output is exactly width x height. Upscales when needed.
// - Stretch: scaled to exactly width x height, ignoring aspect ratio.
function resizeOptions(profile: ProcessingProfile): sharp.ResizeOptions {
  const base = { width: profile.width, height: profile.height }
  switch (profile.fit ?? 'contain') {
    case 'cover':
      return { ...base, fit: 'cover', position: 'center' }
    case 'pad':
      return { ...base, fit: 'contain', background: resolveBackground(profile) }
    case 'stretch':
      return { ...base, fit: 'fill' }
    case 'contain':
    default:
      return { ...base, fit: 'inside', withoutEnlargement: true }
  }
}

// compressionLevel is a single 0-100 dial: passed straight through as
// `quality` for lossy formats (JPEG/WebP/AVIF), and scaled to PNG's 0-9 zlib
// `compressionLevel` (effort, not visual quality — PNG is always lossless).
export async function processImageForProfile(input: Buffer, profile: ProcessingProfile): Promise<Buffer> {
  const pipeline = sharp(input).autoOrient().resize(resizeOptions(profile))

  if (profile.format === 'png') {
    const compressionLevel = Math.round((profile.compressionLevel / 100) * 9)
    return pipeline.png({ compressionLevel }).toBuffer()
  }

  return pipeline.toFormat(profile.format, { quality: profile.compressionLevel }).toBuffer()
}
