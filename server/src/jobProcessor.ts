import JSZip from 'jszip'
import { processImageForProfile, type ProcessingProfile } from './imageProcessing.js'
import { renderFilename } from './namingPattern.js'
import { updateJob, type Job } from './jobStore.js'
import { scheduleCleanup } from './jobCleanup.js'
import { isOpenProfileEntry } from './profileValidation.js'

const OPEN_PROFILE_FOLDER = 'custom'

export interface NamedProfile extends ProcessingProfile {
  name?: string
}

export interface JobImage {
  buffer: Buffer
  filename: string
}

interface Failure {
  image: string
  profile: string
  reason: string
}

function renderFailuresReport(failures: Failure[]): string {
  return failures.map((f) => `${f.image} / ${f.profile}: ${f.reason}`).join('\n') + '\n'
}

export async function runJob(
  job: Job,
  images: JobImage[],
  profiles: NamedProfile[],
  namingPattern: string,
  retentionMs: number,
): Promise<void> {
  updateJob(job.id, { status: 'processing' })

  try {
    const zip = new JSZip()
    const failures: Failure[] = []
    let done = 0
    const total = images.length * profiles.length

    // Pairs are processed strictly sequentially, not concurrently. Each pair
    // is independent CPU-bound work, so bounded concurrency would improve
    // throughput on large batches — deferred for now (personal single-user
    // tool per ADR-0002; would need progress updates to tolerate out-of-order
    // completion). See ticket 03 code-review Comments.
    for (const profile of profiles) {
      const folderName = isOpenProfileEntry(profile) ? OPEN_PROFILE_FOLDER : profile.name!.trim()
      const folder = zip.folder(folderName)!

      for (const [index, image] of images.entries()) {
        const sequenceNumber = index + 1
        try {
          const output = await processImageForProfile(image.buffer, profile)
          const filename = renderFilename(namingPattern, sequenceNumber, images.length, profile.format)
          folder.file(filename, output)
        } catch (error) {
          failures.push({
            image: image.filename,
            profile: folderName,
            reason: error instanceof Error ? error.message : String(error),
          })
        }
        done++
        updateJob(job.id, { progress: { done, total } })
      }
    }

    if (failures.length > 0) {
      zip.file('_failures.txt', renderFailuresReport(failures))
    }

    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' })
    updateJob(job.id, { status: 'completed', zipBuffer, failureCount: failures.length })
  } catch {
    updateJob(job.id, { status: 'failed' })
  } finally {
    scheduleCleanup(job.id, retentionMs)
  }
}
