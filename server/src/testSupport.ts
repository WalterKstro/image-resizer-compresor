import type { Server } from 'node:http'
import type { Express } from 'express'
import sharp from 'sharp'
import JSZip from 'jszip'

export async function startTestServer(app: Express): Promise<{ baseUrl: string; server: Server }> {
  const server = app.listen(0)
  await new Promise<void>((resolve) => server.once('listening', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') {
    throw new Error('expected server to bind to a TCP port')
  }
  return { baseUrl: `http://127.0.0.1:${address.port}`, server }
}

export interface JobFormOverrides {
  filenamePrefix?: string
  profiles?: unknown
  images?: { blob: Blob; filename: string }[]
}

export function buildJobForm(overrides: JobFormOverrides = {}): FormData {
  const form = new FormData()
  form.append(
    'profiles',
    JSON.stringify(
      overrides.profiles ?? [
        { name: 'thumbnail', width: 50, height: 50, format: 'jpeg', compressionLevel: 80 },
      ],
    ),
  )
  form.append('filenamePrefix', overrides.filenamePrefix ?? 'banner_event_')
  const images = overrides.images ?? [
    { blob: new Blob([new Uint8Array([0])]), filename: 'photo.jpg' },
  ]
  for (const image of images) {
    form.append('images', image.blob, image.filename)
  }
  return form
}

export async function submitJob(
  baseUrl: string,
  form: FormData,
): Promise<{ status: number; jobId?: string }> {
  const response = await fetch(`${baseUrl}/api/jobs`, { method: 'POST', body: form })
  if (response.status !== 202) return { status: response.status }
  const body = (await response.json()) as { jobId: string }
  return { status: response.status, jobId: body.jobId }
}

export async function pollJobStatus(baseUrl: string, jobId: string) {
  const response = await fetch(`${baseUrl}/api/jobs/${jobId}`)
  return { httpStatus: response.status, ...(await response.json()) } as {
    httpStatus: number
    status: string
    progress: { done: number; total: number }
    failureCount?: number
    error?: string
  }
}

// Polls until the Job reaches a terminal state and returns that final status.
export async function awaitJobEnd(baseUrl: string, jobId: string) {
  let body: Awaited<ReturnType<typeof pollJobStatus>>
  do {
    body = await pollJobStatus(baseUrl, jobId)
    if (!['completed', 'failed', 'cancelled'].includes(body.status)) {
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
  } while (!['completed', 'failed', 'cancelled'].includes(body.status))
  return body
}

export interface DownloadedJobResult {
  contentType: string | null
  filename: string | null
  buffer: Buffer
}

// Submits a Job, waits for it to complete, and downloads its Job Result as
// served: the output image itself for one image × one Profile, else a ZIP.
export async function submitAndAwaitResult(
  baseUrl: string,
  form: FormData,
): Promise<DownloadedJobResult> {
  const { status, jobId } = await submitJob(baseUrl, form)
  if (status !== 202 || !jobId) {
    throw new Error(`expected Job submission to succeed with 202, got ${status}`)
  }

  const final = await awaitJobEnd(baseUrl, jobId)
  if (final.status === 'failed') {
    throw new Error(`expected Job to complete, but it failed: ${final.error}`)
  }

  const response = await fetch(`${baseUrl}/api/jobs/${jobId}/download`)
  const disposition = response.headers.get('content-disposition')
  return {
    contentType: response.headers.get('content-type'),
    filename: disposition?.match(/filename="([^"]+)"/)?.[1] ?? null,
    buffer: Buffer.from(await response.arrayBuffer()),
  }
}

// For Jobs whose Job Result is a ZIP (more than one image × Profile pair).
export async function submitAndAwaitJob(baseUrl: string, form: FormData): Promise<JSZip> {
  const result = await submitAndAwaitResult(baseUrl, form)
  if (result.contentType !== 'application/zip') {
    throw new Error(`expected a ZIP Job Result, got ${result.contentType}`)
  }
  return JSZip.loadAsync(result.buffer)
}

export async function pngBuffer(
  width: number,
  height: number,
  background: { r: number; g: number; b: number } = { r: 255, g: 0, b: 0 },
): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background } })
    .png()
    .toBuffer()
}
