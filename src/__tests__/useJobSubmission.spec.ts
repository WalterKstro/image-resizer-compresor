import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { useJobSubmission } from '../composables/useJobSubmission'
import { postJob } from '../utils/postJob'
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

describe('useJobSubmission — when the Job goes wrong', () => {
  beforeEach(() => {
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  async function submitOne(filename: string) {
    const job = useJobSubmission()
    await job.submit({
      files: [new File([new Uint8Array([1])], filename, { type: 'image/png' })],
      profiles: [profile],
      filenamePrefix: 'event_',
    })
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    await flushPromises()
    return job
  }

  it('stops waiting when the server no longer knows the Job, and says so', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? Response.json({ jobId: 'job-7' }, { status: 202 })
          : Response.json({ error: 'Job not found' }, { status: 404 }),
      ),
    )

    const job = await submitOne('a.png')

    expect(job.uiStatus.value).toBe('failed')
    expect(job.error.value).toBe(
      'The server no longer has this Job (it may have restarted). Process it again.',
    )
  })

  it('names the image that could not be read', async () => {
    stubJobApi({
      status: 'failed',
      progress: { done: 1, total: 1 },
      error: 'Input buffer contains unsupported image format',
    })

    const job = await submitOne('broken.png')

    expect(job.error.value).toBe(
      '“broken.png” couldn’t be read as an image. It may be damaged or not an image at all.',
    )
  })

  it('passes other processing errors through, still naming the image', async () => {
    stubJobApi({ status: 'failed', progress: { done: 1, total: 1 }, error: 'out of memory' })

    const job = await submitOne('huge.png')

    expect(job.error.value).toBe('“huge.png” couldn’t be processed: out of memory')
  })
})

describe('useJobSubmission — the Job Result expires', () => {
  let anchorClick: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  async function submitOne() {
    const job = useJobSubmission()
    await job.submit({
      files: [new File([new Uint8Array([1])], 'a.png', { type: 'image/png' })],
      profiles: [profile],
      filenamePrefix: 'event_',
    })
    await vi.waitFor(() => expect(job.uiStatus.value).toBe('completed'))
    return job
  }

  it('knows until when the result can be downloaded again, then stops offering it', async () => {
    const expiresAt = new Date(Date.now() + 60).toISOString()
    stubJobApi({ status: 'completed', progress: { done: 1, total: 1 }, failureCount: 0, expiresAt })

    const job = await submitOne()
    expect(job.expiresAt.value?.toISOString()).toBe(expiresAt)
    expect(job.resultExpired.value).toBe(false)

    await vi.waitFor(() => expect(job.resultExpired.value).toBe(true), { timeout: 1000 })
    expect(job.downloadUrl.value).toBeNull()
  })

  it('checks the result is still there before downloading it again', async () => {
    let gone = false
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'POST') return Response.json({ jobId: 'job-7' }, { status: 202 })
        if (gone) return Response.json({ error: 'Job not found' }, { status: 404 })
        return Response.json({
          status: 'completed',
          progress: { done: 1, total: 1 },
          failureCount: 0,
        })
      }),
    )
    const job = await submitOne()
    anchorClick.mockClear()

    await job.downloadAgain()
    expect(anchorClick).toHaveBeenCalledTimes(1)

    gone = true
    await job.downloadAgain()
    expect(anchorClick).toHaveBeenCalledTimes(1)
    expect(job.resultExpired.value).toBe(true)
  })
})

