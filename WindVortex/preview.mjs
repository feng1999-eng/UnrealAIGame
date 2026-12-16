import { build } from 'esbuild'
import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

// The browser only needs one document, including when opened over file://.
async function page() {
  const [template, css, license, bundle] = await Promise.all([
    readFile('index.html', 'utf8'),
    readFile('style.css', 'utf8'),
    readFile('node_modules/three/LICENSE', 'utf8'),
    build({ entryPoints: ['src/main.js'], bundle: true, write: false, minify: true, lineLimit: 128 })
  ])
  return template
    .replace('<link rel="stylesheet" href="style.css">', () => `<style>${css}</style>`)
    .replace('<script type="module" src="src/main.js"></script>', () =>
      `<!-- Three.js\n${license} -->\n<script>${bundle.outputFiles[0].text}</script>`)
}

if (process.argv.includes('--build')) {
  await mkdir('dist', { recursive: true })
  await writeFile('dist/WindVortex.html', await page())
} else {
  const port = Number(process.env.PORT || 5173)
  createServer(async (req, res) => {
    if (!['/', '/WindVortex.html'].includes(req.url)) {
      res.writeHead(404).end()
      return
    }
    try {
      const html = await page()
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      if (req.url !== '/') res.setHeader('Content-Disposition', 'attachment; filename="WindVortex.html"')
      res.end(html)
    } catch (err) {
      console.error(err)
      res.writeHead(500).end('Build failed')
    }
  }).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`))
}
