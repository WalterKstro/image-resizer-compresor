import JSZip from 'jszip'
import { processImageForProfile } from './imageProcessing.js'
import type { ConversionConfig, ProfileConfig } from './profileSchema.js'
import { renderFilename, renderZipFilename } from './filenamePrefix.js'

// The pure core of a Job run: images + Profiles + Filename Prefix in, the Job
// Result and a failures list out. No Job store, no HTTP, no timers — so a test
// exercises the fan-out, folder naming, and _failures.txt through one call.
// jobProcessor.ts threads the result into the Job lifecycle.
//
// The Job Result is the output image itself when the Job is exactly one image
// against one Profile (ticket 14); otherwise it is a ZIP of every output.

export type NamedProfile = (ProfileConfig | ConversionConfig) & { name: string }

export interface JobImage {
  buffer: Buffer
  filename: string
}

export interface Failure {
  image: string
  profile: string
  reason: string
}

// One downloadable file: what the download endpoint serves as-is.
export interface JobResult {
  buffer: Buffer
  filename: string
  contentType: string
}

export interface JobRun {
  // null when a one-image, one-Profile Job's only pair failed: nothing to download.
  result: JobResult | null
  failures: Failure[]
}

const CONTENT_TYPE_BY_FORMAT: Record<string, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
}

function renderFailuresReport(failures: Failure[]): string {
  return failures.map((f) => `${f.image} / ${f.profile}: ${f.reason}`).join('\n') + '\n'
}

export class JobCancelledError extends Error {
  constructor() {
    super('Job cancelled')
    this.name = 'JobCancelledError'
  }
}

// `signal`: checked before every image/Profile pair; once aborted the build
// stops there and rejects with JobCancelledError.
export async function buildJobResult(
  images: JobImage[],
  profiles: NamedProfile[],
  filenamePrefix: string,
  onProgress: (done: number) => void = () => {},
  signal?: AbortSignal,
): Promise<JobRun> {
  const checkCancelled = () => {
    if (signal?.aborted) throw new JobCancelledError()
  }
  checkCancelled()

  if (images.length === 1 && profiles.length === 1) {
    return buildSingleFileResult(images[0]!, profiles[0]!, filenamePrefix, onProgress)
  }

  const zip = new JSZip()
  const failures: Failure[] = []
  let done = 0

  // Pairs are processed strictly sequentially, not concurrently. Each pair is
  // independent CPU-bound work, so bounded concurrency would improve throughput
  // on large batches — deferred for now (personal single-user tool per
  // ADR-0002; would need progress updates to tolerate out-of-order
  // completion). See ticket 03 code-review Comments.
  for (const profile of profiles) {
    const folderName = profile.name.trim()
    const folder = zip.folder(folderName)!

    for (const [index, image] of images.entries()) {
      checkCancelled()
      const sequenceNumber = index + 1
      const outcome = await processPair(image, profile)
      if ('failure' in outcome) {
        failures.push(outcome.failure)
      } else {
        const filename = renderFilename(
          filenamePrefix,
          sequenceNumber,
          images.length,
          profile.format,
        )
        folder.file(filename, outcome.output)
      }
      done++
      onProgress(done)
    }
  }

  if (failures.length > 0) {
    zip.file('_failures.txt', renderFailuresReport(failures))
  }

  const buffer = await zip.generateAsync({ type: 'nodebuffer' })
  return {
    result: { buffer, filename: renderZipFilename(filenamePrefix), contentType: 'application/zip' },
    failures,
  }
}

async function processPair(
  image: JobImage,
  profile: NamedProfile,
): Promise<{ output: Buffer } | { failure: Failure }> {
  try {
    return { output: await processImageForProfile(image.buffer, profile) }
  } catch (error) {
    return {
      failure: {
        image: image.filename,
        profile: profile.name.trim(),
        reason: error instanceof Error ? error.message : String(error),
      },
    }
  }
}

async function buildSingleFileResult(
  image: JobImage,
  profile: NamedProfile,
  filenamePrefix: string,
  onProgress: (done: number) => void,
): Promise<JobRun> {
  const outcome = await processPair(image, profile)
  onProgress(1)
  if ('failure' in outcome) {
    return { result: null, failures: [outcome.failure] }
  }
  return {
    result: {
      buffer: outcome.output,
      filename: renderFilename(filenamePrefix, 1, 1, profile.format),
      contentType: CONTENT_TYPE_BY_FORMAT[profile.format] ?? 'application/octet-stream',
    },
    failures: [],
  }
}
