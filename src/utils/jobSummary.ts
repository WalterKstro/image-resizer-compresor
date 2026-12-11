// What a Job will produce, in the words the Job bar shows before Process.
// The rules follow CONTEXT.md: every image goes through every selected
// Profile; exactly one image × one Profile yields the image itself, anything
// else a ZIP.

import { filenamePrefixError, renderFilename } from '@shared/filenamePrefix'
import type { ProfileFormat } from '../types/profile'

type HasFormat = { format: ProfileFormat }

const plural = (count: number, singular: string, pluralForm = `${singular}s`) =>
  `${count} ${count === 1 ? singular : pluralForm}`

export function outputSummary(imageCount: number, profiles: HasFormat[]): string | null {
  if (imageCount === 0 || profiles.length === 0) return null
  const fileCount = imageCount * profiles.length
  const kind = fileCount === 1 ? profiles[0]!.format.toUpperCase() : 'ZIP'
  return `${plural(imageCount, 'image')} × ${plural(profiles.length, 'Profile')} → ${plural(fileCount, 'file')} · ${kind}`
}

export function submitBlocker(job: {
  imageCount: number
  profileCount: number
  filenamePrefix: string
}): string | null {
  if (job.imageCount === 0) return 'Add images to process.'
  if (job.profileCount === 0) return 'Select at least one Profile.'
  return filenamePrefixError(job.filenamePrefix)
}

// The first output filename for each distinct output format. Padding follows
// the batch size (ADR-0005); jpg stands in until a Profile is selected.
export function filenamePreviews(
  filenamePrefix: string,
  imageCount: number,
  profiles: HasFormat[],
): string[] {
  if (filenamePrefixError(filenamePrefix)) return []
  const formats = profiles.length > 0 ? [...new Set(profiles.map((p) => p.format))] : ['jpeg']
  return formats.map((format) => renderFilename(filenamePrefix, 1, imageCount || 1, format))
}

export { formatBytes } from '@shared/formatBytes'

// HEIC/HEIF is accepted by the server but no mainstream browser decodes it,
// and some browsers report an empty type for it, so check the name too.
const UNPREVIEWABLE = /\.(heic|heif)$/i

export function canPreviewInBrowser(file: File): boolean {
  if (UNPREVIEWABLE.test(file.name)) return false
  if (file.type === 'image/heic' || file.type === 'image/heif') return false
  return file.type.startsWith('image/')
}
