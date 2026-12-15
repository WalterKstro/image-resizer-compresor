import { createApp } from './app.js'

// Log fatal errors before exiting so the container logs include the stack trace.
process.on('uncaughtException', (error) => {
  console.error('[server] uncaughtException:', error)
  process.exit(1)
})
process.on('unhandledRejection', (reason) => {
  console.error('[server] unhandledRejection:', reason)
  process.exit(1)
})

const port = process.env.PORT ? Number(process.env.PORT) : 3000

const server = createApp().listen(port, () => {
  console.log(`image-resizer server listening on port ${port}`)
})

// As PID 1 (Railway has no init process) the kernel ignores SIGTERM unless the
// process handles it, so deploys would wait for SIGKILL. Jobs live in memory
// and are lost either way; stop accepting connections and exit promptly.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    console.log(`[server] ${signal} received, shutting down`)
    server.close(() => process.exit(0))
    server.closeIdleConnections()
    // An open download can hold close() past the platform's grace period.
    setTimeout(() => process.exit(0), 5000).unref()
  })
}
