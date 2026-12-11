// Shared with the frontend through the @shared alias (see ADR-0008): the
// client checks the prefix before submitting, the server enforces it.
//
// The output filename is `<prefix><sequence number>.<ext>`. The sequence
// number is appended automatically — there is no placeholder token (ADR-0005).

const EXTENSION_BY_FORMAT: Record<string, string> = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
  avif: 'avif',
}

// Characters no output filename may hold: path separators would create
// folders inside the ZIP (or escape it), and the rest are reserved on Windows,
// where the ZIP may be unpacked. Control characters are refused too.
const FORBIDDEN_CHARACTERS = /[/\\:*?"<>|]/
const hasControlCharacter = (text: string) => [...text].some((char) => char.charCodeAt(0) < 0x20)

// Why a Filename Prefix can't be used, in words shown to the user, or null
// when it can.
export function filenamePrefixError(filenamePrefix: unknown): string | null {
  if (typeof filenamePrefix !== 'string' || filenamePrefix.trim().length === 0) {
    return 'Type a filename prefix.'
  }
  if (FORBIDDEN_CHARACTERS.test(filenamePrefix) || hasControlCharacter(filenamePrefix)) {
    return 'The filename prefix can’t contain / \\ : * ? " < > |'
  }
  return null
}

// A Profile's name becomes its folder inside the ZIP (jobResult.ts), so it
// follows the same rule as the prefix, and can't be "." or "..".
export function profileNameError(name: unknown): string | null {
  if (typeof name !== 'string' || name.trim().length === 0) return 'Give the Profile a name.'
  if (FORBIDDEN_CHARACTERS.test(name) || hasControlCharacter(name)) {
    return 'A Profile name can’t contain / \\ : * ? " < > |'
  }
  if (name.trim() === '.' || name.trim() === '..') return 'A Profile name can’t be “.” or “..”.'
  return null
}

export function isValidFilenamePrefix(filenamePrefix: unknown): filenamePrefix is string {
  return filenamePrefixError(filenamePrefix) === null
}

export function renderFilename(
  filenamePrefix: string,
  sequenceNumber: number,
  batchSize: number,
  format: string,
): string {
  const digits = String(batchSize).length
  const padded = String(sequenceNumber).padStart(digits, '0')
  const extension = EXTENSION_BY_FORMAT[format] ?? format
  return `${filenamePrefix.trim()}${padded}.${extension}`
}

// The ZIP Job Result is named after the prefix with its trailing separators
// (`_`, `-`, `.`, spaces) dropped: `banner_event_` → `banner_event.zip`. A prefix
// made only of separators would leave nothing, so it is then used as-is.
export function renderZipFilename(filenamePrefix: string): string {
  const trimmed = filenamePrefix.trim()
  const base = trimmed.replace(/[_\-. ]+$/, '')
  return `${base || trimmed}.zip`
}
