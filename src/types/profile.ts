export type ProfileFormat = 'jpeg' | 'png' | 'webp' | 'avif'

export interface Profile {
  id: string
  name: string
  maxWidth: number
  maxHeight: number
  format: ProfileFormat
  compressionLevel: number
}

export type ProfileInput = Omit<Profile, 'id'>

// Keep in sync with server/src/profileValidation.ts's RESERVED_NAMES —
// frontend and backend are separate packages with no shared module, so this
// list is duplicated by necessity. See ticket 03 code-review Comments.
const RESERVED_NAMES = new Set(['custom', 'open'])

export function isReservedProfileName(name: string): boolean {
  return RESERVED_NAMES.has(name.trim().toLowerCase())
}
