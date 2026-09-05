import { randomUUID } from 'node:crypto'

// The Job lifecycle: one module owning the state machine
// (pending → processing → completed | failed), the progress counter, and the
// retention timer. Callers get a verb per legal transition instead of an open
// `updateJob(Partial<Job>)`, so an illegal transition can't be written by
// accident. Absorbs the former jobStore + jobCleanup modules.

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed'

export interface JobProgress {
  done: number
  total: number
}

export interface Job {
  id: string
  status: JobStatus
  progress: JobProgress
  zipBuffer?: Buffer
  failureCount?: number
}

// Retention is decided when the Job is born, so it rides along on the record
// rather than being threaded back through the processor at completion time.
interface JobRecord extends Job {
  retentionMs: number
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
  }
  jobs.set(job.id, job)
  return job
}

export function getJob(id: string): Job | undefined {
  return jobs.get(id)
}

export function beginProcessing(id: string): void {
  const job = jobs.get(id)
  if (job) job.status = 'processing'
}

export function reportProgress(id: string, done: number): void {
  const job = jobs.get(id)
  if (job) job.progress = { done, total: job.progress.total }
}

export function completeJob(id: string, zipBuffer: Buffer, failureCount: number): void {
  const job = jobs.get(id)
  if (!job) return
  job.status = 'completed'
  job.zipBuffer = zipBuffer
  job.failureCount = failureCount
  scheduleCleanup(job)
}

export function failJob(id: string): void {
  const job = jobs.get(id)
  if (!job) return
  job.status = 'failed'
  scheduleCleanup(job)
}

function scheduleCleanup(job: JobRecord): void {
  const timer = setTimeout(() => jobs.delete(job.id), job.retentionMs)
  timer.unref()
}
