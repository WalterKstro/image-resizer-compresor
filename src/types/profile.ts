// The frontend's single import surface for the Profile schema. The contract
// itself — types, Fit Modes, Pad Colour and reserved-name rules, config
// validation and normalization — lives in server/src/profileSchema.ts (the
// server is the trust boundary) and is re-exported here through the @shared
// alias. This file adds only the frontend-only identity layer and form
// factories. UI copy for the Fit Modes is in ../utils/fitModeCopy.

import type { ProfileConfig as WireProfileConfig, FitMode } from '@shared/profileSchema'
import { DEFAULT_PAD_COLOR } from '@shared/profileSchema'

export type { FitMode, ProfileFormat } from '@shared/profileSchema'
export {
  FIT_MODES,
  PROFILE_FORMATS,
  DEFAULT_PAD_COLOR,
  isReservedProfileName,
  isValidPadColor,
  isFitMode,
  isProfileFormat,
  validateProfileConfig,
  normalizeProfileConfig,
} from '@shared/profileSchema'

// The processing settings shared by a saved Profile and the Open Profile.
// A frontend Profile always carries an explicit Fit Mode (emptyProfileConfig
// and the localStorage migration guarantee it), so it is required here even
// though the wire type allows it to be absent.
export type ProfileConfig = WireProfileConfig & { fit: FitMode }

export interface Profile extends ProfileConfig {
  id: string
  name: string
}

export type ProfileInput = Omit<Profile, 'id'>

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
