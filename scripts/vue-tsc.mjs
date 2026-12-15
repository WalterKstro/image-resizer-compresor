// vue-tsc intercepts fs.readFileSync to teach TypeScript about .vue files.
// Bun normally loads modules directly, so route just tsc through that hook.
import fs from 'node:fs'
import Module from 'node:module'
import { run } from 'vue-tsc'

Bun.plugin({
  name: 'vue-tsc-loader',
  setup(build) {
    build.onLoad({ filter: /\/typescript\/lib\/tsc\.js$/ }, ({ path }) => {
      const compiler = new Module(path)
      compiler._compile(fs.readFileSync(path, 'utf8'), path)
      return { exports: compiler.exports, loader: 'object' }
    })
  },
})

run()
