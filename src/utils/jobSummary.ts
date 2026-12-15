// What a Job will produce, in the words the Job bar shows before Process.
// The rules follow CONTEXT.md: every image goes through every selected
// Profile; exactly one image × one Profile yields the image itself, anything
// else a ZIP.

import { filenamePrefixError, renderFilename } from '@shared/filenamePrefix'
import type { ProfileFormat } from '../types/profile'

type HasFormat = { format: ProfileFormat; originalSize?: true }

const plural = (count: number, singular: string, pluralForm = `${singular}s`) =>
  `${count} ${count === 1 ? singular : pluralForm}`

export function outputSummary(imageCount: number, profiles: HasFormat[]): string | null {
  if (imageCount === 0 || profiles.length === 0) return null
  const fileCount = imageCount * profiles.length
  const kind = fileCount === 1 ? profiles[0]!.format.toUpperCase() : 'ZIP'
  if (profiles[0]!.originalSize) {
    const files = plural(fileCount, profiles[0]!.format.toUpperCase() + ' file')
    return `${plural(imageCount, 'image')} → ${files}${kind === 'ZIP' ? ' · ZIP' : ''}`
  }
  return `${plural(imageCount, 'image')} × ${plural(profiles.length, 'Profile')} → ${plural(fileCount, 'file')} · ${kind}`
}

export function submitBlocker(job: {
  imageCount: number
  profileCount: number
  filenamePrefix: string
  // Selected Profiles' names: each becomes a folder in the ZIP.
  profileNames?: string[]
}): string | null {
  if (job.imageCount === 0) return 'Add images to process.'
  if (job.profileCount === 0) return 'Select at least one Profile.'
  const seen = new Set<string>()
  for (const name of job.profileNames ?? []) {
    const key = name.trim().toLowerCase()
    if (seen.has(key)) {
      return `Two selected Profiles are both called “${name.trim()}”. Rename one in Profiles.`
    }
    seen.add(key)
  }
  return filenamePrefixError(job.filenamePrefix)
}

// The first output path for every selected Profile, as the Job Result will
// hold it: inside the Profile's folder in the ZIP (server/src/jobResult.ts),
// or the file alone for one image × one Profile. Padding follows the batch
// size (ADR-0005); jpg stands in until a Profile is selected.
export function filenamePreviews(
  filenamePrefix: string,
  imageCount: number,
  profiles: Array<HasFormat & { name: string }>,
): string[] {
  if (filenamePrefixError(filenamePrefix)) return []
  const count = imageCount || 1
  if (profiles.length === 0) return [renderFilename(filenamePrefix, 1, count, 'jpeg')]
  const first = (format: ProfileFormat) => renderFilename(filenamePrefix, 1, count, format)
  if (count === 1 && profiles.length === 1) return [first(profiles[0]!.format)]
  return profiles.map((profile) => `${profile.name.trim()}/${first(profile.format)}`)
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
