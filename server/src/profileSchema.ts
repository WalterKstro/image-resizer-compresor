// The single source of truth for what a Profile's processing configuration is
// and whether one is valid. Framework-free and dependency-free on purpose: the
// server imports it directly, and the frontend imports it through the `@shared`
// alias (see vite.config.ts / tsconfig.app.json). The server owns this file
// because it is the trust boundary — the client mirrors the contract, not the
// other way around.
//
// Not in here: identity (`id` / `name`), localStorage migration, and UI copy
// for the Fit Modes — those stay on their respective sides.

export type FitMode = 'contain' | 'cover' | 'pad' | 'stretch'

// Note the vocabulary collision with sharp, resolved in imageProcessing.ts:
// our Contain is sharp's `fit: 'inside'`, our Pad is sharp's `fit: 'contain'`.
export const FIT_MODES = ['contain', 'cover', 'pad', 'stretch'] as const satisfies readonly FitMode[]

export type ProfileFormat = 'jpeg' | 'png' | 'webp' | 'avif'

export const PROFILE_FORMATS = ['jpeg', 'png', 'webp', 'avif'] as const satisfies readonly ProfileFormat[]

export const DEFAULT_PAD_COLOR = '#ffffff'

// The processing settings shared by a saved Profile and the Open Profile:
// everything except identity. `fit` is optional on the wire — a missing value
// means Contain (see ADR-0007) so a stale client keeps working.
export interface ProfileConfig {
  width: number
  height: number
  fit?: FitMode
  // Only meaningful when fit is 'pad'. A hex colour (#rgb / #rrggbb) or the
  // literal 'transparent'. Defaults to '#ffffff'.
  padColor?: string
  format: ProfileFormat
  compressionLevel: number
}

// Reserved for the Open Profile's output folder — cannot be used as a Profile
// name on either side.
const RESERVED_NAMES = new Set(['custom', 'open'])

export function isReservedProfileName(name: string): boolean {
  return RESERVED_NAMES.has(name.trim().toLowerCase())
}

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

export function isValidPadColor(value: string): boolean {
  return value.toLowerCase() === 'transparent' || HEX_COLOR.test(value)
}

export function isFitMode(value: unknown): value is FitMode {
  return typeof value === 'string' && (FIT_MODES as readonly string[]).includes(value)
}

export function isProfileFormat(value: unknown): value is ProfileFormat {
  return typeof value === 'string' && (PROFILE_FORMATS as readonly string[]).includes(value)
}

function isPositiveInteger(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

// Validates the full config slice: positive integer dimensions, a known Fit
// Mode, a well-formed Pad Colour when Pad is selected, a supported output
// format, and a compression level in range. `fit` is the only optional field
// (a missing value means Contain — ADR-0007). Returns an error message, or
// null when the config is valid. Callers layer their own extra rules on top
// (name rules on the frontend, collection-level rules on the server).
export function validateProfileConfig(config: {
  width?: unknown
  height?: unknown
  fit?: unknown
  padColor?: unknown
  format?: unknown
  compressionLevel?: unknown
}): string | null {
  if (!isPositiveInteger(config.width) || !isPositiveInteger(config.height)) {
    return 'Width and height must be positive whole numbers.'
  }
  if (config.fit !== undefined && !isFitMode(config.fit)) {
    return `Fit Mode must be one of: ${FIT_MODES.join(', ')}.`
  }
  if (config.fit === 'pad' && config.padColor !== undefined && !isValidPadColor(String(config.padColor))) {
    return 'Pad Colour must be a hex colour (e.g. #ffffff) or "transparent".'
  }
  if (!isProfileFormat(config.format)) {
    return `Format must be one of: ${PROFILE_FORMATS.join(', ')}.`
  }
  if (
    typeof config.compressionLevel !== 'number' ||
    !Number.isInteger(config.compressionLevel) ||
    config.compressionLevel < 0 ||
    config.compressionLevel > 100
  ) {
    return 'Compression level must be a whole number from 0 to 100.'
  }
  return null
}

// "Pad Colour only matters for Pad" — drop it otherwise so stored Profiles and
// Job payloads never carry a stale colour. The single copy of this rule.
export function normalizeProfileConfig<T extends ProfileConfig>(config: T): T {
  if (config.fit === 'pad' || config.padColor === undefined) return config
  const { padColor: _dropped, ...rest } = config
  return rest as T
}