describe('useJobSubmission — surviving a reload', () => {
  const info = { fileCount: 1, kind: 'JPEG', filename: 'event_1.jpg', profileNames: ['web'] }
  let anchorClick: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    localStorage.clear()
    anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function stubStatuses(...statuses: Array<Record<string, unknown> | 404>) {
    let call = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'POST') return Response.json({ jobId: 'job-9' }, { status: 202 })
        const next = statuses[Math.min(call++, statuses.length - 1)]!
        return next === 404
          ? Response.json({ error: 'Job not found' }, { status: 404 })
          : Response.json(next)
      }),
    )
  }

  async function submitAndFinish() {
    const job = useJobSubmission()
    await job.submit(
      {
        files: [new File([new Uint8Array([1])], 'a.png', { type: 'image/png' })],
        profiles: [profile],
        filenamePrefix: 'event_',
      },
      info,
    )
    await vi.waitFor(() => expect(job.uiStatus.value).toBe('completed'))
    return job
  }

  it('brings back a finished Job Result, without downloading it again', async () => {
    const expiresAt = new Date(Date.now() + 3_600_000).toISOString()
    stubStatuses({
      status: 'completed',
      progress: { done: 1, total: 1 },
      failureCount: 0,
      expiresAt,
    })
    await submitAndFinish()
    anchorClick.mockClear()

    const reloaded = useJobSubmission()
    await reloaded.resume()

    // The result is back; there is no current Job until the next submit.
    expect(reloaded.uiStatus.value).toBe('idle')
    expect(reloaded.resultInfo.value).toEqual(info)
    expect(reloaded.downloadUrl.value).toBe('/api/jobs/job-9/download')
    expect(reloaded.expiresAt.value?.toISOString()).toBe(expiresAt)
    expect(anchorClick).not.toHaveBeenCalled()
  })

  it('keeps following a Job that was still processing', async () => {
    localStorage.setItem('image-resizer:last-job', JSON.stringify({ jobId: 'job-9', info }))
    stubStatuses(
      { status: 'processing', progress: { done: 0, total: 1 } },
      { status: 'completed', progress: { done: 1, total: 1 }, failureCount: 0 },
    )

    const reloaded = useJobSubmission()
    await reloaded.resume()
    expect(reloaded.uiStatus.value).toBe('processing')

    await vi.waitFor(() => expect(reloaded.uiStatus.value).toBe('completed'), { timeout: 2500 })
  })

  it('lets a Job submitted meanwhile win over the one being resumed', async () => {
    localStorage.setItem('image-resizer:last-job', JSON.stringify({ jobId: 'job-old', info }))
    let releaseOld!: () => void
    const oldAnswered = new Promise<void>((resolve) => (releaseOld = resolve))
    vi.stubGlobal(
      'fetch',
      vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (url, init) => {
        if (init?.method === 'POST') return Response.json({ jobId: 'job-new' }, { status: 202 })
        if (url.endsWith('job-old')) {
          await oldAnswered
          return Response.json({
            status: 'completed',
            progress: { done: 1, total: 1 },
            failureCount: 0,
          })
        }
        return Response.json({ status: 'processing', progress: { done: 0, total: 1 } })
      }),
    )

    const job = useJobSubmission()
    const resuming = job.resume()
    await job.submit(
      {
        files: [new File([new Uint8Array([1])], 'a.png', { type: 'image/png' })],
        profiles: [profile],
        filenamePrefix: 'event_',
      },
      info,
    )
    releaseOld()
    await resuming

    expect(job.jobId.value).toBe('job-new')
    expect(job.uiStatus.value).toBe('processing')
    job.reset() // stop following job-new, so its polling can't leak into later tests
  })

  it('forgets a Job the server no longer has', async () => {
    localStorage.setItem('image-resizer:last-job', JSON.stringify({ jobId: 'job-9', info }))
    stubStatuses(404)

    const reloaded = useJobSubmission()
    await reloaded.resume()

    expect(reloaded.uiStatus.value).toBe('idle')
    expect(localStorage.getItem('image-resizer:last-job')).toBeNull()
  })

  it('forgets the Job Result once it is dismissed', async () => {
    stubStatuses({ status: 'completed', progress: { done: 1, total: 1 }, failureCount: 0 })
    const job = await submitAndFinish()

    job.dismissResult()

    expect(job.downloadUrl.value).toBeNull()
    expect(localStorage.getItem('image-resizer:last-result')).toBeNull()
    expect(localStorage.getItem('image-resizer:last-job')).toBeNull()
  })

  it('keeps the previous Job Result while a new Job runs, and when it fails', async () => {
    stubStatuses({ status: 'completed', progress: { done: 1, total: 1 }, failureCount: 0 })
    const job = await submitAndFinish()

    vi.stubGlobal(
      'fetch',
      vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () =>
        Response.json({ error: 'Too many images.' }, { status: 400 }),
      ),
    )
    await job.submit(
      {
        files: [new File([new Uint8Array([1])], 'b.png', { type: 'image/png' })],
        profiles: [profile],
        filenamePrefix: 'next_',
      },
      { ...info, filename: 'next.zip' },
    )

    expect(job.error.value).toBe('Too many images.')
    expect(job.downloadUrl.value).toBe('/api/jobs/job-9/download')
    expect(job.resultInfo.value).toEqual(info)
    expect(JSON.parse(localStorage.getItem('image-resizer:last-result')!).jobId).toBe('job-9')
  })
})

