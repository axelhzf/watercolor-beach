// node build.mjs [--install]: builds the three paintings and the page, and gathers them in _site/
import { execSync } from 'node:child_process'
import { cpSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const root = import.meta.dirname, out = join(root, '_site')
const parts = { '1-shader': 'shaders', '2-model': 'model', '3-pigment': 'pigment' }
const run = (cmd, dir) => execSync(cmd, { cwd: join(root, dir), stdio: 'inherit' })
for (const dir of [...Object.keys(parts), 'site']) {
  if (process.argv.includes('--install')) run('pnpm install --frozen-lockfile', dir)
  run('pnpm build', dir)
}
rmSync(out, { recursive: true, force: true })
cpSync(join(root, 'site/dist'), out, { recursive: true })
for (const [dir, name] of Object.entries(parts)) cpSync(join(root, dir, 'dist'), join(out, 'paint', name), { recursive: true })
writeFileSync(join(out, '.nojekyll'), '')
console.log('ready in _site/')
