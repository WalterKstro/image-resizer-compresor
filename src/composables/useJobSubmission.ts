import { computed, onUnmounted, ref } from 'vue'
import { isValidFilenamePrefix } from '@shared/filenamePrefix'
import { normalizeProfileConfig, profileConfigFrom } from '../types/profile'
import type { Profile, ProfileConfig } from '../types/profile'

const POLL_INTERVAL_MS = 1000

export type JobUiStatus = 'idle' | 'submitting' | 'processing' | 'completed' | 'failed'

export interface SubmitParams {
  files: File[]
  profiles: Profile[]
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
  profileNames: string[]
}

// The last Job, so a reload can find its Job Result again while the server
// keeps it (PRODUCT.md: never lose a finished Job Result).
const LAST_JOB_KEY = 'image-resizer:last-job'

interface StoredJob {
  jobId: string
  info: JobResultInfo | null
}

function saveLastJob(job: StoredJob): void {
  try {
    localStorage.setItem(LAST_JOB_KEY, JSON.stringify(job))
  } catch {
    // Non-fatal: only the reload recovery is lost.
  }
}

function loadLastJob(): StoredJob | null {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(LAST_JOB_KEY) ?? 'null',
    ) as Partial<StoredJob> | null
    return parsed && typeof parsed.jobId === 'string'
      ? { jobId: parsed.jobId, info: parsed.info ?? null }
      : null
  } catch {
    return null
  }
}

function clearLastJob(): void {
  try {
    localStorage.removeItem(LAST_JOB_KEY)
  } catch {
    // Nothing to clean up.
  }
}

export function useJobSubmission() {
  const uiStatus = ref<JobUiStatus>('idle')
  const error = ref<string | null>(null)
  const progress = ref<{ done: number; total: number } | null>(null)
  const failureCount = ref<number | null>(null)
  const jobId = ref<string | null>(null)
  const resultInfo = ref<JobResultInfo | null>(null)

  // The Job Result stays on the server for its retention window (ADR-0009),
  // so a finished Job can be downloaded again from here until it expires.
  const expiresAt = ref<Date | null>(null)
  const resultExpired = ref(false)
  let expiryTimer: ReturnType<typeof setTimeout> | undefined

  const downloadUrl = computed(() =>
    uiStatus.value === 'completed' && jobId.value && !resultExpired.value
      ? downloadUrlFor(jobId.value)
      : null,
  )

  function watchExpiry(iso: string | undefined) {
    clearTimeout(expiryTimer)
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

  // The server may also have dropped the Job early (a restart), so check
  // before sending the browser to a download that would fail.
  async function downloadAgain(): Promise<void> {
    if (!downloadUrl.value || !jobId.value) return
    const id = jobId.value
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

  function reset(): void {
    uiStatus.value = 'idle'
    error.value = null
    progress.value = null
    failureCount.value = null
    jobId.value = null
    resultInfo.value = null
    clearTimeout(expiryTimer)
    expiresAt.value = null
    resultExpired.value = false
    clearLastJob()
  }

  // Polling stops once the Job it follows is no longer the current one
  // (cancelled, dismissed, or replaced by a new submission).
  const following = (id: string) => !cancelled && jobId.value === id

  async function poll(id: string, downloadOnCompletion = true): Promise<void> {
    if (!following(id)) return

    try {
      const response = await fetch(`/api/jobs/${id}`)
      if (!following(id)) return

      // Jobs live in API memory: a restart (or the retention window) loses
      // them, and polling would otherwise wait forever.
      if (response.status === 404) {
        if (cancelled) return
        clearLastJob()
        error.value = 'The server no longer has this Job (it may have restarted). Process it again.'
        uiStatus.value = 'failed'
        return
      }

      const body = (await response.json()) as JobStatusResponse

      if (!following(id)) return
      progress.value = body.progress

      if (body.status === 'cancelled') {
        clearLastJob()
        error.value = 'The Job was cancelled.'
        uiStatus.value = 'failed'
        return
      }

      if (body.status === 'completed') {
        failureCount.value = body.failureCount ?? 0
        watchExpiry(body.expiresAt)
        uiStatus.value = 'completed'
        if (downloadOnCompletion) triggerDownload(id)
        return
      }

      if (body.status === 'failed') {
        clearLastJob()
        error.value = body.error
          ? describeImageFailure(firstFilename, body.error)
          : 'The Job failed to process.'
        uiStatus.value = 'failed'
        return
      }
    } catch {
      // Transient network issue while polling — keep retrying rather than
      // leaving the UI stuck in 'processing' forever.
    }

    setTimeout(() => void poll(id, downloadOnCompletion), POLL_INTERVAL_MS)
  }

  // After a reload: pick the last Job back up. A finished one shows its
  // result (no second automatic download); one still running is followed to
  // the end; one the server no longer has is forgotten.
  // Bumped by every submit: a resume still waiting on the network must not
  // overwrite a Job the user started meanwhile.
  let generation = 0

  async function resume(): Promise<void> {
    const stored = loadLastJob()
    if (!stored) return
    const startedAt = generation
    const superseded = () => cancelled || generation !== startedAt

    let response: Response
    try {
      response = await fetch(`/api/jobs/${stored.jobId}`)
    } catch {
      return
    }
    if (superseded()) return
    if (!response.ok) {
      clearLastJob()
      return
    }

    const body = (await response.json()) as JobStatusResponse
    if (superseded()) return
    if (body.status === 'failed' || body.status === 'cancelled') {
      clearLastJob()
      return
    }

    jobId.value = stored.jobId
    resultInfo.value = stored.info
    progress.value = body.progress

    if (body.status === 'completed') {
      failureCount.value = body.failureCount ?? 0
      watchExpiry(body.expiresAt)
      uiStatus.value = 'completed'
      return
    }

    uiStatus.value = 'processing'
    setTimeout(() => void poll(stored.jobId), POLL_INTERVAL_MS)
  }

  // Stop the current Job: abort its upload, or ask the server to stop
  // processing it. The UI goes back to idle at once either way.
  let uploadAbort: AbortController | null = null

  async function cancel(): Promise<void> {
    if (uiStatus.value === 'submitting') {
      uploadAbort?.abort()
      return
    }
    if (uiStatus.value !== 'processing' || !jobId.value) return
    const id = jobId.value
    reset()
    try {
      await fetch(`/api/jobs/${id}`, { method: 'DELETE' })
    } catch {
      // Offline: the server finishes the Job and drops it after retention.
    }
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

    const payloadProfiles = params.profiles.map((profile) => ({
      name: profile.name,
      ...toPayloadConfig(profile),
    }))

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
      const response = await fetch('/api/jobs', { method: 'POST', body: formData, signal })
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
    resultInfo.value = info ?? null
    saveLastJob({ jobId: body.jobId, info: resultInfo.value })
    uiStatus.value = 'processing'
    void poll(body.jobId)
  }

  return {
    uiStatus,
    error,
    progress,
    failureCount,
    jobId,
    resultInfo,
    downloadUrl,
    expiresAt,
    resultExpired,
    downloadAgain,
    resume,
    cancel,
    submit,
    reset,
  }
}