describe('useJobSubmission — cancelling', () => {
  const params = () => ({
    files: [new File([new Uint8Array([1])], 'a.png', { type: 'image/png' })],
    profiles: [profile],
    filenamePrefix: 'event_',
  })

  beforeEach(() => localStorage.clear())

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('stops a processing Job on the server and goes back to idle', async () => {
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
      async (_url: string, init?: RequestInit) => {
        if (init?.method === 'POST') return Response.json({ jobId: 'job-5' }, { status: 202 })
        if (init?.method === 'DELETE') return Response.json({ status: 'cancelled' })
        return Response.json({ status: 'processing', progress: { done: 0, total: 3 } })
      },
    )
    vi.stubGlobal('fetch', fetchMock)
    const job = useJobSubmission()
    await job.submit(params())
    await vi.waitFor(() => expect(job.progress.value).not.toBeNull())

    await job.cancel()

    expect(fetchMock).toHaveBeenCalledWith('/api/jobs/job-5', { method: 'DELETE' })
    expect(job.uiStatus.value).toBe('idle')
    expect(job.error.value).toBeNull()
    expect(localStorage.getItem('image-resizer:last-job')).toBeNull()

    const callsAfterCancel = fetchMock.mock.calls.length
    await new Promise((resolve) => setTimeout(resolve, 1200))
    expect(fetchMock.mock.calls.length).toBe(callsAfterCancel)
  })

  it('reports how much of the upload has been sent', async () => {
    vi.mocked(postJob).mockImplementationOnce((_body, options) => {
      options?.onUploadProgress?.({ loaded: 120, total: 480 })
      return new Promise<Response>(() => {})
    })
    const job = useJobSubmission()

    void job.submit(params())
    await flushPromises()

    expect(job.uploadProgress.value).toEqual({ loaded: 120, total: 480 })
  })

  it('aborts an upload still in flight, without calling it an error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(new DOMException('The operation was aborted.', 'AbortError')),
            )
          }),
      ),
    )
    const job = useJobSubmission()
    const submitting = job.submit(params())
    expect(job.uiStatus.value).toBe('submitting')

    await job.cancel()
    await submitting

    expect(job.uiStatus.value).toBe('idle')
    expect(job.error.value).toBeNull()
  })

  it('cancels the Job on the server when the upload was cancelled just as it was accepted', async () => {
    let releaseBody!: () => void
    const bodyArrived = new Promise<void>((resolve) => (releaseBody = resolve))
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
      async (_url, init) => {
        if (init?.method === 'DELETE') return Response.json({ status: 'cancelled' })
        // Headers are in; the body is still on its way when Cancel is pressed.
        const response = Response.json({ jobId: 'job-8' }, { status: 202 })
        const json = response.json.bind(response)
        response.json = async () => {
          await bodyArrived
          if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
          return json()
        }
        return response
      },
    )
    vi.stubGlobal('fetch', fetchMock)
    const job = useJobSubmission()
    const submitting = job.submit(params())
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    await job.cancel()
    releaseBody()
    await submitting
    await flushPromises()

    expect(job.uiStatus.value).toBe('idle')
    expect(job.error.value).toBeNull()
  })

  it('follows the Job to its result when it finished before the cancel arrived', async () => {
    let finished = false
    vi.stubGlobal(
      'fetch',
      vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (_url, init) => {
        if (init?.method === 'POST') return Response.json({ jobId: 'job-6' }, { status: 202 })
        if (init?.method === 'DELETE') {
          finished = true
          return Response.json({ error: 'The Job already finished.' }, { status: 409 })
        }
        return finished
          ? Response.json({ status: 'completed', progress: { done: 3, total: 3 }, failureCount: 0 })
          : Response.json({ status: 'processing', progress: { done: 2, total: 3 } })
      }),
    )
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const job = useJobSubmission()
    await job.submit(params())
    await vi.waitFor(() => expect(job.progress.value).not.toBeNull())

    expect(await job.cancel()).toBe(false)

    await vi.waitFor(() => expect(job.uiStatus.value).toBe('completed'), { timeout: 2500 })
    expect(job.downloadUrl.value).toBe('/api/jobs/job-6/download')
  })

  it('says so when the Job was cancelled elsewhere', async () => {
    stubJobApi({ status: 'cancelled', progress: { done: 1, total: 3 } })
    const job = useJobSubmission()
    await job.submit(params())

    await vi.waitFor(() => expect(job.uiStatus.value).toBe('failed'))
    expect(job.error.value).toBe('The Job was cancelled.')
  })
})
