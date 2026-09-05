import JSZip from 'jszip'
import { processImageForProfile } from './imageProcessing.js'
import type { ProfileConfig } from './profileSchema.js'
import { renderFilename } from './namingPattern.js'

// The pure core of a Job run: images + Profiles + Naming Pattern in, a ZIP
// buffer and a failures list out. No Job store, no HTTP, no timers — so a test
// exercises the fan-out, folder naming, and _failures.txt through one call.
// jobProcessor.ts threads the result into the Job lifecycle.

const OPEN_PROFILE_FOLDER = 'custom'

export interface NamedProfile extends ProfileConfig {
  name?: string
}

export interface JobImage {
  buffer: Buffer
  filename: string
}

export interface Failure {
  image: string
  profile: string
  reason: string
}

export interface JobArchive {
  zip: Buffer
  failures: Failure[]
}

// A Profile entry with no name, or a name that's empty/whitespace-only, is the
// Open Profile — filed under the `custom` folder rather than a named one.
export function isOpenProfileEntry(profile: NamedProfile): boolean {
  return !profile.name || profile.name.trim().length === 0
}

function renderFailuresReport(failures: Failure[]): string {
  return failures.map((f) => `${f.image} / ${f.profile}: ${f.reason}`).join('\n') + '\n'
}

export async function buildJobArchive(
  images: JobImage[],
  profiles: NamedProfile[],
  namingPattern: string,
  onProgress: (done: number) => void = () => {},
): Promise<JobArchive> {
  const zip = new JSZip()
  const failures: Failure[] = []
  let done = 0

  // Pairs are processed strictly sequentially, not concurrently. Each pair is
  // independent CPU-bound work, so bounded concurrency would improve throughput
  // on large batches — deferred for now (personal single-user tool per
  // ADR-0002; would need progress updates to tolerate out-of-order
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
      onProgress(done)
    }
  }

  if (failures.length > 0) {
    zip.file('_failures.txt', renderFailuresReport(failures))
  }

  const buffer = await zip.generateAsync({ type: 'nodebuffer' })
  return { zip: buffer, failures }
}
