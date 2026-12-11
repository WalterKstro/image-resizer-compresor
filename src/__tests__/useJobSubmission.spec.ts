import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { useJobSubmission } from '../composables/useJobSubmission'
import type { Profile } from '../types/profile'

const profile: Profile = {
  id: 'p1',
  name: 'web',
  width: 1920,
  height: 1080,
  fit: 'contain',
  format: 'jpeg',
  compressionLevel: 80,
}

function stubJobApi(status: Record<string, unknown>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) =>
      Response.json(init?.method === 'POST' ? { jobId: 'job-7' } : status, {
        status: init?.method === 'POST' ? 202 : 200,
      }),
    ),
  )
}

describe('useJobSubmission — getting the Job Result again', () => {
  beforeEach(() => {
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  async function submit() {
    const job = useJobSubmission()
    await job.submit({
      files: [new File([new Uint8Array([1])], 'a.png', { type: 'image/png' })],
      profiles: [profile],
      filenamePrefix: 'event_',
    })
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    await flushPromises()
    return job
  }

  it('offers the download URL once the Job completes', async () => {
    stubJobApi({ status: 'completed', progress: { done: 1, total: 1 }, failureCount: 0 })

    const job = await submit()

    expect(job.uiStatus.value).toBe('completed')
    expect(job.downloadUrl.value).toBe('/api/jobs/job-7/download')
  })

  it('offers no download URL for a failed Job, nor after reset', async () => {
    stubJobApi({ status: 'failed', progress: { done: 1, total: 1 }, error: 'bad image' })

    const job = await submit()
    expect(job.downloadUrl.value).toBeNull()

    job.reset()
    expect(job.uiStatus.value).toBe('idle')
    expect(job.error.value).toBeNull()
  })
})
