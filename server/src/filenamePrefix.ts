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

export function isValidFilenamePrefix(filenamePrefix: unknown): filenamePrefix is string {
  return typeof filenamePrefix === 'string' && filenamePrefix.trim().length > 0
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
