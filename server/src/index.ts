import { createApp } from './app.js'

// tsx watch only restarts on a file save, not on a crash — an uncaught error
// otherwise leaves the process alive but unlistening (nothing bound to the
// port) with only Node's default terse trace to go on. Log the full error
// before exiting so a real stack trace survives for the next debugging pass.
process.on('uncaughtException', (error) => {
  console.error('[server] uncaughtException:', error)
  process.exit(1)
})
process.on('unhandledRejection', (reason) => {
  console.error('[server] unhandledRejection:', reason)
  process.exit(1)
})

const port = process.env.PORT ? Number(process.env.PORT) : 3000

createApp().listen(port, () => {
  console.log(`image-resizer server listening on port ${port}`)
})
