import type { FitMode } from '../types/profile'

// UI copy for the Fit Modes: the human label and the one-line hint shown under
// the Fit Mode <Select>. Kept out of the shared schema
// (server/src/profileSchema.ts) because this is presentation, not contract —
// the server never needs it.

export interface FitModeCopy {
  value: FitMode
  label: string
  hint: string
}

export const FIT_MODE_OPTIONS: FitModeCopy[] = [
  { value: 'contain', label: 'Contain', hint: 'Fit within width×height, keep aspect, never crop/pad/upscale' },
  { value: 'cover', label: 'Cover', hint: 'Exactly width×height, fill and center-crop' },
  { value: 'pad', label: 'Pad', hint: 'Exactly width×height, fit and pad with a background colour' },
  { value: 'stretch', label: 'Stretch', hint: 'Exactly width×height, distort to fit' },
]

const FIT_LABEL = new Map<FitMode, string>(FIT_MODE_OPTIONS.map((mode) => [mode.value, mode.label]))

export function fitModeLabel(fit: FitMode): string {
  return FIT_LABEL.get(fit) ?? fit
}
