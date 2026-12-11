import type { ProfileConfig } from '../types/profile'
import { fitModeLabel } from './fitModeCopy'

export interface ProfileBadges {
  // Contain has no exact output size (see CONTEXT.md) — mark the box as an
  // upper bound rather than a promise.
  dimensions: string
  format: string
  quality: string
  fit: string
}

export function profileBadges(config: ProfileConfig): ProfileBadges {
  const box = `${config.width}×${config.height}`
  return {
    dimensions: config.fit === 'contain' ? `≤${box}` : box,
    format: config.format.toUpperCase(),
    quality: `q${config.compressionLevel}`,
    fit: fitModeLabel(config.fit),
  }
}

// The full one-line description of a Profile, for the Job bar's chip tooltip.
// Unlike the badges it spells out quality and names the Pad Colour.
export function profileDetails(config: ProfileConfig): string {
  const badges = profileBadges(config)
  const fit = config.fit === 'pad' ? `${badges.fit} ${config.padColor ?? '#ffffff'}` : badges.fit
  // The 0–100 dial is JPEG/WebP/AVIF quality, but PNG compression effort
  // (server/src/imageProcessing.ts).
  const dial =
    config.format === 'png'
      ? `lossless, effort ${config.compressionLevel}`
      : `quality ${config.compressionLevel}`
  return `${badges.dimensions} · ${fit} · ${badges.format} · ${dial}`
}
