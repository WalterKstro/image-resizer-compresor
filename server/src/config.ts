export interface Limits {
  maxFileCount: number
  maxFileSizeBytes: number
}

const DEFAULT_MAX_FILE_COUNT = 200
const DEFAULT_MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024
const DEFAULT_RETENTION_MS = 60 * 60 * 1000 // 1 hour

export function getDefaultLimits(): Limits {
  return {
    maxFileCount: process.env.MAX_FILE_COUNT ? Number(process.env.MAX_FILE_COUNT) : DEFAULT_MAX_FILE_COUNT,
    maxFileSizeBytes: process.env.MAX_FILE_SIZE_BYTES
      ? Number(process.env.MAX_FILE_SIZE_BYTES)
      : DEFAULT_MAX_FILE_SIZE_BYTES,
  }
}

export function getDefaultRetentionMs(): number {
  return process.env.JOB_RETENTION_MS ? Number(process.env.JOB_RETENTION_MS) : DEFAULT_RETENTION_MS
}
