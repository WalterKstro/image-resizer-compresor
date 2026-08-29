import { randomUUID } from 'node:crypto'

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

const jobs = new Map<string, Job>()

export function createJob(total: number): Job {
  const job: Job = {
    id: randomUUID(),
    status: 'pending',
    progress: { done: 0, total },
  }
  jobs.set(job.id, job)
  return job
}

export function getJob(jobId: string): Job | undefined {
  return jobs.get(jobId)
}

export function updateJob(jobId: string, patch: Partial<Omit<Job, 'id'>>): void {
  const job = jobs.get(jobId)
  if (!job) return
  Object.assign(job, patch)
}

export function deleteJob(jobId: string): void {
  jobs.delete(jobId)
}
