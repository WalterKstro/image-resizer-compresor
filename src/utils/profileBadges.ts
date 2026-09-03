import { FIT_MODES, type FitMode, type ProfileConfig } from '../types/profile'

const FIT_LABEL = new Map<FitMode, string>(FIT_MODES.map((mode) => [mode.value, mode.label]))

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
    fit: FIT_LABEL.get(config.fit) ?? config.fit,
  }
}
