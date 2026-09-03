export type ProfileFormat = 'jpeg' | 'png' | 'webp' | 'avif'

// Per-Profile Fit Mode. Keep in sync with server/src/imageProcessing.ts's
// FitMode. See CONTEXT.md's "Fit Mode" glossary entry and ADR-0007.
export type FitMode = 'contain' | 'cover' | 'pad' | 'stretch'

export const FIT_MODES: { value: FitMode; label: string; hint: string }[] = [
  { value: 'contain', label: 'Contain', hint: 'Fit within width×height, keep aspect, never crop/pad/upscale' },
  { value: 'cover', label: 'Cover', hint: 'Exactly width×height, fill and center-crop' },
  { value: 'pad', label: 'Pad', hint: 'Exactly width×height, fit and pad with a background colour' },
  { value: 'stretch', label: 'Stretch', hint: 'Exactly width×height, distort to fit' },
]

export const DEFAULT_PAD_COLOR = '#ffffff'

export interface Profile {
  id: string
  name: string
  width: number
  height: number
  fit: FitMode
  padColor?: string
  format: ProfileFormat
  compressionLevel: number
}

export type ProfileInput = Omit<Profile, 'id'>

// The processing settings shared by a saved Profile and the Open Profile —
// everything except identity (`id`, `name`). Rendered by ProfileFields.vue.
export type ProfileConfig = Omit<ProfileInput, 'name'>

export function emptyProfileConfig(): ProfileConfig {
  return {
    width: 1920,
    height: 1080,
    fit: 'contain',
    padColor: DEFAULT_PAD_COLOR,
    format: 'jpeg',
    compressionLevel: 80,
  }
}

// The ProfileConfig slice of a saved Profile / Profile input, with a Pad Colour
// always present so the form has something to bind while Pad isn't selected.
export function profileConfigFrom(source: ProfileConfig): ProfileConfig {
  return {
    width: source.width,
    height: source.height,
    fit: source.fit,
    padColor: source.padColor ?? DEFAULT_PAD_COLOR,
    format: source.format,
    compressionLevel: source.compressionLevel,
  }
}

export const PROFILE_FORMATS: ProfileFormat[] = ['jpeg', 'png', 'webp', 'avif']

// Keep in sync with server/src/profileValidation.ts's RESERVED_NAMES —
// frontend and backend are separate packages with no shared module, so this
// list is duplicated by necessity. See ticket 03 code-review Comments.
const RESERVED_NAMES = new Set(['custom', 'open'])

export function isReservedProfileName(name: string): boolean {
  return RESERVED_NAMES.has(name.trim().toLowerCase())
}

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

export function isValidPadColor(value: string): boolean {
  return value.toLowerCase() === 'transparent' || HEX_COLOR.test(value)
}
