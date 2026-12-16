import { build } from 'esbuild'
import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))

async function bundle() {
  const [html, css, js, license] = await Promise.all([
    readFile('index.html', 'utf8'),
    readFile('style.css', 'utf8'),
    build({ entryPoints: ['src/main.js'], write: false, bundle: true, minify: true, lineLimit: 150 }),
    readFile('node_modules/three/LICENSE', 'utf8')
  ])
  return html
    .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + css + '</style>')
    .replace(
      '<script type="module" src="src/main.js"></script>',
      () => '<!-- Three.js\n' + license + '-->\n<script>' + js.outputFiles[0].text + '</script>'
    )
}

if (process.argv.includes('--build')) {
  await mkdir('dist', { recursive: true })
  await writeFile('dist/CandySmash.html', await bundle())
} else {
  createServer(async (req, res) => {
    const path = req.url.split('?')[0]
    if (!['/', '/CandySmash.html'].includes(path)) return res.writeHead(404).end()
    try {
      const page = await bundle()
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      if (path !== '/') res.setHeader('Content-Disposition', 'attachment; filename="CandySmash.html"')
      res.end(page)
    } catch (error) {
      console.error(error)
      res.writeHead(500).end('Build failed')
    }
  }).listen(Number(process.env.PORT || 5188), '127.0.0.1', function () {
    console.log('http://127.0.0.1:' + this.address().port + '/')
  })
}
