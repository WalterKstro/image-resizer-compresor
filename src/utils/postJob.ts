// Uploads a Job. XMLHttpRequest rather than fetch, because only XHR reports
// how much of the request body has been sent, and a 50-image Job can take a
// while to upload. Resolves to a fetch-style Response so callers read it the
// same way; rejects with an AbortError when the signal aborts.

export interface UploadProgress {
  loaded: number
  total: number
}

export interface PostJobOptions {
  signal?: AbortSignal
  onUploadProgress?: (progress: UploadProgress) => void
}

export function postJob(body: FormData, options: PostJobOptions = {}): Promise<Response> {
  const { signal, onUploadProgress } = options
  return new Promise((resolve, reject) => {
    const abortError = () => new DOMException('The upload was cancelled.', 'AbortError')
    if (signal?.aborted) {
      reject(abortError())
      return
    }

    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/jobs')
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onUploadProgress?.({ loaded: event.loaded, total: event.total })
    }
    xhr.onload = () =>
      resolve(
        new Response(xhr.responseText, {
          status: xhr.status,
          headers: { 'Content-Type': xhr.getResponseHeader('Content-Type') ?? 'application/json' },
        }),
      )
    xhr.onerror = () => reject(new TypeError('Network request failed'))
    xhr.onabort = () => reject(abortError())
    signal?.addEventListener('abort', () => xhr.abort(), { once: true })
    xhr.send(body)
  })
}
