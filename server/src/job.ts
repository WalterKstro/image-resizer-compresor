import { randomUUID } from 'node:crypto'
import type { JobResult } from './jobResult.js'

// The Job lifecycle: one module owning the state machine
// (pending → processing → completed | failed | cancelled), the progress counter, and the
// retention timer. Callers get a verb per legal transition instead of an open
// `updateJob(Partial<Job>)`, so an illegal transition can't be written by
// accident. Absorbs the former jobStore + jobCleanup modules.

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled'

export interface JobProgress {
  done: number
  total: number
}

export interface Job {
  id: string
  status: JobStatus
  progress: JobProgress
  result?: JobResult
  failureCount?: number
  // Why the Job failed, when there is a reason worth showing the user.
  error?: string
  // When a finished Job (and its Job Result) is dropped, as an ISO timestamp.
  expiresAt?: string
}

// Retention is decided when the Job is born, so it rides along on the record
// rather than being threaded back through the processor at completion time.
interface JobRecord extends Job {
  retentionMs: number
  // Aborted by cancelJob; the run checks it between image/Profile pairs.
  abort: AbortController
}

const jobs = new Map<string, JobRecord>()

// `cardinality` is the number of image/Profile pairs this Job will process —
// its progress total, computed once by the caller.
export function startJob(cardinality: number, retentionMs: number): Job {
  const job: JobRecord = {
    id: randomUUID(),
    status: 'pending',
    progress: { done: 0, total: cardinality },
    retentionMs,
    abort: new AbortController(),
  }
  jobs.set(job.id, job)
  return job
}

export function getJob(id: string): Job | undefined {
  return jobs.get(id)
}

// The signal a Job's run watches to stop early.
export function cancellationSignal(id: string): AbortSignal | undefined {
  return jobs.get(id)?.abort.signal
}

const isRunning = (job: JobRecord) => job.status === 'pending' || job.status === 'processing'

export function beginProcessing(id: string): void {
  const job = jobs.get(id)
  if (job && isRunning(job)) job.status = 'processing'
}

export function reportProgress(id: string, done: number): void {
  const job = jobs.get(id)
  if (job && isRunning(job)) job.progress = { done, total: job.progress.total }
}

export function completeJob(id: string, result: JobResult, failureCount: number): void {
  const job = jobs.get(id)
  if (!job || !isRunning(job)) return
  job.status = 'completed'
  job.result = result
  job.failureCount = failureCount
  scheduleCleanup(job)
}

export function failJob(id: string, error?: string): void {
  const job = jobs.get(id)
  if (!job || !isRunning(job)) return
  job.status = 'failed'
  job.error = error
  scheduleCleanup(job)
}

// Only a Job still running can be cancelled; false otherwise.
export function cancelJob(id: string): boolean {
  const job = jobs.get(id)
  if (!job || !isRunning(job)) return false
  job.status = 'cancelled'
  job.abort.abort()
  scheduleCleanup(job)
  return true
}

function scheduleCleanup(job: JobRecord): void {
  job.expiresAt = new Date(Date.now() + job.retentionMs).toISOString()
  const timer = setTimeout(() => jobs.delete(job.id), job.retentionMs)
  timer.unref()
}
