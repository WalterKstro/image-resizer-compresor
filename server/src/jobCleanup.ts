import { deleteJob } from './jobStore.js'

export function scheduleCleanup(jobId: string, retentionMs: number): void {
  const timer = setTimeout(() => deleteJob(jobId), retentionMs)
  timer.unref()
}
