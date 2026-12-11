import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Server } from 'node:http'
import { createApp } from './app.js'
import { buildJobForm, pngBuffer, startTestServer, submitJob, pollJobStatus } from './testSupport.js'

describe('Job progress reporting', () => {
  let server: Server
  let baseUrl: string

  beforeAll(async () => {
    ;({ server, baseUrl } = await startTestServer(createApp()))
  })

  afterAll(() => {
    server.close()
  })

  it('reports done/total progress that increases monotonically toward completion', async () => {
    const images = await Promise.all(Array.from({ length: 8 }, () => pngBuffer(400, 400)))
    const profiles = [
      { name: 'a', width: 300, height: 300, format: 'jpeg' as const, compressionLevel: 80 },
      { name: 'b', width: 300, height: 300, format: 'jpeg' as const, compressionLevel: 80 },
      { name: 'c', width: 300, height: 300, format: 'jpeg' as const, compressionLevel: 80 },
    ]

    const { status, jobId } = await submitJob(
      baseUrl,
      buildJobForm({
        profiles,
        filenamePrefix: 'photo_',
        images: images.map((buffer, i) => ({ blob: new Blob([buffer]), filename: `img-${i}.png` })),
      }),
    )
    expect(status).toBe(202)

    const readings: { done: number; total: number }[] = []
    let jobStatus = 'pending'
    for (let i = 0; i < 5000 && jobStatus !== 'completed' && jobStatus !== 'failed'; i++) {
      const body = await pollJobStatus(baseUrl, jobId!)
      jobStatus = body.status
      readings.push(body.progress)
    }

    expect(jobStatus).toBe('completed')
    expect(readings[0]!.total).toBe(images.length * profiles.length)

    for (let i = 1; i < readings.length; i++) {
      expect(readings[i]!.done).toBeGreaterThanOrEqual(readings[i - 1]!.done)
    }

    expect(readings.some((r) => r.done < r.total)).toBe(true)
    expect(readings[readings.length - 1]!.done).toBe(readings[readings.length - 1]!.total)
  })
})

describe('Job result retention', () => {
  it('tells the client until when a finished Job Result stays downloadable', async () => {
    const retentionMs = 60_000
    const { server, baseUrl } = await startTestServer(createApp({ retentionMs }))

    try {
      const image = await pngBuffer(10, 10)
      const { jobId } = await submitJob(
        baseUrl,
        buildJobForm({ images: [{ blob: new Blob([image]), filename: 'a.png' }] }),
      )

      let body = await pollJobStatus(baseUrl, jobId!)
      while (body.status !== 'completed') body = await pollJobStatus(baseUrl, jobId!)

      const expiresAt = Date.parse((body as { expiresAt?: string }).expiresAt ?? '')
      expect(expiresAt - Date.now()).toBeGreaterThan(retentionMs - 5_000)
      expect(expiresAt - Date.now()).toBeLessThanOrEqual(retentionMs)
    } finally {
      server.close()
    }
  })

  it('makes results unavailable after the configured retention window elapses', async () => {
    const { server, baseUrl } = await startTestServer(createApp({ retentionMs: 30 }))

    try {
      const image = await pngBuffer(10, 10)
      const { status, jobId } = await submitJob(
        baseUrl,
        buildJobForm({ images: [{ blob: new Blob([image]), filename: 'a.png' }] }),
      )
      expect(status).toBe(202)

      let jobStatus = 'pending'
      while (jobStatus !== 'completed') {
        jobStatus = (await pollJobStatus(baseUrl, jobId!)).status
      }

      await new Promise((resolve) => setTimeout(resolve, 150))

      const statusResponse = await fetch(`${baseUrl}/api/jobs/${jobId}`)
      expect(statusResponse.status).toBe(404)

      const downloadResponse = await fetch(`${baseUrl}/api/jobs/${jobId}/download`)
      expect(downloadResponse.status).toBe(404)
    } finally {
      server.close()
    }
  })
})
