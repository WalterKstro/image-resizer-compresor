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
