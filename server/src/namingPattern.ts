// Shared with the frontend through the @shared alias (see ADR-0008): the
// client checks the pattern before submitting, the server enforces it.
export const SEQUENTIAL_TOKEN = '[sequential]'

const EXTENSION_BY_FORMAT: Record<string, string> = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
  avif: 'avif',
}

export function isValidNamingPattern(namingPattern: unknown): namingPattern is string {
  return typeof namingPattern === 'string' && namingPattern.includes(SEQUENTIAL_TOKEN)
}

export function renderFilename(
  namingPattern: string,
  sequenceNumber: number,
  batchSize: number,
  format: string,
): string {
  const digits = String(batchSize).length
  const padded = String(sequenceNumber).padStart(digits, '0')
  const extension = EXTENSION_BY_FORMAT[format] ?? format
  return `${namingPattern.replace(SEQUENTIAL_TOKEN, padded)}.${extension}`
}
