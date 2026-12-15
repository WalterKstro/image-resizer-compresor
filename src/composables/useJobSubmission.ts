import { computed, onUnmounted, ref } from 'vue'
import { isValidFilenamePrefix } from '@shared/filenamePrefix'
import { normalizeProfileConfig, profileConfigFrom } from '../types/profile'
import type { ConversionConfig, Profile, ProfileConfig } from '../types/profile'
import { postJob, type UploadProgress } from '../utils/postJob'

const POLL_INTERVAL_MS = 1000

export type JobUiStatus = 'idle' | 'submitting' | 'processing' | 'completed' | 'failed'

export interface SubmitParams {
  files: File[]
  profiles: Array<Profile | (ConversionConfig & { name: string })>
  filenamePrefix: string
}

interface JobStatusResponse {
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled'
  progress: { done: number; total: number }
  failureCount?: number
  // Set when a one-image, one-Profile Job's image could not be processed.
  error?: string
  // When the finished Job and its Job Result are dropped (ISO timestamp).
  expiresAt?: string
}

// The processing config sent to the server: the ProfileConfig slice (no
// id / name), with padColor dropped unless Pad is selected
// (normalizeProfileConfig — the shared rule).
function toPayloadConfig(config: ProfileConfig) {
  return normalizeProfileConfig(profileConfigFrom(config))
}

// The one-image Job's failure, naming the image. sharp's messages for a file
// it can't decode are opaque, so those get a plain-language rewrite.
const UNREADABLE_IMAGE =
  /unsupported image format|corrupt|premature end|bad seek|vipsjpeg|not a known file format/i

function describeImageFailure(filename: string, reason: string): string {
  if (UNREADABLE_IMAGE.test(reason)) {
    return `“${filename}” couldn’t be read as an image. It may be damaged or not an image at all.`
  }
  return `“${filename}” couldn’t be processed: ${reason}`
}

const downloadUrlFor = (jobId: string) => `/api/jobs/${jobId}/download`

function triggerDownload(jobId: string): void {
  const link = document.createElement('a')
  link.href = downloadUrlFor(jobId)
  link.download = ''
  document.body.appendChild(link)
  link.click()
  link.remove()
}

// What a submitted Job produces, described by the caller at submit time so the
// result can still be named after the light table changes or the page reloads.
export interface JobResultInfo {
  fileCount: number
  kind: string
  filename: string
  originalSize?: boolean
  profileNames: string[]
  filenamePrefix?: string
}

// Two records survive a reload (PRODUCT.md: never lose a finished Job Result):
// - the Job in flight, so a reload keeps following it;
// - the last finished Job Result, replaced only when another Job finishes,
//   so a new Job that fails or is cancelled never takes the old one away.
const LAST_JOB_KEY = 'image-resizer:last-job'
const LAST_RESULT_KEY = 'image-resizer:last-result'

interface StoredJob {
  jobId: string
  info: JobResultInfo | null
}

function save(key: string, job: StoredJob): void {
  try {
    localStorage.setItem(key, JSON.stringify(job))
  } catch {
    // Non-fatal: only the reload recovery is lost.
  }
}

function load(key: string): StoredJob | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<StoredJob> | null
    return parsed && typeof parsed.jobId === 'string'
      ? { jobId: parsed.jobId, info: parsed.info ?? null }
      : null
  } catch {
    return null
  }
}

function forget(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // Nothing to clean up.
  }
}

// A finished Job Result, downloadable until the server drops it.
interface FinishedJob {
  jobId: string
  info: JobResultInfo | null
  failureCount: number
}

