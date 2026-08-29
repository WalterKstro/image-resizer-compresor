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
  namingPattern?: string
  profiles?: unknown
  images?: { blob: Blob; filename: string }[]
}

export function buildJobForm(overrides: JobFormOverrides = {}): FormData {
  const form = new FormData()
  form.append(
    'profiles',
    JSON.stringify(
      overrides.profiles ??
        [{ name: 'thumbnail', maxWidth: 50, maxHeight: 50, format: 'jpeg', compressionLevel: 80 }],
    ),
  )
  form.append('namingPattern', overrides.namingPattern ?? 'banner_event_[sequential]')
  const images = overrides.images ?? [{ blob: new Blob([new Uint8Array([0])]), filename: 'photo.jpg' }]
  for (const image of images) {
    form.append('images', image.blob, image.filename)
  }
  return form
}

export async function submitJob(baseUrl: string, form: FormData): Promise<{ status: number; jobId?: string }> {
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
  }
}

export async function submitAndAwaitJob(baseUrl: string, form: FormData): Promise<JSZip> {
  const { status, jobId } = await submitJob(baseUrl, form)
  if (status !== 202 || !jobId) {
    throw new Error(`expected Job submission to succeed with 202, got ${status}`)
  }

  let jobStatus: string
  do {
    const body = await pollJobStatus(baseUrl, jobId)
    jobStatus = body.status
    if (jobStatus !== 'completed' && jobStatus !== 'failed') {
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
  } while (jobStatus !== 'completed' && jobStatus !== 'failed')

  if (jobStatus === 'failed') {
    throw new Error('expected Job to complete, but it failed')
  }

  const downloadResponse = await fetch(`${baseUrl}/api/jobs/${jobId}/download`)
  const zipBuffer = Buffer.from(await downloadResponse.arrayBuffer())
  return JSZip.loadAsync(zipBuffer)
}

export async function pngBuffer(
  width: number,
  height: number,
  background: { r: number; g: number; b: number } = { r: 255, g: 0, b: 0 },
): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background } }).png().toBuffer()
}
