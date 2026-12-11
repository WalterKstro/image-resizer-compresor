import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Server } from 'node:http'
import { createApp } from './app.js'
import { buildJobForm, pngBuffer, pollJobStatus, startTestServer, submitAndAwaitJob, submitJob } from './testSupport.js'

let server: Server
let baseUrl: string

beforeAll(async () => {
  ;({ server, baseUrl } = await startTestServer(createApp()))
})

afterAll(() => {
  server.close()
})

describe('Partial failure handling', () => {
  it('continues processing the rest of the batch and reports a corrupt file in _failures.txt', async () => {
    const goodImage = await pngBuffer(40, 20)
    const corruptImage = Buffer.from('this is not a valid image file')

    const zip = await submitAndAwaitJob(
      baseUrl,
      buildJobForm({
        profiles: [{ name: 'thumbnail', width: 50, height: 50, format: 'jpeg', compressionLevel: 80 }],
        filenamePrefix: 'photo_',
        images: [
          { blob: new Blob([goodImage]), filename: 'good.png' },
          { blob: new Blob([corruptImage]), filename: 'broken.png' },
        ],
      }),
    )

    expect(zip.file('thumbnail/photo_1.jpg')).not.toBeNull()
    expect(zip.file('thumbnail/photo_2.jpg')).toBeNull()

    const failuresEntry = zip.file('_failures.txt')
    expect(failuresEntry).not.toBeNull()
    const failuresText = await failuresEntry!.async('text')
    expect(failuresText).toContain('broken.png')
    expect(failuresText).toContain('thumbnail')
  })

  it('reports failureCount on the completed Job status so the UI can surface it without downloading the ZIP', async () => {
    const goodImage = await pngBuffer(40, 20)
    const corruptImage = Buffer.from('this is not a valid image file')

    const { status, jobId } = await submitJob(
      baseUrl,
      buildJobForm({
        profiles: [{ name: 'thumbnail', width: 50, height: 50, format: 'jpeg', compressionLevel: 80 }],
        filenamePrefix: 'photo_',
        images: [
          { blob: new Blob([goodImage]), filename: 'good.png' },
          { blob: new Blob([corruptImage]), filename: 'broken.png' },
        ],
      }),
    )
    expect(status).toBe(202)

    let body: Awaited<ReturnType<typeof pollJobStatus>>
    do {
      body = await pollJobStatus(baseUrl, jobId!)
      if (body.status !== 'completed') await new Promise((resolve) => setTimeout(resolve, 5))
    } while (body.status !== 'completed')

    expect(body.failureCount).toBe(1)
  })

  it('reports failureCount 0 on a fully successful Job', async () => {
    const goodImage = await pngBuffer(40, 20)
    const { status, jobId } = await submitJob(
      baseUrl,
      buildJobForm({
        profiles: [{ name: 'thumbnail', width: 50, height: 50, format: 'jpeg', compressionLevel: 80 }],
        images: [{ blob: new Blob([goodImage]), filename: 'good.png' }],
      }),
    )
    expect(status).toBe(202)

    let body: Awaited<ReturnType<typeof pollJobStatus>>
    do {
      body = await pollJobStatus(baseUrl, jobId!)
      if (body.status !== 'completed') await new Promise((resolve) => setTimeout(resolve, 5))
    } while (body.status !== 'completed')

    expect(body.failureCount).toBe(0)
  })
})

describe('Soft limits (small configured limits)', () => {
  let limitedServer: Server
  let limitedBaseUrl: string

  beforeAll(async () => {
    ;({ server: limitedServer, baseUrl: limitedBaseUrl } = await startTestServer(
      createApp({ limits: { maxFileCount: 2, maxFileSizeBytes: 1024 } }),
    ))
  })

  afterAll(() => {
    limitedServer.close()
  })

  it('rejects a batch exceeding the configured file-count limit', async () => {
    const image = await pngBuffer(10, 10)
    const response = await fetch(`${limitedBaseUrl}/api/jobs`, {
      method: 'POST',
      body: buildJobForm({
        images: [
          { blob: new Blob([image]), filename: 'a.png' },
          { blob: new Blob([image]), filename: 'b.png' },
          { blob: new Blob([image]), filename: 'c.png' },
        ],
      }),
    })

    expect(response.status).toBe(400)
    expect(((await response.json()) as { error: string }).error).toBe(
      'Too many images: this server accepts up to 2 per Job.',
    )
  })

  it('rejects a batch with a file exceeding the configured per-file size limit', async () => {
    const oversized = Buffer.alloc(2048, 1)
    const response = await fetch(`${limitedBaseUrl}/api/jobs`, {
      method: 'POST',
      body: buildJobForm({
        images: [{ blob: new Blob([oversized]), filename: 'huge.png' }],
      }),
    })

    expect(response.status).toBe(400)
    expect(((await response.json()) as { error: string }).error).toBe(
      'An image is larger than this server’s limit of 1 KB per image.',
    )
  })
})
