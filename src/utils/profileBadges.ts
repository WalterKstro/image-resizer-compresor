import { FIT_MODES, type FitMode, type ProfileFormat } from '../types/profile'

const FIT_LABEL = new Map<FitMode, string>(FIT_MODES.map((mode) => [mode.value, mode.label]))

export interface ProfileBadgeSource {
  width: number
  height: number
  fit: FitMode
  format: ProfileFormat
  compressionLevel: number
}

export interface ProfileBadges {
  // Contain has no exact output size (see CONTEXT.md) — mark the box as an
  // upper bound rather than a promise.
  dimensions: string
  format: string
  quality: string
  fit: string
}

export function profileBadges(source: ProfileBadgeSource): ProfileBadges {
  const box = `${source.width}×${source.height}`
  return {
    dimensions: source.fit === 'contain' ? `≤${box}` : box,
    format: source.format.toUpperCase(),
    quality: `q${source.compressionLevel}`,
    fit: FIT_LABEL.get(source.fit) ?? source.fit,
  }
}
