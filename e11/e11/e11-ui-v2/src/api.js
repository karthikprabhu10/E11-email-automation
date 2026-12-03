import { getSettings } from './settings.js'

// All calls go to one n8n webhook: POST /webhook/e11  { action, ... }
// actions: send | stop | status | tracking
// The browser talks to /n8n/... and the Vite dev server forwards it to n8n.
const URL = '/n8n/webhook/e11'

export class ApiError extends Error {
  constructor(kind, message) {
    super(message)
    this.kind = kind // 'network' | 'inactive' | 'auth' | 'server' | 'app'
  }
}

async function call(action, payload = {}, { withConfig = false } = {}) {
  const s = getSettings()
  const headers = { 'Content-Type': 'application/json', 'x-e11-token': s.token }
  // Lets Settings change the n8n address without restarting Vite.
  if (s.n8nUrl) headers['x-n8n-target'] = s.n8nUrl

  const body = { action, ...payload }
  if (withConfig) {
    // Only sent for actions that talk to Supabase. Empty values are left out so
    // the n8n Config node can supply them instead.
    const config = {}
    if (s.supabaseUrl) config.supabase_url = s.supabaseUrl
    if (s.supabaseKey) config.supabase_key = s.supabaseKey
    if (s.portfolioUrl) config.portfolio_url = s.portfolioUrl
    if (Object.keys(config).length) body.config = config
  }

  const where = s.n8nUrl || 'the address in N8N_URL'
  let res
  try {
    res = await fetch(URL, { method: 'POST', headers, body: JSON.stringify(body) })
  } catch {
    throw new ApiError('network', 'Cannot reach the E11 dev server. Is `npm run dev` still running?')
  }
  if (res.status === 502 || res.status === 504) {
    throw new ApiError('network', `Cannot reach n8n at ${where}. Is it running?`)
  }
  if (res.status === 404) {
    throw new ApiError('inactive', 'Webhook not found. Import the E11 workflow and switch it to Active in n8n.')
  }
  if (res.status === 401 || res.status === 403) {
    throw new ApiError('auth', 'Token mismatch. The API token in Settings must equal api_token in the n8n Config node.')
  }
  const text = await res.text()
  if (/requested webhook .* is not registered/i.test(text)) {
    throw new ApiError('inactive', 'n8n is running, but the E11 workflow is not published. Open it in n8n, click Publish (or activate it), then retry.')
  }
  if (!res.ok) {
    let detail = ''
    try {
      const data = text ? JSON.parse(text) : null
      detail = data?.message || data?.error || data?.description || ''
    } catch {
      detail = text.trim()
    }
    throw new ApiError('server', `n8n returned ${res.status}${detail ? `: ${detail}` : '. Check the Executions tab in n8n.'}`)
  }
  let data = {}
  try {
    data = text ? JSON.parse(text) : {}
  } catch {}
  if (data && !Array.isArray(data) && data.ok === false) {
    throw new ApiError('app', data.error || 'n8n reported a problem.')
  }
  return data
}

export const getStatus = () => call('status')
export const stopRun = () => call('stop')
export const startRun = (payload) => call('send', payload, { withConfig: true })

// { ok, configured, recipients: [...], truncated }
export async function getTracking() {
  const res = await call('tracking', {}, { withConfig: true })
  const data = Array.isArray(res) ? res[0] || {} : res
  if (!data || typeof data !== 'object' || !('recipients' in data)) {
    // An old workflow has no "tracking" route, so n8n answers with something else.
    throw new ApiError('app', 'n8n answered, but it is running an old copy of the workflow that has no tracking. Import the new e11-workflow.json in n8n, then Publish it.')
  }
  return {
    configured: data.configured !== false,
    recipients: Array.isArray(data.recipients) ? data.recipients : [],
    truncated: Boolean(data.truncated),
  }
}
