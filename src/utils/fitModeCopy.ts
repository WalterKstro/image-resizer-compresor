import type { FitMode } from '../types/profile'

// UI copy for the Fit Modes: the human label and the one-line hint shown under
// the Fit Mode selector. Kept out of the shared schema
// (server/src/profileSchema.ts) because this is presentation, not contract —
// the server never needs it.

export interface FitModeCopy {
  value: FitMode
  label: string
  hint: string
}

export const FIT_MODE_OPTIONS: FitModeCopy[] = [
  {
    value: 'contain',
    label: 'Contain',
    hint: 'Shrinks to fit inside the box, keeping its shape. Never crops, pads or enlarges.',
  },
  {
    value: 'cover',
    label: 'Cover',
    hint: 'Exactly this size: fills the box and crops the overflow from the centre.',
  },
  {
    value: 'pad',
    label: 'Pad',
    hint: 'Exactly this size: fits inside and fills the rest with the Pad Colour.',
  },
  {
    value: 'stretch',
    label: 'Stretch',
    hint: 'Exactly this size: stretches the image to fill, distorting its shape.',
  },
]

const FIT_LABEL = new Map<FitMode, string>(FIT_MODE_OPTIONS.map((mode) => [mode.value, mode.label]))

export function fitModeLabel(fit: FitMode): string {
  return FIT_LABEL.get(fit) ?? fit
}
