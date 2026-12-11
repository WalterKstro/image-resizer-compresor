import express, { type Express, type ErrorRequestHandler } from 'express'
import multer from 'multer'
import { filenamePrefixError, isValidFilenamePrefix } from './filenamePrefix.js'
import { formatBytes } from './formatBytes.js'
import { cancelJob, startJob, getJob } from './job.js'
import { runJob } from './jobProcessor.js'
import type { NamedProfile } from './jobResult.js'
import { validateProfiles } from './profileValidation.js'
import { getDefaultLimits, getDefaultRetentionMs, type Limits } from './config.js'

export interface CreateAppOptions {
  limits?: Limits
  retentionMs?: number
}

export function createApp(options: CreateAppOptions = {}): Express {
  const limits = options.limits ?? getDefaultLimits()
  const retentionMs = options.retentionMs ?? getDefaultRetentionMs()
  const app = express()

  // User-facing wording for the batch limits, whichever layer enforces them.
  const tooManyImages = `Too many images: this server accepts up to ${limits.maxFileCount} per Job.`
  const imageTooLarge = `An image is larger than this server’s limit of ${formatBytes(limits.maxFileSizeBytes)} per image.`

  // Enforced at the multer/busboy layer too (not just after full buffering)
  // so an oversized upload is rejected mid-stream rather than filling memory
  // first — see ticket 05 code-review Comments.
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: limits.maxFileSizeBytes, files: limits.maxFileCount },
  })

  // Liveness probe for the docker compose healthcheck (and any other host).
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' })
  })

  app.post('/api/jobs', upload.array('images'), (req, res) => {
    // Express 5 leaves req.body undefined when multer had no multipart body
    // to parse; treat that as an empty form so validation answers 400.
    const body: Record<string, unknown> = req.body ?? {}
    const filenamePrefix = body.filenamePrefix

    if (!isValidFilenamePrefix(filenamePrefix)) {
      res.status(400).json({ error: filenamePrefixError(filenamePrefix) })
      return
    }

    let profiles: NamedProfile[]
    try {
      profiles = JSON.parse((body.profiles as string | undefined) ?? '[]') as NamedProfile[]
    } catch {
      res.status(400).json({ error: 'profiles must be valid JSON' })
      return
    }

    const validationError = validateProfiles(profiles)
    if (validationError) {
      res.status(400).json({ error: validationError })
      return
    }

    const files = (req.files as Express.Multer.File[] | undefined) ?? []

    if (files.length > limits.maxFileCount) {
      res.status(400).json({ error: tooManyImages })
      return
    }

    const oversizedFile = files.find((file) => file.size > limits.maxFileSizeBytes)
    if (oversizedFile) {
      res.status(400).json({
        error: imageTooLarge.replace('An image', `“${oversizedFile.originalname}”`),
      })
      return
    }

    // The client cancels an upload by aborting it. If that happens after the
    // body was read, it never learns the jobId and can't DELETE the Job, so
    // a Job whose 202 didn't reach the client is cancelled here.
    if (req.socket.destroyed) return

    const images = files.map((file) => ({ buffer: file.buffer, filename: file.originalname }))
    const cardinality = images.length * profiles.length
    const job = startJob(cardinality, retentionMs)

    res.on('close', () => {
      if (!res.writableFinished) cancelJob(job.id)
    })
    res.status(202).json({ jobId: job.id })

    void runJob(job, images, profiles, filenamePrefix)
  })

  app.get('/api/jobs/:jobId', (req, res) => {
    const job = getJob(req.params.jobId)
    if (!job) {
      res.status(404).json({ error: 'Job not found' })
      return
    }
    res.json({
      status: job.status,
      progress: job.progress,
      failureCount: job.failureCount,
      error: job.error,
      expiresAt: job.expiresAt,
    })
  })

  // Cancel a Job still pending or processing. A finished Job is left as is.
  app.delete('/api/jobs/:jobId', (req, res) => {
    const job = getJob(req.params.jobId)
    if (!job) {
      res.status(404).json({ error: 'Job not found' })
      return
    }
    if (!cancelJob(job.id)) {
      res.status(409).json({
        error: `The Job already ${job.status === 'cancelled' ? 'was cancelled' : 'finished'}.`,
      })
      return
    }
    res.json({ status: 'cancelled', progress: job.progress })
  })

  app.get('/api/jobs/:jobId/download', (req, res) => {
    const job = getJob(req.params.jobId)
    if (!job || job.status !== 'completed' || !job.result) {
      res.status(404).json({ error: 'Job result not available' })
      return
    }
    // res.attachment sets Content-Disposition (RFC 6266-encoded filename); the
    // explicit Content-Type follows the Job Result, not the extension lookup.
    res.attachment(job.result.filename)
    res.setHeader('Content-Type', job.result.contentType)
    res.send(job.result.buffer)
  })

  const handleUploadErrors: ErrorRequestHandler = (err, _req, res, next) => {
    if (err instanceof multer.MulterError) {
      const error =
        err.code === 'LIMIT_FILE_COUNT'
          ? tooManyImages
          : err.code === 'LIMIT_FILE_SIZE'
            ? imageTooLarge
            : err.message
      res.status(400).json({ error })
      return
    }
    next(err)
  }
  app.use(handleUploadErrors)

  return app
}
