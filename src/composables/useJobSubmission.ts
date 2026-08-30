import { onUnmounted, ref } from 'vue'
import type { FitMode, Profile, ProfileFormat } from '../types/profile'

// Keep in sync with server/src/namingPattern.ts's SEQUENTIAL_TOKEN.
const SEQUENTIAL_TOKEN = '[sequential]'
const POLL_INTERVAL_MS = 1000

export interface OpenProfileConfig {
  width: number
  height: number
  fit: FitMode
  padColor?: string
  format: ProfileFormat
  compressionLevel: number
}

export type JobUiStatus = 'idle' | 'submitting' | 'processing' | 'completed' | 'failed'

export interface SubmitParams {
  files: File[]
  profiles: Profile[]
  openProfile: OpenProfileConfig | null
  namingPattern: string
}

interface JobStatusResponse {
  status: 'pending' | 'processing' | 'completed' | 'failed'
  progress: { done: number; total: number }
  failureCount?: number
}

// The processing config sent to the server, shared by saved Profiles and the
// Open Profile. padColor is only sent for Pad — matches the server default.
function toPayloadConfig(config: OpenProfileConfig) {
  return {
    width: config.width,
    height: config.height,
    fit: config.fit,
    ...(config.fit === 'pad' && config.padColor ? { padColor: config.padColor } : {}),
    format: config.format,
    compressionLevel: config.compressionLevel,
  }
}

function triggerDownload(jobId: string): void {
  const link = document.createElement('a')
  link.href = `/api/jobs/${jobId}/download`
  link.download = ''
  document.body.appendChild(link)
  link.click()
  link.remove()
}

export function useJobSubmission() {
  const uiStatus = ref<JobUiStatus>('idle')
  const error = ref<string | null>(null)
  const progress = ref<{ done: number; total: number } | null>(null)
  const failureCount = ref<number | null>(null)
  const jobId = ref<string | null>(null)
  // The Open Profile config actually submitted with the current/last Job —
  // distinct from the live form, which the user may keep editing while the
  // Job is still processing.
  const submittedOpenProfile = ref<OpenProfileConfig | null>(null)

  let cancelled = false
  onUnmounted(() => {
    cancelled = true
  })

  function reset(): void {
    uiStatus.value = 'idle'
    error.value = null
    progress.value = null
    failureCount.value = null
    jobId.value = null
  }

  async function poll(id: string): Promise<void> {
    if (cancelled) return

    try {
      const response = await fetch(`/api/jobs/${id}`)
      const body = (await response.json()) as JobStatusResponse

      if (cancelled) return
      progress.value = body.progress

      if (body.status === 'completed') {
        failureCount.value = body.failureCount ?? 0
        uiStatus.value = 'completed'
        triggerDownload(id)
        return
      }

      if (body.status === 'failed') {
        error.value = 'The Job failed to process.'
        uiStatus.value = 'failed'
        return
      }
    } catch {
      // Transient network issue while polling — keep retrying rather than
      // leaving the UI stuck in 'processing' forever.
    }

    setTimeout(() => void poll(id), POLL_INTERVAL_MS)
  }

  async function submit(params: SubmitParams): Promise<void> {
    reset()

    if (!params.namingPattern.includes(SEQUENTIAL_TOKEN)) {
      error.value = `Naming pattern must include the ${SEQUENTIAL_TOKEN} token.`
      return
    }
    if (params.profiles.length === 0 && !params.openProfile) {
      error.value = 'Select at least one Profile or configure the Open Profile.'
      return
    }
    if (params.files.length === 0) {
      error.value = 'Select at least one image to upload.'
      return
    }

    uiStatus.value = 'submitting'
    submittedOpenProfile.value = params.openProfile

    const payloadProfiles = [
      ...params.profiles.map((profile) => ({ name: profile.name, ...toPayloadConfig(profile) })),
      ...(params.openProfile ? [toPayloadConfig(params.openProfile)] : []),
    ]

    const formData = new FormData()
    formData.append('profiles', JSON.stringify(payloadProfiles))
    formData.append('namingPattern', params.namingPattern)
    for (const file of params.files) {
      formData.append('images', file)
    }

    let response: Response
    try {
      response = await fetch('/api/jobs', { method: 'POST', body: formData })
    } catch {
      error.value = 'Could not reach the server. Check your connection and try again.'
      uiStatus.value = 'idle'
      return
    }

    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      error.value = body.error ?? 'Failed to submit the Job.'
      uiStatus.value = 'idle'
      return
    }

    const body = (await response.json()) as { jobId: string }
    jobId.value = body.jobId
    uiStatus.value = 'processing'
    void poll(body.jobId)
  }

  return { uiStatus, error, progress, failureCount, jobId, submittedOpenProfile, submit, reset }
}