export function useJobSubmission() {
  // --- The current Job ---------------------------------------------------------
  const uiStatus = ref<JobUiStatus>('idle')
  const error = ref<string | null>(null)
  const progress = ref<{ done: number; total: number } | null>(null)
  const jobId = ref<string | null>(null)
  // Bytes sent while the Job uploads; null before the first report.
  const uploadProgress = ref<UploadProgress | null>(null)
  let pendingInfo: JobResultInfo | null = null

  // --- The last Job Result -----------------------------------------------------
  // Retained on the server for its window (ADR-0009), so it can be downloaded
  // again from here until it expires.
  const result = ref<FinishedJob | null>(null)
  const expiresAt = ref<Date | null>(null)
  const resultExpired = ref(false)
  let expiryTimer: ReturnType<typeof setTimeout> | undefined

  const resultInfo = computed(() => result.value?.info ?? null)
  const failureCount = computed(() => result.value?.failureCount ?? null)
  const downloadUrl = computed(() =>
    result.value && !resultExpired.value ? downloadUrlFor(result.value.jobId) : null,
  )

  function watchExpiry(iso: string | undefined) {
    clearTimeout(expiryTimer)
    resultExpired.value = false
    const at = iso ? new Date(iso) : null
    expiresAt.value = at && !Number.isNaN(at.getTime()) ? at : null
    if (!expiresAt.value) return
    // setTimeout overflows past ~24.8 days; retention is far shorter.
    const delay = Math.min(expiresAt.value.getTime() - Date.now(), 2 ** 31 - 1)
    expiryTimer = setTimeout(
      () => {
        resultExpired.value = true
      },
      Math.max(delay, 0),
    )
  }

  function keepResult(finished: FinishedJob, expiry: string | undefined) {
    result.value = finished
    watchExpiry(expiry)
    save(LAST_RESULT_KEY, { jobId: finished.jobId, info: finished.info })
  }

  // Dismissing the result forgets it here; the server still drops it on time.
  function dismissResult(): void {
    result.value = null
    clearTimeout(expiryTimer)
    expiresAt.value = null
    resultExpired.value = false
    forget(LAST_RESULT_KEY)
    if (uiStatus.value === 'completed') reset()
  }

  // The server may also have dropped the Job early (a restart), so check
  // before sending the browser to a download that would fail.
  async function downloadAgain(): Promise<void> {
    if (!downloadUrl.value || !result.value) return
    const id = result.value.jobId
    try {
      const response = await fetch(`/api/jobs/${id}`)
      if (response.status === 404) {
        resultExpired.value = true
        return
      }
    } catch {
      // Offline: let the browser try and report the failure itself.
    }
    triggerDownload(id)
  }

  // The single image of a one-image Job, so a failure can name it.
  let firstFilename = ''

  let cancelled = false
  onUnmounted(() => {
    cancelled = true
    clearTimeout(expiryTimer)
  })

  // Clears the current Job only; the last Job Result stays.
  function reset(): void {
    uiStatus.value = 'idle'
    error.value = null
    progress.value = null
    uploadProgress.value = null
    jobId.value = null
    pendingInfo = null
    forget(LAST_JOB_KEY)
  }

  // Polling stops once the Job it follows is no longer the current one
  // (cancelled, dismissed, or replaced by a new submission).
  const following = (id: string) => !cancelled && jobId.value === id

  function finish(id: string, body: JobStatusResponse, download: boolean) {
    keepResult(
      { jobId: id, info: pendingInfo, failureCount: body.failureCount ?? 0 },
      body.expiresAt,
    )
    forget(LAST_JOB_KEY)
    uiStatus.value = 'completed'
    if (download) triggerDownload(id)
  }

  function fail(message: string) {
    forget(LAST_JOB_KEY)
    error.value = message
    uiStatus.value = 'failed'
  }

  async function poll(id: string, downloadOnCompletion = true): Promise<void> {
    if (!following(id)) return

    try {
      const response = await fetch(`/api/jobs/${id}`)
      if (!following(id)) return

      // Jobs live in API memory: a restart (or the retention window) loses
      // them, and polling would otherwise wait forever.
      if (response.status === 404) {
        fail('The server no longer has this Job (it may have restarted). Process it again.')
        return
      }

      const body = (await response.json()) as JobStatusResponse

      if (!following(id)) return
      progress.value = body.progress

      if (body.status === 'cancelled') {
        fail('The Job was cancelled.')
        return
      }

      if (body.status === 'completed') {
        finish(id, body, downloadOnCompletion)
        return
      }

      if (body.status === 'failed') {
        fail(
          body.error
            ? describeImageFailure(firstFilename, body.error)
            : 'The Job failed to process.',
        )
        return
      }
    } catch {
      // Transient network issue while polling — keep retrying rather than
      // leaving the UI stuck in 'processing' forever.
    }

    setTimeout(() => void poll(id, downloadOnCompletion), POLL_INTERVAL_MS)
  }

  // Bumped by every submit: a resume still waiting on the network must not
  // overwrite a Job the user started meanwhile.
  let generation = 0

  async function statusOf(id: string): Promise<JobStatusResponse | null> {
    try {
      const response = await fetch(`/api/jobs/${id}`)
      return response.ok ? ((await response.json()) as JobStatusResponse) : null
    } catch {
      return null
    }
  }

  // After a reload: bring back the last Job Result (no second automatic
  // download) and keep following a Job that was still running. Anything the
  // server no longer has is forgotten.
  async function resume(): Promise<void> {
    const startedAt = generation
    const superseded = () => cancelled || generation !== startedAt

    const storedResult = load(LAST_RESULT_KEY)
    if (storedResult) {
      const body = await statusOf(storedResult.jobId)
      if (superseded()) return
      if (body?.status === 'completed') {
        keepResult(
          {
            jobId: storedResult.jobId,
            info: storedResult.info,
            failureCount: body.failureCount ?? 0,
          },
          body.expiresAt,
        )
      } else {
        forget(LAST_RESULT_KEY)
      }
    }

    const inFlight = load(LAST_JOB_KEY)
    if (!inFlight) return
    const body = await statusOf(inFlight.jobId)
    if (superseded()) return
    if (!body || body.status === 'failed' || body.status === 'cancelled') {
      forget(LAST_JOB_KEY)
      return
    }
    if (body.status === 'completed') {
      keepResult(
        { jobId: inFlight.jobId, info: inFlight.info, failureCount: body.failureCount ?? 0 },
        body.expiresAt,
      )
      forget(LAST_JOB_KEY)
      return
    }

    jobId.value = inFlight.jobId
    pendingInfo = inFlight.info
    progress.value = body.progress
    uiStatus.value = 'processing'
    setTimeout(() => void poll(inFlight.jobId), POLL_INTERVAL_MS)
  }

  // Stop the current Job: abort its upload, or ask the server to stop
  // processing it. Returns whether it was stopped; a Job that finished before
  // the request arrived is followed to its result instead.
  let uploadAbort: AbortController | null = null

  async function cancel(): Promise<boolean> {
    if (uiStatus.value === 'submitting') {
      uploadAbort?.abort()
      return true
    }
    if (uiStatus.value !== 'processing' || !jobId.value) return false
    const id = jobId.value
    const info = pendingInfo
    reset()
    try {
      const response = await fetch(`/api/jobs/${id}`, { method: 'DELETE' })
      if (response.status === 409) {
        jobId.value = id
        pendingInfo = info
        uiStatus.value = 'processing'
        void poll(id)
        return false
      }
    } catch {
      // Offline: the server finishes the Job and drops it after retention.
    }
    return true
  }

  async function submit(params: SubmitParams, info?: JobResultInfo): Promise<void> {
    generation++
    reset()

    if (!isValidFilenamePrefix(params.filenamePrefix)) {
      error.value = 'Filename prefix is required.'
      return
    }
    if (params.profiles.length === 0) {
      error.value = 'Select at least one Profile.'
      return
    }
    if (params.files.length === 0) {
      error.value = 'Select at least one image to upload.'
      return
    }

    uiStatus.value = 'submitting'
    firstFilename = params.files[0]!.name

    const payloadProfiles = params.profiles.map((profile) =>
      'originalSize' in profile ? profile : { name: profile.name, ...toPayloadConfig(profile) },
    )

    const formData = new FormData()
    formData.append('profiles', JSON.stringify(payloadProfiles))
    formData.append('filenamePrefix', params.filenamePrefix)
    for (const file of params.files) {
      formData.append('images', file)
    }

    uploadAbort = new AbortController()
    const { signal } = uploadAbort
    let body: { jobId: string }
    // The body read sits in the same try: Cancel can land after the headers
    // arrived but before the body did, and then the read is what rejects.
    try {
      const response = await postJob(formData, {
        signal,
        onUploadProgress: (sent) => {
          uploadProgress.value = sent
        },
      })
      if (!response.ok) {
        const failure = (await response.json().catch(() => ({}))) as { error?: string }
        error.value = failure.error ?? 'Failed to submit the Job.'
        uiStatus.value = 'idle'
        return
      }
      body = (await response.json()) as { jobId: string }
    } catch {
      if (!signal.aborted) {
        error.value = 'Could not reach the server. Check your connection and try again.'
      }
      uiStatus.value = 'idle'
      return
    }

    // Cancelled after the server accepted the Job: stop it there too.
    if (signal.aborted) {
      uiStatus.value = 'idle'
      void fetch(`/api/jobs/${body.jobId}`, { method: 'DELETE' }).catch(() => {})
      return
    }

    jobId.value = body.jobId
    pendingInfo = info ?? null
    save(LAST_JOB_KEY, { jobId: body.jobId, info: pendingInfo })
    uiStatus.value = 'processing'
    void poll(body.jobId)
  }

  return {
    uiStatus,
    error,
    progress,
    uploadProgress,
    failureCount,
    jobId,
    resultInfo,
    hasResult: computed(() => result.value !== null),
    downloadUrl,
    expiresAt,
    resultExpired,
    downloadAgain,
    dismissResult,
    resume,
    cancel,
    submit,
    reset,
  }
}
