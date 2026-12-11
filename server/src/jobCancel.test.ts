import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Server } from 'node:http'
import { createApp } from './app.js'
import { buildJobResult } from './jobResult.js'
import {
  awaitJobEnd,
  buildJobForm,
  pngBuffer,
  pollJobStatus,
  startTestServer,
  submitJob,
} from './testSupport.js'

const profile = (name: string) => ({
  name,
  width: 300,
  height: 300,
  format: 'jpeg' as const,
  compressionLevel: 80,
})

describe('Cancelling a Job', () => {
  let server: Server
  let baseUrl: string

  beforeAll(async () => {
    ;({ server, baseUrl } = await startTestServer(createApp()))
  })

  afterAll(() => {
    server.close()
  })

  it('stops a running Job: it is reported cancelled, never completes, and has nothing to download', async () => {
    const images = await Promise.all(Array.from({ length: 12 }, () => pngBuffer(1200, 1200)))
    const { jobId } = await submitJob(
      baseUrl,
      buildJobForm({
        profiles: [profile('a'), profile('b'), profile('c')],
        filenamePrefix: 'photo_',
        images: images.map((buffer, i) => ({ blob: new Blob([buffer]), filename: `img-${i}.png` })),
      }),
    )

    const response = await fetch(`${baseUrl}/api/jobs/${jobId}`, { method: 'DELETE' })
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ status: 'cancelled' })

    const first = await pollJobStatus(baseUrl, jobId!)
    await new Promise((resolve) => setTimeout(resolve, 300))
    const later = await pollJobStatus(baseUrl, jobId!)

    expect(later.status).toBe('cancelled')
    expect(later.progress.done).toBe(first.progress.done)
    expect(later.progress.done).toBeLessThan(later.progress.total)
    expect((await fetch(`${baseUrl}/api/jobs/${jobId}/download`)).status).toBe(404)
  })

  it('refuses to cancel a Job that already finished', async () => {
    const { jobId } = await submitJob(
      baseUrl,
      buildJobForm({
        profiles: [profile('a')],
        images: [{ blob: new Blob([await pngBuffer(50, 50)]), filename: 'a.png' }],
      }),
    )
    await awaitJobEnd(baseUrl, jobId!)

    const response = await fetch(`${baseUrl}/api/jobs/${jobId}`, { method: 'DELETE' })
    expect(response.status).toBe(409)
    expect((await pollJobStatus(baseUrl, jobId!)).status).toBe('completed')
  })

  it('answers 404 for a Job it does not know', async () => {
    const response = await fetch(`${baseUrl}/api/jobs/nope`, { method: 'DELETE' })
    expect(response.status).toBe(404)
  })
})

describe('buildJobResult cancellation', () => {
  it('stops before the next image/Profile pair once its signal is aborted', async () => {
    const images = await Promise.all(
      Array.from({ length: 3 }, async (_, i) => ({
        buffer: await pngBuffer(50, 50),
        filename: `${i}.png`,
      })),
    )
    const controller = new AbortController()
    const progress: number[] = []

    await expect(
      buildJobResult(
        images,
        [profile('a'), profile('b')],
        'x_',
        (done) => {
          progress.push(done)
          if (done === 2) controller.abort()
        },
        controller.signal,
      ),
    ).rejects.toThrow(/cancelled/i)

    expect(progress).toEqual([1, 2])
  })
})
