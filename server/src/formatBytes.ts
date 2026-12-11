// Byte counts as a file browser shows them (512 B, 83 KB, 1.2 MB, 38 MB).
// Shared with the frontend through the @shared alias, so limits read the
// same in server errors and in the UI.
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${Math.round(kb)} KB`
  const mb = kb / 1024
  return mb < 10 ? `${mb.toFixed(1)} MB` : `${Math.round(mb)} MB`
}
