import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// The browser talks to /n8n/... and this plugin forwards it to n8n.
// That avoids CORS entirely.
//
// The target is N8N_URL from .env, unless the browser sends an
// "x-n8n-target" header (set from Settings > n8n connection). So you can
// change the n8n address in the app without restarting Vite.
function n8nProxy(defaultTarget) {
  const handler = async (req, res) => {
    const fail = (status, message) => {
      res.statusCode = status
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ error: 'proxy', message }))
    }
    try {
      let target = defaultTarget
      const override = req.headers['x-n8n-target']
      if (override) {
        const u = new URL(String(override))
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return fail(400, 'n8n URL must start with http:// or https://')
        target = u.origin + u.pathname.replace(/\/+$/, '')
      }

      const chunks = []
      for await (const c of req) chunks.push(c)
      const hasBody = !['GET', 'HEAD'].includes(req.method)
      const body = hasBody && chunks.length ? Buffer.concat(chunks) : undefined

      const headers = {}
      for (const h of ['content-type', 'accept', 'x-e11-token']) {
        if (req.headers[h]) headers[h] = String(req.headers[h])
      }
      if (body) headers['content-length'] = String(body.byteLength)

      const r = await fetch(target + req.url, {
        method: req.method,
        headers,
        body,
        signal: AbortSignal.timeout(60000),
      })
      res.statusCode = r.status
      const type = r.headers.get('content-type')
      if (type) res.setHeader('content-type', type)
      res.end(Buffer.from(await r.arrayBuffer()))
    } catch (e) {
      fail(502, String(e?.cause?.code || e?.message || e))
    }
  }
  return {
    name: 'e11-n8n-proxy',
    configureServer: (server) => void server.middlewares.use('/n8n', handler),
    configurePreviewServer: (server) => void server.middlewares.use('/n8n', handler),
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Use the IPv4 address explicitly: Node may resolve "localhost" to ::1 first.
  const target = (env.N8N_URL || 'http://127.0.0.1:5678').replace(/\/+$/, '')
  return {
    plugins: [react(), n8nProxy(target)],
    server: { port: 5173, host: '127.0.0.1' },
    preview: { port: 5173, host: '127.0.0.1' },
  }
})
