import { build } from 'esbuild'
import { readFileSync as read, writeFileSync as write, mkdirSync as dir } from 'node:fs'
dir('dist', { recursive: true })
const bundle = (
  await build({
    entryPoints: ['src/worker.ts'],
    bundle: true,
    format: 'iife',
    write: false,
    minify: true,
    charset: 'utf8',
    define: {
      WASM: JSON.stringify(read('node_modules/sql.js/dist/sql-wasm-browser.wasm').toString('base64')),
    },
  })
).outputFiles[0].text
const license = read('node_modules/sql.js/LICENSE', 'utf8')
write('dist/sqljs-LICENSE.txt', license)
write('dist/sqljs-AUTHORS.txt', read('node_modules/sql.js/AUTHORS'))
const js = (
  await build({
    entryPoints: ['src/app.ts'],
    define: { WORKER: JSON.stringify(bundle) },
    write: false,
    format: 'iife',
    bundle: true,
    minify: true,
    charset: 'utf8',
    target: 'es2022',
  })
).outputFiles[0].text
const page = read('src/index.html', 'utf8')
  .replace('<!--css-->', () => '<style>' + read('src/styles.css', 'utf8') + '</style>')
  .replace('<!--app-->', () => '<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>')
write(
  'dist/IndexLens.html',
  page.replace('</body>', () => '<!-- sql.js 1.17.0\n' + license + '-->\n</body>'),
)
