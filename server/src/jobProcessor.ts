import { buildJobArchive, type JobImage, type NamedProfile } from './jobArchive.js'
import { beginProcessing, completeJob, failJob, reportProgress, type Job } from './job.js'

export type { JobImage, NamedProfile } from './jobArchive.js'

// Glue: run the pure archive build (jobArchive.ts) and thread its result and
// progress into the Job lifecycle (job.ts). No image logic, no store internals.
export async function runJob(
  job: Job,
  images: JobImage[],
  profiles: NamedProfile[],
  filenamePrefix: string,
): Promise<void> {
  beginProcessing(job.id)

  try {
    const { zip, failures } = await buildJobArchive(images, profiles, filenamePrefix, (done) =>
      reportProgress(job.id, done),
    )
    completeJob(job.id, zip, failures.length)
  } catch {
    failJob(job.id)
  }
}
