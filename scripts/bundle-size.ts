import { gzipSync } from 'node:zlib'

const dir = process.argv[2]
if (!dir) {
  console.error('Usage: bun scripts/bundle-size.ts <react-redux dist dir>')
  process.exit(1)
}

for (const f of ['react-redux-signals.browser.mjs', 'react-redux.browser.mjs']) {
  const buf = new Uint8Array(await Bun.file(`${dir}/${f}`).arrayBuffer())
  console.log(f, buf.length, 'min', gzipSync(buf, { level: 9 }).length, 'gz')
}