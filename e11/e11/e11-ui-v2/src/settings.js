import { load, store } from './lib.js'

const KEY = 'e11.settings'

// Defaults come from .env. Anything saved in the browser overrides them.
const ENV = {
  token: import.meta.env.VITE_E11_TOKEN || '',
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || '',
  portfolioUrl: import.meta.env.VITE_PORTFOLIO_URL || '',
}

export const ENV_DEFAULTS = { n8nUrl: '', supabaseKey: '', ...ENV }
export const FIELDS = ['n8nUrl', 'token', 'supabaseUrl', 'supabaseKey', 'portfolioUrl']

export function cleanUrl(value, fallbackScheme = 'https://') {
  let v = String(value || '').trim()
  if (!v) return ''
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) v = fallbackScheme + v
  return v.replace(/\/+$/, '')
}

export function getSettings() {
  const saved = load(KEY, {})
  const out = {}
  for (const f of FIELDS) {
    const s = typeof saved?.[f] === 'string' ? saved[f].trim() : ''
    out[f] = s || ENV_DEFAULTS[f]
  }
  return out
}

// What is stored in this browser (without the .env fallbacks).
export function getSavedSettings() {
  const saved = load(KEY, {})
  const out = {}
  for (const f of FIELDS) out[f] = typeof saved?.[f] === 'string' ? saved[f] : ''
  return out
}

export function saveSettings(next) {
  const clean = {
    n8nUrl: cleanUrl(next.n8nUrl, 'http://'),
    token: String(next.token || '').trim(),
    supabaseUrl: cleanUrl(next.supabaseUrl),
    supabaseKey: String(next.supabaseKey || '').trim(),
    portfolioUrl: cleanUrl(next.portfolioUrl),
  }
  store(KEY, clean)
  return clean
}

export function resetSettings() {
  try { localStorage.removeItem(KEY) } catch {}
}

// The .env text for the project root. The Supabase service key is left out on
// purpose: VITE_ variables are bundled into the page.
export function buildEnv(s) {
  return [
    '# Shared secret. Must equal "api_token" in the n8n Config node.',
    `VITE_E11_TOKEN=${s.token || ''}`,
    '',
    '# Where your n8n runs. Restart `npm run dev` after changing this.',
    `N8N_URL=${s.n8nUrl || 'http://127.0.0.1:5678'}`,
    '',
    '# Optional defaults for the Settings page. Not secret.',
    `VITE_PORTFOLIO_URL=${s.portfolioUrl || ''}`,
    `VITE_SUPABASE_URL=${s.supabaseUrl || ''}`,
    '',
  ].join('\n')
}

export const trackingReady = (s) => Boolean(s.portfolioUrl && s.supabaseUrl && s.supabaseKey)
