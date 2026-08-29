import { createApp } from './app.js'

const port = process.env.PORT ? Number(process.env.PORT) : 3000

createApp().listen(port, () => {
  console.log(`image-resizer server listening on port ${port}`)
})
