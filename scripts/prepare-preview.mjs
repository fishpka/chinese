import { cp, glob, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

// Safari can upgrade local HTTP assets to HTTPS. Keep the deployable dist intact.
const output = fileURLToPath(new URL('../node_modules/.cache/chinese-preview/', import.meta.url))
await cp(new URL('../dist/', import.meta.url), output, { recursive: true })
for await (const file of glob('**/*.html', { cwd: output })) {
  const path = output + file
  const html = await readFile(path, 'utf8')
  await writeFile(path, html.replace('; upgrade-insecure-requests"', '"'))
}
