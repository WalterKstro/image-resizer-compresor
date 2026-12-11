import { buildJobResult, type JobImage, type NamedProfile } from './jobResult.js'
import {
  beginProcessing,
  cancellationSignal,
  completeJob,
  failJob,
  reportProgress,
  type Job,
} from './job.js'

export type { JobImage, NamedProfile } from './jobResult.js'

// Glue: run the pure Job Result build (jobResult.ts) and thread its result and
// progress into the Job lifecycle (job.ts). No image logic, no store internals.
export async function runJob(
  job: Job,
  images: JobImage[],
  profiles: NamedProfile[],
  filenamePrefix: string,
): Promise<void> {
  beginProcessing(job.id)

  try {
    const { result, failures } = await buildJobResult(
      images,
      profiles,
      filenamePrefix,
      (done) => reportProgress(job.id, done),
      cancellationSignal(job.id),
    )
    if (result) {
      completeJob(job.id, result, failures.length)
    } else {
      // A one-image, one-Profile Job whose only pair failed: nothing to download.
      failJob(job.id, failures[0]?.reason)
    }
  } catch {
    // A cancelled Job is already marked so; failJob leaves it alone.
    failJob(job.id)
  }
}
